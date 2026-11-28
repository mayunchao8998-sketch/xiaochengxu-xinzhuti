# -*- coding: utf-8 -*-
# 间距扫描（10-17 全站按苹果间距）：只读，扫指定页面目录里的 wxss
# 四项：A 非 8rpx 倍数的 margin/padding/gap；B 页面左右边距不是 32rpx；C 可点元素热区 < 88rpx（启发式）；D 底部固定条没让安全区
# 例外表：lab/spacing_exceptions_sp2b.json（{"页面/文件:选择器:项": "原因"}）
# 用法：python3 lab/spacing_scan.py [--json] [页面目录...]
import re, os, sys, json
HERE = os.path.dirname(os.path.abspath(__file__))
PAGES = os.environ.get('SPACING_PAGES') or os.path.join(os.path.dirname(HERE), 'miniprogram', 'pages')
# add-tool / pickup-tool 的 wxss 是 lab/pgmod.py 从 pages/add、pages/plan 生成的，不在这里改，由那两页的负责人改源页后重跑 pgmod
SCOPE = ['losspending', 'ledgerdraft', 'unitstock', 'sfc', 'binder', 'notices', 'reqverify', 'report', 'agreement', 'vehicle', 'profit', 'request', 'search', 'monthtrial']
EXC_FILE = os.path.join(HERE, 'spacing_exceptions_sp2b.json')
def rd(p): return open(p, encoding='utf-8', errors='ignore').read()
CM = re.compile(r'/\*.*?\*/', re.S)
RULE = re.compile(r'([^{}@;]+?)\{([^{}]*)\}')
SP = re.compile(r'^(margin|padding)(-(top|right|bottom|left))?$|^(row-|column-)?gap$')
NUM = re.compile(r'(-?[\d.]+)rpx')
def decls(body):
    out = []
    for d in body.split(';'):
        if ':' in d:
            k, v = d.split(':', 1); out.append((k.strip(), v.strip()))
    return out
FS_TOK = {'--fs-1': '24rpx', '--fs-2': '28rpx', '--fs-3': '32rpx', '--fs-4': '40rpx', '--fs-num': '56rpx'}  # 问113-H：字号令牌按 app.wxss 定义的等值还原，不改判分
def first_rpx(v):
    v = re.sub(r'var\((--fs-[\w]+)\)', lambda m: FS_TOK.get(m.group(1), m.group(0)), v)
    m = NUM.search(v); return float(m.group(1)) if m else None
def sides(v):
    # 返回 [top,right,bottom,left] 的 rpx 数（非 rpx 项为 None）
    parts = re.findall(r'calc\((?:[^()]|\([^()]*\))*\)|\S+', v)
    vals = []
    for p in parts:
        m = re.fullmatch(r'(-?[\d.]+)rpx', p)
        vals.append(float(m.group(1)) if m else (0.0 if p == '0' else None))
    if len(vals) == 1: return vals * 4
    if len(vals) == 2: return [vals[0], vals[1], vals[0], vals[1]]
    if len(vals) == 3: return [vals[0], vals[1], vals[2], vals[1]]
    if len(vals) == 4: return vals
    return [None] * 4
def parse(path):
    txt = CM.sub('', rd(path)); rules = []
    for m in RULE.finditer(txt):
        sel = ' '.join(m.group(1).split())
        if sel.startswith('@') or not sel: continue
        rules.append((sel, decls(m.group(2))))
    return rules
TAGS = {}
def classes_tapped(page_dir, base):
    cs = set()
    for f in os.listdir(page_dir):
        if f.endswith('.wxml') and (os.path.splitext(f)[0] == base or True):
            for m in re.finditer(r'<(view|text|button|label|navigator|picker|image)\b([^>]*?)(?:/?>)', rd(os.path.join(page_dir, f)), re.S):
                a = m.group(2)
                if re.search(r'\b(bind|catch)(tap|longpress)\b|\bopen-type=|\bbindchange=', a):
                    c = re.search(r'class="([^"]*)"', a)
                    if c:
                        for x in re.findall(r'[A-Za-z_][\w-]*', re.sub(r'\{\{.*?\}\}', ' ', c.group(1))): cs.add(x); TAGS.setdefault(x, set()).add(m.group(1))
    return cs
