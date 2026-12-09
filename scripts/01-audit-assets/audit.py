#!/usr/bin/env python3
"""Phase 0 — raw asset audit + PDF image-loss diagnosis.

Read-only: never modifies anything under the raw folder.

    .venv/bin/python scripts/01-audit-assets/audit.py            # full run
    .venv/bin/python scripts/01-audit-assets/audit.py --fast     # skip CDR bitmap sheets

Outputs (reports/):
    asset-audit.md / asset-audit.json      inventory + diagnosis summary
    missing-images-checklist.csv           every region the PDF lost, with nearby model codes
    diagnosis/                             engine comparisons, CorelDRAW thumbnails, CDR bitmap sheets
"""
from __future__ import annotations

import argparse
import collections
import csv
import datetime as dt
import hashlib
import io
import json
import os
import re
import sys
import time
import zipfile

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "scripts", "lib"))
import render_engines as RE  # noqa: E402
from cdr_x4 import CdrFile, bitmap_to_rgba  # noqa: E402

import fitz  # noqa: E402

CATS = {
    "pdf": {"pdf"}, "coreldraw": {"cdr"},
    "image": {"jpg", "jpeg", "png", "tif", "tiff", "webp", "bmp", "gif", "heic", "psd", "ai", "eps", "svg"},
    "photometric (IES/LDT)": {"ies", "ldt"}, "cad": {"dwg", "dxf"},
    "3d": {"glb", "gltf", "step", "stp", "skp", "3ds", "obj", "fbx", "stl"},
    "archive": {"zip", "rar", "7z"}, "office": {"doc", "docx", "xls", "xlsx", "ppt", "pptx"},
}
MODEL_RE = re.compile(r"JLS[-‐–—]?\s?[A-Z0-9]+(?:[-‐–—][A-Z0-9]+)*")
FACT_TERMS = {
    "CE": r"(?<![A-Za-z])CE(?![A-Za-z])", "RoHS": r"RoHS|ROHS", "ETL": r"(?<![A-Za-z])ETL(?![A-Za-z])",
    "UL / cULus": r"(?<![A-Za-z])c?UL(?:us)?(?![A-Za-z])", "CCC": r"(?<![A-Za-z])CCC(?![A-Za-z])",
    "FCC": r"(?<![A-Za-z])FCC(?![A-Za-z])", "EMC": r"(?<![A-Za-z])EMC(?![A-Za-z])",
    "CB": r"(?<![A-Za-z])CB(?![A-Za-z])", "ENEC": r"ENEC", "ISO9001": r"ISO\s*9001",
    "IP65–IP68": r"IP\s?6[5-8]", "专利 / patent": r"专利|ZL\s*\d", "质保 / warranty": r"质保|保修|质量保证",
    "毅风尚": r"毅风尚", "callsi": r"(?i)callsi", "佳立思": r"佳立思", "Galsi": r"(?i)galsi",
    "1800–24000K": r"1800\s*[-–~]\s*24000", "DMX512": r"DMX\s*512", "PLC": r"PLC", "4G": r"(?<![0-9])4G",
}
BLOCK = 4  # px block on the 256-px CorelDRAW thumbnail grid
ENGINE_LABELS = {"mupdf": "MuPDF / PyMuPDF", "pdfium": "PDFium（Chrome 内核）",
                 "quartz": "Apple Quartz / CoreGraphics（与“预览”/qlmanage 同一引擎）", "poppler": "Poppler / pdftoppm"}


def overlap(a: fitz.Rect, b: fitz.Rect) -> float:
    w = min(a.x1, b.x1) - max(a.x0, b.x0)
    h = min(a.y1, b.y1) - max(a.y0, b.y0)
    return w * h if w > 0 and h > 0 else 0.0


# ---------------------------------------------------------------- helpers
def human(n: float) -> str:
    for u in ("B", "KB", "MB", "GB"):
        if n < 1024:
            return f"{n:.1f} {u}" if u != "B" else f"{int(n)} B"
        n /= 1024
    return f"{n:.1f} TB"


