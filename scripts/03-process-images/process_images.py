#!/usr/bin/env python3
"""Turn the catalogue's original CorelDRAW bitmaps into web images.

Every bitmap placed on a catalogue page is:
  • decoded from the .cdr (full resolution, ICC CMYK→sRGB, cut-out mask kept),
  • oriented exactly as the designer placed it (mirror / rotation),
  • classified  role:  product | detail | scene | cct-swatch | dimension-drawing | text-graphic | logo | qr
                presentation:  cutout (transparent, for #1D1D1F) | studio-frame (opaque, for #F5F5F7) | scene,
  • screened with on-device OCR (Apple Vision): Chinese text, stock watermarks, QR codes → not public,
  • written as WebP 400 / 800 / 1600 w (never upscaled).
Positions are kept (page + bbox) so 04-extract-catalog can attach each image to the product it
sits next to — images are never guessed onto models.

    .venv/bin/python scripts/03-process-images/process_images.py --only 01:4,04:2
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import time
from collections import defaultdict

import fitz
import numpy as np
from PIL import Image, ImageDraw, ImageOps

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lib"))
import catalog_sources as CS  # noqa: E402
import vision_ocr  # noqa: E402

WIDTHS = (400, 800, 1600)
OUT = os.path.join(CS.PROCESSED, "images")
OCR_CACHE = os.path.join(CS.CACHE, "ocr")
WEBP_Q = 82
HEADER_BAND = 70  # pt; page furniture (logo, cert icons) lives above this


# --------------------------------------------------------------------------- helpers
def oriented(img: Image.Image, p) -> Image.Image:
    mirror, deg = p.orientation
    if mirror:
        img = ImageOps.mirror(img)
    if abs(deg) > 0.05:
        img = img.convert("RGBa").rotate(deg, resample=Image.BICUBIC, expand=True).convert("RGBA")
    return img


def stats(img: Image.Image) -> dict:
    a = np.asarray(img.convert("RGBA"))
    al = a[..., 3]
    rgb = a[..., :3].astype(np.int16)
    vis = al > 128
    nvis = max(1, int(vis.sum()))
    sat = float((rgb.max(-1) - rgb.min(-1))[vis].mean()) if vis.any() else 0.0
    white = float(((rgb.min(-1) > 235) & vis).sum() / nvis)
    border = np.concatenate([a[:3].reshape(-1, 4), a[-3:].reshape(-1, 4), a[:, :3].reshape(-1, 4), a[:, -3:].reshape(-1, 4)])
    bvis = border[border[:, 3] > 128][:, :3]
    return {
        "transparent": round(1 - vis.mean(), 3),
        "saturation": round(sat, 1),
        "white": round(white, 3),
        "border_std": round(float(bvis.std()) if len(bvis) else 0.0, 1),
        "border_mean": round(float(bvis.mean()) if len(bvis) else 0.0, 1),
    }


def solidity(img: Image.Image) -> float:
    """Share of the non-white ink that survives a 5 px erosion: ~0 for line drawings, high for photographed objects."""
    from PIL import ImageFilter
    g = img.convert("RGBA")
    bg = Image.new("RGBA", g.size, (255, 255, 255, 255))
    bg.alpha_composite(g)
    L = bg.convert("L")
    L.thumbnail((800, 800))
    ink = np.asarray(L) < 225
    if not ink.any():
        return 0.0
    er = np.asarray(Image.fromarray((ink * 255).astype("uint8")).filter(ImageFilter.MinFilter(5))) > 0
    return round(float(er.sum() / ink.sum()), 3)


def inside_clip(full: Image.Image, p) -> float:
    """Share of the cut-out's visible pixels that fall inside its ellipse container (1.0 = whole product shown)."""
    a = np.asarray(full.getchannel("A")) > 128
    if not a.any():
        return 0.0
    b, c = fitz.Rect(p.bbox_pt), fitz.Rect(p.clip_pt)
    kx, ky = full.width / b.width, full.height / b.height
    e = Image.new("L", full.size, 0)
    ImageDraw.Draw(e).ellipse([(c.x0 - b.x0) * kx, (c.y0 - b.y0) * ky, (c.x1 - b.x0) * kx, (c.y1 - b.y0) * ky], fill=255)
    return round(float((a & (np.asarray(e) > 0)).sum() / a.sum()), 3)


def native_alpha(img: Image.Image) -> dict:
    """Alpha of the bitmap as stored in the CDR (before rotation adds transparent corners)."""
    a = np.asarray(img.getchannel("A"))
    return {"native_opaque": round(float((a >= 247).mean()), 3),
            "soft": round(float(((a > 8) & (a < 247)).mean()), 3)}   # feathered / faded edges


