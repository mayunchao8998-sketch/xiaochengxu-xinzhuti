# -*- coding: utf-8 -*-
# 问085-d4：逐页列「底色仍是深绿实心、没随 K 批青瓷」的样式规则（选择器、文件:行）。只读。
# 判据：规则体的 background / background-color 里含深绿实心（#46594E 等 hex，或 rgba(98,128,112／48,74,60)），且该规则没有 var(--kb*) / var(--pbg)。
# 排除：闻喜库页（wxtask、millstock 及其组件）、custom-tab-bar（ROLE_TABS）、app.wxss 的 V2-17 公共配方（--pbg 另议）。
import io, re, os, sys, json
ROOT = sys.argv[1] if len(sys.argv) > 1 else '.'
MP = os.path.join(ROOT, 'miniprogram')
FROZEN = ('pages/wxtask/', 'pages/millstock/', 'custom-tab-bar/')
DEEP = re.compile(r'#(?:46594E|4B5F54|5E785E|486048|3E5A4A|2F4A3C|3B5547|35493E|1F3A2C|3D5A48|4A6B57)\b|rgba\(\s*(?:98,\s*128,\s*112|48,\s*74,\s*60)', re.I)
rows = []
for dp, dn, fn in os.walk(MP):
    for f in fn:
        if not f.endswith('.wxss'): continue
        p = os.path.join(dp, f); rel = os.path.relpath(p, MP)
        if any(x in rel + '/' for x in FROZEN) or 'node_modules' in rel: continue
        t = io.open(p, encoding='utf-8').read()
        allr = [(re.sub(r'/\*[\s\S]*?\*/', '', m.group(1)).strip(), m.group(2)) for m in re.finditer(r'([^{}]+)\{([^{}]*)\}', t)]
        kcov = {}   # 选择器 -> 同文件里有没有别的规则给它挂了 K 青瓷（var(--kb*)）
        for s2, b2 in allr:
            if 'var(--kb' in b2:
                for one in s2.split(','): kcov[one.strip()] = True
        for m in re.finditer(r'([^{}]+)\{([^{}]*)\}', t):
            sel = re.sub(r'/\*[\s\S]*?\*/', '', m.group(1)).strip(); body = m.group(2)
            if not sel: continue
            bgs = re.findall(r'(?<![-\w])background(?:-color)?\s*:\s*([^;]*)', body)
            if not any(DEEP.search(b) for b in bgs): continue
            if 'var(--kb' in body or 'var(--pbg' in body: continue
            if all(kcov.get(one.strip()) for one in sel.split(',')): continue   # 同选择器另有 K 青瓷规则（后写覆盖），已随 K 批
            line = t[:m.start(2)].count('\n') + 1
            rows.append({'file': rel, 'line': line, 'sel': sel.replace('\n', ' ')[:120], 'bg': [b.strip()[:70] for b in bgs if DEEP.search(b)][0]})
json.dump(rows, io.open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False, indent=1) if len(sys.argv) > 2 else None
# 分类：①V2-17 公共配方已盖（页根 vN 的选择器表里有它的末段，app.wxss 里 .vN.vN 加权，页内深绿是被盖掉的死样式）
#      ②在「问062/063-站」清单里（别的分支 m1018-celadon 在落地，这里不重复改，避免撞车）
#      ③非按钮（竖条、点、图标线、进度条、Logo）④其余＝待定
A = io.open(os.path.join(MP, 'app.wxss'), encoding='utf-8').read().split('\n')
vmap = {}
for L in A:
    if 'V2-17 胶囊' in L:
        for v, at, pp in re.findall(r'(v\d+)=(@?)([\w\-/]+)', L): vmap[pp] = v
cov = {}
for L in A:
    if '--pbg:' in L and L.startswith('.v') and '{' in L:
        for one in L.split('{')[0].split(','):
            mm = re.match(r'\.(v\d+)\.\1 (.+)$', one.strip())
            if mm: cov.setdefault(mm.group(1), set()).add(re.sub(r':(?:not|active)\([^)]*\)|:active', '', mm.group(2)))
LISTF = os.path.join(ROOT, 'docs/设计/青瓷与胶囊-全站排查-20261018/问062063-站-清单.md')
lt = io.open(LISTF, encoding='utf-8').read() if os.path.exists(LISTF) else ''
NONBTN = ('.up', '.neterr-up', '.eidoc', '.eicam', '.orow.on .ock', '.pd', '.plogo', '.page .sbar', '.cu-plan')
def cls(r):
    f = r['file']; pg = re.sub(r'/index\.wxss$', '', f); v = vmap.get(pg) or vmap.get('@' + pg)
    tails = [x.strip().split(' ')[-1] for x in r['sel'].split(',')]
    if r['sel'].strip() in NONBTN or all(t in ('.up', '.pd', '.plogo', '.sbar') for t in tails): return '③非按钮'
    if v and any(t in cov.get(v, ()) for t in tails): return '①配方已盖'
    if ('%s:%d`' % (f, r['line'])) in lt or ('`%s:%d`' % (f, r['line'])) in lt: return '②在站清单'
    if f in lt: return '②页在站清单'
    return '④待定'
from collections import Counter
c = Counter(r['file'] for r in rows)
print('共 %d 条规则，%d 个文件' % (len(rows), len(c)))
cc = Counter()
for r in rows:
    r['cls'] = cls(r); cc[r['cls']] += 1
    print('%s  %s:%d  %s  %s' % (r['cls'], r['file'], r['line'], r['sel'], r['bg']))
print('分类：' + '，'.join('%s %d' % (k, v) for k, v in sorted(cc.items())))
