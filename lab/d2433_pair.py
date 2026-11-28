# -*- coding: utf-8 -*-
# 改前｜改后并排：页眉写编号角标与两边提交号（页眉在屏幕之外），两侧屏幕图原样不压字。
# 用法：python3 lab/d2433_pair.py <改前.png> <改后.png> <输出.png> <编号> <改前提交> <改后提交>
import io, sys
from PIL import Image, ImageDraw, ImageFont
b, a, o, no, cb, ca = sys.argv[1:7]
fp = None
for p in ['/System/Library/Fonts/PingFang.ttc', '/System/Library/Fonts/STHeiti Medium.ttc']:
    try:
        fp = ImageFont.truetype(p, 26); break
    except Exception:
        pass
fp = fp or ImageFont.load_default()
L, R = Image.open(b).convert('RGB'), Image.open(a).convert('RGB')
GAP, H = 24, 64
W = L.width + R.width + GAP
out = Image.new('RGB', (W, H + max(L.height, R.height)), (28, 28, 26))
d = ImageDraw.Draw(out)
d.rounded_rectangle((12, 12, 12 + 24 + len(no) * 16, 52), radius=12, fill=(70, 89, 78))
d.text((24, 16), no, fill=(255, 255, 255), font=fp)
x0 = 12 + 24 + len(no) * 16 + 20
d.text((x0, 16), u'改前 ' + cb, fill=(235, 200, 170), font=fp)
d.text((L.width + GAP + 12, 16), u'改后 ' + ca, fill=(190, 230, 200), font=fp)
out.paste(L, (0, H)); out.paste(R, (L.width + GAP, H))
out.save(o)
