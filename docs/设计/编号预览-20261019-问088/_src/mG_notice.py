# -*- coding: utf-8 -*-
from mG_common import *
gen.CSS += ".tcx .cells2,.lite .tcx .cells2{background:none !important;box-shadow:none !important}"

# ---------- L406 盯审批 ----------
def ntpage(new, lite):
    base = [NT('计划 JH-1012-05 待审批', '某某钢构　三级螺纹 25', '09:12', '待办', True),
            NT('进项发票对账有差异', '已记录，待财务核', '昨天', '已办', False, 'gry'),
            NT('结算单 JS-1011-02 已确认', '盘螺 8', '10-11', '已办', False, 'gry')]
    if new:
        base.insert(0, NT('计划 JH-1012-03 审批超时', '已等待 26 小时　待你审批', '09:30', '待办', True, 'amb'))
    return HD('通知') + SUMG('2' if new else '1', '2' if new else '1') + SEG('全部') + NTL(base)
def tcpage(new, lite):
    cells = [('数量（吨）', '40.000'), ('金额（万元）', '16.000')]
    if new: cells.append(('已等待（小时）', '26'))
    card = ('<div class="g tcx"><div class=th0><span class=blu>计划审批</span><b>JH-1012-03</b>%s</div>'
            '<div style="font-size:13px;color:#5F6368;margin-top:8px">某某钢构　三级螺纹 25</div>%s'
            '<div class=stp0><div class=stat><span class=%s>%s</span></div><div class=cbtn style="height:44px">去审批</div></div></div>'
            ) % ('<span class=amb>超时</span>' if new else '', CE(*cells, big=22, amber=(2,) if new else ()), 'amb' if new else 'blu', '待你审批')
    card2 = ('<div class="g tcx"><div class=th0><span class=blu>结算对账</span><b>JS-1011-04</b></div>'
             '<div style="font-size:13px;color:#5F6368;margin-top:8px">盘螺 8</div>%s'
             '<div class=stp0><div class=stat><span class=gry>待确认</span></div><div class=wbtn>去处理</div></div></div>') % CE(('数量（吨）', '8.000'), ('金额（万元）', '3.360'), big=22)
    return HD('任务中心') + SEG('该我办') .replace('全部', '该我办').replace('待办', '我提的').replace('已办', '已办结') + card + card2
r1 = [FR('L406　通知列表　改前', ntpage(False, 0)), FR('L406-1　改后：置顶一行「审批超时」，进未读和待办计数', ntpage(True, 0))]
r2 = [FR('L406　任务中心　改前', tcpage(False, 0)), FR('L406-2　改后：待审卡多一格「已等待（小时）」＋超时胶囊', tcpage(True, 0))]
r3 = [FR('L406-1　改后　.lite 降级', ntpage(True, 1), True), FR('L406-2　改后　.lite 降级', tcpage(True, 1), True)]
three('L406-盯审批超时提醒', 'L406 盯审批：审批超时提醒审批人', '左改前、右改后；第三排为 .lite 降级。落点：通知列表与任务中心「该我办」；计入每天 3 条，22～7 点不推。', [r1, r2, r3], 2)

# ---------- L423 缺货信号 ----------
def sig(role):
    if role == 'wc':
        cust = [('某某钢构', '20.000', '09:10'), ('某某建工', '16.000', '10:25'), ('某某路桥', '10.000', '11:02')]
        c = CE(('询价客户（家）', '3'), ('合计（吨）', '46.000'), ('在库可用（吨）', '12.400'), big=20)
    else:
        cust = [('某某钢构', '20.000', '09:10'), ('某某建工', '16.000', '10:25')]
        c = CE(('我的客户（家）', '2'), ('合计（吨）', '36.000'), ('在库可用（吨）', '12.400'), big=20)
    rows = ''.join('<div class=rr><div class=c1>%s</div><div class=c2>%s</div><div class=c3>%s</div></div>' % x for x in cust)
    tb = '<div class=tbl3><div class=hh><div class=c1>客户</div><div class=c2>询价（吨）</div><div class=c3>时间</div></div>%s</div>' % rows
    return ('<div class=sht>缺货信号　三级螺纹 25</div><div style="margin-top:8px"><span class=amb>今日询价</span></div>' + c + tb +
            '<div style="margin-top:12px"><span class=src>出处 ›</span></div>')
def ntsig(new):
    base = [NT('计划 JH-1012-05 待审批', '某某钢构　三级螺纹 25', '09:12', '待办', True),
            NT('进项发票对账有差异', '已记录，待财务核', '昨天', '已办', False, 'gry')]
    if new: base.insert(0, NT('缺货信号：三级螺纹 25', '同日多家客户询价', '11:05', '新', True, 'amb'))
    return HD('通知') + SUMG('2' if new else '1', '2' if new else '1') + SEG('全部') + NTL(base)
a = [FR('L423　通知列表　改前', ntsig(False)), FR('L423-1　改后：多一条缺货信号（物采和相关业务经理，仅站内）', ntsig(True))]
b = [FR('L423-2　点开　物采视角', ntsig(True), False, SHT(sig('wc'))), FR('L423-3　点开　业务经理视角：只含自己的客户', ntsig(True), False, SHT(sig('sm')))]
c = [FR('L423-1　.lite 降级', ntsig(True), True), FR('L423-2　点开　.lite 降级', ntsig(True), True, SHT(sig('wc')))]
three('L423-缺货信号', 'L423 同规格同日多客户询价聚合成缺货信号', '左改前、右改后；第二排为点开后的半屏；第三排为 .lite 降级。仅站内提醒，外发不开；计入每天 3 条。', [a, b, c], 2)
