# -*- coding: utf-8 -*-
from mD_common import *
def mk(lab, f, lite=False):
    h, e = f(lite); return FR(lab, h, lite, e)
def body(): return TOP() + UM('给某某钢构写一份催款函') + A('已生成稿件：催款函', '<div style="font-size:14px">某某钢构　三级螺纹 25　30.000 吨</div>', '查了：订单') 
PILL = '<div class=abv><span class="gb s">本会话已生成 2 份稿件</span></div>'
def b1(l): return body() + INB(), ''
def b2(l): return body() + PILL + INB(), ''
def b3(l):
    lst = '<div style="margin:0 16px"><div class=lr style="gap:12px"><span>催款函　某某钢构</span><span class=u style="margin-left:auto">10-19 14:20</span></div><div class=lr style="gap:12px"><span>报价单　某某建工</span><span class=u style="margin-left:auto">10-19 14:05</span></div></div>'
    return body() + INB() + DR('本会话稿件', lst), ''
rws = [[mk('改前　输入栏上方没有药丸', b1), mk('改后　输入栏上方一个药丸', b2)],
       [mk('改后　点开是稿件列表', b3), mk('改后 .lite 降级　药丸', b2, True)]]
SH('L362-稿件药丸', 'L362 输入栏上方的小药丸显示「本会话已生成 2 份稿件」，点开是列表',
   '左改前、右改后；第二排为展开列表与 .lite 降级。落在：领导、业务经理，问 AI 页。', rws)
