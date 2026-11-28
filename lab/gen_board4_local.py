# -*- coding: utf-8 -*-
# 看板首屏第三、四幕三张图打进本包（2026-10-06 审核派 wfa B1：云存储传不上，主包挪出 register、approve 两个低频页腾地方）。
# 源：docs/设计/首屏山西古建-20261004/上云素材/（设计定稿出图）；出：miniprogram/images/board4/。
# 压法（并排对照定稿，肉眼不应明显变差）：
#   乔家 qj      750 宽原尺寸，webp q65、alpha q60（底图几乎全不透明，alpha 损失看不出）
#   平遥底景     上方 462px 全透明裁掉，1500→560 宽，webp q50；alpha 先均匀量化成 64 档再无损存（墨色整片在 alpha 渐变里，
#                libwebp 的 alpha q60/q70 出明显横条纹；64 档每档 4/255，并排看不出，体积 47.8KB→32.5KB）
#   平遥城楼 pj-b 1160→580 宽（显示 580rpx，正好 2 倍图），webp q65、alpha q60
# 2026-10-11 真机反馈：真机不渲染本地 webp，出图改 PNG（256 色带透明，FASTOCTREE＋抖动）；上面的 webp 参数只剩落盘前的有损过程。
# 用法：python3 lab/gen_board4_local.py   （需 Pillow；重复运行结果一致）
import os
import numpy as np
from PIL import Image
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = os.path.join(root, 'docs/设计/首屏山西古建-20261004/上云素材')
out = os.path.join(root, 'miniprogram/images/board4')
os.makedirs(out, exist_ok=True)
SPEC = [  # 名, 裁切框, 出宽, 色数（10-11 主包超 1.85MB 上限 34KB，乔家、平遥底景收到 128 色）, 备用
    ('qj', None, 750, 128, 60),
    ('pj-ink', (0, 462, 1500, 1840), 560, 128, 100),   # alpha 64 档，见上
    ('pj-b', None, 580, 256, 60),
]
for n, crop, w, q, aq in SPEC:
    im = Image.open(os.path.join(src, n + '.webp'))
    if n == 'pj-ink': assert im.getchannel('A').getbbox()[1] >= 462, '平遥底景上方不再全透明，裁切框要重核'
    if crop: im = im.crop(crop)
    im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    if n == 'pj-ink':
        a = np.array(im).astype(float); st = 255 / 63.0
        a[..., 3] = np.round(a[..., 3] / st) * st
        im = Image.fromarray(np.clip(np.round(a), 0, 255).astype('uint8'))
    p = os.path.join(out, n + '.png')
    im.quantize(colors=q, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG).save(p, optimize=True)
    print('%s %dx%d %d 字节' % (n, im.width, im.height, os.path.getsize(p)))
