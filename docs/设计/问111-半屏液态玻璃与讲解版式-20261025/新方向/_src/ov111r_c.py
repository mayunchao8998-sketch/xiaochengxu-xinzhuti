# -*- coding: utf-8 -*-
import io, glob, os
from PIL import Image, ImageDraw, ImageFont
D = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
fs = sorted(glob.glob(os.path.join(D, '问111-R-P[1-6]-*.png')), key=lambda p: int(os.path.basename(p).split('-')[2][1:]))
fs = [f for f in fs if '总览' not in f]
W = 1000
ims = []
for f in fs:
    im = Image.open(f).convert('RGB'); r = W / im.size[0]
    ims.append((os.path.basename(f)[:-4], im.resize((W, int(im.size[1] * r)), Image.LANCZOS)))
cols = 3; gap = 40; top = 120
rows = [ims[i:i + cols] for i in range(0, len(ims), cols)]
hs = [max(i[1].size[1] for i in r) + 70 for r in rows]
cv = Image.new('RGB', (cols * W + (cols + 1) * gap, top + sum(hs) + gap), (0xD6, 0xD3, 0xCD))
d = ImageDraw.Draw(cv)
F = '/System/Library/Fonts/Hiragino Sans GB.ttc'
d.text((gap, 30), '问111-R 总览　问108 P1 至 P6 新方向', font=ImageFont.truetype(F, 48), fill=(40, 40, 40))
y = top
for r, h in zip(rows, hs):
    for k, (n, im) in enumerate(r):
        x = gap + k * (W + gap)
        d.text((x, y), n.replace('问111-R-', ''), font=ImageFont.truetype(F, 32), fill=(70, 70, 70))
        cv.paste(im, (x, y + 56))
    y += h
cv.save(os.path.join(D, '问111-R-总览-问108.png'))
print(cv.size)
