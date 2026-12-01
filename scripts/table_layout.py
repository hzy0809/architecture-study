"""用本地 OCR 坐标和原图线框生成教材表格索引。"""

import argparse
from bisect import bisect_right
from collections import Counter
from dataclasses import dataclass
from hashlib import file_digest
from html import escape
import json
import os
from pathlib import Path
import re
from statistics import median
from tempfile import NamedTemporaryFile
import unicodedata

import cv2
import numpy as np


CACHE = Path(__file__).resolve().parents[1] / ".cache/chapters"
NUMBERED_TABLE = re.compile(r"^表\s*(\d+\s*[-—–−－]\s*\d+)\s*(.*)$")
CONTINUATION = re.compile(r"^\(?\s*续\s*表(?:\s*\d+\s*[-—–−]\s*\d+)?\s*\)?$")
FIGURE = re.compile(r"^图\s*\d+\s*[-—–−]\s*\d+\s*(.*)$")
PROSE = re.compile(r"^(?:中(?:的|可|列|给)|如下|所示|可见|给出|列出|显示|是)|[。；！？]|所示")
TABLE_CITATION = re.compile(r"表\s*(\d+\s*[-—–−]\s*\d+)\s*(?:给出|列出|可见|所示|中)")
LAYOUT = "矩形 OCR 表格"
ALIGNED = "扫描图与基线对齐 OCR"
SCAN = "扫描图定位"


@dataclass(frozen=True)
class Line:
    ref: int
    text: str
    x0: float
    y0: float
    x1: float
    y1: float

    @property
    def x(self):
        return (self.x0 + self.x1) / 2

    @property
    def y(self):
        return (self.y0 + self.y1) / 2

    @property
    def height(self):
        return self.y1 - self.y0

    @property
    def reference(self):
        return f"L{self.ref:03d}"


@dataclass(frozen=True)
class Caption:
    line: Line
    title: str
    continuation: bool
    title_line: Line | None = None
    citation: Line | None = None

    @property
    def references(self):
        return (self.line.reference, self.title_line.reference) if self.title_line else (self.line.reference,)

    @property
    def bottom(self):
        return max(self.line.y1, self.title_line.y1) if self.title_line else self.line.y1

    @property
    def center(self):
        return (self.line.x0 + self.title_line.x1) / 2 if self.title_line else self.line.x


@dataclass(frozen=True)
class Grid:
    x0: int
    y0: int
    x1: int
    y1: int
    horizontal: tuple
    vertical: tuple
    partial: bool


def ocr_lines(record):
    for index, line in enumerate(record["lines"], 1):
        xs, ys = zip(*line["box"])
        yield Line(index, line["text"], min(xs), min(ys), max(xs), max(ys))


def compact_table_number(number):
    return re.sub(r"\s+", "", re.sub(r"[—–−]", "-", unicodedata.normalize("NFKC", number)))


def split_digit_title(line, lines, number, tail):
    """同一处正文引述可恢复 OCR 吞掉的表号与数字开头标题之间的空格。"""
    references = {}
    for other in lines:
        if 0 < line.y - other.y <= line.height * 2.5:
            reference = TABLE_CITATION.search(unicodedata.normalize("NFKC", other.text))
            if reference:
                references[compact_table_number(reference[1])] = other
    prefixes = [prefix for prefix in references if number.startswith(prefix) and prefix != number]
    if number not in references and len(prefixes) == 1:
        prefix = prefixes[0]
        return prefix, number[len(prefix):] + " " + tail, references[prefix]
    return number, tail, None


def captions(lines, width, height):
    for line in lines:
        if not height * .065 <= line.y <= height * .955:
            continue
        normalized = unicodedata.normalize("NFKC", line.text).strip()
        if line.x > width * .46 and line.y < height * .33 and CONTINUATION.fullmatch(normalized):
            yield Caption(line, line.text, True)
            continue
        match = NUMBERED_TABLE.fullmatch(line.text.strip())
        if not match:
            continue
        number, tail = match.groups()
        title_line = None
        if not tail:
            # 某些表注被 OCR 分成编号和同基线上的标题两个框。
            title_line = min((other for other in lines if other.x > line.x
                              and -line.height * .4 <= other.x0 - line.x1 <= line.height * 1.7
                              and abs(other.y - line.y) <= line.height * .32),
                             key=lambda other: other.x0, default=None)
            if title_line:
                tail = title_line.text.strip()
        number = compact_table_number(number)
        citation = None
        if tail and tail[0] in "种类个项条" and match.end(1) == match.start(2):
            number, tail, citation = split_digit_title(line, lines, number, tail)
        caption = Caption(line, f"表 {number} {tail}", False, title_line, citation)
        right = title_line.x1 if title_line else line.x1
        if (tail and not PROSE.search(tail) and abs(caption.center - width / 2) <= width * .18
                and right - line.x0 <= width * .72):
            yield caption


