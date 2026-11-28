# -*- coding: utf-8 -*-
# 给渲染图上沿加一条页眉（写提交号、生成时间等），页眉在屏幕内容之外，不压任何页面像素。
# 用法：python3 lab/d2433_hdr.py <png> <页眉文字>
import io, sys
from PIL import Image, ImageDraw, ImageFont
p, text = sys.argv[1], sys.argv[2]
im = Image.open(p).convert('RGB')
fonts = ['/System/Library/Fonts/PingFang.ttc', '/System/Library/Fonts/STHeiti Medium.ttc', '/Library/Fonts/Arial Unicode.ttf']
f = None
for fp in fonts:
    try:
        f = ImageFont.truetype(fp, 20); break
    except Exception:
        pass
f = f or ImageFont.load_default()
w = im.width
lines, cur = [], ''
for ch in text:
    if ImageDraw.Draw(im).textlength(cur + ch, font=f) > w - 24:
        lines.append(cur); cur = ch
    else:
        cur += ch
lines.append(cur)
H = 12 + 28 * len(lines)
out = Image.new('RGB', (w, im.height + H), (28, 28, 26))
d = ImageDraw.Draw(out)
for i, l in enumerate(lines):
    d.text((12, 8 + 28 * i), l, fill=(235, 235, 230), font=f)
out.paste(im, (0, H))
out.save(p)
