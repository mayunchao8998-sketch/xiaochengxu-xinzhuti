# -*- coding: utf-8 -*-
# 平遥古城底景（750×800 画布，1 单位＝1rpx，不拉伸）＋ CSS 驼队（关键帧，无 SMIL）
import random, math, urllib.parse as U
W, H = 750, 920
WT = 622                     # 城墙顶（与市楼压阑石同高）
WB = 742                     # 墙脚＝市楼台基底
MB = 792                     # 护城河近岸
INK = '#6B5434'
def f(x): return ('%.1f' % x).rstrip('0').rstrip('.') if abs(x) >= 1 or x == 0 else ('%.2f' % x).rstrip('0').rstrip('.')
def smooth(pts):
    d = 'M%s,%s' % (f(pts[0][0]), f(pts[0][1]))
    for i in range(1, len(pts) - 1):
        mx, my = (pts[i][0] + pts[i + 1][0]) / 2., (pts[i][1] + pts[i + 1][1]) / 2.
        d += 'Q%s,%s %s,%s' % (f(pts[i][0]), f(pts[i][1]), f(mx), f(my))
    return d
def ridge(seed, base, amp, peaks, step=18):
    r = random.Random(seed); ph = [r.random() * 6.28 for _ in range(4)]
    pts = []
    for x in range(-step, W + 2 * step, step):
        t = x / float(W)
        v = .5 * math.sin(peaks * 6.28 * t + ph[0]) + .28 * math.sin(2.3 * peaks * 6.28 * t + ph[1]) + .14 * math.sin(5.1 * peaks * 6.28 * t + ph[2]) + r.uniform(-.08, .08)
        pts.append((x, base - amp * (v + .9) / 1.8))
    return pts
def at(pts, x):
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x0 <= x <= x1: return y0 + (y1 - y0) * (x - x0) / float(x1 - x0)
    return pts[-1][1]
def layer(pts, ybot, fill, fa, stroke, sa, sw):
    d = smooth(pts)
    return ('<path d="%sL%s,%dL%s,%dZ" fill="%s" fill-opacity="%s"/><path d="%s" fill="none" stroke="%s" stroke-opacity="%s" stroke-width="%s" stroke-linejoin="round"/>' %
            (d, f(pts[-2][0]), ybot, f(pts[0][0]), ybot, fill, fa, d, stroke, sa, sw))
def cun(pts, seed, n_step, length, col, a):
    """披麻皴：沿山脊向下的长短弯线，粗细轻重不一"""
    r = random.Random(seed); out = ''
    for x in range(0, W, n_step):
        x += r.uniform(-3, 3); y = at(pts, x) + r.uniform(4, 10); L = r.uniform(.4, 1) * length
        dx = r.uniform(-6, 6)
        out += '<path d="M%s,%s q%s,%s %s,%s" stroke-width="%s" stroke-opacity="%s"/>' % (f(x), f(y), f(dx), f(L * .5), f(dx * .6), f(L), f(r.uniform(.7, 1.5)), f(a * r.uniform(.5, 1)))
    return '<g fill="none" stroke="%s" stroke-linecap="round">%s</g>' % (col, out)
def dots(pts, seed, n, col, a):
    r = random.Random(seed); out = ''
    for _ in range(n):
        x = r.uniform(0, W); y = at(pts, x) + r.uniform(-2, 7)
        out += '<circle cx="%s" cy="%s" r="%s"/>' % (f(x), f(y), f(r.uniform(.8, 1.9)))
    return '<g fill="%s" fill-opacity="%s">%s</g>' % (col, a, out)
def grain(seed, n, y0, y1, col, a):
    r = random.Random(seed)
    return '<g fill="%s" fill-opacity="%s">%s</g>' % (col, a, ''.join('<circle cx="%s" cy="%s" r="%s"/>' % (f(r.uniform(0, W)), f(r.uniform(y0, y1)), f(r.uniform(.5, 1.0))) for _ in range(n)))
def wisps(seed, y, spread, n, gid, amax):
    r = random.Random(seed); out = ''
    for _ in range(n):
        rx = r.uniform(70, 230); ry = r.uniform(9, 24)
        out += '<ellipse cx="%s" cy="%s" rx="%s" ry="%s" fill="url(#%s)" opacity="%s"/>' % (f(r.uniform(-20, W + 20)), f(y + r.uniform(-spread, spread)), f(rx), f(ry), gid, f(r.uniform(.3, 1) * amax))
    return out