def figure_captions(lines, width):
    for line in lines:
        match = FIGURE.fullmatch(unicodedata.normalize("NFKC", line.text).strip())
        if match and line.x1 - line.x0 <= width * .72 and not PROSE.search(match.group(1)):
            yield line


def components(mask):
    _, _, stats, _ = cv2.connectedComponentsWithStats(mask)
    return stats[1:, :4].tolist()


def strokes(binary, width, height):
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (width, height))
    return cv2.morphologyEx(binary, cv2.MORPH_OPEN, kernel)


def grid_after(gray, caption, size, limit):
    """找与表注相接的线框，已有下一条图表注时停止扫描。"""
    start = max(0, int(caption.bottom - 2))
    if limit - start < size * 2:
        return None
    crop = gray[start:limit]
    binary = cv2.adaptiveThreshold(crop, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY_INV, 31, 15)
    horizontal = strokes(binary, max(30, round(gray.shape[1] * .14)), 1)
    vertical = strokes(binary, 1, max(20, round(size * 1.35)))
    joined = cv2.dilate(cv2.bitwise_or(horizontal, vertical), np.ones((3, 3), dtype=np.uint8))
    rules = components(horizontal)
    tol = max(5, round(size * .35))
    for x, y, width, height in sorted(components(joined), key=lambda box: box[1]):
        if y > size * 1.6:
            break
        if height < size * .95 or (not caption.continuation and not x <= caption.center <= x + width):
            continue
        if width < gray.shape[1] * .20:
            continue
        matching = sorted(ry + rh // 2 for rx, ry, rw, rh in rules
                          if abs(rx - x) <= tol and abs(rx + rw - x - width) <= tol and ry >= y)
        if not matching or matching[0] - y > tol:
            continue
        levels = [matching[0]]
        for level in matching[1:]:
            # 跨列大标题有时切断网格连通性。仅向下连接同边界、紧邻的横线。
            if level > y + height and level - levels[-1] > size * 4.25:
                break
            levels.append(level)
        top, bottom = levels[0], levels[-1]
        if bottom - top < size * 2.2 or y + height - bottom > tol:
            continue
        height = bottom - y + 2
        full_vertical, partial = [], False
        for vx, vy, vw, vh in components(vertical[y:y + height, x:x + width]):
            if vx <= tol or vx + vw >= width - tol or vw > size / 2:
                continue
            if y + vy <= top + tol and y + vy + vh >= bottom - tol:
                full_vertical.append(x + vx + vw // 2)
            else:
                partial = True
        if not full_vertical and not partial:
            continue
        # A short partial ruler can be missed by the first, page-width-based morphology.
        tab = binary[y:y + height, x:x + width]
        for _, hy, _, hh in components(strokes(tab, max(20, round(size * 2.4)), 1)):
            if hh <= size / 3 and all(abs(y + hy + hh / 2 - level) > tol for level in levels):
                partial = True
        return Grid(x, top + start, x + width, bottom + start,
                    tuple(level + start for level in levels), tuple(sorted(full_vertical)), partial)
    return None


def baseline_rows(lines, tolerance):
    rows = []
    for line in sorted(lines, key=lambda item: (item.y, item.x, item.ref)):
        if not rows or line.y - rows[-1][0].y > tolerance:
            rows.append([])
        rows[-1].append(line)
    return [sorted(row, key=lambda item: (item.x, item.ref)) for row in rows]


def rectangular_rows(grid, lines, size):
    """仅生成每个单元格都有 OCR 证据的矩形。"""
    if grid.partial or len(grid.horizontal) < 3:
        return None
    columns = (grid.x0, *grid.vertical, grid.x1)
    if min(b - a for a, b in zip(columns, columns[1:])) < size * .8:
        return None
    bands = [[] for _ in grid.horizontal[1:]]
    for line in lines:
        row = bisect_right(grid.horizontal, line.y) - 1
        col = bisect_right(columns, line.x) - 1
        if (line.x0 < columns[col] - size * .24 or line.x1 > columns[col + 1] + size * .24
                or line.y0 < grid.horizontal[row] - size * .24
                or line.y1 > grid.horizontal[row + 1] + size * .24):
            return None
        bands[row].append((col, line))

    def row_cells(band):
        cells = [[] for _ in columns[1:]]
        for col, line in sorted(band, key=lambda item: (item[1].y, item[1].x)):
            cells[col].append(line)
        return cells

    rows = [row_cells(band) for band in bands]
    if any(len(cell) != 1 for cell in rows[0]):
        return None
    if len(bands) == 2 and grid.horizontal[2] - grid.horizontal[1] > size * 2.8:
        # 三线表正文只有一条共用区间，各列基线必须匹配且间距一致。
        body = baseline_rows([line for _, line in bands[1]], size * .43)
        centers = [median(line.y for line in row) for row in body]
        gaps = [b - a for a, b in zip(centers, centers[1:])]
        if len(body) < 3 or min(gaps) < size * .75 or max(gaps) > min(gaps) * 1.35:
            return None
        rows = [rows[0], *(row_cells([(bisect_right(columns, line.x) - 1, line) for line in row])
                           for row in body)]
        if any(len(cell) != 1 for row in rows for cell in row):
            return None
    # 同格的重复基线可能是合并、特殊表头或被 OCR 分拆的文本。
    for row in rows:
        for cell in row:
            if not cell or any(b.y - a.y < size * .48 for a, b in zip(cell, cell[1:])):
                return None
    return rows


def markdown_text(value):
    escaped = escape(value, quote=False)
    for char, entity in {"\\": "&#92;", "|": "&#124;", "`": "&#96;", "*": "&#42;", "_": "&#95;",
                         "[": "&#91;", "]": "&#93;", "~": "&#126;"}.items():
        escaped = escaped.replace(char, entity)
    return escaped


def render_table(rows):
    result = []
    for ix, row in enumerate(rows):
        result.append("| " + " | ".join("<br>".join(markdown_text(line.text) for line in cell) for cell in row) + " |")
        if ix == 0:
            result.append("| " + " | ".join(["---"] * len(row)) + " |")
    result.extend(["", "<details>", "<summary>原始 OCR 行号（每行自左至右）</summary>", "", "```text"])
    for index, row in enumerate(rows, 1):
        refs = "  ".join("/".join(line.reference for line in cell) for cell in row)
        result.append(f"{index:2d}  {refs}")
    return [*result, "```", "", "</details>", ""]


def display_width(value):
    return sum(2 if unicodedata.east_asian_width(char) in "WF" else 1
               for char in value if not unicodedata.combining(char))


def render_baselines(grid, lines, size):
    rows = baseline_rows(lines, size * .43)
    result = ["以下 OCR 按文字基线和印刷横坐标排列。空隙、跨行及跨列关系以扫描为准。", "", "````text"]
    for row in rows:
        chunks, cursor = [], 0
        for line in row:
            offset = round((line.x0 - grid.x0) / (size * .48))
            gap = max(2 if chunks else 0, offset - cursor)
            chunks.append(" " * gap + line.text)
            cursor += gap + display_width(line.text)
        refs = " ".join(line.reference for line in row)
        result.append(f"{''.join(chunks)}  [{refs}]")
    return [*result, "````", ""]


def read_catalog(cache, run):
    records = {}
    for path in sorted((cache / "pages").glob("[0-9][0-9][0-9][0-9].json")):
        number = int(path.stem)
        record = json.loads(path.read_text(encoding="utf-8"))
        if (record["page"] != number or not 1 <= number <= run["pages"]
                or record["run_id"] != run["run_id"] or record["source_sha256"] != run["source_sha256"]):
            raise ValueError(f"OCR 页与运行来源不符 {path}")
        image = record["image"]
        if image not in {f"pages/{number:04}.{ext}" for ext in ("jpg", "png")} or not (cache / image).is_file():
            raise ValueError(f"OCR 扫描链接无效 {path}")
        records[number] = record
    return records


def render_page(cache, record, lines, found, continuations, previous_page):
    page = record["page"]
    path = cache / record["image"]
    with path.open("rb") as stream:
        if file_digest(stream, "sha256").hexdigest() != record["image_sha256"]:
            raise ValueError(f"OCR 扫描指纹不符 {path}")
    gray = cv2.imread(str(path), cv2.IMREAD_GRAYSCALE)
    if gray is None or gray.shape != (record["height"], record["width"]):
        raise ValueError(f"OCR 扫描尺寸不符 {path}")
    size = median(line.height for line in lines if line.height > 0)
    captions_y = [caption.line.y0 for caption in found]
    captions_y.extend(line.y0 for line in figure_captions(lines, record["width"]))
    output = [f'<a id="page-{page:04}"></a>', "", f"## 物理页 {page}", "",
              f"[整页扫描]({record['image']}) · [原始 OCR 记录](pages/{page:04}.json)", ""]
    counts = Counter()
    for index, caption in enumerate(found):
        if caption.continuation and previous_page is not None:
            output.extend([f"[前一页表格证据](#page-{previous_page:04})", ""])
        has_next = page in continuations and index == len(found) - 1
        continuation = caption.continuation or has_next
        if has_next:
            output.extend([f"[下一页续表证据](#page-{page + 1:04})", ""])
        limit = min((y for y in captions_y if y > caption.bottom), default=record["height"] * .98)
        grid = grid_after(gray, caption, size, int(limit))
        in_grid = [line for line in lines if grid and grid.x0 < line.x < grid.x1 and grid.y0 < line.y < grid.y1]
        rows = rectangular_rows(grid, in_grid, size) if grid and not continuation else None
        mode = LAYOUT if rows else ALIGNED if in_grid else SCAN
        counts[mode] += 1
        references = "、".join(f"`{ref}`" for ref in caption.references)
        output.extend([f"### {markdown_text(caption.title)}", "",
                       f"{mode} · 表注 OCR {references}" + (" · 续表证据" if continuation else ""), ""])
        if caption.citation:
            output.extend([f"表号与正文引述相互核对（OCR `{caption.citation.reference}`）。", ""])
        if grid:
            output.extend([f"表区约为 x {grid.x0}–{grid.x1}、y {grid.y0}–{grid.y1} 像素。", ""])
        if rows:
            output.extend(render_table(rows))
        elif in_grid:
            if grid.partial:
                output.extend(["表内存在局部分隔线或列边界未能确认。", ""])
            elif not continuation:
                output.extend(["OCR 单元格或数据行未能完整确认。", ""])
            output.extend(render_baselines(grid, in_grid, size))
        else:
            output.extend(["请从表注位置查看整页扫描。", ""])
    return output, counts


def build(cache, run, records):
    evidence = {}
    for page, record in records.items():
        lines = list(ocr_lines(record))
        found = sorted(captions(lines, record["width"], record["height"]), key=lambda caption: caption.line.y)
        if found:
            evidence[page] = lines, found
    continued_pages = {page - 1 for page, (_, found) in evidence.items()
                       if found[0].continuation and page - 1 in evidence}
    output = []
    counts = Counter()
    for page, (lines, found) in evidence.items():
        previous = page - 1 if page - 1 in continued_pages else None
        content, page_counts = render_page(cache, records[page], lines, found, continued_pages, previous)
        output.extend(content)
        counts.update(page_counts)
    header = ["# 教材表格索引", "",
              f"在 {len(records)}/{run['pages']} 个已生成 OCR 的物理页中识别表注，共 {len(evidence)} 页、"
              f"{sum(counts.values())} 条。矩形 OCR 表格 {counts[LAYOUT]} 条，基线对齐 {counts[ALIGNED]} 条，"
              f"扫描定位 {counts[SCAN]} 条。", "",
              "识别范围由扫描表注及 OCR 决定。无表注、表注误识别及复杂线框可能漏收。"
              "表格行列按扫描分隔线和文字位置恢复，单元格文字来自 OCR。"
              "扫描图保留空白、特殊字符与合并关系。`L001` 对应所链接 JSON 中 `lines` 的第 1 项。"
              "物理页上下相邻的续表链接用于核对连续性。", "",
              f"源 PDF SHA-256 `{run['source_sha256']}`", "",
              f"OCR 运行 `{run['run_id']}`", "",
              "表注页 " + " · ".join(f"[{page}](#page-{page:04})" for page in evidence), ""]
    summary = {"ocr_pages": len(records), "source_pages": run["pages"], "indexed_pages": len(evidence),
               "entries": sum(counts.values()), "rectangular": counts[LAYOUT], "baseline": counts[ALIGNED],
               "scan_only": counts[SCAN]}
    return "\n".join([*header, *output]), summary


def main(args):
    cv2.setNumThreads(1)
    cache = args.cache.resolve()
    run = json.loads((cache / "ocr-run.json").read_text(encoding="utf-8"))
    records = read_catalog(cache, run)
    if not records or (not args.allow_partial and len(records) != run["pages"]):
        raise ValueError(f"OCR 页数 {len(records)}/{run['pages']}，索引需要完整 OCR 或显式 --allow-partial")
    rendered, summary = build(cache, run, records)
    output = cache / "TABLES.md"
    if args.verify:
        if output.read_text(encoding="utf-8") != rendered:
            raise ValueError(f"表格索引内容与重算结果不符 {output}")
    else:
        stream = NamedTemporaryFile(mode="w", encoding="utf-8", dir=cache, prefix=".TABLES.", delete=False)
        temporary = Path(stream.name)
        try:
            with stream:
                stream.write(rendered)
            os.replace(temporary, output)
        finally:
            temporary.unlink(missing_ok=True)
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=CACHE)
    parser.add_argument("--allow-partial", action="store_true", help="OCR 生成途中输出带覆盖率的预览")
    parser.add_argument("--verify", action="store_true", help="重算并核对现有表格索引")
    try:
        main(parser.parse_args())
    except (OSError, ValueError, KeyError, TypeError) as error:
        parser.exit(1, f"{error}\n")
