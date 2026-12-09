#!/usr/bin/env python3
"""Extract product series / variants from the catalogue into English JSON for the site.

Sources, cross-checked:
  • PDF text layer  — positions (which label a value belongs to, table rows/columns, page blocks);
  • CorelDRAW text  — `metadata/textinfo.xml` inside each .cdr: the designer's exact strings.
    Every model code and value must appear there verbatim or the field is flagged;
  • 300 dpi crops   — of every block, from the rebuilt pages, for visual review (reports/…/crops);
  • images manifest — from 03-process-images: images are attached by page position only.
English: label glossary + `translations.json` (reviewable translation memory). A string without
an entry is NOT published; it is listed in reports/translation-todo.json instead.
Output: src/data/ holds only what the site may show (English). The Chinese originals and review
notes go to reports/source/ (git-ignored, local only) so they can never ship in the repo or a bundle.

    .venv/bin/python scripts/04-extract-catalog/extract_catalog.py --only 01:4,04:2
"""
from __future__ import annotations

import argparse
import csv
import difflib
import html
import json
import os
import re
import sys
import zipfile
from collections import defaultdict

import fitz

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "lib"))
import catalog_sources as CS  # noqa: E402

DATA_OUT = os.path.join(CS.ROOT, "src", "data")
REPORTS = os.path.join(CS.ROOT, "reports")
TM_PATH = os.path.join(HERE, "translations.json")
PRIVATE_OUT = os.path.join(REPORTS, "source")  # Chinese originals + review notes: local only (reports/ is git-ignored)
IMAGES_MANIFEST = os.path.join(CS.PROCESSED, "images", "manifest.json")
PAGES_MANIFEST = os.path.join(CS.PROCESSED, "catalogs", "manifest.json")

MODEL_RE = re.compile(r"JLS[-‐–—]?\s?[A-Z0-9]+(?:[-‐–—][A-Z0-9]+)*")
CJK = re.compile(r"[㐀-鿿豈-﫿　-〿＀-￯]")
CJK_IDEO = re.compile(r"[㐀-鿿豈-﫿]")
FORBIDDEN = re.compile(r"价格|报价|单价|¥|￥|RMB|元/|起订|MOQ|交期|交货期|lead\s*time", re.I)
# Owner's rule: the only patent on the site is the design patent of JLS-XT2223A48, published only where
# the catalogue prints it on that product's page. Every other series gets none.
PATENTS = {"JLS-XT2223A48": "ZL 2021 3 0705892.6"}
NON_LISTED_CERTS = re.compile(r"\b(UL|cUL|CB|ENEC|CCC|FCC|EMC|SAA|TUV|TÜV|E\d{6})\b")

# label (normalised: no spaces, colons, brackets) -> spec key
LABELS = {
    "型号": "model", "产品型号": "model",
    "功率": "power", "产品功率": "power",
    "电压": "voltage",
    "色温": "lightColour", "产品色温": "lightColour",
    "控制方式": "control",
    "工作温度": "operatingTemp",
    "发光角度": "beamAngle",
    "芯片品牌": "ledChips",
    "规格尺寸": "dimensions", "单个尺寸": "moduleSize",
    "开孔尺寸": "cutout",
    "防护等级": "ipRating",
    "材质": "material",
    "备注": "notes", "备份": "notes",   # 备份 = designer's typo for 备注 in the CorelDRAW text
    "推荐工作电压": "recommendedVoltage",
    "功率因数典型值": "powerFactor",
    "输入电压范围": "inputVoltageRange",
    "输入电流": "inputCurrent",
    "效率典型值": "efficiency",
    "最大输入功率": "maxInputPower",
    "默认电流": "defaultCurrent",
    "最大外壳温度": "maxCaseTemp",
    "输入电压": "inputVoltage",
    "总谐波失真典型值": "thd",
}
SPEC_EN = {
    "model": "Model", "power": "Power", "voltage": "Voltage", "lightColour": "Light colour / CCT",
    "control": "Control", "operatingTemp": "Operating temperature", "beamAngle": "Beam angle",
    "ledChips": "LED chips", "dimensions": "Dimensions", "moduleSize": "Module size", "cutout": "Cut-out",
    "ipRating": "IP rating", "material": "Material", "notes": "Notes",
    "recommendedVoltage": "Recommended operating voltage", "powerFactor": "Power factor (typ.)",
    "inputVoltageRange": "Input voltage range", "inputCurrent": "Input current", "efficiency": "Efficiency (typ.)",
    "maxInputPower": "Max. input power", "defaultCurrent": "Default current", "maxCaseTemp": "Max. case temperature",
    "inputVoltage": "Input voltage", "thd": "THD (typ.)",
}
SPEC_ORDER = list(SPEC_EN)
VARIANT_KEYS = ("power", "dimensions", "moduleSize", "cutout", "beamAngle")
PUNCT = {":", "：", "):", ")", "(", "（", "）", "）："}
SECTION_HEADS = {"产品描述": "description", "产品特点": "features", "参数规格": "parameters",
                 "技术参数": "parameters"}


def norm(s: str) -> str:
    return re.sub(r"[\s:：()（）]", "", s or "")


def slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


# --------------------------------------------------------------------------- CorelDRAW text
def cdr_streams(cdr_path: str) -> list[str]:
    x = zipfile.ZipFile(cdr_path).read("metadata/textinfo.xml").decode("utf-8", "ignore")
    out = []
    for m in re.finditer(r"<TextStream>(.*?)</TextStream>", x, re.S):
        s = ""
        for br, t in re.findall(r'<TextRun[^>]*break="(\w+)"[^>]*>(.*?)</TextRun>', m.group(1), re.S):
            s += ("\n" if br in ("para", "line") and s else "") + html.unescape(t)
        out.append(s)
    return out


class CdrText:
    def __init__(self, streams: list[str]):
        self.streams = streams
        self.norm = [re.sub(r"\s", "", s) for s in streams]
        self.blob = "\x00".join(self.norm)

    def has(self, s: str) -> bool:
        n = re.sub(r"\s", "", s)
        return bool(n) and n in self.blob

    def best(self, s: str, min_ratio: float = 0.8):
        """Stream that best matches a (possibly scrambled) PDF region; (text, ratio)."""
        n = re.sub(r"\s", "", s)
        if not n:
            return None, 0.0
        best, br = None, 0.0
        for raw, ns in zip(self.streams, self.norm):
            if abs(len(ns) - len(n)) > max(8, len(n) * 0.4):
                continue
            r = difflib.SequenceMatcher(None, n, ns, autojunk=False).ratio()
            if r > br:
                best, br = raw, r
        return (best, br) if br >= min_ratio else (None, br)