def est_height(decl):
    d = dict(decl)
    h = None
    for k in ('height', 'min-height'):
        if k in d and first_rpx(d[k]) is not None: h = max(h or 0, first_rpx(d[k]))
    if h is not None: return h
    pt = pb = 0
    if 'padding' in d: s = sides(d['padding']); pt, pb = (s[0] or 0), (s[2] or 0)
    pt = first_rpx(d['padding-top']) if 'padding-top' in d and first_rpx(d['padding-top']) is not None else pt
    pb = first_rpx(d['padding-bottom']) if 'padding-bottom' in d and first_rpx(d['padding-bottom']) is not None else pb
    lh = None
    if 'line-height' in d:
        v = d['line-height']; lh = first_rpx(v)
        if lh is None and re.fullmatch(r'[\d.]+', v):
            fs = first_rpx(d.get('font-size', '')) or 28; lh = float(v) * fs
    if lh is None: lh = (first_rpx(d.get('font-size', '')) or 28) * 1.35
    return pt + pb + lh
def scan(scope):
    res = {'A': [], 'B': [], 'C': [], 'D': []}
    for p in scope:
        pd = os.path.join(PAGES, p)
        for r, ds, fs in os.walk(pd):
            for f in sorted(fs):
                if not f.endswith('.wxss'): continue
                fp = os.path.join(r, f); rel = os.path.relpath(fp, PAGES)
                rules = parse(fp)
                tapped = classes_tapped(r, os.path.splitext(f)[0])
                # 带 ::after / :before 撑热区的类
                ext = set()
                for sel, dl in rules:
                    mm = re.fullmatch(r'(.+?)(?:::after|:after|::before|:before)', sel.strip())
                    if mm and (any(k in ('top', 'bottom', 'left', 'right') and (first_rpx(v) or 0) < 0 for k, v in dl) or (any(k in ('height', 'min-height') and (first_rpx(v) or 0) >= 88 for k, v in dl) and any(k in ('width', 'min-width') and ((first_rpx(v) or 0) >= 88 or v.strip() == '100%') for k, v in dl))): ext.add(mm.group(1).strip()); ext.add(mm.group(1).strip().split(' ')[-1])
                for sel, dl in rules:
                    for k, v in dl:
                        if SP.match(k):
                            v2 = re.sub(r'calc\(.*?\)\)?', lambda m: m.group(0), v)
                            nums = [float(x) for x in NUM.findall(v)]
                            for n in nums:
                                if n != 0 and abs(n) % 8 != 0:
                                    res['A'].append((rel, sel, '%s:%s' % (k, v))); break
                    d = dict(dl)
                    if re.search(r'(^|[ ,])\.page(\.\w+)*$', sel.split(',')[0].strip()) or sel.strip() in ('.page',):
                        L = R = None
                        if 'padding' in d: s = sides(d['padding']); L, R = s[3], s[1]
                        if 'padding-left' in d: L = first_rpx(d['padding-left'])
                        if 'padding-right' in d: R = first_rpx(d['padding-right'])
                        if (L is not None and L != 32) or (R is not None and R != 32):
                            res['B'].append((rel, sel, 'padding:%s' % d.get('padding', '%s/%s' % (L, R))))
                    # D
                    if d.get('position') == 'fixed' and 'bottom' in d and 'safe-area-inset-bottom' not in ' '.join(v for k, v in dl) and 'sticky' not in d:
                        res['D'].append((rel, sel, 'bottom:%s' % d['bottom']))
                    # C
                    last = re.findall(r'\.([\w-]+)', sel.split(',')[-1].strip().split(' ')[-1]) if sel else []
                    cls = [c for c in last]
                    if cls and any(c in tapped for c in cls) and not (sel.split(',')[-1].strip() in ext or sel.split(',')[-1].strip().split(' ')[-1] in ext) and 'display' not in () :
                        sc = sel.split(',')[-1].strip()
                        if ':' in sc.split(' ')[-1] and not re.search(r':(active|hover)', sc): continue
                        if re.search(r'(::after|:after|::before|:before)', sc): continue
                        if d.get('display') == 'none' or d.get('position') in ('absolute',) and False: continue
                        if len(sc.split(' ')) > 1 and False: continue
                        h = est_height(dl)
                        wv = first_rpx(d.get('width', '')) if 'width' in d and d['width'].endswith('rpx') else None
                        wtot = None
                        if wv is not None:
                            pl = pr = 0
                            if 'padding' in d: s = sides(d['padding']); pl, pr = s[3] or 0, s[1] or 0
                            wtot = wv + pl + pr
                        def wide_ok():
                            if wtot is not None: return wtot >= 88
                            if 'min-width' in d and ((first_rpx(d['min-width']) or 0) >= 88 or d['min-width'].strip().endswith('%')): return True
                            if 'width' in d and d['width'].strip().endswith('%'): return True
                            txt = ' '.join(k + ':' + v for k, v in dl)
                            if re.search(r'flex\s*:\s*[1-9]|flex-grow\s*:\s*[1-9]', txt): return True
                            mb = re.search(r'flex\s*:\s*\d+\s+\d+\s+([\d.]+)rpx', txt)
                            if mb and float(mb.group(1)) >= 88: return True
                            dsp = d.get('display')
                            shrink = dsp in ('inline-block', 'inline-flex', 'inline') or (dsp is None and any(c in TAGS and TAGS[c] <= {'text'} for c in cls)) or 'flex-shrink:0' in txt.replace(' ', '') or re.search(r'flex\s*:\s*(none|0 0)', txt) or d.get('margin-left') == 'auto'
                            if not shrink: return True
                            pl = pr = 0
                            if 'padding' in d: s2 = sides(d['padding']); pl, pr = (s2[3] or 0), (s2[1] or 0)
                            return pl + pr >= 64
                        has_h = any(k in d for k in ('height', 'min-height', 'padding', 'padding-top', 'padding-bottom', 'line-height'))
                        if (has_h and h < 88) or (wtot is not None and wtot < 88) or not wide_ok():
                            res['C'].append((rel, sel, 'h≈%d w=%s' % (h, wtot)))
    return res

