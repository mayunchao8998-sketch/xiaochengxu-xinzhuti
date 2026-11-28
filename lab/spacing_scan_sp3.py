# -*- coding: utf-8 -*-
# 苹果间距扫描（10-17 间距丁）：对给定页面目录下的 wxss 报
#  A 非 8rpx 倍数的 margin/padding/gap
#  B 页面根 .page 左右边距不是 32rpx
#  C 可点元素（wxml 里带 bindtap/catchtap 的 class）热区高 < 88rpx（::after 向外撑开的算达标）
#  D 底部 position:fixed 的条没让 env(safe-area-inset-bottom)
#  E 可点元素热区宽 < 88rpx（::after 左右向外撑开的算达标；宽取 width/min-width，否则 左右 padding＋2 个字）
#  F 同一行内相邻两个可点元素间距 < 16rpx（父 gap＋两侧 margin，::after 撑开不算间距）
# 用法：python3 lab/spacing_scan.py [--json] [页面目录...]   例外表在 lab/spacing_exceptions.json
import re, os, sys, json
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PG = os.path.join(ROOT, 'miniprogram', 'pages')
DEFAULT = ['opsfix', 'aioutcome', 'aiexam', 'aistats', 'aiprio', 'remindcfg', 'aitrade']
def rd(p): return open(p, encoding='utf-8', errors='ignore').read()
def rules(w):
    w = re.sub(r'/\*.*?\*/', '', w, flags=re.S)
    out = []
    for m in re.finditer(r'([^{}@;]+?)\{([^{}]*)\}', w):
        sel = ' '.join(m.group(1).split())
        decl = {}
        for d in m.group(2).split(';'):
            if ':' in d:
                k, v = d.split(':', 1); decl[k.strip()] = v.strip()
        out.append((sel, decl))
    return out
# 问113-H：字号改引 var(--fs-*)，按 app.wxss 的 token 值等价换算成 rpx 再量（换不出数的 var 仍不计）
import os as _os
_APP = os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..', 'miniprogram', 'app.wxss')
FS_TOK = dict(re.findall(r'(--fs-[\w]+):\s*([\d.]+rpx)', open(_APP, encoding='utf-8', errors='ignore').read()))
def rpxs(v):
    v = re.sub(r'var\((--fs-[\w]+)\)', lambda m: FS_TOK.get(m.group(1), m.group(0)), v)
    return [float(x) for x in re.findall(r'(-?[\d.]+)rpx', v)]
def first(v):
    r = rpxs(v); return r[0] if r else None
def expand(prop, v):
    """返回 [(方向,值rpx)]，值 None 表示非 rpx"""
    v = re.sub(r'calc\(.*?\)\)?', lambda m: m.group(0), v)
    if 'calc(' in v:
        return [('calc', x) for x in rpxs(v)]
    parts = v.split()
    def n(p):
        m = re.fullmatch(r'(-?[\d.]+)rpx', p)
        if m: return float(m.group(1))
        if re.fullmatch(r'-?0', p): return 0.0
        return None
    vals = [n(p) for p in parts]
    if prop in ('margin', 'padding'):
        if len(vals) == 1: vals = vals * 4
        elif len(vals) == 2: vals = [vals[0], vals[1], vals[0], vals[1]]
        elif len(vals) == 3: vals = [vals[0], vals[1], vals[2], vals[1]]
        return list(zip(('上', '右', '下', '左'), vals[:4]))
    return [('', x) for x in vals]
GAPS = ('margin', 'padding', 'gap', 'row-gap', 'column-gap')
def side_prop(p): return p in GAPS or re.fullmatch(r'(margin|padding)-(top|right|bottom|left)', p)
# 问983／问1044 起：.sxb（关闭钮 88×88）、.gcap-b（胶囊按钮 高 88、最小宽 88）的热区由 app.wxss 统一给；
# 页内 wxss 没写高宽但元素本身或其紧邻子节点就是这两类时，按 app.wxss 实值（须 ≥ 88）计，不再误报。取值读 app.wxss，令牌一旦改小，豁免立刻失效。
def app88():
    t = rd(os.path.join(ROOT, 'miniprogram', 'app.wxss')); ok = {}
    for sel, dc in rules(t):
        for part in sel.split(','):
            part = part.strip()
            if part in ('.sxb', '.gcap-b'):
                h = first(dc.get('height', '')); w = first(dc.get('width', '') or dc.get('min-width', ''))
                if h is not None and w is not None: ok[part[1:]] = (h, w)
    return {k for k, (h, w) in ok.items() if h >= 88 and w >= 88}
