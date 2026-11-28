# -*- coding: utf-8 -*-
# 320pt（视口 640）与 375pt（750）整帧并排：左 落地代码，右 定稿青瓷目标；并汇总溢出、遮挡、热区指标。
import io, json, os, glob
from PIL import Image, ImageDraw, ImageFont
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(D)
F = ImageFont.truetype('/System/Library/Fonts/STHeiti Medium.ttc', 22)
rows = []
for tag, dirs, W in (('375pt', ['s1', 's3'], 750), ('320pt', ['w1', 'w3'], 640)):
    out = R + '/' + tag; os.makedirs(out, exist_ok=True)
    for d in dirs:
        S = R + '/_tmp/' + d
        for f in sorted(glob.glob(S + '/*__before.png')):
            id_ = os.path.basename(f)[:-len('__before.png')]
            b = f[:-len('__before.png')] + '__B.png'
            if not os.path.exists(b): continue
            a = Image.open(f).convert('RGB'); c = Image.open(b).convert('RGB'); h = max(a.height, c.height)
            if h > 2400: h = 2400
            o = Image.new('RGB', (a.width + c.width + 20, h + 30), 'white'); o.paste(a.crop((0, 0, a.width, min(a.height, h))), (0, 30)); o.paste(c.crop((0, 0, c.width, min(c.height, h))), (a.width + 20, 30))
            dr = ImageDraw.Draw(o); dr.text((4, 2), id_ + ' ' + tag + ' 左 落地代码', fill='red', font=F); dr.text((a.width + 24, 2), '右 定稿青瓷', fill='red', font=F)
            o = o.resize((o.width // 2, o.height // 2)); o.save(f'{out}/{id_}.png')
            chk = json.load(open(f[:-4] + '.png.chk.json')) if os.path.exists(f[:-4] + '.png.chk.json') else {}
            chB = json.load(open(b + '.chk.json')) if os.path.exists(b + '.chk.json') else {}
            rj = json.load(open(f + '.json')) if os.path.exists(f + '.json') else {}
            dk = rj.get('[data-k]', [])
            small = [r for r in dk if r[3] < 88]
            rows.append((tag, id_, chk.get('checked', 0), len(chk.get('over', [])), len(chk.get('overlap', [])), len(chk.get('covered', [])), len(chk.get('wrap', [])), len(chk.get('undef', [])), len(dk), len(small)))
with io.open(R + '/指标.md', 'w', encoding='utf-8') as fh:
    fh.write('# 落地对照指标（落地代码帧；单位 rpx 即帧像素）\n\n')
    fh.write('| 视口 | 帧 | 检查节点 | 溢出 | 重叠 | 被盖 | 换行 | undefined | 目标控件数 | 可见高<88 的控件数（热区靠 ::after 外扩，d2588 核） |\n|---|---|---|---|---|---|---|---|---|---|\n')
    for r in rows: fh.write('| ' + ' | '.join(str(x) for x in r) + ' |\n')
print(len(rows), sum(r[3] for r in rows), sum(r[4] for r in rows), sum(r[5] for r in rows), sum(r[7] for r in rows))
