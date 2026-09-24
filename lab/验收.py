#!/usr/bin/env python3
# /验收（阶段 A4，2026-09-23）：跑 runall → 取四条末行 → 和上一轮比多了/少了哪些失败 → 列总表上待核的勾。
# 上一轮结果存 lab/.验收-上一轮.json（只存判据和失败名单，不存数据）。
import os, re, sys, json, glob, subprocess, time
LAB = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(LAB)
PREV = os.path.join(LAB, '.验收-上一轮.json')

# 演练输出里偶有半个多字节字符（截断的中文），按 utf-8 容错解，别让验收本身崩（首跑踩到）
raw = subprocess.run(['bash', 'runall.sh'], cwd=LAB, capture_output=True, timeout=1800).stdout
open(os.path.join(LAB, '.验收-上一轮.log'), 'wb').write(raw)   # 原样留一份，判据行取不到时对着查
out = raw.decode('utf-8', errors='replace')
def last(pat):
    ls = [l for l in out.split('\n') if re.search(pat, l)]
    return ls[-1].strip() if ls else '（没找到这一行）'
four = {
  '演练': last(r'^演练：'),
  'apifuzz': last(r'^调用 .*没接住 \d+ 次'),   # 只认 x_apifuzz 自己那行（runall 底下的判据说明也含「没接住 0 次」）
  'tapfuzz': last(r'^点了 .*异常'),
  'preflight': last(r'^[✓✗] '),
}
ok = {
  '演练': '失败 0' in four['演练'],
  'apifuzz': '没接住 0 次' in four['apifuzz'],
  'tapfuzz': '异常 0 条' in four['tapfuzz'],
  'preflight': four['preflight'].startswith('✓'),
}
m = re.search(r'失败：\s*(.*)$', four['演练'])
fails = sorted(set(re.findall(r'[\w一-鿿]+\.js', m.group(1)))) if m else []
fails += sorted(set(l.strip() for l in out.split('\n') if l.startswith('✗ ') and '共' not in l))
prev = {}
try: prev = json.load(open(PREV, encoding='utf-8'))
except Exception: pass
pf = set(prev.get('fails', []))
new, gone = [f for f in fails if f not in pf], [f for f in pf if f not in fails]

print('【四条末行】')
for k in ('演练', 'apifuzz', 'tapfuzz', 'preflight'): print(('  ✅ ' if ok[k] else '  ❌ ') + k + ' ｜ ' + four[k])
print('  → ' + ('四条全绿，可作上传凭据' if all(ok.values()) else '有不绿的，记原文发审核，别上传'))
print('\n【和上一轮比】' + ('（上一轮 ' + prev['at'] + '）' if prev.get('at') else '（没有上一轮记录）'))
print('  新出现的失败：' + ('、'.join(new) if new else '无'))
print('  修好了的：' + ('、'.join(gone) if gone else '无'))
for k in ('演练', 'apifuzz', 'tapfuzz', 'preflight'):
    if prev.get('four', {}).get(k) and prev['four'][k] != four[k]: print('  ' + k + '：' + prev['four'][k] + ' → ' + four[k])

todo = sorted(glob.glob(os.path.join(ROOT, 'docs', '待办-总表-*.md')))
print('\n【总表待核】' + (os.path.basename(todo[-1]) if todo else '（没找到总表）'))
if todo:
    for l in open(todo[-1], encoding='utf-8'):
        if not l.startswith('|'): continue
        c = [x.strip() for x in l.split('|')]
        if len(c) < 3: continue
        mark = c[1]
        pending = ('☐' in mark and ('✅' in l or '进度' in l)) or re.search(r'待审核|待核|待定|等审核', l)
        if pending: print('  ' + mark + ' ' + re.sub(r'\s+', ' ', c[2])[:90])
json.dump({'at': time.strftime('%Y-%m-%d %H:%M'), 'four': four, 'fails': fails}, open(PREV, 'w', encoding='utf-8'), ensure_ascii=False)
