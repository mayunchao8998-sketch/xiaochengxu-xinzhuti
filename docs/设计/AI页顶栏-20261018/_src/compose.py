# -*- coding: utf-8 -*-
# 问081 合成：改前｜改后，标注编号在手机外
import io, json, os, hashlib
from PIL import Image, ImageDraw, ImageFont
SP = os.path.dirname(os.path.abspath(__file__))
OUT = '/Users/machao/Desktop/小程序-新主体/docs/设计/AI页顶栏-20261018'
FP = '/System/Library/Fonts/PingFang.ttc'
def F(n, i=0):
    try: return ImageFont.truetype(FP, n, index=i)
    except Exception: return ImageFont.truetype('/System/Library/Fonts/STHeiti Medium.ttc', n)
BG = (221, 217, 210); INK = (52, 48, 42); GR = (110, 104, 94); AC = (66, 146, 150)
IDX = {'e': 0, 'c': 1, 'ei': 2, 'ci': 3, 'g': 4, 'ge': 5, 'l': 6, 'le': 7, 'li': 8}
def load(v, w):
    d = json.load(io.open('%s/m_%s_%d.json' % (SP, v, w), encoding='utf-8'))
    im = Image.open('%s/s_%s_%d.png' % (SP, v, w)).convert('RGB')
    return d, im
def crop(d, im, key):
    o = d[IDX[key]]; l, t, r, b = o['phone']; m = 14
    return im.crop((int((l - m) * 2), int((t - m) * 2), int((r + m) * 2), int((b + m) * 2))), o, m
def mid(o, k, j=0):
    r = o['el'][k][j]['r']; return (r[1] + r[3]) / 2 - o['phone'][1]
def marks(o, kind, key):
    ms = []
    if kind == 'b':
        gh = o['el']['ghost']
        if gh: ms.append(('1', (gh[0]['r'][1] + gh[-1]['r'][3]) / 2 - o['phone'][1]))
        if o['el']['incogtag']: ms.append(('2', mid(o, 'incogtag')))
        if o['el']['newc']: ms.append(('3', mid(o, 'newc')))
    else:
        ms.append(('1', mid(o, 'chathd')))
        bar = o['el']['bar'][0]['r']
        ms.append(('2', bar[1] - 40 - o['phone'][1]))
    return ms
def pair(num, title, keys, w, legend, name):
    cells = []
    for k in keys:
        db, ib = load('before', w); da, ia = load('after', w)
        cb, ob, m = crop(db, ib, k); ca, oa, _ = crop(da, ia, k)
        cells.append((cb, ob, ca, oa, m))
    pw, ph = cells[0][0].size
    gap = 120; side = 70; top = 150; bot = 40 + 36 * len(legend) + 20
    W = side + len(cells) * (2 * pw + gap + 100) + 20
    H = top + ph + bot
    BGc = cells[0][0].getpixel((3, 3))
    im = Image.new('RGB', (W, H), BGc); dr = ImageDraw.Draw(im)
    dr.text((side, 36), '问081-%s  %s' % (num, title), font=F(40, 2), fill=INK)
    dr.text((side, 92), '宽 %d rpx（%s）' % (w, '375pt' if w == 750 else '320pt'), font=F(26), fill=GR)
    x = side
    for (cb, ob, ca, oa, m), k in zip(cells, keys):
        for lab, c, o, kind in (('改前', cb, ob, 'b'), ('改后', ca, oa, 'a')):
            dr.text((x + pw // 2 - 28, top - 44), lab, font=F(30, 2), fill=INK)
            im.paste(c, (x, top))
            for n, yy in marks(o, kind, k):
                cx = x + pw + 34; cy = top + int((yy + m) * 2)
                dr.line((x + pw - 6, cy, cx - 22, cy), fill=GR, width=2)
                dr.ellipse((cx - 22, cy - 22, cx + 22, cy + 22), fill=INK)
                dr.text((cx - 9, cy - 19), n, font=F(32, 2), fill=(255, 255, 255))
            x += pw + (gap if kind == 'b' else 100)
    y = top + ph + 30
    for ln in legend:
        dr.text((side, y), ln, font=F(28), fill=INK); y += 36
    p = os.path.join(OUT, name); im.save(p)
    return p
if __name__ == '__main__':
    P = []
    P.append(pair('1', '空会话首屏', ['e'], 750, ['改前 1：两个圆钮在输入栏上方左侧，上下间距与左边距不一致', '改后 1：顶部一排左历史、右无痕；空会话无「新对话」；2：输入栏上方腾空'], '问081-1-空会话首屏.png'))
    P.append(pair('2', '会话中', ['c'], 750, ['改前 1：输入栏上方的两圆钮；3：顶部「新对话」胶囊孤立在右上', '改后 1：顶部一排三件，历史在左、无痕与新对话在右；2：输入栏上方腾空'], '问081-2-会话中.png'))
    P.append(pair('3', '无痕开（会话中）', ['ci'], 750, ['改前 1：无痕钮点亮；2：另有独立「无痕」标签，两处重复', '改后 1：独立标签合并进无痕钮，开启时变为图标加「无痕」字的深色胶囊；2：输入栏上方腾空'], '问081-3-无痕开会话中.png'))
    P.append(pair('4', '无痕开（空会话）', ['ei'], 750, ['改前 1：无痕钮点亮；2：独立「无痕」标签', '改后 1：无痕胶囊在右上，无「新对话」；2：输入栏上方腾空'], '问081-4-无痕开空会话.png'))
    P.append(pair('5', '客户岗位', ['g'], 750, ['改前 1：客户也看到无痕钮（服务端对客户并不生效）', '改后 1：客户只有左历史、右新对话，无无痕；2：输入栏上方腾空'], '问081-5-客户岗位.png'))
    P.append(pair('6', '降级帧（lite）', ['l'], 750, ['改前 1：降级下的两圆钮；3：新对话', '改后 1：降级为实底加细边、无模糊；2：输入栏上方腾空'], '问081-6-降级帧.png'))
    P.append(pair('7', '降级帧无痕开', ['li'], 750, ['改前 1：降级无痕钮；2：独立「无痕」标签', '改后 1：降级深灰实底的无痕胶囊；2：输入栏上方腾空'], '问081-7-降级无痕开.png'))
    P.append(pair('8', '窄屏 640 rpx：会话中与无痕开', ['c', 'ci'], 640, ['改前 1：输入栏上方两圆钮', '改后 1：窄屏顶部一排不挤不叠；2：输入栏上方腾空'], '问081-8-窄屏640.png'))
    for p in P: print(p, hashlib.md5(open(p, 'rb').read()).hexdigest())
