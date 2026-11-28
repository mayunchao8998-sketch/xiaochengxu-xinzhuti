# -*- coding: utf-8 -*-
from mD_common import *
Q1 = '三级螺纹 25 还剩几吨'
def prev(): return TOP() + UM(Q1) + A('三级螺纹 25 现在这样：', cells3('86.400', '28.000', '58.400'), SCOPE) + ACTS()
TG0 = '<span class=tg>直查</span>'
TG1 = '<span class="tg on">直查</span>'
def f1(lite): return prev() + INB(), ''
def f2(lite): return prev() + INB(left=TG0), ''
def f3(lite): return TOP() + UM(Q1) + INB(left=TG1, send='on', ph='三级螺纹 25'), ''
def f4(lite):
    sc = SCOPE + '<span class=fx>直查</span>'
    return TOP() + UM('三级螺纹 25') + A('三级螺纹 25 现在这样：', cells3('86.400', '28.000', '58.400') + '<div style="font-size:14px;margin-top:8px">可用 58.400 吨，下一单够出。</div>', sc) + ACTS() + INB(left=TG1), ''
def mk(lab, f, lite=False):
    h, e = f(lite); return FR(lab, h, lite, e)
rows = [
 [mk('改前　输入栏：没有直查', f1), mk('改后　输入栏左侧多一个「直查」开关（关）', f2)],
 [mk('改后　开关打开，输入查询词', f3), mk('改后　规则直答放进对话，AI 只据此解释', f4)],
 [mk('改后 .lite 降级　开关（关）', f2, True), mk('改后 .lite 降级　直答结果', f4, True)],
]
SH('L357-直查开关', 'L357 直查：输入栏旁一个开关，打开后走规则直答、不调混元找数',
   '左改前、右改后；第二排为开关打开后的输入与结果，第三排为 .lite 降级。落在：库管、业务经理的问 AI 页输入栏。', rows)
