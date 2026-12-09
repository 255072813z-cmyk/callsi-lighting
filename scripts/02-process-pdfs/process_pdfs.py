#!/usr/bin/env python3
"""Rebuild catalogue pages with the images LibreOffice lost, split spreads, slim, preview.

For every spread (PDF page) of every section:
  1. split into left/right printed pages;
  2. rebuild each page in three layers — vector art (text removed) → recovered CDR
     bitmaps clipped to their PowerClip container → text — i.e. CorelDRAW's own stacking;
  3. write a screen-optimised single-page PDF (<1.5 MB target) and 1600w / 800w WebP previews.
Then (full runs only) assemble one PDF per section and the whole catalogue.

    .venv/bin/python scripts/02-process-pdfs/process_pdfs.py --only 01:4,04:2   # pilot
    .venv/bin/python scripts/02-process-pdfs/process_pdfs.py                    # everything
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import sys
import time

import fitz
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lib"))
import catalog_sources as CS  # noqa: E402

IMG_DPI = 220          # resolution of re-inserted photos inside page PDFs
JPEG_Q = 82
PREVIEW_WIDTHS = (1600, 800)
OUT = os.path.join(CS.PROCESSED, "catalogs")
# Every page of this catalogue is printed in Chinese and the site is English-only (owner's rule), so the
# page PDFs, previews and catalogue PDFs are kept for reference and are never linked from public pages.
NOT_PUBLIC = {"public": False, "reason": "Chinese-language catalogue page; the site is English-only"}


def sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _copy_page(src: fitz.Document, pno: int) -> fitz.Document:
    d = fitz.open()
    d.insert_pdf(src, from_page=pno, to_page=pno)
    return d


def _redact(page: fitz.Page, rect: fitz.Rect, images: int, graphics: int, text: int) -> None:
    # Grow outer edges: MuPDF keeps page-sized background paths unless strictly inside the box.
    r = fitz.Rect(rect)
    pr = page.rect
    r.x0 = r.x0 - 10 if r.x0 <= pr.x0 + 1 else r.x0
    r.y0 = r.y0 - 10 if r.y0 <= pr.y0 + 1 else r.y0
    r.x1 = r.x1 + 10 if r.x1 >= pr.x1 - 1 else r.x1
    r.y1 = r.y1 + 10 if r.y1 >= pr.y1 - 1 else r.y1
    page.add_redact_annot(r, fill=False)
    page.apply_redactions(images=images, graphics=graphics, text=text)


def _area(r: fitz.Rect) -> float:
    return 0.0 if r.is_empty else r.width * r.height


def iou(a, b) -> float:
    a, b = fitz.Rect(a), fitz.Rect(b)
    return _area(a & b) / max(1e-6, _area(a | b))


def remask_targets(sec: CS.Section, page: fitz.Page, placements) -> list:
    """PDF images that lost their CorelDRAW cut-out mask (LibreOffice drops /SMask).
    Returns [(pdf_rect, placement)] — every instance on the page gets the original masked bitmap."""
    direct = [p for p in placements if not p.clipped]
    if not direct:
        return []
    doc = page.parent
    by_xref: dict = {}
    for im in page.get_image_info(xrefs=True):
        if im["xref"]:
            by_xref.setdefault(im["xref"], []).append(fitz.Rect(im["bbox"]))
    out = []
    for xref, rects in by_xref.items():
        if doc.xref_get_key(xref, "SMask")[1] not in ("null", ""):
            continue
        score, best = max(((iou(p.bbox_pt, r), p) for r in rects for p in direct), key=lambda t: t[0])
        if score < 0.5 or not has_transparency(sec, best.image_id):
            continue
        out.extend((r, best) for r in rects)
    return out


_transp: dict = {}


def has_transparency(sec: CS.Section, image_id: int) -> bool:
    k = (sec.slug, image_id)
    if k not in _transp:
        a = Image.open(sec.bitmap_path(image_id)).getchannel("A") if os.path.exists(sec.bitmap_path(image_id)) else None
        _transp[k] = bool(a is not None and a.getextrema()[0] < 250)
    return _transp[k]


def layers_for_half(src: fitz.Document, pno: int, half: fitz.Rect, other: fitz.Rect, remask=()):
    """Return (graphics_doc, text_doc), each holding only this half's content.
    Images listed in `remask` are taken out of the graphics layer (re-inserted with their mask)."""
    g = _copy_page(src, pno)
    if remask:
        rects = [r for r, _ in remask]
        for im in g[0].get_image_info(xrefs=True):
            if im["xref"] and any(iou(im["bbox"], r) > 0.98 for r in rects):
                g[0].delete_image(im["xref"])
    _redact(g[0], g[0].rect, fitz.PDF_REDACT_IMAGE_NONE, fitz.PDF_REDACT_LINE_ART_NONE, fitz.PDF_REDACT_TEXT_REMOVE)
    _redact(g[0], other, fitz.PDF_REDACT_IMAGE_PIXELS, fitz.PDF_REDACT_LINE_ART_REMOVE_IF_COVERED,
            fitz.PDF_REDACT_TEXT_REMOVE)
    t = _copy_page(src, pno)
    _redact(t[0], t[0].rect, fitz.PDF_REDACT_IMAGE_REMOVE, fitz.PDF_REDACT_LINE_ART_REMOVE_IF_COVERED,
            fitz.PDF_REDACT_TEXT_NONE)
    _redact(t[0], other, fitz.PDF_REDACT_IMAGE_NONE, fitz.PDF_REDACT_LINE_ART_NONE, fitz.PDF_REDACT_TEXT_REMOVE)
    return g, t


def oriented(img: Image.Image, p) -> Image.Image:
    """Apply the bitmap's own CorelDRAW transform (mirror, then counter-clockwise rotation).
    The result's bounds are the object's axis-aligned bbox."""
    from PIL import ImageOps
    mirror, deg = p.orientation
    if mirror:
        img = ImageOps.mirror(img)
    if abs(deg) > 0.05:
        img = img.convert("RGBa").rotate(deg, resample=Image.BICUBIC, expand=True).convert("RGBA")
    return img


def path_mask(subpaths, size, ox, oy, kx, ky, ss: int = 4) -> Image.Image:
    """Rasterise a CorelDRAW curve container (even-odd, like CorelDRAW's default fill), anti-aliased."""
    from PIL import ImageChops
    W, H = size[0] * ss, size[1] * ss

    def P(x, y):
        return ((x - ox) * kx * ss, (y - oy) * ky * ss)

    out = Image.new("L", (W, H), 0)
    for sp in subpaths:
        pts, cur = [], None
        for seg in sp:
            op = seg[0]
            if op in ("M", "L"):
                cur = (seg[1], seg[2])
                pts.append(P(*cur))
            elif op == "C" and cur:
                (x0, y0), (x1, y1, x2, y2, x3, y3) = cur, seg[1:]
                for i in range(1, 17):
                    t = i / 16
                    u = 1 - t
                    pts.append(P(u ** 3 * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * x3,
                                 u ** 3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y3))
                cur = (x3, y3)
        if len(pts) >= 3:
            m = Image.new("L", (W, H), 0)
            ImageDraw.Draw(m).polygon(pts, fill=255)
            out = ImageChops.logical_xor(out.convert("1"), m.convert("1")).convert("L")
    return out.resize(size, Image.LANCZOS)


def clipped_image(sec: CS.Section, p, half: fitz.Rect):
    """Crop a recovered bitmap to its container (∩ this half), apply the clip shape, encode JPEG + mask."""
    b = fitz.Rect(p.bbox_pt)
    v = fitz.Rect(p.visible_pt) & half
    if v.is_empty or v.width < 2 or v.height < 2:
        return None
    img = oriented(Image.open(sec.bitmap_path(p.image_id)).convert("RGBA"), p)
    sx, sy = img.width / b.width, img.height / b.height
    crop = img.crop((round((v.x0 - b.x0) * sx), round((v.y0 - b.y0) * sy),
                     round((v.x1 - b.x0) * sx), round((v.y1 - b.y0) * sy)))
    tw = max(1, round(v.width / 72 * IMG_DPI))
    if crop.width > tw:
        th = max(1, round(crop.height * tw / crop.width))
        crop = crop.convert("RGBa").resize((tw, th), Image.LANCZOS).convert("RGBA")
    alpha = crop.getchannel("A")
    shape = None
    kx, ky = crop.width / v.width, crop.height / v.height
    if p.clip_shape == "ellipse" and p.clip_pt:
        c = fitz.Rect(p.clip_pt)
        shape = Image.new("L", crop.size, 0)
        ImageDraw.Draw(shape).ellipse([(c.x0 - v.x0) * kx, (c.y0 - v.y0) * ky,
                                       (c.x1 - v.x0) * kx - 1, (c.y1 - v.y0) * ky - 1], fill=255)
    elif getattr(p, "clip_path", None):
        shape = path_mask(p.clip_path, crop.size, v.x0, v.y0, kx, ky)
    if shape is not None:
        from PIL import ImageChops
        alpha = ImageChops.multiply(alpha, shape)
    rgb = crop.convert("RGB")
    jb = io.BytesIO()
    rgb.save(jb, "JPEG", quality=JPEG_Q, optimize=True, progressive=True)
    mb = None
    if alpha.getextrema()[0] < 255:
        mbuf = io.BytesIO()
        Image.frombytes("L", alpha.size, alpha.tobytes()).save(mbuf, "PNG", optimize=True)  # no ICC on a mask
        mb = mbuf.getvalue()
    return v, jb.getvalue(), mb


def build_page(sec: CS.Section, src: fitz.Document, pno: int, side: int, placements, remask) -> fitz.Document:
    from types import SimpleNamespace
    W, H = src[pno].rect.width, src[pno].rect.height
    half = fitz.Rect(side * W / 2, 0, (side + 1) * W / 2, H)
    other = fitz.Rect((1 - side) * W / 2, 0, (2 - side) * W / 2, H)
    g, t = layers_for_half(src, pno, half, other, remask)
    out = fitz.open()
    page = out.new_page(width=W / 2, height=H)
    page.show_pdf_page(page.rect, g, 0, clip=half)
    for r, p in remask:  # originals with their cut-out masks, exactly where the PDF had them
        q = SimpleNamespace(image_id=p.image_id, bbox_pt=tuple(r), visible_pt=tuple(r), clip_pt=None,
                            clip_shape=None, orientation=p.orientation)
        res = clipped_image(sec, q, half)
        if res:
            v, jpeg, mask = res
            page.insert_image(v - (half.x0, 0, half.x0, 0), stream=jpeg, mask=mask, keep_proportion=False)
    # CorelDRAW stores objects front-to-back: paint in reverse so the first-stored ends on top
    for p in reversed([p for p in placements if p.clipped]):
        r = clipped_image(sec, p, half)
        if r is None:
            continue
        v, jpeg, mask = r
        page.insert_image(v - (half.x0, 0, half.x0, 0), stream=jpeg, mask=mask, keep_proportion=False)
    page.show_pdf_page(page.rect, t, 0, clip=half)
    return out


def recovered_on(placements, side: int, W: float, H: float) -> list[int]:
    half = fitz.Rect(side * W / 2, 0, (side + 1) * W / 2, H)
    out = set()
    for p in placements:
        v = fitz.Rect(p.visible_pt) & half
        if not v.is_empty and v.width > 2 and v.height > 2:
            out.add(p.image_id)
    return sorted(out)


def save_pdf(doc: fitz.Document, path: str) -> int:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    doc.set_metadata({"producer": "Callsi catalogue pipeline", "creator": "Callsi"})
    doc.save(path, garbage=4, deflate=True, clean=True)
    return os.path.getsize(path)


def previews(doc: fitz.Document, base: str) -> dict:
    out = {}
    pg = doc[0]
    os.makedirs(os.path.dirname(base), exist_ok=True)
    for w in PREVIEW_WIDTHS:
        z = w / pg.rect.width
        pix = pg.get_pixmap(matrix=fitz.Matrix(z, z), alpha=False)
        im = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
        path = f"{base}-{w}.webp"
        im.save(path, "WEBP", quality=80 if w >= 1600 else 78, method=6)
        out[str(w)] = {"path": os.path.relpath(path, CS.PROCESSED), "bytes": os.path.getsize(path),
                       "width": im.width, "height": im.height}
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--only", help="e.g. 01:4,04:2 (section prefix:spread[+spread]) or 03,04 (whole sections); default = all")
    ap.add_argument("--full", action="store_true", help="also reassemble the full catalogue PDF from the manifest's pages")
    ap.add_argument("--compare", default=os.path.join(CS.ROOT, "reports", "pilot"),
                    help="write before/after comparison images here")
    args = ap.parse_args()
    only = CS.parse_only(args.only)
    os.makedirs(OUT, exist_ok=True)
    manifest_path = os.path.join(OUT, "manifest.json")
    manifest = json.load(open(manifest_path)) if os.path.exists(manifest_path) else {"pages": {}, "sections": {}}
    t0 = time.time()
    for sec in CS.sections():
        if not sec.pdf or not sec.cdr:
            continue
        src = fitz.open(sec.pdf)
        spreads = [s for s in range(1, src.page_count + 1) if CS.selected(sec, s, only)]
        if not spreads:
            continue
        W, H = src[0].rect.width, src[0].rect.height
        layout = sec.layout(W, H)
        need = {p.image_id for p in layout if p.spread in spreads}
        print(f"{sec.slug}: spreads {spreads}, {len({p.image_id for p in layout if p.clipped and p.spread in spreads})} "
              f"lost image(s) to place, {len(need)} bitmaps checked for lost masks")
        sec.ensure_bitmaps(need)
        for s in spreads:
            pl_all = [p for p in layout if p.spread == s]
            pl = [p for p in pl_all if p.clipped]
            remask = remask_targets(sec, src[s - 1], pl_all)
            labels = CS.page_labels(src[s - 1])
            halves = []
            for side in (0, 1):
                pid = CS.page_id(sec, s, side, labels[side])
                doc = build_page(sec, src, s - 1, side, pl, remask)
                pdf_path = os.path.join(OUT, sec.slug, "pages", f"{pid}.pdf")
                n = save_pdf(doc, pdf_path)
                prev = previews(fitz.open(pdf_path), os.path.join(OUT, sec.slug, "previews", pid))
                manifest["pages"][f"{sec.slug}/{pid}"] = {
                    "section": sec.slug, "page_id": pid, "spread": s, "side": "left" if side == 0 else "right",
                    "printed": labels[side], "order": sec.order * 1000 + s * 2 + side,
                    "pdf": os.path.relpath(pdf_path, CS.PROCESSED), "pdf_bytes": n, "sha256": sha256(pdf_path),
                    "previews": prev, "recovered_images": recovered_on(pl, side, W, H),
                    "remasked_images": sorted({p.image_id for r, p in remask
                                               if not (fitz.Rect(r) & fitz.Rect(side * W / 2, 0, (side + 1) * W / 2, H)).is_empty}),
                    **NOT_PUBLIC,
                }
                halves.append(pdf_path)
                print(f"   spread {s} {pid:<12} {n / 1024:7.0f} KB  preview {prev['1600']['bytes'] / 1024:5.0f} KB")
            if args.compare:
                compare_image(sec, src, s, halves, args.compare)
        # section + full catalogue only when the whole section was processed
        if only is None or not only.get(sec.prefix):
            build_section_pdf(sec, manifest)
    if only is None or args.full:
        build_full_catalog(manifest)
    json.dump(manifest, open(manifest_path, "w"), indent=1, ensure_ascii=False)
    print(f"done in {time.time() - t0:.0f}s → {os.path.relpath(OUT, CS.ROOT)}")


def compare_image(sec, src, s, halves, out_dir) -> None:
    """Before (LibreOffice PDF) / after (rebuilt) / CorelDRAW thumbnail, for review."""
    import zipfile
    os.makedirs(out_dir, exist_ok=True)
    z = 700 / src[s - 1].rect.width
    pix = src[s - 1].get_pixmap(matrix=fitz.Matrix(z, z), alpha=False)
    before = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
    after = Image.new("RGB", before.size, "white")
    x = 0
    for hp in halves:
        pg = fitz.open(hp)[0]
        px = pg.get_pixmap(matrix=fitz.Matrix(z, z), alpha=False)
        after.paste(Image.frombytes("RGB", (px.width, px.height), px.samples), (x, 0))
        x += px.width
    zf = zipfile.ZipFile(sec.cdr)
    thumb = Image.open(io.BytesIO(zf.read(f"metadata/thumbnails/page{s}.bmp"))).convert("RGB").resize(before.size, Image.LANCZOS)
    sheet = Image.new("RGB", (before.width, before.height * 3 + 60), "white")
    d = ImageDraw.Draw(sheet)
    for i, (im, cap) in enumerate(((before, "BEFORE — LibreOffice PDF"), (after, "AFTER — rebuilt from CDR"),
                                   (thumb, "CorelDRAW's own preview (reference)"))):
        y = i * (before.height + 20)
        sheet.paste(im, (0, y + 20))
        d.text((4, y + 4), cap, fill=(200, 0, 0))
    sheet.save(os.path.join(out_dir, f"rebuild-{sec.slug}-spread{s}.jpg"), quality=86)


def build_section_pdf(sec: CS.Section, manifest: dict) -> None:
    pages = sorted((v for v in manifest["pages"].values() if v["section"] == sec.slug), key=lambda v: v["order"])
    if sec.slug == "company-profile":  # front cover first, back cover last
        pages.sort(key=lambda v: {"front-cover": 0, "profile-1": 1, "profile-2": 2, "back-cover": 9}.get(v["page_id"], 5))
    doc = fitz.open()
    for v in pages:
        doc.insert_pdf(fitz.open(os.path.join(CS.PROCESSED, v["pdf"])))
    path = os.path.join(OUT, sec.slug, f"{sec.slug}.pdf")
    n = save_pdf(doc, path)
    manifest["sections"][sec.slug] = {"title": sec.title, "pdf": os.path.relpath(path, CS.PROCESSED), "bytes": n,
                                      "pages": [v["page_id"] for v in pages], "sha256": sha256(path), **NOT_PUBLIC}
    print(f"   section PDF {sec.slug}: {len(pages)} pages, {n / 1048576:.1f} MB")


def build_full_catalog(manifest: dict) -> None:
    order = []
    prof = [v for v in manifest["pages"].values() if v["section"] == "company-profile"]
    by = {v["page_id"]: v for v in prof}
    order += [by[k] for k in ("front-cover", "profile-1", "profile-2") if k in by]
    order += sorted((v for v in manifest["pages"].values() if v["section"] != "company-profile"), key=lambda v: v["order"])
    if "back-cover" in by:
        order.append(by["back-cover"])
    doc = fitz.open()
    for v in order:
        doc.insert_pdf(fitz.open(os.path.join(CS.PROCESSED, v["pdf"])))
    path = os.path.join(OUT, f"{CS.FULL_CATALOG_ID}.pdf")
    n = save_pdf(doc, path)
    cover = os.path.join(OUT, f"{CS.FULL_CATALOG_ID}-cover.webp")
    pg = doc[0]
    pix = pg.get_pixmap(matrix=fitz.Matrix(600 / pg.rect.width, 600 / pg.rect.width), alpha=False)
    Image.frombytes("RGB", (pix.width, pix.height), pix.samples).save(cover, "WEBP", quality=80, method=6)
    manifest["full"] = {"pdf": os.path.relpath(path, CS.PROCESSED), "bytes": n, "pages": len(order),
                        "cover": os.path.relpath(cover, CS.PROCESSED), "sha256": sha256(path), **NOT_PUBLIC}
    print(f"   full catalogue: {len(order)} pages, {n / 1048576:.1f} MB")


if __name__ == "__main__":
    main()
