# -*- coding: utf-8 -*-
import sys, os, json
from build2 import *
res = {}
def shoot_page(html, base, h=914):
    hp = os.path.join(H, base + '.html')
    with io.open(hp, 'w', encoding='utf-8') as f: f.write(html)
    ht = dump_attr(hp) if h == 914 else 0
    shoot2(hp, os.path.join(OUT2, base + '.png'), 391, h)
    return ht
# 主页全长（公司领导、各期间；单位领导）
for per in ['本周', '上周', '本月', '自选']:
    S = S01(DS[per], per)
    html = page_html(S, 'ok', False, False, per, None, False, home_html(DS[per], per, False), '')
    html = html.replace('<body class="', '<body class="full ', 1).replace('<b>问094-9-01</b>毛利', '<b>问094-9</b>主页 · ' + per)
    shoot_page(html, '00-主页-公司领导-%s' % per, 3000); print('home', per, flush=True)
# 期间帧：9-01 上周/本月/自选
for per in ['上周', '本月', '自选']:
    S = S01(DS[per], per)
    b, h = one(S, '期间-' + per, 'ok', False, False, per, None, DS[per], '9-01-毛利-期间-' + per); res[b] = h; print(b, h, flush=True)
# 单位领导 F1-F5
U_ = '建投物贸'
for tag, per in [('F1-本周主页', '本周'), ('F2-本月主页', '本月'), ('F3-上周主页', '上周')]:
    DD = DU[per]; S = S01(DD, per)
    html = page_html(S, 'ok', False, False, per, U_, False, home_html(DD, per, True), '')
    html = html.replace('<body class="', '<body class="full ', 1).replace('<b>问094-9-01</b>毛利', '<b>问094-9</b>主页 · ' + per)
    shoot_page(html, '单位领导-' + tag, 3000); print(tag, flush=True)
DD = DU['本周']
b, h = one(S01(DD, '本周'), 'F4-毛利半屏', 'ok', False, False, '本周', U_, DD, '单位领导-F4-毛利半屏'); res[b] = h; print(b, h)
b, h = one(S05(DD, '本周'), 'F5-为什么半屏', 'ok', False, False, '本周', U_, DD, '单位领导-F5-为什么半屏'); res[b] = h; print(b, h)
json.dump(res, io.open(os.path.join(H, 'h_extra.json'), 'w', encoding='utf-8'), ensure_ascii=False)
# 裁掉长图下方的底色
from PIL import Image
import glob
for n in glob.glob(os.path.join(OUT2, '00-主页-*.png')) + glob.glob(os.path.join(OUT2, '单位领导-F[123]*.png')):
    im = Image.open(n).convert('RGB'); w, h = im.size
    bg = im.getpixel((2, h - 2)); y = h - 2
    while y > 0 and sum(abs(a - b) for a, b in zip(im.getpixel((2, y)), bg)) < 6: y -= 1
    im.crop((0, 0, w, min(h, y + 2))).save(n); print('裁', os.path.basename(n), y + 2)
