# -*- coding: utf-8 -*-
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nB_pg import *
def ntl(new):
    base = [NT('计划 JH-1012-05 待审批', '某某钢构　三级螺纹 25', '09:12', '待办', True),
            NT('进项发票对账有差异', '已记录，待财务核', '昨天', '已办', False, 'gry')]
    if new: base.insert(0, NT('三级螺纹 25 已到货', '询价过的客户可以回复了', '11:20', '新', True, 'cer'))
    return HD('通知') + SUMG('2' if new else '1', '2' if new else '1') + SEG('全部') + NTL(base)
def sheet():
    c = CE(('到货（吨）', '40.000'), ('在库可用（吨）', '52.400'), ('询价客户（家）', '2'), big=20)
    rows = ''.join('<div class=rr style="display:flex;align-items:center;gap:8px;min-height:56px"><div class=c1 style="flex:1">%s</div><div class=c2 style="width:80px;text-align:right">%s</div><div class=wbtn style="height:36px;padding:0 14px;font-size:13px">去回复</div></div>' % x for x in [('某某钢构', '20.000'), ('某某建工', '16.000')])
    tb = '<div class=tbl3><div class=hh style="display:flex;gap:8px"><div class=c1 style="flex:1">客户</div><div class=c2 style="width:80px;text-align:right">询价（吨）</div><div style="width:64px"></div></div>%s</div>' % rows
    return SHT('<div class=sht>到货提醒　三级螺纹 25</div><div style="margin-top:8px"><span class=cer>缺货已解除</span></div>' + c + tb)
a = [FR('L402 改前　通知列表：缺货信号之后没有后续', ntl(False)), FR('L402-1 改后　多一条「已到货」，只给提过询价的业务经理', ntl(True))]
b = [FR('L402-2 点开：到货与可用吨数，逐个询价客户给「去回复」', ntl(True), False, sheet()), FR('L402-2 .lite　点开', ntl(True), True, sheet())]
bld('L402-缺货解除提醒', 'L402 缺货解除后提示业务经理可回复客户', '落点：通知列表与点开半屏，沿用 L423 缺货信号的版式。只给自己客户询过价的业务经理，仅站内。第二排右为 .lite 降级。', [a, b])
