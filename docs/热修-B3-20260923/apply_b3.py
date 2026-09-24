#!/usr/bin/env python3
# B3 线上热修（2026-09-23）：只改 cloudfunctions/api/index.js 里 normPlanRows 的一行，别的一个字不动。
# 用法：python3 apply_b3.py <线上那份 api/index.js 的路径>
#   → 在同目录下新建 B3热修/index.js（原文件不动）。改完自检：只差一行、node --check 通过、这一行在 normPlanRows 里。
import sys, os, subprocess, difflib
OLD = "    const spec = normSpecStr(r.spec);"
NEW = "    const spec = normSpecStr(r.spec).replace(/^(盘螺|高线|线材|螺纹钢)/, '');   // 2026-09-23 B3 热修：先剥品类前缀，二次清洗幂等"
src = sys.argv[1] if len(sys.argv) > 1 else ''
if not src or not os.path.isfile(src): sys.exit('用法：python3 apply_b3.py <线上 api/index.js 路径>')
t = open(src, encoding='utf-8').read()
if NEW in t: sys.exit('这份已经打过热修了，不用再打')
n = t.count(OLD)
if n != 1: sys.exit('✗ 要改的那一行找到 %d 处（应当正好 1 处）——这份不是预期的版本，停下，别上传' % n)
i = t.index(OLD); fn = t.rfind('\nfunction ', 0, i)
if not t[fn:fn + 40].startswith('\nfunction normPlanRows('): sys.exit('✗ 那一行不在 function normPlanRows 里——停下，别上传')
out = t.replace(OLD, NEW, 1)
diff = [l for l in difflib.unified_diff(t.splitlines(), out.splitlines(), lineterm='', n=0) if l[:1] in '+-' and l[:3] not in ('+++', '---')]
if len(diff) != 2: sys.exit('✗ 改动不止一行（%d），停下' % len(diff))
os.makedirs(os.path.join(os.path.dirname(os.path.abspath(src)), 'B3热修'), exist_ok=True)
dst = os.path.join(os.path.dirname(os.path.abspath(src)), 'B3热修', 'index.js')
open(dst, 'w', encoding='utf-8').write(out)
r = subprocess.run(['node', '--check', dst], capture_output=True, text=True)
if r.returncode != 0: os.remove(dst); sys.exit('✗ node --check 没过：' + r.stderr[:300])
print('✓ 已生成 ' + dst)
print('  只改了一行（normPlanRows 里）：')
for l in diff: print('   ' + l[:160])
print('  node --check 通过')
