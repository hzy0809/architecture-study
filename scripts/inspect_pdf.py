"""检查书签和前 20 个物理页的原生文本。以退出码 2 表示文本不足。"""

import argparse
import re
import unicodedata
from collections import Counter
from pathlib import Path

import pymupdf


BOOK = Path(__file__).resolve().parents[1] / "系统架构设计师教程（第2版）.pdf"
HAN = re.compile(r"[㐀-䶿一-鿿豈-﫿]")


def inspect(source: Path) -> int:
    with pymupdf.open(source) as doc:
        outline = doc.get_toc()
        print(f"{source.name} · {len(doc)} 个物理页 · {len(outline)} 条内置书签")
        for level, title, page in outline[:8]:
            print(f"  书签层级 {level} · 物理页 {page} · {title}")
        totals = Counter()
        for page in doc.pages(0, min(20, len(doc))):
            raw = page.get_text("text", sort=False)
            visible = "".join(raw.split())
            han = len(HAN.findall(visible))
            damaged = sum(
                char == "\ufffd" or unicodedata.category(char) in {"Co", "Cc"}
                for char in visible
            )
            images = page.get_image_info()
            page_box = page.rect
            image_fraction = max(
                ((pymupdf.Rect(item["bbox"]) & page_box).get_area() / page_box.get_area()
                 for item in images),
                default=0,
            )
            totals.update(chars=len(visible), han=han, damaged=damaged)
            excerpt = " ".join(raw.split())[:120] or "（空）"
            print(
                f"物理页 {page.number + 1:02} · 非空白字符 {len(visible)} · 汉字 {han}"
                f" · 疑似损坏字符 {damaged} · 图像数 {len(images)}"
                f" · 最大图像占页 {image_fraction:.1%} · {excerpt}"
            )
        print(f"样本合计 · 非空白字符 {totals['chars']} · 汉字 {totals['han']}"
              f" · 疑似损坏字符 {totals['damaged']}")
        # 计数能排除空层和严重损坏；有足量汉字时，仍须与页面影像核对。
        if totals["han"] < 50 or totals["damaged"] > totals["chars"] * 0.1:
            print("停止：样本中文文本不足或编码严重损坏。")
            return 2
        print("请核对目录、正文样文与页面影像，确认文字、顺序和数字可读。")
        return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf", type=Path, nargs="?", default=BOOK)
    raise SystemExit(inspect(parser.parse_args().pdf))