# ---- E 相邻可点元素间距 ≥16rpx（同一父节点里连续两个可点的子节点；按类名汇总各页 wxss 的 gap/margin） ----
SEG_PARENTS = {'seg', 'chan'}
TAPRE = re.compile(r'\b(bind|catch)(tap|longpress)\b')
def parse_tree(src):
    src = re.sub(r'<!--.*?-->', '', src, flags=re.S)
    root = {'tag': '#', 'attrs': '', 'ch': []}; st = [root]
    for m in re.finditer(r'<(/?)([A-Za-z][\w-]*)((?:[^<>"\']|"[^"]*"|\'[^\']*\')*?)(/?)>', src):
        close, tag, attrs, selfc = m.groups()
        if close:
            for i in range(len(st) - 1, 0, -1):
                if st[i]['tag'] == tag: del st[i:]; break
            continue
        n = {'tag': tag, 'attrs': attrs, 'ch': []}; st[-1]['ch'].append(n)
        if not selfc and tag not in ('image', 'input', 'icon', 'progress', 'import', 'include'): st.append(n)
    return root
def cls_of(n):
    c = re.search(r'class="([^"]*)"', n['attrs']); return re.findall(r'[A-Za-z_][\w-]*', re.sub(r'\{\{.*?\}\}', ' ', c.group(1))) if c else []
def gaps(page_dir):
    css = {}
    for f in os.listdir(page_dir):
        if f.endswith('.wxss'):
            for sel, dl in parse(os.path.join(page_dir, f)):
                for one in sel.split(','):
                    one = one.strip()
                    m2 = re.search(r'\.([\w-]+)$', one)   # 后代选择器也算：取最后一个类（带伪类的跳过）
                    if m2: css.setdefault(m2.group(1), {}).update(dict(dl))
    return css
# 问1104-23：相邻兄弟选择器 `.A + .B{margin-left/top}`（app.wxss 全局规则＋页内规则合并，页内后者优先；同分取后写的）：
# 规则只在 a 带齐 A 的全部类、b 带齐 B 的全部类时命中；命中的规则决定这一对的间距（压到 <16 的同样报红）
SIB = re.compile(r'^((?:\.[\w-]+)+)\s*\+\s*((?:\.[\w-]+)+)$')
def sib_rules(page_dir):
    out = []; files = [os.path.join(os.path.dirname(PAGES.rstrip('/')), 'app.wxss')]
    files += [os.path.join(page_dir, x) for x in sorted(os.listdir(page_dir)) if x.endswith('.wxss')]
    for fi in files:
        if not os.path.exists(fi): continue
        for sel, dl in parse(fi):
            for one in sel.split(','):
                m = SIB.match(one.strip())
                if not m: continue
                d = dict(dl); v = None
                if 'margin-left' in d or 'margin-top' in d:
                    v = max(first_rpx(d.get('margin-left', '')) or 0, first_rpx(d.get('margin-top', '')) or 0)
                elif 'margin' in d:
                    sd = sides(d['margin']); v = max(sd[3] or 0, sd[0] or 0)
                if v is None: continue
                A = re.findall(r'\.([\w-]+)', m.group(1)); B = re.findall(r'\.([\w-]+)', m.group(2))
                out.append((len(A) + len(B), set(A), set(B), v))
    return out
