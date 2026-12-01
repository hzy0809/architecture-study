"""独立对照 PDF 原页和人工抄录样本，区分图像完整性与 OCR 文字质量。"""

import hashlib
import json
import math
import statistics
import unicodedata
from pathlib import Path

import pymupdf


ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".cache/chapters"

# 以下两项另从正文扫描读出，用于专门检查 OCR 容易遗漏的数学符号。
MATH_SAMPLES = [
    {"kind": "formula", "physical": 322, "printed": 307, "label": "失效概率的性质（3）",
     "exact_text": "F(+∞)=1", "ocr_prefix": "(3)F(", "confidence": "high"},
    {"kind": "formula", "physical": 323, "printed": 308, "label": "平均失效前时间的定积分",
     "exact_text": "MTTF=∫₀^∞R(t)dt", "tex": r"\mathrm{MTTF}=\int_{0}^{\infty}R(t)\,dt", "ocr_prefix": "MTTF=",
     "confidence": "high"},
]


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def normalized(text):
    text = unicodedata.normalize("NFKC", text).replace("−", "-").replace("–", "-")
    return "".join(text.split())


def horizontal_rows(lines):
    """以高度与中心点对齐表格单元，保留每一行内的左右顺序。"""
    cells = []
    for line in lines:
        xs, ys = zip(*line["box"])
        cells.append((statistics.mean(ys), min(xs), max(ys) - min(ys), line["text"]))
    rows = []
    for cy, left, height, text in sorted(cells):
        if not rows or abs(cy - rows[-1][0]) > max(3, height * 0.45):
            rows.append((cy, []))
        rows[-1][1].append((left, text))
    return ["".join(normalized(text) for _, text in sorted(row)) for _, row in rows]


def check_sample(sample, record):
    rows = horizontal_rows(record["lines"])
    text = normalized("".join(line["text"] for line in record["lines"]))
    kind = sample["kind"]
    if kind == "table":
        expected = ["".join(sample[key]) for key in ("columns", "sample_row")]
        found = [value in rows for value in expected]
    elif kind == "quantitative_text":
        expected = [f"{s['label']}{s['minutes']}分钟" for s in sample["entries"]]
        found = [value in rows for value in expected]
    else:
        expected = [sample["exact_text"]]
        found = [normalized(expected[0]) in text]
    result = {**sample, "matches": dict(zip(expected, found)), "ocr_matches_sample": all(found),
              "scan": record["image"]}
    if "ocr_prefix" in sample:
        result["ocr_excerpt"] = next((line["text"] for line in record["lines"]
                                      if normalized(line["text"]).startswith(sample["ocr_prefix"])), None)
    return result


def verify():
    reference = load(ROOT / "scripts/printed_reference.json")
    run = load(CACHE / "ocr-run.json")
    pdf = ROOT / run["source"]
    with pdf.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    if digest != reference["source_sha256"] or digest != run["source_sha256"]:
        raise ValueError("原书与人工校验样本或 OCR 批次不一致。")
    samples = reference["spot_checks"] + MATH_SAMPLES
    checked = []
    sparse = []
    n_lines = n_chars = low_confidence = 0
    with pymupdf.open(pdf) as doc:
        for index, page in enumerate(doc, start=1):
            r = load(CACHE / f"pages/{index:04d}.json")
            if (r["page"], r["source_sha256"], r["run_id"]) != (index, digest, run["run_id"]):
                raise ValueError(f"物理页 {index} 的来源不一致。")
            image = CACHE / r["image"]
            if image.suffix == ".png":
                original = page.get_pixmap(dpi=run["fallback_dpi"], alpha=False)
                cached = pymupdf.Pixmap(str(image))
                if (cached.width, cached.height, cached.digest) != (original.width, original.height, original.digest):
                    raise ValueError(f"物理页 {index} 的缓存像素与原书不一致。")
            else:
                xref, *_ = page.get_images()[0]
                if doc.extract_image(xref)["image"] != image.read_bytes():
                    raise ValueError(f"物理页 {index} 的缓存图像与原书不一致。")
            w, h = r["width"], r["height"]
            for line in r["lines"]:
                if not (isinstance(line["text"], str) and 0 <= line["confidence"] <= 1
                        and len(line["box"]) == 4 and all(
                            math.isfinite(x) and math.isfinite(y) and 0 <= x <= w and 0 <= y <= h
                            for x, y in line["box"])):
                    raise ValueError(f"物理页 {index} 的识别框或识别结果无效。")
                low_confidence += line["confidence"] < 0.8
            chars = sum(len(line["text"].strip()) for line in r["lines"])
            n_lines += len(r["lines"])
            n_chars += chars
            if chars < 100:
                sparse.append({"page": index, "characters": chars})
            checked.extend(check_sample(s, r) for s in samples if s["physical"] == index)
        result = {"source_sha256": digest, "pages_verified_against_pdf_images": len(doc),
                  "recognized_lines": n_lines, "recognized_characters": n_chars,
                  "lines_with_confidence_below_0.8": low_confidence,
                  "pages_with_fewer_than_100_characters": sparse, "samples": checked,
                  "method": "公式与文本按 NFKC、空白和减号正规化比对；表格及时间按识别框逐行对齐。抽样匹配率不代表整本书准确率。"}
    target = CACHE / "ocr-quality.json"
    temp = target.with_suffix(".new")
    temp.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temp.replace(target)
    print(f"图像核对 {result['pages_verified_against_pdf_images']} 页，"
          f"OCR {n_lines} 行、{n_chars} 字符；文字样本匹配 {sum(s['ocr_matches_sample'] for s in checked)}/{len(checked)}。")


if __name__ == "__main__":
    verify()
