# -*- coding: utf-8 -*-
# 第三版建筑：照乔家大院去水印图的画法重画——实心平涂（深/中/浅/米四档赭）、斗拱成排、彩画格、匾额、门洞、屋脊鸱吻，
# 每座画出自己的辨识点。单位＝viewBox 单位（宽 400）。outline＝光带那条外轮廓（单条闭合）。
import math
D1, D2, D3, D4, D5 = '#7C5E38', '#9A7A4C', '#B79A68', '#D3BE92', '#EADBC0'   # 深→浅
INK, LT = '#5A4129', '#F6EEDD'
_uid = [0]
def uid(p='c'):
    _uid[0] += 1
    return '%s%d' % (p, _uid[0])
def f(x): return ('%.1f' % x).rstrip('0').rstrip('.')
def rect(x, y, w, h, fill, stroke=None, sw=.8, rx=0):
    return '<rect x="%s" y="%s" width="%s" height="%s" fill="%s"%s%s/>' % (f(x), f(y), f(w), f(h), fill,
        (' stroke="%s" stroke-width="%s"' % (stroke, sw)) if stroke else '', (' rx="%s"' % rx) if rx else '')
def line(x1, y1, x2, y2, c=INK, sw=.8, op=1):
    return '<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" stroke-width="%s"%s/>' % (f(x1), f(y1), f(x2), f(y2), c, sw, (' stroke-opacity="%s"' % op) if op != 1 else '')
def poly(pts, fill, stroke=None, sw=.8):
    return '<path d="M%sZ" fill="%s"%s/>' % ('L'.join('%s,%s' % (f(x), f(y)) for x, y in pts), fill, (' stroke="%s" stroke-width="%s" stroke-linejoin="round"' % (stroke, sw)) if stroke else '')
def circ(x, y, r, fill, stroke=None, sw=.6):
    return '<circle cx="%s" cy="%s" r="%s" fill="%s"%s/>' % (f(x), f(y), f(r), fill, (' stroke="%s" stroke-width="%s"' % (stroke, sw)) if stroke else '')
def bracket(x, y, s=1.0, fill=D2):
    """一朵斗拱：斗＋两翘臂"""
    return ('<path d="M%s,%sh%sv%sh%sv%sh%sv%sh%sv%sh%sz" fill="%s"/>' % (
        f(x - 5*s), f(y), f(10*s), f(2.6*s), f(-2.6*s), f(2.4*s), f(5.2*s), f(-2.4*s), f(-2.6*s), f(-2.6*s), f(0), fill)).replace('h0z', 'z')
def brackets(x0, x1, y, n_step, s=1.0, fill=D2, light=LT):
    """一排斗拱（带下面的阑额彩画格）"""
    out = rect(x0, y, x1 - x0, 7 * s, D4)
    x = x0 + n_step / 2.
    while x < x1:
        out += ('<path d="M%s,%s h%s v%s h%s v%s h%s v%s h%s v%s h%s z" fill="%s"/>' % (
            f(x - 4.4*s), f(y), f(8.8*s), f(2.2*s), f(-2.2*s), f(1.8*s), f(4.4*s), f(2.0*s), f(-4.4*s), f(-1.8*s), f(-2.2*s), fill)).replace(' h0', '')
        out += rect(x - 2.2*s, y + 2.2*s, 4.4*s, 1.6*s, D1)
        x += n_step
    out += line(x0, y + 7*s, x1, y + 7*s, D1, .9)
    return out
def caihua(x0, x1, y, h=5, step=9):
    """阑额彩画格：深底、浅色方格＋点"""
    out = rect(x0, y, x1 - x0, h, D1)
    x = x0 + 2
    i = 0
    while x + step - 2 <= x1:
        out += rect(x, y + 1, step - 3, h - 2, LT if i % 2 == 0 else D4)
        if i % 2: out += circ(x + (step - 3) / 2., y + h / 2., .9, D1)
        x += step; i += 1
    return out
