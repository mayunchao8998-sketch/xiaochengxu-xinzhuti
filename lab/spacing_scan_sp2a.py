# -*- coding: utf-8 -*-
# 10-17 间距乙：全站间距扫描（范围＝间距乙负责的 15 个页面目录的 wxss）
# 用法：python3 lab/spacing_scan_sp2a.py [-v]    退出码＝违规总数是否为 0（例外表内的不计）
import re, os, sys, json
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(os.path.dirname(HERE), 'miniprogram')
PAGES = 'taskcenter approve detail browse register inventory prices climit import outimport lookup invoice saleinvoice dayin market'.split()
# 例外表：(页, 选择器, 属性类别) -> 原因。属性类别：grid / edge / tap / safe
EXC = json.load(open(os.path.join(HERE, 'spacing_exc_sp2a.json'), encoding='utf-8')) if os.path.exists(os.path.join(HERE, 'spacing_exc_sp2a.json')) else {}
def rd(p): return open(p, encoding='utf-8').read()
RULE = re.compile(r'([^{}]+)\{([^{}]*)\}')
def strip(c): return re.sub(r'/\*.*?\*/', '', c, flags=re.S)
def decls(body):
    out = []
    for d in body.split(';'):
        if ':' in d:
            k, v = d.split(':', 1); out.append((k.strip().lower(), v.strip()))
    return out
GRIDP = re.compile(r'^(margin|padding)(-(top|bottom|left|right))?$|^(row-|column-)?gap$')
def nums(v):
    v = re.sub(r'env\([^)]*\)', ' ', v)
    return [float(x) for x in re.findall(r'(-?\d*\.?\d+)rpx', v)]
def tap_container(wxml, cls):
    # 极简标签栈：找 class 含 cls 的元素，数它的直接子元素里带 bindtap/catchtap 的个数
    tags = list(re.finditer(r'<(/?)([\w-]+)([^>]*?)(/?)>', wxml))
    for i, t in enumerate(tags):
        if t.group(1) or t.group(4): continue
        c = re.search(r'class="([^"]*)"', t.group(3))
        if not c or cls not in re.sub(r'\{\{.*?\}\}', ' ', c.group(1)).split(): continue
        depth = 0; taps = 0
        for u in tags[i:]:
            if u.group(1): depth -= 1
            elif u.group(4) or u.group(2) in ('input', 'image', 'icon', 'br', 'progress'):
                if depth == 1 and re.search(r'\b(bind|catch)tap', u.group(3)): taps += 1
            else:
                depth += 1
                if depth == 2 and re.search(r'\b(bind|catch)tap', u.group(3)): taps += 1
            if depth == 0: break
        if taps >= 2: return True
    return False
