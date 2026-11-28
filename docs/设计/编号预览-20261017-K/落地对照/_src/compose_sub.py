# 他页子号图：改前｜青瓷 两栏；栏头印「编号 页面名 改前/青瓷」，每个改动控件旁印小号深色子号角标（不压字）。
import json, os, sys
from PIL import Image, ImageDraw, ImageFont
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(D); S = R + '/_tmp/s3'
F = lambda n: ImageFont.truetype('/System/Library/Fonts/STHeiti Medium.ttc', n)
meta = json.load(open(S + '/meta.json'))['meta']; out = []
sys.path.insert(0, D); import ktag
def col(id, name, v):
    im = Image.open(f'{S}/{id}__{v}.png').convert('RGB'); rj = json.load(open(f'{S}/{id}__before.png.json'))
    k = rj['#k'][0]; bot = max([k[1] + k[3]] + [r[1] + r[3] + 24 for r in rj['[data-k]']]); im = im.crop((0, 0, 750, min(im.height, bot)))
    return ktag.wrap(im, f'{id} {name} ' + ('落地' if v == 'before' else '定稿青瓷'), [list(r) for r in rj['[data-k]']], id)
for m in meta:
    (a, ra) = col(m['id'], m['name'], 'before'); (b, rb) = col(m['id'], m['name'], 'B'); h = max(a.height, b.height)
    o = Image.new('RGB', (a.width + b.width + 20, h), (255, 255, 255)); o.paste(a, (0, 0)); o.paste(b, (a.width + 20, 0))
    fn = f"{m['id']}-{m['name']}.png"; o.save(f'{R}/{fn}'); out.append(fn); ktag.log(fn, ra, dict(rb, off=a.width + 20))
json.dump(out, open(S + '/files.json', 'w'), ensure_ascii=False)
print(len(out))
