"""用逐页 OCR、印刷目录和 PDF 书签生成可溯源的教材缓存。"""

from __future__ import annotations

import argparse
import fcntl
import hashlib
import json
import math
import os
import re
import tempfile
import unicodedata
from collections import defaultdict
from pathlib import Path
from urllib.parse import quote

import pymupdf


ROOT = Path(__file__).resolve().parents[1]
BOOK = ROOT / "系统架构设计师教程（第2版）.pdf"
REFERENCE = ROOT / "scripts/printed_reference.json"
PRINTED_ROWS = ROOT / "scripts/printed_toc_rows.json"
OUTPUT = ROOT / ".cache/chapters"
SECTION = re.compile(r"^(\d+(?:\s*[.。·]\s*\d+){1,2})(?:\s+|[、:：])?(.*)$")
CHAPTER = re.compile(r"^第\s*(\d+)\s*章\s*(.*)$")
LEADER = re.compile(r"\s*[.·…•_-]{2,}\s*")
OCR_PAGE = re.compile(r"(?:\s+[.·…•_-]*|[.·…•_-]+)\s*((?:\d[\s.·。]*){1,3})$")
BACKTICKS = re.compile(r"`+")
ROMAN_LABELS = dict(zip(range(7, 15), ("IV", "V", "VI", "VII", "VIII", "IX", "X", "XI")))
GLUED_NUMBERS = {"13.4.15": ("13.4.1", "5"), "17.5.35": ("17.5.3", "5")}
SPACE_IN_CJK = re.compile(r"(?<=[\u3400-\u9fff])\s+(?=[\u3400-\u9fff])")


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def file_hash(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def json_text(data):
    return json.dumps(data, ensure_ascii=False, indent=2) + "\n"


def atomic_text(path, text):
    with tempfile.NamedTemporaryFile(dir=path.parent, prefix=f".{path.name}.", delete=False) as file:
        temporary = Path(file.name)
        try:
            file.write(text.encode("utf-8"))
            file.flush()
            os.replace(temporary, path)
        finally:
            temporary.unlink(missing_ok=True)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def display_title(title):
    return title.replace("\\", "\\\\").replace("[", "\\[").replace("]", "\\]")


def number_key(number):
    return tuple(map(int, number.split(".")))


def normalize_text(text):
    return unicodedata.normalize("NFKC", text).strip()


def comparable(text):
    return "".join(ch for ch in normalize_text(text).lower() if ch.isalnum())


def title_from_ocr(title):
    return SPACE_IN_CJK.sub("", title).strip(" .…。·-–—")


def split_section(text):
    match = SECTION.fullmatch(normalize_text(text))
    if not match:
        return None
    raw_number, title = match.groups()
    number = re.sub(r"[\s]+", "", raw_number).replace("。", ".").replace("·", ".")
    if number in GLUED_NUMBERS:
        number, prefix = GLUED_NUMBERS[number]
        title = prefix + title.lstrip()
    return number, title.strip()


def load_page(doc, output, number, digest, run, check_render):
    stem = f"pages/{number:04d}"
    path = output / f"{stem}.json"
    require(path.is_file(), f"缺少物理页 {number} 的 OCR 记录 {path}")
    data = read_json(path)
    require(data.get("page") == number, f"{path} 的内部页码与文件名不符")
    require(data.get("source_sha256") == digest, f"{path} 的 PDF 来源不符")
    require(data.get("run_id") == run["run_id"], f"{path} 的 OCR 运行配置不同")
    image = data.get("image")
    require(image in (f"{stem}.jpg", f"{stem}.png"), f"{path} 的图片名称与页码不符")
    image_path = output / image
    require(image_path.is_file() and file_hash(image_path) == data.get("image_sha256"),
            f"物理页 {number} 的图片摘要与 OCR 记录不符")
    original = doc[number - 1]
    require(image.endswith(".png"), f"物理页 {number} 缺少本教材的全页合成 PNG")
    dpi = run["fallback_dpi"]
    rect = (original.rect * pymupdf.Matrix(dpi / 72, dpi / 72)).irect
    require(data.get("width") == rect.width and data.get("height") == rect.height,
            f"物理页 {number} 的图片尺寸与 PDF 渲染参数不符")
    if check_render:
        pixmap = original.get_pixmap(dpi=dpi, alpha=False)
        scan_hash = hashlib.sha256(pixmap.tobytes("png")).hexdigest()
        require(scan_hash == data["image_sha256"], f"物理页 {number} 的 PNG 与重新渲染的 PDF 不符")
    data["ocr_sha256"] = file_hash(path)
    require(isinstance(data.get("lines"), list), f"物理页 {number} 缺少 OCR 文本行")
    for index, line in enumerate(data["lines"], 1):
        valid = (
            isinstance(line, dict)
            and isinstance(line.get("text"), str)
            and "\n" not in line["text"]
            and "\r" not in line["text"]
            and isinstance(line.get("confidence"), (int, float))
            and 0 <= line["confidence"] <= 1
            and isinstance(line.get("box"), list)
            and len(line["box"]) == 4
            and all(
                isinstance(point, list) and len(point) == 2
                and all(isinstance(value, (int, float)) and math.isfinite(value) for value in point)
                for point in line["box"]
            )
        )
        require(valid, f"物理页 {number} 的第 {index} 条 OCR 文本行无效")
    return data


def column_rows(record, column):
    """按左栏、右栏分别归并同一水平行内的 OCR 片段。"""
    width, height = record["width"], record["height"]
    boxes = []
    for index, line in enumerate(record["lines"]):
        xs, ys = zip(*line["box"])
        left = min(xs)
        top, bottom = min(ys), max(ys)
        middle_y = (top + bottom) / 2
        if (left < width * 0.49) != (column == "左"):
            continue
        boxes.append((middle_y, left, max(1, bottom - top), index, line))
    rows = []
    for box in sorted(boxes):
        y, _, size, _, _ = box
        if rows and abs(y - rows[-1][0][0]) < 0.42 * min(size, rows[-1][0][2]):
            rows[-1].append(box)
        else:
            rows.append([box])
    for row in rows:
        items = sorted(row, key=lambda box: box[1])
        yield {
            "column": column,
            "top": round(items[0][0] / height, 4),
            "text": " ".join(box[4]["text"] for box in items),
            "lineIndices": [box[3] for box in items],
            "confidence": min(box[4]["confidence"] for box in items),
        }


def printed_entry(text):
    remainder = normalize_text(text)
    # 落在物理页图像同一行或续行尾的最后一个数字是目录印刷页码。
    page_match = OCR_PAGE.search(remainder)
    if not page_match:
        return title_from_ocr(remainder), None
    before = remainder[:page_match.start()]
    clean = title_from_ocr(LEADER.sub(" ", before))
    return clean, int(re.sub(r"\D", "", page_match[1]))


def extract_printed_toc(toc_pages):
    rows = []
    entries = []
    for record in toc_pages:
        for column in ("左", "右"):
            pending = None
            for row in column_rows(record, column):
                row["tocPage"] = record["page"]
                rows.append(row)
                if not 0.07 < row["top"] < 0.96:
                    continue
                text = normalize_text(row["text"])
                chapter = CHAPTER.fullmatch(text)
                section = split_section(text)
                if chapter or section:
                    if pending:
                        entries.append(pending)
                    number, remainder = chapter.groups() if chapter else section
                    title, page = printed_entry(remainder)
                    pending = {
                        "kind": "chapter" if chapter else "section",
                        "number": number, "title": title, "printedPage": page,
                        "tocPage": row["tocPage"], "column": column,
                        "rows": [row],
                    }
                elif pending and pending["printedPage"] is None and row["top"] - pending["rows"][-1]["top"] < 0.033:
                    title, page = printed_entry(text)
                    if re.fullmatch(r"\d{1,3}", text):
                        title, page = "", int(text)
                    pending["title"] = title_from_ocr(f"{pending['title']} {title}")
                    pending["printedPage"] = page
                    pending["rows"].append(row)
            if pending:
                entries.append(pending)
    return rows, entries


def get_bookmarks(doc):
    raw = [
        {"index": index, "level": level, "title": title, "page": page}
        for index, (level, title, page) in enumerate(doc.get_toc(), 1)
    ]
    sections = {}
    chapter_bookmarks = {}
    for bookmark in raw:
        title = bookmark["title"]
        if bookmark["level"] == 1:
            chapter = CHAPTER.fullmatch(normalize_text(title))
            if chapter:
                chapter_bookmarks[int(chapter[1])] = bookmark
            continue
        result = split_section(title)
        require(result is not None, f"不能解析书签 {bookmark}")
        number, parsed_title = result
        require(number not in sections, f"书签小节号重复 {number}")
        require(len(number_key(number)) == bookmark["level"], f"书签层级与小节号不一致 {bookmark}")
        sections[number] = {**bookmark, "parsedTitle": parsed_title}
    return raw, chapter_bookmarks, sections


def chapter_layout(reference):
    parts = []
    for item in reference["parts"]:
        part = {
            "id": item["id"], "title": item["title"],
            "start": item["start_physical"], "end": item["end_physical"],
            "printedStart": item["start_printed"], "printedEnd": item["end_printed"],
            "dividerStart": item["divider_physical"], "dividerEnd": item["start_physical"] - 1,
            "file": f"part-{item['id']}.md",
        }
        chapters = [chapter["number"] for chapter in reference["chapters"] if chapter["part"] == part["id"]]
        part.update(chapterStart=chapters[0], chapterEnd=chapters[-1])
        parts.append(part)
    part_titles = {part["id"]: part["title"] for part in parts}
    chapters = {}
    for item in reference["chapters"]:
        number, part = item["number"], item["part"]
        require(number not in chapters, f"重复章号 {number}")
        chapters[number] = {
            "id": f"chapter-{number:02d}", "number": number, "title": item["title"],
            "part": part, "partTitle": part_titles[part], "start": item["start_physical"],
            "end": item["end_physical"], "printedStart": item["start_printed"],
            "printedEnd": item["end_printed"], "tocPage": item["toc_physical"],
            "file": f"chapter-{number:02d}.md", "sections": [],
            "startEvidence": item["start_evidence"], "endEvidence": item["end_evidence"],
        }
    return parts, chapters


def combine_sections(chapters, printed_ocr, bookmarks, checked, reference):
    offset = reference["printed_page_offset"]
    overrides = {item["number"]: item for item in reference["overrides"]}
    printed_groups = defaultdict(list)
    for entry in printed_ocr:
        printed_groups[entry["number"]].append(entry)
    require(len(checked["rows"]) == checked["row_count"], "印刷目录行数与核对数据不符")
    printed = {}
    for item in checked["rows"]:
        number = item["number"]
        require(number not in printed, f"印刷目录小节号重复 {number}")
        require(item["toc_physical"] in reference["toc_pages"], f"条目 {number} 的目录来源页无效")
        require(isinstance(item["title"], str) and item["title"].strip(), f"印刷条目 {number} 缺少标题")
        printed[number] = item
    for number, chapter in chapters.items():
        require(str(number) in printed, f"印刷目录缺少第 {number} 章")
        row = printed.pop(str(number))
        require(
            row["printed_page"] == chapter["printedStart"] and row["title"] == chapter["title"]
            and row["toc_physical"] == chapter["tocPage"],
            f"第 {number} 章的目录与核对范围不同",
        )
        chapter["printed"] = row
        chapter["printedOcr"] = printed_groups[str(number)]
        if correction := overrides.pop(str(number), None):
            chapter["checkedScan"] = correction
    sections = []
    for number in sorted(set(printed) | set(bookmarks), key=number_key):
        key = number_key(number)
        require(len(key) in (2, 3) and key[0] in chapters, f"无效的小节号 {number}")
        chapter = chapters[key[0]]
        bookmark = bookmarks.get(number)
        print_row = printed.get(number)
        manual = overrides.get(number)
        candidates = [entry for entry in printed_groups[number] if entry["kind"] == "section"]
        bookmark_page = bookmark["page"] if bookmark else None
        printed_page = print_row["printed_page"] if print_row else None
        printed_target = printed_page + offset if printed_page is not None else None
        evidence = []
        if print_row:
            evidence.append("printed")
        if candidates:
            evidence.append("printed-ocr")
        if bookmark:
            evidence.append("bookmark")
        if manual:
            evidence.append("checked-scan" if "page" in manual else "checked-title")
        if manual:
            page, basis = manual.get("page", printed_target), ("checked-scan" if "page" in manual else "printed")
            require(page == printed_target, f"小节 {number} 的目录页码与正文扫描校对不符")
            title = manual.get("title") or print_row["title"]
            require(comparable(title) == comparable(print_row["title"]),
                    f"小节 {number} 的印刷目录标题与正文扫描校对不符")
        elif print_row:
            page, title, basis = printed_target, print_row["title"], "printed"
        else:
            page, title, basis = bookmark_page, bookmark["parsedTitle"], "bookmark"
        require(chapter["start"] <= page <= chapter["end"], f"小节 {number} 落在所属章之外")
        entry = {
            "id": number, "number": number, "title": title, "level": len(key),
            "page": page, "printedPage": printed_page, "bookmarkPage": bookmark_page,
            "sources": evidence, "basis": basis, "printed": print_row,
            "printedOcr": candidates, "bookmark": bookmark,
        }
        entry["ocrMatch"] = "number-only" if candidates else "number-unmatched"
        if print_row and any(
            candidate["tocPage"] == print_row["toc_physical"]
            and candidate["printedPage"] == printed_page
            and comparable(candidate["title"]) == comparable(title)
            for candidate in candidates
        ):
            entry["ocrMatch"] = "title-and-page"
        if manual:
            entry["checkedScan" if "page" in manual else "checkedTitle"] = manual
        chapter["sections"].append(entry)
        sections.append(entry)
    section_numbers = {entry["number"] for entry in sections}
    require(set(overrides) <= section_numbers, f"扫描校核含未知小节 {set(overrides) - section_numbers}")
    for entry in sections:
        parent = entry["number"].rsplit(".", 1)[0]
        require(entry["level"] == 2 or parent in section_numbers, f"小节 {entry['number']} 缺少上级标题")
    return sections


def add_chapter_evidence(chapters, chapter_bookmarks):
    for number, chapter in chapters.items():
        chapter["bookmark"] = chapter_bookmarks[number]
        require(chapter["bookmark"]["page"] == chapter["start"], f"第 {number} 章的书签和已审阅首页不符")


def page_owners(parts, chapters, total, offset):
    covers = [
        {"id": "front-matter", "title": "封面、书名页与版权页", "start": 1, "end": 3},
        {"id": "front-preface", "title": "前言与空白页", "start": 4, "end": 5},
        {"id": "front-contents", "title": "目录与空白页", "start": 6, "end": 15},
        {"id": "back-cover", "title": "封底", "start": total, "end": total},
    ]
    for part in parts:
        covers.append({
            "id": f"part-{part['id']}", "title": f"{part['title']}分隔页",
            "start": part["dividerStart"], "end": part["dividerEnd"],
        })
        part_chapters = [
            chapter for chapter in chapters.values() if chapter["part"] == part["id"]
        ]
        require(part_chapters[0]["start"] == part["start"] and part_chapters[-1]["end"] == part["end"],
                f"{part['title']}首末章和篇范围不符")
    files = [dict(item, file=f"{item['id']}.md") for item in covers]
    for chapter in chapters.values():
        require(chapter["start"] == chapter["printedStart"] + offset, f"第 {chapter['number']} 章的开始页映射不符")
        require(chapter["end"] == chapter["printedEnd"] + offset, f"第 {chapter['number']} 章的结束页映射不符")
        files.append({key: chapter[key] for key in ("id", "number", "title", "start", "end", "file")})
    files.sort(key=lambda item: item["start"])
    cursor = 1
    for item in files:
        require(item["start"] == cursor and item["end"] >= cursor, f"页码重叠或漏页，物理页 {cursor}，文件 {item['file']}")
        cursor = item["end"] + 1
    require(cursor == total + 1, "分章文件总覆盖范围与 PDF 页数不符")
    return files


def fence_for(lines):
    longest = max((len(runs[0]) for line in lines for runs in BACKTICKS.finditer(line)), default=0)
    return "`" * max(3, longest + 1)


def page_label(number, owner, offset):
    if "number" in owner:
        return str(number - offset)
    return ROMAN_LABELS.get(number)


def render_file(owner, records, sections, offset, source_href):
    number = owner.get("number")
    title = f"第 {number} 章 {owner['title']}" if number else owner["title"]
    out = [
        f"# {title}", "",
        f"物理页 {owner['start']}–{owner['end']}。文字区保留逐行 OCR。扫描原图保留表格、插图与公式的版面。", "",
        "[完整目录](TOC.md) · [表格索引](TABLES.md)", "",
    ]
    pages = []
    for page in range(owner["start"], owner["end"] + 1):
        record = records[page]
        label = page_label(page, owner, offset)
        ocr = f"pages/{page:04d}.json"
        image = record["image"]
        labels = f" · 印刷页 {label}" if label else ""
        out.extend([
            f'<a id="pdf-{page}"></a>', f"## PDF 第 {page} 页{labels}", "",
            f"[扫描原图]({image}) · [原 PDF]({source_href}#page={page}) · [OCR 文字、坐标及置信度]({ocr})", "",
        ])
        for section in sections.get(page, []):
            out.extend([
                f'<a id="section-{section["number"]}"></a>',
                f"{'#' * (section['level'] + 1)} {section['number']} {display_title(section['title'])}", "",
            ])
        lines = [line["text"] for line in record["lines"]]
        if lines:
            fence = fence_for(lines)
            out.extend([fence, *lines, fence, ""])
        else:
            out.extend(["（此页没有 OCR 文本。原图可查。）", ""])
        pages.append({
            "page": page, "label": label, "owner": owner["id"], "image": image, "ocr": ocr,
            "imageSha256": record["image_sha256"], "ocrSha256": record["ocr_sha256"], "lineCount": len(lines),
            "lowConfidenceLineCount": sum(line["confidence"] < 0.7 for line in record["lines"]),
            "file": owner["file"],
        })
    return "\n".join(out), pages


def render_printed_pages(records, rows, source_href):
    out = [
        "# 印刷目录 OCR", "",
        "逐页、先左栏后右栏。以下文字保留机器识别结果，包括未识别为目录条目的行。各页 JSON 保存原始检测顺序、框坐标和置信度。", "",
    ]
    for record in records:
        page = record["page"]
        out.extend([
            f'<a id="pdf-{page}"></a>', f"## PDF 第 {page} 页", "",
            f"[扫描原图]({record['image']}) · [原 PDF]({source_href}#page={page}) · [OCR 原始 JSON](pages/{page:04d}.json)", "",
        ])
        for column in ("左", "右"):
            lines = [row["text"] for row in rows if row["tocPage"] == page and row["column"] == column]
            fence = fence_for(lines)
            out.extend([f"### {column}栏", "", fence, *lines, fence, ""])
    return "\n".join(out)


def render_toc(parts, chapters, files, reference, has_body, source_href):
    out = [
        "# 《系统架构设计师教程（第2版）》目录", "",
        "正文印刷页换算为 PDF 物理页时加 15。页码跳转均使用从 1 起算的物理页。",
        "章名和章首经印刷目录与正文扫描核对。小节依据印刷目录逐条校对，并与 PDF 书签并录；单一来源、标题差异及页码差异均保留。",
        "[印刷目录 OCR 与原图](TOC-OCR.md) · [原始 PDF 书签及目录数据](outline.json)", "",
    ]
    if not has_body:
        out.extend(["当前为目录预览。页码链接直达原 PDF。", ""])

    def target(file, page, section=None):
        if not has_body:
            return f"{source_href}#page={page}"
        anchor = f"section-{section}" if section else f"pdf-{page}"
        return f"{file}#{anchor}"

    for owner in files:
        if owner["id"].startswith("front"):
            out.append(f"- [{owner['title']}]({target(owner['file'], owner['start'])}) · 物理页 {owner['start']}–{owner['end']}")
    out.append("")
    for part in parts:
        out.extend([
            f"## [{part['title']}]({target(part['file'], part['dividerStart'])})", "",
            f"分隔页 {part['dividerStart']}–{part['dividerEnd']}，正文物理页 {part['start']}–{part['end']}，印刷页 {part['printedStart']}–{part['printedEnd']}。", "",
        ])
        for chapter in chapters.values():
            if chapter["part"] != part["id"]:
                continue
            start, end = chapter["start"], chapter["end"]
            label = f"第 {chapter['number']} 章 {chapter['title']}"
            out.extend([
                f"### [{label}]({target(chapter['file'], start)})", "",
                f"物理页 {start}–{end} · 印刷页 {chapter['printedStart']}–{chapter['printedEnd']}。", "",
            ])
            for section in chapter["sections"]:
                number = section["number"]
                pad = "  " * (section["level"] - 2)
                qualifiers = []
                checked = section.get("checkedScan")
                printed_target = section["printedPage"] + reference["printed_page_offset"] if section["printedPage"] else None
                bookmark_target = section["bookmarkPage"]
                if checked:
                    qualifiers.append("正文扫描核对")
                elif "checkedTitle" in section:
                    qualifiers.append("印刷标题校订")
                elif "printed" not in section["sources"]:
                    qualifiers.append("仅见于书签")
                elif bookmark_target is None:
                    qualifiers.append("仅见于印刷目录")
                if printed_target is not None and bookmark_target is not None and printed_target != bookmark_target:
                    qualifiers.append(f"印刷所指物理页 {printed_target}，书签 {bookmark_target}")
                if section["bookmark"] and comparable(section["title"]) != comparable(section["bookmark"]["parsedTitle"]):
                    qualifiers.append(f"书签标题为「{display_title(section['bookmark']['parsedTitle'])}」")
                title = f"{number} {display_title(section['title'])}"
                info = " · " + " · ".join(qualifiers) if qualifiers else ""
                out.append(f"{pad}- [{title}]({target(chapter['file'], section['page'], number)}) · 物理页 {section['page']}{info}")
            out.append("")
    back = next(owner for owner in files if owner["id"] == "back-cover")
    out.extend([f"- [封底]({target(back['file'], back['start'])}) · 物理页 {back['start']}", ""])
    if reference["discrepancies"]:
        out.extend(["## 扫描核对记录", ""])
        for check in reference["discrepancies"]:
            label = check.get("number", check.get("entry", "前置页"))
            evidence = check.get("evidence")
            if not evidence:
                evidence = (
                    f"物理第{check['toc_physical']}页目录为「{check['printed_toc_title']}」，"
                    f"书签为「{check['bookmark_title']}」"
                )
            out.append(f"- {label} · {evidence}")
        out.append("")
    return "\n".join(out)


def expected_paths(args, doc, reference, checked, digest, run):
    parts, chapters = chapter_layout(reference)
    total, offset = len(doc), reference["printed_page_offset"]
    require(len(parts) == 2 and list(chapters) == list(range(1, 21)), "校核目录缺少篇章或次序有误")
    files = page_owners(parts, chapters, total, offset)
    raw, chapter_bookmarks, bookmark_sections = get_bookmarks(doc)
    require(set(chapter_bookmarks) == set(chapters), "PDF 书签章号与校核目录不一致")
    if not args.toc_only:
        expected_records = {f"{page:04d}.json" for page in range(1, total + 1)}
        actual_records = {path.name for path in (args.output / "pages").glob("*.json")}
        missing, unexpected = sorted(expected_records - actual_records), sorted(actual_records - expected_records)
        require(not (missing or unexpected),
                f"物理页记录集合不符。缺少 {len(missing)} 个（{', '.join(missing[:12])}）；多出 {len(unexpected)} 个（{', '.join(unexpected[:12])}）")
    selection = reference["toc_pages"] if args.toc_only else range(1, total + 1)
    render_samples = set(reference["toc_pages"]) | {chapter["start"] for chapter in chapters.values()}
    render_samples |= {spot["physical"] for spot in reference["spot_checks"]} | {1, 4, 75, total}
    records = {
        page: load_page(doc, args.output, page, digest, run, page in render_samples)
        for page in selection
    }
    toc_records = [records[page] for page in reference["toc_pages"]]
    rows, printed = extract_printed_toc(toc_records)
    add_chapter_evidence(chapters, chapter_bookmarks)
    sections = combine_sections(chapters, printed, bookmark_sections, checked, reference)
    source = {"filename": args.pdf.name, "sha256": digest, "pageCount": total}
    source_href = quote(os.path.relpath(args.pdf.resolve(), args.output.resolve()), safe="/")
    outline = {
        "version": 1, "source": source, "tocPages": reference["toc_pages"], "printedPageOffset": offset,
        "parts": parts, "chapters": list(chapters.values()), "bookmarks": raw,
        "printedOcrEntries": printed, "checkedPrintedRows": checked, "checkedDiscrepancies": reference["discrepancies"],
        "visualSpotChecks": reference["spot_checks"], "limitations": reference["limitations"],
    }
    artifacts = {
        "TOC.md": render_toc(parts, chapters, files, reference, not args.toc_only, source_href),
        "TOC-OCR.md": render_printed_pages(toc_records, rows, source_href),
        "outline.json": json_text(outline),
    }
    summary = {
        "sourcePageCount": total, "checkedPageCount": len(records),
        "renderRecheckedPages": sorted(set(records) & render_samples), "nativeBookmarks": len(raw),
        "parts": len(parts), "chapters": len(chapters), "sections": len(sections),
        "printedOcrSectionNumbers": sum("printed-ocr" in section["sources"] for section in sections),
        "printedOcrTitleAndPageMatches": sum(section["ocrMatch"] == "title-and-page" for section in sections),
        "printedOcrAndBookmarkSections": sum(
            {"printed-ocr", "bookmark"} <= set(section["sources"]) for section in sections
        ),
        "printedWithoutBookmark": sum("bookmark" not in section["sources"] for section in sections),
        "bookmarksWithoutPrint": sum("printed" not in section["sources"] for section in sections),
        "bookmarksWithoutOcrMatch": sum(
            "bookmark" in section["sources"] and "printed-ocr" not in section["sources"] for section in sections
        ),
        "scanCheckedDifferences": len(reference["discrepancies"]),
    }
    if args.toc_only:
        return artifacts, summary
    pages = []
    by_page = defaultdict(list)
    for section in sections:
        by_page[section["page"]].append(section)
    for owner in files:
        markdown, owner_pages = render_file(owner, records, by_page, offset, source_href)
        artifacts[owner["file"]] = markdown
        pages.extend(owner_pages)
    require([page["page"] for page in pages] == list(range(1, total + 1)), "生成文件中的物理页顺序或唯一性异常")
    summary.update(
        chapterPages=sum(chapter["end"] - chapter["start"] + 1 for chapter in chapters.values()),
        ocrLines=sum(page["lineCount"] for page in pages),
        zeroLinePages=[page["page"] for page in pages if not page["lineCount"]],
        lowConfidenceLines=sum(page["lowConfidenceLineCount"] for page in pages),
    )
    manifest = {
        "version": 1, "source": source, "pageCount": total, "ocr": run, "toc": "TOC.md",
        "tocOcr": "TOC-OCR.md", "outline": "outline.json", "printedPageOffset": offset,
        "parts": parts, "chapters": list(chapters.values()), "files": files, "pages": pages,
        "validation": summary,
    }
    artifacts["manifest.json"] = json_text(manifest)
    return artifacts, summary


def main(args):
    digest = file_hash(args.pdf)
    reference = read_json(args.reference)
    require(reference["source_sha256"] == digest, "人工核对目录与输入 PDF 的 SHA-256 不符")
    checked = read_json(args.printed_rows)
    require(checked["source_sha256"] == digest and checked["toc_physical_pages"] == reference["toc_pages"],
            "逐条校对目录的来源或页数与输入 PDF 不符")
    run = read_json(args.output / "ocr-run.json")
    require(run["source_sha256"] == digest, "OCR 来源信息与输入 PDF 的 SHA-256 不符")
    settings = {key: value for key, value in run.items() if key not in {"run_id", "source", "pages"}}
    serial = json.dumps(settings, ensure_ascii=False, sort_keys=True).encode("utf-8")
    require(hashlib.sha256(serial).hexdigest() == run["run_id"], "OCR 运行配置和摘要不符")
    require(pymupdf.VersionBind == run["packages"]["pymupdf"], "组装需要与 OCR 相同版本的 PyMuPDF 来重算扫描样本")
    with pymupdf.open(args.pdf) as doc:
        require(len(doc) == reference["pdf_page_count"] == run["pages"], "PDF、校核资料和 OCR 运行页数不符")
        artifacts, summary = expected_paths(args, doc, reference, checked, digest, run)
    if not args.toc_only:
        chapter_files = {path.name for path in args.output.glob("chapter-*.md")}
        require(chapter_files <= artifacts.keys(), f"发现未纳入清单的分章文件 {chapter_files - artifacts.keys()}")
    if args.verify:
        for name, expected in artifacts.items():
            file = args.output / name
            require(file.is_file() and file.read_text(encoding="utf-8") == expected, f"组装产物缺失或内容不符 {file}")
    else:
        require(not args.toc_only or not (args.output / "manifest.json").exists(),
                "完整清单已经存在，目录预览不会覆盖现有完整目录")
        for name, content in artifacts.items():
            atomic_text(args.output / name, content)
    print(json_text(summary), end="")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pdf", type=Path, default=BOOK)
    parser.add_argument("--reference", type=Path, default=REFERENCE)
    parser.add_argument("--printed-rows", type=Path, default=PRINTED_ROWS)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--toc-only", action="store_true", help="仅需 9 张目录页 OCR，生成可查看的目录预览")
    parser.add_argument("--verify", action="store_true", help="重算并核对所有产物内容")
    args = parser.parse_args()
    try:
        with (args.output / ".assemble.lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            if args.toc_only:
                main(args)
            else:
                with (args.output / ".ocr.lock").open("a") as ocr_lock:
                    fcntl.flock(ocr_lock, fcntl.LOCK_SH)
                    main(args)
    except (OSError, ValueError, KeyError, TypeError) as error:
        parser.exit(1, f"{error}\n")
