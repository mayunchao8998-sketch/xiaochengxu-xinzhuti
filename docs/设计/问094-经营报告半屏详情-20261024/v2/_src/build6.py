# -*- coding: utf-8 -*-
# 问111-B：渲染本版单图并合成「上一版｜本版」。用法：build6.py 9-01 9-02 … | extra
import sys, json
from sheets3 import *
from home2 import home_html
from PIL import Image, ImageDraw, ImageFont
H = os.path.join(OUT2, '_src', 'html')
RAW = os.path.join(OUT2, '_本版单图'); OLD = os.path.join(OUT2, '_上一版')
FR3 = [('正常', 'ok', False, False), ('lite', 'ok', True, False), ('失败', 'fail', False, False), ('额度用尽', 'quota', False, False), ('展开', 'ok', False, True)]
FONT = '/System/Library/Fonts/Hiragino Sans GB.ttc'
U_ = '建投物贸'
os.makedirs(RAW, exist_ok=True); os.makedirs(H, exist_ok=True)

def composite(base):
    new = Image.open(os.path.join(RAW, base + '.png')).convert('RGB')
    old = Image.open(os.path.join(OLD, base + '-上一版.png')).convert('RGB')
    w = new.size[0]; gap = 24; top = 56
    hh = max(new.size[1], old.size[1])
    cv = Image.new('RGB', (w * 2 + gap * 3, hh + top + gap), (236, 233, 227)); d = ImageDraw.Draw(cv)
    ft = ImageFont.truetype(FONT, 28)
    d.text((gap, 12), '上一版', font=ft, fill=(90, 94, 98)); d.text((gap * 2 + w, 12), '本版', font=ft, fill=(45, 120, 116))
    cv.paste(old, (gap, top)); cv.paste(new, (gap * 2 + w, top))
    cv.save(os.path.join(OUT2, base + '.png'))

def one3(S, V, state, lite, exp, base, period='本周', unit=None, D=None):
    D = D or D0
    html = page3(V, S, state, lite, exp, period, unit, False, home_html(D, period, bool(unit)), '')
    hp = os.path.join(H, base + '.html')
    with io.open(hp, 'w', encoding='utf-8') as f: f.write(html)
    h = dump_attr(hp)
    shoot2(hp, os.path.join(RAW, base + '.png'))
    composite(base)
    return h

if __name__ == '__main__':
    res = {}
    for a in sys.argv[1:]:
        if a == 'extra':
            for per in ['上周', '本月', '自选']:
                S = S01(DS[per], per); V = v01(DS[per], per)
                b = '9-01-毛利-期间-' + per
                res[b] = one3(S, V, 'ok', False, False, b, per, None, DS[per]); print(b, res[b], flush=True)
            DD = DU['本周']
            b = '单位领导-F4-毛利半屏'; res[b] = one3(S01(DD, '本周'), v01(DD, '本周'), 'ok', False, False, b, '本周', U_, DD); print(b, res[b], flush=True)
            b = '单位领导-F5-为什么半屏'; res[b] = one3(S05(DD, '本周'), v05(DD, '本周'), 'ok', False, False, b, '本周', U_, DD); print(b, res[b], flush=True)
        else:
            S, V = spec_for(a)
            for tag, st, lt, ex in FR3:
                b = '%s-%s-%s' % (S['id'], S['name'], tag)
                res[b] = one3(S, V, st, lt, ex, b); print(b, res[b], flush=True)
    json.dump(res, io.open(os.path.join(H, 'h6_%s.json' % '_'.join(sys.argv[1:3])), 'w', encoding='utf-8'), ensure_ascii=False)