def trim_alpha(img: Image.Image, pad: float = 0.02) -> Image.Image:
    bb = img.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    if not bb:
        return img
    x0, y0, x1, y1 = bb
    px, py = round((x1 - x0) * pad), round((y1 - y0) * pad)
    return img.crop((max(0, x0 - px), max(0, y0 - py), min(img.width, x1 + px), min(img.height, y1 + py)))


def crop_to(img: Image.Image, bbox_pt, region_pt) -> Image.Image:
    b = fitz.Rect(bbox_pt)
    v = fitz.Rect(region_pt) & b
    sx, sy = img.width / b.width, img.height / b.height
    return img.crop((round((v.x0 - b.x0) * sx), round((v.y0 - b.y0) * sy),
                     round((v.x1 - b.x0) * sx), round((v.y1 - b.y0) * sy)))


def container_fill(src_page: fitz.Page, clip_pt) -> tuple:
    """Colour LibreOffice left in the empty container = the container's own fill (e.g. grey disc)."""
    r = fitz.Rect(clip_pt)
    c = fitz.Rect(r.x0 + r.width * 0.4, r.y0 + r.height * 0.4, r.x1 - r.width * 0.4, r.y1 - r.height * 0.4)
    pix = src_page.get_pixmap(clip=c, matrix=fitz.Matrix(1, 1), alpha=False)
    arr = np.frombuffer(pix.samples, np.uint8).reshape(-1, pix.n)[:, :3]
    return tuple(int(v) for v in np.median(arr, 0)) if len(arr) else (167, 169, 172)


def detail_disc(full: Image.Image, p, fill: tuple) -> Image.Image:
    """The circular close-up exactly as printed: product over the disc colour, transparent outside."""
    clip = fitz.Rect(p.clip_pt)
    region = crop_to(full, p.bbox_pt, clip)
    # region may be smaller than the clip if the bitmap doesn't cover it: place it on a clip-sized canvas
    b = fitz.Rect(p.bbox_pt)
    sx = full.width / b.width
    W, H = max(1, round(clip.width * sx)), max(1, round(clip.height * sx))
    canvas = Image.new("RGBA", (W, H), fill + (255,))
    ox, oy = round((max(b.x0, clip.x0) - clip.x0) * sx), round((max(b.y0, clip.y0) - clip.y0) * sx)
    canvas.alpha_composite(region.resize((min(W - ox, region.width), min(H - oy, region.height))), (ox, oy))
    mask = Image.new("L", (W * 4, H * 4), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, W * 4 - 1, H * 4 - 1], fill=255)
    canvas.putalpha(mask.resize((W, H), Image.LANCZOS))
    return canvas


def save_webp(img: Image.Image, base: str, alpha: bool) -> list[dict]:
    os.makedirs(os.path.dirname(base), exist_ok=True)
    widths = [w for w in WIDTHS if w <= img.width]
    if img.width < max(WIDTHS) and (not widths or img.width - widths[-1] > 100):
        widths.append(img.width)  # keep the native resolution when it falls between ladder steps
    out = []
    for w in widths:
        im = img if w == img.width else img.convert("RGBa").resize(
            (w, max(1, round(img.height * w / img.width))), Image.LANCZOS).convert("RGBA")
        if not alpha:
            im = im.convert("RGB")
        path = f"{base}-{w}.webp"
        im.save(path, "WEBP", quality=WEBP_Q, method=6, alpha_quality=90)
        out.append({"w": im.width, "h": im.height, "path": os.path.relpath(path, CS.PROCESSED),
                    "bytes": os.path.getsize(path)})
    return out


def ocr(sec: CS.Section, image_id: int, img: Image.Image) -> dict:
    tag = "-edited" if (sec.slug, image_id) in REVIEWED_EDITS else ""  # edited pixels need their own OCR
    path = os.path.join(OCR_CACHE, sec.slug, f"{image_id}{tag}.json")
    if os.path.exists(path):
        return json.load(open(path))
    r = vision_ocr.analyse(img)
    f = vision_ocr.flags(r)
    f["lines"] = [t for t, c, _ in r["text"] if c >= 0.3]
    os.makedirs(os.path.dirname(path), exist_ok=True)
    json.dump(f, open(path, "w"), ensure_ascii=False)
    return f


def swatch_groups(placements) -> set:
    """≥5 equal-size bitmaps in one row on one spread (colour-temperature strips)."""
    groups = defaultdict(list)
    for p in placements:
        v = fitz.Rect(p.visible_pt)
        groups[(p.spread, round(v.height / 4), round(v.y0 / 4))].append(p)
    return {id(p) for g in groups.values() if len(g) >= 5 for p in g}


# --------------------------------------------------------------------------- classify
# Found on the contact-sheet review: opaque scene photos whose statistics match a product shot.
REVIEWED_SCENES = {
    ("company-profile", 149): "city night photo (cover collage tile)",
    ("tunnel-highbay-control", 108): "stadium photo",
}


