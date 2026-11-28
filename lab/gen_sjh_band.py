# -*- coding: utf-8 -*-
# 看板首屏建筑轮廓（2026-10-02 用户「建筑轮廓第二版，通过」，审核转）：
# 从 app.wxss 现有线稿出发，只改外轮廓粗细/线色，光带三层照定稿预览原样搬；
# 生成 stock/index.wxss 末尾「━━ 看板首屏建筑轮廓 ━━」一段（重跑会整段替换）。
# 定稿：docs/设计/预览-首屏建筑轮廓-20261002/首屏建筑轮廓-预览.html
# 2026-10-06 改四幕版（审核派 wfa B2）：鹳雀楼、应县木塔两幕已从看板撤掉，改成白塔、上海三件套两幕；
#   乔家、平遥两幕的光带在 BOARD4 块（lab/gen_board4.py，10-04 设计定稿自带），这里不重复。
#   白塔：照 10-02 定稿原样（2.6、1.9 两档线换色，光带三层，和定稿「改后」逐字核）。
#   上海三件套：10-02 定稿没有画上海，按同一条规矩推：外轮廓（原 18 宽那条闭合 path）粗细对齐白塔外轮廓
#   在屏上的粗细（2.6 × 560/164 ≈ 8.88rpx，鹳雀楼 12.1、木塔 15.8 也都折成这个数），线色同换 #9A9285；
#   结构细线（11 宽、.34 透明）不动；光带三层的宽、模糊按「外轮廓宽 w」同比（3w / 1.5w / .7w，模糊 .9w），
#   颜色、透明度、虚线、14 秒一圈照定稿原样。
#   前缀用 .sjhero（本段只在 pages/stock/index.wxss，页面样式不出本页；客户现货首屏 pg-spot 是组件隔离，customer 是别的页）。
import re, io, sys, urllib.parse as U
ROOT = __file__.rsplit('/lab/', 1)[0]
app = io.open(ROOT + '/miniprogram/app.wxss', encoding='utf-8').read()
pv = io.open(ROOT + '/docs/设计/预览-首屏建筑轮廓-20261002/首屏建筑轮廓-预览.html', encoding='utf-8').read()
svgs = re.findall(r'<svg width="\d+".*?</svg>', pv, re.S)   # 页面顺序；[2] 改后白塔（下面断言逐字核）
def uri(cls):
    return U.unquote(re.search(r'\n\.' + cls + r' ?\{[^}]*?background-image:url\("data:image/svg\+xml,([^"]*)"\)', app).group(1))
def body(x): return re.sub(r'^<svg[^>]*>', '', x).replace('</svg>', '')
def f2(x): return ('%.2f' % x).rstrip('0').rstrip('.')
# 轻编码：和 BOARD4 块（设计 _src/gen.py 的 enc）同一写法，只转 % # < > 和双引号，比全转义省三成多
def enc(x): return x.replace('%', '%25').replace('#', '%23').replace('"', "'").replace('<', '%3C').replace('>', '%3E').replace('\n', '')
OLD, NEW = '#4A463F', '#9A9285'
# 上海三件套线稿只有 M/L/Z 和整数坐标：改写成相对坐标的等价 path（逐点还原核过），
# 同样式的细线包进一个 <g> 共用属性——画出来一个像素不差，只为主包省字节（主包只剩十来 KB）
def _num(a): return ('%d' % a)
def _join(ns):
    o = ''
    for n in ns: o += (n if (not o or n.startswith('-')) else ' ' + n)
    return o
def rel(d):
    toks = re.findall(r'[MLZ]|-?\d+', d.replace(',', ' ')); i = 0; out = []; cx = cy = 0; cmd = None; seq = []
    pts = []   # 核对用：还原出的绝对点
    while i < len(toks):
        t = toks[i]
        if t in 'MLZ':
            cmd = t; i += 1
            if t == 'Z':
                if seq: out.append('l' + _join(seq)); seq = []
                out.append('z'); pts.append('Z')
            continue
        x, y = int(toks[i]), int(toks[i + 1]); i += 2
        if cmd == 'M':
            if seq: out.append('l' + _join(seq)); seq = []
            out.append('M' + _join([_num(x), _num(y)])); cmd = 'L'
            pts.append(('M', x, y))
        else:
            seq += [_num(x - cx), _num(y - cy)]; pts.append(('L', x, y))
        cx, cy = x, y
    if seq: out.append('l' + _join(seq))
    r = ''.join(out)
    # 逐点核：原 d 的绝对点序列＝新 d 还原的
    want = []; c2 = None
    for t in re.findall(r'[MLZ]|-?\d+,-?\d+', d):
        if t in 'MLZ':
            c2 = t
            if t == 'Z': want.append('Z')
        else:
            x, y = map(int, t.split(',')); want.append((c2 if c2 == 'M' else 'L', x, y)); c2 = 'L' if c2 == 'M' else c2
    assert want == pts, 'path 改写还原不一致'
    return r
