"""Render one PDF page with three independent engines, returning RGB numpy arrays.

- mupdf  : MuPDF via PyMuPDF (fitz)
- pdfium : PDFium (Chrome's engine) via pypdfium2
- quartz : Apple Quartz / CoreGraphics via PyObjC (same engine as Preview & qlmanage)

Poppler (pdftoppm) is used instead of PDFium when it is on PATH and the
`--engines` option asks for it; on Intel Macs Homebrew no longer ships a
prebuilt Poppler, so PDFium is the default second engine.
"""
from __future__ import annotations

import os
import shutil
import subprocess
import tempfile

import numpy as np

_cache: dict = {}


def mupdf(path: str, index: int, sx: float, sy: float | None = None) -> np.ndarray:
    import fitz

    doc = _cache.setdefault(("mupdf", path), fitz.open(path))
    pix = doc[index].get_pixmap(matrix=fitz.Matrix(sx, sy or sx), alpha=False)
    return np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width, 3).copy()


def pdfium(path: str, index: int, scale: float) -> np.ndarray:
    import pypdfium2 as pdfium_mod

    doc = _cache.setdefault(("pdfium", path), pdfium_mod.PdfDocument(path))
    img = doc[index].render(scale=scale).to_pil().convert("RGB")
    return np.asarray(img).copy()


def quartz(path: str, index: int, scale: float) -> np.ndarray:
    import Quartz
    from Foundation import NSURL

    doc = _cache.get(("quartz", path))
    if doc is None:
        doc = Quartz.CGPDFDocumentCreateWithURL(NSURL.fileURLWithPath_(os.path.realpath(path)))
        _cache[("quartz", path)] = doc
    page = Quartz.CGPDFDocumentGetPage(doc, index + 1)
    box = Quartz.CGPDFPageGetBoxRect(page, Quartz.kCGPDFMediaBox)
    w, h = int(round(box.size.width * scale)), int(round(box.size.height * scale))
    cs = Quartz.CGColorSpaceCreateWithName(Quartz.kCGColorSpaceSRGB)
    ctx = Quartz.CGBitmapContextCreate(None, w, h, 8, w * 4, cs, Quartz.kCGImageAlphaPremultipliedLast)
    Quartz.CGContextSetRGBFillColor(ctx, 1, 1, 1, 1)
    Quartz.CGContextFillRect(ctx, ((0, 0), (w, h)))
    Quartz.CGContextSetInterpolationQuality(ctx, Quartz.kCGInterpolationHigh)
    Quartz.CGContextScaleCTM(ctx, scale, scale)
    Quartz.CGContextTranslateCTM(ctx, -box.origin.x, -box.origin.y)
    Quartz.CGContextDrawPDFPage(ctx, page)
    img = Quartz.CGBitmapContextCreateImage(ctx)
    data = bytes(Quartz.CGDataProviderCopyData(Quartz.CGImageGetDataProvider(img)))
    bpr = Quartz.CGImageGetBytesPerRow(img)
    return np.frombuffer(data, np.uint8).reshape(h, bpr)[:, : w * 4].reshape(h, w, 4)[..., :3].copy()


def poppler(path: str, index: int, scale: float) -> np.ndarray:
    from PIL import Image

    exe = shutil.which("pdftoppm")
    if not exe:
        raise RuntimeError("pdftoppm not installed")
    with tempfile.TemporaryDirectory() as td:
        n = index + 1
        subprocess.run([exe, "-r", str(72 * scale), "-f", str(n), "-l", str(n), "-png", "-singlefile",
                        path, os.path.join(td, "p")], check=True)
        return np.asarray(Image.open(os.path.join(td, "p.png")).convert("RGB")).copy()


def available() -> dict[str, bool]:
    out = {}
    for name, mod in (("mupdf", "fitz"), ("pdfium", "pypdfium2"), ("quartz", "Quartz")):
        try:
            __import__(mod)
            out[name] = True
        except Exception:
            out[name] = False
    out["poppler"] = shutil.which("pdftoppm") is not None
    return out


ENGINES = {"mupdf": lambda p, i, s: mupdf(p, i, s), "pdfium": pdfium, "quartz": quartz, "poppler": poppler}
