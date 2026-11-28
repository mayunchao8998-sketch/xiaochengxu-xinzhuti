# -*- coding: utf-8 -*-
from mD_common import *
def mk(lab, f, lite=False):
    h, e = f(lite); return FR(lab, h, lite, e)
def think(bg): return '<div class="g" style="margin:12px 16px 0 56px;padding:12px 16px"><div style="font-size:14px;font-weight:600">正在比对 3 张单</div><div class=dcr style="margin:8px 0 0">%s<span class="gb s">停止</span></div></div>' % ('<span class="kb s">放到后台</span>' if bg else '')
Q = UM('三个客户的单子哪个先出最划算')
def a1(l): return TOP() + Q + think(False) + INB(stop=True), ''
def a2(l): return TOP() + Q + think(True) + INB(stop=True), ''
def a3(l): return TOP() + Q + UM('三级螺纹 25 还剩几吨') + A('三级螺纹 25 现在这样：', cells3('86.400', '28.000', '58.400'), SCOPE) + '<div class=abv><span class="gb s">后台运行中　多单比对</span></div>' + INB(), ''
def a4(l):
    rows = '<div class=lr style="gap:12px"><div style="flex:1"><div>多单比对</div><div style="font-weight:400;font-size:13px">3 张单　10-19 14:32</div></div><div class="dst ok" style="margin:0"><i></i>已完成</div></div><div class=lr style="gap:12px"><div style="flex:1"><div>周报研判</div><div style="font-weight:400;font-size:13px">10-19 14:10</div></div><div class="dst ok" style="margin:0"><i></i>已完成</div></div>'
    return NAV('任务中心') + '<div class="g lst">%s</div>' % rows, ''
rws = [[mk('改前　运行中只有「停止」', a1), mk('改后　多一个「放到后台」', a2)],
       [mk('改后　放到后台后　回对话继续问别的', a3), mk('改后　完成后进任务中心', a4)],
       [mk('改后 .lite 降级　运行中', a2, True), mk('改后 .lite 降级　后台运行中', a3, True)]]
SH('L365-放到后台', 'L365 长任务运行中可「放到后台」，回对话继续问别的，完成后进任务中心',
   '左改前、右改后；第二排为后台中与完成，第三排为 .lite。落在：领导，周报研判、多单比对。', rws)
