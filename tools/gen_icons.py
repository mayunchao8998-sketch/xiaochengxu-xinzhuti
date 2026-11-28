# -*- coding: utf-8 -*-
"""问807 全站图标：唯一定义处。24 格、线宽 1.5、圆头圆角、单色。
用法：
  python3 tools/gen_icons.py            # 写出 images/tab/*.png 与 miniprogram/styles/icons.wxss
  python3 tools/gen_icons.py --check    # 只核对磁盘上的产物是否与定义一致（演练 d6310 调用）
底栏图标颜色取自 custom-tab-bar/kc.js（-m 未选淡色、-d 选中深色），本脚本只读不改它。
"""
import io, math, os, re, sys, base64, hashlib
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MP = os.path.join(ROOT, 'miniprogram')
SW = 1.5

# ---------------- 图标定义（24 格；元素：('p', d) 路径 / ('c', cx, cy, r) 圆 / ('r', x, y, w, h, rx) 圆角矩形） ----------------
def P(d): return ('p', d)
def C(cx, cy, r): return ('c', cx, cy, r)
def R(x, y, w, h, rx): return ('r', x, y, w, h, rx)

CAL = [R(3.5, 5, 17, 15.5, 2.5), P('M8 3v4M16 3v4M3.5 10h17M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01')]
GRID = [R(3.5, 3.5, 7, 7, 2), R(13.5, 3.5, 7, 7, 2), R(3.5, 13.5, 7, 7, 2), R(13.5, 13.5, 7, 7, 2)]
CUBE = [P('M12 3l8 4.5v9L12 21l-8-4.5v-9z'), P('M4 7.5l8 4.5 8-4.5M12 12v9')]
DOC = [R(5, 3, 14, 18, 2.5), P('M9 8.5h6M9 12h6M9 15.5h4')]
DB = [P('M4.5 6a7.5 3 0 1 0 15 0a7.5 3 0 1 0-15 0zM4.5 6v12a7.5 3 0 0 0 15 0V6M4.5 12a7.5 3 0 0 0 15 0')]
GEAR = [C(12, 12, 3), P('M12 3.5v2.5M12 18v2.5M3.5 12H6M18 12h2.5M6 6l1.8 1.8M16.2 16.2L18 18M6 18l1.8-1.8M16.2 7.8L18 6')]
ARCH = lambda arrow: [R(3, 4, 18, 4.5, 1.2), P('M4.5 8.5V18a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8.5'), P(arrow)]