def tier(cx, wt, half, y, h, tip=14, edge=D5, body=D2, tile=D1, n=15, clip=None):
    """一重屋檐：上窄下宽，檐口两端翘起；瓦垄、檐口瓦当"""
    cid = clip or uid('r')
    path = 'M%s,%s L%s,%s Q%s,%s %s,%s L%s,%s L%s,%s L%s,%s Q%s,%s %s,%s Z' % (
        f(cx - wt), f(y), f(cx + wt), f(y), f(cx + half * .8), f(y + h * .88), f(cx + half), f(y + h - tip),
        f(cx + half - 7), f(y + h), f(cx - half + 7), f(y + h), f(cx - half), f(y + h - tip), f(cx - half * .8), f(y + h * .88), f(cx - wt), f(y))
    out = '<clipPath id="%s"><path d="%s"/></clipPath>' % (cid, path)
    out += '<path d="%s" fill="%s"/>' % (path, body)
    ls = ''
    for i in range(n + 1):
        t = i / float(n)
        ls += '<line x1="%s" y1="%s" x2="%s" y2="%s"/>' % (f(cx - wt + 2 * wt * t), f(y), f(cx - half + 7 + (2 * half - 14) * t), f(y + h))
    out += '<g clip-path="url(#%s)" stroke="%s" stroke-width=".9" stroke-opacity=".55">%s</g>' % (cid, tile, ls)
    out += '<g clip-path="url(#%s)">%s</g>' % (cid, rect(cx - half, y + h - 5, 2 * half, 5, edge) + ''.join(circ(cx - half + 9 + k * 6.2, y + h - 2.5, 1.3, D1) for k in range(int((2 * half - 18) / 6.2) + 1)))
    out += '<path d="%s" fill="none" stroke="%s" stroke-width="1.1" stroke-linejoin="round"/>' % (path, D1)
    return out
def ridge_chiwen(cx, half, y, h=7, up=12, fill=D1):
    """正脊＋两端鸱吻（卷尾）＋脊上小兽"""
    out = rect(cx - half, y, 2 * half, h, fill)
    out += ''.join(rect(cx - half + 6 + k * 8, y + 1.5, 5, h - 3, D3) for k in range(int((2 * half - 12) / 8)))
    for s in (-1, 1):
        x = cx + s * half
        out += '<path d="M%s,%s C%s,%s %s,%s %s,%s C%s,%s %s,%s %s,%s L%s,%s Z" fill="%s" stroke="%s" stroke-width=".8"/>' % (
            f(x), f(y + h), f(x + s * 3), f(y - up * .2), f(x + s * 8), f(y - up), f(x + s * 2), f(y - up - 3),
            f(x - s * 2), f(y - up * .8), f(x - s * 4), f(y - up * .2), f(x - s * 3), f(y), f(x - s * 4), f(y + h), D1, D1)
    return out
def tier_left(cx, wt, half, y, h, tip=14, k=7):
    """一重屋檐左边外缘的采样点：上沿左端 → 曲线 → 翘角尖 → 檐口左下角"""
    p0 = (cx - wt, y); c = (cx - half * .8, y + h * .88); p1 = (cx - half, y + h - tip)
    pts = []
    for i in range(k + 1):
        t = i / float(k)
        pts.append(((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1]))
    pts.append((cx - half + 7, y + h))
    return pts
def mirror_outline(Lp, W):
    R = [(W - x, y) for x, y in reversed(Lp)]
    return 'M' + 'L'.join('%s,%s' % (f(x), f(y)) for x, y in Lp + R) + 'Z'
