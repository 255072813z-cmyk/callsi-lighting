"""Streaming reader for CorelDRAW X4+ (.cdr) files.

A modern .cdr is a ZIP container. `content/riffData.cdr` is a RIFF file whose
body sits in one or more zlib-compressed `LIST cmpr` blocks. Chunk sizes inside
a cmpr block are indexes into a separate (also compressed) block-length table.

The embedded bitmaps (`bmp ` chunks) are the catalogue's original photos at full
resolution, usually CMYK with an 8-bit transparency mask. LibreOffice's CDR
import drops bitmaps that sit inside PowerClips, which is why the LibreOffice
exported PDFs show grey discs / black boxes / blanks. This reader goes to the
source instead.

Everything is streamed: a 560 MB .cdr can decompress to several GB, and the
host machine has 8 GB RAM.
"""
from __future__ import annotations

import struct
import zipfile
import zlib
from dataclasses import dataclass, field
from typing import Iterator, Optional

RIFF_ENTRY = "content/riffData.cdr"
COLOR_MODELS = {1: "RGB(pal)", 2: "CMY", 3: "CMYK", 4: "CMYK255", 5: "Grayscale", 6: "BW", 7: "HSB", 8: "HLS"}


class _OffsetFile:
    """File view that starts at `base` (the stored ZIP member's first byte)."""

    def __init__(self, fh, base: int):
        self.fh, self.base = fh, base

    def seek(self, pos: int) -> None:
        self.fh.seek(self.base + pos)

    def read(self, n: int) -> bytes:
        return self.fh.read(n)


class _ZStream:
    """Sequential reader over a zlib stream stored at [start, start+length) of `f`."""

    IN_CHUNK = 1 << 20
    OUT_CHUNK = 8 << 20

    def __init__(self, f, start: int, length: int):
        self.f, self.left = f, length
        self.f.seek(start)
        self.d = zlib.decompressobj()
        self.buf = bytearray()
        self.pos = 0  # bytes consumed from the decompressed stream

    def _more(self) -> bool:
        if self.d.unconsumed_tail:
            out = self.d.decompress(self.d.unconsumed_tail, self.OUT_CHUNK)
        elif self.left > 0:
            data = self.f.read(min(self.IN_CHUNK, self.left))
            self.left -= len(data)
            if not data:
                self.left = 0
                return False
            out = self.d.decompress(data, self.OUT_CHUNK)
        else:
            out = self.d.flush()
            if not out:
                return False
        self.buf += out
        return True

    def read(self, n: int) -> bytes:
        while len(self.buf) < n and self._more():
            pass
        out = bytes(self.buf[:n])
        del self.buf[:n]
        self.pos += len(out)
        return out

    def skip(self, n: int) -> None:
        while n > 0:
            if not self.buf and not self._more():
                break
            k = min(n, len(self.buf))
            del self.buf[:k]
            n -= k
            self.pos += k


@dataclass
class CdrBitmap:
    image_id: int
    color_model: int
    width: int
    height: int
    bpp: int
    data_bytes: int
    chunk_bytes: int
    has_mask: bool
    payload: Optional[bytes] = field(default=None, repr=False)

    @property
    def color_model_name(self) -> str:
        return COLOR_MODELS.get(self.color_model, str(self.color_model))

    @property
    def megapixels(self) -> float:
        return round(self.width * self.height / 1e6, 2)


@dataclass
class Placement:
    """One bitmap placed on a spread. Coordinates are PDF points, origin top-left."""

    spread: int                  # 1-based spread (= PDF page) index
    image_id: int
    bbox_pt: tuple               # the whole bitmap
    clip_pt: Optional[tuple]     # PowerClip container (visible window), None if not clipped
    clipped: bool
    clip_shape: Optional[str]    # rect / ellipse / curve
    transform: Optional[tuple] = None  # linear part (a, b, c, d) of the bitmap's own trfd, CDR y-up
    clip_path: Optional[list] = None   # curve container outline in page pt: [[(op, x, y, …), …] per subpath]

    @property
    def orientation(self) -> tuple:
        """(mirror, ccw_degrees): mirror left-right first, then rotate counter-clockwise."""
        import math
        if not self.transform:
            return False, 0.0
        a, b, c, d = self.transform
        if a * d - b * c < 0:
            return True, round(math.degrees(math.atan2(-b, -a)), 2)
        return False, round(math.degrees(math.atan2(b, a)), 2)

    @property
    def visible_pt(self) -> tuple:
        if not self.clip_pt:
            return self.bbox_pt
        a, b = self.bbox_pt, self.clip_pt
        return (max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3]))


