# -*- coding: utf-8 -*-
# 自查：probe 透出、md5、总览、期间对照、清单.csv
import io, os, sys, csv, hashlib, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageStat, ImageDraw, ImageFont
import gen, gen2
from gen2 import CARDS, slug
OUT = gen.OUT
# 1 probe：条纹底上取面板区域列向标准差；玻璃版须明显高于 lite 版
rows = []
for c in CARDS:
    s = slug(c)
    a = Image.open(os.path.join(OUT, '_src/probe', s + '-p.png')).convert('RGB')
    b = Image.open(os.path.join(OUT, '_src/probe', s + '-pl.png')).convert('RGB')
    box = (20, 900, 760, 940)  # 面板上部抓手附近的数格区外侧，取一条横带
    def sd(im):
        w, h = im.size
        reg = im.crop((20, int(h * 0.62), w - 20, int(h * 0.62) + 24)).convert('L')
        return ImageStat.Stat(reg).stddev[0]
    rows.append((c['id'], round(sd(a), 1), round(sd(b), 1)))
bad = [r for r in rows if r[1] <= r[2] + 1]
print('probe 玻璃 vs lite（标准差）样例', rows[:4], '未透出', bad)
# 2 md5
allp = sorted(glob.glob(os.path.join(OUT, '问094-*.png')))
seen = {}
for p in allp:
    seen.setdefault(gen.md5(p), []).append(os.path.basename(p))
dups = [v for v in seen.values() if len(v) > 1]
print('图', len(allp), '重复 md5 组', dups)
# 3 总览：卡片 -> 编号 缩略图拼图
ids = [c for c in CARDS]
th = []
for c in ids:
    im = Image.open(os.path.join(OUT, slug(c) + '.png')).convert('RGB')
    im = im.resize((260, int(im.size[1] * 260 / im.size[0])))
    th.append((c, im))
cols = 6
cw, ch = 280, th[0][1].size[1] + 44
rowsn = (len(th) + cols - 1) // cols
canvas = Image.new('RGB', (cols * cw + 20, rowsn * ch + 60), (236, 233, 227))
d = ImageDraw.Draw(canvas)
fnt = ImageFont.truetype('/System/Library/Fonts/Hiragino Sans GB.ttc', 18)
fnt2 = ImageFont.truetype('/System/Library/Fonts/Hiragino Sans GB.ttc', 26)
d.text((20, 14), '问094 经营报告半屏详情总览（卡片 → 半屏）', font=fnt2, fill=(40, 42, 46))
for i, (c, im) in enumerate(th):
    x = 20 + (i % cols) * cw; y = 60 + (i // cols) * ch
    d.text((x, y), '问094-%s %s' % (c['id'], c['name']), font=fnt, fill=(40, 42, 46))
    canvas.paste(im, (x, y + 28))
canvas.save(os.path.join(OUT, '00-总览.png'))
# 4 清单
with io.open(os.path.join(OUT, '清单.csv'), 'w', encoding='utf-8-sig', newline='') as f:
    w = csv.writer(f)
    w.writerow(['编号', '卡片', '锚点（底层页面位置）', '点开现状', '半屏字段', '数据来源（文件:行）', 'AI 块内容', 'AI 数据来源', '调用时机与缓存', '失败帧', '额度用尽帧', '半屏高度（点，页高 874）'])
    hs = __import__('json').load(io.open(os.path.join(OUT, '_src/heights.json'), encoding='utf-8'))
    for c in CARDS:
        fields = '；'.join([x['t'] if x['k'] == 'sec' else ('数格:' + '、'.join(y['l'] for y in x['cs']) if x['k'] == 'cells' else ('表:' + '、'.join(y[0] for y in x['cols']) if x['k'] == 'table' else x['k'])) for x in c['body']])
        a = c['ai']
        w.writerow(['问094-' + c['id'], c['name'], '%s/%s' % c['anchor'], '见交回文字', fields, c['src'],
                    a['tag'] + '：' + a['q'].replace('\n', ' ') + '｜数格:' + '、'.join(y['l'] for y in a['cells']) + '｜动作:' + '、'.join(o[0] for o in a['opts']),
                    c['aisrc'], c['when'], '问094-%s-失败.png' % c['id'] + ' 数格不受影响，AI 区显示暂不可用与重试', '问094-%s-额度用尽.png' % c['id'] + ' 模板句＋数格＋今日已用／上限／恢复时刻，问 AI 置灰', hs.get(c['id'], '')])
print('csv ok')
