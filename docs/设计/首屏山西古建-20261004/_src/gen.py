# -*- coding: utf-8 -*-
# 首屏山西古建新场景预览生成器。真实 CSS 从 miniprogram/app.wxss 现取（rpx→px 折半），底色用实机 .bgin，不自己配色。
# 光带＝10-02 定稿「首屏建筑轮廓第二版」三层（同 lab/gen_sjh_band.py 的参数：宽 3.0/1.5/0.7×外轮廓，糊 0.9×，虚线 30/20/9，14 秒一圈）。
import re, io, os, sys, subprocess, urllib.parse as U
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bld import BLD, CAMEL
from bld2 import BLD2
import ink, pj_town
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.abspath(HERE + '/../预览')
ROOT = os.path.abspath(HERE + '/../../../..')
CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
app = io.open(ROOT + '/miniprogram/app.wxss', encoding='utf-8').read()
wxml = io.open(ROOT + '/lab/_快照/stock-首屏-D14.wxml', encoding='utf-8').read()
def f2(x): return ('%.2f' % x).rstrip('0').rstrip('.')
def enc(x): return x.replace('%', '%25').replace('#', '%23').replace('"', "'").replace('<', '%3C').replace('>', '%3E').replace('\n', '')
def px(css): return re.sub(r'(-?\d*\.?\d+)rpx', lambda m: f2(float(m.group(1)) / 2) + 'px', css)
# ── 真实 CSS ──
def real_css():
    s = re.sub(r'/\*.*?\*/', '', app, flags=re.S)
    out = []; i = 0; n = len(s)
    while i < n:
        j = s.find('{', i)
        if j < 0: break
        sel = s[i:j].strip(); d = 1; k = j + 1
        while d and k < n:
            d += (s[k] == '{') - (s[k] == '}'); k += 1
        blk = s[j:k]
        if sel.startswith(('.sjh', '@keyframes sjh', '@keyframes bgdrift', '.bgin')): out.append(sel + blk)
        i = k
    return px('\n'.join(out))
REAL = real_css()
m = re.search(r'<view class="sjh-sun"></view>(.*?)<view class="sjh-txt">', wxml, re.S)
EXIST_SC = {}
for p in re.split(r'(?=<view class="sjh-sc )', m.group(1)):
    mm = re.match(r'<view class="sjh-sc (sjh-s\d)"', p)
    if mm: EXIST_SC[mm.group(1)] = p.rstrip().replace('<view', '<div').replace('</view>', '</div>')
# ── 建筑 SVG ──
SK = {'pj': 1.45}   # rpx / 单位（各座不同，使高度接近）
S = 3.0
SW = 8.8 / S
FW = 5.0 / S
E = 24                           # 光带盒四周放宽 rpx
GEO = {   # key: (right rpx, bottom rpx, 浮动动画)；平遥市楼坐在城墙上，不浮动
    'pj': (20, 278, 'none'),
}
def bsvg(key):
    S = SK[key]; SW = 8.8 / S; FW = 5.0 / S
    if key in BLD2:
        b = BLD2[key]()
        return b, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" style="overflow:visible">%s</svg>' % (b['W'], b['H'], b['art'])
    b = BLD[key][1]()
    return b, ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" style="overflow:visible">'
      '<path d="%s" fill="#EADBC0" stroke="none"/>'
      '<g opacity=".82"><path d="%s" fill="none" stroke="#8C6B43" stroke-width="%s" stroke-linecap="round" stroke-linejoin="round"/>'
      '<g fill="none" stroke="#5A4129" stroke-width="%s" stroke-linecap="round" stroke-linejoin="round">%s</g>%s</g></svg>') % (
      b['W'], b['H'], b['outline'], b['outline'], f2(SW), f2(FW), b['fine'], b['text'])
