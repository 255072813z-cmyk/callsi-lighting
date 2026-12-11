#!/usr/bin/env python3
"""Language checks on the built site (out/), run by `npm run i18n:check` after `npm run build`.

1. English pages (everything outside out/zh and out/ru) show no Chinese characters, apart from the language
   switcher's own "中文" link.
2. Chinese and Russian pages show no untranslated English (the switcher is skipped everywhere): visible words of 3+ Latin letters that are not
   brand names, model codes, standards or units are listed with the pages they appear on.
3. Chinese pages show no Cyrillic, Russian pages no Chinese.

Exit status 1 if anything is found. Untranslated catalogue strings go in src/i18n/data.json,
interface text in src/i18n/ui.ts.
"""
import html
import re
import sys
from collections import defaultdict
from pathlib import Path

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "out")
CJK = re.compile(r"[㐀-鿿豈-﫿]")
CYR = re.compile(r"[Ѐ-ӿ]")
# Words that are the same in every language: brands, chip makers, standards, units, apps, file types.
KEEP = set("""
CALLSI Lighting LED LEDs CREE OSRAM LUMILEDS Epistar DMX DMX512 PLC RGB RGBW CCT IP ETL RoHS ISO CE GPS APP KTV
WhatsApp WeChat Excel Numbers WPS CSV PDF MAX THD Huayi Plaza www callsi cn com pages dev Inter
Website
""".split())
# Industry terms the Russian text keeps in English on purpose, in brackets: "(wall washer)", "(high bay)".
KEEP_RU = {"wall", "washer", "high", "bay"}
MODEL = re.compile(r"^(JLS|DC|AC|PC|OD|ID)\b|^[A-Z0-9-]+$")


def visible_text(page: str) -> str:
    page = re.sub(r"<(script|style|template)\b.*?</\1>", " ", page, flags=re.S | re.I)
    page = re.sub(r"<!--.*?-->", " ", page, flags=re.S)
    # alt / title / aria-label / placeholder / content of <meta name=description> are read too
    attrs = " ".join(m.group(2) for m in re.finditer(r'\b(alt|title|aria-label|placeholder)="([^"]*)"', page))
    metas = " ".join(re.findall(r'<meta name="description" content="([^"]*)"', page))
    title = " ".join(re.findall(r"<title>([^<]*)</title>", page))
    text = re.sub(r"<[^>]+>", " ", page)
    return html.unescape(" ".join([title, metas, attrs, text]))


def main() -> int:
    problems = 0
    # the language switcher names each language in its own script, on every page — that is intended
    switcher = re.compile(r'<nav [^>]*data-langswitch[^>]*>.*?</nav>', re.S)

    # 1. English pages
    bad = []
    for f in sorted(OUT.rglob("*.html")):
        rel = f.relative_to(OUT)
        if rel.parts[0] in ("zh", "ru"):
            continue
        txt = visible_text(switcher.sub(" ", f.read_text("utf-8")))
        hits = set(CJK.findall(txt)) | set(CYR.findall(txt))
        if hits:
            bad.append(f"{rel}: {''.join(sorted(hits))[:40]}")
    print(f"English pages with Chinese or Cyrillic text: {len(bad)}")
    for b in bad[:20]:
        print("  ", b)
    problems += len(bad)

    # 2 + 3. Chinese and Russian pages
    for lang, foreign in (("zh", CYR), ("ru", CJK)):
        words: dict[str, set[str]] = defaultdict(set)
        wrong_script = []
        pages = sorted((OUT / lang).rglob("*.html"))
        for f in pages:
            rel = str(f.relative_to(OUT))
            txt = visible_text(switcher.sub(" ", f.read_text("utf-8")))
            if foreign.search(txt):
                wrong_script.append(rel)
            for w in re.findall(r"[A-Za-z][A-Za-z'’-]{2,}", txt):
                core = w.strip("'’-")
                if core in KEEP or (lang == "ru" and core in KEEP_RU) or MODEL.match(core) or len(core) < 3:
                    continue
                words[core].add(rel)
        print(f"\n/{lang}/: {len(pages)} pages | untranslated words: {len(words)} | pages in the wrong script: {len(wrong_script)}")
        for w, ps in sorted(words.items(), key=lambda x: -len(x[1]))[:60]:
            print(f"   {w:<22} {len(ps):>3} pages  e.g. {sorted(ps)[0]}")
        for p in wrong_script[:10]:
            print("   wrong script:", p)
        problems += len(words) + len(wrong_script)

    print("\nOK" if not problems else f"\n{problems} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
