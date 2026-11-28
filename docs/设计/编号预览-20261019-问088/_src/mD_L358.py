# -*- coding: utf-8 -*-
from mD_common import *
Q1 = '三级螺纹 25 还剩几吨'
def ans(): return TOP() + UM(Q1) + A('三级螺纹 25 现在这样：', cells3('86.400', '28.000', '58.400'), SCOPE)
SAVE = '<span class=pl2>存入口径库</span>'
PEND = '<span class=pl2 style="color:#1F5A5C">待领导确认</span>'
def f1(l): return ans() + ACTS() + INB(), ''
def f2(l): return ans() + ACTS(SAVE) + INB(), ''
def f3(l): return ans() + ACTS(PEND) + INB(), ''
def f4(l):
    body = ('<div style="padding:4px 16px 0"><div style="font-size:15px;font-weight:600">三级螺纹 25 的在库口径</div>' + NG([('在库（吨）', '86.400'), ('待出（吨）', '28.000'), ('可用（吨）', '58.400')]) +
            '<div style="font-size:13px;margin-top:8px">提交人　某某（业务经理）</div></div>' +
            '<div class=btns><span class="gb">退回</span><span class="kb f">确认生效</span></div>')
    return ans() + ACTS(PEND) + INB() + DR('待确认的口径', body), ''
def f5(l):
    return ans() + ACTS('<span class=pl2 style="color:#1F5A5C">已入口径库</span>') + INB(), ''
def mk(lab, f, lite=False):
    h, e = f(lite); return FR(lab, h, lite, e)
rows = [
 [mk('改前　回答下方没有存入口径库', f1), mk('改后　动作行多一个「存入口径库」', f2)],
 [mk('改后　业务经理提交后　待领导确认', f3), mk('改后　公司领导打开待确认的口径', f4)],
 [mk('改后　领导确认后　已入口径库', f5), mk('改后 .lite 降级　领导确认半屏', f4, True)],
]
SH('L358-存入口径库', 'L358 采纳的结论一键存入口径库，须领导确认才生效',
   '左改前、右改后；第二排为提交后与领导确认半屏，第三排为确认后与 .lite 降级。落在：业务经理提交、公司领导确认，问 AI 页回答下方。', rows)
