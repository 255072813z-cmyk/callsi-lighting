#!/usr/bin/env python3
"""Local review page for a pipeline run (never deployed): page rebuilds, image presentation,
extracted data next to its 300 dpi catalogue crop, sizes, open decisions.

    .venv/bin/python scripts/90-review/build_review.py [--run pilot]
    then open http://127.0.0.1:4100/reports/pilot/index.html   (python -m http.server 4100)
"""
from __future__ import annotations

import argparse
import glob
import html
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lib"))
import catalog_sources as CS  # noqa: E402

E = html.escape


def kb(n):
    return f"{n / 1024:,.0f} KB" if n < 1048576 else f"{n / 1048576:,.1f} MB"


def url(rel_to_root: str) -> str:
    return "/" + rel_to_root.replace(os.sep, "/")


def best_file(files, target=800):
    return min(files, key=lambda f: abs(f["w"] - target))


DECISIONS = {
"pilot": """<ol class="dec"><li>（试点决定已由你确认：“Yes, run all”。）</li></ol>""",
"catalog": """
<p class="sub">试点时你已同意的默认做法，全量照用：中文画册页不公开 · 场景照片隐藏 · 同型号多功率做成功率选项 · 电源“输入电压 DC24V”暂不公开 · 无小标题的产品用分类名。下面是全量跑出来的<b>新问题</b>，都已按默认处理，不阻塞建站：</p>
<ol class="dec">
<li><b>同一型号印给了两款不同产品</b>（不是功率选项，是外形/参数都不同的两款）：
JLS-TGF010（第 29 页印了两次）、JLS-TGF015（第 32 页两次）、JLS-SDF01（第 48 页两次）、JLS-DGYE02（第 43 页和第 46 页）。
<b>你的决定：每个型号只保留画册里先出现的那款</b>，后出现的 4 款（第 29、32、48 页各一款，第 46 页的 JLS-DGYE02）暂不上网站，清单在 reports/source/left-out-duplicate-models.json。工厂确认后可加回。</li>
<li><b>产品小名的直译</b>：西瓜投光灯 → Watermelon-Style Floodlight，摄像头投光灯 → Camera-Style，车轮投光灯 → Wheel-Style，魔方投光灯 → Cube-Style，二次封装点光源 → Secondary-Encapsulated Pixel Dot Light，工程隧道灯 → Project-Grade Tunnel Light。都是字面翻译，没有加任何画册以外的信息；如果你们对外有习惯叫法，告诉我替换。</li>
<li><b>芯片品牌“晶元”</b>（第 05 页 JLS-XTL003-B）译为 Epistar（晶元光电的英文名）。这是品牌名的对应，不是新增信息；如果画册指的不是晶元光电，请告诉我。</li>
<li><b>画册排版笔误“备份”</b>：多页的“备注”栏被打成了“备份”，我按“备注 / Notes”处理，内容原样翻译。</li>
<li><b>页面重建</b>：LibreOffice 版 PDF 除了丢失 PowerClip 图片，还把<b>带透明背景的抠图的蒙版</b>全部丢了（第 21、42、46、58 页等出现黑框/灰框，第 46 页甚至露出了抠图底下的旧照片）。现在这些图全部用 CorelDRAW 原图 + 原蒙版重新放回；曲线形状的图框也按 CorelDRAW 的真实轮廓裁切，叠放顺序按 CorelDRAW 的前后顺序（封面九宫格已与 CorelDRAW 预览一致）。请在第 1 部分翻看对比图。</li>
<li><b>第 60 页控制器照片（你已同意公开）</b>：用画册原图，只把触摸屏上的中文按钮/标签涂成屏幕本身的黑色，没有添加或改画任何东西（没换成英文字，避免暗示设备有英文界面）。处理后 OCR 复查无中文。</li>
<li><b>中文页面的文字重叠</b>（标签压住数值）是 LibreOffice 转换造成的，源 PDF 就是这样，无法可靠修复；因为中文画册页不公开，不影响网站。设计师若能从 CorelDRAW 直接导出 PDF，这个问题会消失。</li>
</ol>"""}


# flags whose default the user already approved after the pilot ("Yes, run all") — not counted as open
APPROVED = ("taken from the category heading", "variants share model code", "looks like an output value",
            "outside CE/RoHS/ETL/ISO9001")