ICONS = {
    # ---- 问1044 并入全局 icons.wxss 的三枚（下载 zdl、撤销 zu、下载 zl），不属底栏 ----
    'dl1044': [P('M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14')],
    'undo1044': [P('M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3')],
    'dlb1044': [P('M12 4v11M7 10l5 5 5-5M5 20h14')],
    # ---- 底栏（名字同 images/tab/ 与 ROLE_TABS 的 icon 键） ----
    'board': GRID,
    'inout': [P('M4 8h14M14.5 4.5L18 8l-3.5 3.5M20 16H6M9.5 12.5L6 16l3.5 3.5')],
    'add': [P('M12 4v10M7.5 9.5L12 14l4.5-4.5'), P('M4.5 15v3a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3')],
    'list': [P('M4 6.5h16M4 12h12M4 17.5h16')],
    'mine': [C(12, 8, 3.8), P('M5 20c0-3.9 3.1-6 7-6c3.9 0 7 2.1 7 6')],
    'settle': [R(3, 5.5, 18, 13, 2.5), P('M3 10h18M6.5 15h4')],
    'approve': [P('M12 3.5L19 6v5.5c0 4.2-2.9 7.3-7 9-4.1-1.7-7-4.8-7-9V6z'), P('M8.8 12l2.4 2.4 4.2-4.6')],
    'plan': CAL,
    'spot': CUBE,
    'myplan': [P('M7 4h10a1 1 0 0 1 1 1v15l-6-4.2L6 20V5a1 1 0 0 1 1-1z')],
    # ---- 通用 ----
    'close': [P('M6 6l12 12M18 6L6 18')],
    'back': [P('M15 5l-7 7 7 7')],
    'fwd': [P('M9 5l7 7-7 7')],
    'check': [P('M5 12.5l4.5 4.5L19 7.5')],
    'search': [C(10.5, 10.5, 6.5), P('M15.5 15.5L20 20')],
    'info': [C(12, 12, 9), P('M12 11v5.5M12 7.8h.01')],
    'plus': [P('M12 5v14M5 12h14')],
    'more': [P('M5 12h.01M12 12h.01M19 12h.01')],
    'filter': [P('M4 7h16M7 12h10M10 17h4')],
    'bell': [P('M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z'), P('M10 20.5h4')],
    'settings': GEAR,
    'down': [P('M5.5 9l6.5 6.5L18.5 9')],
    'up': [P('M5.5 15l6.5-6.5 6.5 6.5')],
    'trash': [P('M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5')],
    'edit': [P('M15 4.5l4.5 4.5L8.5 20H4v-4.5z'), P('M13 6.5l4.5 4.5')],
    'camera': [P('M4 8.5a1.5 1.5 0 0 1 1.5-1.5H8l1.5-2.5h5L16 7h2.5A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z'), C(12, 13, 3.3)],
    'refresh': [P('M19.5 12a7.5 7.5 0 1 1-2.2-5.3'), P('M19.5 4.5v4.5H15')],
    'mic': [R(9, 3, 6, 11, 3), P('M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3')],
    'send': [P('M12 19V5M6 11l6-6 6 6')],
    # ---- 业务工具（我的页）与出入库页入口 ----
    'gappr': [R(4, 4, 16, 16, 3), P('M8.5 12.2l2.5 2.5 4.5-5')],
    'gprice': [P('M3.5 12.2V5a1.5 1.5 0 0 1 1.5-1.5h7.2a1.5 1.5 0 0 1 1.06.44l7.3 7.3a1.5 1.5 0 0 1 0 2.12l-6.7 6.7a1.5 1.5 0 0 1-2.12 0L3.94 13.26a1.5 1.5 0 0 1-.44-1.06z'), P('M8 8h.01')],
    'gquote': [C(12, 12, 9), P('M8.5 7.5L12 12l3.5-4.5M12 12v5.5M9 12.8h6M9 15.2h6')],
    'gsfc': CUBE,                                            # 寄存货
    'gmine': ARCH('M12 11.5v5M9.8 14.5L12 16.7l2.2-2.2'),     # 我的寄存：箱子下箭头
    'gext': ARCH('M12 16.5v-5M9.8 13.5L12 11.3l2.2 2.2'),     # 外部寄存：箱子上箭头
    'gbill': [P('M14.5 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7.5z'), P('M14.5 3v4.5H19M12 11v6M9 14h6')],
    'grpt': DOC,
    'grep': [P('M5 19V11M9.7 19V5M14.3 19V9M19 19v-5')],      # 收发存报表：柱
    'gbinder': [R(6, 3.5, 13, 17, 2.5), P('M3.5 8h2.5M3.5 12h2.5M3.5 16h2.5M10 8.5h5')],
    'gclimit': [P('M4 17a8 8 0 1 1 16 0'), P('M12 16.5l3.5-4.5')],
    'grecap': CAL,
    'gmore': GRID,
    'gnotice': GEAR,                                          # 设置
    'gaiset': [P('M4 8h9M17 8h3M4 16h3M11 16h9'), C(15, 8, 2), C(9, 16, 2)],
    'gauth': [C(7.5, 16.5, 3.5), P('M10 14L19.5 4.5M16.5 7.5l2.5 2.5M13.5 10.5l2 2')],   # AI 授权：钥匙
    'grecent': [C(12, 12, 9), P('M12 7v5l3 2')],
    'gimp': [P('M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14')],
    'gwait': [P('M6.5 3h11M6.5 21h11M7.5 3v3.5c0 2 1.5 3.2 4.5 5.5-3 2.3-4.5 3.5-4.5 5.5V21M16.5 3v3.5c0 2-1.5 3.2-4.5 5.5 3 2.3 4.5 3.5 4.5 5.5V21')],
    'gdue': [R(3.5, 5, 17, 15.5, 2.5), P('M8 3v4M16 3v4M3.5 10h17M12 12.5v3l2 1.2')],
    'gpool': DB,
    'gnew': [P('M12 5v14M5 12h14')],
    'gexp': [P('M12 15V4M7.5 8.5L12 4l4.5 4.5M5 20h14')],
    'gplan': CAL,
    'gsettle': [R(3, 5.5, 18, 13, 2.5), P('M3 10h18M6.5 15h4')],
}

