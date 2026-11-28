# -*- coding: utf-8 -*-
from mC_common import *
CARET = '<i></i>'
def it(ic, t, u='', hl=False):
    return '<div class="pit%s">%s<span class=t>%s</span><span class=u>%s</span></div>' % (' hl' if hl else '', circ(ic, '#43464A', 32, 16), t, u)
def pk(tabs, on, items, note=''):
    tb = ''.join('<div class="pbn%s">%s</div>' % (' on' if i == on else '', t) for i, t in enumerate(tabs))
    return '<div class=cpk><div class=ptb>%s</div>%s</div>' % (tb, ''.join(items))
TABS = ['单号', '客户', '规格', '仓库']
def pg(inner, role='业务经理'):
    return TOP() + hello(role) + inner
def f324(lite):
    a = FR('改前　输入「@」只是一个字符', pg(ibx('@' + CARET, quick=False)), lite)
    p1 = pk(TABS, 0, [it(P_LIST, 'JH-1012-03', '三级螺纹 25', True), it(P_LIST, 'JH-1012-02', '盘螺 8'), it(P_LIST, 'JH-1011-07', '三级螺纹 32')])
    b = FR('改后-1　弹出引用选择器：单号页签', pg(ibx('@' + CARET, quick=False)) + p1, lite)
    p2 = pk(TABS, 1, [it(P_FOLDER, '某某钢构', '28.000 吨在途', True), it(P_FOLDER, '某某建材', '12.500 吨在途'), it(P_FOLDER, '某某机电', '无在途')])
    c = FR('改后-2　客户页签（候选按岗位权限过滤）', pg(ibx('@某' + CARET, quick=False)) + p2, lite)
    d = FR('改后-3　选中后变成输入框里的芯片', pg(ibx('<span class=cch>JH-1012-03</span><span>还差几车</span>' + CARET, quick=False)), lite)
    return [[a, b], [c, d]]
def f325(lite):
    p1 = pk(['常用动作'], 0, [it(P_BOX, '查库存', '', True), it(P_PLAN, '提计划'), it(P_YEN, '待开票'), it(P_DL, '导出')])
    p2 = pk(['常用动作'], 0, [it(P_BOX, '查库存', '', True), it(P_CHART, '做周报'), it(P_DL, '导出'), it(P_LIST, '看待批')])
    a = FR('改前　输入「/」无反应', pg(ibx('/' + CARET, quick=False)), lite)
    b = FR('改后-1　业务经理：动作清单', pg(ibx('/' + CARET, quick=False)) + p1, lite)
    c = FR('改后-2　公司领导：动作随岗位变化', pg(ibx('/' + CARET, quick=False), '公司领导') + p2, lite)
    return [[a, b], [c]]
x = f324(False); xl = f324(True)
save('L324-@引用', 'L324 输入「@」弹引用选择器，选中变芯片', '第一排改前｜改后-1；第二排改后-2｜改后-3；第三排为 .lite 降级。', x + [[xl[0][1], xl[1][0]]], 2)
y = f325(False); yl = f325(True)
save('L325-斜杠动作', 'L325 输入「/」弹常用动作清单', '第一排改前｜业务经理；第二排公司领导｜.lite 降级。', [y[0], [y[1][0], yl[0][1]]], 2)