A88 = app88()
def k88_classes(wxml_text):
    out = set()
    for m in re.finditer(r'<[a-zA-Z-]+\b[^>]*>', wxml_text, re.S):
        tag = m.group(0)
        if not re.search(r'(bind|catch):?(tap|longpress)', tag): continue
        c = re.search(r'\bclass="([^"]*)"', tag)
        if not c: continue
        names = [x for y in re.split(r'\{\{[^}]*\}\}', c.group(1)) for x in y.split()]
        nxt = wxml_text[m.end():m.end() + 160]
        inner = re.match(r'\s*(?:<view class="gcap[^"]*">\s*)?<view class="[^"]*\bgcap-b\b', nxt)
        if (A88 & set(names)) or ('gcap-b' in A88 and inner):
            out.update(x for x in names if x not in ('gcap',))
    return out
def tappable(page_dir):
    cls = set()
    for f in os.listdir(page_dir):
        if f.endswith('.wxml'):
            t = rd(os.path.join(page_dir, f))
            for m in re.finditer(r'<[a-zA-Z-]+\b[^>]*>', t, re.S):
                tag = m.group(0)
                if re.search(r'\b(bind|catch)(:)?(tap|longpress)\b', tag) or re.search(r'bindtap|catchtap', tag):
                    c = re.search(r'\bclass="([^"]*)"', tag)
                    if c:
                        for x in re.split(r'\{\{[^}]*\}\}', c.group(1)):
                            for y in x.split(): cls.add(y)
    return cls
def sibling_taps(t, tapc):
    # 极简 wxml 树：返回 [(父第一个 class, [相邻可点子元素 class 列表])]，只收紧挨着的可点兄弟
    t = re.sub(r'<!--.*?-->', '', t, flags=re.S)
    out = []; stack = [[None, []]]
    for m in re.finditer(r'<(/?)([a-zA-Z][\w-]*)\b([^>]*?)(/?)>', t, re.S):
        close, tag, attr, selfc = m.groups()
        if close:
            if len(stack) > 1:
                node = stack.pop()
                grp = []
                for k in node[1]:
                    if k is None:
                        if len(grp) >= 2: out.append((node[0], grp))
                        grp = []
                    else: grp.append(k)
                if len(grp) >= 2: out.append((node[0], grp))
            continue
        c = re.search(r'\bclass="([^"]*)"', attr)
        cl = [x for x in re.split(r'\{\{[^}]*\}\}', c.group(1)) for x in x.split()] if c else []
        tapcls = None
        if re.search(r'(bind|catch):?(tap|longpress)', attr):
            tapcls = next((x for x in cl if x in tapc), cl[0] if cl else None)
        if re.search(r'wx:(else|elif)', attr) and stack[-1][1]: stack[-1][1].append(None)
        stack[-1][1].append(tapcls)
        if tag == 'block' or tag in ('input', 'image', 'icon', 'progress', 'slider', 'switch', 'checkbox', 'radio') or selfc:
            # block 不产生层级；叶子不入栈
            if tag == 'block': stack.append([stack[-1][0], []]) if False else None
            if tapcls and re.search(r'wx:for', attr): stack[-1][1].append(tapcls)
            continue
        if tapcls and re.search(r'wx:for', attr): stack[-1][1].append(tapcls)
        stack.append([cl[0] if cl else None, []])
    return out
