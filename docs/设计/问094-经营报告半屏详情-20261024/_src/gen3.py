# -*- coding: utf-8 -*-
# 问094-6-13 单位领导帧 F1~F5（本单位数据，不出逐单亏损、不出资金类）
import io, os, sys, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen
from gen import *
import gen2
from gen2 import sgn
U = 0.31
def ud(rows, f=1.0):
    r = []
    for (a) in rows:
        t = round(a['t'] * U * f, 3)
        g = round(t * (a['s'] - a['c']), 2)
        r.append((t, g, round(t * a['s'], 2)))
    return r
def totals(r):
    return round(sum(x[0] for x in r), 3), round(sum(x[1] for x in r), 2), round(sum(x[2] for x in r), 2)
SETS = {'本周': (ud(A), ud(B), '10-19～10-24', '10-12～10-17', '比上周同期'),
        '上周': (ud(B), ud(B, 0.93), '10-12～10-17', '10-05～10-10', '比上周同期'),
        '本月': (ud(A, 3.7), ud(B, 3.5), '10-01～10-24', '09-01～09-24', '比上月同期')}
UNIT = '贸易分公司'
def home_html(period):
    cur, prev, pc, pp, cw = SETS[period]
    t, g, s = totals(cur); pt, pg, ps = totals(prev)
    cells = [('毛利（元）', n2(g), '%s +%s' % (cw, n2(g - pg))), ('毛利率（%）', p2(g / s * 100), '%s +%s' % (cw, p2(g / s * 100 - pg / ps * 100))),
             ('出库（吨）', t3(t), '%s +%s' % (cw, t3(t - pt))), ('销售额（万元）', w3(s), '%s +%s' % (cw, w3(s - ps)))]
    k4 = '<div class="k4">' + ''.join('<div class="kc%s"><i>%s</i><b>%s</b><u>%s</u></div>' % (' hl' if (j == 0 and period == '本周') else '', c[0], c[1], c[2]) for j, c in enumerate(cells)) + '</div>'
    stp = '<div class="ub" style="height:40px"><div class="stp"><span>%s</span><span>%s</span><span>比较期 %s</span></div></div>' % (UNIT, pc, pp)
    rows = ''.join('<div class="ur"><span>%s</span><b>%s</b></div>' % (SN[i], n2(cur[i][1]) + ' 元') for i in range(5)) + '<div class="ur"><span>合计</span><b>%s 元</b></div>' % n2(g)
    spec = '<div class="ub" style="height:280px">%s</div>' % rows
    inv = '<div class="ub" style="height:120px"><div class="ur"><span>在库吨</span><b>%s</b></div><div class="ur"><span>在库货值（万元）</span><b>%s</b></div><div class="ur"><span>库龄 30 天以上（吨）</span><b>%s</b></div></div>' % (t3(INV_TOT * U), w3(INV_VT * U), t3(80.6 * U))
    return stp + '<div class="ub" style="height:192px">' + k4 + '</div>' + spec + inv

def unit_page(period, body=None, title=None, ai=None, state='ok', tag='F', anchor_hl=True, sheet=True):
    gen.under_html = lambda anchor: (home_html(period), 0)
    cur, prev, pc, pp, cw = SETS[period]
    card = dict(id='6-13-' + tag, name=UNIT + period, title=title or '', anchor=('stamps', 0), body=body or [], ai=ai, cer=True)
    h = gen.page(card, state, False, False, period, pc, pp)
    # 页签：单位领导只有 上周、本周、本本月，自选不出
    h = re.sub(r'<div class="seg">.*?</div>\n<div class="scrim">', '<div class="seg">' + ''.join('<span class="%s">%s</span>' % ('on' if s == period else '', s) for s in ['上周', '本周', '本月']) + '</div>\n<div class="scrim">', h, flags=re.S)
    h = h.replace('<div class="nt">经营报告</div>', '<div class="nt">经营报告<span class="chip" style="margin-left:8px;height:22px;vertical-align:2px">%s</span></div>' % UNIT)
    if not sheet:
        i = h.index('<div class="sheet'); j = h.index('<script>')
        h = h[:i] + '<div class="home"></div></div>\n' + h[j:]
        h = h.replace('<div class="scrim"></div>', '')
        h = h.replace('translateY(-0px)', 'translateY(0px)')
    return h

OUT3 = gen.OUT
frames = []
cur, prev, pc, pp, cw = SETS['本周']
t, g, s = totals(cur); pt, pg, ps = totals(prev)
# F1 F2 F3 主页
frames.append(('问094-6-13-F1-单位领导本周主页', unit_page('本周', sheet=False, tag='F1')))
frames.append(('问094-6-13-F2-单位领导本月主页', unit_page('本月', sheet=False, tag='F2')))
frames.append(('问094-6-13-F3-单位领导上周主页', unit_page('上周', sheet=False, tag='F3')))
# F4 毛利半屏（本单位）
body = [CELLS(C('毛利（元）', n2(g)), C('比较期（元）', n2(pg)), C('差（元）', sgn(g - pg, n2), 'up')),
        TB([('规格', 'l', 1.5), ('本期（元）', 'r', 1.3), ('比较期（元）', 'r', 1.3)], [[SN[i], n2(cur[i][1]), n2(prev[i][1])] for i in range(5)], ['合计', n2(g), n2(pg)])]
ai4 = AIB('这个数为什么变', '主因：本单位出库量增加\n次因：盘螺 Φ10 价抬高\n异常：无', [C('量贡献（元）', n2(round((t - pt) * (g / t), 2))), C('出库（吨）', t3(t)), C('比较期（吨）', t3(pt))], [], '', '')
frames.append(('问094-6-13-F4-单位领导点开毛利半屏', unit_page('本周', body, '毛利明细', ai4, tag='F4')))
# F5 AI 块
body5 = [CELLS(C('毛利（元）', n2(g)), C('毛利率（%）', p2(g / s * 100)), C('出库（吨）', t3(t)))]
ai5 = AIB('本期怎么看', '主因：本单位出库量增加\n次因：价抬高\n异常：无', [C('量贡献（元）', n2(round((t - pt) * (g / t), 2))), C('价贡献（元）', n2(round(g - pg - (t - pt) * (g / t), 2))), C('较比较期（元）', sgn(g - pg, n2), 'up')], [('看规格', GO)], '', '')
frames.append(('问094-6-13-F5-单位领导AI块', unit_page('本周', body5, 'AI 研判', ai5, tag='F5')))
jobs = []
for name, h in frames:
    hp = os.path.join(OUT3, '_src', 'html', name + '.html')
    io.open(hp, 'w', encoding='utf-8').write(h)
    jobs.append((hp, os.path.join(OUT3, name + '.png')))
with ThreadPoolExecutor(3) as ex:
    list(ex.map(lambda j: shoot(j[0], j[1]), jobs))
print([os.path.basename(j[1]) for j in jobs])
