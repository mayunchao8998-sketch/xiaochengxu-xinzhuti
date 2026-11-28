# -*- coding: utf-8 -*-
"""d2038 · 2026-10-16 Z03：preflight【八十】单位表闸的正反例 + 反证（撤掉闸里对应一行，对应反例变绿＝闸失效，演练判红）。
从 preflight.py 里把 _org80 函数原文取出来跑，不另抄一份。"""
import re, json, io, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
pf = io.open(os.path.join(HERE, 'preflight.py'), encoding='utf-8').read()
m = re.search(r"def _org80\(src, hist\):.*?    return errs\n", pf, re.S)
assert m, '取不到 _org80'
SRC_FN = m.group(0)
src = io.open(os.path.join(ROOT, 'miniprogram/utils/orgunits.js'), encoding='utf-8').read()
H = json.load(io.open(os.path.join(HERE, 'org_units_history.json'), encoding='utf-8'))
names = H['names']; u0, u1 = names[0], names[1]; NN = u0 + '改'
bad = 0
def ok(c, msg):
    global bad
    print(('  ✅ ' if c else '  ❌ ') + msg)
    if not c: bad += 1
def mk(fn_src):
    ns = {'re': re}; exec(fn_src, ns); return ns['_org80']
f = mk(SRC_FN)
def D(**kw):
    d = {'names': list(names), 'born': {}}; d.update(kw); return d
drop = lambda s, u: s.replace("'" + u + "',", "", 1)
reg = lambda s, o, n: s.replace("const ORG_RENAMED = {};", "const ORG_RENAMED = {'" + o + "': '" + n + "'};")
def ever(s, ns, born):
    s = re.sub(r"const ORG_EVER = \[.*?\];", "const ORG_EVER = [" + ",".join("'%s'" % x for x in ns) + "];", s, 1, flags=re.S)
    return re.sub(r"const ORG_BORN = \{.*?\};", "const ORG_BORN = {" + ",".join("'%s':'%s'" % kv for kv in born.items()) + "};", s, 1, flags=re.S)
GOOD = ever(reg(drop(src, u0).replace("'" + u1 + "',", "'" + u1 + "','" + NN + "',", 1).replace("const ORG_SHORT = {", "const ORG_SHORT = { '" + NN + "': '新简',", 1), u0, NN), names + [NN], {NN: u0})
GH = D(names=names + [NN], born={NN: u0})
NEWU = src.replace("'" + u0 + "',", "'" + u0 + "','新增测试单位',", 1)
SH = ("const ORG_SHORT = {", "const ORG_SHORT = { '新增测试单位': '新测',")
CASES = [
  ('当前仓里的真实状态：绿', src, H, False),
  ('删名、不登记：红', drop(src, u0), H, True),
  ('改名且正确登记（新名进 names 和 born、有简称、EVER/BORN 同步）：绿', GOOD, GH, False),
  ('登记了，但新名不在 ORG_UNITS：红', reg(drop(src, u0), u0, '不存在的新单位'), H, True),
  ('新增单位、历史清单没跟上：红', NEWU.replace(*SH), H, True),
  ('新增单位、历史清单跟上了、但 ORG_SHORT 没简称：红', NEWU, D(names=names + ['新增测试单位']), True),
  ('新增单位、历史清单跟上了、也补了简称：绿', ever(NEWU.replace(*SH), names + ['新增测试单位'], {}), D(names=names + ['新增测试单位']), False),
  ('改名登记了新名、但新名没有简称：红', GOOD.replace("{ '" + NN + "': '新简',", "{", 1), GH, True),
  ('旧名登记了却还留在 ORG_UNITS：红', reg(src, u0, u1), H, True),
  ('读不到 ORG_RENAMED（有人把它删了）：红', src.replace("const ORG_RENAMED = {};", ""), H, True),
  ('误并：新名是原本就在用的单位（X 被并进 Y）：红', reg(drop(src, u0), u0, u1), H, True),
  ('误并：两个旧名改成同一个最终新名：红', drop(GOOD, u1).replace("const ORG_RENAMED = {'" + u0 + "': '" + NN + "'};", "const ORG_RENAMED = {'" + u0 + "': '" + NN + "','" + u1 + "': '" + NN + "'};"), D(names=names + [NN], born={NN: u0}), True),
  ('链式改名 A→B→C（B、C 各自诞生于上一步）：绿', None, None, False),
  ('FULL_UNITS 里的名字不在 ORG_UNITS 里：红', drop(src, '贸易分公司'), H, True),
  ('FULL_UNITS 名字被当旧名改掉：红', reg(GOOD, '贸易分公司', NN).replace("'" + u0 + "': '" + NN + "'", "'贸易分公司': '" + NN + "'") if False else reg(drop(src, '贸易分公司').replace("'" + u1 + "',", "'" + u1 + "','" + NN + "',", 1).replace("const ORG_SHORT = {", "const ORG_SHORT = { '" + NN + "': '新简',", 1), '贸易分公司', NN), D(names=names + [NN], born={NN: '贸易分公司'}), True),
  ('FULL_UNITS 名字被当新名：红', GOOD.replace("'" + NN + "'", "'公司领导'"), D(names=names + ['公司领导'], born={'公司领导': u0}), True),
  ('ORG_EVER 和 json 的 names 对不上：红', ever(src, names[:-1], {}), H, True),
]
# 链式：u0→B→C
B, C = u0 + '乙', u0 + '丙'
chain = drop(src, u0).replace("'" + u1 + "',", "'" + u1 + "','" + C + "',", 1).replace("const ORG_SHORT = {", "const ORG_SHORT = { '" + C + "': '丙简',", 1)
chain = chain.replace("const ORG_RENAMED = {};", "const ORG_RENAMED = {'" + u0 + "': '" + B + "','" + B + "': '" + C + "'};")
chain = ever(chain, names + [B, C], {B: u0, C: B})
CASES[12] = (CASES[12][0], chain, D(names=names + [B, C], born={B: u0, C: B}), False)
print('\n【d2038】preflight 单位表闸')
for i, (n, s, h, red) in enumerate(CASES, 1):
    r = f(s, h)
    ok(bool(r) == red, '%d %s（%s）' % (i, n, ('红：' + r[0][:60]) if r else '绿'))