# --------------------------------------------------------------------------- translation memory
class TM:
    def __init__(self, path: str):
        self.path = path
        d = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
        self.phrases = d.get("phrases", {})
        self.texts = {norm(k): v for k, v in d.get("texts", {}).items()}
        self.missing: dict = {}

    def text(self, zh: str, where: str):
        """Whole-string translation (names, descriptions, bullets). None if not in memory."""
        k = norm(zh)
        if not k:
            return None
        if k in self.texts:
            return self.texts[k]
        if not CJK_IDEO.search(zh):
            return zh.strip()
        self.missing.setdefault(zh.strip(), where)
        return None

    def value(self, key: str, zh: str, where: str):
        """Spec value: deterministic formatting + phrase glossary; None if CJK would remain."""
        s = zh.replace("\n", " ").strip()
        if not s:
            return None
        whole = self.texts.get(norm(s))
        if whole is not None:
            return whole
        s = re.sub(r"\s*/\s*", "/", s) if key not in ("power",) else re.sub(r"\s*/\s*", " / ", s)
        for zh_p in sorted(self.phrases, key=len, reverse=True):
            s = s.replace(zh_p, self.phrases[zh_p])
        s = re.sub(r"(-?\d+)\s*℃\s*[-~～]\s*(-?\d+)\s*℃", r"\1 °C to +\2 °C", s)
        s = re.sub(r"(\d)\s*-\s+(\d)|(\d)\s+-\s*(\d)", lambda m: (m.group(1) or m.group(3)) + "-" + (m.group(2) or m.group(4)), s)
        s = re.sub(r"(\d)\s*℃", r"\1 °C", s)
        s = s.replace("Φ", "Ø").replace("φ", "Ø")
        if key in ("dimensions", "moduleSize", "cutout"):
            s = re.sub(r"\s*\*\s*", " × ", s)
            s = re.sub(r"(\d)mm", r"\1 mm", s)
        if key == "material":
            s = re.sub(r"\s*\+\s*", " + ", s)
        s = s.replace("OFF/ON", "On/Off")
        s = re.sub(r"(On/Off)\s{1,}(DMX512)", r"\1, \2", s)
        s = re.sub(r"\s{2,}", " ", s).strip()
        if CJK.search(s):
            self.missing.setdefault(zh.strip(), where)
            return None
        return s