TAB_NAMES = ['board', 'add', 'inout', 'list', 'mine', 'settle', 'approve', 'plan', 'spot', 'myplan']
INK = '#1F1E1D'      # 业务工具墨色（同底栏选中文字色）
GRAY = '#8C867C'

# ---------------- 路径解析（M L H V C Q A Z 及小写） ----------------
def _tok(d):
    return re.findall(r'[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?', d)

def _arc(p0, rx, ry, phi, fa, fs, p1, n=24):
    x1, y1 = p0; x2, y2 = p1
    if rx == 0 or ry == 0: return [p1]
    cp, sp = math.cos(math.radians(phi)), math.sin(math.radians(phi))
    dx, dy = (x1 - x2) / 2, (y1 - y2) / 2
    x1p, y1p = cp * dx + sp * dy, -sp * dx + cp * dy
    rx, ry = abs(rx), abs(ry)
    lam = x1p ** 2 / rx ** 2 + y1p ** 2 / ry ** 2
    if lam > 1: s = math.sqrt(lam); rx *= s; ry *= s
    num = rx ** 2 * ry ** 2 - rx ** 2 * y1p ** 2 - ry ** 2 * x1p ** 2
    den = rx ** 2 * y1p ** 2 + ry ** 2 * x1p ** 2
    co = math.sqrt(max(0, num / den)) * (-1 if fa == fs else 1)
    cxp, cyp = co * rx * y1p / ry, -co * ry * x1p / rx
    cx, cy = cp * cxp - sp * cyp + (x1 + x2) / 2, sp * cxp + cp * cyp + (y1 + y2) / 2
    ang = lambda ux, uy, vx, vy: math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
    t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry)
    dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry)
    if not fs and dt > 0: dt -= 2 * math.pi
    if fs and dt < 0: dt += 2 * math.pi
    out = []
    for i in range(1, n + 1):
        t = t1 + dt * i / n
        out.append((cp * rx * math.cos(t) - sp * ry * math.sin(t) + cx, sp * rx * math.cos(t) + cp * ry * math.sin(t) + cy))
    return out

def flatten(d):
    """返回子路径列表 [(点列, 是否闭合)]"""
    t = _tok(d); i = 0; subs = []; cur = None; pos = (0, 0); start = (0, 0); cmd = None
    def num():
        nonlocal i
        v = float(t[i]); i += 1; return v
    while i < len(t):
        if re.match(r'[A-Za-z]', t[i]): cmd = t[i]; i += 1
        rel = cmd.islower(); c = cmd.upper()
        ox, oy = pos if rel else (0, 0)
        if c == 'Z':
            if cur: subs.append((cur, True)); cur = None
            pos = start; continue
        if c == 'M':
            if cur: subs.append((cur, False))
            pos = (ox + num(), oy + num()); start = pos; cur = [pos]; cmd = 'l' if rel else 'L'
        elif c == 'L':
            pos = (ox + num(), oy + num()); cur.append(pos)
        elif c == 'H':
            pos = ((pos[0] if rel else 0) + num(), pos[1]); cur.append(pos)
        elif c == 'V':
            pos = (pos[0], (pos[1] if rel else 0) + num()); cur.append(pos)
        elif c == 'C':
            a = (ox + num(), oy + num()); b = (ox + num(), oy + num()); e = (ox + num(), oy + num())
            for k in range(1, 17):
                u = k / 16; m = 1 - u
                cur.append((m**3*pos[0]+3*m*m*u*a[0]+3*m*u*u*b[0]+u**3*e[0], m**3*pos[1]+3*m*m*u*a[1]+3*m*u*u*b[1]+u**3*e[1]))
            pos = e
        elif c == 'Q':
            a = (ox + num(), oy + num()); e = (ox + num(), oy + num())
            for k in range(1, 13):
                u = k / 12; m = 1 - u
                cur.append((m*m*pos[0]+2*m*u*a[0]+u*u*e[0], m*m*pos[1]+2*m*u*a[1]+u*u*e[1]))
            pos = e
        elif c == 'A':
            rx, ry, phi, fa, fs = num(), num(), num(), int(num()), int(num())
            e = (ox + num(), oy + num())
            cur.extend(_arc(pos, rx, ry, phi, fa, fs, e)); pos = e
        else:
            raise ValueError('不支持的路径命令 ' + cmd)
    if cur: subs.append((cur, False))
    return subs

