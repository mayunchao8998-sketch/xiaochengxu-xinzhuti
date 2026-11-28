# -*- coding: utf-8 -*-
from mD_common import *
def mk(lab, f, lite=False):
    h, e = f(lite); return FR(lab, h, lite, e)
def opt(t, on): return '<div class=lr style="gap:12px;padding:0"><span class="chk2%s"></span><span>%s</span></div>' % (' on' if on else '', t)
def page(): return NAV('提货计划导出') + GL('<div style="display:flex;justify-content:space-between;font-size:14px"><span>计划 JH-1012-03</span><span>三级螺纹 25</span></div>')
def sheet(a, one=True):
    body = '<div style="margin:0 16px">%s%s</div><div class=btns><span class="gb">不允许</span><span class="kb f">允许</span></div>' % (opt('仅本次允许', one), opt('此后同类都允许', not one))
    return DR('AI 要导出提货计划', body)
def b1(l): return page() + DR('AI 要导出提货计划', '<div class=btns><span class="gb">不允许</span><span class="kb f">允许</span></div>'), ''
def b2(l): return page() + sheet(0, True), ''
def b3(l): return page() + sheet(0, False), ''
rws = [[mk('改前　只有允许与不允许', b1), mk('改后　二选一，默认「仅本次允许」', b2)],
       [mk('改后　选了「此后同类都允许」', b3), mk('改后 .lite 降级　默认态', b2, True)]]
SH('L368-仅本次允许', 'L368 提示用词「仅本次允许」和「此后同类都允许」，二选一，默认前者',
   '左改前、右改后；第二排为改选与 .lite。落在：领导、业务经理，导出确认。', rws)
