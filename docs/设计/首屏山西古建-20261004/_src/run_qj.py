# -*- coding: utf-8 -*-
# 乔家大院原图：A/B 两叠法 × 起/中/止/.lite 关键帧 ＋ 九幕动态预览（现有4＋原创4＋乔家原图1，72 秒）
import io, os, gen
from gen import *
import run as R   # 复用 run.py 的 on / EXIST_SC / carousel；run 会重出旧图，无副作用
OUTQ = gen.QJD + '/预览'; os.makedirs(OUTQ, exist_ok=True)
FR = [('起 0%', 0), ('中 50%', -50), ('止 92%', -92)]
def qj_frames_css():
    c = qj_css(0)
    for i, (_, off) in enumerate(FR):
        c += qj_css(off).split('\n')[-2].replace('.sjh-qj-bd', '.m%d .sjh-qj-bd' % i) + '\n'
    return c
CSS = new_css(0) + qj_frames_css()
def scn(band=True): return '<div class="sjh-sc sjh-sc-qj on">%s</div>' % qj_html(band)
NOW = R.on(EXIST_SC['sjh-s6'])
def row(var):
    cells = [cell('现在（现有首屏·应县木塔一幕）', NOW, 'still')]
    for i, (cap, _) in enumerate(FR): cells.append(cell('方案 %s · 光带 %s' % (var, cap), scn(True), 'still q%s m%d' % (var, i)))
    cells.append(cell('方案 %s · .lite 降级（无光带）' % var, scn(False), 'lite q%s' % var))
    return '<div class="row">%s</div>' % ''.join(cells)
meta = '乔家大院原图（祁县融媒已授权，已去掉台标、字幕、点赞转发评论收藏、时间码）。方案 A：正片叠底（纸白透出首屏底色，墨色压在底上）；方案 B：普通叠放，不透明度 .78。边缘已烘焙柔边；光带三层照 10-02 定稿，沿牌楼、城门、牌坊三条外轮廓走，14 秒一圈。底色、文字用实机值。'
for var in 'AB':
    gen.shot(page('乔家大院原图·方案' + var, meta, [row(var)], CSS), OUTQ and ('../乔家大院原图/预览/方案%s' % var), 5 * 375 + 4 * 20 + 80, 600 + 215) if False else None
def shot_to(html, name, w, h):
    p = OUTQ + '/_tmp.html'
    io.open(p, 'w', encoding='utf-8').write(html)
    import subprocess
    subprocess.run([CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=%d,%d' % (w, h),
                    '--screenshot=' + OUTQ + '/' + name + '.png', 'file://' + p], capture_output=True, timeout=120)
    os.remove(p)
CSSQ = CSS.replace('../乔家大院原图/', '../')
CSSQ_FULL = None
for var in 'AB':
    h = page('乔家大院原图·方案' + var, meta, [row(var)], CSS.replace('../乔家大院原图/', '../'))
    shot_to(h, '方案%s-起中止与lite' % var, 5 * 375 + 4 * 20 + 80, 600 + 215)
# 九幕动态预览
ORDER = ['sjh-s1', 'sjh-s2', 'pj', 'sjh-s3', 'js', 'sjh-s6', 'fg', 'hs', 'qj']
def sc(i, key):
    if key.startswith('sjh-'): inner = R.on(EXIST_SC[key])
    else: inner = scn(True) if key == 'qj' else R.scn(key, True)
    return inner.replace('class="sjh-sc on ', 'class="sjh-sc c9_%d ' % i, 1).replace('class="sjh-sc sjh-sc-qj on"', 'class="sjh-sc sjh-sc-qj c9_%d"' % i, 1)
n = len(ORDER)
css = '@keyframes sjhfade9{0%{opacity:1;visibility:visible}' + ('%.2f%%' % (100.0 / n)) + '{opacity:0;visibility:hidden}100%{opacity:0;visibility:hidden}}\n'
css += '.big .sjh-sc{ animation:sjhfade9 %ds linear infinite!important; }\n' % (8 * n)
for i in range(n): css += '.big .c9_%d{ animation-delay:-%ds!important; }\n' % (i, 8 * i)
css += '.btns{display:flex;flex-wrap:wrap;gap:8px;max-width:900px}.btns button{font-size:13px;padding:6px 10px;border-radius:8px;border:1px solid #aaa;background:#f4f3ef;cursor:pointer}\n'
big = ''.join(sc(i, k) for i, k in enumerate(ORDER))
names = {'sjh-s1': '白塔', 'sjh-s2': '上海三件套', 'sjh-s3': '鹳雀楼', 'sjh-s6': '应县木塔'}
names.update({k: NAMES_ for k, NAMES_ in {k: BLD[k][0] for k in GEO}.items()}); names['qj'] = '乔家大院（原图）'
btns = ''.join('<button onclick="jump(%d)">%d %s</button>' % (i, i + 1, names[k]) for i, k in enumerate(ORDER))
btns += '<button onclick="ab(\'qA\')">叠法 A 正片叠底</button><button onclick="ab(\'qB\')">叠法 B 不透明 .78</button>'
js = ('<script>function jump(i){var T=(' + str(8 * n) + '-8*i+1.5)*1000;document.querySelectorAll(".big .sjh-sc").forEach(function(e){e.getAnimations().forEach(function(a){a.currentTime=T})})}'
      'function ab(c){var b=document.querySelector(".big");b.classList.remove("qA","qB");b.classList.add(c)}</script>')
html = page('首屏山西古建·九幕动态预览（含乔家大院原图）', '九幕，每幕 8 秒，72 秒一轮；乔家大院原图在末尾。可切 A/B 叠法，按钮跳到某一幕第 1.5 秒。真实尺寸 375×600，背景用实机 .bgin。',
    ['<div class="row"><div class="cw"><div class="cp">加后（九幕）</div><div class="big qA">%s</div></div></div>' % hero(big), '<div class="btns">%s</div>' % btns, js],
    new_css('live') + css + qj_css('live', '乔家大院-首屏.webp'))
io.open(gen.QJD + '/动态预览-九幕.html', 'w', encoding='utf-8').write(html)
print('ok')
