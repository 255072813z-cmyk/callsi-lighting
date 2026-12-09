"""Shared access to the raw catalogue: which CDR/PDF pair is which section, where every
bitmap sits, and a cache of decoded sRGB bitmaps (so each 500 MB .cdr is streamed once).

Selecting spreads on the command line:  --only 01:4,04:2   (section prefix : spread)
"""
from __future__ import annotations

import glob
import json
import os
import re
from dataclasses import asdict
from typing import Iterable, Optional

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
RAW = os.path.join(ROOT, "raw-assets")
CACHE = os.path.join(ROOT, ".cache")
PROCESSED = os.path.join(ROOT, "processed-assets")

# Order = order in the printed catalogue. Slugs/titles are the public (English) names.
SECTIONS = [
    ("0a封面简介", "company-profile", "Cover & Company Profile"),
    ("01线条灯瓦楞灯", "linear-facade-roof-tile", "Linear Facade & Roof Tile Lights"),
    ("02洗墙灯", "wall-washers", "Wall Washers"),
    ("03链条灯-投光灯", "chain-lights-floodlights", "Chain Lights & Floodlights"),
    ("04窗台灯抱树灯壁灯", "window-tree-wall-lights", "Window-Sill, Tree-Hugger & Wall Lights"),
    ("05点光源", "pixel-dots", "Pixel Dot Lights"),
    ("06水底灯地埋灯", "underwater-inground", "Underwater & Inground Lights"),
    ("07隧道灯工矿灯", "tunnel-highbay-control", "Tunnel & High Bay Lights, Power & Control"),
]
FULL_CATALOG_ID = "callsi-full-catalog"
BITMAP_MAX_SIDE = 3200  # cache resolution: enough for 1600w @2x and 220 dpi page rebuilds


class Section:
    def __init__(self, stem: str, slug: str, title: str, order: int):
        self.stem, self.slug, self.title, self.order = stem, slug, title, order
        self.cdr = _find(f"{stem}.cdr")
        self.pdf = _find(f"{stem}.pdf")

    def __repr__(self) -> str:
        return f"<Section {self.slug}>"

    @property
    def prefix(self) -> str:
        return self.stem[:2]

    # -- layout ----------------------------------------------------------
    def layout(self, page_w: float, page_h: float):
        from cdr_x4 import CdrFile, Placement

        os.makedirs(os.path.join(CACHE, "layout"), exist_ok=True)
        path = os.path.join(CACHE, "layout", f"{self.slug}.v2.json")  # v2: + clip_path
        if os.path.exists(path) and os.path.getmtime(path) > os.path.getmtime(self.cdr):
            return [Placement(**{**d, "bbox_pt": tuple(d["bbox_pt"]),
                                 "clip_pt": tuple(d["clip_pt"]) if d["clip_pt"] else None,
                                 "transform": tuple(d["transform"]) if d.get("transform") else None,
                                 "clip_path": d.get("clip_path")})
                    for d in json.load(open(path))]
        pl = CdrFile(self.cdr).layout(page_w, page_h)
        json.dump([asdict(p) for p in pl], open(path, "w"))
        return pl

    # -- bitmaps ---------------------------------------------------------
    def bitmap_path(self, image_id: int) -> str:
        return os.path.join(CACHE, "bitmaps", self.slug, f"{image_id}.png")

    def ensure_bitmaps(self, ids: Iterable[int], log=print) -> dict:
        """Decode (ICC sRGB, alpha kept, long side <= BITMAP_MAX_SIDE) any missing ids into the cache."""
        from cdr_x4 import CdrFile, bitmap_to_rgba

        ids = set(ids)
        todo = {i for i in ids if not os.path.exists(self.bitmap_path(i))}
        meta_path = os.path.join(CACHE, "bitmaps", self.slug, "_meta.json")
        meta = json.load(open(meta_path)) if os.path.exists(meta_path) else {}
        if todo:
            os.makedirs(os.path.dirname(self.bitmap_path(0)), exist_ok=True)
            log(f"   decoding {len(todo)} bitmap(s) from {os.path.basename(self.cdr)} …")
            for b in CdrFile(self.cdr).iter_bitmaps(want=todo):
                img = bitmap_to_rgba(b, max_side=BITMAP_MAX_SIDE)
                tmp = self.bitmap_path(b.image_id) + f".{os.getpid()}.tmp"
                img.save(tmp, "PNG", compress_level=3)
                os.replace(tmp, self.bitmap_path(b.image_id))   # atomic: parallel runs never read half a file
                meta[str(b.image_id)] = {"w": b.width, "h": b.height, "mask": b.has_mask,
                                         "color": b.color_model_name}
                b.payload = None
            if os.path.exists(meta_path):   # merge with entries another run wrote meanwhile
                meta = {**json.load(open(meta_path)), **meta}
            json.dump(meta, open(meta_path + ".tmp", "w"), indent=1)
            os.replace(meta_path + ".tmp", meta_path)
        return {i: meta.get(str(i), {}) for i in ids}


def _find(name: str) -> Optional[str]:
    hits = sorted(glob.glob(os.path.join(RAW, "**", name), recursive=True))
    seen = {}
    for h in hits:
        seen.setdefault(os.path.realpath(h), h)
    return next(iter(seen.values()), None)


def sections() -> list[Section]:
    return [Section(stem, slug, title, i) for i, (stem, slug, title) in enumerate(SECTIONS)]


def parse_only(spec: Optional[str]) -> Optional[dict]:
    """'01:4,04:2' -> {'01': {4}, '04': {2}}; None = everything."""
    if not spec:
        return None
    out: dict = {}
    for part in spec.split(","):
        pre, _, sp = part.strip().partition(":")
        out.setdefault(pre, set())
        if sp:
            out[pre].update(int(x) for x in sp.split("+"))
    return out


def selected(sec: Section, spread: int, only: Optional[dict]) -> bool:
    if only is None:
        return True
    if sec.prefix not in only:
        return False
    return not only[sec.prefix] or spread in only[sec.prefix]


def page_labels(page) -> tuple[str, str]:
    """Printed page numbers (left, right) of a spread, e.g. ('07', '08'). '' when unnumbered."""
    W, H = page.rect.width, page.rect.height
    left = right = ""
    for x0, y0, x1, y1, w, *_ in page.get_text("words"):
        if re.fullmatch(r"\d{2}", w) and y0 > H * 0.9:
            if (x0 + x1) / 2 < W / 2:
                left = left or w
            else:
                right = right or w
    return left, right


def page_id(sec: Section, spread: int, side: int, label: str) -> str:
    if label:
        return f"p{label}"
    if sec.slug == "company-profile":
        return {(1, 0): "back-cover", (1, 1): "front-cover", (2, 0): "profile-1", (2, 1): "profile-2"}.get(
            (spread, side), f"s{spread}{'lr'[side]}")
    return f"s{spread}{'lr'[side]}"