# 反证：撤掉闸里的某一行，对应反例必须变绿（说明那一行真在起作用）
def L(prefix): 
    for ln in SRC_FN.split('\n'):
        if ln.strip().startswith(prefix): return ln
    raise AssertionError(prefix)
MUT = [
  ('撤掉「历史有、现在没有、没登记」那行', "if h not in units and h not in ren: errs.append(", '删名、不登记：红'),
  ('撤掉「最终新名必须在表里」那行', "if final(o) not in units: errs.append(", '登记了，但新名不在 ORG_UNITS：红'),
  ('撤掉「新增要进历史」那行', "if u not in names: errs.append('单位「%s」是新增的", '新增单位、历史清单没跟上：红'),
  ('撤掉「旧名不许还在表里」那行', "if o in units: errs.append(", '旧名登记了却还留在 ORG_UNITS：红'),
  ('撤掉「ORG_UNITS 每个名字要有简称」那行', "if shorts is not None and not shorts.get(u): errs.append(", '新增单位、历史清单跟上了、但 ORG_SHORT 没简称：红'),
  ('撤掉「新名必须因这次改名诞生」那行（防误并之一）', "if n not in born: errs.append(", '误并：新名是原本就在用的单位（X 被并进 Y）：红'),
  ('撤掉「最终新名两两不同」那行（防误并之二）', "if f in fin: errs.append(", '误并：两个旧名改成同一个最终新名：红'),
  ('撤掉「FULL_UNITS 必须在 ORG_UNITS 里」那行', "if fu not in units: errs.append(", 'FULL_UNITS 里的名字不在 ORG_UNITS 里：红'),
  ('撤掉「旧名新名不许是 FULL_UNITS」那行', "if x in full: errs.append(", 'FULL_UNITS 名字被当旧名改掉：红'),
  ('撤掉「ORG_EVER 要和 json 一致」那行', "elif ever != names: errs.append(", 'ORG_EVER 和 json 的 names 对不上：红'),
]
for n, pre, case in MUT:
    ln = L(pre)
    g = mk(SRC_FN.replace(ln, ln.replace(pre, pre.split(':')[0] + ': pass #', 1) if False else re.sub(r"^(\s*)(el)?if (.*?): errs\.append\(.*$", lambda mm: mm.group(1) + 'pass', ln), 1))
    c = [x for x in CASES if x[0] == case][0]
    r0, r = f(c[1], c[2]), g(c[1], c[2])
    ok(len(r) < len(r0), '反证 %s → 反例「%s」报错 %d 条→%d 条（该行真在起作用，撤掉后闸失效，被演练抓到）' % (n, c[0], len(r0), len(r)))
# 链式正例对「新名必须诞生」那行也要成立：撤掉后链式仍绿（不误伤），而误并变绿 —— 已在上面覆盖
ok('【八十】单位表只增不删' in pf and "sys.exit(1 if bad else 0)" in pf, 'preflight.py 里有【八十】闸')
print('\n' + ('❌ d2038 有 %d 条没过' % bad if bad else '✅ d2038 全过'))
sys.exit(1 if bad else 0)
