# -*- coding: utf-8 -*-
from mD_common import *
Q1 = '三级螺纹 25 还剩几吨'
def part(): return A('三级螺纹 25 现在在库 86.400 吨，待出', '', SCOPE)
def full():
    return A('三级螺纹 25 现在这样：', cells3('86.400', '28.000', '58.400'), SCOPE)
def f_before(lite):
    return TOP() + UM(Q1) + part() + '<div class=dst><i></i>连接中断</div>' + ACTS() + INB(), ''
def f_after(lite):
    return TOP() + UM(Q1) + part() + '<div class=dst><i></i>连接中断</div><div class=dcr><span class="kb s">继续</span><span class="gb s">重新回答</span></div>' + INB(), ''
def f_done(lite):
    return TOP() + UM(Q1) + full() + '<div class="dst ok"><i></i>已接上</div>' + ACTS() + INB(), ''
def mk(lab, f, lite=False):
    h, e = f(lite); return FR(lab, h, lite, e)
rows = [
 [mk('改前　中途断线：只留一截字，只能重新回答', f_before), mk('改后　断点处多一个「继续」胶囊', f_after)],
 [mk('改后　点「继续」：从断点接着出完，带着前文', f_done), mk('改后 .lite 降级　「继续」胶囊', f_after, True)],
]
SH('L356-断线续答', 'L356 断线续答：保留已出的字，末尾「继续」胶囊从断点接着答',
   '左改前、右改后；第二排左为续答完成，右为 .lite 降级。落在：库管、业务经理的问 AI 回答页。', rows)
