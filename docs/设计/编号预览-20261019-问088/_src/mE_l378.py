# -*- coding: utf-8 -*-
from mE_common import *
def chip(i, b=False, x=True): return '<span class=chip3><span class="th3%s"></span>图 %d%s</span>' % (' b' if b else '', i, '<span class=x3>×</span>' if x else '')
def strip(kind):
    if kind == 'old': inner = '<span class=thp></span><span class="thp b"></span>'
    else: inner = chip(1) + chip(2, True)
    return '<div style="position:absolute;left:16px;bottom:124px;display:flex;gap:8px;align-items:center;min-height:44px">%s</div>' % inner
REF = '<b style="color:#1F5A5C">图 2</b>'
def comp(kind):
    b = TOP() + UM('三级螺纹 25 还剩几吨') + ANS
    if kind == 'old': return b + strip('old') + IBX('第二张的车牌', multi=False)
    return b + strip('new') + IBX('图 1 的净重，图 2 的车牌')
PLATE = GRID([('图 1 净重（吨）', '28.000'), ('图 2 车牌', '晋A 1****')])
def sent(kind):
    b = TOP()
    if kind == 'old': b += '<div class=um><div style="display:flex;gap:8px;margin-bottom:8px"><span class=thp></span><span class="thp b"></span></div>净重和车牌</div>'
    else: b += '<div class=um><div style="display:flex;gap:8px;margin-bottom:8px;flex-wrap:wrap">%s%s</div>图 1 的净重，图 2 的车牌</div>' % (chip(1, False, False), chip(2, True, False))
    b += A('读到了：', PLATE, '查了：图片') if kind == 'new' else A('读到了：', GRID([('净重（吨）', '28.000'), ('车牌', '晋A 1****')]), '查了：图片')
    return b + IBX()
r1 = [FR('改前　多张图只是并排缩略图', comp('old')), FR('改后　按序标成芯片「图 1」「图 2」，提问可点名引用', comp('new'))]
r2 = [FR('改前　发出后：气泡里是无序缩略图', sent('old')), FR('改后　发出后：气泡里芯片带序号，回答按序号对应', sent('new'))]
r3 = [FR('改后 .lite　待发芯片', comp('new'), True), FR('改后 .lite　发出后', sent('new'), True)]
build('L378-多图序号芯片', 'L378 多张图标成「图 1」「图 2」芯片', '物采、业务经理的问 AI 页（闻喜库不接 AI，不涉及）。第三排 .lite 降级。车牌用占位。', [r1, r2, r3])
