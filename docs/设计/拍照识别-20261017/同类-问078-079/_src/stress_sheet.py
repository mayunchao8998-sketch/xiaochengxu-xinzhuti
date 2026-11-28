# -*- coding: utf-8 -*-
import pickle, sys
from PIL import Image, ImageDraw, ImageFont, ImageChops
import glob
SP = '/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/t78/'
OUT = '/Users/machao/Desktop/小程序-新主体/docs/设计/拍照识别-20261017/同类-问078-079/'
res = pickle.load(open(SP + 'stress.pkl', 'rb'))
F = '/System/Library/Fonts/STHeiti Medium.ttc'
def font(n, i=0): return ImageFont.truetype(F, n)
rows = {}
for nm, v, raw, size, p in res: rows.setdefault(nm, {})[v] = (Image.frombytes('RGB', size, raw), p)
W = 640 * 2 + 48 + 80; H = 120 + sum(max(rows[k]['A'][0].height, rows[k]['B'][0].height) + 64 for k in rows) + 20
im = Image.new('RGB', (W, H), (233, 230, 225)); d = ImageDraw.Draw(im)
d.text((40, 30), '问078-079　320pt 压测（失败块文字不折行）', font=font(26, 2), fill=(37, 39, 42))
d.text((40, 76), '设备宽 320pt、2 倍屏（640px）。左：rpx 等比缩放；右：系统把字号抬到 12pt 下限', font=font(15), fill=(67, 70, 74))
y = 120
for k in rows:
    d.text((40, y), k, font=font(16, 2), fill=(37, 39, 42)); y += 32
    h = 0
    for j, v in enumerate('AB'):
        c, p = rows[k][v]; x = 40 + j * (640 + 48)
        im.paste(c, (x, y)); h = max(h, c.height)
        lines = p[0]['lines'] if p else '?'
        d.text((x + 8, y + c.height + 2), '失败字 %d 行' % lines if False else '失败字 %s 行' % lines, font=font(14), fill=(67, 70, 74))
    y += h + 32
im = im.crop((0, 0, W, y + 8)); im.save(OUT + '问078-079-压测-320pt.png'); print(im.size)
