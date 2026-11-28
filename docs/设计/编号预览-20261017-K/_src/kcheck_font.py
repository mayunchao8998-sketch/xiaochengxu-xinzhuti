# 问038：每张图左右两栏同一文字节点的 font-size / font-weight 必须一致。
# 读 _tmp/s*/X__before.png.sty.json 与 X__B.png.sty.json，按文档顺序逐个文字节点比对。
import json, glob, os, sys
base = os.path.join(os.path.dirname(__file__), '..', '_tmp')
pairs = 0; nodes = 0; bad = []
for b in sorted(glob.glob(base + '/s*/*__before.png.sty.json')):
    a = b.replace('__before', '__B')
    if not os.path.exists(a):
        bad.append((b, '缺青瓷栏样式文件')); continue
    L = [x for x in json.load(open(b)) if '{' not in x[0]]; R = [x for x in json.load(open(a)) if '{' not in x[0]]; pairs += 1
    if [x[0] for x in L] != [x[0] for x in R]:
        bad.append((os.path.basename(b), '文字节点序列不一致 %d/%d' % (len(L), len(R)))); continue
    for x, y in zip(L, R):
        nodes += 1
        if x[1] != y[1] or x[2] != y[2]:
            bad.append((os.path.basename(b), '「%s」 改前 %s/%s 青瓷 %s/%s' % (x[0], x[1], x[2], y[1], y[2])))
for p in bad[:60]: print('违规', *p)
print('%d 对图、%d 个文字节点；font-size/font-weight 违规 %d' % (pairs, nodes, len(bad)))
