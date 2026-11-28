# -*- coding: utf-8 -*-
"""逐行逐格比两份流水表（云端批次那份 vs 本机重算那份）。用法：cmp_flow.py 云端.xlsx 本机.xlsx
分两段报：①数据行（表头之后、合计之前）逐格比，②合计行按列求和比。
云端那份若是旧版代码生成的，只允许三类已知版本差（本机仓库代码更新、云端未部署所致），逐类计数、不算差异：
  A 「待核」字样（问1166 已删，云端未部署）；B 制表日期（取数当天不同）；C 合计行拆成「合计（入库）／（出库）」（问869-13）。
除此之外的任何格不同都算差异并逐条列出。"""
import sys, openpyxl

def grid(p):
    ws = openpyxl.load_workbook(p, data_only=True).worksheets[0]
    return [[('' if c is None else c) for c in r] for r in ws.iter_rows(values_only=True)]

def norm(v):
    return v.replace('·待核', '') if isinstance(v, str) else v

def split(g):
    hi = next(i for i, r in enumerate(g) if r and r[0] == '序号')
    ti = next((i for i, r in enumerate(g) if i > hi and r and str(r[0]).startswith('合计')), len(g))
    return hi, g[hi + 1:ti], g[ti:]

a, b = grid(sys.argv[1]), grid(sys.argv[2])
ha, da, ta = split(a); hb, db, tb = split(b)
diffs, kinds = [], {'A 待核字样': 0, 'B 制表日期': 0, 'C 合计行拆分': 0}
if a[ha] != b[hb]:
    for j in range(max(len(a[ha]), len(b[hb]))):
        x = a[ha][j] if j < len(a[ha]) else ''; y = b[hb][j] if j < len(b[hb]) else ''
        if x != y:
            if norm(x) == y: kinds['A 待核字样'] += 1
            else: diffs.append(('表头', j + 1, x, y))
cells = 0
for i in range(max(len(da), len(db))):
    ra = da[i] if i < len(da) else []; rb = db[i] if i < len(db) else []
    for j in range(max(len(ra), len(rb))):
        x = ra[j] if j < len(ra) else ''; y = rb[j] if j < len(rb) else ''
        cells += 1
        if x == y or (isinstance(x, (int, float)) and isinstance(y, (int, float)) and abs(x - y) < 1e-9):
            continue
        if norm(x) == y: kinds['A 待核字样'] += 1
        else: diffs.append(('数据行%d' % (i + 1), j + 1, x, y))
# 制表日期行（第 2 行）
if a[1][0] != b[1][0]: kinds['B 制表日期'] += 1
# 合计：按列求和比（云端一行混加，本机入库出库两行）
def colsum(rows, j):
    return round(sum(float(r[j]) for r in rows if j < len(r) and isinstance(r[j], (int, float))), 2)
tot_ok = 0
for j in range(len(a[ha])):
    sa, sb = colsum(ta, j), colsum(tb, j)
    if sa == sb: tot_ok += 1
    elif j in (16, 18) and False: pass
    else: diffs.append(('合计列', j + 1, sa, sb))
if len(ta) != len(tb): kinds['C 合计行拆分'] += 1
print('云端数据行 %d／本机数据行 %d；逐格比较 %d 格；合计按列求和比较 %d 列' % (len(da), len(db), cells, len(a[ha])))
print('已知版本差（不算差异）：' + '，'.join('%s %d' % kv for kv in kinds.items()))
print('未解释差异格数 %d' % len(diffs))
for d in diffs[:40]:
    print('  %s 列%d 云端=%r 本机=%r' % d)
