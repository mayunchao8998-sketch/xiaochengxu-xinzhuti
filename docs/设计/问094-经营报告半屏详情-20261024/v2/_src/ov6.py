# -*- coding: utf-8 -*-
# 问111-B：总览（上一版｜本版）与清单
import csv, glob
from sheets3 import *
from PIL import Image, ImageDraw, ImageFont
RAW = os.path.join(OUT2, '_本版单图'); OLD = os.path.join(OUT2, '_上一版')
FONT = '/System/Library/Fonts/Hiragino Sans GB.ttc'
ft = ImageFont.truetype(FONT, 26); fs = ImageFont.truetype(FONT, 20)
tw = 260; cols = 4; items = []
for sid in IDS:
    S = spec_for(sid)[0]; b = '%s-%s-正常' % (S['id'], S['name'])
    pair = []
    for p in (os.path.join(OLD, b + '-上一版.png'), os.path.join(RAW, b + '.png')):
        im = Image.open(p).convert('RGB'); im = im.crop((0, 780, im.size[0], im.size[1])); pair.append(im.resize((tw, int(im.size[1] * tw / im.size[0]))))
    items.append((S, pair))
ch = max(max(i.size[1] for i in pr) for _, pr in items) + 56; rows = (len(items) + cols - 1) // cols
cw = tw * 2 + 36
cv = Image.new('RGB', (cols * (cw + 20) + 20, rows * ch + 90), (236, 233, 227)); d = ImageDraw.Draw(cv)
d.text((20, 20), '问094-9 第三版总览：17 个半屏（正常帧，半屏部分；左上一版，右本版）。编号只在图外', font=ft, fill=(37, 39, 42))
for k, (S, pr) in enumerate(items):
    x = 20 + (k % cols) * (cw + 20); y = 80 + (k // cols) * ch
    d.text((x, y + 6), '%s %s' % (S['id'], S['name']), font=fs, fill=(37, 39, 42))
    cv.paste(pr[0], (x, y + 40)); cv.paste(pr[1], (x + tw + 36, y + 40))
cv.save(os.path.join(OUT2, '00-总览.png')); print('总览', cv.size)
with io.open(os.path.join(OUT2, '清单.csv'), 'w', encoding='utf-8-sig', newline='') as f:
    w = csv.writer(f); w.writerow(['编号', '半屏', '帧', '文件', 'AI句(正常帧)', '失败/额度帧一句话', '主操作'])
    for sid in IDS:
        S, V = spec_for(sid)
        for tag in ['正常', 'lite', '失败', '额度用尽', '展开']:
            b = '%s-%s-%s' % (S['id'], S['name'], tag)
            w.writerow([S['id'], S['name'], tag, b + '.png', V['ai'] if tag == '正常' else '', V['prog'] if tag in ('失败', '额度用尽') else '', S['main']])
print('清单 ok')
