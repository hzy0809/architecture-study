"""逐页离线识别教材，保留原图、文字、位置与置信度；可在中断后继续。"""

import argparse
import fcntl
import hashlib
import json
import os
import tempfile
from concurrent.futures import ProcessPoolExecutor
from importlib.metadata import version
from pathlib import Path

import cv2
import pymupdf
import rapidocr_onnxruntime
from rapidocr_onnxruntime import RapidOCR


ROOT = Path(__file__).resolve().parents[1]
OPTIONS = dict(intra_op_num_threads=1, inter_op_num_threads=1, use_cls=False, text_score=0.35)


def file_hash(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def write_atomic(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, prefix=f".{path.name}.", delete=False) as f:
        temporary = Path(f.name)
        try:
            f.write(data)
            f.flush()
            os.replace(temporary, path)
        finally:
            temporary.unlink(missing_ok=True)


def write_json(path, data):
    write_atomic(path, (json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n").encode())


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def config(source):
    package = Path(rapidocr_onnxruntime.__file__).parent
    return {
        "schema": 1,
        "source_sha256": file_hash(source),
        "packages": {name: version(name) for name in
                     ("rapidocr_onnxruntime", "onnxruntime", "pymupdf", "opencv-python", "numpy")},
        "models": {p.name: file_hash(p) for p in sorted((package / "models").glob("*.onnx"))},
        "options": OPTIONS,
        "device": "CPU",
        "fallback_dpi": 160,
    }


def scan_image(page):
    # 本书每页内嵌单张正立 JPEG。直接取原始字节以保留表格和公式的笔画。
    images = page.get_images(full=True)
    if len(images) == 1 and not images[0][1] and not page.rotation:
        xref = images[0][0]
        positions = page.get_image_rects(xref, transform=True)
        if len(positions) == 1:
            _, matrix = positions[0]
            upright = pymupdf.Matrix(page.rect.width, 0, 0, page.rect.height, 0, 0)
            if abs(matrix - upright) < 0.05 and not page.get_text() and not page.get_drawings():
                image = page.parent.extract_image(xref)
                if image["ext"] in ("jpeg", "png"):
                    ext = "jpg" if image["ext"] == "jpeg" else "png"
                    return image["image"], image["width"], image["height"], ext
    pix = page.get_pixmap(dpi=160, alpha=False)
    return pix.tobytes("png"), pix.width, pix.height, "png"


def initialize(source, output, identity, source_hash):
    global document, cache, engine, run_id, pdf_hash
    cv2.setNumThreads(1)
    document = pymupdf.open(source)
    engine = RapidOCR(**OPTIONS)
    cache, run_id, pdf_hash = output, identity, source_hash


def recognize(page_number):
    data, width, height, ext = scan_image(document[page_number - 1])
    name = f"pages/{page_number:04d}"
    image_path = f"{name}.{ext}"
    rows, _ = engine(data)
    lines = [{"text": text, "confidence": round(float(score), 5),
              "box": [[round(x, 1), round(y, 1)] for x, y in box]}
             for box, text, score in (rows or [])]
    # 先提交原图再提交文字记录。若进程在两者之间中断，此页会重新识别。
    write_atomic(cache / image_path, data)
    write_json(cache / f"{name}.json", {
        "page": page_number, "width": width, "height": height,
        "source_sha256": pdf_hash, "run_id": run_id, "image": image_path,
        "image_sha256": hashlib.sha256(data).hexdigest(), "lines": lines,
    })
    return page_number


def completed(cache, page, identity, source_hash, expected_hash):
    path = cache / f"pages/{page:04d}.json"
    try:
        data = path.read_bytes()
        if expected_hash and hashlib.sha256(data).hexdigest() != expected_hash:
            return False
        record = json.loads(data)
        image = record["image"]
        return (record["page"] == page and record["run_id"] == identity
                and record["source_sha256"] == source_hash
                and record["width"] > 0 and record["height"] > 0
                and isinstance(record["lines"], list)
                and image in (f"pages/{page:04d}.jpg", f"pages/{page:04d}.png")
                and file_hash(cache / image) == record["image_sha256"])
    except (OSError, KeyError, TypeError, ValueError):
        return False


def extract(args):
    with pymupdf.open(args.pdf) as book:
        total = len(book)
    settings = config(args.pdf)
    serial = json.dumps(settings, ensure_ascii=False, sort_keys=True).encode()
    identity = hashlib.sha256(serial).hexdigest()
    cache = args.output.resolve()
    meta = cache / "ocr-run.json"
    if meta.exists():
        if read_json(meta)["run_id"] != identity:
            raise SystemExit("此目录已有另一版本的提取结果，请为新版本指定单独的 --output。")
    elif any(p.name != ".ocr.lock" for p in cache.iterdir()):
        raise SystemExit("输出目录非空且缺少 OCR 来源记录，请指定独立的 --output。")
    else:
        write_json(meta, {**settings, "run_id": identity, "source": args.pdf.name, "pages": total})
    (cache / "pages").mkdir(exist_ok=True)
    # 先处理前置页和目录，以便在不读取全书文字的情况下独立校对。
    last = total if args.last is None else args.last
    selected = list(range(args.first, last + 1))
    if not selected or selected[0] < 1 or selected[-1] > total or args.workers < 1:
        raise SystemExit("页码范围或进程数无效。")
    expected_hashes = {}
    manifest_path = cache / "manifest.json"
    if manifest_path.exists():
        manifest = read_json(manifest_path)
        if manifest["ocr"]["run_id"] == identity:
            expected_hashes = {page["page"]: page["ocrSha256"] for page in manifest["pages"]}
    remaining = [p for p in selected if not completed(
        cache, p, identity, settings["source_sha256"], expected_hashes.get(p)
    )]
    done = len(selected) - len(remaining)
    print(f"物理页 {selected[0]}–{selected[-1]}，已复核并复用 {done} 页，待识别 {len(remaining)} 页。", flush=True)
    if remaining:
        with ProcessPoolExecutor(max_workers=args.workers, initializer=initialize,
                                 initargs=(args.pdf, cache, identity, settings["source_sha256"])) as pool:
            for _ in pool.map(recognize, remaining):
                done += 1
                if done % 20 == 0 or done == len(selected):
                    print(f"已保存 {done}/{len(selected)} 页。", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pdf", type=Path, default=ROOT / "系统架构设计师教程（第2版）.pdf")
    parser.add_argument("--output", type=Path, default=ROOT / ".cache/chapters")
    parser.add_argument("--workers", type=int, default=min(6, os.cpu_count() or 1))
    parser.add_argument("--first", type=int, default=1)
    parser.add_argument("--last", type=int)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with (args.output / ".ocr.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        extract(args)