# Owner-approved edits of catalogue photos (2026-12-09). Boxes are in the bitmap's native pixels and are
# painted in the screen's own black. Only text is removed: nothing is added or redrawn.
REVIEWED_EDITS = {
    ("tunnel-highbay-control", 116): {
        "boxes": [(302, 132, 350, 250), (183, 298, 220, 320), (310, 298, 345, 320), (430, 298, 466, 320),
                  (158, 328, 203, 347), (240, 328, 312, 347), (343, 328, 402, 347), (443, 328, 488, 347)],
        "fill": (0, 0, 0, 255),
        "reason": "catalogue photo; Chinese labels on the touchscreen blanked (owner's request), nothing added",
    },
}


def classify(p, st: dict, oc: dict, half_area: float, in_swatch: bool, slug: str = "") -> tuple[str, str, bool, str]:
    """-> role, presentation, public, reason"""
    if (slug, p.image_id) in REVIEWED_SCENES:
        return "scene", "scene", False, f"scene photo ({REVIEWED_SCENES[slug, p.image_id]}, visual review): source unverified, needs your OK before publishing"
    v = fitz.Rect(p.visible_pt)
    area = v.width * v.height / half_area
    if v.y1 <= HEADER_BAND and area < 0.02:
        return "logo", "cutout", False, "page header furniture"
    if oc.get("qr_or_barcode"):
        return "qr", "studio-frame", False, "QR / barcode"
    if oc.get("watermark"):
        return "scene", "scene", False, "stock-photo watermark: " + oc.get("text", "")[:60]
    if in_swatch:
        return "cct-swatch", "studio-frame", True, ""
    if oc.get("has_cjk_text"):
        return "text-graphic", "studio-frame", False, "contains Chinese text (site is English-only)"
    opaque = st["transparent"] < 0.1
    if p.clip_shape == "ellipse":
        return "detail", "cutout", True, ""
    if st["transparent"] > 0.95:
        return "decoration", "cutout", False, "mostly transparent overlay / shadow"
    if st.get("soft", 0) > 0.08 and area >= 0.10:
        return "scene", "scene", False, "scene photo (feathered hero image): source unverified, needs your OK before publishing"
    if opaque and st["white"] > 0.55 and st["saturation"] < 18 and st.get("solidity", 0) < 0.5:
        return "dimension-drawing", "studio-frame", True, ""
    if opaque and area >= 0.22:
        return "scene", "scene", False, "scene photo: source unverified, needs your OK before publishing"
    if not opaque:
        return "product", "cutout", True, ""
    return "product", "studio-frame", True, ""


