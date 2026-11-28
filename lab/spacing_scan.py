# -*- coding: utf-8 -*-
# 间距扫描（10-17 全站按苹果间距）：非 8rpx 倍数的 margin/padding/gap、.page 左右边距、可点热区、底部固定条安全区。
# 用法：python3 lab/spacing_scan.py [--json] [--scope sp1]  退出码 0＝例外表之外零违规
import re, os, sys, json
ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'miniprogram')
SKIP_PAGES = ('pages/wxtask/', 'pages/millstock/')
# 代理 sp1 范围；AI页代理的组件不扫
SCOPE_PAGES = ['welcome','stock','add','list','settle','mine','customer','myplan','plan','planapprove','planexport','salesplan']
AI_COMPS = {'ai-card','ai-confirm','ai-entry','ai-note','ai-rig','ai-status','ai-tag','todaycard','remind-strip'}
def files(scope):
    out = ['app.wxss', 'custom-tab-bar/index.wxss']
    if scope == 'all':
        for r, d, f in os.walk(ROOT):
            for x in f:
                if x.endswith('.wxss'):
                    p = os.path.relpath(os.path.join(r, x), ROOT)
                    if p not in out and not p.startswith(SKIP_PAGES): out.append(p)
        return sorted(out)
    # 问1081-44：页壳化后个别页（如 planapprove，问1009／1010）样式已归 components/pg-approve，页内无 wxss；该组件在下面的 components 循环里照扫，这里只跳过不存在的壳页
    out += ['pages/%s/index.wxss' % p for p in SCOPE_PAGES if os.path.exists(os.path.join(ROOT, 'pages/%s/index.wxss' % p))]
    for c in sorted(os.listdir(os.path.join(ROOT, 'components'))):
        if c in AI_COMPS: continue
        p = 'components/%s/index.wxss' % c
        if os.path.exists(os.path.join(ROOT, p)): out.append(p)
    # 问583：proxysheet 随问576（37adb9371）从 components 挪进 add-tool 分包，sp1 范围跟着搬过去照扫（只多扫、不少扫）
    for p in ['pages/add-tool/sheets/proxysheet/index.wxss']:
        if p not in out and os.path.exists(os.path.join(ROOT, p)): out.append(p)
    return out
def rd(p): return open(os.path.join(ROOT, p), encoding='utf-8').read()
CM = re.compile(r'/\*.*?\*/', re.S)
RULE = re.compile(r'([^{}@;]+?)\{([^{}]*)\}')
def rules(p):
    t = CM.sub(lambda m: re.sub(r'[^\n]', ' ', m.group(0)), rd(p))
    for m in RULE.finditer(t):
        ln = t.count('\n', 0, m.start(2)) + 1
        yield m.group(1).strip(), m.group(2), ln
def decls(body):
    for d in body.split(';'):
        if ':' in d:
            k, v = d.split(':', 1); yield k.strip(), v.strip()
SP = re.compile(r'^(margin|padding)(-(top|right|bottom|left))?$|^(gap|row-gap|column-gap)$')
def num(v): return [float(x) for x in re.findall(r'(-?[\d.]+)rpx', v)]
def off(v): return [n for n in num(v) if n != 0 and abs(n) % 8 != 0]
def toks(v):
    out=[];cur='';d=0
    for ch in v:
        if ch=='(': d+=1
        if ch==')': d-=1
        if ch.isspace() and d==0:
            if cur: out.append(cur);cur=''
        else: cur+=ch
    if cur: out.append(cur)
    return out
def sides(v):
    a = toks(v)
    if len(a) == 1: a = a * 4
    elif len(a) == 2: a = [a[0], a[1], a[0], a[1]]
    elif len(a) == 3: a = [a[0], a[1], a[2], a[1]]
    return a[:4]
def load_excepts():
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'spacing_excepts.json')
    return json.load(open(p, encoding='utf-8')) if os.path.exists(p) else {}
def tapclasses(p):
    # 同目录 wxml 里带 bindtap/catchtap 的元素的静态 class
    w = os.path.join(ROOT, p[:-5] + '.wxml')
    s = set()
    if os.path.exists(w):
        t = open(w, encoding='utf-8').read()
        for m in re.finditer(r'<[a-z-]+[^<>]*?(?:bind:?tap|catch:?tap|bindlongpress)=[^<>]*>', t, re.S):
            c = re.search(r'class="([^"]*)"', m.group(0))
            if c:
                for x in re.sub(r'\{\{.*?\}\}', ' ', c.group(1)).split(): s.add(x)
            for x in re.findall(r'\{\{[^}]*?[\'"]([\w -]+)[\'"][^}]*\}\}', m.group(0)):
                for y in x.split(): s.add(y)
    return s
SIDE_IX = {'top': 0, 'right': 1, 'bottom': 2, 'left': 3}
def side_vals(k, v):
    # 一条 margin／padding 声明落在哪几边、各是多少 rpx；带 calc／var 的当 0（不参与净值）
    base = k.split('-')[0]
    def n1(x):
        m = re.match(r'^(-?[\d.]+)rpx$', x)
        return float(m.group(1)) if m else 0.0
    if k in ('margin', 'padding'): return base, {i: n1(x) for i, x in enumerate(sides(v))}
    return base, {SIDE_IX[k.split('-')[1]]: n1(v)}
