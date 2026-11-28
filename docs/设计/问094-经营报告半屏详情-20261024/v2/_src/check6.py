# -*- coding: utf-8 -*-
# 问111-B 自检：最后一行输出汇总
import re, glob, hashlib, colorsys
from sheets3 import *
from PIL import Image
H = os.path.join(OUT2, '_src', 'html'); RAW = os.path.join(OUT2, '_本版单图')
fails = []; info = {}
def bad(k, m): fails.append('%s:%s' % (k, m))

# 本版全部单图名
names = []
for sid in IDS:
    S = spec_for(sid)[0]
    for tag in ['正常', 'lite', '失败', '额度用尽', '展开']: names.append('%s-%s-%s' % (S['id'], S['name'], tag))
names += ['9-01-毛利-期间-上周', '9-01-毛利-期间-本月', '9-01-毛利-期间-自选', '单位领导-F4-毛利半屏', '单位领导-F5-为什么半屏']
info['图数'] = len(names)
for n in names:
    if not os.path.exists(os.path.join(RAW, n + '.png')): bad('缺图', n)

# 1 底色无品牌色相：共用 css 里 .gs / .gs.lite 的背景色
css = io.open(GLASS_ABS, encoding='utf-8').read()
chroma_max = 0
for m in re.finditer(r'(\.gs(?:\.lite)?)\s*\{([^}]*)\}', css):
    for dec in re.findall(r'background[^:]*:([^;]*)', m.group(2)):
        for r, g, b in re.findall(r'rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)', dec):
            chroma_max = max(chroma_max, max(int(r), int(g), int(b)) - min(int(r), int(g), int(b)))
        for hx in re.findall(r'#([0-9a-fA-F]{6})\b', dec):
            v = [int(hx[i:i + 2], 16) for i in (0, 2, 4)]; chroma_max = max(chroma_max, max(v) - min(v))
if chroma_max > 14: bad('底色饱和', 'css 色差 %d' % chroma_max)
# 像素：lite 帧半屏底部空白处
pix = 0
for n in names:
    if n.endswith('-lite'):
        im = Image.open(os.path.join(RAW, n + '.png')).convert('RGB'); w, h = im.size
        r, g, b = im.getpixel((60, h - 40)); pix = max(pix, max(r, g, b) - min(r, g, b))
if pix > 14: bad('底色饱和', 'lite 像素色差 %d' % pix)
info['底色色差'] = '%d/%d' % (chroma_max, pix)

# 2 每图至少一个图形元素
GF = re.compile(r'class="gs-pane gfx">(.*?)</div></div></div>|class="gs-pane gfx">(.*)', re.S)
for n in names:
    hs = io.open(os.path.join(H, n + '.html'), encoding='utf-8').read()
    k = hs.find('class="gs-pane gfx"')
    seg = hs[k:k + 6000] if k >= 0 else ''
    if not re.search(r'class="br [pn]"|class="stk"|class="tk"|class="mc"', seg): bad('无图形', n)

# 3 AI 句≤28、4 发散条合计、5 等式、6 scrim、7 点号串
ae = ex_n = ap_n = 0
specs = [(sid, spec_for(sid)) for sid in IDS] + [('9-01', (S01(DS[p], p), v01(DS[p], p))) for p in ['上周', '本月', '自选']] \
    + [('F4', (S01(DU['本周'], '本周'), v01(DU['本周'], '本周'))), ('F5', (S05(DU['本周'], '本周'), v05(DU['本周'], '本周')))]
div_n = 0
for sid, (S, V) in specs:
    if len(V['ai']) > 28: bad('AI句超28', '%s %d' % (sid, len(V['ai'])))
    if len(V['prog']) > 28: bad('进度句超28', '%s %d' % (sid, len(V['prog'])))
    ae += 1
    c = V['chart']
    if c['kind'] == 'div':
        # 从渲染文本回读尾数
        tails = re.findall(r'<b class="(?:up|dn|)" style="[^"]*">([^<]*)(?:<em>[^<]*</em>)?</b>', V['chart_html'])
        nums = [nrm(t) for t in tails]; dec = len(tails[0].split('.')[1]) if '.' in tails[0] else 0
        if len(nums) != len(c['vals']) + 1: bad('发散条尾数', sid)
        s = sum(nums[:-1])
        if abs(s - nums[-1]) > 0.5 * 10 ** (-dec) - 1e-12: bad('发散条不平', '%s %s≠%s' % (sid, s, nums[-1]))
        div_n += 1
    for e in V['eq']:
        l, r = eq_eval(e)
        if abs(l - r) > e['tol']: bad('等式不平', '%s %s≠%s' % (sid, l, r))
        if e['exact']: ex_n += 1
        else: ap_n += 1
info['发散条平'] = div_n
css3 = CSS3
ms = re.findall(r'\.scrim\{[^}]*rgba\(\d+,\d+,\d+,\s*(\.?\d*\.?\d+)\)', css3)
al = float(ms[-1]); info['scrim'] = al
if al > 0.18: bad('scrim', al)
for n in names:
    hs = io.open(os.path.join(H, n + '.html'), encoding='utf-8').read()
    body = re.sub(r'<style.*?</style>|<script.*?</script>|<[^>]+>', ' ', hs, flags=re.S)
    if re.search(r'[·・•∙‧]', body): bad('点号串', n)
# 8 重复图
seen = {}
for n in names:
    p = os.path.join(RAW, n + '.png')
    if os.path.exists(p):
        d = hashlib.md5(open(p, 'rb').read()).hexdigest()
        if d in seen: bad('重复图', '%s=%s' % (n, seen[d]))
        seen[d] = n
print('自检明细', info)
print('自检 %s：图 %d 张；底色色差 %s；AI 句 %d 条≤28；发散条平 %d 条；等式 精确 %d 条、显示舍入 %d 条；scrim %.2f；失败 %d %s' % (
    '全过' if not fails else '未过', len(names), info['底色色差'], ae, div_n, ex_n, ap_n, al, len(fails), fails[:12]))