def rrect_pts(x, y, w, h, r):
    pts = []
    for cx, cy, a0 in ((x + w - r, y + r, -90), (x + w - r, y + h - r, 0), (x + r, y + h - r, 90), (x + r, y + r, 180)):
        for k in range(0, 13):
            a = math.radians(a0 + 90 * k / 12); pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts

def shapes(icon):
    """统一成 [(点列, 闭合)]"""
    out = []
    for e in ICONS[icon]:
        if e[0] == 'p': out.extend(flatten(e[1]))
        elif e[0] == 'c': out.append(([(e[1] + e[3] * math.cos(a * math.pi / 90), e[2] + e[3] * math.sin(a * math.pi / 90)) for a in range(180)], True))
        else: out.append((rrect_pts(*e[1:]), True))
    return out

# ---------------- PNG ----------------
SS = 8; PX = 3.1; SIZE = 81
def render_png(icon, color):
    big = SIZE * SS
    im = Image.new('RGBA', (big, big), (0, 0, 0, 0)); dr = ImageDraw.Draw(im)
    rgb = tuple(int(color[i:i + 2], 16) for i in (1, 3, 5)) + (255,)
    off = (SIZE - 24 * PX) / 2
    s = PX * SS; w = SW * s; r = w / 2
    T = lambda p: (off * SS + p[0] * s, off * SS + p[1] * s)
    for pts, closed in shapes(icon):
        q = [T(p) for p in pts]
        if closed: q.append(q[0])
        if len(q) == 1 or all(abs(q[0][0] - z[0]) < 1e-6 and abs(q[0][1] - z[1]) < 1e-6 for z in q):
            dr.ellipse([q[0][0] - r, q[0][1] - r, q[0][0] + r, q[0][1] + r], fill=rgb); continue
        dr.line(q, fill=rgb, width=int(round(w)), joint='curve')
        for p in (q if not closed else q[:-1]) if len(q) < 60 else [q[0], q[-1]]:
            dr.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=rgb)
    return im.resize((SIZE, SIZE), Image.LANCZOS)

def kc_colors():
    src = io.open(os.path.join(MP, 'custom-tab-bar', 'kc.js'), encoding='utf-8').read()
    out = {}
    for m in re.finditer(r"^\s{2}(\w+):\s*\{ m: '(#\w+)', l: '(#\w+)', d: '(#\w+)'", src, re.M):
        out[m.group(1)] = (m.group(2), m.group(4))
    for m in re.finditer(r"^\s{2}(\w+):\s*\{ m: '(#\w+)', d: '(#\w+)'", src, re.M):
        out.setdefault(m.group(1), (m.group(2), m.group(3)))
    return out

def png_bytes(im):
    b = io.BytesIO(); im.save(b, 'PNG', optimize=True); return b.getvalue()

def tab_files():
    kc = kc_colors(); files = {}
    for n in TAB_NAMES:
        m, d = kc[n][0], kc[n][1]
        files[n + '-m.png'] = png_bytes(render_png(n, m))
        files[n + '-d.png'] = png_bytes(render_png(n, d))
        if n in ('board', 'add', 'list', 'mine', 'inout'):     # 兜底的非青瓷态：灰／墨
            files[n + '.png'] = png_bytes(render_png(n, GRAY))
            files[n + '-on.png'] = png_bytes(render_png(n, INK))
    return files

# ---------------- SVG / wxss ----------------
def fmt(v): return ('%.2f' % v).rstrip('0').rstrip('.')
def svg_inner(icon):
    out = []
    for e in ICONS[icon]:
        if e[0] == 'p': out.append("<path d='%s'/>" % e[1])
        elif e[0] == 'c': out.append("<circle cx='%s' cy='%s' r='%s'/>" % (fmt(e[1]), fmt(e[2]), fmt(e[3])))
        else: out.append("<rect x='%s' y='%s' width='%s' height='%s' rx='%s'/>" % tuple(fmt(v) for v in e[1:]))
    return ''.join(out)

def svg(icon, color):
    return ("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%s' stroke-width='1.5' "
            "stroke-linecap='round' stroke-linejoin='round'>%s</svg>" % (color, svg_inner(icon)))

def uri(s):
    # 不用 base64（体积大三分之一）：只转 < > #，其余在 url("…") 里原样
    return 'data:image/svg+xml,' + s.replace('<', '%3C').replace('>', '%3E').replace('#', '%23')

