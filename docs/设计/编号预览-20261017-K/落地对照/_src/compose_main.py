# 主页（aiask）子号图：改前｜青瓷 两栏；文件名以子号开头；栏头「子号 页面名 改前/青瓷」＋目标旁角标。
import json, os
from PIL import Image, ImageDraw, ImageFont
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(D); S1 = R + '/_tmp/s1'; S4 = R + '/_tmp/s4'
F = lambda n: ImageFont.truetype('/System/Library/Fonts/STHeiti Medium.ttc', n)
def rj(d, f): return json.load(open(f'{d}/{f}__before.png.json'))
import sys; sys.path.insert(0, D)
import ktag
def col(d, f, v, y0, y1, id, name, tsel, label, W=750):
    im = Image.open(f'{d}/{f}__{v}.png').convert('RGB'); R_ = rj(d, f)
    y1 = min(y1, im.height); im = im.crop((0, y0, W, y1)); marks = []
    for q in tsel:
        for r in R_.get(q, []):
            if r[1] < y0 or r[1] > y1: continue
            marks.append([r[0], r[1] - y0, r[2], r[3]])
    return ktag.wrap(im, f'{id} {name} {label}', marks, id)
def two(id, name, fb, fa, y0, y1, tsel, lite=False, d=S1, d2=None, W=750):
    d2 = d2 or d; sfx = '-lite' if lite else ''
    (a, ra) = col(d, fb[0], fb[1], y0, y1, id, name, tsel, '落地' + (' lite' if lite else ''), W); (b, rb) = col(d2, fa[0], fa[1], y0, y1, id, name, tsel, '定稿青瓷' + (' lite' if lite else ''), W)
    h = max(a.height, b.height); o = Image.new('RGB', (a.width + b.width + 20, h), (255, 255, 255)); o.paste(a, (0, 0)); o.paste(b, (a.width + 20, 0))
    fn = f'{id}-{name}{sfx}.png'; o.save(f'{R}/{fn}'); ktag.log(fn, ra, dict(rb, off=a.width + 20)); print(fn, o.size); return fn
def bb(f, q, pad, d=S1, idx=None):
    rs = rj(d, f)[q]; rs = rs if idx is None else [rs[idx]]
    return min(r[1] for r in rs) - pad, max(r[1] + r[3] for r in rs) + pad
for lite in (False, True):
    g = lambda f: f + ('-lite' if lite else ''); B = lambda f: (g(f), 'B'); Bf = lambda f: (g(f), 'before')
    two('K01-1', 'aiask-今天先办分段滑块', Bf('today'), B('today'), 0, 130, ['.sg.on'], lite)
    two('K01-2', 'aiask-我的数分段滑块', Bf('mine'), B('mine'), 0, 130, ['.sg.on'], lite)
    two('K01-3', 'aiask-问AI分段滑块', Bf('ask-answer'), B('ask-answer'), 0, 130, ['.sg.on'], lite)
    y0, y1 = bb(g('ask-answer'), '.acts', 50); two('K02-1', 'aiask-回答卡动作胶囊', Bf('ask-answer'), B('ask-answer'), y0, y1, ['.pl'], lite)
    two('K03-1', 'aiask-今天先办当前步', Bf('today'), B('today'), 500, 1210, ['.tst.st-stuck'], lite)
    two('K04-1', 'aiask-今天先办去办按钮', Bf('today'), B('today'), 1210, 1500, ['.tbtn'], lite)
    y0, y1 = bb(g('ask-drawer'), '.sheet', 0); two('K05-1', 'aiask-点踩抽屉', Bf('ask-drawer'), B('ask-drawer'), y0 - 10, y1 + 10, ['.shb', '.rs .r.on'], lite)
    if not lite:
        y0, y1 = bb('ask-files', '.fcd', 20, idx=0); y1 = bb('ask-files', '.fcd', 20, idx=1)[1]
        two('K06-1', 'aiask-文件导出卡', ('ask-files', 'before'), ('ask-files', 'B'), y0, y1, ['.fb.pri', '.fb'])
        y0, y1 = bb('ask-files', '.fcd', 20, idx=2); two('K06-2', 'aiask-确认导出卡日期段', ('ask-files', 'before'), ('ask-files', 'B'), y0, y1, ['.fb.pri'])
        y0, y1 = bb('ask-files-undef', '.fcd', 20, idx=1); two('K06-3', 'aiask-导出undefined张', ('ask-files-undef', 'before'), ('ask-files', 'B'), y0, y1, ['.fb.pri'])
    else:
        y0, y1 = bb('ask-files-lite', '.fcd', 20, idx=0); y1 = bb('ask-files-lite', '.fcd', 20, idx=1)[1]
        two('K06-1', 'aiask-文件导出卡', ('ask-files-lite', 'before'), ('ask-files-lite', 'B'), y0, y1, ['.fb.pri'], True)
    y0, y1 = bb(g('ask-empty'), '.qp.imp', 40); y1 = bb(g('ask-empty'), '.pl', 60)[1]
    two('K07-1', 'aiask-缺数据动作行', Bf('ask-empty'), B('ask-empty'), y0, y1, ['.qp.imp', '.pl'], lite)
    two('K08-1', 'aiask-我的数库存卡', Bf('mine'), B('mine'), 300, 880, ['.sc-sand'], lite)
# K08-2：320pt（视口 640）压测帧：长名＋大数，库存卡与待开票卡
for lite in (False, True):
    f = 'stress-mine'; fl = 'mine-lite' if lite else f
    fn_b = ('mine-lite-320' if lite else 'stress-mine-320')
    rs = rj(S4, fn_b)['.sc']; y0 = min(r[1] for r in rs) - 40; y1 = max(r[1] + r[3] for r in rs) + 40
    two('K08-2', 'aiask-320pt库存卡与待开票卡', (fn_b, 'before'), (fn_b, 'B'), y0, y1, ['.sc'], lite, d=S4, W=640)
