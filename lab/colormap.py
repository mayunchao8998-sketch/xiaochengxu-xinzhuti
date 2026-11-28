#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""问113-F1：非冻结 wxss 里 color:/border*: 的 hex／rgb 字面值 → var(--…)。
background* 一个字不动。用法：cd miniprogram && python3 ../lab/colormap.py [--apply]
不带 --apply 只出映射表。冻结排除表与 lab/chk_color.js 同一份。"""
import io, os, re, sys, json, collections
FZ = ['pages/wxtask', 'pages/stock/', 'pages/customer/', 'components/pg-spot', 'pages/unitstock/', 'millstock',
      'pages/aiask/', 'components/nodecard/', 'pages/detail/docchain/', 'custom-tab-bar/', 'pages/register/', 'pages/market/', 'spot', 'uploadWarehouseBill', 'uploadWenxiBill', 'utils/role.js', 'components/brandload/', 'components/emptydraw/', 'components/oksign/', 'components/opening/', 'components/sheet/', 'components/fade-blur/', 'components/ai-confirm/', 'components/ai-rig/', 'images/ai-rig/']
PROP = re.compile(r'(?<![-\w])(color|border(?:-[a-z]+)*)(\s*:\s*)([^;}]*)')
LIT = re.compile(r'#[0-9a-fA-F]{3,8}\b|rgba?\((?!\s*var\()[^)]*\)')

def srgb(h): return tuple(int(h[i:i+2], 16) for i in (1, 3, 5))
def lab(c):
    def f(v):
        v /= 255.0; return ((v + .055) / 1.055) ** 2.4 if v > .04045 else v / 12.92
    r, g, b = map(f, c)
    x = (r * .4124 + g * .3576 + b * .1805) / .95047; y = r * .2126 + g * .7152 + b * .0722; z = (r * .0193 + g * .1192 + b * .9505) / 1.08883
    g_ = lambda t: t ** (1 / 3.) if t > .008856 else 7.787 * t + 16 / 116.
    return (116 * g_(y) - 16, 500 * (g_(x) - g_(y)), 200 * (g_(y) - g_(z)))
def de(a, b): return sum((p - q) ** 2 for p, q in zip(lab(a), lab(b))) ** .5
def over_white(c, a): return tuple(round(255 * (1 - a) + v * a) for v in c)

# 不透明候选：(变量名, rgb, 偏好罚分)。罚分让新阶在并列时胜出，精确命中的旧变量（距离 0）仍然优先。
OPQ = {}
for n, h in [('sand-1', '#fdfdfc'), ('sand-2', '#f9f9f8'), ('sand-3', '#f1f0ef'), ('sand-4', '#e9e8e6'), ('sand-5', '#e2e1de'), ('sand-6', '#dad9d6'),
             ('sand-7', '#cfceca'), ('sand-8', '#bcbbb5'), ('sand-9', '#8d8d86'), ('sand-10', '#82827c'), ('sand-11', '#63635e'), ('sand-12', '#21201c'),
             ('cel-1', '#FAFEFE'), ('cel-2', '#F4FAFB'), ('cel-3', '#E3F6F7'), ('cel-4', '#D1F1F1'), ('cel-5', '#BEE7E8'), ('cel-6', '#A9DADC'),
             ('cel-7', '#8EC9CB'), ('cel-8', '#5CAAAC'), ('cel-9', '#429296'), ('cel-10', '#307578'), ('cel-11', '#1F5A5C'), ('cel-12', '#1F3738'),
             ('red-9', '#e5484d'), ('red-11', '#ce2c31'), ('amber-11', '#ab6400'), ('grn-11', '#2a7e3b'),
             ('red-6', '#fdbdbe'), ('red-7', '#f4a9aa'), ('red-8', '#eb8e90'), ('amber-6', '#f3d673'), ('amber-7', '#e9c162'), ('amber-8', '#e2a336')]:
    OPQ[n] = (srgb(h), 0)
for n, h in [('ink', '#1F1E1D'), ('numink', '#2A251C'), ('ink2', '#3D3A35'), ('gray', '#766F65'), ('gray2', '#8C867C'), ('faint', '#C4BDB2'),
             ('line', '#EBE6DD'), ('border', '#E3DED3'), ('in', '#436E4D'), ('out', '#BC5A36'), ('direct', '#516180'), ('red', '#B24A38'),
             ('warnfg', '#96601F'), ('ondark', '#FDFBF7')]:
    OPQ[n] = (srgb(h), 1.5)
# 半透明候选：按「叠在白底上的合成色」找最近阶。Radix whiteA／sandA／自定义青瓷 A 阶。
WA = {1: .05, 2: .1, 3: .15, 4: .2, 5: .3, 6: .4, 7: .5, 8: .6, 9: .7, 10: .8, 11: .9, 12: .95}
SA = {1: (85, 85, 0, .012), 2: (37, 37, 0, .027), 3: (32, 16, 0, .063), 4: (31, 21, 0, .098), 5: (31, 24, 0, .129), 6: (25, 19, 0, .161),
      7: (25, 20, 0, .208), 8: (25, 21, 1, .29), 9: (15, 15, 0, .475), 10: (12, 12, 0, .514), 11: (8, 8, 0, .631), 12: (6, 5, 0, .89)}
CA = {3: (25, 181, 189, .122), 4: (25, 185, 185, .2), 5: (22, 169, 172, .278), 6: (22, 155, 160, .369), 7: (23, 144, 148, .486), 8: (13, 129, 132, .675)}
RA = {}
ALP = {}
for k, a in WA.items(): ALP['white-a%d' % k] = ((255, 255, 255), a)
for k, (r, g, b, a) in SA.items():
    if k >= 3: ALP['sand-a%d' % k] = ((r, g, b), a)
for k, (r, g, b, a) in CA.items(): ALP['cel-a%d' % k] = ((r, g, b), a)

def parse(x):
    if x[0] == '#':
        h = x[1:]
        if len(h) in (3, 4): h = ''.join(c * 2 for c in h)
        a = int(h[6:8], 16) / 255. if len(h) == 8 else 1.0
        return tuple(int(h[i:i+2], 16) for i in (0, 2, 4)), a
    n = [float(v) for v in re.findall(r'[\d.]+', x)]
    return tuple(int(round(v)) for v in n[:3]), (n[3] if len(n) > 3 else 1.0)

import colorsys
def family(rgb):
    mx, mn = max(rgb), min(rgb)
    if mx - mn < 18: return 'n'
    h = colorsys.rgb_to_hls(*(v / 255. for v in rgb))[0] * 360
    if 20 <= h < 70 and mx - mn < 40: return 'n'   # 暖灰（#8a8178 一类）仍算中性
    if h >= 340 or h < 20: return 'r'
    if h < 70: return 'a'
    if h < 165: return 'g'
    if h < 205: return 't'
    return 'b'
NEU = [k for k in OPQ if k.startswith('sand') or k in ('ink', 'numink', 'ink2', 'gray', 'gray2', 'faint', 'line', 'border', 'ondark')]
CELS = [k for k in OPQ if k.startswith('cel')]
FAMC = {'n': NEU, 'r': ['red-9', 'red-11', 'red', 'red-6', 'red-7', 'red-8', 'out'], 'a': ['amber-11', 'warnfg', 'amber-6', 'amber-7', 'amber-8', 'out'],
        'g': ['grn-11', 'in'], 't': CELS + ['direct'], 'b': ['direct'] + CELS + NEU}
RA = {3: (243, 0, 13, .078), 4: (255, 0, 8, .141), 5: (255, 0, 6, .196), 6: (248, 0, 4, .259), 7: (223, 0, 3, .337), 8: (210, 0, 5, .443)}
AA = {3: (255, 222, 0, .24), 4: (255, 212, 0, .39), 5: (248, 207, 0, .533), 6: (234, 181, 0, .549), 7: (220, 155, 0, .616), 8: (218, 138, 0, .788)}
for k, v in RA.items(): ALP['red-a%d' % k] = (v[:3], v[3])
for k, v in AA.items(): ALP['amber-a%d' % k] = (v[:3], v[3])
FAMA = {'n': ('sand',), 'r': ('red', 'sand'), 'a': ('amber', 'sand'), 'g': ('cel', 'sand'), 't': ('cel',), 'b': ('cel', 'sand')}
def pick(x):
    rgb, a = parse(x)
    fam = family(rgb)
    if a >= .995:
        names = list(FAMC[fam])
        if fam == 'g' and sum(rgb) / 3 > 150: names += CELS   # 浅绿描边落青瓷浅阶
        if fam != 'n' and sum(rgb) / 3 < 90: names += NEU   # 深色暗字：色相家族里没有同深度的阶时，可落到深中性
        best = min(names, key=lambda n: de(rgb, OPQ[n][0]) + OPQ[n][1])
        return 'var(--%s)' % best, de(rgb, OPQ[best][0]), best
    if min(rgb) >= 240:
        best = min((k for k in ALP if k.startswith('white')), key=lambda k: abs(ALP[k][1] - a))
        return 'var(--%s)' % best, abs(ALP[best][1] - a) * 100, best
    target = over_white(rgb, a)
    pre = FAMA[fam]
    cand = {k: v for k, v in ALP.items() if any(k.startswith(q + '-a') for q in pre)}
    best = min(cand, key=lambda k: de(target, over_white(*cand[k])))
    return 'var(--%s)' % best, de(target, over_white(*cand[best])), best

def files(root='.'):
    out = []
    for r, d, f in os.walk(root):
        for x in f:
            if x.endswith('.wxss'):
                p = os.path.relpath(os.path.join(r, x), root)
                if not any(z in p for z in FZ): out.append(p)
    return sorted(out)

def conv(t, tab):
    res = []; last = 0
    spans = [m.span() for m in re.finditer(r'/\*.*?\*/', t, re.S)]
    def incom(i): return any(s <= i < e for s, e in spans)
    for m in PROP.finditer(t):
        if incom(m.start()): continue
        sel = t[:m.start()].rsplit('}', 1)[-1].rsplit('{', 1)[0]
        if '.mic.g' in sel: continue   # 图标各自的识别色（.lite 同色细边），不换成中性 token
        v = m.group(3)
        if not LIT.search(v): continue
        nv = LIT.sub(lambda lm: lm.group(0) if re.search(r'var\(--[\w-]+,\s*$', v[:lm.start()]) else tab(lm.group(0)), v)
        res.append(t[last:m.start(3)]); res.append(nv); last = m.end(3)
    res.append(t[last:]); return ''.join(res)

if __name__ == '__main__':
    apply = '--apply' in sys.argv
    cnt = collections.Counter(); info = {}; used = set(); per = collections.Counter()
    def tab(x):
        v, d, n = pick(x); key = re.sub(r'\s+', '', x).lower()
        cnt[(key, v)] += 1; info[(key, v)] = d; used.add(n); return v
    for p in files():
        t = io.open(p, encoding='utf-8').read(); n = conv(t, tab)
        if n != t:
            per[p] += 1
            if apply: io.open(p, 'w', encoding='utf-8', newline='').write(n)
    print('文件', len(per), '映射条目', len(cnt), '处', sum(cnt.values()))
    json.dump({'rows': [[k, v, c, round(info[(k, v)], 1)] for (k, v), c in cnt.most_common()], 'used': sorted(used)},
              io.open(os.environ.get('MAPOUT', '/dev/null'), 'w', encoding='utf-8'), ensure_ascii=False)
