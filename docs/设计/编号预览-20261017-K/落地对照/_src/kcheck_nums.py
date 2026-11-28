# 问040：数字节点检查（单行不折、不超父容器、不重叠、不被盖住、无 undefined/NaN），汇总所有新帧的 .chk.json。
# 青瓷栏必须全 0；改前栏的命中只作对照（K06-3 改前帧复现 undefined 是预期）。
import json, glob, os
base = os.path.join(os.path.dirname(__file__), '..', '_tmp')
tot = {'checked': 0, 'wrap': 0, 'over': 0, 'overlap': 0, 'covered': 0, 'undef': 0}; bad = []; same = []; files = 0; bef = 0
for f in sorted(glob.glob(base + '/s[1345]/*.png.chk.json')):
    d = json.load(open(f)); n = os.path.basename(f)
    if '__before' in n:
        bef += sum(len(d.get(k, [])) for k in ('wrap', 'over', 'overlap', 'covered', 'undef')); continue
    files += 1; tot['checked'] += d.get('checked', 0)
    bp = f.replace('__B.', '__before.'); dd = json.load(open(bp)) if os.path.exists(bp) else {}
    for k in ('wrap', 'over', 'overlap', 'covered', 'undef'):
        for v in d.get(k, []):
            if v in dd.get(k, []): same.append((n, k, v))   # 改前同样命中：不是青瓷引入的
            else: tot[k] += 1; bad.append((n, k, v))
for b in bad[:30]: print('青瓷新增命中', *b)
for b in same: print('改前同有（抽屉遮罩盖页面数字／K06-3 undefined 复现，非青瓷引入）', *b)
print('青瓷栏 %d 帧、数字节点 %d 个；折行 %d、超出 %d、重叠 %d、被盖 %d、undefined %d；改前同有命中 %d 条' % (files, tot['checked'], tot['wrap'], tot['over'], tot['overlap'], tot['covered'], tot['undef'], len(same)))