BMP_HDR = 4 + 50 + 32 + 32  # id, skipped header, 8 x u32 descriptor, reserved


def _parse_bmp_header(head: bytes, chunk_size: int) -> CdrBitmap:
    image_id = struct.unpack_from("<I", head, 0)[0]
    cm, _, w, h, _, bpp, _, nbytes = struct.unpack_from("<8I", head, 54)
    rest = chunk_size - BMP_HDR - nbytes
    stride = (w + 3) // 4 * 4
    has_mask = bpp >= 24 and rest >= stride * h
    return CdrBitmap(image_id, cm, w, h, bpp, nbytes, chunk_size, has_mask)


class CdrFile:
    def __init__(self, path: str):
        self.path = path
        self.zf = zipfile.ZipFile(path)
        names = set(self.zf.namelist())
        if RIFF_ENTRY not in names:
            raise ValueError("not a CorelDRAW X4+ container (no content/riffData.cdr)")
        self.names = sorted(names)

    # --- metadata -------------------------------------------------------
    def riff_version(self) -> str:
        with self.zf.open(RIFF_ENTRY) as f:
            hdr = f.read(12)
        return hdr[8:12].decode("latin1")  # e.g. CDRE = v14 (X4)

    def app_version(self) -> Optional[str]:
        try:
            xml = self.zf.read("metadata/metadata.xml").decode("utf-8", "ignore")
        except KeyError:
            return None
        import re
        m = re.search(r"<AppVersion>\s*(\d+)", xml)
        return m.group(1) if m else None

    def page_thumbnails(self) -> list[str]:
        """CorelDRAW-rendered previews, one per page (spread). Ground truth for layout."""
        import re
        pages = [n for n in self.names if re.fullmatch(r"metadata/thumbnails/page\d+\.bmp", n)]
        return sorted(pages, key=lambda n: int(re.search(r"(\d+)", n.rsplit("/", 1)[1]).group(1)))

    # --- bitmaps --------------------------------------------------------
    def _open_riff(self):
        """Seekable handle on riffData. Stored entries are read by raw offset (fast seeks)."""
        info = self.zf.getinfo(RIFF_ENTRY)
        if info.compress_type != zipfile.ZIP_STORED:
            return self.zf.open(RIFF_ENTRY)
        fh = open(self.path, "rb")
        fh.seek(info.header_offset)
        lh = fh.read(30)
        n, m = struct.unpack("<HH", lh[26:30])
        return _OffsetFile(fh, info.header_offset + 30 + n + m)

    # --- document structure (pages, objects, PowerClips) -----------------
    def _structure(self) -> tuple[bytes, tuple]:
        """Decompress the cmpr block that holds `LIST doc` (small; the bitmap block is skipped)."""
        f = self._open_riff()
        size = self.zf.getinfo(RIFF_ENTRY).file_size
        pos = 12
        while pos + 8 <= size:
            f.seek(pos)
            h = f.read(12)
            fcc, csize = h[:4], struct.unpack("<I", h[4:8])[0]
            if fcc == b"LIST" and h[8:12] == b"cmpr":
                f.seek(pos + 12)
                csz, usz, bcsz, _ = struct.unpack("<4I", f.read(16))
                q = pos + 28
                z = _ZStream(f, q + 8, csz - 8)
                if z.read(12)[8:12] == b"doc ":
                    f.seek(q + 8)
                    main = zlib.decompress(f.read(csz - 8))
                    f.seek(q + csz + 8)
                    blk = zlib.decompress(f.read(bcsz - 8))
                    return main, struct.unpack(f"<{len(blk) // 4}I", blk)
            pos += 8 + csize + (csize & 1)
        raise ValueError("no document structure block found")

    def layout(self, page_w_pt: float, page_h_pt: float) -> list["Placement"]:
        """Where every bitmap sits on which spread, including bitmaps hidden inside PowerClips.

        CorelDRAW X4 stores PowerClip contents in a document-level clip table (`LIST clpt`),
        not on the page. The container object (circle / rectangle / curve) carries argument
        0x1f45 = the `spnd` id of its clip group. Object `bbox` chunks are absolute page
        coordinates in 1/254000 inch with the origin at the page centre, y up.
        """
        main, lens = self._structure()

        def ln(off: int) -> int:
            idx = struct.unpack_from("<I", main, off + 4)[0]
            return lens[idx] if idx < len(lens) else idx

        def to_pt(b):
            x0, y0, x1, y1 = b
            k = 72 / 254000
            xs = sorted((page_w_pt / 2 + x0 * k, page_w_pt / 2 + x1 * k))
            ys = sorted((page_h_pt / 2 - y0 * k, page_h_pt / 2 - y1 * k))
            return (round(xs[0], 1), round(ys[0], 1), round(xs[1], 1), round(ys[1], 1))

        def parse_loda(body: bytes):
            _, nargs, sargs, stypes, ctype = struct.unpack_from("<5I", body, 0)
            offs = struct.unpack_from(f"<{nargs}I", body, sargs)
            ats = list(struct.unpack_from(f"<{nargs}I", body, stypes))[::-1]
            return ctype, {a: o for a, o in zip(ats, offs)}, body

        nodes: list[dict] = []

        def walk(off: int, end: int, ctx: dict) -> dict:
            node = {"kind": ctx["kind"], "page": ctx["page"], "clpt": ctx["clpt"], "children": []}
            while off + 8 <= end:
                fcc = main[off:off + 4]
                m = ln(off)
                body = main[off + 8: off + 8 + m]
                if fcc == b"LIST":
                    typ = main[off + 8: off + 12].decode("latin1").strip()
                    sub = dict(ctx, kind=typ)
                    if typ == "page":
                        ctx["page"] += 1
                        sub["page"] = ctx["page"]
                    if typ == "clpt":
                        sub["clpt"] = True
                    child = walk(off + 12, off + 8 + m, sub)
                    if typ in ("obj", "grp"):
                        nodes.append(child)
                        node["children"].append(child)
                    elif typ in ("lgob", "trfl"):
                        for k in ("loda", "trfd"):
                            if k in child:
                                node[k] = child[k]
                        node["children"] += child["children"]
                    else:
                        node["children"] += child["children"]
                elif fcc == b"spnd" and m >= 4:
                    node["spnd"] = struct.unpack_from("<I", body)[0]
                elif fcc == b"bbox" and m >= 16:
                    node["bbox"] = struct.unpack_from("<4i", body)
                elif fcc == b"trfd" and m >= 88 and "trfd" not in node:
                    node["trfd"] = struct.unpack_from("<6d", body, 40)
                elif fcc == b"loda" and m >= 20:
                    try:
                        node["loda"] = parse_loda(body)
                    except struct.error:
                        pass
                off += 8 + m + (m & 1)
            return node

        walk(0, len(main), {"kind": "root", "page": 0, "clpt": False})
        clips = {n["spnd"]: n for n in nodes if n["clpt"] and n["kind"] == "grp" and "spnd" in n}
        shapes = {1: "rect", 2: "ellipse", 3: "curve"}

        def curve_path(n: dict):
            """Curve container (loda type 3) -> subpaths of ('M'|'L', x, y) / ('C', x1, y1, x2, y2, x, y), page pt."""
            lo, t = n.get("loda"), n.get("trfd")
            if not lo or lo[0] != 3 or 0x1E not in lo[1] or not t:
                return None
            g = lo[2][lo[1][0x1E]:]
            try:
                npts = struct.unpack_from("<I", g, 0)[0]
                if not 0 < npts < 20000 or len(g) < 4 + npts * 9:
                    return None
                xy = struct.unpack_from(f"<{npts * 2}i", g, 4)
                types = g[4 + npts * 8: 4 + npts * 9]
            except struct.error:
                return None
            a, c, e, b, d, f = t
            k = 72 / 254000

            def P(i):
                x, y = xy[2 * i], xy[2 * i + 1]
                X, Y = a * x + c * y + e, b * x + d * y + f
                return (round(page_w_pt / 2 + X * k, 2), round(page_h_pt / 2 - Y * k, 2))

            subs, cur, ctrl = [], None, []
            for i in range(npts):
                ty = types[i]
                pt = P(i)
                if not ty & 0x40 and not ty & 0x80:      # move to
                    if cur:
                        subs.append(cur)
                    cur, ctrl = [("M",) + pt], []
                elif ty & 0x40 and not ty & 0x80:        # line to
                    cur = cur or [("M",) + pt]
                    cur.append(("L",) + pt)
                    ctrl = []
                elif ty & 0x80 and not ty & 0x40:        # curve end point
                    cur = cur or [("M",) + pt]
                    cur.append(("C",) + ctrl[0] + ctrl[1] + pt if len(ctrl) >= 2 else ("L",) + pt)
                    ctrl = []
                else:                                    # bezier control point
                    ctrl.append(pt)
            if cur:
                subs.append(cur)
            return [[list(seg) for seg in sp] for sp in subs if len(sp) >= 3] or None

        def lin(n: dict):
            t = n.get("trfd")
            if not t:
                return None
            a, c, _, b, d, _ = t
            return (round(a, 5), round(b, 5), round(c, 5), round(d, 5))

        def bitmaps_in(n: dict, depth: int = 0):
            """Yield (image_id, bbox) for bitmaps inside a node, following nested PowerClips."""
            if depth > 8:
                return
            lo = n.get("loda")
            if lo and lo[0] == 5 and 0x1E in lo[1] and "bbox" in n:
                g = lo[2][lo[1][0x1E]:]
                if len(g) >= 52:
                    yield struct.unpack_from("<i", g, 48)[0], n["bbox"], lin(n)
            if lo and 0x1F45 in lo[1]:
                ref = struct.unpack_from("<I", lo[2], lo[1][0x1F45])[0]
                if ref in clips:
                    yield from bitmaps_in(clips[ref], depth + 1)
            for ch in n["children"]:
                yield from bitmaps_in(ch, depth + 1)

        out: list[Placement] = []
        seen = set()
        for n in nodes:
            if n["clpt"] or "loda" not in n or n["page"] < 2:
                continue
            ctype, args, body = n["loda"]
            spread = n["page"] - 1  # page 1 is CorelDRAW's master page
            if 0x1F45 in args:
                ref = struct.unpack_from("<I", body, args[0x1F45])[0]
                if ref not in clips:
                    continue
                for iid, bb, tr in bitmaps_in(clips[ref]):
                    key = (spread, iid, bb)
                    if key in seen:
                        continue
                    seen.add(key)
                    out.append(Placement(spread, iid, to_pt(bb), to_pt(n["bbox"]) if "bbox" in n else None,
                                         True, shapes.get(ctype, f"type{ctype}"), tr,
                                         cpath if (cpath := curve_path(n)) else None))
            elif ctype == 5 and "bbox" in n:
                g = body[args[0x1E]:] if 0x1E in args else b""
                if len(g) >= 52:
                    iid = struct.unpack_from("<i", g, 48)[0]
                    key = (spread, iid, n["bbox"])
                    if key not in seen:
                        seen.add(key)
                        out.append(Placement(spread, iid, to_pt(n["bbox"]), None, False, None, lin(n)))
        return out

    def iter_bitmaps(self, with_payload: bool = False, want: Optional[set] = None) -> Iterator[CdrBitmap]:
        """Stream every bitmap. With `want`, only those ids get their payload read (others skipped)."""
        if want is not None:
            for b in self._iter_all(with_payload=True, want=want):
                if b.image_id in want:
                    yield b
            return
        yield from self._iter_all(with_payload, None)

    def _iter_all(self, with_payload: bool, want: Optional[set]) -> Iterator[CdrBitmap]:
        self._want = want
        f = self._open_riff()
        size = self.zf.getinfo(RIFF_ENTRY).file_size
        pos = 12
        while pos + 8 <= size:
            f.seek(pos)
            h = f.read(12)
            fcc, csize = h[:4], struct.unpack("<I", h[4:8])[0]
            if fcc == b"LIST" and h[8:12] == b"cmpr":
                yield from self._iter_cmpr(f, pos, with_payload)
            pos += 8 + csize + (csize & 1)

    def _iter_cmpr(self, f, pos: int, with_payload: bool) -> Iterator[CdrBitmap]:
        f.seek(pos + 12)
        csz, usz, bcsz, _busz = struct.unpack("<4I", f.read(16))
        q = pos + 12 + 16
        f.seek(q + csz + 8)
        blk = zlib.decompress(f.read(bcsz - 8))
        lens = struct.unpack(f"<{len(blk) // 4}I", blk)
        z = _ZStream(f, q + 8, csz - 8)
        stack: list[int] = []
        while z.pos < usz:
            while stack and z.pos >= stack[-1]:
                stack.pop()
            h = z.read(8)
            if len(h) < 8:
                break
            fcc, idx = h[:4], struct.unpack("<I", h[4:])[0]
            n = lens[idx] if idx < len(lens) else idx
            if fcc in (b"LIST", b"RIFF"):
                z.read(4)
                stack.append(z.pos - 4 + n)
                continue
            if fcc == b"bmp " and n >= BMP_HDR:
                head = z.read(BMP_HDR)
                bmp = _parse_bmp_header(head, n)
                want = getattr(self, "_want", None)
                if with_payload and (want is None or bmp.image_id in want):
                    bmp.payload = head + z.read(n - BMP_HDR)
                else:
                    z.skip(n - BMP_HDR)
                yield bmp
            else:
                z.skip(n)
            z.skip(n & 1)


