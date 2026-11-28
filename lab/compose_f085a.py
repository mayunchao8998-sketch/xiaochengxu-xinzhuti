# -*- coding: utf-8 -*-
# 问085 甲路对照图拼接：左定稿右落地。用法：python3 lab/compose_f085a.py <渲染目录> <输出目录>
import io, sys, os
from PIL import Image, ImageDraw, ImageFont
R, O = sys.argv[1], sys.argv[2]
P = 'docs/设计/逐页规格-20261002/预览/'
def font(n):
    for f in ['/System/Library/Fonts/PingFang.ttc', '/System/Library/Fonts/STHeiti Medium.ttc', '/Library/Fonts/Arial Unicode.ttf']:
        try: return ImageFont.truetype(f, n)
        except Exception: pass
    return ImageFont.load_default()
def op(p): return Image.open(p).convert('RGB')
def pair(name, left, right, lcap, rcap, H=880):
    def fit(im): return im.resize((max(1, int(im.width * H / im.height)), H), Image.LANCZOS)
    l, r = fit(left), fit(right)
    g = 32; top = 112
    W = Image.new('RGB', (l.width + r.width + g * 3, H + top + 24), (246, 245, 242))
    d = ImageDraw.Draw(W); f = font(26); f2 = font(18)
    d.text((g, 12), '左 定稿', fill=(40, 40, 40), font=f); d.text((g, 52), lcap, fill=(90, 90, 90), font=f2)
    d.text((g * 2 + l.width, 12), '右 落地', fill=(40, 40, 40), font=f); d.text((g * 2 + l.width, 52), rcap, fill=(90, 90, 90), font=f2)
    W.paste(l, (g, top)); W.paste(r, (g * 2 + l.width, top))
    W.save(os.path.join(O, name + '.png')); print(name, W.size)
def rr(n, box=None):
    im = op(os.path.join(R, n + '.png'))
    return im.crop(box) if box else im
os.makedirs(O, exist_ok=True)
lk = op(P + '24-lookup.png'); oi = op(P + '24-outimport.png'); a5 = op(P + '26-aistats-分图A.png'); s8 = op(P + '08-销售计划页.png'); n19 = op(P + '19-全站数串标准排法.png')
pair('甲e1-lookup出错行-左定稿右落地', lk.crop((1405, 60, 1815, 905)), rr('e1', (0, 0, 750, 1624)), '24-lookup 读取失败帧', 'lookup 出错态 375pt')
pair('甲e2-outimport核对-左定稿右落地', oi.crop((945, 55, 1345, 905)), rr('e2', (0, 0, 750, 1624)), '24-outimport 核对（有数据）帧', 'outimport 核对 375pt')
pair('甲e5-aistats-左定稿右落地', a5.crop((25, 60, 430, 905)), rr('e5', (0, 0, 750, 1624)), '26-aistats 默认（领导）帧', 'aistats 领导 375pt')
pair('甲c08-销售计划-左定稿右落地', s8.crop((25, 60, 430, 905)), rr('s08', (0, 0, 750, 1624)), '08-销售计划 计划池正常态', 'salesplan 计划池 375pt')
pair('甲c19-add-dock数格-左定稿右落地', n19.crop((38, 65, 433, 895)), rr('add', (0, 0, 750, 1624)), '19-A 数量串＝数格（标签上、数字下）', 'add 入库页 dock 数格')
pair('甲c19-plan-交货地区数格-左定稿右落地', n19.crop((38, 65, 433, 895)), rr('plan', (0, 0, 750, 1300)), '19-A 数量串＝数格（标签上、数字下）', 'plan 交货地区地区｜运费数格')
pair('甲c19-approve-区块标题-左定稿右落地', n19.crop((1448, 65, 1843, 895)), rr('approve', (0, 0, 750, 1624)), '19-D 区块标题＝标题左、右侧小件数＋主数', 'approve 需用计划标题 N 条')
pair('甲d-unitstock详情-左定稿右落地', op(P + '20-单位寄存货-详情-单帧.png').crop((0, 20, 450, 850)), rr('d20', (0, 0, 750, 1624)), '20-单位寄存货-详情 单帧', 'unitstock/detail 375pt')
pair('甲i-P128d-业务经理位置-左定稿右落地', op('docs/设计/运维代录选业务经理-20261004/图1-三页位置.png').crop((1680, 195, 2450, 1000)), rr('p128', (0, 0, 750, 1624)), '图1 ③ 确认页：业务经理在公司行之下', 'plan 确认客户计划 375pt')
big = op('docs/设计/我的页业务工具重做-20261006/总览.png')
pair('甲i-P126d-设置卡-左定稿右落地', big.crop((40, 5350, 410, 5445)), rr('mine', (0, 760, 750, 920)), '总览 方向三 运维：设置｜我的最近操作›并排两列', 'mine 设置卡 375pt', H=240)
