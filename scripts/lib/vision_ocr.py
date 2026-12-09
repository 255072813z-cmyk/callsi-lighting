"""Apple Vision (on-device, macOS) text + barcode detection for image QA.

Used to: read text baked into bitmaps (CCT swatch labels), flag bitmaps that carry
Chinese text (cannot appear on the English site), stock-photo watermarks, QR codes.
Returns [] when Vision is unavailable (non-macOS), so callers degrade gracefully.
"""
from __future__ import annotations

import io
import re

try:
    import Quartz
    import Vision
    from Foundation import NSData
    AVAILABLE = True
except Exception:  # pragma: no cover
    AVAILABLE = False

CJK = re.compile(r"[㐀-鿿豈-﫿]")
WATERMARK = re.compile(r"nipic|昵图|汇图|摄图|千图|包图|视觉中国|全景|dreamstime|shutterstock|getty|istock|123rf|alamy|depositphotos",
                       re.I)


def _cgimage(pil_img):
    buf = io.BytesIO()
    pil_img.convert("RGB").save(buf, "PNG")
    data = NSData.dataWithBytes_length_(buf.getvalue(), len(buf.getvalue()))
    src = Quartz.CGImageSourceCreateWithData(data, None)
    return Quartz.CGImageSourceCreateImageAtIndex(src, 0, None)


def analyse(pil_img, max_side: int = 2000) -> dict:
    """{'text': [(string, confidence, (x0,y0,x1,y1) normalised top-left)], 'barcodes': [symbology,…]}"""
    if not AVAILABLE:
        return {"text": [], "barcodes": [], "available": False}
    im = pil_img
    if im.mode in ("RGBA", "LA", "RGBa"):
        from PIL import Image
        bg = Image.new("RGB", im.size, "white")
        bg.paste(im.convert("RGBA"), mask=im.convert("RGBA").getchannel("A"))
        im = bg
    if max(im.size) > max_side:
        im = im.copy()
        im.thumbnail((max_side, max_side))
    cg = _cgimage(im)
    handler = Vision.VNImageRequestHandler.alloc().initWithCGImage_options_(cg, {})
    tr = Vision.VNRecognizeTextRequest.alloc().init()
    tr.setRecognitionLevel_(Vision.VNRequestTextRecognitionLevelAccurate)
    tr.setRecognitionLanguages_(["zh-Hans", "en-US"])
    tr.setUsesLanguageCorrection_(False)
    br = Vision.VNDetectBarcodesRequest.alloc().init()
    ok, err = handler.performRequests_error_([tr, br], None)
    out = {"text": [], "barcodes": [], "available": True}
    if not ok:
        return out
    for obs in tr.results() or []:
        cand = obs.topCandidates_(1)
        if not cand:
            continue
        c = cand[0]
        bb = obs.boundingBox()  # normalised, origin bottom-left
        x0, y0, w, h = bb.origin.x, bb.origin.y, bb.size.width, bb.size.height
        out["text"].append((str(c.string()), float(c.confidence()), (x0, 1 - y0 - h, x0 + w, 1 - y0)))
    for obs in br.results() or []:
        out["barcodes"].append(str(obs.symbology()))
    return out


def flags(result: dict) -> dict:
    txt = " ".join(t for t, conf, _ in result["text"] if conf >= 0.3)
    return {
        "has_cjk_text": bool(CJK.search(txt)),
        "watermark": bool(WATERMARK.search(txt)),
        "qr_or_barcode": bool(result["barcodes"]),
        "text": txt[:300],
    }