def band_svg(key, off=None):
    """off=None 实机：SMIL 14 秒一圈；off=数 静帧：三层停在该偏移"""
    S = SK[key]; SW = 8.8 / S
    b = BLD2[key]() if key in BLD2 else BLD[key][1]()
    uid = 'bb' + key
    layers = ((3.0, '#E9B27A', .42, 30, 0.0, True), (1.5, '#F2C98F', .75, 20, -5.0, False), (0.7, '#FFF4E2', .95, 9, -10.5, False))
    g = '<defs><filter id="%s" x="-20%%" y="-20%%" width="140%%" height="140%%"><feGaussianBlur stdDeviation="%s"/></filter></defs>' % (uid, f2(SW * .9))
    g += '<g class="band" fill="none" stroke-linecap="round" stroke-linejoin="round">'
    for k, col, op, dash, o0, blur in layers:
        o = o0 if off is None else o0 + off   # off 传负数（=沿轮廓前进的百分比）
        anim = ('<animate attributeName="stroke-dashoffset" from="%s" to="%s" dur="14s" repeatCount="indefinite"/>' % (f2(o0), f2(o0 - 100))) if off is None else ''
        g += '<path d="%s" pathLength="100" stroke="%s" stroke-opacity="%s" stroke-width="%s" stroke-dasharray="%d %d" stroke-dashoffset="%s"%s>%s</path>' % (
            b['outline'], col, op, f2(SW * k), dash, 100 - dash, f2(o), (' filter="url(#%s)"' % uid) if blur else '', anim)
    g += '</g>'
    mg = E / S
    return '<svg opacity=".78" xmlns="http://www.w3.org/2000/svg" viewBox="%s %s %s %s">%s</svg>' % (f2(-mg), f2(-mg), f2(b['W'] + 2 * mg), f2(b['H'] + 2 * mg), g)
def new_css(band_off='live'):
    L = []
    for key, (r, bt, an) in GEO.items():
        b, sv = bsvg(key)
        S = SK[key]
        w, h = b['W'] * S, b['H'] * S
        L.append('.sjh-%s{ right:%srpx; bottom:%srpx; width:%srpx; height:%srpx; animation:%s; background-image:url("data:image/svg+xml,%s"); }' % (key, r, bt, f2(w), f2(h), an, enc(sv)))
        off = None if band_off == 'live' else band_off
        L.append('.sjh-bd-%s{ right:%srpx; bottom:%srpx; width:%srpx; height:%srpx; animation:%s; background-image:url("data:image/svg+xml,%s"); }' % (
            key, f2(r - E), f2(bt - E), f2(w + 2 * E), f2(h + 2 * E), an, enc(band_svg(key, off))))
    return px('\n'.join(L))
def ink_css():
    L = []
    for k in GEO:
        L.append('.sjh-ink-%s{ position:absolute; left:0; right:0; bottom:100rpx; height:920rpx; background-repeat:no-repeat; background-size:100%% 100%%; background-image:url("data:image/svg+xml,%s"); }' % (k, enc(pj_town.ink_svg())))
    return px('\n'.join(L)) + '\n' + camel_css()
def camel_css():
    return px(pj_town.camel_css())
def ink_sizes():
    return {k: len(enc(pj_town.ink_svg())) for k in GEO}
def sizes():
    return {k: (len(enc(bsvg(k)[1])), len(enc(band_svg(k)))) for k in GEO}
# ── 场景标记（和 wxml 节点一一对应）──
def scene_html(key, band=True):
    if key == 'qj': return qj_html(band)
    m2 = '<div class="sjh-mist sjh-m2"></div>'
    bd = ('<div class="sjh-band sjh-bd-%s"></div>' % key) if band else ''
    return '<div class="sjh-ink sjh-ink-%s"></div>%s<div class="sjh-b sjh-%s"></div>%s%s' % (key, pj_town.camel_html(), key, bd, m2)
def hero(inner, cls=''):
    return ('<div class="ph %s"><div class="pg"><div class="bgin"></div>'
            '<div class="sjhero">%s'
            '<div class="sjh-txt"><div class="sjh-kicker">SHANJIN GUOMAO</div><div class="sjh-wm"></div><div class="sjh-creed">降本增效 · 快捷直达</div></div></div></div></div>') % (cls, inner)
