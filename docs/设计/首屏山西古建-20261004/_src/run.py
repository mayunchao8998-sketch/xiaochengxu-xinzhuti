# -*- coding: utf-8 -*-
import gen, io, os
from gen import *
OUTD = gen.OUT
KEYS = list(GEO)
NAMES = {k: BLD[k][0] for k in KEYS}
EXN = {'qj': '乔家大院', 'sjh-s1': '白塔', 'sjh-s2': '上海三件套', 'sjh-s3': '鹳雀楼', 'sjh-s6': '应县木塔'}
FRAMES = [('起 0%', 0), ('中 50%', -50), ('止 92%', -92)]
def on(h): return h.replace('class="sjh-sc ', 'class="sjh-sc on ', 1)
def scn(key, band=True): return '<div class="sjh-sc on sjh-new">%s</div>' % scene_html(key, band)
def css_for(frames):
    out = new_css(-0)   # 建筑本体 + 起帧光带
    base = ''
    for i, (_, off) in enumerate(frames):
        c = new_css(off)
        base += '\n'.join(l.replace('.sjh-bd-', '.m%d .sjh-bd-' % i) for l in c.split('\n') if l.startswith('.sjh-bd-')) + '\n'
    return new_css(0) + base
def mk(cap, inner, cls='', m=None):
    return cell(cap, inner, cls + ((' m%d' % m) if m is not None else ''))
CSS = css_for(FRAMES) + v2_css(-50) + qj_css(-50)
NOW = on(exist_v2('sjh-s6', True))
# 每座一张：现在 | 静帧 | 起 | 中 | 止 | .lite
for k in KEYS:
    cells = [mk('现在（现有首屏·应县木塔一幕）', NOW, 'still'),
             mk('新·静帧（无光带）', scn(k, False), 'still')]
    for i, (cap, _) in enumerate(FRAMES): cells.append(mk('光带 ' + cap, scn(k, True), 'still', i))
    cells.append(mk('.lite 降级（无光带·不动）', scn(k, False), 'lite'))
    meta = '%s。底色、天光、文字全部用实机值：现在一格＝今天手机上看到的首屏一幕，新一格只换了景。光带照 10-02 定稿三层（14 秒一圈，三格为同一轮廓上的三个位置）。' % NAMES[k]
    gen.shot(page(NAMES[k], meta, ['<div class="row">%s</div>' % ''.join(cells)], CSS), '%s-%s' % ('S%d' % (KEYS.index(k) + 1), NAMES[k].replace('·', '')), 6 * 375 + 5 * 20 + 80, 600 + 215)
# 总览：四幕
r1 = [mk('保留·' + EXN[c], on(exist_v2(c, True)), 'still') for c in ('sjh-s1', 'sjh-s2')] + [mk('保留·乔家大院（定稿）', scn('qj', True), 'still', 1)]
r2 = [mk('新·' + NAMES[k], scn(k, True), 'still', 1) for k in KEYS]
gen.shot(page('首屏山西古建·总览', '四幕轮播：白塔、上海三件套、乔家大院（定稿）、平遥古城（重画，光带取中帧）。同一块实机底色、同一套文字。', ['<div class="row">%s</div>' % ''.join(r1 + r2)], CSS), '总览-四幕', 4 * 375 + 3 * 20 + 80, 640 + 130)
# 动态预览：左＝现在（四幕 32 秒），右＝新顺序（四幕）
ORDER = ['sjh-s1', 'sjh-s2', 'qj', 'pj']
def sc_live(i, key):
    inner = on(exist_v2(key)) if key.startswith('sjh-') else scn(key, True)
    inner = inner.replace('class="sjh-sc on ', 'class="sjh-sc c9_%d ' % i, 1)
    return inner