def roof(x, base, w, h, col, a, seed):
    """民居屋面：悬山、双坡，脊上瓦脊线，瓦垄细线，檐口微翘"""
    d = 'M%s,%s Q%s,%s %s,%s L%s,%s Q%s,%s %s,%s Z' % (f(x - 3), f(base), f(x + w * .1), f(base - h * .18), f(x + w * .22), f(base - h), f(x + w * .78), f(base - h), f(x + w * .9), f(base - h * .18), f(x + w + 3), f(base))
    o = '<path d="%s" fill="%s" fill-opacity="%s" stroke="#5A4129" stroke-opacity=".5" stroke-width="1" stroke-linejoin="round"/>' % (d, col, a)
    o += '<path d="M%s,%s H%s" stroke="#4A3620" stroke-opacity=".6" stroke-width="2.2" stroke-linecap="round"/>' % (f(x + w * .2), f(base - h), f(x + w * .8))
    n = max(3, int(w / 11))
    for i in range(1, n):
        t = i / float(n)
        xt = x + w * (.22 + .56 * t); xb = x + w * t
        o += '<path d="M%s,%s L%s,%s" stroke="#4A3620" stroke-opacity=".28" stroke-width=".8"/>' % (f(xt), f(base - h + 2), f(xb), f(base - 1))
    return o