BASE_CSS = REAL + '''
body{margin:0;background:#D3D3D0;font-family:-apple-system,"PingFang SC",sans-serif}
.sheet{padding:30px 36px 36px;display:flex;flex-direction:column;gap:18px;width:max-content}
.hd1{font-size:24px;font-weight:700;color:#25272A}.hd2{font-size:13px;color:#3A3D41;line-height:1.6;max-width:1700px}
.row{display:flex;gap:20px;align-items:flex-start}
.cw{display:flex;flex-direction:column;gap:8px;align-items:center}.cp{font-size:13px;font-weight:700;color:#3A3D41}
.ph{position:relative;width:375px;height:600px;overflow:hidden;border-radius:22px;box-shadow:0 0 0 1px rgba(255,255,255,.55),0 8px 22px rgba(30,36,40,.12);--gray:#766F65;--numink:#2A251C}
.pg{position:absolute;left:0;top:0;width:375px;height:812px;overflow:hidden}
.ph .sjhero{margin:0}
.sjh-band{ position:absolute; pointer-events:none; background-repeat:no-repeat; background-position:center bottom; background-size:auto 100%; }
.sjh-sc{ animation:none!important; opacity:0; visibility:hidden }
.sjh-sc.on{ opacity:1; visibility:visible }
.still *,.still{animation-play-state:paused!important}
.lite *{animation:none!important}
.lite .sjh-band{display:none}
'''
def cell(cap, scene_inner, cls=''):
    return '<div class="cw"><div class="cp">%s</div>%s</div>' % (cap, hero(scene_inner, cls))
def page(title, meta, rows, css_extra=''):
    return '<!doctype html><meta charset="utf-8"><title>%s</title><style>%s%s%s</style><div class="sheet"><div class="hd1">%s</div><div class="hd2">%s</div>%s</div>' % (
        title, BASE_CSS, ink_css(), css_extra, title, meta, ''.join(rows))
def shot(html, name, w, h, scale=1):
    p = OUT + '/_tmp_' + name + '.html'
    io.open(p, 'w', encoding='utf-8').write(html)
    subprocess.run([CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=%d' % scale, '--window-size=%d,%d' % (w, h),
                    '--screenshot=' + OUT + '/' + name + '.png', 'file://' + p], capture_output=True, timeout=120)
    os.remove(p)

# ── 乔家大院原图一幕 ──
import math
QJD = os.path.abspath(HERE + '/../乔家大院原图')
_l = io.open(QJD + '/outline.txt', encoding='utf-8').read().strip().split('\n')
_w, _h = _l[0].split(); _d = _l[1]
def _plen(d):
    L = 0
    for sub in d.split('Z'):
        pts = [tuple(map(float, p.split(','))) for p in re.findall(r'-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?', sub)]
        if len(pts) > 1: L += sum(math.hypot(a[0]-b[0], a[1]-b[1]) for a, b in zip(pts, pts[1:] + pts[:1]))
    return L