def carousel_css():
    c = '@keyframes sjhfade9{0%{opacity:1;visibility:visible}' + ('%.2f%%' % (100.0/len(ORDER))) + '{opacity:0;visibility:hidden}100%{opacity:0;visibility:hidden}}\n'
    c += '.big .sjh-sc{ animation:sjhfade9 %ds linear' % (8*len(ORDER)) + ' infinite!important; }\n'
    for i in range(len(ORDER)): c += '.big .c9_%d{ animation-delay:-%ds!important; }\n' % (i, 8 * i)
    c += '.old .sjh-sc{ animation:sjhfade 32s linear infinite!important; }\n.old .sjh-s1{animation-delay:0s!important}.old .sjh-s2{animation-delay:-8s!important}.old .sjh-s3{animation-delay:-16s!important}.old .sjh-s6{animation-delay:-24s!important}\n'
    c += '.btns{display:flex;flex-wrap:wrap;gap:8px;max-width:800px}.btns button{font-size:13px;padding:6px 10px;border-radius:8px;border:1px solid #aaa;background:#f4f3ef;cursor:pointer}\n'
    return c
old = ''.join(on(exist_v2(c)) for c in ('sjh-s1', 'sjh-s2', 'sjh-s3', 'sjh-s6'))   # 左：线上现状
big = ''.join(sc_live(i, k) for i, k in enumerate(ORDER))
big = big.replace('class="sjh-sc c9_', 'class="sjh-sc c9_')
names = [EXN.get(k, NAMES.get(k)) for k in ORDER]
btns = ''.join('<button onclick="jump(%d)">%d %s</button>' % (i, i + 1, n) for i, n in enumerate(names))
js = ('<script>function jump(i){var T=(' + str(8*len(ORDER)) + '-8*i+1.5)*1000;document.querySelectorAll(".big .sjh-sc").forEach(function(e){e.getAnimations().forEach(function(a){a.currentTime=T})})}'
      'document.querySelectorAll(".sjh-sc").forEach(function(e){});</script>')
html = page('首屏山西古建·动态预览', '左：现在（四幕，每幕 8 秒，32 秒一轮）。右：新顺序（白塔、上海三件套、乔家大院、平遥古城，共四幕，32 秒一轮），光带实机 14 秒一圈。按钮跳到某一幕的第 1.5 秒。真实尺寸 375×600，背景用实机 .bgin。',
    ['<div class="row"><div class="cw"><div class="cp">现在</div><div class="old">%s</div></div><div class="cw"><div class="cp">新顺序（四幕）</div><div class="big">%s</div></div></div>' % (hero(old), hero(big)), '<div class="btns">%s</div>' % btns, js],
    new_css('live') + v2_css(None) + qj_css('live') + carousel_css())
io.open(OUTD + '/动态预览.html', 'w', encoding='utf-8').write(html)
print('done')
# 对照：乔家（定稿）｜平遥（重画），同尺寸并排
gen.shot(page('平遥对照乔家', '左：乔家大院（定稿）；右：平遥古城（重画）。同一块实机底色、同一套文字，光带取中帧。', ['<div class="row">%s%s</div>' % (mk('乔家大院（定稿）', scn('qj', True), 'still', 1), mk('平遥古城（重画）', scn('pj', True), 'still', 1))], CSS), '平遥对照乔家', 2 * 375 + 20 + 80, 640 + 130, 2)

# 驼队四帧：起 / 中 / 止 / .lite，逐帧证明不碰楼、不碰墙（2 倍）
def cmp_css():
    return '.cp0 .sjh-cm{animation-delay:-30s!important}.cp1 .sjh-cm{animation-delay:-70s!important}.cp2 .sjh-cm{animation-delay:-112s!important}.cp3 .sjh-cm{animation-delay:-132s!important}'
cells = [cell('驼队·起（30 秒）', scn('pj', True), 'still cp0'), cell('驼队·中（70 秒）', scn('pj', True), 'still cp1'), cell('驼队·近尾（112 秒）', scn('pj', True), 'still cp2'), cell('驼队·止（132 秒）', scn('pj', True), 'still cp3'), cell('.lite 静帧', scn('pj', False), 'lite')]
gen.shot(page('平遥驼队五帧', '整队（拉驼人＋四只骆驼）在护城河外的路上由右向左走，脚点 y 固定，驼顶最高在墙脚下 40rpx，任何一帧不碰楼、不碰墙；.lite 为静帧。', ['<div class="row">%s</div>' % ''.join(cells)], CSS + cmp_css()), '平遥驼队五帧', 5 * 375 + 4 * 20 + 80, 640 + 130, 2)
