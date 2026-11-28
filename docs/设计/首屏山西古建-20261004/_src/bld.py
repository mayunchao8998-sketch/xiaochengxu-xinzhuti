# -*- coding: utf-8 -*-
# 五座山西古建的线稿：一座＝半边外轮廓（左半，顶→底）镜像成一条闭合外轮廓＋若干细线。单位＝viewBox 单位。
# 外轮廓粗 SW、细线 FW 由 gen 按「外轮廓≈4.4px、细线≈2.5px」换算后传入。
import urllib.parse as U
def mirror_path(nodes, cx):
    m = lambda x: 2*cx - x
    pts = []   # 每个节点: (type, ctrl or None, x, y)
    for n in nodes:
        if n[0] in 'ML': pts.append((n[0], None, n[1], n[2]))
        else: pts.append(('Q', (n[1], n[2]), n[3], n[4]))
    d = 'M%g,%g' % (pts[0][2], pts[0][3])
    for t, c, x, y in pts[1:]:
        d += ('L%g,%g' % (x, y)) if t == 'L' else ('Q%g,%g %g,%g' % (c[0], c[1], x, y))
    for i in range(len(pts) - 1, 0, -1):
        t, c, x, y = pts[i]
        px, py = pts[i-1][2], pts[i-1][3]
        d += ('L%g,%g' % (m(px), py)) if t == 'L' else ('Q%g,%g %g,%g' % (m(c[0]), c[1], m(px), py))
    return d + 'Z'
def crenels(x0, x1, ytop, w=6, gap=4, h=5):
    """从 x0 向左到 x1 的垛口（x0>x1），墙顶 ytop+h 为凹处、ytop 为垛顶；返回节点（含起点，起点在墙顶凹处）"""
    n = [('L', x0, ytop + h)]
    x = x0
    while x - gap > x1:
        n.append(('L', x - gap, ytop + h))   # 凹口
        n.append(('L', x - gap, ytop))
        xe = max(x - gap - w, x1)
        n.append(('L', xe, ytop))
        n.append(('L', xe, ytop + h))
        x = xe
    n.append(('L', x1, ytop + h))
    return n
def mir_lines(lines, cx):  # lines: [(x1,y1,x2,y2)] 只画左边的，镜像补右边
    out = []
    for a, b, c, d in lines:
        out.append((a, b, c, d)); out.append((2*cx - a, b, 2*cx - c, d))
    return out
def ln(l): return ''.join('<line x1="%g" y1="%g" x2="%g" y2="%g"/>' % t for t in l)

def shengmu():   # 晋祠圣母殿：重檐歇山，副阶周匝
    cx = 100
    nodes = [('M',100,16),('L',80,16),('L',77,8),('L',72,17),('Q',52,30,20,38),('L',26,46),('L',38,47),('L',38,62),
             ('Q',22,70,6,79),('L',2,74),('L',8,84),('L',24,86),('L',24,114),('L',16,114),('L',16,122),('L',10,122),('L',10,134)]
    fine = []
    fine += mir_lines([(52,25,100,25),(36,33,100,33)], cx)[::2]            # 上檐瓦垄横线
    fine += [(100-x, y, 100+x, y) for x, y in ((48,25),(66,32))]
    fine = [(52,25,148,25),(36,33,164,33),(30,40,170,40)]
    for x in range(44, 158, 8): fine.append((x,50,x,56))                     # 上檐斗拱
    fine += [(38,58,162,58)]
    for x in range(14, 188, 9): fine.append((x,89,x,94))                     # 副阶斗拱
    fine += [(22,94,178,94)]
    for x in range(30, 176, 14): fine.append((x,96,x,114))                   # 柱廊
    door = '<path d="M90,114 L90,100 L110,100 L110,114"/><line x1="100" y1="100" x2="100" y2="114"/>'
    base = [(16,114,184,114),(12,124,188,124),(30,48,170,48)]
    wins = ''.join('<rect x="%g" y="49" width="9" height="7"/>' % x for x in (52, 66, 124, 138))
    return dict(W=200, H=134, cx=cx, outline=mirror_path(nodes, cx), fine=ln(fine+base)+door+wins, text='')

def shilou():    # 平遥古城市楼：三层歇山楼阁立在城台上
    cx = 100
    nodes = [('M',100,14),('L',86,14),('L',83,8),('L',79,15),('Q',62,24,40,32),('L',36,27),('L',44,40),('L',54,42),('L',54,52),
             ('L',50,54),('Q',34,62,16,70),('L',12,65),('L',20,78),('L',32,80),('L',32,92),
             ('L',28,94),('Q',16,101,6,110),('L',2,105),('L',10,118),('L',20,120),('L',20,124),('L',12,124),('L',12,150)]
    fine = [(60,22,140,22),(48,30,152,30),(58,44,142,44),(40,64,160,64),(30,72,170,72),(34,82,166,82),(22,102,178,102),(16,112,184,112)]
    for x in range(58, 144, 7): fine.append((x,42,x,47))
    for x in range(38, 164, 8): fine.append((x,80,x,85))
    for x in range(18, 184, 9): fine.append((x,118,x,123))
    for x in (62,76,90,110,124,138): fine.append((x,47,x,52))
    for x in (46,62,78,122,138,154): fine.append((x,86,x,92))
    for x in range(30, 176, 14): fine.append((x,126,x,130))
    arch = '<path d="M80,150 L80,138 Q100,114 120,138 L120,150"/><path d="M12,134 L188,134"/>'
    for x in range(20, 80, 10): arch += '<line x1="%g" y1="134" x2="%g" y2="150"/>' % (x, x)
    for x in range(130, 190, 10): arch += '<line x1="%g" y1="134" x2="%g" y2="150"/>' % (x, x)
    return dict(W=200, H=150, cx=cx, outline=mirror_path(nodes, cx), fine=ln(fine)+arch, text='')