# --------------------------------------------------------------------------- main
def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--only", help="e.g. 01:4,04:2 ; default = everything")
    ap.add_argument("--no-ocr", action="store_true")
    args = ap.parse_args()
    only = CS.parse_only(args.only)
    manifest_path = os.path.join(OUT, "manifest.json")
    manifest = json.load(open(manifest_path)) if os.path.exists(manifest_path) else {}
    t0 = time.time()
    for sec in CS.sections():
        if not sec.cdr or not sec.pdf:
            continue
        src = fitz.open(sec.pdf)
        W, H = src[0].rect.width, src[0].rect.height
        pl = [p for p in sec.layout(W, H) if CS.selected(sec, p.spread, only)]
        if not pl:
            continue
        print(f"{sec.slug}: {len(pl)} placements on spreads {sorted({p.spread for p in pl})}")
        sec.ensure_bitmaps({p.image_id for p in pl})
        swatches = swatch_groups(pl)
        labels = {s: CS.page_labels(src[s - 1]) for s in {p.spread for p in pl}}
        # stale entries of these spreads are rebuilt
        for k in [k for k, v in manifest.items() if v["section"] == sec.slug and v["spread"] in labels]:
            del manifest[k]
        # one "full" asset per image id that is shown whole somewhere; discs for ellipse close-ups
        shown_whole = {p.image_id for p in pl if p.clip_shape != "ellipse"}
        done = set()
        for p in sorted(pl, key=lambda p: (p.spread, p.visible_pt[1], p.visible_pt[0])):
            v = fitz.Rect(p.visible_pt)
            side = 0 if (v.x0 + v.x1) / 2 < W / 2 else 1
            pid = CS.page_id(sec, p.spread, side, labels[p.spread][side])
            pos = {"spread": p.spread, "page": pid, "side": side,
                   "bbox": [round(v.x0 - side * W / 2, 1), round(v.y0, 1), round(v.x1 - side * W / 2, 1), round(v.y1, 1)]}
            base = Image.open(sec.bitmap_path(p.image_id)).convert("RGBA")
            edit = REVIEWED_EDITS.get((sec.slug, p.image_id))
            if edit:
                from PIL import ImageDraw
                dr = ImageDraw.Draw(base)
                for b in edit["boxes"]:
                    dr.rectangle(b, fill=edit["fill"])
            na = native_alpha(base)
            if (p.clip_shape != "ellipse" and na["native_opaque"] > 0.99
                    and abs(((p.orientation[1] + 45) % 90) - 45) > 0.5):
                # opaque photo tilted for the layout: keep the photo upright (mirror kept)
                from types import SimpleNamespace
                full = oriented(base, SimpleNamespace(orientation=(p.orientation[0], 0.0)))
            else:
                full = oriented(base, p)
            st = {**stats(full), **na}
            if st["transparent"] < 0.1:
                st["solidity"] = solidity(full)
            oc = {} if args.no_ocr else ocr(sec, p.image_id, full)
            role, pres, public, reason = classify(p, st, oc, (W / 2) * H, id(p) in swatches, sec.slug)
            if edit and role == "text-graphic":
                raise SystemExit(f"{sec.slug}/img{p.image_id}: Chinese text still found after the reviewed edit: {oc.get('text')!r}")
            if edit and role not in ("qr", "logo"):
                role, pres, public, reason = ("product", "cutout" if st["transparent"] >= 0.1 else "studio-frame",
                                              True, edit["reason"])
            if p.clip_shape == "ellipse" and p.clip_pt:
                key = f"{sec.slug}/img{p.image_id}-disc-s{p.spread}"
                img = detail_disc(full, p, container_fill(src[p.spread - 1], p.clip_pt))
                alpha = True
                st["inside_clip"] = inside_clip(full, p) if st["transparent"] >= 0.1 else 0.0
                whole = f"{sec.slug}/img{p.image_id}"
                if (st["inside_clip"] >= 0.5 and public and whole not in done
                        and p.image_id not in shown_whole):
                    # most of the cut-out sits inside the circle: the full cut-out is the product photo itself
                    wimg = trim_alpha(full)
                    wfiles = save_webp(wimg, os.path.join(OUT, whole), True)
                    done.add(whole)
                    manifest[whole] = {
                        "key": whole, "section": sec.slug, "spread": p.spread, "source": {
                            "cdr": os.path.basename(sec.cdr), "image_id": p.image_id,
                            "native": [base.width, base.height], "mirror": p.orientation[0], "rotate": p.orientation[1]},
                        "role": "product", "presentation": "cutout", "public": True,
                        "reason": "full cut-out; the catalogue shows it cropped by a circle frame",
                        "ocr_text": oc.get("text", ""), "stats": st, "placements": [pos],
                        "width": wimg.width, "height": wimg.height, "files": wfiles,
                        "sha1": hashlib.sha1(open(os.path.join(CS.PROCESSED, wfiles[-1]["path"]), "rb").read()).hexdigest()[:12],
                    }
                    print(f"   {whole:<48} product           cutout       (from circle frame)")
            else:
                key = f"{sec.slug}/img{p.image_id}"
                if key in done:
                    manifest[key]["placements"].append(pos)
                    continue
                if st["transparent"] >= 0.1:
                    img, alpha = trim_alpha(full), True
                elif p.clipped and p.clip_pt:   # opaque photo: keep the designer's crop
                    img, alpha = crop_to(full, p.bbox_pt, p.visible_pt), False
                else:
                    img, alpha = full, False
            done.add(key)
            files = save_webp(img, os.path.join(OUT, key), alpha)
            manifest[key] = {
                "key": key, "section": sec.slug, "spread": p.spread, "source": {
                    "cdr": os.path.basename(sec.cdr), "image_id": p.image_id,
                    "native": [base.width, base.height], "mirror": p.orientation[0], "rotate": p.orientation[1]},
                "role": role, "presentation": pres, "public": public, "reason": reason,
                "ocr_text": oc.get("text", ""), "stats": st, "placements": [pos],
                "width": img.width, "height": img.height, "files": files,
                "sha1": hashlib.sha1(open(os.path.join(CS.PROCESSED, files[-1]["path"]), "rb").read()).hexdigest()[:12],
            }
            big = files[-1]
            flag = "" if public else f"  [hidden: {reason}]"
            print(f"   {key:<48} {role:<17} {pres:<12} {big['w']}w {big['bytes'] / 1024:5.0f} KB{flag}")
    os.makedirs(OUT, exist_ok=True)
    json.dump(manifest, open(manifest_path, "w"), indent=1, ensure_ascii=False)
    print(f"done in {time.time() - t0:.0f}s → {os.path.relpath(manifest_path, CS.ROOT)} ({len(manifest)} assets)")


if __name__ == "__main__":
    main()
