# -*- coding: utf-8 -*-
from mD_common import *
def mk(lab, f, lite=False):
    h, e = f(lite); return FR(lab, h, lite, e)
TABS = '<div class=tabs2><div class=on>今天先办</div><div>我的数</div><div>问 AI</div></div>'
ITEMS = [('JH-1012-03', '某某钢构　三级螺纹 25', '40.000'), ('JH-1012-05', '某某钢构　三级螺纹 25', '18.000'), ('JH-1012-06', '某某机械　三级螺纹 25', '30.000')]
def rows(sel, chk):
    h = ''
    for i, (no, nm, t) in enumerate(ITEMS):
        c = ('<span class="chk2%s">%s</span>' % (' on' if i in sel else '', (str(sel.index(i) + 1) if i in sel else ''))) if chk else ''
        h += '<div class=lr style="gap:12px;min-height:64px">%s<div style="flex:1"><div>%s</div><div style="font-weight:400;font-size:13px">%s</div></div><div style="text-align:right"><div style="font-size:12px;font-weight:400;color:#5F6368">吨</div><div>%s</div></div></div>' % (c, no, nm, t)
    return '<div class="g lst">%s</div>' % h
def bar(n):
    return '<div class="bbar g"><div style="padding-left:12px"><div style="font-size:12px;color:#5F6368">已选（单）</div><div style="font-size:18px;font-weight:700">%d</div></div><span class="kb f" style="margin-left:auto">带回问 AI</span></div>' % n
def a1(l): return NAV('今天先办') + TABS + rows([], False), ''
def a2(l): return NAV('今天先办') + TABS + rows([], True), ''
def a3(l): return NAV('今天先办') + TABS + rows([1, 0], True) + bar(2), ''
def a4(l):
    return TOP() + INB(send='on', ph='JH-1012-05、JH-1012-03'), ''
rws = [[mk('改前　今天先办没有勾选', a1), mk('改后　每单前多一个勾选，序号为勾选顺序', a2)],
       [mk('改后　勾选两单，底部固定条「带回问 AI」', a3), mk('改后　点后进问 AI 页，勾选结果作为提问带入输入栏', a4)],
       [mk('改后 .lite 降级　勾选两单', a3, True), mk('改后 .lite 降级　勾选前', a2, True)]]
SH('L361-带回问AI', 'L361 今天先办里排序、勾选后，一键「带回问 AI」，把结果作为提问带过去',
   '左改前、右改后；第二排为勾选后与带入问 AI 页，第三排为 .lite。今天先办是问 AI 页内的页签，不属看板首屏。', rws)
