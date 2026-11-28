# 拼图：改前｜方案A｜方案B 三栏，每栏 375pt（750px），左上角印编号。用法 python3 compose.py
import json, os, sys
from PIL import Image, ImageDraw, ImageFont
T = os.path.join(os.path.dirname(__file__), '..', '_tmp', 's1')
OUT = os.path.join(os.path.dirname(__file__), '..')
FONT = '/System/Library/Fonts/STHeiti Medium.ttc'
def font(n): return ImageFont.truetype(FONT, n)
def load(frame, v): return Image.open(os.path.join(T, f'{frame}__{v}.png')).convert('RGB')
def rects(frame, q): return json.load(open(os.path.join(T, f'{frame}__before.png.json'))).get(q, [])
def tag(img, text):
    d = ImageDraw.Draw(img); f = font(26); w = d.textlength(text, font=f)
    d.rounded_rectangle([10, 8, 10 + w + 24, 8 + 42], radius=21, fill=(32, 30, 40, 235)); d.text((22, 14), text, font=f, fill=(255, 255, 255))
def panel3(frame, y0, y1, code, lite=False):
    names = [('before', '改前'), ('B', '青瓷')]
    ims = []
    for v, nm in names:
        im = load(frame, v).crop((0, max(0, y0), 750, y1)); tag(im, f'{code} {nm}' + (' lite' if lite else '')); ims.append(im)
    W = 750 * 2 + 20; H = ims[0].height
    out = Image.new('RGB', (W, H), (255, 255, 255))
    for i, im in enumerate(ims): out.paste(im, (i * 770, 0))
    return out
def bbox(frame, q, pad=40):
    rs = rects(frame, q); y0 = min(r[1] for r in rs) - pad; y1 = max(r[1] + r[3] for r in rs) + pad; return y0, y1
def stack(ims):
    W = max(i.width for i in ims); H = sum(i.height for i in ims) + 16 * (len(ims) - 1)
    o = Image.new('RGB', (W, H), (255, 255, 255)); y = 0
    for i in ims: o.paste(i, (0, y)); y += i.height + 16
    return o
def save(img, name): img.save(os.path.join(OUT, name)); print(name, img.size)
specs = {}
for lite in (False, True):
    sfx = '-lite' if lite else ''
    lt = '-lite' if lite else ''
    g = lambda f: f + lt
    # K01 三屏顶部分段
    save(stack([panel3(g('today'), 0, 130, 'K01 今天先办', lite), panel3(g('mine'), 0, 130, 'K01 我的数', lite), panel3(g('ask-answer'), 0, 130, 'K01 问 AI', lite)]), f'K01-分段滑块{sfx}.png')
    y0, y1 = bbox(g('ask-answer'), '.acts', 50); save(panel3(g('ask-answer'), y0, y1, 'K02', lite), f'K02-回答卡动作胶囊{sfx}.png')
    save(panel3(g('today'), 500, 1210, 'K03', lite), f'K03-当前步{sfx}.png')
    save(panel3(g('today'), 1210, 1500, 'K04', lite), f'K04-去办主按钮{sfx}.png')
    y0, y1 = bbox(g('ask-drawer'), '.sheet', 0); save(panel3(g('ask-drawer'), y0 - 10, y1 + 10, 'K05', lite), f'K05-点踩抽屉{sfx}.png')
    y0, y1 = bbox(g('ask-files'), '.fcd', 20); save(panel3(g('ask-files'), y0, y1, 'K06', lite), f'K06-文件导出卡{sfx}.png')
    y0, y1 = bbox(g('ask-empty'), '.qp.imp', 40); y1 = bbox(g('ask-empty'), '.pl', 60)[1]; save(panel3(g('ask-empty'), y0, y1, 'K07', lite), f'K07-缺数据动作行{sfx}.png')
    save(panel3(g('mine'), 300, 880, 'K08', lite), f'K08-库存卡{sfx}.png')