TITLE = {"pilot": "Phase 1 小样本审核", "catalog": "Phase 1 全量审核：整本画册"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", default="catalog")
    args = ap.parse_args()
    out_dir = os.path.join(CS.ROOT, "reports", args.run)
    pages = json.load(open(os.path.join(CS.PROCESSED, "catalogs", "manifest.json")))["pages"]
    images = json.load(open(os.path.join(CS.PROCESSED, "images", "manifest.json")))
    series = []
    for f in glob.glob(os.path.join(CS.ROOT, "src", "data", "products", "*.json")):
        s = json.load(open(f))
        private = os.path.join(CS.ROOT, "reports", "source", "products", os.path.basename(f))
        s.update(json.load(open(private)) if os.path.exists(private) else {"review": {"flags": [], "status": "?"}})
        series.append(s)
    order = json.load(open(os.path.join(CS.ROOT, "src", "data", "catalog.json")))["series"]
    series.sort(key=lambda s: order.get(s["id"], {}).get("order", 0))
    crops = os.path.join(out_dir, "crops")

    h = []
    h.append(f"""<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>{TITLE[args.run]}</title>
<style>
:root{{--ink:#1d1d1f;--sub:#6e6e73;--line:#d2d2d7;--bg:#fbfbfd;--blue:#0066cc;--warn:#b25000}}
*{{box-sizing:border-box}}body{{margin:0;font:15px/1.5 -apple-system,BlinkMacSystemFont,"SF Pro Text","PingFang SC","Helvetica Neue",Arial,sans-serif;color:var(--ink);background:var(--bg)}}
main{{max-width:1240px;margin:0 auto;padding:40px 28px 120px}}
h1{{font-size:34px;letter-spacing:-.02em;margin:0 0 6px}}h2{{font-size:24px;margin:56px 0 14px;letter-spacing:-.01em}}
h3{{font-size:19px;margin:0 0 4px}}.sub{{color:var(--sub)}}
.kpis{{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:22px 0}}.kpi{{background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px 16px}}
.kpi b{{display:block;font-size:26px;letter-spacing:-.02em}}
.dec li{{margin:0 0 10px}}.card{{background:#fff;border:1px solid var(--line);border-radius:18px;padding:22px;margin:0 0 22px}}
.grid2{{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:22px;align-items:start}}
.crop>a>img,.cmp img{{width:100%;border-radius:10px;border:1px solid var(--line)}}
table{{border-collapse:collapse;width:100%;font-size:13.5px}}td,th{{border-bottom:1px solid #ececf0;padding:5px 6px;text-align:left;vertical-align:top}}
th{{color:var(--sub);font-weight:500}}td.zh{{color:var(--sub);font-size:12px}}
.models code{{background:#f2f2f7;border-radius:6px;padding:1px 6px;margin-right:4px}}
.flags{{margin:10px 0 0;padding:10px 14px;background:#fff7ed;border-radius:10px;color:var(--warn);font-size:13px}}
.flags li{{margin:2px 0}}.imgs{{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}}
.tile{{width:150px}}.tile .pair{{display:flex}}.tile .pair div{{width:75px;height:90px;display:flex;align-items:center;justify-content:center}}
.tile img{{max-width:68px;max-height:82px}}.dark{{background:#1d1d1f}}.light{{background:#f5f5f7}}
.tile small{{display:block;font-size:11px;color:var(--sub);line-height:1.3;margin-top:3px}}
.hidden{{opacity:.55}}.hidden small{{color:var(--warn)}}
.hero2{{display:grid;grid-template-columns:1fr 1fr;gap:0;border-radius:14px;overflow:hidden;margin-top:12px}}
.hero2 div{{padding:22px;display:flex;align-items:center;justify-content:center;height:260px}}.hero2 img{{max-width:100%;max-height:216px}}
.hero2 span{{position:absolute}}details{{margin-top:12px}}pre{{font-size:11.5px;background:#f5f5f7;padding:12px;border-radius:10px;overflow:auto;max-height:340px}}
.feat li{{margin:1px 0}}.swatch{{display:flex;gap:3px;margin-top:8px}}.swatch figure{{margin:0;text-align:center;font-size:10px;color:var(--sub)}}.swatch img{{height:70px;display:block}}
</style></head><body><main>""")
    n_var = sum(len(s["variants"]) for s in series)
    n_flags = sum(1 for s in series for x in s["review"]["flags"] if not any(k in x for k in APPROVED))
    n_appr = sum(len(s["review"]["flags"]) for s in series) - n_flags
    pg = [v for v in pages.values()]
    secs = {}
    for x in series:
        secs.setdefault(x["section"], []).append(x)
    toc = " · ".join(f"<a href='#sec-{E(k)}'>{E(k)}</a> ({len(v)})" for k, v in secs.items())
    intro = ("4 个跨页 = 8 个印刷页（07–08 线条灯 · 39–40 抱树灯 · 49–50 地埋灯 · 59–60 电源/控制器）。" if args.run == "pilot"
             else f"整本画册：{len(pg)} 个印刷页、{len(secs)} 个分类、{len(series)} 个产品系列。")
    h.append(f"""<h1>{TITLE[args.run]}</h1><p class="sub">{intro}本页只在你电脑上打开，不会发布。</p>
<div class="kpis"><div class="kpi"><b>{len(pg)}</b>页面已重建（图片全部找回）</div>
<div class="kpi"><b>{len(series)} / {n_var}</b>产品系列 / 型号变体</div>
<div class="kpi"><b>{sum(1 for i in images.values() if i['public'])}</b>可公开图片（另 {sum(1 for i in images.values() if not i['public'])} 张已隐藏）</div>
<div class="kpi"><b>{n_flags}</b>条新标记（另 {n_appr} 条已按你同意的默认处理）</div></div>
<h2>需要你看一眼的事</h2>{DECISIONS[args.run]}
<p class="sub" style="margin-top:18px">产品分类：{toc}
<label style="margin-left:14px"><input type="checkbox" id="onlyflag"> 只看有标记的产品</label></p>""")

    # --- section: page rebuilds
    h.append("<h2>1 · 页面重建：前后对比</h2><p class='sub'>每张图三行：LibreOffice 原 PDF（丢图）→ 从 CorelDRAW 源文件重建 → CorelDRAW 自带缩略图（参照）。</p>")
    for f in sorted(glob.glob(os.path.join(out_dir, "rebuild-*.jpg"))):
        h.append(f"<div class='card cmp'><a href='{url(os.path.relpath(f, CS.ROOT))}' target='_blank'>"
                 f"<img loading='lazy' src='{url(os.path.relpath(f, CS.ROOT))}'></a></div>")

    # --- section: products
    h.append("<h2>2 · 产品数据 × 画册原图</h2><p class='sub'>左：重建页 300 dpi 截图（核对用）。右：网站将使用的英文数据；灰色小字是画册原文，只存在本地 reports/source/（不进仓库，网站也读不到）。"
             "图片每张给两种底色：深色 #1D1D1F（cutout 透明抠图）/ 浅色 #F5F5F7（studio-frame）。</p>")
    cur = None
    for s in series:
        if s["section"] != cur:
            cur = s["section"]
            h.append(f"<h3 id='sec-{E(cur)}' style='margin:34px 0 12px;font-size:21px'>{E(cur)}</h3>")
        rid = s["id"]
        crop = os.path.join(crops, f"{rid}.jpg")
        src = s.get("source", {})
        rows = "".join(f"<tr><th>{E(x['label'])}</th><td>{E(x['value'])}</td><td class='zh'>{E(src.get('specs', {}).get(x['key'], ''))}</td></tr>"
                       for x in s["specs"])
        held = [k for k in src.get("specs", {}) if k not in {x["key"] for x in s["specs"]}]
        rows += "".join(f"<tr><th>{E(k)}</th><td style='color:var(--warn)'>暂不公开</td><td class='zh'>{E(src['specs'][k])}</td></tr>" for k in held)
        vkeys = [k for k in ("power", "dimensions", "moduleSize", "cutout", "beamAngle", "control", "lightColour") if any(k in v["specs"] for v in s["variants"])]
        vt = ""
        if vkeys:
            vt = "<table style='margin-top:12px'><tr><th>Model</th>" + "".join(f"<th>{E(k)}</th>" for k in vkeys) + "</tr>" + "".join(
                f"<tr><td>{E(v['model'])}</td>" + "".join(f"<td>{E(v['specs'].get(k, ''))}</td>" for k in vkeys) + "</tr>" for v in s["variants"]) + "</table>"
        feats = "".join(f"<li>{E(x)}</li>" for x in s.get("features") or [])
        desc = f"<p style='font-size:13.5px'>{E(s['description'])}</p>" if s.get("description") else ""
        flags = "".join(f"<li>{E(x)}</li>" for x in s["review"]["flags"])
        open_flags = [x for x in s["review"]["flags"] if not any(k in x for k in APPROVED)]
        # images incl. hidden (from the images manifest)
        tiles, sw = [], []
        mine = [k for k, im in images.items() if any(True for _ in [0]) and k in {i["key"] for i in s["images"]}]
        hidden = [k for k, im in images.items() if not im["public"] and im["section"] == s["section"]
                  and any(p["page"] == s["catalogPage"]["pageId"] for p in im["placements"]) and im["role"] != "scene"]
        for k in mine + [k for k in hidden if k not in mine]:
            im = images[k]
            f = best_file(im["files"], 400)
            if im["role"] == "cct-swatch":
                lab = next((i.get("label") for i in s["images"] if i["key"] == k), "") or ""
                sw.append(f"<figure><img src='/processed-assets/{f['path']}'>{E(lab)}</figure>")
                continue
            cls = "tile" + ("" if im["public"] else " hidden")
            note = f"{im['role']} · {im['presentation']}" + ("" if im["public"] else f"<br>隐藏：{E(im['reason'])}")
            tiles.append(f"<div class='{cls}'><div class='pair'><div class='dark'><img src='/processed-assets/{f['path']}'></div>"
                         f"<div class='light'><img src='/processed-assets/{f['path']}'></div></div><small>{E(k.split('/')[-1])}<br>{note}</small></div>")
        hero = next((i for i in s["images"] if i["role"] == "product"), None)
        hero_html = ""
        if hero:
            f = best_file(hero["files"], 800)
            hero_html = (f"<div class='hero2'><div class='dark'><img src='/processed-assets/{f['path']}'></div>"
                         f"<div class='light'><img src='/processed-assets/{f['path']}'></div></div>")
        js = json.dumps({k: v for k, v in s.items() if k not in ("source", "review")}, ensure_ascii=False, indent=1)
        patent = (f"<p style='font-size:13px;margin:8px 0 0'>{E(s['patent']['label'])}: <code>{E(s['patent']['number'])}</code></p>"
                  if s.get("patent") else "")
        h.append(f"""<div class="card{' flagged' if open_flags else ''}"><div class="grid2">
<div class="crop">{f"<a href='{url(os.path.relpath(crop, CS.ROOT))}' target='_blank'><img loading='lazy' src='{url(os.path.relpath(crop, CS.ROOT))}'></a>" if os.path.exists(crop) else ""}
<p class="sub" style="font-size:12px">画册第 {E(s['catalogPage']['printed'] or s['catalogPage']['pageId'])} 页 · {E(s['section'])}</p>{hero_html}</div>
<div><h3>{E(s['name'] or '（名称待翻译）')}</h3><div class="models">{''.join(f'<code>{E(m)}</code>' for m in s['models'])}
<span class="sub" style="font-size:12px">{E(s['productType'])} · {len(s['variants'])} variant(s)</span></div>
{patent}{desc}{f"<ul class='feat'>{feats}</ul>" if feats else ""}
<table style="margin-top:10px"><tr><th>Spec</th><th>English (site)</th><th>画册原文</th></tr>{rows}</table>{vt}
{f"<p class='sub' style='font-size:12px;margin:8px 0 0'>Power options: {E(' · '.join(s['powerOptions']))}</p>" if s.get('powerOptions') else ''}
{f"<ul class='flags'>{flags}</ul>" if flags else ""}
{f"<div class='swatch'>{''.join(sw)}</div>" if sw else ""}<div class="imgs">{''.join(tiles)}</div>
<details><summary class="sub">网站数据（src/data/products/{E(rid)}.json，原样）</summary><pre>{E(js)}</pre></details></div></div></div>""")

    # --- scenes
    scenes = [k for k, im in images.items() if im["role"] == "scene"]
    if scenes:
        h.append("<h2>3 · 场景照片（默认不公开）</h2><div class='imgs'>")
        for k in scenes:
            f = best_file(images[k]["files"], 800)
            h.append(f"<div style='width:380px'><img style='width:100%;border-radius:10px' src='/processed-assets/{f['path']}'>"
                     f"<small class='sub'>{E(k)} — {E(images[k]['reason'])}</small></div>")
        h.append("</div>")

    # --- sizes
    h.append("<h2>4 · 文件大小</h2><table><tr><th>页面</th><th>单页 PDF（目标 &lt;1.5 MB）</th><th>预览 1600w WebP（目标 ~150 KB）</th><th>800w</th><th>找回的图片</th></tr>")
    for k, v in sorted(pages.items(), key=lambda kv: kv[1]["order"]):
        h.append(f"<tr><td>{E(k)}</td><td>{kb(v['pdf_bytes'])}</td><td>{kb(v['previews']['1600']['bytes'])}</td>"
                 f"<td>{kb(v['previews']['800']['bytes'])}</td><td>{len(v['recovered_images'])}</td></tr>")
    h.append("</table>")
    tot = sum(f["bytes"] for im in images.values() for f in im["files"])
    big = [f["bytes"] for im in images.values() for f in im["files"] if f["w"] >= 1600]
    h.append(f"<p class='sub'>图片：{len(images)} 个素材，{sum(len(im['files']) for im in images.values())} 个 WebP 文件，共 {kb(tot)}；"
             f"1600w 平均 {kb(sum(big) / max(1, len(big)))}。</p>")
    h.append("""<script>document.getElementById('onlyflag').onchange=function(e){
document.querySelectorAll('.card:not(.cmp)').forEach(function(c){c.style.display=e.target.checked&&!c.classList.contains('flagged')?'none':''})}</script>
</main></body></html>""")
    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, "index.html")
    open(path, "w", encoding="utf-8").write("\n".join(h))
    print(os.path.relpath(path, CS.ROOT))


if __name__ == "__main__":
    main()
