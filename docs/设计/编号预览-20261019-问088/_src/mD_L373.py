# -*- coding: utf-8 -*-
from mD_common import *
gen.CSS += '.ngc.sm2 .v{font-size:16px;font-weight:700}\n'
def mk(lab, f, lite=False):
    h, e = f(lite); return FR(lab, h, lite, e)
def chart(vals, d0, d1):
    w, h = 270, 90; lo, hi = min(vals), max(vals); sp = (hi - lo) or 1
    pts = [(10 + i * (w - 20) / (len(vals) - 1), 10 + (hi - v) / sp * (h - 20)) for i, v in enumerate(vals)]
    pl = ' '.join('%.1f,%.1f' % p for p in pts)
    area = pl + ' %.1f,%d 10,%d' % (pts[-1][0], h, h)
    return ('<svg width=100%% viewBox="0 0 %d %d" style="display:block;margin-top:8px"><defs><linearGradient id=ga x1=0 y1=0 x2=0 y2=1><stop offset=0 stop-color="#5CAAAC" stop-opacity=".34"/><stop offset=1 stop-color="#fff" stop-opacity=".05"/></linearGradient></defs><polygon points="%s" fill="url(#ga)"/><polyline points="%s" fill=none stroke="#429296" stroke-width=2.4 stroke-linejoin=round stroke-linecap=round /><circle cx="%.1f" cy="%.1f" r=4.5 fill="#fff" stroke="#429296" stroke-width=2.4 /></svg>'
            '<div style="display:flex;justify-content:space-between;font-size:12px;color:#43464A"><span>%s</span><span>%s</span></div>') % (w, h, area, pl, pts[-1][0], pts[-1][1], d0, d1)
P = [3180, 3190, 3170, 3200, 3215, 3205, 3213]
S = [92.4, 90.1, 88.8, 95.2, 91.3, 89.6, 86.4]
def f1(l): return TOP() + UM('三级螺纹 25 这几天价格怎么走') + A('近 7 日现价，元/吨：3,180.00、3,190.00、3,170.00、3,200.00、3,215.00、3,205.00、3,213.00。', '', '查了：行情') + INB(), ''
def f2(l):
    cg = NG([('最高（元/吨）', '3,215.00'), ('最低（元/吨）', '3,170.00'), ('今日（元/吨）', '3,213.00')], 'sm2')
    return TOP() + UM('三级螺纹 25 这几天价格怎么走') + A('三级螺纹 25 近 7 日现价', chart(P, '10-13', '10-19') + cg, '查了：行情') + INB(), ''
def f3(l):
    cg = NG([('最高（吨）', '95.200'), ('最低（吨）', '86.400'), ('今日（吨）', '86.400')], 'sm2')
    return TOP() + UM('三级螺纹 25 库存这几天怎么变') + A('三级螺纹 25 近 7 日在库', chart(S, '10-13', '10-19') + cg, SCOPE) + INB(), ''
rws = [[mk('改前　只有文字逐个列数', f1), mk('改后　价格趋势小图夹在回答里', f2)],
       [mk('改后　库存走势小图', f3), mk('改后 .lite 降级　价格趋势', f2, True)]]
SH('L373-回答内小图表', 'L373 回答里嵌小图表（7 日价格趋势、库存走势），夹在文字流中，不另开页',
   '左改前、右改后；第二排为库存走势与 .lite。落在：领导、业务经理，问 AI 页。', rws)
