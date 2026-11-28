# -*- coding: utf-8 -*-
from mD_common import *
def mk(lab, f, lite=False):
    h, e = f(lite); return FR(lab, h, lite, e)
LOCK = '<svg width=18 height=18 viewBox="0 0 24 24" fill=none stroke="#5F6368" stroke-width=2 stroke-linecap=round stroke-linejoin=round><rect x=5 y=11 width=14 height=9 rx=2.5 /><path d="M8 11V8a4 4 0 018 0v3"/></svg>'
def lk(role): return '<div class=lkc><div class=lk0>%s</div><div class=rn>%s</div></div>' % (LOCK, role)
def grid(cells): return '<div class=ngc>%s</div>' % ''.join('<div><div class=k>%s</div>%s</div>' % (k, v if v.startswith('<') else '<div class=v>%s</div>' % v) for k, v in cells)
def page(title, cells): return NAV(title) + GL('<div style="font-size:15px;font-weight:600;margin-bottom:8px">三级螺纹 25</div>' + grid(cells))
def c1(l): return page('价格与毛利', [('采购价（元/吨）', '3,110.00'), ('毛利（元/吨）', ''), ('库存货值（万元）', '')]), ''
def c2(l): return page('价格与毛利', [('采购价（元/吨）', '3,110.00'), ('毛利（元/吨）', lk('公司领导')), ('库存货值（万元）', lk('公司领导'))]), ''
def c3(l): return page('现货报价', [('报价（元/吨）', ''), ('采购价（元/吨）', '3,110.00'), ('可用（吨）', '58.400')]), ''
def c4(l): return page('现货报价', [('报价（元/吨）', lk('业务经理<br>公司领导')), ('采购价（元/吨）', '3,110.00'), ('可用（吨）', '58.400')]), ''
rws = [[mk('改前　业务经理　看不到的格子是空白', c1), mk('改后　业务经理　锁形占位加岗位名', c2)],
       [mk('改前　物采　看不到的格子是空白', c3), mk('改后　物采　锁形占位加岗位名', c4)],
       [mk('改后 .lite 降级　业务经理', c2, True), mk('改后 .lite 降级　物采', c4, True)]]
SH('L363-锁形占位', 'L363 看不到某块数据时，该块位置显示锁形占位和岗位名，不留空白',
   '左改前、右改后；业务经理与物采各一排，第三排为 .lite。岗位名为可看该块的岗位。落在各页数格。', rws)
