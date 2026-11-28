# 角标检查：每张图每栏，角标框与页面内容框（含全部文字/数字/控件节点）相交面积为 0；角标之间不重叠；角标在画布内。
import json, os, glob
from PIL import Image
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(D)
db = json.load(open(R + '/_tmp/tagcheck.json'))
def inter(a, b): return max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1]))
bad = 0; n = 0; tagn = 0
for fn, cols in sorted(db.items()):
    im = Image.open(R + '/' + fn); W, H = im.size
    for c in cols:
        off = c.get('off', 0); n += 1
        sh = lambda b: [b[0] + off, b[1], b[2] + off, b[3]]
        content = sh(c['content']); boxes = [sh(c['header'])] + [sh(t) for t in c['tags']]; tagn += len(boxes)
        for i, b in enumerate(boxes):
            if inter(b, content): bad += 1; print('压内容', fn, b)
            if b[0] < 0 or b[1] < 0 or b[2] > W or b[3] > H: bad += 1; print('出画布', fn, b)
            for b2 in boxes[i + 1:]:
                if inter(b, b2): bad += 1; print('角标互压', fn, b, b2)
print(f'{len(db)} 张图、{n} 栏、{tagn} 个角标/栏头框；违规 {bad}')