def net_sides(rs):
    # 热区补偿按公式判：同一选择器上，某边的 padding＋margin（负的 margin 把加大的内边距抵回去）净值是 8 的倍数，
    # 版面占位仍在 8rpx 网格上，奇数 rpx 只是点击区加大的补偿量，不算间距违规。没有负 margin 的边不享受这条。
    acc = {}
    for sel, body, ln in rs:
        for k, v in decls(body):
            if not SP.match(k) or k in ('gap', 'row-gap', 'column-gap'): continue
            kind, sv = side_vals(k, v.replace('!important', '').strip())
            a = acc.setdefault(sel, {'padding': [0.0] * 4, 'margin': [0.0] * 4})
            if k in ('margin', 'padding'): a[kind] = [sv[i] for i in range(4)]
            else:
                for i, n in sv.items(): a[kind][i] = n
    return acc
def compensated(acc, sel, k, v):
    if k in ('gap', 'row-gap', 'column-gap') or sel not in acc: return False
    kind, sv = side_vals(k, v.replace('!important', '').strip())
    a = acc[sel]; touched = [i for i, n in sv.items() if n != 0 and abs(n) % 8 != 0]
    if not touched: return False
    for i in touched:
        if a['margin'][i] >= 0 and kind == 'padding' and a['margin'][i] == 0: return False
        if min(a['margin'][i], 0) == 0 and min(a['padding'][i], 0) == 0: return False   # 这一边没有负 margin
        net = a['padding'][i] + a['margin'][i]
        if abs(net) % 8 > 0.05 and abs(net) % 8 < 7.95: return False
    return True
def scan(scope='sp1'):
    ex = load_excepts(); res = {'grid': [], 'pagelr': [], 'tap': [], 'safe': [], 'adj': []}
    FR = set(ex.get('frozen', []))
    for p in files(scope):
        if p in FR: continue
        tc = tapclasses(p) if p != 'app.wxss' else set()
        rs = list(rules(p)); acc = net_sides(rs)
        # ::after 扩热区
        afters = {x.replace('::after','').replace(':after','').strip() for s,b,l in rs if '::after' in s or ':after' in s for x in s.split(',')}
        for sel, body, ln in rs:
            if sel.startswith(('@', 'from', 'to')) or re.match(r'^[\d.%,\s]+$', sel): continue
            dd = dict(decls(body))
            for k, v in list(decls(body)):
                if SP.match(k) and off(v) and not compensated(acc, sel, k, v):
                    res['grid'].append((p, ln, sel, '%s:%s' % (k, v)))
            # .page 左右
            if re.search(r'(^|[\s,.])page\b', sel) and re.search(r'(^|,)\s*\.page\s*$', sel.split(',')[-1] if False else sel.split(',')[0]):
                pd = dd.get('padding')
                l = r = None
                if pd: s4 = sides(pd); r, l = s4[1], s4[3]
                if 'padding-left' in dd: l = dd['padding-left']
                if 'padding-right' in dd: r = dd['padding-right']
                for side in (l, r):
                    if side is not None and side not in ('32rpx',):
                        res['pagelr'].append((p, ln, sel, 'padding 左右 %s' % side)); break
            # 热区
            cls = re.findall(r'\.([A-Za-z_][\w-]*)\s*$', sel.split(',')[0].strip().split(':')[0] if False else sel.split(',')[0].strip())
            if cls and cls[0] in tc and ':' not in sel.split(',')[0].replace('::','') and '>' not in sel:
                def one(k):
                    n = num(dd.get(k, '')); return n[0] if n and 'calc' not in dd.get(k, '') else None
                h = one('height') or one('min-height'); w = one('width') or one('min-width')
                fs = one('font-size'); lh = one('line-height')
                pv = 0; ph = 0
                pad = dd.get('padding')
                if pad and 'calc' not in pad:
                    s4 = [num(x)[0] if num(x) else 0 for x in sides(pad)]; pv = s4[0] + s4[2]; ph = s4[1] + s4[3]
                if h is None and fs: h = (lh or fs * 1.35) + pv
                elif h is not None and one('height') is None and pv: h = max(h, 0)
                if w is None and ('inline' in dd.get('display', '') or 'absolute' in dd.get('position','')): pass
                ok_after = cls[0] in afters or sel.split(',')[0].strip() in afters
                if h is not None and h < 88 and not ok_after:
                    res['tap'].append((p, ln, sel, '高≈%g' % h))
                elif w is not None and w < 88 and (not ok_after or "inset:" in "" ):
                    res['tap'].append((p, ln, sel, '宽=%g' % w))
                for mk in ('margin-left', 'margin-right', 'margin-top', 'margin-bottom'):
                    mv = num(dd.get(mk, ''))
                    if mv and 0 < mv[0] < 16:
                        res['adj'].append((p, ln, sel, '%s:%g（相邻可点元素间距<16）' % (mk, mv[0])))
            # 底部固定条
            if dd.get('position') == 'fixed' and 'bottom' in dd and not ('top' in dd):
                allv = dd.get('bottom', '') + dd.get('padding-bottom', '') + dd.get('padding', '')
                if 'safe-area-inset-bottom' not in allv:
                    res['safe'].append((p, ln, sel, 'fixed bottom:%s' % dd['bottom']))
    for k in res:
        res[k] = [r for r in res[k] if '%s|%s|%s' % (r[0], r[2], r[3]) not in ex.get(k, [])]
    return res
if __name__ == '__main__':
    scope = 'all' if '--all' in sys.argv else 'sp1'
    res = scan(scope); tot = 0
    for k, name in (('grid','非8倍数 margin/padding/gap'),('pagelr','.page 左右边距非32'),('tap','可点热区<88'),('safe','底部固定条未让安全区'),('adj','相邻可点间距<16')):
        print('%s：%d' % (name, len(res[k]))); tot += len(res[k])
        if '-v' in sys.argv:
            for r in res[k]: print('   %s:%d %s { %s }' % r)
    print('合计 %d' % tot); sys.exit(1 if tot else 0)
