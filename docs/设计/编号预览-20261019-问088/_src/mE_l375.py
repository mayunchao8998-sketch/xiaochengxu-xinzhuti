# -*- coding: utf-8 -*-
from mE_common import *
QL = '本月三级螺纹 25 毛利多少'
ANSL = A('本月三级螺纹 25 毛利：', GRID([('毛利（万元）', '12.400'), ('销量（吨）', '86.400'), ('吨毛利（元）', '1,435.19')]), '查了：成交、库存')
def tgl(on): return '<span class="tg%s">%s</span>' % (' cel' if on else '', svg(ICON_DEEP, '#1F5A5C' if on else '#43464A', 20, 1.9))
def pg(kind, deep=False):
    b = TOP() + UM(QL) + ANSL
    if kind == 'typing': return b + IBX('上月的毛利为什么低', mid=tgl(deep))
    if kind == 'wait': return b + UM('上月的毛利为什么低') + WAIT('正在深度查证…') + IBX(mid=tgl(True), send='dim')
    return b + IBX(mid=tgl(deep) if kind == 'new' else '')
r1 = [FR('改前　输入框旁没有开关', pg('old')), FR('改后　输入框旁多一个深度查证图标，默认关（快答）', pg('new'))]
r2 = [FR('改后　点亮图标：本次走深度查证', pg('typing', True)), FR('改后　发出后：图标保持亮，等待态写查证中', pg('wait'))]
r3 = [FR('改后 .lite　关', pg('new'), True), FR('改后 .lite　开', pg('typing', True), True)]
build('L375-深度查证开关', 'L375 输入框旁「深度查证」开关', '公司领导、杨晓锋的问 AI 输入框。改前｜改后；第二排开启与发出后；第三排 .lite 降级。', [r1, r2, r3])