def qj_band(off=None):
    OW = 11.5
    layers = ((3.0, '#E9B27A', .42, 30, 0.0, True), (1.5, '#F2C98F', .75, 20, -5.0, False), (0.7, '#FFF4E2', .95, 9, -10.5, False))
    gg = '<defs><filter id="bbqj" x="-10%%" y="-10%%" width="120%%" height="120%%"><feGaussianBlur stdDeviation="%s"/></filter></defs><g fill="none" stroke-linecap="round" stroke-linejoin="round">' % f2(OW * .9)
    # 虚线在每条子路径上各自重起，所以三条轮廓分别按自身长度出虚线
    subs = [s + 'Z' for s in _d.split('Z') if s.strip()]
    for k, col, op, dash, o0, blur in layers:
        for sd in subs:
            L = _plen(sd)
            o = (o0 if off is None else o0 + off) * L / 100.
            anim = ('<animate attributeName="stroke-dashoffset" from="%s" to="%s" dur="14s" repeatCount="indefinite"/>' % (f2(o), f2(o - L))) if off is None else ''
            gg += '<path d="%s" stroke="%s" stroke-opacity="%s" stroke-width="%s" stroke-dasharray="%s %s" stroke-dashoffset="%s"%s>%s</path>' % (
                sd, col, op, f2(OW * k), f2(dash * L / 100.), f2((100 - dash) * L / 100.), f2(o), (' filter="url(#bbqj)"') if blur else '', anim)
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %s %s">%s</g></svg>' % (_w, _h, gg)
LANT = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 100"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#8E2414"/><stop offset=".35" stop-color="#CC4130"/><stop offset=".65" stop-color="#B5362A"/><stop offset="1" stop-color="#7C1E12"/></linearGradient></defs>'
        '<path d="M22,0V16" stroke="#5A3A24" stroke-width="1.6"/><rect x="14" y="14" width="16" height="6" rx="1.5" fill="#4A2A18"/>'
        '<ellipse cx="22" cy="46" rx="19" ry="26" fill="url(#g)" stroke="#6B1A10" stroke-width="1.2"/>'
        '<path d="M22,20C14,30 14,62 22,72M22,20C30,30 30,62 22,72M22,20C8,32 8,60 22,72M22,20C36,32 36,60 22,72" fill="none" stroke="#7C1E12" stroke-width=".8" opacity=".7"/>'
        '<ellipse cx="14" cy="36" rx="3" ry="9" fill="#F4B8A0" opacity=".35"/>'
        '<rect x="14" y="71" width="16" height="6" rx="1.5" fill="#4A2A18"/><path d="M22,77V94M17,77V90M27,77V90" stroke="#D9A24E" stroke-width="1.4" stroke-linecap="round"/></svg>')
# 灯笼位置：裁切坐标 (顶端绳挂点 x, y)，宽 w（高 = 2.27w）。城门两盏盖在原图旧灯笼上；牌楼两盏挂在两翼外檐角
LNS = ((27, 578, 46), (197, 578, 46), (140, 393, 34), (888, 393, 34))
def qj_lant_css():
    c = ('@keyframes sjhswing{0%{transform:rotate(-5deg)}50%{transform:rotate(5deg)}100%{transform:rotate(-5deg)}}\n'
         '@keyframes sjhglow{0%,100%{filter:drop-shadow(0 0 2px rgba(255,110,60,.25))}50%{filter:drop-shadow(0 0 6px rgba(255,120,70,.7))}}\n'
         '.sjh-ln{ position:absolute; transform-origin:50% 0; background:url("data:image/svg+xml,@@") center top/100% 100% no-repeat; }\n').replace('@@', enc(LANT))
    for i, (x, y, w) in enumerate(LNS):
        c += '.sjh-ln%d{ left:%.2f%%; top:%.2f%%; width:%.2f%%; height:%.2f%%; animation:sjhswing %.1fs ease-in-out infinite -%.1fs, sjhglow %.1fs ease-in-out infinite -%.1fs; }\n' % (
            i + 1, (x - w / 2.) / 9.8, y / 9.0, w / 9.8, w * 2.27 / 9.0, 3.4 + .5 * i, .7 * i, 2.6 + .4 * i, .5 * i)
    return c
def qj_css(off='live', img='../乔家大院原图/乔家大院-首屏.webp'):
    o = None if off == 'live' else off
    c = ('.sjh-sc.sjh-sc-qj{ transform:none; }\n.sjh-qj{ position:absolute; left:0; right:0; bottom:60rpx; height:689rpx; animation:sjhfloat 12s ease-in-out infinite -3s; }\n'
         '.sjh-qj-img{ position:absolute; inset:0; background:url("%s") center/100%% 100%% no-repeat; }\n'
         '.qA .sjh-qj-img{ mix-blend-mode:multiply; }\n.qB .sjh-qj-img{ opacity:.78; }\n'
         '.sjh-qj-bd{ position:absolute; inset:0; background:url("data:image/svg+xml,%s") center/100%% 100%% no-repeat; }\n') % (img, enc(qj_band(o)))
    return px(c + qj_lant_css())
