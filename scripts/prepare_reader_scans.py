"""为浏览器复用 PDF 内的原始 JPEG；复杂页面继续使用已核对的整页渲染。"""

import hashlib
import json
import re
from pathlib import Path

import pymupdf


ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".cache/chapters"
OUT = ROOT / ".cache/reader-scans"
DRAW_ONE_IMAGE = re.compile(rb"q (?:[-.\d]+ ){6}cm /[A-Za-z0-9]+ Do Q")


def original_jpeg(doc, page):
    # 限定为仅含一个图像绘制操作、覆盖整页、无注释且未做颜色变换的页。
    ops = b" ".join(page.read_contents().split())
    images = page.get_images()
    if not DRAW_ONE_IMAGE.fullmatch(ops) or len(images) != 1 or page.rotation or page.annot_xrefs():
        return None
    xref, mask = images[0][:2]
    if (images[0][8] != "DCTDecode" or images[0][5] != "DeviceRGB"
            or any(doc.xref_get_key(xref, key)[0] != "null" for key in ("Decode", "Mask"))):
        return None
    positions = page.get_image_rects(xref, transform=True)
    upright = pymupdf.Matrix(page.rect.width, 0, 0, page.rect.height, 0, 0)
    if len(positions) != 1 or abs(positions[0][1] - upright) >= 0.05:
        return None
    if mask:
        opacity = pymupdf.Pixmap(doc, mask)
        if opacity.n != 1 or not opacity.is_unicolor or opacity.samples_mv[0] != 255:
            return None
    image = doc.extract_image(xref)
    return image["image"] if image["ext"] == "jpeg" else None


def prepare():
    manifest = json.loads((CACHE / "manifest.json").read_text(encoding="utf-8"))
    pdf = ROOT / manifest["source"]["filename"]
    with pdf.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    if digest != manifest["source"]["sha256"]:
        raise ValueError("PDF 与章节缓存的来源不一致。")
    OUT.mkdir(parents=True, exist_ok=True)
    entries = {}
    with pymupdf.open(pdf) as doc:
        for index, page in enumerate(doc, start=1):
            jpeg = original_jpeg(doc, page)
            if jpeg is None:
                continue
            name = f"{index:04d}.jpg"
            temp = OUT / f".{name}.tmp"
            temp.write_bytes(jpeg)
            temp.replace(OUT / name)
            entries[name] = hashlib.sha256(jpeg).hexdigest()
    temp = OUT / ".manifest.tmp"
    temp.write_text(json.dumps({"source": digest, "files": entries}), encoding="utf-8")
    temp.replace(OUT / "manifest.json")
    print(f"{len(entries)} 个物理页可直接使用原书的 JPEG。其余页使用 OCR 缓存的整页图像。")


if __name__ == "__main__":
    prepare()