def wall():
    o = ''
    o += '<defs><linearGradient id="pw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CBB283"/><stop offset=".55" stop-color="#B99C6B"/><stop offset="1" stop-color="#947747"/></linearGradient></defs>'
    o += '<rect x="-5" y="%d" width="%d" height="%d" fill="url(#pw)"/>' % (WT + 4, W + 10, WB - WT - 4)
    o += '<defs><pattern id="pb" width="26" height="20" patternUnits="userSpaceOnUse" y="%d"><path d="M0,0H26M0,10H26M13,0V10M0,10V20M26,10V20" stroke="#8A6D44" stroke-opacity=".5" stroke-width=".8" fill="none"/></pattern></defs><rect x="-5" y="%d" width="%d" height="%d" fill="url(#pb)"/>' % (WT + 8, WT + 8, W + 10, WB - WT - 8)
    # 风化：竖向水渍
    r = random.Random(77)
    for _ in range(26):
        x = r.uniform(0, W); y = WT + r.uniform(8, 40); L = r.uniform(18, 60)
        o += '<path d="M%s,%s v%s" stroke="#5A4129" stroke-opacity="%s" stroke-width="%s"/>' % (f(x), f(y), f(L), f(r.uniform(.06, .16)), f(r.uniform(1.5, 4)))
    # 压顶、女墙、垛口（每垛有射孔）
    o += '<rect x="-5" y="%d" width="%d" height="6" fill="#D6BE91" stroke="#7C5E38" stroke-width="1"/>' % (WT - 1, W + 10)
    for x in range(-2, W, 24):
        o += '<rect x="%d" y="%d" width="16" height="13" fill="#C9AF7E" stroke="#7C5E38" stroke-width="1"/><rect x="%s" y="%d" width="2.6" height="6" fill="#4A3620" fill-opacity=".7"/><rect x="%d" y="%d" width="16" height="3" fill="#D6BE91"/>' % (x, WT - 14, f(x + 6.7), WT - 9, x, WT - 14)
    o += '<rect x="-5" y="%d" width="%d" height="9" fill="#2E1F0E" fill-opacity=".22"/>' % (WT + 5, W + 10)
    for x in (60, 150, 560, 640):   # 排水石嘴
        o += '<rect x="%d" y="%d" width="9" height="5" fill="#7C5E38"/>' % (x, WT + 14)
    # 墙脚条石（压在护城河边）
    o += '<rect x="-5" y="%d" width="%d" height="14" fill="#8C7248"/><path d="M-5,%d H%d" stroke="#D3BE92" stroke-width="1.4" stroke-opacity=".7"/>' % (WB - 14, W + 10, WB - 14, W + 5)
    for x in range(0, W, 34):
        o += '<path d="M%d,%d v14" stroke="#4A3620" stroke-opacity=".5" stroke-width=".9"/>' % (x + (7 if (x // 34) % 2 else 0), WB - 14)
    # 敌楼（角台）：方台＋硬山小顶，位于城墙左段
    x0, w = 112, 66; top = WT - 38
    o += '<rect x="%d" y="%d" width="%d" height="%d" fill="#C2A675" stroke="#7C5E38" stroke-width="1"/>' % (x0, top, w, WT - top)
    for k in range(3): o += '<rect x="%d" y="%d" width="6" height="12" rx="3" fill="#3A2813" fill-opacity=".8"/>' % (x0 + 12 + k * 18, top + 12)
    o += '<rect x="%d" y="%d" width="%d" height="5" fill="#D6BE91" stroke="#7C5E38" stroke-width=".8"/>' % (x0 - 4, top - 3, w + 8)
    o += roof(x0 - 6, top - 3, w + 12, 18, '#8C7248', .95, 3)
    o += '<path d="M%d,%d v-5 M%d,%d v-5" stroke="#4A3620" stroke-width="2.2" stroke-linecap="round"/>' % (x0 - 3, top - 18, x0 + w + 3, top - 18)
    return o
# ───────── 山：浓淡、成组皴笔、山脚化进雾 ─────────
def crests(pts):
    """山脊局部最高点（y 最小）的下标"""
    return [i for i in range(2, len(pts) - 2) if pts[i][1] <= pts[i - 1][1] and pts[i][1] <= pts[i + 1][1] and pts[i][1] <= pts[i - 2][1] and pts[i][1] <= pts[i + 2][1]]
def shade_side(pts, i, col, a, reach=8):
    """山的背光坡：从山尖沿右坡下到坡脚，内缘弯线收回，淡墨一块"""
    j = min(len(pts) - 1, i + reach)
    top = pts[i]; end = pts[j]
    d = 'M%s,%s' % (f(top[0]), f(top[1]))
    for k in range(i + 1, j + 1): d += 'L%s,%s' % (f(pts[k][0]), f(pts[k][1]))
    mx = top[0] + (end[0] - top[0]) * .38; my = end[1] + 38
    d += 'Q%s,%s %s,%s Z' % (f(end[0] - 10), f(end[1] + 30), f(mx), f(my))
    return '<path d="%s" fill="%s" fill-opacity="%s"/>' % (d, col, a)
def cun_groups(pts, seed, gap, nmin, nmax, length, col, a):
    """披麻皴，成组：每组 nmin～nmax 条近平行弯线，组间疏、组内密，越往坡下越短越淡"""
    r = random.Random(seed); out = ''
    x = r.uniform(10, 40)
    while x < W:
        n = r.randint(nmin, nmax); lean = r.uniform(-.5, .5)
        for k in range(n):
            xs = x + k * r.uniform(4, 6.5); ys = at(pts, xs) + r.uniform(3, 8)
            L = length * r.uniform(.45, 1) * (1 - .12 * abs(k - n / 2.))
            dx = lean * L * .5 + r.uniform(-2, 2)
            out += '<path d="M%s,%s q%s,%s %s,%s" stroke-width="%s" stroke-opacity="%s"/>' % (f(xs), f(ys), f(dx * .4), f(L * .5), f(dx), f(L), f(r.uniform(.8, 1.7)), f(a * r.uniform(.55, 1)))
        x += n * 5.5 + r.uniform(gap * .7, gap * 1.4)
    return '<g fill="none" stroke="%s" stroke-linecap="round">%s</g>' % (col, out)
def mountains():
    far = ridge(11, 372, 122, 1.5); mid = ridge(12, 478, 104, 2.2)
    s = ('<defs><linearGradient id="mf" gradientUnits="userSpaceOnUse" x1="0" y1="240" x2="0" y2="540"><stop offset="0" stop-color="#9C8C6C" stop-opacity=".48"/><stop offset=".55" stop-color="#A8987A" stop-opacity=".2"/><stop offset="1" stop-color="#B8A888" stop-opacity="0"/></linearGradient>'
         '<linearGradient id="mm" gradientUnits="userSpaceOnUse" x1="0" y1="360" x2="0" y2="620"><stop offset="0" stop-color="#6F5535" stop-opacity=".74"/><stop offset=".5" stop-color="#7C6240" stop-opacity=".38"/><stop offset="1" stop-color="#8C7248" stop-opacity=".04"/></linearGradient>'
         '<linearGradient id="mt" gradientUnits="userSpaceOnUse" x1="0" y1="470" x2="0" y2="620"><stop offset="0" stop-color="#EFE8D8" stop-opacity="0"/><stop offset=".5" stop-color="#EFE8D8" stop-opacity=".62"/><stop offset="1" stop-color="#EFE8D8" stop-opacity="0"/></linearGradient></defs>')
    # 远山：淡
    d = smooth(far)
    s += '<path d="%sL%s,%dL%s,%dZ" fill="url(#mf)"/><path d="%s" fill="none" stroke="#8F7C58" stroke-opacity=".55" stroke-width="1.5" stroke-linejoin="round"/>' % (d, f(far[-2][0]), 560, f(far[0][0]), 560, d)
    for i in crests(far): s += shade_side(far, i, '#6F5535', .13, 6)
    s += cun_groups(far, 5, 46, 3, 5, 44, '#7A6340', .34) + dots(far, 2, 22, '#6B5434', .34)
    s += wisps(21, 392, 16, 6, 'mw', .95)
    # 中山：浓
    d = smooth(mid)
    s += '<path d="%sL%s,%dL%s,%dZ" fill="url(#mm)"/><path d="%s" fill="none" stroke="#5E4527" stroke-opacity=".85" stroke-width="2" stroke-linejoin="round"/>' % (d, f(mid[-2][0]), 640, f(mid[0][0]), 640, d)
    for i in crests(mid): s += shade_side(mid, i, '#3E2B14', .24, 7)
    s += cun_groups(mid, 6, 34, 4, 7, 56, '#4A3620', .5) + dots(mid, 3, 38, '#3E2B14', .55)
    s += grain(9, 70, 230, 640, '#6F5233', .26)
    s += '<rect x="0" y="470" width="%d" height="150" fill="url(#mt)"/>' % W        # 山脚化进雾
    s += wisps(22, 548, 20, 7, 'mw', .9)
    return s
# ───────── 城下：护城河、石桥、路、雾里的民居 ─────────
GX = 440                       # 券门中心（市楼 right 20、宽 580、门在图内 x=200）
def water():
    o = ('<defs><linearGradient id="wt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#33301F" stop-opacity="1"/><stop offset=".45" stop-color="#5E5840" stop-opacity=".95"/><stop offset="1" stop-color="#8A8062" stop-opacity=".9"/></linearGradient></defs>')
    o += '<rect x="-5" y="%d" width="%d" height="%d" fill="url(#wt)"/>' % (WB, W + 10, MB - WB)
    r = random.Random(41)
    # 墙影：垛口倒影的暗带
    o += '<g fill="#2E1F0E" fill-opacity=".22">'
    for x in range(-2, W, 24): o += '<rect x="%d" y="%d" width="16" height="%d"/>' % (x, WB + 2, r.randint(7, 11))
    o += '</g>'
    # 波纹：长短不一的浅线
    for _ in range(54):
        x = r.uniform(-10, W); y = r.uniform(WB + 5, MB - 3); L = r.uniform(14, 52)
        o += '<path d="M%s,%s h%s" stroke="#F6EEDD" stroke-opacity="%s" stroke-width="%s" stroke-linecap="round"/>' % (f(x), f(y), f(L), f(r.uniform(.35, .75)), f(r.uniform(1, 1.8)))
    return o
def bridge():
    cx = GX; t = WB; b = MB + 4
    o = ''
    # 桥面：近大远小，条石横缝逐行加宽
    o += '<path d="M%d,%d L%d,%d L%d,%d L%d,%d Z" fill="#D6C59A" stroke="#7C5E38" stroke-width="1.2" stroke-linejoin="round"/>' % (cx - 46, t, cx + 46, t, cx + 62, b, cx - 62, b)
    y = t + 5; h = 4.5
    while y < b:
        k = (y - t) / float(b - t); hw = 46 + 16 * k
        o += '<path d="M%s,%s H%s" stroke="#8A6D44" stroke-opacity=".6" stroke-width=".9"/>' % (f(cx - hw), f(y), f(cx + hw))
        y += h; h *= 1.18
    o += '<path d="M%d,%d L%d,%d" stroke="#8A6D44" stroke-opacity=".5" stroke-width=".8" stroke-dasharray="3 4"/>' % (cx, t, cx, b)
    # 两侧石栏：栏板＋望柱
    for s in (-1, 1):
        x0, x1 = cx + s * 48, cx + s * 64
        o += '<path d="M%s,%d L%s,%d L%s,%d L%s,%d Z" fill="#C7B386" stroke="#7C5E38" stroke-width="1" stroke-linejoin="round"/>' % (f(x0), t - 9, f(x1), b - 10, f(x1), b, f(x0), t)
        o += '<path d="M%s,%d L%s,%d" stroke="#F6EEDD" stroke-opacity=".7" stroke-width="1.4"/>' % (f(x0), t - 9, f(x1), b - 10)
        for tt in (0, .34, .68, 1):
            px_ = x0 + (x1 - x0) * tt; py_ = t - 9 + (b - 1 - t) * tt
            o += '<rect x="%s" y="%s" width="%s" height="%s" fill="#B79A68" stroke="#7C5E38" stroke-width=".8"/><circle cx="%s" cy="%s" r="%s" fill="#D3BE92" stroke="#7C5E38" stroke-width=".6"/>' % (f(px_ - 2.8 - 1.2 * tt), f(py_ - 5), f(5.6 + 2.4 * tt), f(11 + 2 * tt), f(px_), f(py_ - 6), f(2.6 + tt))
    # 桥下水影
    o += '<path d="M%d,%d H%d" stroke="#2E1F0E" stroke-opacity=".28" stroke-width="3"/>' % (cx - 44, t + 3, cx + 44)
    return o
def bank():
    cx = GX
    o = '<defs><linearGradient id="bk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B9A678" stop-opacity=".92"/><stop offset=".5" stop-color="#C9B88C" stop-opacity=".6"/><stop offset="1" stop-color="#D8CBA6" stop-opacity=".12"/></linearGradient></defs>'
    o += '<rect x="-5" y="%d" width="%d" height="%d" fill="url(#bk)"/>' % (MB, W + 10, H - MB)
    # 驳岸条石
    o += '<rect x="-5" y="%d" width="%d" height="8" fill="#9A7E52"/><path d="M-5,%d H%d" stroke="#D6BE91" stroke-width="1.2" stroke-opacity=".8"/>' % (MB, W + 10, MB + 1, W + 5)
    for x in range(0, W, 30): o += '<path d="M%d,%d v8" stroke="#4A3620" stroke-opacity=".55" stroke-width=".9"/>' % (x + (8 if (x // 30) % 2 else 0), MB)
    # 路：从桥头向下展开，车辙与石缝
    o += '<path d="M%d,%d L%d,%d L%d,%d L%d,%d Z" fill="#E4D6B2" fill-opacity=".72" stroke="#8A6D44" stroke-opacity=".5" stroke-width="1"/>' % (cx - 62, MB, cx + 62, MB, cx + 190, H, cx - 190, H)
    for yy in range(MB + 10, H, 16):
        k = (yy - MB) / float(H - MB); hw = 62 + 128 * k
        o += '<path d="M%s,%d H%s" stroke="#7C5E38" stroke-opacity=".4" stroke-width="1"/>' % (f(cx - hw), yy, f(cx + hw))
    for s in (-1, 1): o += '<path d="M%d,%d L%d,%d" stroke="#7C5E38" stroke-opacity=".35" stroke-width="1.6"/>' % (cx + s * 22, MB, cx + s * 66, H)
    # 草簇、碎石
    r = random.Random(55)
    for _ in range(46):
        x = r.uniform(0, W)
        if abs(x - cx) < 70 + 120 * 0.4: continue
        y = r.uniform(MB + 12, H - 6)
        o += '<path d="M%s,%s l-2,-5 M%s,%s l0,-6 M%s,%s l2,-5" stroke="#7C6A3C" stroke-opacity="%s" stroke-width="1" stroke-linecap="round"/>' % (f(x), f(y), f(x), f(y), f(x), f(y), f(r.uniform(.3, .6)))
    return o
def house(x, base, w, h, a):
    """雾里的民居：灰砖墙身＋瓦顶＋门窗"""
    bh = h * .9
    o = '<rect x="%s" y="%s" width="%s" height="%s" fill="#B5A079" fill-opacity="%s" stroke="#6F5233" stroke-opacity="%s" stroke-width=".9"/>' % (f(x), f(base - bh), f(w), f(bh), a, f(a * .7))
    o += '<rect x="%s" y="%s" width="%s" height="%s" fill="#3A2813" fill-opacity="%s"/><rect x="%s" y="%s" width="%s" height="%s" fill="#6F5233" fill-opacity="%s"/><path d="M%s,%s h%s" stroke="#4A3620" stroke-opacity="%s" stroke-width=".8"/>' % (
        f(x + w * .42), f(base - bh * .62), f(w * .16), f(bh * .62), f(a * .8), f(x + w * .12), f(base - bh * .7), f(w * .16), f(bh * .3), f(a * .6), f(x + w * .12), f(base - bh * .55), f(w * .16), f(a * .6))
    return o + roof(x - 4, base - bh, w + 8, h * .72, '#6F5538', a, 4)
def near_houses():
    o = ''
    # 左右各一簇，错落，中间留给路
    for x, base, w, h, a in ((6, 822, 78, 40, .72), (92, 808, 66, 34, .6), (166, 818, 70, 36, .62), (582, 812, 70, 36, .62), (658, 826, 84, 42, .72), (516, 804, 58, 30, .5)):
        o += house(x, base, w, h, a)
    return o
def ink_svg():
    s = '<defs><radialGradient id="mw"><stop offset="0" stop-color="#fff" stop-opacity=".62"/><stop offset=".6" stop-color="#fff" stop-opacity=".26"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>'
    s += mountains()
    # 城内民居：两排屋顶（后排小而淡，前排大而深），藏在城墙之后
    r = random.Random(31); x = -20
    while x < W:
        w = r.uniform(40, 62); s += roof(x, WT - 24, w, 17, '#7C6240', .9, 1); x += w + r.uniform(-4, 7)
    x = -34
    while x < W:
        w = r.uniform(52, 82); s += roof(x, WT - 2, w, 26, '#5E4528', 1, 2); x += w + r.uniform(-8, 4)
    s += wall() + water() + bank() + near_houses() + bridge()
    s += wisps(23, 842, 24, 6, 'mw', .8)
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" preserveAspectRatio="none">%s</svg>' % (W, H, s)
# ───────── 驼队（面朝左，沿山脊线向左上走）─────────
CAMEL_BODY = ('M17,27 C17,21 21,19 26,19 C27,10 35,9 36,18 C38,19 40,19 42,18 C43,10 51,9 52,19 C55,21 58,25 58,29 C58,33 55,35 52,34 L50,31 L22,32 C19,32 17,30 17,27 Z')
def camel_body():
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 50"><ellipse cx="34" cy="48.6" rx="27" ry="1.9" fill="#2E1F0E" fill-opacity=".28"/><g fill="#5E4A2E" stroke="#4A3620" stroke-width=".6" stroke-linejoin="round">'
            '<path d="M15,29 C10,23 9,16 8,12 L13,9 C15,15 19,19 26,22 L26,31 Z"/>'
            '<path d="%s"/><path d="M3,13 C3,9 7,7 11,8 L14,11 C12,14 8,15 4,15 Z"/><path d="M58,26 C61,28 62,33 60,38" fill="none" stroke-width="1.6" stroke-linecap="round"/></g>'
            '<path d="M11,8 l.5,-3 l1.6,2.4z" fill="#4A3620"/><circle cx="8" cy="10.5" r=".7" fill="#E9DCC0"/>'
            '<path d="M24,17 C26,12 32,11 36,16 C38,17 40,17 42,16 C45,11 50,12 52,18 L52,24 L24,24 Z" fill="#B5533C" fill-opacity=".9" stroke="#4A3620" stroke-width=".5"/>'
            '<path d="M25,20 H51 M25,22 H51" stroke="#E9DCC0" stroke-width=".7" stroke-opacity=".8"/>'
            '<path d="M33,10 C29,9 29,15 33,16 C37,15 37,9 33,10Z M47,10 C43,9 43,15 47,16 C51,15 51,9 47,10Z" fill="#8A6A40" stroke="#4A3620" stroke-width=".5"/>'
            '<path d="M29,11 C31,12 33,12 35,11" fill="none" stroke="#E9DCC0" stroke-width=".5"/>'
            '<circle cx="13.5" cy="22" r="2" fill="#E9B27A" stroke="#4A3620" stroke-width=".5"/><path d="M13.5,20 V18" stroke="#4A3620" stroke-width=".5"/></svg>') % CAMEL_BODY
def camel_legs(pose):
    # 同侧交错：对角两条一组。pose 0／1 两帧
    A = ((22, 19, 15, '#5E4A2E'), (27, 28, 31, '#7A6240'), (49, 51, 55, '#5E4A2E'), (54, 50, 47, '#7A6240'))
    B = ((22, 25, 28, '#5E4A2E'), (27, 24, 20, '#7A6240'), (49, 47, 44, '#5E4A2E'), (54, 56, 59, '#7A6240'))
    o = ''
    for hx, kx, fx, c in (A if pose == 0 else B):
        o += '<path d="M%s,31 L%s,40 L%s,48" fill="none" stroke="%s" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M%s,48 h3" stroke="#3A2813" stroke-width="1.6" stroke-linecap="round"/>' % (hx, kx, fx, c, fx - 1.4)
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 50">%s</svg>' % o
def man(pose):
    """拉驼人（24×40，1 单位＝1rpx）：斗笠、头脸、长袍束腰、牵绳的手臂、拐杖、两条腿交替"""
    legs = ('M9.5,27 L6.5,39 M14,27 L16.5,39') if pose == 0 else ('M9.5,27 L10,39 M14,27 L13,39')
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 40"><ellipse cx="12" cy="39.4" rx="9" ry="1.3" fill="#2E1F0E" fill-opacity=".28"/>'
            '<path d="%s" fill="none" stroke="#3A2813" stroke-width="2.2" stroke-linecap="round"/>'
            '<path d="M8,13 L16,13 L17.5,29 L6.5,29 Z" fill="#9E4A35" stroke="#3A2813" stroke-width=".7" stroke-linejoin="round"/>'
            '<path d="M7.2,22 H16.8" stroke="#F1DFA8" stroke-width="1.4"/>'
            '<path d="M8.5,14 L6,22 L4.4,19" fill="none" stroke="#3A2813" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'
            '<path d="M15.5,14.5 L21,19.5" fill="none" stroke="#3A2813" stroke-width="1.7" stroke-linecap="round"/><circle cx="21.4" cy="19.8" r="1.3" fill="#C9A27A" stroke="#3A2813" stroke-width=".5"/>'
            '<path d="M4,10 L3,39" stroke="#7A5A30" stroke-width="1.2" stroke-linecap="round"/>'
            '<circle cx="12" cy="10" r="3" fill="#D2AC82" stroke="#3A2813" stroke-width=".6"/>'
            '<path d="M5.5,9 L12,1.5 L18.5,9 Q12,7.6 5.5,9 Z" fill="#EADBC0" stroke="#3A2813" stroke-width=".7" stroke-linejoin="round"/>'
            '<path d="M10.6,10.4 h.1 M13.4,10.4 h.1" stroke="#3A2813" stroke-width="1" stroke-linecap="round"/></svg>') % legs
# ── 驼队：一整队（人＋四只骆驼＋牵绳）是一个整体，沿护城河外的路由右向左走；全程在城外地面，不进楼、不上墙 ──
FOOT = 832                   # 脚点 y（ink 坐标），墙脚 742、河岸 792，驼顶最高 ≈ 770，不碰楼和墙
CW, CH = 64, 50              # 骆驼 1 单位＝1rpx
MW, MH = 27, 44
PITCH = 78                   # 骆驼间距
C1 = 50                      # 头驼左缘离人左缘
GW = C1 + 3 * PITCH + CW     # 整队宽 348
T = 150                      # 一程秒数
TRAVEL = 770 + GW + 10
LITE_X = 170                 # .lite 静帧：整队左缘 x，右缘 518，全在画面内
def rope_svg():
    o = ''
    # 人手(22,FOOT-20)→头驼鼻(C1+4,FOOT-38)；各驼之间：前驼驼包旁 → 后驼鼻
    pts = [(MW - 2.6, FOOT - 20.2, C1 + 4, FOOT - 38)]
    for k in range(3):
        pts.append((C1 + k * PITCH + 56, FOOT - 24, C1 + (k + 1) * PITCH + 4, FOOT - 38))
    for x0, y0, x1, y1 in pts:
        o += '<path d="M%s,%s Q%s,%s %s,%s" fill="none" stroke="#3A2813" stroke-width="1" stroke-opacity=".85"/>' % (f(x0), f(y0 - (FOOT - CH)), f((x0 + x1) / 2.), f(max(y0, y1) + 3 - (FOOT - CH)), f(x1), f(y1 - (FOOT - CH)))
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d">%s</svg>' % (GW, CH, o)
def camel_css():
    c = ('@keyframes sjhcam{0%{transform:translateX(770rpx)}100%{transform:translateX(-@TR@rpx)}}\n'
         '@keyframes sjhlga{0%,49.99%{opacity:1}50%,100%{opacity:0}}\n@keyframes sjhlgb{0%,49.99%{opacity:0}50%,100%{opacity:1}}\n'
         '.sjh-cmr{ position:absolute; left:0; right:0; bottom:100rpx; height:920rpx; pointer-events:none; }\n'
         '.sjh-cm{ position:absolute; left:0; top:@TOP@rpx; width:@GW@rpx; height:@CH@rpx; animation:sjhcam @T@s linear infinite; animation-delay:-62s; }\n'
         '.sjh-cm view,.sjh-cm div{ position:absolute; background-repeat:no-repeat; background-size:100% 100%; }\n'
         '.sjh-cla{ animation:sjhlga 2.2s steps(1,end) infinite; }\n.sjh-clb{ animation:sjhlgb 2.2s steps(1,end) infinite; }\n')
    c = c.replace('@TR@', str(GW + 10)).replace('@TOP@', str(FOOT - CH)).replace('@GW@', str(GW)).replace('@CH@', str(CH)).replace('@T@', str(T))
    uri = lambda s: 'background-image:url("data:image/svg+xml,%s");' % U.quote(s, safe='')
    c += '.sjh-cb{ %s }\n.sjh-cmc .sjh-cla{ %s }\n.sjh-cmc .sjh-clb{ %s }\n.sjh-cmm .sjh-cla{ %s }\n.sjh-cmm .sjh-clb{ %s }\n.sjh-rp{ left:0; top:0; width:%drpx; height:%drpx; %s }\n' % (
        uri(camel_body()), uri(camel_legs(0)), uri(camel_legs(1)), uri(man(0)), uri(man(1)), GW, CH, uri(rope_svg()))
    c += '.sjh-cmm{ left:0; top:%drpx; width:%drpx; height:%drpx; }\n.sjh-cmm view,.sjh-cmm div{ left:0; top:0; width:100%%; height:100%%; }\n' % (CH - MH, MW, MH)
    for i in range(1, 5):
        c += '.sjh-cm%d{ left:%drpx; top:0; width:%drpx; height:%drpx; }\n.sjh-cm%d view,.sjh-cm%d div{ left:0; top:0; width:100%%; height:100%%; }\n' % (i, C1 + (i - 1) * PITCH, CW, CH, i, i)
    c += '.sjh-cmc,.sjh-cmm{ animation:none; }\n'
    # 降级／减少动效：整队静止，左缘 LITE_X，腿帧 A
    c += '.lite .sjh-cm{ animation:none; transform:translateX(%drpx); }\n.lite .sjh-clb{ opacity:0; animation:none; }\n.lite .sjh-cla{ opacity:1; animation:none; }\n' % LITE_X
    return c
def camel_html():
    h = '<div class="sjh-cmr"><div class="sjh-cm">'
    h += '<div class="sjh-rp"></div>'
    h += '<div class="sjh-cmm"><div class="sjh-cla"></div><div class="sjh-clb" style="animation-delay:-.2s"></div></div>'
    for i in range(1, 5):
        h += '<div class="sjh-cmc sjh-cm%d"><div class="sjh-cb"></div><div class="sjh-cla" style="animation-delay:-%gs"></div><div class="sjh-clb" style="animation-delay:-%gs"></div></div>' % (i, i * .37, i * .37)
    return h + '</div></div>'