def qj_html(band=True):
    return '<div class="sjh-qj"><div class="sjh-qj-img"></div>%s%s</div>' % ('<div class="sjh-qj-bd"></div>' if band else '', ''.join('<div class="sjh-ln sjh-ln%d"></div>' % (i + 1) for i in range(4)))

# ── 「现在」里鹳雀楼、应县木塔换 10-02 第二版（照 lab/gen_sjh_band.py 的数据，只出预览，不写 wxss）──
_pv = io.open(ROOT + '/docs/设计/预览-首屏建筑轮廓-20261002/首屏建筑轮廓-预览.html', encoding='utf-8').read()
_svgs = re.findall(r'<svg width="\d+".*?</svg>', _pv, re.S)
_AFTER = {'pav': _svgs[4], 'pagoda': _svgs[6]}
_V2GEO = {'pav': (24, -26, 560, 461, (-35, -29, 770, 634), 22, 'sjhfloat2 14s ease-in-out infinite -2s', '12.1'),
          'pagoda': (100, -20, 430, 574, (-35, -47, 770, 1027), 24, 'sjhfloat 11s ease-in-out infinite -2s', '15.8')}
def _uri(cls):
    return U.unquote(re.search(r'\n\.' + cls + r'\{[^}]*?background-image:url\("data:image/svg\+xml,([^"]*)"\)', app).group(1))
def v2_css(off=None):
    """off=None 光带走动；负数＝停在轮廓上的百分比位置。类名 .sjh-bd-pav / .sjh-bd-pav-m（定格）"""
    L = []
    for k, (r, b, wd, ht, vb, e, an, w) in _V2GEO.items():
        d = re.search(r'<g class="band".*?<path d="([^"]*)"', _AFTER[k], re.S).group(1)
        s = _uri('sjh-' + k); key = '<path d="%s" stroke-width="2.2"/>' % d
        s = s.replace(key, '<path d="%s" stroke="#9A9285" stroke-width="%s"/>' % (d, w))
        L.append('.sjh-%s{ background-image:url("data:image/svg+xml,%s"); }' % (k, enc(s)))
        g = re.search(r'<defs><filter.*?</g>', _AFTER[k], re.S).group(0)
        if off is not None:
            g = re.sub(r'<animate[^>]*/>', '', g)
            g = re.sub(r'stroke-dashoffset="(-?[\d.]+)"', lambda m: 'stroke-dashoffset="%s"' % f2(float(m.group(1)) + off), g)
        vx, vy, vw, vh = vb; m = e * vh / float(ht)
        svg = '<svg opacity=".78" xmlns="http://www.w3.org/2000/svg" viewBox="%s %s %s %s">%s</svg>' % (f2(vx - m), f2(vy - m), f2(vw + 2 * m), f2(vh + 2 * m), g)
        cls = 'sjh-bd2-%s%s' % (k, '' if off is None else '-m')
        L.append('.%s{ right:%srpx; bottom:%srpx; width:%srpx; height:%srpx; animation:%s; background-image:url("data:image/svg+xml,%s"); }' % (
            cls, f2(r - e), f2(b - e), f2(wd + 2 * e), f2(ht + 2 * e), an, enc(svg)))
    L.append('.sjh-s3 .sjh-dotwrap,.sjh-s6 .sjh-dotwrap{display:none}')
    return px('\n'.join(L))
def exist_v2(key, static=False):
    h = EXIST_SC[key]
    nm = {'sjh-s3': 'pav', 'sjh-s6': 'pagoda'}.get(key)
    if not nm: return h
    return re.sub(r'(<div class="sjh-b sjh-%s"></div>)' % nm, r'\1<div class="sjh-band sjh-bd2-%s%s"></div>' % (nm, '-m' if static else ''), h, 1)