def squeeze(svg):
    svg = re.sub(r' d="([^"]*)"', lambda m: ' d="%s"' % rel(m.group(1)), svg)
    thin = '<path d="([^"]*)" stroke-width="11" stroke-opacity=".34"/>'
    ds = re.findall(thin, svg)
    if ds:
        first = svg.index('<path d="%s" stroke-width="11" stroke-opacity=".34"/>' % ds[0])
        body_ = re.sub(thin, '', svg)
        assert re.findall(thin, svg) and body_.count('<path') == svg.count('<path') - len(ds)
        grp = '<g stroke-width="11" stroke-opacity=".34">' + ''.join('<path d="%s"/>' % x for x in ds) + '</g>'
        svg = body_[:first] + grp + body_[first:]
    return svg
TARGET = 2.6 * 560 / 164.0   # 白塔外轮廓在屏上的粗细（rpx），上海三座照此
out = {}
# 塔：所有 2.6、1.9 的线换色（细线 1.5/1.6 不动）；亮拷贝 talit 同改，否则爬光那一截会露出原来的深线
for cls in ('sjh-ta', 'sjh-talit'):
    s = uri(cls)
    for w in ('2.6', '1.9'): s = s.replace('stroke="%s" stroke-width="%s"' % (OLD, w), 'stroke="%s" stroke-width="%s"' % (NEW, w))
    out[cls] = s
want = re.sub(r'<defs><filter.*$', '', body(svgs[2]), flags=re.S)
assert body(out['sjh-ta']) == want, 'sjh-ta 改后线稿与 10-02 定稿预览不一致'
assert body(out['sjh-talit']).replace('LIT', '') == body(out['sjh-ta'])
band_g = {'sjh-ta': re.search(r'<defs><filter.*?</g>', svgs[2], re.S).group(0)}
# 光带模板＝定稿白塔那一段，宽、模糊按 w 同比换掉，path 换成该楼外轮廓
T = band_g['sjh-ta']
T_D = re.search(r'<path d="([^"]*)"', T).group(1)
assert T.count(T_D) == 3 and '"7.80"' in T and '"3.90"' in T and '"1.82"' in T and 'stdDeviation="2.34"' in T
def band_for(d, w, fid):
    g = T.replace(T_D, d).replace('id="bb0"', 'id="%s"' % fid).replace('url(#bb0)', 'url(#%s)' % fid)
    g = g.replace('"7.80"', '"%.2f"' % (3 * w)).replace('"3.90"', '"%.2f"' % (1.5 * w)).replace('"1.82"', '"%.2f"' % (.7 * w))
    return g.replace('stdDeviation="2.34"', 'stdDeviation="%.2f"' % (.9 * w))
# 上海三座的光带：三层同一条外轮廓，path 只写一次放 defs，三层用 <use> 引（属性、动画照写在 use 上，path 本身不带
# stroke 类属性，靠继承）——省主包字节；白塔光带不走这条，照定稿逐字。
def use_once(g, fid):
    d = re.search(r'<path d="([^"]*)" pathLength="100"', g).group(1)
    k = '<path d="%s" pathLength="100"' % d
    assert g.count(k) == 3 and g.count('</path>') == 3
    g = g.replace(k, '<use xlink:href="#%s"' % fid).replace('</path>', '</use>')
    return g.replace('</filter></defs>', '</filter><path id="%s" d="%s" pathLength="100"/></defs>' % (fid, d), 1)
# 白塔光带模板自检：用 2.6 重算应和定稿逐字一致
assert band_for(T_D, 2.6, 'bb0') == T, '光带同比公式与定稿白塔对不上'
GEO = {  # 类名: (right, bottom, width, height, viewBox x,y,w,h, 放宽 e rpx, 浮动动画)
    'sjh-ta':      (32, -46, 406, 560, (0, 0, 120, 164), 34, 'sjhfloat 12s ease-in-out infinite'),
    'sjh-jinmao':  (400, -30, 131, 398, (-35, -107, 770, 2345), 34, 'sjhfloat2 15s ease-in-out infinite'),
    'sjh-swfc':    (214, -30, 139, 452, (-35, -114, 770, 2512), 34, 'sjhfloat 12s ease-in-out infinite -3s'),
    'sjh-shtower': (40, -30, 164, 520, (-35, -111, 770, 2435), 34, 'sjhfloat3 18s ease-in-out infinite -5s'),
}
for cls, (r, b, wd, ht, vb, e, an) in GEO.items():
    assert re.search(r'\n\.%s ?\{ right:%drpx; bottom:%drpx; width:%drpx; height:%drpx;\n  animation:%s;' % (cls, r, b, wd, ht, re.escape(an)), app), cls + ' 位置/浮动和 app.wxss 对不上'
    assert re.search(r'viewBox="%s %s %s %s"' % vb, uri(cls)), cls + ' viewBox 和 app.wxss 对不上'