def scan_page(pg):
    p = os.path.join(ROOT, 'pages', pg, 'index.wxss')
    css = strip(rd(p)); wxml = rd(os.path.join(ROOT, 'pages', pg, 'index.wxml'))
    tapcls = set()
    for m in re.finditer(r'<[^>]*\b(?:bind|catch)(?:tap|longpress|touchend)[^>]*>', wxml):
        cls = re.search(r'class="([^"]*)"', m.group(0))
        if cls:
            for c in re.findall(r'[\w-]+', re.sub(r'\{\{.*?\}\}', ' ', cls.group(1))): tapcls.add(c)
    for m in re.finditer(r'<(button|navigator)\b[^>]*class="([^"]*)"', wxml):
        for c in re.findall(r'[\w-]+', re.sub(r'\{\{.*?\}\}', ' ', m.group(2))): tapcls.add(c)
    res = {'grid': [], 'edge': [], 'tap': [], 'safe': []}
    hot = set()   # 有伪元素撑热区（高 >=88rpx，或 top/bottom 负外扩使总高够）的类名
    for m in RULE.finditer(css):
        sel = ' '.join(m.group(1).split()); dd = dict(decls(m.group(2)))
        for a in sel.split(','):
            a = a.strip()
            if not re.search(r'::?(after|before)$', a): continue
            h = nums(dd.get('height', '')); t = nums(dd.get('top', '')); b = nums(dd.get('bottom', ''))
            ok = (h and h[0] >= 88) or (t and b and t[0] < 0 and b[0] < 0 and 2 * 0 + abs(t[0]) + abs(b[0]) >= 24)
            w = nums(dd.get('width', '')); l = nums(dd.get('left', '').replace('0 ', '0rpx ') if dd.get('left','').strip() != '0' else '0rpx'); rr = nums('0rpx' if dd.get('right','').strip() == '0' else dd.get('right', ''))
            okw = (w and w[0] >= 88) or dd.get('width', '').strip() == '100%' or (l and rr and l[0] <= 0 and rr[0] <= 0) or (l and l[0] < 0 and not rr and w)
            ok = ok and okw
            if ok:
                base = re.sub(r'::?(after|before)$', '', a).strip().split(' ')[-1]
                hot.update(re.findall(r'\.([\w-]+)', base)[:1])
    for m in RULE.finditer(css):
        sel = ' '.join(m.group(1).split()); ds = decls(m.group(2))
        if sel.startswith('@') or re.match(r'^[\d.%,\s]+$|^(from|to)$', sel): continue
        dd = dict(ds)
        for k, v in ds:
            if GRIDP.match(k):
                bad = [n for n in nums(v) if n != 0 and abs(n) % 8 != 0]
                if bad: res['grid'].append((sel, '%s:%s' % (k, v)))
        # 页面左右边距：根容器类
        if re.search(r'(^|[\s,])\.(page|wrap|container|body|main|content|ct)\b(?![-\w])(?!.*\s\.)', sel) and not re.search(r'\.lite', sel):
            pad = dd.get('padding'); pl = dd.get('padding-left'); pr = dd.get('padding-right')
            hs = []
            if pad:
                t = re.sub(r'calc\([^;]*\)', lambda x: x.group(0), pad)
                parts = re.findall(r'(-?\d*\.?\d+)rpx|\b(0)\b', re.sub(r'calc\([^)]*\)', 'X', pad))
                vals = [float(a or b) for a, b in parts]
                if len(vals) == 2: hs += [vals[1]]
                elif len(vals) == 3: hs += [vals[1]]
                elif len(vals) == 4: hs += [vals[1], vals[3]]
                elif len(vals) == 1: hs += [vals[0]]
            for x in (pl, pr):
                if x: hs += nums(x)
            if any(h != 32 for h in hs): res['edge'].append((sel, 'padding:%s %s %s' % (pad, pl or '', pr or '')))
        # 可点热区
        cl = re.findall(r'\.([\w-]+)', sel.split(',')[-1].strip().split(' ')[-1])
        last = sel.split(',')[-1].strip().split(' ')[-1]
        if '::' not in last and ':active' not in last and ':after' not in last and ':before' not in last and cl and cl[0] in tapcls and cl[0] not in hot and '.lite' not in sel:
            for k in ('height', 'min-height', 'width', 'min-width'):
                if k in dd:
                    ns = nums(dd[k])
                    if ns and ns[0] < 88 and ns[0] > 0 and dd.get('position') != 'absolute': res['tap'].append((sel, '%s:%s' % (k, dd[k])))
        # 相邻可点元素间距 >=16rpx：容器 gap<16 且 wxml 里该容器直接含 >=2 个可点子元素
        for gk in ('gap', 'column-gap', 'row-gap'):
            if gk in dd and cl:
                gv = nums(dd[gk])
                if gv and 0 < min(gv) < 16 and tap_container(wxml, cl[0]): res['tap'].append((sel, '%s:%s（相邻可点间距<16）' % (gk, dd[gk])))
        # 底部固定条
        if dd.get('position') == 'fixed' and 'bottom' in dd and not (dd.get('top') == '0' and dd.get('left') == '0' and dd.get('right') == '0' and dd['bottom'] == '0') and not (nums(dd.get('left', '0'))[:1] and nums(dd['left'])[0] <= -1000) and 'safe-area-inset-bottom' not in dd['bottom'] and 'safe-area-inset-bottom' not in m.group(2):
            res['safe'].append((sel, 'bottom:%s' % dd['bottom']))
    # 过滤例外
    for cat in res:
        res[cat] = [(s, d) for s, d in res[cat] if (pg + '|' + s + '|' + cat) not in EXC and (pg + '|' + s + '|' + cat + '|' + d) not in EXC]
    return res
if __name__ == '__main__':
    tot = {'grid': 0, 'edge': 0, 'tap': 0, 'safe': 0}; v = '-v' in sys.argv
    for pg in PAGES:
        r = scan_page(pg)
        for k in r:
            tot[k] += len(r[k])
            if v:
                for s, d in r[k]: print('%s [%s] %s  {%s}' % (pg, k, s, d))
        print('%-12s' % pg, {k: len(r[k]) for k in r})
    print('合计', tot, '总数', sum(tot.values()))
    sys.exit(0 if sum(tot.values()) == 0 else 1)
