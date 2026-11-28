# -*- coding: utf-8 -*-
# 把定稿图（左，含改后+lite 两栏）与真渲染（右，普通帧+lite 帧）拼成并排 png。用法：python3 lab/compose_q366.py 渲染目录 输出目录
import io, os, sys
from PIL import Image, ImageDraw, ImageFont
R, O = sys.argv[1], sys.argv[2]
D = '/Users/machao/Desktop/交接清单/信箱/给审核/问353-前端/'
os.makedirs(O, exist_ok=True)
F = ImageFont.truetype('/System/Library/Fonts/Hiragino Sans GB.ttc', 28)
pairs = [('353-02-选人半屏-默认岗位分组', '02-选人半屏-按岗位'),
         ('353-02b-选人半屏-按单位分组', '02b-选人半屏-按单位'), ('353-03-选人半屏-搜索中', '03-选人半屏-搜索中'),
         ('353-04-代办中状态帧', None), ('353-05-选人半屏-搜无此人', '05-搜无此人')]
def fit(im, h):
    return im.resize((int(im.width * h / im.height), h))
for d, r in pairs:
    a = Image.open(D + d + '.png').convert('RGB')
    if r is None:
        fr = [Image.open(R + '/' + n + '.png').convert('RGB') for n in ('04a-我的页代办中', '04b-任务中心代办中', '04a-我的页代办中-lite', '04b-任务中心代办中-lite')]
    else:
        fr = [Image.open(R + '/' + r + '.png').convert('RGB'), Image.open(R + '/' + r + '-lite.png').convert('RGB')]
    H = 1500
    b = [fit(x, H) for x in fr]
    A = fit(a, H)
    W = A.width + 40 + sum(x.width + 20 for x in b) + 40
    c = Image.new('RGB', (W, H + 100), 'white'); dr = ImageDraw.Draw(c)
    x = 20; dr.text((x, 20), '改前定稿（' + d + '）', fill='black', font=F); c.paste(A, (x, 80)); x += A.width + 40
    dr.text((x, 20), '改后真渲染（真 wxml／wxss，普通帧｜.lite 帧）', fill='black', font=F)
    for im in b: c.paste(im, (x, 80)); x += im.width + 20
    c.save(O + '/' + (r or '04-代办中常驻条') + '-定稿对真渲染.png')
print('ok')