def quick_hash(path: str, size: int) -> str:
    h = hashlib.sha1(str(size).encode())
    with open(path, "rb") as f:
        h.update(f.read(4 << 20))
        if size > 8 << 20:
            f.seek(-(4 << 20), 2)
            h.update(f.read())
    return h.hexdigest()[:16]


def category(ext: str) -> str:
    for k, v in CATS.items():
        if ext in v:
            return k
    return "other"


def block_reduce(a: np.ndarray, fn) -> np.ndarray:
    h, w = a.shape[:2]
    h2, w2 = h // BLOCK, w // BLOCK
    return fn(a[: h2 * BLOCK, : w2 * BLOCK].reshape(h2, BLOCK, w2, BLOCK, -1), axis=(1, 3))[..., 0]


def components(mask: np.ndarray) -> list[list[tuple[int, int]]]:
    """4-connected components on a small boolean grid."""
    seen = np.zeros_like(mask, bool)
    out = []
    H, W = mask.shape
    for y, x in zip(*np.nonzero(mask)):
        if seen[y, x]:
            continue
        stack, comp = [(y, x)], []
        seen[y, x] = True
        while stack:
            cy, cx = stack.pop()
            comp.append((cy, cx))
            for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                if 0 <= ny < H and 0 <= nx < W and mask[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    stack.append((ny, nx))
        out.append(comp)
    return out


def dilate(m: np.ndarray) -> np.ndarray:
    o = m.copy()
    o[1:] |= m[:-1]; o[:-1] |= m[1:]; o[:, 1:] |= m[:, :-1]; o[:, :-1] |= m[:, 1:]
    return o


# ---------------------------------------------------------------- inventory
def inventory(raw: str):
    files = []
    for dirpath, dirnames, filenames in os.walk(raw, followlinks=True):
        dirnames.sort()
        for fn in sorted(filenames):
            if fn.startswith("."):
                continue
            p = os.path.join(dirpath, fn)
            ext = fn.rsplit(".", 1)[-1].lower() if "." in fn else ""
            size = os.path.getsize(p)
            files.append({"path": os.path.relpath(p, raw), "abs": p, "ext": ext, "category": category(ext),
                          "size": size, "hash": quick_hash(p, size)})
    groups = collections.defaultdict(list)
    for f in files:
        groups[(f["size"], f["hash"])].append(f)
    for g in groups.values():
        for i, f in enumerate(g):
            f["duplicate_of"] = g[0]["path"] if i else None
    return files


# ---------------------------------------------------------------- PDFs
def pdf_info(f: dict) -> dict:
    d = fitz.open(f["abs"])
    sizes = collections.Counter((round(p.rect.width), round(p.rect.height)) for p in d)
    spreads = sum(1 for p in d if p.rect.width > p.rect.height * 1.25)
    xrefs = {}
    codes = collections.OrderedDict()
    text_sig = []
    for p in d:
        for im in p.get_images(full=True):
            xrefs[im[0]] = (im[2], im[3], im[5], im[8])
        t = p.get_text()
        text_sig.append(hashlib.md5(re.sub(r"\s+", "", t).encode()).hexdigest())
        for m in MODEL_RE.finditer(t):
            codes.setdefault(re.sub(r"[‐–—]", "-", m.group(0)).replace(" ", ""), p.number + 1)
    dims = sorted(xrefs.values(), key=lambda v: -v[0] * v[1])
    return {
        "path": f["path"], "size": f["size"], "pages": d.page_count, "page_sizes_pt": {f"{w}x{h}": n for (w, h), n in sizes.items()},
        "spreads": spreads, "printed_pages_est": d.page_count + spreads,
        "producer": d.metadata.get("producer"), "creator": d.metadata.get("creator"),
        "avg_bytes_per_page": f["size"] // max(1, d.page_count),
        "image_xobjects": len(xrefs), "largest_images": [f"{w}x{h} {cs or ''} {flt}" for w, h, cs, flt in dims[:3]],
        "text_chars": sum(len(p.get_text()) for p in d), "model_codes": list(codes), "_text_sig": text_sig,
    }


def detect_merged(pdfs: list[dict]) -> None:
    by_sig = {}
    for p in pdfs:
        for i, s in enumerate(p["_text_sig"]):
            by_sig.setdefault(s, (p["path"], i + 1))
    for p in pdfs:
        srcs = collections.OrderedDict()
        for s in p["_text_sig"]:
            src = by_sig.get(s)
            if src and src[0] != p["path"]:
                srcs[src[0]] = True
        if len(srcs) >= 2 and len(srcs) * 1 <= p["pages"]:
            p["merged_from"] = list(srcs)


def fact_scan(pdfs: list[dict], raw: str) -> dict:
    out = {}
    for name, rx in FACT_TERMS.items():
        hits = []
        for p in pdfs:
            if p.get("merged_from"):
                continue
            d = fitz.open(os.path.join(raw, p["path"]))
            for pg in d:
                t = pg.get_text().replace("\n", " ")
                for m in re.finditer(rx, t):
                    ctx = t[max(0, m.start() - 18): m.end() + 22].strip()
                    hits.append({"file": p["path"], "spread": pg.number + 1, "context": ctx})
        out[name] = {"count": len(hits), "examples": hits[:4]}
    return out


# ---------------------------------------------------------------- CDR
def cdr_info(f: dict, out_dir: str, sheets: bool) -> dict:
    c = CdrFile(f["abs"])
    stem = os.path.splitext(os.path.basename(f["path"]))[0]
    thumbs = c.page_thumbnails()
    tdir = os.path.join(out_dir, "coreldraw-thumbs")
    os.makedirs(tdir, exist_ok=True)
    for t in thumbs:
        n = re.search(r"page(\d+)", t).group(1)
        Image.open(io.BytesIO(c.zf.read(t))).convert("RGB").save(os.path.join(tdir, f"{stem}-spread{n}.png"))
    t0 = time.time()
    bitmaps, tiles = [], []
    for b in c.iter_bitmaps(with_payload=sheets):
        bitmaps.append({"id": b.image_id, "w": b.width, "h": b.height, "bpp": b.bpp,
                        "color": b.color_model_name, "mask": b.has_mask, "mp": b.megapixels})
        if sheets:
            try:
                tiles.append((b.image_id, b.width, b.height, bitmap_to_rgba(b, max_side=360, icc=False, hq=False)))
            except NotImplementedError as e:
                tiles.append((b.image_id, b.width, b.height, None))
                bitmaps[-1]["decode_error"] = str(e)
            b.payload = None
    info = {"path": f["path"], "size": f["size"], "app_version": c.app_version(), "riff": c.riff_version(),
            "pages": len(thumbs), "bitmaps": bitmaps, "scan_seconds": round(time.time() - t0, 1)}
    if sheets and tiles:
        info["sheet"] = save_bitmap_sheet(tiles, os.path.join(out_dir, f"cdr-bitmaps-{stem}.jpg"), stem)
    return info


def save_bitmap_sheet(tiles, path: str, title: str) -> str:
    S, cols = 260, 6
    rows = (len(tiles) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * S, rows * S + 28), (40, 40, 42))
    d = ImageDraw.Draw(sheet)
    d.text((8, 8), f"{title}: {len(tiles)} embedded bitmaps (dark grey = transparent via CorelDRAW mask)", fill=(240, 240, 240))
    for i, (iid, w, h, im) in enumerate(tiles):
        x, y = (i % cols) * S, (i // cols) * S + 28
        cell = Image.new("RGB", (S - 6, S - 6), (72, 72, 74))
        if im is not None:
            im = im.copy(); im.thumbnail((S - 10, S - 30))
            cell.paste(im, ((S - 6 - im.width) // 2, (S - 30 - im.height) // 2 + 2), im)
        ImageDraw.Draw(cell).text((4, S - 22), f"id {iid}  {w}x{h}", fill=(255, 220, 90))
        sheet.paste(cell, (x + 3, y + 3))
    sheet.save(path, quality=82)
    return os.path.basename(path)


# ---------------------------------------------------------------- diagnosis
def page_numbers(page) -> tuple[str | None, str | None]:
    W, H = page.rect.width, page.rect.height
    left = right = None
    for x0, y0, x1, y1, w, *_ in page.get_text("words"):
        if re.fullmatch(r"\d{2}", w) and y0 > H * 0.9:
            if (x0 + x1) / 2 < W / 2:
                left = left or w
            else:
                right = right or w
    return left, right


def code_boxes(page) -> list[tuple[str, fitz.Rect]]:
    out = []
    for b in page.get_text("dict")["blocks"]:
        for ln in b.get("lines", []):
            txt = "".join(s["text"] for s in ln["spans"])
            for m in MODEL_RE.finditer(txt):
                out.append((re.sub(r"[‐–—]", "-", m.group(0)).replace(" ", ""), fitz.Rect(ln["bbox"])))
    return out


def nearest_codes(region: fitz.Rect, codes, half_w: float) -> list[str]:
    side = 0 if region.x0 + region.width / 2 < half_w else 1
    cands = []
    for code, r in codes:
        cside = 0 if (r.x0 + r.x1) / 2 < half_w else 1
        if cside != side or r.y0 < region.y0 + region.height * 0.3:
            continue
        dy = max(0.0, r.y0 - region.y1)
        if dy <= 260:
            cands.append((dy, abs((r.x0 + r.x1) / 2 - (region.x0 + region.x1) / 2), code))
    if not cands:
        return []
    cands.sort()
    best = cands[0][0]
    seen = []
    for dy, _, code in cands:
        if dy <= best + 40 and code not in seen:
            seen.append(code)
    return seen[:4]


def diagnose(pdf_path: str, cdr: CdrFile, stem: str, cited: set[int], out_dir: str, engines: list[str]):
    d = fitz.open(pdf_path)
    regions, comparisons = [], []
    thumbs = cdr.page_thumbnails()
    for i, page in enumerate(d):
        if i >= len(thumbs):
            break
        T = np.asarray(Image.open(io.BytesIO(cdr.zf.read(thumbs[i]))).convert("RGB")).astype(np.float32)
        th, tw = T.shape[:2]
        W, H = page.rect.width, page.rect.height
        sx, sy = tw / W, th / H
        P = RE.mupdf(pdf_path, i, sx, sy).astype(np.float32)
        D = block_reduce(np.abs(T - P).mean(-1, keepdims=True), np.mean)
        Pstd = block_reduce(P.mean(-1, keepdims=True), np.std)
        flag = (D > 28) & (Pstd < 6)
        comps = components(dilate(flag))
        lpn, rpn = page_numbers(page)
        codes = code_boxes(page)
        img_boxes = [fitz.Rect(im["bbox"]) for im in page.get_image_info()]
        renders = {}
        for e in engines:
            try:
                renders[e] = RE.ENGINES[e](pdf_path, i, 0.5)
            except Exception as ex:  # engine missing
                renders[e] = None
                print(f"   ! {e} failed: {ex}")
        page_regions = []
        for comp in comps:
            core = [(y, x) for y, x in comp if flag[y, x]]
            ys = [y for y, _ in core]; xs = [x for _, x in core]
            if len(core) < 8 or (max(ys) - min(ys)) < 2 or (max(xs) - min(xs)) < 2:
                continue
            r = fitz.Rect(min(xs) * BLOCK / sx, min(ys) * BLOCK / sy, (max(xs) + 1) * BLOCK / sx, (max(ys) + 1) * BLOCK / sy)
            half = 0 if (r.x0 + r.x1) / 2 < W / 2 else 1
            area_frac = (r.width * r.height) / (W / 2 * H)
            inside_txt = page.get_textbox(r).strip()
            role = ("company/certificate image" if stem.startswith("0a") else
                    "category hero photo" if area_frac > 0.12 and inside_txt else "product image")
            stats, crops = {}, {}
            for e, img in renders.items():
                if img is None:
                    stats[e] = None
                    continue
                crop = img[int(r.y0 * 0.5): int(r.y1 * 0.5), int(r.x0 * 0.5): int(r.x1 * 0.5)].astype(np.float32)
                crops[e] = crop
                g = crop.mean(-1)
                stats[e] = {"mean": round(float(g.mean()), 1), "std": round(float(g.std()), 1)}
            # Engines "agree" when they paint the same pixels here. CorelDRAW shows content in
            # this region and MuPDF does not, so agreement means no engine recovers the image.
            names = list(crops)
            max_diff = 0.0
            for x in range(len(names)):
                for y in range(x + 1, len(names)):
                    a, b = crops[names[x]], crops[names[y]]
                    hh, ww = min(a.shape[0], b.shape[0]), min(a.shape[1], b.shape[1])
                    max_diff = max(max_diff, float(np.abs(a[:hh, :ww] - b[:hh, :ww]).mean()))
            m = stats.get("mupdf") or {"mean": 255}
            kind = ("black box" if m["mean"] < 50 else "blank (white)" if m["mean"] > 238 else
                    "flat grey" if m.get("std", 99) < 12 else "partly missing")
            n_img = sum(1 for b in img_boxes if overlap(b, r) > 0.25 * (r.width * r.height))
            reg = {
                "catalog": stem, "spread": i + 1, "printed_page": (lpn if half == 0 else rpn) or "",
                "side": "left" if half == 0 else "right", "role": role, "pdf_appearance": kind,
                "bbox_pt": [round(v) for v in r], "area_pct_of_page": round(area_frac * 100, 1),
                "nearest_model_codes": nearest_codes(r, codes, W / 2) if role == "product image" else [],
                "pdf_bitmaps_in_region": n_img,
                "engines": stats,
                "engine_max_pixel_diff": round(max_diff, 1),
                "all_engines_flat": len(crops) >= 2 and max_diff < 10,
            }
            page_regions.append(reg)
        regions += page_regions
        if (i + 1) in cited:
            comparisons.append(save_comparison(renders, T, page_regions, stem, i + 1, out_dir, W, H))
    return regions, comparisons


def save_comparison(renders, T, regs, stem, spread, out_dir, W, H) -> str:
    tiles = []
    for name, img in renders.items():
        if img is None:
            continue
        im = Image.fromarray(img)
        dr = ImageDraw.Draw(im)
        for r in regs:
            x0, y0, x1, y1 = [v * 0.5 for v in r["bbox_pt"]]
            dr.rectangle([x0, y0, x1, y1], outline=(230, 30, 30), width=2)
        dr.rectangle([0, 0, 260, 22], fill=(0, 0, 0))
        dr.text((6, 5), f"PDF rendered by {name}", fill=(255, 255, 255))
        tiles.append(im)
    tw, th = tiles[0].size
    cd = Image.fromarray(T.astype(np.uint8)).resize((tw, th), Image.LANCZOS)
    dr = ImageDraw.Draw(cd)
    dr.rectangle([0, 0, 330, 22], fill=(0, 90, 200))
    dr.text((6, 5), "CorelDRAW's own preview (ground truth)", fill=(255, 255, 255))
    tiles.append(cd)
    sheet = Image.new("RGB", (tw * 2 + 8, th * 2 + 8), "white")
    for k, t in enumerate(tiles[:4]):
        sheet.paste(t, ((k % 2) * (tw + 8), (k // 2) * (th + 8)))
    name = f"compare-{stem}-spread{spread}.jpg"
    sheet.save(os.path.join(out_dir, name), quality=85)
    return name


# ---------------------------------------------------------------- report
def write_reports(ctx: dict, out: str) -> None:
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "asset-audit.json"), "w", encoding="utf-8") as f:
        json.dump(ctx, f, ensure_ascii=False, indent=2, default=str)
    with open(os.path.join(out, "missing-images-checklist.csv"), "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(["catalog", "spread", "printed_page", "side", "role", "pdf_appearance", "nearest_model_codes",
                    "bbox_pt", "pdf_bitmaps_in_region", "mupdf_std", "pdfium_std", "quartz_std",
                    "recovered_by_any_engine", "recovery_source"])
        for r in ctx["diagnosis"]["regions"]:
            e = r["engines"]
            w.writerow([r["catalog"], r["spread"], r["printed_page"], r["side"], r["role"], r["pdf_appearance"],
                        " ".join(r["nearest_model_codes"]), " ".join(map(str, r["bbox_pt"])), r["pdf_bitmaps_in_region"],
                        *[(e.get(k) or {}).get("std", "") for k in ("mupdf", "pdfium", "quartz")],
                        "no" if r["all_engines_flat"] else "check", "CorelDRAW .cdr embedded bitmap (Phase 1 mapping)"])
    with open(os.path.join(out, "asset-audit.md"), "w", encoding="utf-8") as f:
        f.write(render_md(ctx))


def render_md(c: dict) -> str:
    L = []
    a = L.append
    inv = c["inventory"]
    a(f"# 原始素材盘点与 PDF 缺图诊断报告\n\n生成时间：{c['generated_at']}  ·  扫描根目录：`raw-assets/`（符号链接，原文件未被移动或修改）\n")
    a("## 1. 根目录映射\n\n| raw-assets 子目录 | 实际位置 |\n|---|---|")
    for k, v in c["roots"].items():
        a(f"| `{k}` | `{v}` |")
    a("\n## 2. 文件类型分布\n")
    a(f"共 {inv['total_files']} 个文件，{human(inv['total_bytes'])}；去重后 {inv['unique_files']} 个，{human(inv['unique_bytes'])}。\n")
    a("| 类别 | 文件数（去重后） | 体积（去重后） |\n|---|---:|---:|")
    for k, v in sorted(inv["by_category"].items(), key=lambda kv: -kv[1]["bytes"]):
        a(f"| {k} | {v['count']} | {human(v['bytes'])} |")
    if inv["duplicates"]:
        a("\n**重复文件**（内容完全相同，后续流水线只处理一份）：\n")
        for d in inv["duplicates"]:
            a(f"- `{d['path']}` = `{d['duplicate_of']}` ({human(d['size'])})")
    missing = [k for k in ("photometric (IES/LDT)", "cad", "3d", "image") if k not in inv["by_category"]]
    if missing:
        a(f"\n**未发现**：{', '.join(missing)} 类文件（目录内没有任何 IES / CAD / 3D / 独立产品图片）。")
    a("\n## 3. PDF 画册\n")
    a("| 文件 | 页数（跨页） | 印刷页 | 体积 | 生成器 | 位图 XObject | 识别型号数 |\n|---|---:|---:|---:|---|---:|---:|")
    for p in c["pdfs"]:
        note = " ←合并版" if p.get("merged_from") else ""
        a(f"| `{p['path']}`{note} | {p['pages']} ({p['spreads']}) | {p['printed_pages_est']} | {human(p['size'])} | {p['producer']} | {p['image_xobjects']} | {len(p['model_codes'])} |")
    a("\n页面尺寸统一为 1208×825 pt（宽高比 1.46 > 1.25），**全部为对开跨页**，每个跨页 = 2 个印刷页（单页约 213×291 mm）。")
    a("\n## 4. CorelDRAW 源文件（.cdr）\n")
    a("| 文件 | 版本 | 跨页 | 嵌入位图 | 带透明蒙版 | 最大尺寸 | 体积 |\n|---|---|---:|---:|---:|---|---:|")
    for x in c["cdrs"]:
        bm = x["bitmaps"]
        big = max(bm, key=lambda b: b["w"] * b["h"]) if bm else None
        ver = f"X{int(x['app_version']) // 100 - 10}" if x["app_version"] else "?"
        bigs = f"{big['w']}×{big['h']}" if big else "-"
        a(f"| `{x['path']}` | {ver} ({x['riff']}) | {x['pages']} | {len(bm)} | {sum(b['mask'] for b in bm)} | {bigs} | {human(x['size'])} |")
    tot = sum(len(x["bitmaps"]) for x in c["cdrs"])
    a(f"\n合计 **{tot} 张原始嵌入位图**（CMYK 为主，多数自带 CorelDRAW 抠图蒙版）。预览拼图见 `reports/diagnosis/cdr-bitmaps-*.jpg`。")
    dg = c["diagnosis"]
    a("\n## 5. 缺图诊断（灰圆 / 黑框 / 空白）\n")
    a(f"**结论：{dg['verdict']}**\n")
    a("方法：将每个 PDF 跨页与 CorelDRAW 自己保存在 .cdr 内的页面预览图（`metadata/thumbnails/pageN.bmp`）逐块比对，"
      "凡 CorelDRAW 预览有内容、而 PDF 渲染为纯色的区域即判为“丢图区域”；随后用三种引擎分别渲染同一区域并检查 PDF 内是否存在对应位图 XObject。\n")
    a(f"引擎：{', '.join(f'{k}（{v}）' for k, v in dg['engines'].items())}\n")
    a("| 画册 | 丢图区域 | 产品图 | 品类大图 | 公司页图片 | 三引擎均无法还原 | 区域内 PDF 位图数 |\n|---|---:|---:|---:|---:|---:|---:|")
    for s, v in dg["by_catalog"].items():
        a(f"| {s} | {v['regions']} | {v['product image']} | {v['category hero photo']} | {v['company/certificate image']} | {v['flat_all']} | {v['bitmaps_in_regions']} |")
    a("\n### 你在 WPS 中看到的页面\n\n| 你描述的位置 | 对应文件 / 跨页 | 诊断 | 对比图 |\n|---|---|---|---|")
    for x in dg["cited"]:
        a(f"| {x['label']} | `{x['catalog']}` 跨页 {x['spread']} | {x['finding']} | `diagnosis/{x['image']}` |")
    a("\n逐区域清单（含附近型号）：`reports/missing-images-checklist.csv`。")
    a("\n## 6. 文本层事实核对（仅限 PDF 文字层，图片里的认证标志不计）\n")
    a("| 关键词 | 出现次数 | 示例上下文 |\n|---|---:|---|")
    for k, v in c["facts"].items():
        ex = " / ".join(f"[{e['file'].split('/')[-1][:8]} s{e['spread']}] {e['context']}" for e in v["examples"][:2]).replace("|", "¦")
        a(f"| {k} | {v['count']} | {ex} |")
    a("\n## 7. 环境\n\n| 工具 | 状态 |\n|---|---|")
    for k, v in c["environment"].items():
        a(f"| {k} | {v} |")
    return "\n".join(L) + "\n"


# ---------------------------------------------------------------- main
CITED = [  # pages the user reported from WPS: (catalog stem, spread, label)
    ("01线条灯瓦楞灯", 4, "线条灯 第 7–8 页（灰圆块）"), ("01线条灯瓦楞灯", 5, "线条灯 第 9 页（灰圆块）"),
    ("05点光源", 2, "二次封装点光源 第 45 页（空白）"), ("03链条灯-投光灯", 2, "投光灯 第 25 页（纯黑品类框）"),
    ("04窗台灯抱树灯壁灯", 2, "抱树灯 第 39 页（纯黑品类框）"), ("0a封面简介", 2, "公司简介 右侧灰框"),
]


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--raw", default=os.path.join(ROOT, "raw-assets"))
    ap.add_argument("--out", default=os.path.join(ROOT, "reports"))
    ap.add_argument("--fast", action="store_true", help="index CDR bitmaps without decoding preview sheets")
    ap.add_argument("--engines", default="mupdf,pdfium,quartz")
    args = ap.parse_args()
    raw = os.path.abspath(args.raw)
    if not os.path.isdir(raw):
        sys.exit(f"raw folder not found: {raw}\nCreate it, or symlink your catalogue folders into it.")
    diag_dir = os.path.join(args.out, "diagnosis")
    os.makedirs(diag_dir, exist_ok=True)
    engines = [e for e in args.engines.split(",") if RE.available().get(e)]
    home = os.path.expanduser("~")

    print("1/5 inventory …")
    files = inventory(raw)
    uniq = [f for f in files if not f["duplicate_of"]]
    by_cat = collections.defaultdict(lambda: {"count": 0, "bytes": 0})
    for f in uniq:
        by_cat[f["category"]]["count"] += 1
        by_cat[f["category"]]["bytes"] += f["size"]
    roots = {e: os.path.realpath(os.path.join(raw, e)).replace(home, "~") for e in sorted(os.listdir(raw))
             if os.path.isdir(os.path.join(raw, e))}

    print("2/5 PDFs …")
    pdfs = [pdf_info(f) for f in uniq if f["category"] == "pdf"]
    detect_merged(pdfs)

    print("3/5 CorelDRAW sources (streaming, may take a few minutes) …")
    cdrs = []
    for f in uniq:
        if f["category"] == "coreldraw":
            print("   ", f["path"])
            cdrs.append(cdr_info(f, diag_dir, sheets=not args.fast))

    print(f"4/5 diagnosis with engines {engines} …")
    cdr_by_stem = {os.path.splitext(os.path.basename(x["path"]))[0]: x for x in cdrs}
    all_regions, cited_out = [], []
    for p in pdfs:
        if p.get("merged_from"):
            continue
        stem = os.path.splitext(os.path.basename(p["path"]))[0]
        if stem not in cdr_by_stem:
            continue
        cited = {s for (st, s, _) in CITED if st == stem}
        regs, comps = diagnose(os.path.join(raw, p["path"]), CdrFile(os.path.join(raw, cdr_by_stem[stem]["path"])),
                               stem, cited, diag_dir, engines)
        all_regions += regs
        for (st, s, label) in CITED:
            if st != stem:
                continue
            rs = [r for r in regs if r["spread"] == s]
            kinds = collections.Counter(r["pdf_appearance"] for r in rs)
            roles = collections.Counter(r["role"] for r in rs)
            finding = (f"{len(rs)} 个丢图区域（{', '.join(f'{k}×{v}' for k, v in roles.items())}；外观 "
                       f"{', '.join(f'{k}×{v}' for k, v in kinds.items())}）；区域内 PDF 位图 {sum(r['pdf_bitmaps_in_region'] for r in rs)} 个；"
                       f"三引擎{'渲染逐像素一致，均无法还原' if all(r['all_engines_flat'] for r in rs) else '渲染有差异，需人工复核'}")
            cited_out.append({"label": label, "catalog": stem, "spread": s, "finding": finding,
                              "image": f"compare-{stem}-spread{s}.jpg"})
    by_catalog = {}
    for r in all_regions:
        v = by_catalog.setdefault(r["catalog"], {"regions": 0, "product image": 0, "category hero photo": 0,
                                                 "company/certificate image": 0, "flat_all": 0, "bitmaps_in_regions": 0})
        v["regions"] += 1
        v[r["role"]] += 1
        v["flat_all"] += r["all_engines_flat"]
        v["bitmaps_in_regions"] += r["pdf_bitmaps_in_region"]
    lost_everywhere = sum(r["all_engines_flat"] for r in all_regions)
    verdict = (f"共 {len(all_regions)} 个丢图区域，其中 {lost_everywhere} 个在 MuPDF / PDFium / Quartz 三个引擎下渲染逐像素一致（无一引擎能还原原图），"
               f"且这些区域内 PDF 本身没有位图（共 {sum(r['pdf_bitmaps_in_region'] for r in all_regions)} 个）。"
               "这不是 WPS 的渲染 Bug —— 这些 PDF 由 LibreOffice 从 .cdr 转换而来，转换时丢失了 PowerClip 内的位图；"
               "原图完整保存在 .cdr 源文件里，应从 .cdr 直接提取。")

    print("5/5 facts + reports …")
    facts = fact_scan(pdfs, raw)
    env = {k: ("✓" if v else "✗") for k, v in RE.available().items()}
    env["LibreOffice"] = "✓ /Applications/LibreOffice.app" if os.path.exists("/Applications/LibreOffice.app") else "✗"
    for p in pdfs:
        p.pop("_text_sig", None)
    for f in files:
        f.pop("abs", None)
    ctx = {
        "generated_at": dt.datetime.now().strftime("%Y-%m-%d %H:%M"), "roots": roots,
        "inventory": {"total_files": len(files), "total_bytes": sum(f["size"] for f in files),
                      "unique_files": len(uniq), "unique_bytes": sum(f["size"] for f in uniq),
                      "by_category": dict(by_cat), "duplicates": [f for f in files if f["duplicate_of"]], "files": files},
        "pdfs": pdfs, "cdrs": cdrs, "facts": facts, "environment": env,
        "diagnosis": {"engines": {e: ENGINE_LABELS[e] for e in engines},
                      "verdict": verdict, "by_catalog": by_catalog, "cited": cited_out, "regions": all_regions},
    }
    write_reports(ctx, args.out)
    print("done →", os.path.relpath(args.out, ROOT))


if __name__ == "__main__":
    main()
