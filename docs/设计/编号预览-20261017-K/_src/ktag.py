# 角标一律放在截图外侧：左侧留白栏（G）放子号角标＋引线，顶部留白栏（H0）放栏头；角标永不落在页面内容上。
import json, os
from PIL import Image, ImageDraw, ImageFont
G, H0 = 92, 50
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOG = R + '/_tmp/tagcheck.json'
F = lambda n: ImageFont.truetype('/System/Library/Fonts/STHeiti Medium.ttc', n)
DARK = (32, 30, 40)
def wrap(im, header, marks, id):
    """im：已裁好的页面内容；marks：内容坐标系下的控件矩形 [x,y,w,h]。返回 (新图, 记录)。"""
    W, H = im.size; out = Image.new('RGB', (G + W, H0 + H), (255, 255, 255)); out.paste(im, (G, H0)); d = ImageDraw.Draw(out)
    tw = d.textlength(header, font=F(22)); hb = [8, 8, 8 + tw + 24, 8 + 34]
    d.rounded_rectangle(hb, radius=17, fill=DARK); d.text((20, 13), header, font=F(22), fill=(255, 255, 255))
    ys = sorted(set(round(m[1] + m[3] / 2) for m in marks)); cy = []
    for y in ys:
        if cy and abs(y - cy[-1]) < 20: continue
        cy.append(y)
    tags = []; last = H0 - 6
    for y in cy:
        ty = max(y + H0 - 12, last + 30); last = ty
        t = id; w = d.textlength(t, font=F(16)); box = [6, ty, 6 + w + 16, ty + 24]
        d.line([box[2], ty + 12, G - 2, ty + 12], fill=DARK, width=2); d.ellipse([G - 6, ty + 8, G + 2, ty + 16], fill=DARK)
        d.rounded_rectangle(box, radius=12, fill=DARK); d.text((14, ty + 3), t, font=F(16), fill=(255, 255, 255)); tags.append(box)
    rec = {'canvas': [out.width, out.height], 'content': [G, H0, G + W, H0 + H], 'header': hb, 'tags': tags}
    return out, rec
def log(fn, a, b):
    try: db = json.load(open(LOG))
    except Exception: db = {}
    db[fn] = [a, b]; json.dump(db, open(LOG, 'w'))