# --------------------------------------------------------------------------- page geometry
def spans_of(page: fitz.Page, side: int) -> list[dict]:
    W = page.rect.width
    out = []
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            for s in l["spans"]:
                t = s["text"]
                if not t.strip():
                    continue
                x0, y0, x1, y1 = s["bbox"]
                if int(((x0 + x1) / 2) // (W / 2)) != side:
                    continue
                out.append({"x0": x0 - side * W / 2, "x1": x1 - side * W / 2, "y0": y0, "y1": y1,
                            "size": s["size"], "text": t})
    return out


def cy(s):
    return (s["y0"] + s["y1"]) / 2


def same_row(a, b, tol=5.0):
    return abs(cy(a) - cy(b)) <= tol


def join_spans(spans: list[dict]) -> str:
    """Spans of one cell -> text: lines top-down, spans left-right, space only for real gaps."""
    lines: list[list[dict]] = []
    for s in sorted(spans, key=lambda s: (cy(s), s["x0"])):
        for ln in lines:
            if abs(cy(ln[0]) - cy(s)) <= 2.6:
                ln.append(s)
                break
        else:
            lines.append([s])
    texts = []
    for ln in sorted(lines, key=lambda l: min(cy(s) for s in l)):
        t, prev = "", None
        for s in sorted(ln, key=lambda s: s["x0"]):
            t += (" " if prev is not None and s["x0"] - prev > 2.0 and not t.endswith(" ") else "") + s["text"]
            prev = s["x1"]
        texts.append(t.strip())
    return "\n".join(texts)


def cells_by_column(spans: list[dict], gap: float = 20.0) -> list[list[dict]]:
    cols: list[list[dict]] = []
    for s in sorted(spans, key=lambda s: s["x0"]):
        if cols and s["x0"] - max(c["x1"] for c in cols[-1]) < gap:
            cols[-1].append(s)
        else:
            cols.append([s])
    return cols


class Label:
    def __init__(self, spans, key, text):
        self.spans, self.key, self.text = spans, key, text
        self.x0 = min(s["x0"] for s in spans)
        self.x1 = max(s["x1"] for s in spans)
        self.y0 = min(s["y0"] for s in spans)
        self.y1 = max(s["y1"] for s in spans)
        self.values: list[dict] = []

    @property
    def cy(self):
        return (self.y0 + self.y1) / 2


def classify_spans(spans):
    furniture, annot, big, mid, small = [], [], [], [], []
    for s in spans:
        t = s["text"].strip()
        if s["y1"] < 68 or (s["y0"] > 765 and re.fullmatch(r"\d{1,3}", t)):
            furniture.append(s)
        elif s["size"] <= 6.5 and re.fullmatch(r"[\d.*/×xX ]+(mm)?", t):
            annot.append(s)
        elif s["size"] >= 14:
            big.append(s)
        elif s["size"] >= 10.5:
            mid.append(s)
        else:
            small.append(s)
    return furniture, annot, big, mid, small


def find_labels(mid: list[dict]):
    """Greedy longest match of known labels over consecutive 12 pt spans in a row."""
    rows: list[list[dict]] = []
    for s in sorted(mid, key=lambda s: (cy(s), s["x0"])):
        for r in rows:
            if same_row(r[0], s):
                r.append(s)
                break
        else:
            rows.append([s])
    labels, rest, heads = [], [], []
    for r in rows:
        r.sort(key=lambda s: s["x0"])
        i = 0
        while i < len(r):
            hit = None
            for j in range(min(len(r), i + 5), i, -1):
                grp = r[i:j]
                if any(grp[k + 1]["x0"] - grp[k]["x1"] > 12 for k in range(len(grp) - 1)):
                    continue
                n = norm("".join(s["text"] for s in grp))
                if n in LABELS:
                    hit = (j, Label(grp, LABELS[n], n))
                    break
                if n in SECTION_HEADS and j == i + 1:
                    hit = (j, ("head", grp))
                    break
            if hit:
                if isinstance(hit[1], Label):
                    labels.append(hit[1])
                else:
                    heads.append(hit[1][1][0])
                i = hit[0]
            else:
                rest.append(r[i])
                i += 1
    return labels, rest, heads


def merge_row_text(spans) -> list[tuple[str, dict]]:
    """Group spans into visual rows -> [(text, bbox-span)]."""
    rows: list[list[dict]] = []
    for s in sorted(spans, key=lambda s: (cy(s), s["x0"])):
        for r in rows:
            if same_row(r[0], s, 6):
                r.append(s)
                break
        else:
            rows.append([s])
    out = []
    for r in rows:
        r.sort(key=lambda s: s["x0"])
        t = "".join(s["text"] for s in r)
        out.append((re.sub(r"\s+", " ", t).strip(), {"x0": min(s["x0"] for s in r), "x1": max(s["x1"] for s in r),
                                                      "y0": min(s["y0"] for s in r), "y1": max(s["y1"] for s in r),
                                                      "size": max(s["size"] for s in r)}))
    return out


# --------------------------------------------------------------------------- one half page
def parse_half(page: fitz.Page, side: int) -> dict:
    spans = spans_of(page, side)
    furniture, annot, big, mid, small = classify_spans(spans)
    labels, mid_rest, heads15 = find_labels(mid)
    # 15 pt section heads ("产品描述") come in as `big`
    heads = list(heads15)
    titles = []
    for s in big:
        if norm(s["text"]) in SECTION_HEADS:
            heads.append(s)
        else:
            titles.append(s)
    title_rows = merge_row_text(titles)
    values = [v for v in small + mid_rest if v["text"].strip() not in PUNCT]
    captions = [s for s in small if 8.5 <= s["size"] < 10.5 and (CJK_IDEO.search(s["text"]) or "LED" in s["text"])]
    values = [s for s in values if not any(s is c for c in captions)]
    return {"labels": labels, "values": values, "heads": heads, "titles": title_rows,
            "caption_spans": captions, "captions": merge_row_text(captions), "spans": spans, "mid": mid}


def detect_tables(half: dict) -> list[dict]:
    labels, values = half["labels"], half["values"]
    rows = defaultdict(list)
    for L in labels:
        rows[round(L.cy / 6)].append(L)
    tables = []
    for _, row in rows.items():
        row.sort(key=lambda L: L.x0)
        if len(row) < 3 or row[0].key != "model":
            continue
        m0 = row[0]
        same_line_models = [v for v in values if abs(cy(v) - m0.cy) < 9 and MODEL_RE.search(v["text"])]
        below = [v for v in values if MODEL_RE.fullmatch(v["text"].strip()) and v["y0"] > m0.y1
                 and v["x0"] < row[1].x0 - 5]
        if same_line_models or len(below) < 2:
            continue
        below.sort(key=cy)
        # table ends at the first label row below the last model row
        last = cy(below[-1])
        later = [L for L in labels if L.y0 > last + 4]
        end = min((L.y0 for L in later), default=10_000) - 2
        tables.append({"header": row, "models": below, "y0": m0.y0, "y1": end})
    return tables


def parse_table(t: dict, values: list[dict]) -> list[dict]:
    header = t["header"]
    centres = [((L.x0 + L.x1) / 2, L) for L in header]
    inside = [v for v in values if t["header"][0].y1 < cy(v) < t["y1"]]
    mcent = [cy(m) for m in t["models"]]
    bounds = [(mcent[i - 1] + mcent[i]) / 2 for i in range(1, len(mcent))]
    grid = defaultdict(list)
    # cluster each column's spans into cells (stacked lines with small gaps)
    for v in inside:
        col = min(centres, key=lambda c: abs(c[0] - (v["x0"] + v["x1"]) / 2))[1].key
        grid[col].append(v)
    rows = [dict() for _ in mcent]
    for col, sp in grid.items():
        cells: list[list[dict]] = []
        for s in sorted(sp, key=lambda s: s["y0"]):
            if cells and s["y0"] - max(c["y1"] for c in cells[-1]) < 1.5 and \
                    abs(s["x0"] - min(c["x0"] for c in cells[-1])) < 12:
                cells[-1].append(s)
            elif cells and same_row(cells[-1][-1], s, 3):
                cells[-1].append(s)
            else:
                cells.append([s])
        for c in cells:
            yc = sum(cy(s) for s in c) / len(c)
            ri = sum(1 for b in bounds if yc > b)
            prev = rows[ri].get(col, "")
            rows[ri][col] = (prev + "\n" if prev else "") + join_spans(c)
    return rows


def assign_values(labels: list[Label], values: list[dict]) -> list[dict]:
    """Attach value spans to the nearest label to their left on the same visual row."""
    leftover = []
    for v in values:
        c = cy(v)
        cands = [L for L in labels if abs(L.cy - c) <= 9.5 and L.x0 + 4 < v["x0"]]
        if not cands:
            leftover.append(v)
            continue
        L = max(cands, key=lambda L: (L.x0, -abs(L.cy - c)))
        L.values.append(v)
    return leftover


# --------------------------------------------------------------------------- series building
def split_models(text: str) -> list[str]:
    return [m.replace("‐", "-").replace("–", "-").replace("—", "-") for m in MODEL_RE.findall(text)]


def label_cells(L: Label) -> list[str]:
    return [join_spans(c) for c in cells_by_column(L.values)]


def label_text(L: Label) -> str:
    return join_spans(L.values)


def flat(s: str) -> str:
    """Join wrapped lines: no space after a slash/hyphen, else one space."""
    parts = [p.strip().strip(":：").strip() for p in s.split("\n") if p.strip().strip(":：").strip()]
    out = ""
    for p in parts:
        out += ("" if not out or out.endswith(("/", "-", "、")) else " ") + p
    return re.sub(r"\s*[:：]\s*(?=\+|/|$)", " ", out).strip()


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--only", help="e.g. 01:4,04:2 ; default = everything")
    ap.add_argument("--crop-dpi", type=int, default=300)
    args = ap.parse_args()
    only = CS.parse_only(args.only)
    tm = TM(TM_PATH)
    images = json.load(open(IMAGES_MANIFEST)) if os.path.exists(IMAGES_MANIFEST) else {}
    pages_m = json.load(open(PAGES_MANIFEST)).get("pages", {}) if os.path.exists(PAGES_MANIFEST) else {}
    crop_dir = os.path.join(REPORTS, "pilot" if only else "catalog", "crops")
    os.makedirs(crop_dir, exist_ok=True)
    os.makedirs(os.path.join(DATA_OUT, "products"), exist_ok=True)

    catalog_path = os.path.join(DATA_OUT, "catalog.json")
    catalog_src_path = os.path.join(PRIVATE_OUT, "catalog.json")
    catalog = {"sections": {}, "series": {}}  # a full run rebuilds it; a partial run merges into the last one
    for cp in (catalog_src_path, catalog_path) if only is not None else ():
        if os.path.exists(cp):
            catalog = json.load(open(cp))
            break
    os.makedirs(os.path.join(PRIVATE_OUT, "products"), exist_ok=True)
    review_rows, all_series = [], []

    for sec in CS.sections():
        if not sec.pdf or not sec.cdr:
            continue
        if only is not None and sec.prefix not in only:
            continue
        doc = fitz.open(sec.pdf)
        W, H = doc[0].rect.width, doc[0].rect.height
        cdr = CdrText(cdr_streams(sec.cdr))
        sec_entry = catalog["sections"].setdefault(sec.slug, {"slug": sec.slug, "title": sec.title,
                                                               "order": sec.order, "categories": []})
        hero_title = None  # latest category heading seen in reading order
        for s in range(1, doc.page_count + 1):
            labels_pp = CS.page_labels(doc[s - 1])
            for side in (0, 1):
                half = parse_half(doc[s - 1], side)
                pid = CS.page_id(sec, s, side, labels_pp[side])
                # --- category heroes (big title + blurb) ---------------------------------
                for t, bb in list(half["titles"]):
                    if not CJK_IDEO.search(t):
                        tail = [x for x in half["mid"] if abs(cy(x) - (bb["y0"] + bb["y1"]) / 2) < 10
                                and 0 <= x["x0"] - bb["x1"] < 60 and CJK_IDEO.search(x["text"])]
                        if tail:
                            t = t + " " + "".join(x["text"].strip() for x in sorted(tail, key=lambda x: x["x0"]))
                            for x in tail:
                                x["_title"] = True
                    model_lines = [v for v in half["values"] + [x for x in half["spans"] if x["size"] >= 10.5]
                                   if MODEL_RE.fullmatch(v["text"].strip()) and 0 < v["y0"] - bb["y1"] < 120]
                    if not model_lines and CJK_IDEO.search(t) and bb["y0"] > 200 and bb["size"] >= 18:
                        hero_title = (re.sub(r"\s+", "", t).replace("LED", "LED "), pid)
                        if not CS.selected(sec, s, only):
                            continue
                        blurb = "".join(x["text"] for x in sorted(
                            (x for x in half["spans"] if 10.5 <= x["size"] < 14 and -10 < x["y0"] - bb["y1"] < 80
                             and not x.get("_title")
                             and CJK_IDEO.search(x["text"]) and x["x0"] < bb["x0"] + 300), key=lambda x: (cy(x), x["x0"])))
                        if blurb:  # the designer's full sentence (PDF may wrap/clip it)
                            full = next((st for st in cdr.streams if re.sub(r"\s", "", blurb)[-6:] in re.sub(r"\s", "", st)
                                         and len(st) < 200 and len(st) >= len(blurb.strip())), None)
                            blurb = re.sub(r"\s+", "", full) if full else blurb
                        cat = {"nameSource": hero_title[0], "name": tm.text(hero_title[0], f"{pid} category"),
                               "blurbSource": blurb or None,
                               "blurb": tm.text(blurb, f"{pid} blurb") if blurb else None,
                               "page": pid}
                        known = [i for i, c in enumerate(sec_entry["categories"]) if c.get("nameSource") == hero_title[0]]
                        if known:  # refresh, so translation fixes reach categories kept from an earlier run
                            sec_entry["categories"][known[0]] = cat
                        else:
                            sec_entry["categories"].append(cat)
                if not CS.selected(sec, s, only):
                    continue
                series_here = build_series(sec, s, side, pid, half, cdr, tm, hero_title, images, pages_m, W, H)
                page_txt = re.sub(r"\s", "", "".join(x["text"] for x in half["spans"]))
                for ser in series_here:
                    ser["patent"] = None
                    for m in ser["models"]:
                        num = PATENTS.get(m)
                        if num and cdr.has(f"外观专利号：{num}") and re.sub(r"\s", "", num) in page_txt:
                            ser["patent"] = {"label": "Design patent", "number": num}
                        elif num:
                            ser["flags"].append(f"patent {num} of {m} not printed on its page — not published")
                all_series.extend(series_here)

    # --- write ---------------------------------------------------------------------------
    model_pages = defaultdict(list)
    for ser in all_series:
        for m in ser["models"]:
            model_pages[m].append(ser["page"]["pageId"])
    # Owner's decision (2026-12-09): a model code printed for two different products keeps only the product
    # that comes first in the catalogue; later ones are left out of the site until the factory confirms.
    all_series.sort(key=lambda ser: ser["order"])
    seen_models: dict = {}
    kept, dropped = [], []
    for ser in all_series:
        dup = [m for m in ser["models"] if m in seen_models]
        if dup:
            if len(dup) < len(ser["models"]):
                raise SystemExit(f"{ser['id']}: only some models ({dup}) repeat — decide by hand")
            dropped.append({"id": ser["id"], "page": ser["page"]["pageId"], "models": ser["models"],
                            "name": ser["name"], "first_printed_on": [seen_models[m] for m in dup]})
            continue
        for m in ser["models"]:
            seen_models[m] = ser["page"]["pageId"]
            if len(model_pages[m]) > 1:
                ser["flags"].append(f"model {m} is also printed for another product on "
                                    f"{', '.join(model_pages[m][1:])} — that one is left out (kept the first)")
        kept.append(ser)
    all_series = kept
    json.dump(dropped, open(os.path.join(PRIVATE_OUT, "left-out-duplicate-models.json"), "w", encoding="utf-8"),
              indent=2, ensure_ascii=False)
    for d in dropped:
        print(f"left out {d['id']} ({d['page']}, {d['name']}): model {', '.join(d['models'])} first printed on "
              f"{', '.join(d['first_printed_on'])}")
        crop = os.path.join(crop_dir, f"{d['id']}.jpg")
        if os.path.exists(crop):
            os.remove(crop)
    seen_ids: dict = {}
    for ser in all_series:
        if ser["id"] in seen_ids:
            ser["flags"].append(f"model also printed on {seen_ids[ser['id']]} — id suffixed")
            ser["id"] = f"{ser['id']}-{ser['page']['pageId']}"
        seen_ids[ser["id"]] = ser["page"]["pageId"]
    for ser in all_series:   # after ids are unique, so two products with one printed model keep separate crops
        crop_block(None, None, ser, crop_dir, args.crop_dpi)
    if only is None:  # full run: a series that no longer exists must not linger in the site data
        keep = {f"{ser['id']}.json" for ser in all_series}
        for d in (os.path.join(DATA_OUT, "products"), os.path.join(PRIVATE_OUT, "products")):
            for fn in os.listdir(d):
                if fn.endswith(".json") and fn not in keep:
                    os.remove(os.path.join(d, fn))
    for ser in all_series:
        public = public_view(ser)
        json.dump(public, open(os.path.join(DATA_OUT, "products", f"{ser['id']}.json"), "w", encoding="utf-8"),
                  indent=2, ensure_ascii=False)
        json.dump(private_view(ser), open(os.path.join(PRIVATE_OUT, "products", f"{ser['id']}.json"), "w",
                                          encoding="utf-8"), indent=2, ensure_ascii=False)
        catalog["series"][ser["id"]] = {"id": ser["id"], "section": ser["section"], "name": public["name"],
                                        "productType": ser["productType"], "models": ser["models"],
                                        "order": ser["order"], "page": ser["page"]["pageId"]}
        for v in ser["variants"]:
            review_rows.append(review_row(ser, v))
    json.dump(catalog, open(catalog_src_path, "w", encoding="utf-8"), indent=2, ensure_ascii=False)
    public_catalog = {
        "sections": {k: {**v, "categories": [{x: c.get(x) for x in ("name", "blurb", "page")} for c in v["categories"]]}
                     for k, v in catalog["sections"].items()},
        "series": catalog["series"],
    }
    json.dump(public_catalog, open(catalog_path, "w", encoding="utf-8"), indent=2, ensure_ascii=False)
    os.makedirs(REPORTS, exist_ok=True)
    review_path = os.path.join(REPORTS, "products-review.csv")
    write_review(review_path, review_rows, merge=only is not None)
    json.dump(tm.missing, open(os.path.join(REPORTS, "translation-todo.json"), "w", encoding="utf-8"),
              indent=1, ensure_ascii=False)
    n_flags = sum(len(s["flags"]) for s in all_series)
    print(f"{len(all_series)} series, {sum(len(s['variants']) for s in all_series)} variants, "
          f"{n_flags} review flags, {len(tm.missing)} strings awaiting translation")
    print(f"→ {os.path.relpath(DATA_OUT, CS.ROOT)}/products/*.json (public), "
          f"{os.path.relpath(PRIVATE_OUT, CS.ROOT)}/ (Chinese originals + review notes), {os.path.relpath(review_path, CS.ROOT)}")


def build_series(sec, spread, side, pid, half, cdr: CdrText, tm: TM, hero_title, images, pages_m, W, H) -> list[dict]:
    labels, values = half["labels"], list(half["values"])
    tables = detect_tables(half)
    table_rows = []
    for t in tables:
        rows = parse_table(t, values)
        inside = {id(v) for v in values if t["header"][0].y1 < cy(v) < t["y1"]}
        values = [v for v in values if id(v) not in inside]
        table_rows.append((t, rows))
    header_ids = {id(L) for t in tables for L in t["header"]}
    kv_labels = [L for L in labels if id(L) not in header_ids]
    leftover = assign_values(kv_labels, values)
    # product captions: 9 pt "LED" + 12 pt name (e.g. "LED 方形壁灯", "工程隧道灯") not used as a value
    half["captions"] = merge_row_text(half["caption_spans"] + [
        v for v in leftover if 8.5 <= v["size"] < 14 and CJK_IDEO.search(v["text"]) and not MODEL_RE.search(v["text"])])

    # --- anchors: model labels with a value, tables, description-page titles ---------------
    anchors = []
    for L in kv_labels:
        if L.key == "model" and L.values:
            anchors.append({"kind": "kv", "y": L.y0, "label": L})
    for t, rows in table_rows:
        anchors.append({"kind": "table", "y": t["y0"], "table": t, "rows": rows})
    desc_title = None
    for t, bb in half["titles"]:
        model_lines = [x for x in half["spans"] if MODEL_RE.fullmatch(x["text"].strip()) and 0 < x["y0"] - bb["y1"] < 120
                       and x["size"] >= 10.5]
        if model_lines and bb["y0"] < 200 and not any(a["kind"] != "title" and a["y"] < bb["y0"] for a in anchors):
            if desc_title is None:
                desc_title = {"kind": "title", "y": bb["y0"], "model": model_lines[0]["text"].strip(), "rows": []}
                anchors.append(desc_title)
            desc_title["rows"].append((t, bb))
    if desc_title is not None:
        tm_models = set(split_models(desc_title["model"]))
        anchors = [a for a in anchors if not (a["kind"] == "kv" and set(split_models(label_text(a["label"]))) <= tm_models)]
    if not anchors:
        return []
    anchors.sort(key=lambda a: a["y"])
    # kv labels -> block (nearest anchor at/above; else the first one)
    blocks = [{"anchor": a, "labels": [], "y_top": None, "y_bot": a["y"]} for a in anchors]

    def block_for(y):
        idx = 0
        for i, a in enumerate(anchors):
            if a["y"] <= y + 6:
                idx = i
        return blocks[idx]

    for L in kv_labels:
        if L.values or L.key == "model":
            b = block_for(L.y0)
            b["labels"].append(L)
            b["y_bot"] = max(b["y_bot"], L.y1, max((v["y1"] for v in L.values), default=0))
    for b in blocks:
        a = b["anchor"]
        if a["kind"] == "table":
            b["y_bot"] = max(b["y_bot"], a["table"]["y1"])
        if a["kind"] == "title":   # description page: the product owns the rest of the half page
            b["y_bot"] = max([b["y_bot"]] + [x["y1"] for x in half["spans"] if x["y1"] < 0.93 * H])
    prev_bot = min(68.0, anchors[0]["y"] - 6)
    for b in blocks:
        b["y_top"] = prev_bot
        prev_bot = b["y_bot"]

    out = []
    for bi, b in enumerate(blocks):
        ser = make_series(sec, spread, side, pid, b, bi, half, leftover, cdr, tm, hero_title)
        if ser is None:
            continue
        attach_images(ser, b, blocks, sec, spread, side, images)
        page = pages_m.get(f"{sec.slug}/{pid}", {})
        ser["page"] = {"pageId": pid, "printed": page.get("printed") or "", "pdf": page.get("pdf"),
                       "preview": (page.get("previews") or {}).get("1600", {}).get("path"),
                       "block": [0, round(b["y_top"], 1), round(W / 2, 1), round(b["y_bot"] + 8, 1)]}
        out.append(ser)
    return out


def caption_for(half, y) -> str | None:
    best = None
    for t, bb in half["captions"]:
        if -2 <= y - bb["y1"] <= 45 and (best is None or bb["y1"] > best[1]["y1"]):
            best = (t, bb)
    return re.sub(r"\s+", "", best[0]).replace("LED", "LED ") if best else None


def make_series(sec, spread, side, pid, b, bi, half, leftover, cdr: CdrText, tm: TM, hero_title):
    a = b["anchor"]
    flags: list[str] = []
    src_specs: dict = {}           # key -> zh text (series-level)
    multi: dict = {}               # key -> [zh per column] (variant columns)
    vlabels = [L for L in b["labels"] if L.key in VARIANT_KEYS and len(cells_by_column(L.values, 8)) > 1]
    starts = []
    if vlabels:
        ref = max(vlabels, key=lambda L: len(cells_by_column(L.values, 8)))
        starts = [min(s["x0"] for s in c) for c in cells_by_column(ref.values, 8)]
    for L in b["labels"]:
        if L.key == "model":
            continue
        if L in vlabels and len(starts) > 1:
            cols = [[] for _ in starts]
            for sp in L.values:
                i = max([k for k, x in enumerate(starts) if x <= sp["x0"] + 10] or [0])
                cols[i].append(sp)
            multi[L.key] = [flat(join_spans(c)) for c in cols if c]
        else:
            src_specs[L.key] = flat(label_text(L))
    # --- models ---------------------------------------------------------------------------
    variants_src: list[dict] = []
    if a["kind"] == "kv":
        mtext = label_text(a["label"])
        models = split_models(mtext)
        if not models:
            return None
        if len(models) > 1:
            for i, m in enumerate(models):
                v = {"model": m}
                for k in VARIANT_KEYS:
                    if k in src_specs:
                        parts = [p.strip() for p in re.split(r"\s+/\s+", src_specs[k])]
                        if len(parts) == len(models):
                            v[k] = parts[i]
                        elif len(parts) > 1:
                            flags.append(f"{k}: {len(parts)} values for {len(models)} models — check pairing")
                variants_src.append(v)
            for k in VARIANT_KEYS:
                if all(k in v for v in variants_src):
                    src_specs.pop(k, None)
        elif multi:
            counts = {k: len(v) for k, v in multi.items()}
            n = max(counts.values())
            if len(set(counts.values())) > 1:
                flags.append(f"column counts differ {counts} — check variant pairing")
            for i in range(n):
                v = {"model": models[0]}
                for k, vals in multi.items():
                    if i < len(vals):
                        v[k] = vals[i]
                variants_src.append(v)
        else:
            variants_src.append({"model": models[0]})
    elif a["kind"] == "table":
        hdr_keys = [L.key for L in a["table"]["header"]]
        for r in a["rows"]:
            m = split_models(r.get("model", ""))
            if not m:
                flags.append(f"table row without model: {r}")
                continue
            v = {"model": m[0]}
            for k in hdr_keys:
                if k != "model" and k in r:
                    v[k] = flat(r[k])
            variants_src.append(v)
        models = list(dict.fromkeys(v["model"] for v in variants_src))
    else:  # description page
        models = split_models(a["model"])
        variants_src.append({"model": models[0]})
    if not variants_src:
        return None
    # --- name ---------------------------------------------------------------------------------
    if a["kind"] == "title":
        name_zh = " ".join(re.sub(r"\s+", "", t) for t, _ in sorted(a["rows"], key=lambda r: r[1]["y0"]))
    else:
        name_zh = caption_for(half, a["y"])
        if not name_zh and hero_title:
            name_zh = hero_title[0]
            if hero_title[1] != pid:
                flags.append(f"name taken from the category heading on {hero_title[1]} — check")
        name_zh = name_zh or ""
    name_en = tm.text(name_zh, f"{pid} series name") if name_zh else None
    if not name_en:
        flags.append(f"name needs translation: {name_zh!r}")
    ptype = "power-supply" if "电源" in name_zh else "controller" if ("控制" in name_zh) else "luminaire"
    # --- description page: description + features from CorelDRAW streams --------------------
    desc = feats = None
    if a["kind"] == "title":
        desc, feats = text_sections(half, leftover, cdr, tm, pid, flags)
    # --- verify every printed string against the CorelDRAW text --------------------------------
    for m in models:
        if not cdr.has(m):
            flags.append(f"model {m} not found verbatim in CorelDRAW text")
    verified = {}
    for k, zh in list(src_specs.items()):
        ok = cdr.has(zh)
        if not ok and k == "ipRating" and re.fullmatch(r"\d{2}", zh) and cdr.has("IP" + zh):
            src_specs[k] = "IP" + zh
            flags.append(f"ipRating fixed {zh} → IP{zh} (CorelDRAW text)")
            ok = True
        verified[k] = ok
        if not ok:
            flags.append(f"{k} value {zh!r} not found verbatim in CorelDRAW text")
    for v in variants_src:
        for k, zh in v.items():
            if k != "model" and not cdr.has(zh):
                flags.append(f"{v['model']} {k} {zh!r} not found verbatim in CorelDRAW text")
    hold = set()
    if ptype == "power-supply" and src_specs.get("inputVoltage", "").upper().startswith("DC"):
        hold.add("inputVoltage")
        flags.append(f"label 'input voltage' printed with {src_specs['inputVoltage']!r} — looks like an "
                     f"output value; confirm before publishing")
    if "ipRating" in src_specs and not re.fullmatch(r"IP\d{2}", src_specs["ipRating"]):
        flags.append(f"ipRating looks malformed: {src_specs['ipRating']!r}")
    # --- English ---------------------------------------------------------------------------------
    where = f"{pid} {models[0]}"
    specs = []
    for k in SPEC_ORDER:
        if k in src_specs:
            en = tm.value(k, src_specs[k], where)
            if en is None:
                flags.append(f"{k} needs translation: {src_specs[k]!r}")
            specs.append({"key": k, "label": SPEC_EN[k], "value": None if k in hold else en, "source": src_specs[k]})
    for sp in specs:
        if sp["value"] and NON_LISTED_CERTS.search(sp["value"]):
            flags.append(f"{sp['key']} mentions a certification outside CE/RoHS/ETL/ISO9001 — hidden")
            sp["value"] = None
    variants = []
    seen = defaultdict(int)
    for v in variants_src:
        vid = slug(v["model"])
        if len([x for x in variants_src if x["model"] == v["model"]]) > 1:
            vid += "-" + slug(v.get("power", str(seen[v["model"]] + 1)))
        seen[v["model"]] += 1
        while any(x["id"] == vid for x in variants):
            vid += "-b"
        vs = {"id": vid, "model": v["model"], "specs": {}, "source": {}}
        for k in SPEC_ORDER:
            if k in v and k != "model":
                en = tm.value(k, v[k], where)
                if en is None:
                    flags.append(f"{v['model']} {k} needs translation: {v[k]!r}")
                vs["specs"][k] = en
                vs["source"][k] = v[k]
        variants.append(vs)
    if len({v["model"] for v in variants}) < len(variants):
        flags.append(f"{len(variants)} variants share model code(s) {sorted({v['model'] for v in variants})} "
                     f"exactly as printed — confirm with the factory")
    all_text = json.dumps([src_specs, variants_src], ensure_ascii=False)
    if FORBIDDEN.search(all_text):
        flags.append("price / MOQ / lead-time wording found — removed")
    power_opts = None
    p = src_specs.get("power")
    if p and len(variants) == 1 and re.search(r"\s/\s", p):
        power_opts = [x.strip() for x in re.split(r"\s+/\s+", p)]
    sid = slug(models[0])
    return {
        "id": sid, "brand": "CALLSI", "section": sec.slug, "productType": ptype,
        "name": name_en, "nameSource": name_zh, "models": models,
        "order": sec.order * 100000 + spread * 1000 + side * 100 + bi,
        "description": desc, "features": feats,
        "specs": specs, "powerOptions": power_opts, "variants": variants,
        "flags": flags, "verifiedAgainstCdr": verified,
    }


def text_sections(half, leftover, cdr: CdrText, tm: TM, pid, flags):
    """Description paragraph and feature bullets on a product-description page."""
    heads = sorted(half["heads"], key=lambda s: s["y0"])
    out = {}
    for i, h in enumerate(heads):
        kind = SECTION_HEADS.get(norm(h["text"]))
        if kind not in ("description", "features"):
            continue
        y_end = heads[i + 1]["y0"] if i + 1 < len(heads) else min(
            [L.y0 for L in half["labels"] if L.y0 > h["y1"]] + [10_000])
        region = [s for s in leftover if h["y1"] < cy(s) < y_end and s["size"] < 10.5]
        if not region:
            continue
        cols = text_columns(region)
        texts = []
        for c in sorted(cols, key=lambda c: c["x0"]):
            pdf_txt = "".join(t for t, _ in merge_row_text(c["spans"]))
            best, ratio = cdr.best(pdf_txt)
            if best is None:
                flags.append(f"{kind}: PDF text not matched to CorelDRAW text (ratio {ratio:.2f}) — using PDF text")
                best = "\n".join(t for t, _ in merge_row_text(c["spans"]))
            texts.append(best)
        if kind == "description":
            zh = "".join(texts)
            en = tm.text(zh, f"{pid} description")
            out[kind] = {"source": zh, "en": en}
            if en is None:
                flags.append("description needs translation")
        else:
            bullets_zh = [b.strip() for t in texts for b in t.split("\n") if b.strip()]
            for bz in [b for b in bullets_zh if NON_LISTED_CERTS.search(b)]:
                flags.append(f"feature {bz!r} is a certification mark/number outside CE/RoHS/ETL/ISO9001 — dropped")
            bullets_zh = [b for b in bullets_zh if not NON_LISTED_CERTS.search(b)]
            en = []
            for bz in bullets_zh:
                e = tm.text(bz, f"{pid} feature")
                if e is None:
                    flags.append(f"feature needs translation: {bz!r}")
                    continue
                en.extend(e if isinstance(e, list) else [e])
            out[kind] = {"source": bullets_zh, "en": en}
    return out.get("description"), out.get("features")


def text_columns(spans, gap: float = 25.0) -> list[dict]:
    """Rows -> line segments (split at wide gaps) -> columns by segment start x."""
    rows: list[list[dict]] = []
    for s in sorted(spans, key=lambda s: (cy(s), s["x0"])):
        for r in rows:
            if same_row(r[0], s, 4):
                r.append(s)
                break
        else:
            rows.append([s])
    segs = []
    for r in rows:
        r.sort(key=lambda s: s["x0"])
        cur = [r[0]]
        for s in r[1:]:
            if s["x0"] - max(c["x1"] for c in cur) > gap:
                segs.append(cur)
                cur = [s]
            else:
                cur.append(s)
        segs.append(cur)
    cols: list[dict] = []
    for g in sorted(segs, key=lambda g: (g[0]["x0"], cy(g[0]))):
        x0 = g[0]["x0"]
        for c in cols:
            if abs(c["x0"] - x0) < 25:
                c["spans"].extend(g)
                break
        else:
            cols.append({"x0": x0, "spans": list(g)})
    return cols


def attach_images(ser, b, blocks, sec, spread, side, images):
    imgs = []
    for k, im in images.items():
        if im["section"] != sec.slug:
            continue
        for p in im["placements"]:
            if p["spread"] != spread or p["side"] != side:
                continue
            yc = (p["bbox"][1] + p["bbox"][3]) / 2
            inside = [x for x in blocks if x["y_top"] < yc <= x["y_bot"] + 8]
            target = inside[0] if inside else max((x for x in blocks if x["y_bot"] < yc), key=lambda x: x["y_bot"],
                                                  default=blocks[0])
            if (target is b and im["role"] in ("product", "detail", "dimension-drawing", "cct-swatch", "text-graphic")
                    and k not in {i["key"] for i in imgs}):   # one entry per asset, even if placed twice
                imgs.append({"key": k, "role": im["role"], "presentation": im["presentation"], "public": im["public"],
                             "reason": im.get("reason", ""), "bbox": p["bbox"], "label": swatch_label(im),
                             "files": im["files"], "width": im["width"], "height": im["height"]})
    role_rank = {"product": 0, "detail": 1, "dimension-drawing": 2, "cct-swatch": 3, "text-graphic": 4}
    imgs.sort(key=lambda i: (role_rank[i["role"]], i["bbox"][1], i["bbox"][0]))
    if any(i["role"] == "cct-swatch" for i in imgs):
        sw = [i for i in imgs if i["role"] == "cct-swatch"]
        if not all(i["label"] for i in sw):
            ser["flags"].append("CCT swatch label not read by OCR")
    ser["images"] = imgs
    if not any(i["role"] == "product" and i["public"] for i in imgs):
        ser["flags"].append("no public product image")


def swatch_label(im) -> str | None:
    if im["role"] != "cct-swatch":
        return None
    m = re.search(r"(\d{4,5})\s*K", im.get("ocr_text", ""))
    return f"{m.group(1)}K" if m else None


def crop_block(sec, pid, ser, crop_dir, dpi):
    pdf = os.path.join(CS.PROCESSED, ser["page"]["pdf"]) if ser["page"].get("pdf") else None
    if not pdf or not os.path.exists(pdf):
        ser["crop"] = None
        return
    pg = fitz.open(pdf)[0]
    r = fitz.Rect(ser["page"]["block"]) & pg.rect
    inside = re.sub(r"\s", "", pg.get_text("text", clip=r))
    for m in ser["models"]:
        if re.sub(r"\s", "", m) not in inside:
            ser["flags"].append(f"review crop does not show model {m} — check block boundaries")
    pix = pg.get_pixmap(matrix=fitz.Matrix(dpi / 72, dpi / 72), clip=r, alpha=False)
    path = os.path.join(crop_dir, f"{ser['id']}.jpg")
    pix.save(path, jpg_quality=82) if hasattr(pix, "save") else None
    ser["crop"] = os.path.relpath(path, CS.ROOT)


def public_view(ser) -> dict:
    """What the site may render: English only, nothing flagged as hidden."""
    def img(i):
        return {k: i[k] for k in ("key", "role", "presentation", "width", "height", "label")} | {
            "files": [{"w": f["w"], "h": f["h"], "path": f["path"]} for f in i["files"]]}
    return {
        "id": ser["id"], "brand": ser["brand"], "section": ser["section"], "productType": ser["productType"],
        "name": ser["name"], "models": ser["models"],
        "description": (ser["description"] or {}).get("en"),
        "features": (ser["features"] or {}).get("en") or [],
        "specs": [{k: s[k] for k in ("key", "label", "value")} for s in ser["specs"] if s["value"]],
        "powerOptions": ser["powerOptions"],
        "variants": [{"id": v["id"], "model": v["model"], "specs": {k: x for k, x in v["specs"].items() if x}}
                     for v in ser["variants"]],
        "images": [img(i) for i in ser["images"] if i["public"]],
        "patent": ser.get("patent"),
        "catalogPage": {k: ser["page"][k] for k in ("pageId", "printed")},
    }


def private_view(ser) -> dict:
    """Chinese originals and review notes for checking — written to reports/source/, never to src/data."""
    return {
        "id": ser["id"],
        "source": {
            "name": ser["nameSource"],
            "description": (ser["description"] or {}).get("source"),
            "features": (ser["features"] or {}).get("source"),
            "specs": {s["key"]: s["source"] for s in ser["specs"]},
            "variants": {v["id"]: v["source"] for v in ser["variants"]},
        },
        "review": {"flags": ser["flags"], "status": "pending"},
    }


REVIEW_COLS = ["status", "section", "page", "series_id", "model_as_printed", "variant_id", "product_type", "name_en",
               "name_zh", "power", "voltage", "lightColour", "control", "beamAngle", "ipRating", "dimensions",
               "moduleSize", "cutout", "operatingTemp", "ledChips", "material", "notes", "other_specs",
               "images_public", "images_hidden", "flags", "crop", "source_zh"]


def review_row(ser, v) -> dict:
    sp = {s["key"]: s["value"] for s in ser["specs"]}
    sp.update({k: x for k, x in v["specs"].items()})
    main = set(REVIEW_COLS)
    other = {k: x for k, x in sp.items() if k not in main}
    return {
        "status": "", "section": ser["section"], "page": ser["page"]["pageId"], "series_id": ser["id"],
        "model_as_printed": v["model"], "variant_id": v["id"], "product_type": ser["productType"],
        "name_en": ser["name"] or "", "name_zh": ser["nameSource"],
        **{k: (sp.get(k) or "") for k in REVIEW_COLS[9:22]},
        "other_specs": "; ".join(f"{SPEC_EN[k]}: {x}" for k, x in other.items() if x),
        "images_public": " ".join(i["key"].split("/")[-1] for i in ser["images"] if i["public"]),
        "images_hidden": " ".join(f"{i['key'].split('/')[-1]}({i['reason'][:40]})" for i in ser["images"] if not i["public"]),
        "flags": " | ".join(ser["flags"]), "crop": ser.get("crop") or "",
        "source_zh": json.dumps({**{s["key"]: s["source"] for s in ser["specs"]}, **v["source"]}, ensure_ascii=False),
    }


def write_review(path, rows, merge: bool):
    old = []
    if merge and os.path.exists(path):
        with open(path, encoding="utf-8-sig") as f:
            ids = {r["variant_id"] for r in rows}
            old = [r for r in csv.DictReader(f) if r.get("variant_id") not in ids]
    with open(path, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=REVIEW_COLS)
        w.writeheader()
        for r in old + rows:
            w.writerow({k: r.get(k, "") for k in REVIEW_COLS})


if __name__ == "__main__":
    main()
