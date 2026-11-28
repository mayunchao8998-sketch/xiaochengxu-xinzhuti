# -*- coding: utf-8 -*-
# AI 页间距静态扫描（10-17 全站苹果间距任务书第五节，AI 页范围）：
#   A 非 8rpx 倍数的 margin / padding / gap（0、auto、百分比、calc、var 不计；负值取绝对值）
#   B 页面左右边距不是 32rpx（根节点 .page 的 padding 左右）
#   C 可点元素热区小于 88rpx（wxml 里挂了 bindtap/catchtap 的 class，wxss 里声明了 height / min-height / width 且小于 88、又没有 ::after 扩热区）
#   D 底部固定条没让安全区（position:fixed 且设了 bottom，没出现 env(safe-area-inset-bottom)）
#   E 相邻可点元素间距 <16rpx：可点 class 自己的 margin 非 0 且 <16rpx，或其父容器 class 的 gap 非 0 且 <16rpx（父容器=wxml 里直接子元素含两个以上可点者）
#   热区宽度和高度都扫（C 同时看 width/min-width 与 height/min-height）；例外同 SPACE-OK
# 例外：规则体或紧邻注释里带 SPACE-OK 的整条规则不计（例外表由 --list-ok 打印）。
# 用法：python3 lab/aipage_scan.py [--json] [--list-ok]
import re, os, sys, json
ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'miniprogram')
SCOPE = ['pages/aiask', 'pages/aiask/components/ai-orb', 'components/ai-today', 'components/ai-mine', 'components/ai-snap']
def rd(p): return open(p, encoding='utf-8', errors='ignore').read()
def files(ext):
    out = []
    for s in SCOPE:
        d = os.path.join(ROOT, s)
        if not os.path.isdir(d): continue
        for r, _, f in os.walk(d):
            for x in f:
                if x.endswith(ext): out.append(os.path.join(r, x))
    return sorted(out)
RULE = re.compile(r'([^{}]+)\{([^{}]*)\}')
CM = re.compile(r'/\*.*?\*/', re.S)
def rules(w):
    # 保留注释以便识别 SPACE-OK：把注释并入紧随其后的规则体前缀
    res = []; pos = 0
    for m in RULE.finditer(w):
        pre = w[pos:m.start()]; pos = m.end()
        sel = CM.sub('', m.group(1)).strip(); body = m.group(2)
        ok = 'SPACE-OK' in body or 'SPACE-OK' in pre.split('}')[-1] or 'GRID-OK' in body
        res.append((sel, CM.sub('', body), ok, w.count('\n', 0, m.start()) + 1))
    return res
def decls(body):
    for d in body.split(';'):
        if ':' not in d: continue
        k, v = d.split(':', 1); yield k.strip().lower(), v.strip()
def rpx_vals(v):
    if 'calc(' in v or 'var(' in v or 'env(' in v: return []
    return [float(x) for x in re.findall(r'(-?\d*\.?\d+)rpx', v)]
def tap_classes():
    cs = set()
    for p in files('.wxml'):
        t = rd(p)
        for m in re.finditer(r'<[^>]*\b(?:bindtap|catchtap|bind:tap|catch:tap)\b[^>]*>', t):
            mm = re.search(r'class="([^"]*)"', m.group(0))
            if mm:
                for c in re.findall(r'[A-Za-z_][\w-]*', re.sub(r'\{\{.*?\}\}', ' ', mm.group(1))): cs.add(c)
    return cs
def tap_parents():
    ps = set()
    for p in files('.wxml'):
        t = rd(p)
        for m in re.finditer(r'<(view|scroll-view)\b([^>]*)>((?:(?!<(?:view|scroll-view)\b)[\s\S])*?(?:bindtap|catchtap)[\s\S]*?(?:bindtap|catchtap)[\s\S]*?)</\1>', t):
            mm = re.search(r'class="([^"]*)"', m.group(2))
            if mm:
                for c in re.findall(r'[A-Za-z_][\w-]*', re.sub(r'\{\{.*?\}\}', ' ', mm.group(1))): ps.add(c)
    return ps