def door(x, y, w, h, arch=False, fill=D1, lat=True):
    out = ''
    if arch:
        out += '<path d="M%s,%s V%s a%s,%s 0 0 1 %s,0 V%s Z" fill="%s" stroke="%s" stroke-width="1"/>' % (f(x), f(y + h), f(y + w / 2.), f(w / 2.), f(w / 2.), f(w), f(y + h), fill, D1)
    else:
        out += rect(x, y, w, h, fill, D1, 1)
    if lat:
        for k in range(1, 4): out += line(x + w * k / 4., y + (w / 2. if arch else 0), x + w * k / 4., y + h, D3, .6, .6)
    return out
def window(x, y, w, h, kind='lattice'):
    out = rect(x, y, w, h, D1) + rect(x + 1.2, y + 1.2, w - 2.4, h - 2.4, D4)
    n = max(2, int(w / 3.2))
    for k in range(1, n): out += line(x + 1.2 + (w - 2.4) * k / n, y + 1.2, x + 1.2 + (w - 2.4) * k / n, y + h - 1.2, D2, .7)
    if kind == 'grid':
        m = max(2, int(h / 3.6))
        for k in range(1, m): out += line(x + 1.2, y + 1.2 + (h - 2.4) * k / m, x + w - 1.2, y + 1.2 + (h - 2.4) * k / m, D2, .7)
    return out
def plaque(cx, y, w, h, glyphs=4, vertical=False):
    out = rect(cx - w / 2., y, w, h, D1) + rect(cx - w / 2. + 1.4, y + 1.4, w - 2.8, h - 2.8, D2, LT, .6)
    gw = (w - 6) / glyphs
    for k in range(glyphs):
        gx = cx - w / 2. + 3 + gw * k + gw / 2.
        gy = y + h / 2.
        s = min(gw, h) * .34
        out += ('<path d="M%s,%s h%s M%s,%s v%s M%s,%s h%s M%s,%s h%s" stroke="%s" stroke-width=".9" fill="none" stroke-linecap="round"/>' % (
            f(gx - s), f(gy - s * .6), f(2 * s), f(gx), f(gy - s), f(2 * s), f(gx - s * .8), f(gy + s * .5), f(1.6 * s), f(gx - s), f(gy + s), f(2 * s), LT))
    return out

def wrap(W, H, parts):
    return '<g>%s</g>' % ''.join(parts)

# ───────────────────────── 平遥古城·市楼（第四版，对照乔家逐项补） ─────────────────────────
import random
GOLD = '#F1DFA8'; SHADE = '#2E1F0E'
def lg(id_, stops, x2=0, y2=1):
    return '<linearGradient id="%s" x1="0" y1="0" x2="%s" y2="%s">%s</linearGradient>' % (id_, x2, y2, ''.join('<stop offset="%s" stop-color="%s"/>' % s for s in stops))
def glyph(cx, cy, s, seed):
    """仿书法字：2～4 笔，粗细不一，不写真字"""
    r = random.Random(seed); out = ''
    pool = [((-1, -.55), (1, -.5)), ((0, -1), (-.05, 1)), ((-.9, .5), (.9, .55)), ((-.1, -.2), (-.9, .9)), ((.1, -.1), (.95, .95)), ((-.7, -1), (-.2, -.2)), ((-.8, 0), (.8, .05))]
    for a, b in r.sample(pool, r.choice((3, 4, 4))):
        w = s * r.uniform(.14, .3)
        out += '<path d="M%s,%s Q%s,%s %s,%s" fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round"/>' % (
            f(cx + a[0] * s), f(cy + a[1] * s), f(cx + (a[0] + b[0]) / 2. * s + r.uniform(-.2, .2) * s), f(cy + (a[1] + b[1]) / 2. * s + r.uniform(-.2, .2) * s), f(cx + b[0] * s), f(cy + b[1] * s), GOLD, f(w))
    return out
