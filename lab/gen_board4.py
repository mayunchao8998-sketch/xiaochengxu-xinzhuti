# -*- coding: utf-8 -*-
# 看板首屏四幕轮播（白塔、上海三件套、乔家大院、平遥古城）的 CSS 块：从设计的生成器（docs/设计/首屏山西古建-20261004/_src/gen.py）
# 现取 rpx 版，写进 pages/stock/index.wxss 的 BOARD4 标记之间。只在看板（客户现货首屏不变）。
# 用法：python3 lab/gen_board4.py   （重复运行幂等）
import os, re, sys, base64
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = os.path.join(root, 'docs/设计/首屏山西古建-20261004/_src')
sys.path.insert(0, src); os.chdir(src)
import gen
gen.px = lambda c: c   # 设计预览折半成 px；小程序要 rpx 原值
# 三张大图（平遥底景、平遥城楼、乔家大院）做成 image 元素，2026-10-06 起打进本包 miniprogram/images/board4/（lab/gen_board4_local.py 由上云素材压出），
# wxss 只留版面、动效、光带（小 SVG）、灯笼、驼队。平遥底景上方 462px（231rpx）全透明，裁掉，故高 920→689rpx、底边不变。
pj = gen.new_css('live')
bd = re.search(r'\.sjh-bd-pj\{[^}]*\}', pj).group(0)
geo = re.search(r'\.sjh-pj\{ right:(\S+?)rpx; bottom:(\S+?)rpx; width:(\S+?)rpx; height:(\S+?)rpx; animation:(\S+?);', pj)
r, bt, w, h, an = geo.groups()
mine = ('.sjh-pj-b{ position:absolute; right:%srpx; bottom:%srpx; width:%srpx; height:%srpx; animation:%s; }\n'
        '.sjh-ink-pj{ position:absolute; left:0; right:0; bottom:100rpx; width:750rpx; height:689rpx; }\n' % (r, bt, w, h, an))
qj = gen.qj_css('live')
qj = re.sub(r'\.sjh-qj-img\{[^}]*\}\n', '.sjh-qj-img{ position:absolute; left:0; top:0; width:100%; height:100%; mix-blend-mode:multiply; }\n', qj)   # 用户 10-04 定 A 案（正片叠底），B 不留
qj = re.sub(r'\.qA \.sjh-qj-img\{[^}]*\}\n?', '', qj)
qj = re.sub(r'\.qB \.sjh-qj-img\{[^}]*\}\n?', '', qj)
qj = qj.replace('sjhswing', 'sjhqjswing')   # 红灯笼关键帧不与 app.wxss 现有的 sjhswing（客户页旧灯笼）同名
mine += ('.sjh-band{ position:absolute; pointer-events:none; background-repeat:no-repeat; background-position:center bottom; background-size:auto 100%; }\n'
         '.lite .sjh-qj,.lite .sjh-pj-b,.lite .sjh-ln{ animation:none; }\n'
         '.lite .sjh-band,.lite .sjh-qj-bd{ display:none; }\n')
css = '\n'.join([mine, bd, gen.camel_css(), qj])
css = re.sub(r'\bdiv\b(?=\s*[,{])', 'view', css)   # wxss 没有 div
css = css.replace('.sjh-cm view,.sjh-cm div', '.sjh-cm view')
head = '/* ===== BOARD4 begin：看板首屏四幕（白塔、上海三件套、乔家大院、平遥古城）。由 lab/gen_board4.py 生成，勿手改；改设计后重跑 ===== */\n'
block = head + css.strip() + '\n/* ===== BOARD4 end ===== */\n'
p = os.path.join(root, 'miniprogram/pages/stock/index.wxss')
s = open(p, encoding='utf-8').read()
s = re.sub(r'/\* ===== BOARD4 begin.*?BOARD4 end ===== \*/\n?', '', s, flags=re.S)
open(p, 'w', encoding='utf-8').write(s.rstrip('\n') + '\n\n' + block)
print('写 pages/stock/index.wxss BOARD4 块 %d 字节' % len(block))