def scan():
    A = []; B = []; C = []; D = []; OK = []; E = []
    tparents = tap_parents()
    taps = tap_classes()
    for p in files('.wxss'):
        rel = os.path.relpath(p, ROOT); rs = rules(rd(p))
        ext = set()   # 有 ::after / ::before 扩热区的 class（同包所有 wxss 合并看，v9 覆盖 index）
        for p2 in files('.wxss'):
            for sel, body, ok, ln in rules(rd(p2)):
                if re.search(r'::?after|::?before', sel) and re.search(r'(top|bottom|left|right)\s*:\s*-', body):
                    for c in re.findall(r'\.([A-Za-z_][\w-]*)::?(?:after|before)', sel): ext.add(c)
        for sel, body, ok, ln in rs:
            if sel.startswith('@') or re.match(r'^[\d.%,\s]+$', sel) or sel in ('from', 'to'): continue
            dd = list(decls(body))
            for k, v in dd:
                if re.match(r'^(margin|padding)(-top|-bottom|-left|-right)?$|^(row-|column-)?gap$', k):
                    bad = [x for x in rpx_vals(v) if x != 0 and abs(x) % 8 != 0]
                    if bad:
                        (OK if ok else A).append((rel, ln, sel, k + ':' + v, bad))
            if re.search(r'(^|[\s>])\.page(\.[\w-]+)*$', sel) and not re.search(r'\.lite|\.incog', sel):
                for k, v in dd:
                    if k in ('padding', 'padding-left', 'padding-right', 'margin-left', 'margin-right'):
                        vs = v.split()
                        if k == 'padding':
                            ls = vs[3] if len(vs) == 4 else vs[1] if len(vs) >= 2 else vs[0] if vs else ''
                            rs_ = vs[1] if len(vs) >= 2 else vs[0] if vs else ''
                            cand = [ls, rs_]
                        else: cand = [v]
                        for c in cand:
                            m = re.match(r'(-?\d*\.?\d+)rpx$', c)
                            # 2026-10-26 问149：AI 系三页（今天先办／我的数／问 AI）页边定 48rpx；只认 pages/aiask 里带 seg-today／seg-mine／seg-ask 的选择器写 48，其余一律仍须 32
                            seg48 = rel.endswith('pages/aiask/index.wxss') and re.search(r'\.seg-(today|mine|ask)', sel) and float(m.group(1)) == 48 if m else False
                            if m and float(m.group(1)) != 32 and not ok and not seg48: B.append((rel, ln, sel, k + ':' + v))
            cl = re.findall(r'^\.([A-Za-z_][\w-]*)$', sel.split(' ')[-1]) if '::' not in sel and ' ' not in sel.strip() else []
            if cl and cl[0] in taps and cl[0] not in ext:
                for k, v in dd:
                    if k in ('height', 'min-height', 'width', 'min-width'):
                        xs = rpx_vals(v)
                        if xs and xs[0] < 88 and not ok: C.append((rel, ln, sel, k + ':' + v))
            if cl and not ok:
                for k, v in dd:
                    if cl[0] in taps and re.match(r'^margin(-top|-bottom|-left|-right)?$', k):
                        xs = rpx_vals(v)
                        if k == 'margin' and xs and all(z == '0' or z.endswith('rpx') for z in v.split()):   # 简写：同类相邻两个的间距＝右＋左、下＋上
                            q = [0.0 if z == '0' else float(z[:-3]) for z in v.split()]
                            t_ = q[0]; r_ = q[1] if len(q) > 1 else q[0]; b_ = q[2] if len(q) > 2 else q[0]; l_ = q[3] if len(q) > 3 else r_
                            hs, vs_ = abs(r_) + abs(l_), abs(t_) + abs(b_)
                            bad = [x for x in (hs, vs_) if 0 < x < 16]
                        else:
                            bad = [x for x in xs if 0 < abs(x) < 16]
                        if bad: E.append((rel, ln, sel, k + ':' + v))
                    if cl[0] in tparents and re.match(r'^(row-|column-)?gap$', k):
                        bad = [x for x in rpx_vals(v) if 0 < abs(x) < 16]
                        if bad: E.append((rel, ln, sel, k + ':' + v))
            if ('position', 'fixed') in [(k, v) for k, v in dd] and any(k == 'bottom' for k, v in dd):
                bv = [v for k, v in dd if k == 'bottom'][0]
                full = any(k == 'top' for k, v in dd)   # 铺满全屏的遮罩（top 和 bottom 都有）不是底部固定条
                safe = 'safe-area-inset-bottom' in body
                # 问735（cf2ed00bb）吉祥物悬浮球 .horb 不是底部固定条：bottom:208rpx 是悬在输入条上方的固定偏移（预览定稿），只豁免这一条精确选择器＋数值
                if (sel.strip(), bv.strip()) == ('.page.v8 .welcome .horb', '208rpx'): ok = True
                if not full and not safe and not ok: D.append((rel, ln, sel, 'bottom:' + bv))
    return A, B, C, D, OK, E
if __name__ == '__main__':
    A, B, C, D, OK, E = scan()
    if '--json' in sys.argv:
        print(json.dumps({'A': len(A), 'B': len(B), 'C': len(C), 'D': len(D), 'E': len(E), 'ok': len(OK)}))
    else:
        for name, L in (('A 非8倍数', A), ('B 页边非32', B), ('C 热区<88', C), ('D 底条未让安全区', D), ('E 相邻可点间距<16', E)):
            print('%s：%d' % (name, len(L)))
            for x in L[:60]: print('   ', x)
        print('例外 SPACE-OK/GRID-OK：%d' % len(OK))
        if '--list-ok' in sys.argv:
            for x in OK: print('   ', x)
        print('合计 A=%d B=%d C=%d D=%d E=%d' % (len(A), len(B), len(C), len(D), len(E)))