def qiaojia():   # 乔家大院：城堡式垛口外墙＋歇山门楼＋拱门
    cx = 100
    nodes = [('M',100,28),('L',82,28),('L',79,21),('L',75,29),('Q',62,38,44,48),('L',40,43),('L',48,57),('L',60,58),('L',60,76),('L',54,76)]
    nodes += crenels(54, 8, 80, w=7, gap=5, h=6)[0:1] + crenels(54, 8, 80, w=7, gap=5, h=6)[1:]
    nodes += [('L',8,134)]
    fine = [(54,36,146,36),(48,44,152,44),(70,64,130,64)]
    for x in range(56, 146, 8): fine.append((x,57,x,61))
    for y in (100,114,126): fine.append((8,y,192,y))
    door = '<path d="M80,134 L80,104 Q100,86 120,104 L120,134"/><path d="M86,134 L86,106 Q100,94 114,106 L114,134"/><line x1="100" y1="96" x2="100" y2="134"/>'
    plaque = '<rect x="78" y="64" width="44" height="14"/>'
    lan = ''
    for lx in (56, 144):
        lan += '<line x1="%g" y1="86" x2="%g" y2="91"/><ellipse cx="%g" cy="98" rx="4.5" ry="7"/><line x1="%g" y1="105" x2="%g" y2="109"/>' % (lx, lx, lx, lx, lx)
    text = '<text x="100" y="75" text-anchor="middle" font-size="9" font-family="PingFang SC,STKaiti,KaiTi,serif" font-weight="700" textLength="38" lengthAdjust="spacingAndGlyphs" fill="#4A463F" stroke="none">乔家大院</text>'
    steps = '<path d="M70,134 L70,138 L130,138 L130,134"/>'
    return dict(W=200, H=138, cx=cx, outline=mirror_path(nodes, cx), fine=ln(fine)+door+plaque+lan, text=text)

def foguang():   # 佛光寺东大殿：单檐庑殿，大出檐，七间
    cx = 100
    nodes = [('M',100,22),('L',70,22),('L',66,14),('L',62,23),('Q',36,34,10,50),('L',4,44),('L',12,60),('L',26,62),('L',26,64),('L',32,64),
             ('L',32,94),('L',20,94),('L',20,102),('L',14,102),('L',14,114)]
    fine = [(54,32,146,32),(38,42,162,42),(22,52,178,52)]
    for x in range(34, 168, 6): fine.append((x,64,x,72))                       # 大斗拱
    fine += [(32,72,168,72)]
    for x in range(36, 168, 16): fine.append((x,72,x,94))                      # 檐柱
    door = '<path d="M80,94 L80,76 L120,76 L120,94"/><line x1="90" y1="76" x2="90" y2="94"/><line x1="100" y1="76" x2="100" y2="94"/><line x1="110" y1="76" x2="110" y2="94"/>'
    wins = ''
    for x0 in (42, 58, 128, 144):
        wins += '<rect x="%g" y="78" width="10" height="9"/><line x1="%g" y1="80.5" x2="%g" y2="80.5"/><line x1="%g" y1="83" x2="%g" y2="83"/>' % (x0, x0, x0+10, x0, x0+10)
    base = [(20,94,180,94),(14,104,186,104)]
    return dict(W=200, H=114, cx=cx, outline=mirror_path(nodes, cx), fine=ln(fine+base)+door+wins, text='')

def heshan():    # 皇城相府河山楼：七层望楼，顶上小亭，垛口翼墙
    cx = 100
    nodes = [('M',100,12),('L',88,12),('L',86,6),('L',83,13),('Q',76,17,66,22),('L',62,18),('L',68,29),('L',72,30),('L',72,36)]
    nodes += crenels(72, 56, 36, w=5, gap=4, h=5)
    nodes += [('L',56,42),('L',56,100),('L',48,100)]
    nodes += crenels(48, 10, 104, w=7, gap=5, h=6)
    nodes += [('L',10,160)]
    fine = [(72,20,128,20),(66,27,134,27)]
    for y in (50, 64, 78, 92):
        for x in (66, 80, 92, 108, 120, 134):
            pass
    wins = ''
    for y in (50, 64, 78, 92):
        for x in (64, 76, 88, 100, 112, 124):
            wins += '<rect x="%g" y="%g" width="6" height="8"/>' % (x, y)
    for y in (56, 70, 84, 98): fine.append((56,y,144,y))
    for y in range(120, 156, 12): fine.append((10,y,190,y))
    arch = '<path d="M82,160 L82,130 Q100,110 118,130 L118,160"/><path d="M88,160 L88,132 Q100,120 112,132 L112,160"/>'
    fine += [(72,34,128,34)]
    return dict(W=200, H=160, cx=cx, outline=mirror_path(nodes, cx), fine=ln(fine)+wins+arch, text='')

CAMEL = 'M4,11 C4,8 6,6 8,8 C9,9 10,9 11,8 C12,6 15,6 16,9 C17,11 19,11 20,10 L22,6 C22,4 23,3 25,3 L28,4 L28,6 L25,6 L23,11 C23,13 22,14 21,15 L21,23 L19,23 L18,15 L10,15 L9,23 L7,23 L6,16 L5,23 L3,23 L4,15 Z'
BLD = dict(qj=('乔家大院', qiaojia), pj=('平遥古城·市楼', shilou), js=('晋祠·圣母殿', shengmu), fg=('佛光寺·东大殿', foguang), hs=('皇城相府·河山楼', heshan))