HAND = {
    '市': 'M47,5 L54,18 M9,31 L91,31 M25,47 V82 M25,47 H75 V84 Q75,92 66,88 M50,31 V97',
    '楼': 'M5,41 H40 M22,17 V93 M21,52 L6,78 M24,52 L40,72 M58,15 L62,25 M78,14 L74,25 M52,35 H94 M54,45 H94 M74,31 V60 M72,49 L56,60 M76,49 L92,60 M70,64 Q60,76 56,87 L74,79 M84,68 Q72,86 56,98 M54,80 H96',
}
def plaque_text(cx, y, w, h, txt):
    """金字黑底匾：字取系统楷体轮廓（两字），按匾高缩放"""
    s = h - 6.4; gw = s * 1.04; left = cx - gw * len(txt) / 2.
    o = rect(cx - w / 2., y, w, h, D1, None) + rect(cx - w / 2. + 1.6, y + 1.6, w - 3.2, h - 3.2, '#3A2813', GOLD, .6)
    for sx in (-1, 1):
        for sy in (0, 1): o += circ(cx + sx * (w / 2. - 3.2), y + (3.2 if sy == 0 else h - 3.2), 1, GOLD)
    for k, ch in enumerate(txt):
        o += '<svg x="%.1f" y="%.1f" width="%.1f" height="%.1f" viewBox="0 0 100 100"><path d="%s" fill="none" stroke="%s" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' % (left + k * gw + (gw - s) / 2., y + 3.2, s, s, HAND[ch], GOLD)
    return o
def plaque2(cx, y, w, h, n, seed):
    """匾额：外框、内底、金线、四角云头、字位（仿书法）"""
    o = rect(cx - w / 2., y, w, h, D1, None) + rect(cx - w / 2. + 1.6, y + 1.6, w - 3.2, h - 3.2, D2, GOLD, .5)
    o += rect(cx - w / 2. + 3, y + 3, w - 6, h - 6, 'none', GOLD, .3)
    for sx in (-1, 1):
        for sy in (0, 1):
            px_, py_ = cx + sx * (w / 2. - 3.4), y + (3.4 if sy == 0 else h - 3.4)
            o += circ(px_, py_, 1.1, GOLD)
    gw = (w - 10) / float(max(n, 1))
    for k in range(n): o += glyph(cx - w / 2. + 5 + gw * (k + .5), y + h / 2., min(gw, h - 8) * .42, seed * 10 + k)
    return o
def xuanzi(x0, x1, y, h=6, step=14):
    """旋子彩画：箍头＋旋花＋找头"""
    out = rect(x0, y, x1 - x0, h, D1)
    x = x0
    i = 0
    while x + step <= x1 + .1:
        out += line(x + 1.2, y, x + 1.2, y + h, GOLD, .5, .8) + line(x + step - 1.2, y, x + step - 1.2, y + h, GOLD, .5, .8)
        cx_ = x + step / 2.
        out += circ(cx_, y + h / 2., h / 2. - .9, D4, GOLD, .4) + circ(cx_, y + h / 2., h / 5., D2)
        for dx in (-1, 1): out += rect(cx_ + dx * (step / 2. - 3.4) - 1, y + 1.2, 2, h - 2.4, D3 if i % 2 else LT)
        x += step; i += 1
    return out
def balustrade(x0, x1, y, h=7):
    out = rect(x0, y, x1 - x0, 1.5, D1) + rect(x0, y + h - 1.5, x1 - x0, 1.5, D1)
    x = x0 + 2
    while x < x1: out += line(x, y + 1.5, x, y + h - 1.5, D1, .9); x += 3.6
    return out
def pillar(x, y, h, w=4.2):
    return rect(x - w / 2., y, w, h, D1) + line(x - w / 2. + .8, y, x - w / 2. + .8, y + h, GOLD, .7, .3)
def plinth(x, y):
    return poly([(x - 4.4, y), (x + 4.4, y), (x + 3.2, y - 3.2), (x - 3.2, y - 3.2)], D5, D1, .5)