def sib_gap(rules, ca, cb):
    best = None
    for sp, A, B, v in rules:   # 按出现先后遍历（先全局后页内）；分高者赢，同分后者赢
        if A <= set(ca) and B <= set(cb) and (best is None or sp >= best[0]): best = (sp, v)
    return None if best is None else best[1]
# 整宽堆叠列表行（iOS 分组列表/表格）：父容器纵向堆叠、两行各自 ≥88rpx 高且各带分隔线，行间靠发丝线分隔，不属于「相邻按钮」
# 10-25 Fable 裁 d2420 选 C：带门槛排除（缺任一条仍按 E 报），d2420 MUT=10 反证去掉分隔线必须重新报
def _merged(cls, css):
    d = {}
    for c in cls: d.update(css.get(c, {}))
    return d
def _row_like(cls, css):
    d = _merged(cls, css)
    h = first_rpx(d.get('min-height', '')) or first_rpx(d.get('height', '')) or 0
    return h >= 88 and any(k in d for k in ('border-bottom', 'border-top'))
def stacked_rows(n, a, b, css):
    pd = _merged(cls_of(n), css)
    vertical = pd.get('display') not in ('flex', 'inline-flex', 'grid') or pd.get('flex-direction', '').startswith('column')
    return vertical and _row_like(cls_of(a), css) and _row_like(cls_of(b), css)
def scan_gap(scope):
    out = []
    for p in scope:
        pd = os.path.join(PAGES, p)
        for r, ds, fs in os.walk(pd):
            css = gaps(r); sibs = sib_rules(r)
            for f in sorted(fs):
                if not f.endswith('.wxml'): continue
                def walk(n):
                    kids = n['ch']
                    for a, b in zip(kids, kids[1:]):
                        if re.search(r'wx:(else|elif)', b['attrs']): continue   # 互斥分支，同一时刻只显示一个
                        if set(cls_of(n)) & SEG_PARENTS: continue   # 分段控件：段与段本就并排贴合，外框内边距 8rpx，不属于「相邻按钮」
                        if stacked_rows(n, a, b, css): continue   # 整宽堆叠列表行，见 stacked_rows
                        if TAPRE.search(a['attrs']) and TAPRE.search(b['attrs']):
                            g = 0
                            for c in cls_of(n):
                                d = css.get(c, {})
                                for k in ('gap', 'column-gap', 'row-gap'):
                                    if k in d: g = max(g, 999 if 'auto' in d[k] else (first_rpx(d[k]) or 0))
                            for c in cls_of(b):
                                d = css.get(c, {})
                                for k in ('margin-left', 'margin-top'):
                                    if k in d: g = max(g, 999 if 'auto' in d[k] else (first_rpx(d[k]) or 0))
                                if 'margin' in d: s = sides(d['margin']); g = max(g, (s[3] or 0), (s[0] or 0))
                            for c in cls_of(a):
                                d = css.get(c, {})
                                for k in ('margin-right', 'margin-bottom'):
                                    if k in d: g = max(g, 999 if 'auto' in d[k] else (first_rpx(d[k]) or 0))
                                if 'margin' in d: s = sides(d['margin']); g = max(g, (s[1] or 0), (s[2] or 0))
                            sg = sib_gap(sibs, cls_of(a), cls_of(b))
                            if sg is not None:   # 命中兄弟选择器规则：它盖过 b 自己的 margin-left/top
                                g = sg
                                for k in ('gap', 'column-gap', 'row-gap'):
                                    for c in cls_of(n):
                                        if k in css.get(c, {}): g = max(g, 999 if 'auto' in css[c][k] else (first_rpx(css[c][k]) or 0))
                            if g < 16 and 'space-' not in ' '.join(v for c in cls_of(n) for v in css.get(c, {}).values()):
                                out.append((os.path.relpath(os.path.join(r, f), PAGES), '.'.join(cls_of(a)) + ' + ' + '.'.join(cls_of(b)), 'gap<16'))
                    for k in kids: walk(k)
                walk(parse_tree(rd(os.path.join(r, f))))
    return out
def load_exc():
    try: return json.load(open(EXC_FILE, encoding='utf-8'))
    except Exception: return {}
def key(it): return '%s | %s | %s' % it
if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    res = scan(args or SCOPE); res['E'] = scan_gap(args or SCOPE); exc = load_exc()
    tot = 0
    for k in 'ABCDE':
        left = [i for i in res[k] if key(i) not in exc]
        print('%s 项：共 %d，例外 %d，违规 %d' % (k, len(res[k]), len(res[k]) - len(left), len(left)))
        tot += len(left)
        if '--quiet' not in sys.argv:
            for i in left: print('   ', key(i))
    print('合计违规', tot)
    sys.exit(1 if tot else 0)