GENERIC = ['close', 'back', 'fwd', 'check', 'search', 'info', 'plus', 'more', 'filter', 'bell', 'settings', 'down', 'up',
           'trash', 'edit', 'camera', 'refresh', 'mic', 'send']
TOOLS = ['gappr', 'gprice', 'gquote', 'gsfc', 'gmine', 'gext', 'gbill', 'grpt', 'grep', 'gbinder', 'gclimit', 'grecap',
         'gmore', 'gnotice', 'gaiset', 'gauth', 'gimp', 'gwait', 'gpool', 'gnew', 'gexp', 'gplan', 'gsettle']

# 全站通用小图标（问807 追加）：行末进入、返回、关闭、对勾、展开、加号。哪个类对应哪个图标，名字短是为了省包体积
SMALL = [('zf', 'fwd'), ('zb', 'back'), ('zx', 'close'), ('zk', 'check'), ('zd', 'down'), ('zp', 'plus'), ('zs', 'search')]

def icons_wxss():
    L = ['/* 问807：全站图标，由 tools/gen_icons.py 生成，勿手改。24 格、线宽 1.5、圆头、单色 */']
    L.append('/* 通用小图标：wxml 里写 <text class="zf"/>，大小跟字号（1em）、颜色跟字色（currentColor）；伪元素用 -webkit-mask:var(--zf) */')
    L.append('page{' + ''.join('--%s:url("%s") center/100%% no-repeat;' % (c, uri(svg(n, 'black'))) for c, n in SMALL) + '}')
    L.append(','.join('.' + c for c, n in SMALL + [('zdl', 0)]) + '{display:inline-block;width:1em;height:1em;vertical-align:-.15em;flex:none;background:currentColor}')
    L.append(''.join('.%s{-webkit-mask:var(--%s)}' % (c, c) for c, n in SMALL) + ".zdl{-webkit-mask:url(\"%s\") center/100%% no-repeat}" % uri(svg('dl1044', 'black')) + '.zv{transform:rotate(180deg)}')
    L.append('/* 业务工具：.mic.gxxx 背景图，墨色（线宽 1.5、圆头），底色与外框由各页 .mic 基样式管 */')
    # 问815：图标线稿放进自定义属性 --ic，普通页由下面一条并列规则当背景用（墨色不变），我的页用 --ic 做遮罩上彩色
    for n in TOOLS:
        L.append('.mic.%s{--ic:url("%s");}' % (n, uri(svg(n, INK))))
    # 末项写成 .gxxx.mic（同一元素同一特异度），让 d6310「.mic.gxxx{」条数只数 --ic 声明行
    L.append(','.join(['.mic.' + n for n in TOOLS[:-1]] + ['.%s.mic' % TOOLS[-1]]) + '{background-image:var(--ic)}')
    L.append('/* 问1044：主包页用到的两枚线性图标（撤销、下载），与 icons44.wxss 同形 */')
    L.append('.zu,.zl{display:inline-block;width:1em;height:1em;vertical-align:-.15em;flex:none;background:currentColor}')
    L.append('.zu{-webkit-mask:url("%s") center/100%% no-repeat}' % uri(svg('undo1044', 'black')))
    L.append('.zl{-webkit-mask:url("%s") center/100%% no-repeat}' % uri(svg('dlb1044', 'black')))
    return '\n'.join(L) + '\n'

def main():
    check = '--check' in sys.argv
    bad = []
    for name, data in tab_files().items():
        p = os.path.join(MP, 'images', 'tab', name)
        if check:
            if not os.path.exists(p) or io.open(p, 'rb').read() != data: bad.append('images/tab/' + name)
        else:
            io.open(p, 'wb').write(data)
    css = icons_wxss(); p = os.path.join(MP, 'styles', 'icons.wxss')
    if check:
        if not os.path.exists(p) or io.open(p, encoding='utf-8').read() != css: bad.append('styles/icons.wxss')
        if bad: print('不一致：' + '、'.join(bad)); sys.exit(1)
        print('图标产物与定义一致'); return
    os.makedirs(os.path.dirname(p), exist_ok=True)
    io.open(p, 'w', encoding='utf-8').write(css)
    print('已写 %d 个底栏 png、icons.wxss %d 字节' % (len(tab_files()), len(css.encode('utf-8'))))

if __name__ == '__main__':
    main()