def tier2(cx, wt, half, y, h, tip, n, gid):
    """屋面：受光面亮、檐下暗；瓦垄粗细相间；瓦当＋滴水＋飞椽"""
    cid = uid('r')
    path = 'M%s,%s L%s,%s Q%s,%s %s,%s L%s,%s L%s,%s L%s,%s Q%s,%s %s,%s Z' % (
        f(cx - wt), f(y), f(cx + wt), f(y), f(cx + half * .8), f(y + h * .88), f(cx + half), f(y + h - tip),
        f(cx + half - 7), f(y + h), f(cx - half + 7), f(y + h), f(cx - half), f(y + h - tip), f(cx - half * .8), f(y + h * .88), f(cx - wt), f(y))
    o = '<clipPath id="%s"><path d="%s"/></clipPath><path d="%s" fill="url(#%s)"/>' % (cid, path, path, gid)
    ls = ''
    for i in range(n + 1):
        t = i / float(n)
        ls += '<line x1="%s" y1="%s" x2="%s" y2="%s" stroke-width="%s"/>' % (f(cx - wt + 2 * wt * t), f(y), f(cx - half + 7 + (2 * half - 14) * t), f(y + h), '1.15' if i % 2 else '.5')
    o += '<g clip-path="url(#%s)" stroke="%s" stroke-opacity=".5">%s' % (cid, D1, ls)
    o += '<rect x="%s" y="%s" width="%s" height="%s" fill="#fff" fill-opacity=".13"/>' % (f(cx - half), f(y), f(half * .55), f(h))
    o += '<rect x="%s" y="%s" width="%s" height="%s" fill="%s" fill-opacity=".16"/>' % (f(cx + half * .25), f(y), f(half * .8), f(h), SHADE)
    o += rect(cx - half, y + h - 6, 2 * half, 6, D5) + ''.join(circ(cx - half + 8 + k * 5.4, y + h - 3, 1.4, D1) for k in range(int((2 * half - 16) / 5.4) + 1))
    o += '</g>'
    # 滴水（檐口下三角）与飞椽
    dr = ''.join('<path d="M%s,%s l1.6,2.6 l1.6,-2.6z" fill="%s"/>' % (f(cx - half + 9 + k * 5.4 - 1.6), f(y + h), D1) for k in range(int((2 * half - 16) / 5.4) + 1))
    o += dr
    o += '<path d="%s" fill="none" stroke="%s" stroke-width="1.1" stroke-linejoin="round"/>' % (path, D1)
    # 檐下阴影
    o += '<rect x="%s" y="%s" width="%s" height="9" fill="%s" fill-opacity=".38"/>' % (f(cx - half + 12), f(y + h + 2.6), f(2 * half - 24), SHADE)
    return o
def chiwen(x, y, s):
    """鸱吻：张口吞脊、尾向内卷，背上有剑把；s=±1 朝外"""
    d = 'M0,0 C2,-5 -2,-10 2,-15 C5,-19 11,-18 11,-13 C11,-10 8,-9 7,-11 C7,-7 9,-3 9,0 Z'
    pts = 'translate(%s,%s) scale(%s,1)' % (f(x), f(y), s)
    return ('<g transform="%s"><path d="%s" fill="%s" stroke="%s" stroke-width=".7"/>' % (pts, d, D1, D1) +
            '<path d="M4,-4 C5,-8 3,-11 6,-14" fill="none" stroke="%s" stroke-width=".7"/><circle cx="8.6" cy="-14.4" r=".9" fill="%s"/>' % (D4, GOLD) +
            '<path d="M-1,-3 l-3,-5 l3,1 l-1,-5 l3,3z" fill="%s"/></g>' % D1)

import re as _re
def optimize(svg):
    """把相邻、同样式的 <line/> 合成一条 <path>；数字保留一位小数"""
    def lines(m):
        items = _re.findall(r'<line x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)"([^/]*)/>', m.group(0))
        out = []; cur = None; d = ''
        for x1, y1, x2, y2, st in items:
            if st != cur:
                if cur is not None: out.append('<path d="%s"%s/>' % (d, cur))
                cur = st; d = ''
            d += 'M%s,%sL%s,%s' % (x1, y1, x2, y2)
        out.append('<path d="%s"%s/>' % (d, cur))
        return ''.join(out)
    svg = _re.sub(r'(?:<line [^>]*/>)+', lines, svg)
    return _re.sub(r'(\d+\.\d)\d+', r'\1', svg)