CMYK_ICC = "/System/Library/ColorSync/Profiles/Generic CMYK Profile.icc"
_icc_cache: dict = {}


def _cmyk_to_srgb(img):
    """ICC conversion (macOS Generic CMYK -> sRGB, relative colorimetric + BPC); naive fallback."""
    import os
    from PIL import ImageCms

    if not os.path.exists(CMYK_ICC):
        return img.convert("RGB")
    t = _icc_cache.get("t")
    if t is None:
        flags = getattr(getattr(ImageCms, "Flags", None), "BLACKPOINTCOMPENSATION", 0x2000)
        t = ImageCms.buildTransform(ImageCms.getOpenProfile(CMYK_ICC), ImageCms.createProfile("sRGB"),
                                    "CMYK", "RGB", renderingIntent=ImageCms.Intent.RELATIVE_COLORIMETRIC
                                    if hasattr(ImageCms, "Intent") else 1, flags=flags)
        _icc_cache["t"] = t
    return ImageCms.applyTransform(img, t)


def bitmap_to_rgba(bmp: CdrBitmap, max_side: int | None = None, icc: bool = True, hq: bool = True):
    """Decode a CMYK/RGB/Gray bitmap (+ optional mask) to a PIL RGBA (sRGB) image.

    max_side: long-side cap. hq=True decimates coarsely only down to 2x the target, then
    Lanczos-resamples (no aliasing); hq=False is plain decimation (fast contact sheets).
    icc=True converts CMYK through the macOS Generic CMYK ICC profile.
    """
    import numpy as np
    from PIL import Image

    if bmp.payload is None:
        raise ValueError("bitmap read without payload")
    b, w, h = bmp.payload, bmp.width, bmp.height
    ratio = max(w, h) / max_side if max_side else 1.0
    s = max(1, int(ratio // 2) if hq else int(-(-ratio // 1))) if ratio > 1 else 1
    off = BMP_HDR
    if bmp.bpp == 32 and bmp.color_model in (2, 3, 4):
        raw = np.ascontiguousarray(np.frombuffer(b, np.uint8, w * h * 4, off).reshape(h, w, 4)[::s, ::s])
        if icc:
            img = _cmyk_to_srgb(Image.fromarray(raw, "CMYK"))
        else:
            r16 = raw.astype(np.uint16)
            k = 255 - r16[..., 3]
            img = Image.fromarray(np.stack([(255 - r16[..., i]) * k // 255 for i in range(3)], -1).astype(np.uint8), "RGB")
    elif bmp.bpp == 24:
        stride_bytes = (w * 3 + 3) // 4 * 4
        raw = np.frombuffer(b, np.uint8, stride_bytes * h, off).reshape(h, stride_bytes)[:, : w * 3]
        img = Image.fromarray(np.ascontiguousarray(raw.reshape(h, w, 3)[::s, ::s, ::-1]), "RGB")
    elif bmp.bpp == 8 and bmp.color_model == 5:
        stride_bytes = (w + 3) // 4 * 4
        g = np.frombuffer(b, np.uint8, stride_bytes * h, off).reshape(h, stride_bytes)[:, :w][::s, ::s]
        img = Image.fromarray(np.ascontiguousarray(g), "L").convert("RGB")
    else:
        raise NotImplementedError(f"bpp={bmp.bpp} colorModel={bmp.color_model}")
    img = img.transpose(Image.FLIP_TOP_BOTTOM)
    rgba = img.convert("RGBA")
    if bmp.has_mask:
        mstride = (w + 3) // 4 * 4
        moff = len(b) - mstride * h
        a = np.frombuffer(b, np.uint8, mstride * h, moff).reshape(h, mstride)[:, :w][::s, ::s]
        rgba.putalpha(Image.fromarray(np.ascontiguousarray(a), "L").transpose(Image.FLIP_TOP_BOTTOM))
    if max_side and max(rgba.size) > max_side:
        k = max_side / max(rgba.size)
        size = (max(1, round(rgba.width * k)), max(1, round(rgba.height * k)))
        rgba = rgba.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")  # premultiplied: no dark fringes
    return rgba