# 上海三件套：外轮廓 18 → 折成 TARGET rpx 的单位宽，换色
for cls in ('sjh-jinmao', 'sjh-swfc', 'sjh-shtower'):
    r, b, wd, ht, vb, e, an = GEO[cls]
    s = uri(cls)
    ks = re.findall(r'<path d="([^"]*)" stroke-width="18"/>', s)
    assert len(ks) == 1 and ks[0].rstrip().endswith('Z'), cls + ' 外轮廓不是唯一一条闭合 path'
    w = TARGET * vb[3] / float(ht)
    out[cls] = squeeze(s.replace('<path d="%s" stroke-width="18"/>' % ks[0], '<path d="%s" stroke="%s" stroke-width="%s"/>' % (ks[0], NEW, f2(w))))
    band_g[cls] = use_once(band_for(rel(ks[0]), w, 'b' + cls[4:6]), 'p' + cls[4:6])
for cls in GEO:   # 粗细核：外轮廓在屏上都折成 8.88rpx 上下
    r, b, wd, ht, vb, e, an = GEO[cls]
    w = max(float(x) for x in re.findall(r'stroke="%s" stroke-width="([\d.]+)"' % NEW, out[cls]))
    assert abs(w * ht / vb[3] - TARGET) < 0.05, cls
L = []
L.append('/* ━━ 看板首屏建筑轮廓（2026-10-02 用户「建筑轮廓第二版，通过」，审核转）━━')
L.append('   原话「以图一为例，图二三的建筑物外围轮毂按照图一粗细重新绘制，主体不变。且首页图的建筑外外轮廓加动效，')
L.append('   要求是光点沿着建筑物外围匀速绕一圈」；第二版「不要光点，而是光带。还有外轮廓的线颜色太亮，减弱对比度」。')
L.append('   2026-10-06 改四幕版：白塔照定稿原样；上海三件套定稿没画，按同一规矩推（外轮廓折成白塔屏上粗细、同色，光带同比）。')
L.append('   乔家、平遥两幕光带在 BOARD4 块。只作用于看板；客户现货首屏（pg-spot、customer）冻结，仍用 app.wxss 原样。')
L.append('   本段由 lab/gen_sjh_band.py 生成，别手改。光带是背景图里的 SVG SMIL（stroke-dashoffset，pathLength=100，14 秒一圈）；')
L.append('   盒子比建筑四周各放宽整数 rpx、viewBox 同比放宽；浮动动画与建筑同名同时长同延迟，所以贴着走。 */')
for cls in ('sjh-ta', 'sjh-talit', 'sjh-jinmao', 'sjh-swfc', 'sjh-shtower'):
    L.append('.sjhero .%s{ background-image:url("data:image/svg+xml,%s"); }' % (cls, enc(out[cls])))
for cls, (r, b, wd, ht, vb, e, an) in GEO.items():
    vx, vy, vw, vh = vb
    m = e * vh / float(ht)
    xl = ' xmlns:xlink="http://www.w3.org/1999/xlink"' if '<use ' in band_g[cls] else ''
    svg = '<svg opacity=".78" xmlns="http://www.w3.org/2000/svg"%s viewBox="%s %s %s %s">%s</svg>' % (xl, f2(vx - m), f2(vy - m), f2(vw + 2 * m), f2(vh + 2 * m), band_g[cls])
    L.append('.sjh-bd-%s{ right:%srpx; bottom:%srpx; width:%srpx; height:%srpx; animation:%s;' % (cls[4:], f2(r - e), f2(b - e), f2(wd + 2 * e), f2(ht + 2 * e), an))
    L.append('  background-image:url("data:image/svg+xml,%s"); }' % enc(svg))
L.append('/* 系统开了「减弱动态效果」、或降级（.lite）时不出光带（.sjh-band 底样式和 .lite 隐藏在 BOARD4 块） */')
L.append('@media (prefers-reduced-motion: reduce){ .sjhero .sjh-band{ display:none; } }')
L.append('/* ━━ 看板首屏建筑轮廓 完 ━━ */')
blk = '\n'.join(L) + '\n'
p = ROOT + '/miniprogram/pages/stock/index.wxss'
w = io.open(p, encoding='utf-8').read()
i = w.find('/* ━━ 看板首屏建筑轮廓（')
if i >= 0: w = w[:i] + w[w.find('/* ━━ 看板首屏建筑轮廓 完 ━━ */\n') + len('/* ━━ 看板首屏建筑轮廓 完 ━━ */\n'):]
else: w = w.rstrip('\n') + '\n\n'
io.open(p, 'w', encoding='utf-8').write(w + blk)
print('写入 %d 字节' % len(blk.encode('utf-8')))