def pingyao():
    cx = 200; W, H = 400, 340
    g1, g2, g3, gw_ = uid('g'), uid('g'), uid('g'), uid('g')
    p = ['<defs>' + lg(g1, [(0, '#CDB382'), (.6, '#A98A58'), (1, '#7E6039')]) + lg(g2, [(0, '#C9AE7C'), (.6, '#A38352'), (1, '#775A34')]) +
         lg(g3, [(0, '#C2A672'), (.6, '#9C7C4C'), (1, '#6F5330')]) + lg(gw_, [(0, '#3A2813'), (1, '#6B5030')]) + '</defs>']
    # 台基：收分、砖缝错缝、转角条石、压阑石
    p.append(poly([(30, 262), (370, 262), (364, 340), (36, 340)], D3))
    pb = uid('pb')
    p.append('<defs><pattern id="%s" width="16" height="12" patternUnits="userSpaceOnUse" y="268"><path d="M0,0H16M0,6H16M8,0V6M0,6V12M16,6V12" stroke="%s" stroke-opacity=".5" stroke-width=".5" fill="none"/></pattern></defs><path d="M31,268H369L364,340H36Z" fill="url(#%s)"/>' % (pb, D2, pb))
    for r_, yy in enumerate(range(262, 340, 9)):   # 转角条石
        xl = 30 + (yy - 262) * 6 / 78.; xr = 370 - (yy - 262) * 6 / 78.
        w_ = 14 if r_ % 2 == 0 else 9
        p.append(rect(xl, yy, w_, 8, D4, D1, .5)); p.append(rect(xr - w_, yy, w_, 8, D4, D1, .5))
    p.append(rect(26, 257, 348, 6, D4, D1, .7)); p.append(line(28, 258.5, 372, 258.5, LT, .7, .7))
    p.append('<rect x="26" y="263" width="348" height="5" fill="%s" fill-opacity=".28"/>' % SHADE)
    # 券门：砖券（辐射缝）＋洞内明暗＋远端微光＋踏步
    p.append('<path d="M168,340 V311 A32,32 0 0 1 232,311 V340 Z" fill="%s" stroke="%s" stroke-width="1"/>' % (D2, D1))
    for a in range(0, 181, 12):
        t = math.radians(180 + a)
        p.append(line(200 + 26 * math.cos(t), 311 + 26 * math.sin(t), 200 + 32 * math.cos(t), 311 + 32 * math.sin(t), D1, .6, .8))
    p.append('<path d="M174,340 V311 A26,26 0 0 1 226,311 V340 Z" fill="url(#%s)"/>' % gw_)
    p.append('<path d="M190,340 V322 A10,10 0 0 1 210,322 V340 Z" fill="#FFF1D5" fill-opacity=".5"/>')
    p.append('<path d="M174,340 V311 A26,26 0 0 1 226,311 V340 Z" fill="none" stroke="%s" stroke-width="1"/>' % D1)
    for k in range(3): p.append(rect(166 - k * 3, 337 + k * 1, 68 + k * 6, 1.8, D4, D1, .3))
    p.append(plaque2(cx, 268, 24, 11, 0, 3))
    # 一层：七开间，敦实：粗柱、石础、槛墙＋直棂窗
    ylo = 224; yhi = 262
    p.append(rect(98, ylo, 204, yhi - ylo, D4))
    xs = [98 + k * 204 / 7. for k in range(8)]
    for k in range(7):
        x0, x1 = xs[k], xs[k + 1]
        p.append(rect(x0 + 3, yhi - 12, x1 - x0 - 6, 12, D3, D1, .5))      # 槛墙
        p.append(window(x0 + 4, ylo + 7, x1 - x0 - 8, 17, 'lattice'))
    for x in xs: p.append(pillar(x, ylo, yhi - ylo, 5.2)); p.append(plinth(x, yhi))
    p.append('<rect x="98" y="%s" width="204" height="8" fill="%s" fill-opacity=".34"/>' % (ylo, SHADE))
    p.append(brackets(98, 302, ylo - 6, 12, .8))
    p.append(tier2(cx, 96, 156, 196, 28, 12, 23, g1))
    # 二层：五开间，回廊栏杆
    ylo = 154; yhi = 196
    p.append(rect(124, ylo, 152, yhi - ylo, D4))
    xs = [124 + k * 152 / 5. for k in range(6)]
    for k in range(5):
        p.append(window(xs[k] + 5, ylo + 9, xs[k + 1] - xs[k] - 10, 20, 'grid'))
    for x in xs: p.append(pillar(x, ylo, yhi - ylo - 7, 4.4))
    p.append(balustrade(120, 280, yhi - 8, 8))
    p.append('<rect x="124" y="%s" width="152" height="8" fill="%s" fill-opacity=".34"/>' % (ylo, SHADE))
    p.append(xuanzi(124, 276, ylo, 5, 15))
    p.append(brackets(124, 276, ylo - 7, 9, .9))
    p.append(tier2(cx, 70, 128, 128, 26, 12, 19, g2))
    # 三层：三开间，最华丽：大隔扇、旋子彩画、密斗拱、匾额
    ylo = 92; yhi = 128
    p.append(rect(152, ylo, 96, yhi - ylo, D4))
    xs = [152 + k * 96 / 3. for k in range(4)]
    for k in range(3): p.append(window(xs[k] + 4, ylo + 11, xs[k + 1] - xs[k] - 8, 22, 'grid'))
    for x in xs: p.append(pillar(x, ylo, yhi - ylo, 4))
    p.append(xuanzi(152, 248, ylo, 7, 16))
    p.append(plaque2(cx, 82, 40, 10, 0, 7))
    p.append(brackets(150, 250, ylo - 7, 7, .85))
    p.append('<rect x="152" y="%s" width="96" height="7" fill="%s" fill-opacity=".34"/>' % (ylo + 7, SHADE))
    p.append(tier2(cx, 44, 104, 52, 36, 16, 17, g3))
    p.append(plaque_text(cx, 61, 50, 22, '市楼'))
    p.append(rect(cx - 44, 46, 88, 7, D1))
    p.append(''.join(rect(cx - 41 + k * 9, 47.5, 5, 4, D3) for k in range(9)))
    p.append(chiwen(cx - 44, 48, -1)); p.append(chiwen(cx + 44, 48, 1))
    p.append(poly([(cx - 3.5, 46), (cx + 3.5, 46), (cx + 2, 30), (cx - 2, 30)], D1)); p.append(circ(cx, 27, 3.4, D1)); p.append(circ(cx, 27, 1.3, GOLD))
    for x, y in ((98, 82), (302, 82), (72, 138), (328, 138), (44, 214), (356, 214)):
        p.append(line(x, y, x, y + 4, D1, .8)); p.append(circ(x, y + 6, 1.8, D2, D1, .5))
    L = [(cx, 28), (cx - 44, 46), (cx - 54, 32), (cx - 50, 50), (cx - 44, 52)]
    L += tier_left(cx, 44, 104, 52, 36, 16)[1:] + [(152, 88), (152, 128)]
    L += tier_left(cx, 70, 128, 128, 26, 12) + [(124, 154), (124, 196)]
    L += tier_left(cx, 96, 156, 196, 28, 12) + [(98, 224), (98, 262), (30, 262), (36, 340)]
    return dict(W=W, H=H, art=optimize(''.join(p)), outline=mirror_outline(L, W))
BLD2 = {'pj': pingyao}