def scan(dirs):
    exc = {}
    ep = os.path.join(ROOT, 'lab', 'spacing_exceptions.json')
    if os.path.exists(ep): exc = json.load(open(ep, encoding='utf-8'))
    res = {'A': [], 'B': [], 'C': [], 'D': [], 'E': [], 'F': []}
    for d in dirs:
        base = os.path.join(PG, d)
        subs = [base] if os.path.exists(os.path.join(base, 'index.wxss')) or any(f.endswith('.wxss') for f in os.listdir(base)) else []
        subs += [os.path.join(base, s) for s in os.listdir(base) if os.path.isdir(os.path.join(base, s))]
        for sd in subs:
            tap = tappable(sd) if os.path.isdir(sd) else set()
            # opsfix 之类一个目录多个页：wxml/wxss 同名
            for f in sorted(os.listdir(sd)):
                if not f.endswith('.wxss'): continue
                fp = os.path.join(sd, f); rel = os.path.relpath(fp, PG)
                stem = f[:-5]
                wx = os.path.join(sd, stem + '.wxml')
                tapc = set(); tagof = {}; k88 = set()
                if os.path.exists(wx):
                    t = rd(wx); k88 = k88_classes(t)
                    for m in re.finditer(r'<[a-zA-Z-]+\b[^>]*>', t, re.S):
                        tag = m.group(0)
                        if re.search(r'(bind|catch):?(tap|longpress)', tag):
                            c = re.search(r'\bclass="([^"]*)"', tag)
                            if c:
                                for x in re.split(r'\{\{[^}]*\}\}', c.group(1)):
                                    tapc.update(x.split())
                                    for y in x.split(): tagof.setdefault(y, set()).add(re.match(r'<([\w-]+)', tag).group(1))
                rs = rules(rd(fp))
                after = set(); after_w = {}
                for sel, dc in rs:
                    mm = re.search(r'\.([\w-]+)(?:\.[\w-]+)*::?after$', sel)
                    if mm and any(k in dc and (first(dc[k]) or 0) < 0 for k in ('top', 'bottom')):
                        after.add(mm.group(1))
                    if mm:
                        lw = max([-(first(dc[k]) or 0) for k in ('left', 'right') if k in dc] or [0])
                        after_w[mm.group(1)] = max(after_w.get(mm.group(1), 0), lw)
                for sel, dc in rs:
                    for p, v in dc.items():
                        if side_prop(p):
                            for dr, x in expand(p, v):
                                if x is None or x == 0: continue
                                if abs(x) % 8 != 0:
                                    res['A'].append((rel, sel, p, v, x))
                                    break
                    # B
                    if re.search(r'(^|[\s,])\.page$', sel) or sel == '.page':
                        pv = dc.get('padding'); l = r = None
                        if pv:
                            pv2 = re.sub(r'calc\((?:[^()]|\([^()]*\))*\)', '0', pv)
                            e = dict(expand('padding', pv2))
                            l, r = e.get('左'), e.get('右')
                        if 'padding-left' in dc: l = first(dc['padding-left'])
                        if 'padding-right' in dc: r = first(dc['padding-right'])
                        if (pv or 'padding-left' in dc or 'padding-right' in dc) and (l != 32 or r != 32):
                            res['B'].append((rel, sel, 'padding', pv, (l, r)))
                    # D
                    if dc.get('position') == 'fixed' and ('bottom' in dc or 'padding-bottom' in dc) and not ('top' in dc and first(dc['top']) in (0, None) and dc['top'].strip() in ('0', '0rpx')):
                        txt = dc.get('bottom', '') + dc.get('padding-bottom', '') + dc.get('padding', '')
                        if 'safe-area-inset-bottom' not in txt:
                            res['D'].append((rel, sel, 'bottom', txt, None))
                # C 在循环外按类合并
                merged = {}
                for sel, dc in rs:
                    for part in sel.split(','):
                        part = part.strip()
                        last = part.split(' ')[-1]
                        if ':' in last or '+' in part or '>' in part or '~' in part: continue
                        cl = re.findall(r'\.([\w-]+)', last)
                        if not cl or not re.fullmatch(r'(\.[\w-]+)+', last): continue
                        if cl[0] in tapc:
                            merged.setdefault(cl[0], {}).update(dc)
                for c, dc in merged.items():
                    if c in after or c in k88 or dc.get('position') in ('fixed',): continue
                    h = None
                    for k in ('height', 'min-height'):
                        if k in dc and first(dc[k]) is not None: h = max(h or 0, first(dc[k]))
                    if h is None:
                        pt = pb = 0
                        if 'padding' in dc:
                            e = dict(expand('padding', dc['padding']))
                            pt, pb = e.get('上') or 0, e.get('下') or 0
                        pt = first(dc['padding-top']) if 'padding-top' in dc else pt
                        pb = first(dc['padding-bottom']) if 'padding-bottom' in dc else pb
                        fs = first(dc.get('font-size', '')) or 28
                        lh = dc.get('line-height', '')
                        lhv = first(lh) if 'rpx' in lh else (float(lh) * fs if re.fullmatch(r'[\d.]+', lh or '') else fs * 1.35)
                        h = pt + pb + lhv
                    if h < 88:
                        res['C'].append((rel, '.' + c, 'height', '', round(h, 1)))
                # E 热区宽
                for c, dc in merged.items():
                    if dc.get('position') in ('fixed',) or c in k88: continue
                    fl = dc.get('flex', '')
                    if re.match(r'\s*[1-9]', fl) or 'flex-grow' in dc or '%' in dc.get('width', '') or dc.get('width', '').strip() in ('auto', '') and dc.get('display', '') in ('block', 'flex') and 'inline' not in dc.get('display', '') and False: continue
                    if '%' in dc.get('width', '') or 'vw' in dc.get('width', ''): continue
                    # view 默认块级，无 width、无 flex-shrink:0、非 inline 的，占满父宽，不算窄
                    if tagof.get(c) == {'view'} and 'width' not in dc and 'min-width' not in dc and 'flex-shrink' not in dc and 'inline' not in dc.get('display', '') and not re.search(r'margin-left|margin-right', ' '.join(dc)): continue
                    w = None
                    for k in ('width', 'min-width'):
                        if k in dc and first(dc[k]) is not None: w = max(w or 0, first(dc[k]))
                    if w is None:
                        pl = pr = 0
                        if 'padding' in dc:
                            e = dict(expand('padding', dc['padding'])); pl, pr = e.get('左') or 0, e.get('右') or 0
                        if 'padding-left' in dc: pl = first(dc['padding-left']) or 0
                        if 'padding-right' in dc: pr = first(dc['padding-right']) or 0
                        fs = first(dc.get('font-size', '')) or 28
                        w = pl + pr + 2 * fs
                        if dc.get('display', '') in ('block', 'flex') and not any(k in dc for k in ('padding', 'padding-left')): continue
                    w += 2 * after_w.get(c, 0)
                    if w < 88:
                        res['E'].append((rel, '.' + c, 'width', '', round(w, 1)))
                # F 相邻可点元素间距
                if os.path.exists(wx):
                    mg = {}
                    for sel, dc in rs:
                        for part in sel.split(','):
                            last = part.strip()
                            if re.fullmatch(r'(\.[\w-]+)+\s*\+\s*(\.[\w-]+)+', last): last = re.split(r'\s*\+\s*', last)[-1]
                            if re.fullmatch(r'(\.[\w-]+)+', last):
                                mg.setdefault(re.findall(r'\.([\w-]+)', last)[0], {}).update(dc)
                    def mval(dc, side):
                        v = None
                        if 'margin' in dc:
                            e = dict(expand('margin', dc['margin'])); v = e.get(side)
                        k = {'左': 'margin-left', '右': 'margin-right'}[side]
                        if k in dc: v = first(dc[k])
                        return v or 0
                    for par, kids in sibling_taps(rd(wx), tapc):
                        pd = mg.get(par, {})
                        if 'flex-direction' in pd and 'column' in pd['flex-direction']: continue
                        if pd.get('display', '').strip() not in ('flex', 'inline-flex'): continue
                        g = first(pd.get('column-gap', pd.get('gap', ''))) or 0
                        for a, b in zip(kids, kids[1:]):
                            sep = g + mval(mg.get(a, {}), '右') + mval(mg.get(b, {}), '左')
                            if pd.get('justify-content', '').strip() in ('space-between', 'space-around', 'space-evenly'): continue
                            if sep < 16:
                                res['F'].append((rel, '.%s+.%s' % (a, b), 'sep', '', sep))
    # 例外
    for k in res:
        res[k] = [r for r in res[k] if '%s|%s|%s' % (k, r[0], r[1]) not in exc]
    return res
if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--')] or DEFAULT
    r = scan(a)
    if '--json' in sys.argv:
        print(json.dumps({k: len(v) for k, v in r.items()})); sys.exit(0)
    for k, v in r.items():
        print('== %s %d' % (k, len(v)))
        for x in v: print('  ', x)
    print('TOTAL', sum(len(v) for v in r.values()))
