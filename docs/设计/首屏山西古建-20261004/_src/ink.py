# -*- coding: utf-8 -*-
# 赭黄水墨底景：远山两层＋中山＋近岸，之间两道雾，加一处点景（驼队剪影／古柏／松＋飞鸟／飞鸟）。
# 只在场景自己的 SVG 里、全部半透明叠加；不碰整屏底色。色值（自调，参考图取意）：
#   远山 面 #B8996B α.16／线 #A88A5C α.38；中山 面 #A98655 α.20／线 #8F6E44 α.46；近岸 面 #8C6B43 α.26／线 #6F5233 α.55；
#   剪影/松 #6B5434 α.30～.80（由远及近渐浓）；雾 #FFFFFF α.0→.6→0（首屏同款白雾）。
import random, math
from bld import CAMEL
W, H = 750, 520
def ridge(seed, base, amp, step=25):
    r = random.Random(seed)
    ph = [r.random() * 6.28 for _ in range(3)]; fr = [r.uniform(.9, 1.3), r.uniform(2.1, 3.0), r.uniform(4.5, 6.5)]
    pts = []
    for x in range(-step, W + 2 * step, step):
        t = x / float(W)
        v = .55 * math.sin(fr[0] * 6.28 * t + ph[0]) + .3 * math.sin(fr[1] * 6.28 * t + ph[1]) + .15 * math.sin(fr[2] * 6.28 * t + ph[2]) + r.uniform(-.12, .12)
        pts.append((x, base - amp * (v + 1) / 2))
    return pts
def ridge_at(pts, x):
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x0 <= x <= x1: return y0 + (y1 - y0) * (x - x0) / float(x1 - x0)
    return pts[-1][1]
def smooth(pts):
    d = 'M%g,%g' % pts[0]
    for i in range(1, len(pts) - 1):
        mx, my = (pts[i][0] + pts[i+1][0]) / 2., (pts[i][1] + pts[i+1][1]) / 2.
        d += 'Q%g,%g %g,%g' % (pts[i][0], pts[i][1], mx, my)
    return d
def layer(pts, fill, fa, stroke, sa, sw):
    d = smooth(pts)
    return '<path d="%sL%g,%dL%g,%dZ" fill="%s" fill-opacity="%s" stroke="none"/><path d="%s" fill="none" stroke="%s" stroke-opacity="%s" stroke-width="%s" stroke-linejoin="round"/>' % (
        d, pts[-2][0], H, pts[0][0], H, fill, fa, d, stroke, sa, sw)
def mist(y, h, a, uid):
    return ('<defs><linearGradient id="%s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/>'
            '<stop offset=".5" stop-color="#fff" stop-opacity="%s"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>'
            '<rect x="0" y="%d" width="%d" height="%d" fill="url(#%s)"/>') % (uid, a, y, W, h, uid)
def pine(x, y, s, a):
    t = ''
    for i, (w, yy) in enumerate(((22, -34), (30, -22), (38, -9))):
        t += '<path d="M%g,%g L%g,%g L%g,%g Z"/>' % (x, y + yy * s - 14 * s, x - w / 2. * s, y + yy * s + 6 * s, x + w / 2. * s, y + yy * s + 6 * s)
    return '<g fill="#6B5434" fill-opacity="%s">%s<rect x="%g" y="%g" width="%g" height="%g"/></g>' % (a, t, x - 1.6 * s, y - 2 * s, 3.2 * s, 10 * s)
def cypress(x, y, s, a):   # 晋祠古柏：高瘦、顶上松散
    d = 'M%g,%g C%g,%g %g,%g %g,%g C%g,%g %g,%g %g,%g C%g,%g %g,%g %g,%g Z' % (
        x, y, x - 9*s, y-30*s, x - 8*s, y-70*s, x - 3*s, y-96*s, x, y-108*s, x + 4*s, y-90*s, x + 9*s, y-62*s, x + 10*s, y-30*s, x + 4*s, y-8*s, x, y)
    return '<g fill="#6B5434" fill-opacity="%s"><path d="%s"/><rect x="%g" y="%g" width="%g" height="%g"/></g>' % (a, d, x - 1.5*s, y - 4*s, 3*s, 12*s)
def birds(cx, cy, n, seed, a):
    r = random.Random(seed); out = ''
    for i in range(n):
        x, y, s = cx + r.uniform(-70, 70), cy + r.uniform(-36, 36), r.uniform(.8, 1.5)
        out += '<path d="M%g,%g Q%g,%g %g,%g Q%g,%g %g,%g"/>' % (x - 9*s, y, x - 4.5*s, y - 6*s, x, y, x + 4.5*s, y - 6*s, x + 9*s, y)
    return '<g fill="none" stroke="#6B5434" stroke-opacity="%s" stroke-width="1.6" stroke-linecap="round">%s</g>' % (a, out)
def camels(pts, xs):
    """驼队剪影：沿山脊 由远（小、淡）到近（大、浓）；脚踩脊线，朝左走（朝观者下坡）"""
    out = ''
    n = len(xs)
    for i, x in enumerate(xs):   # xs 由远到近
        k = i / float(max(n - 1, 1))
        s = .7 + .9 * k; a = .30 + .5 * k
        y = ridge_at(pts, x)
        out += '<path transform="translate(%g,%g) scale(%g,%g) translate(-30,-23)" d="%s" fill="#6B5434" fill-opacity="%.2f"/>' % (x + 15 * s, y + 1, -s, s, CAMEL, a)
    return out
def ink_svg(key):
    pjhi = key == 'pj'
    far = ridge({'pj': 11, 'js': 23, 'fg': 37, 'hs': 51}[key], 150 if pjhi else 250, 70 if pjhi else 150)
    mid = ridge({'pj': 12, 'js': 24, 'fg': 38, 'hs': 52}[key], 350, 110)
    near = ridge({'pj': 13, 'js': 25, 'fg': 39, 'hs': 53}[key], 440, 60)
    s = layer(far, '#B8996B', .30, '#A88A5C', .6, 1.8) + mist(270, 100, .5, 'm' + key + '1')
    s += layer(mid, '#A98655', .38, '#8F6E44', .7, 2.0) + mist(372, 70, .45, 'm' + key + '2')
    s += layer(near, '#8C6B43', .46, '#6F5233', .8, 2.2)
    # 干笔皴：几道短横
    r = random.Random(7); sk = ''
    for i in range(14):
        x = r.uniform(30, 700); y = r.uniform(330, 470)
        sk += '<path d="M%g,%g q%g,%g %g,0"/>' % (x, y, r.uniform(6, 14), r.uniform(-2, 2), r.uniform(16, 38))
    s += '<g fill="none" stroke="#8F6E44" stroke-opacity=".28" stroke-width="1.3" stroke-linecap="round">%s</g>' % sk
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" preserveAspectRatio="none">%s</svg>' % (W, H, s)
