# -*- coding: utf-8 -*-
from mE_common import *
A1 = A('三级螺纹 25 现在这样：', cells3('86.400', '28.000', '58.400'), SCOPE)
gen.CSS += '''
.hr3 .pc{position:relative}.hr3 .pc:after{content:'';position:absolute;left:-8px;right:-8px;top:-7px;bottom:-7px}
'''
def swipe(new):
    ex = '<div style="display:flex;gap:8px;margin-left:auto;align-items:center">%s%s</div>' % (pc('另起一支', 'cel') if new else '', pc('删除'))
    return HDR('历史记录') + '<div style="padding:16px 0 0">' + HROW('盘螺 8 库存', '10-19 09:41', 'box', ex) + HROW('三级螺纹 25 还剩几吨', '10-18 16:20') + HROW('某某钢构 JH-1012-03 到哪了', '10-18 11:05') + '</div>'
def newchat():
    return TOP() + '<div style="margin:8px 16px 0">%s</div>' % pc('来自 盘螺 8 库存', 'cel') + UM('三级螺纹 32 还剩几吨') + A('三级螺纹 32 现在这样：', cells3('41.200', '12.500', '28.700'), SCOPE) + IBX()
def merged():
    sub = '<div style="margin-left:auto;width:88px;text-align:left">%s</div>' % GRID([('分支（个）', '1')])
    return HDR('历史记录') + '<div style="padding:16px 0 0">' + HROW('盘螺 8 库存', '10-19 09:41', 'box', sub) + HROW('三级螺纹 32 还剩几吨', '10-19 09:58', 'box', '', True) + HROW('三级螺纹 25 还剩几吨', '10-18 16:20') + HROW('某某钢构 JH-1012-03 到哪了', '10-18 11:05') + '</div>'
r1 = [FR('改前　历史列表左滑只有「删除」', swipe(False)), FR('改后　左滑多一个「另起一支」', swipe(True))]
r2 = [FR('改后　点「另起一支」：新对话头部带「来自」胶囊', newchat()), FR('改后　历史列表：父行与分支行合并展示', merged())]
r3 = [FR('改后 .lite　左滑', swipe(True), True), FR('改后 .lite　新对话', newchat(), True)]
build('L385-另起一支', 'L385 历史会话另起一支', '另起一支后新对话继承上文，列表里父行带分支数格，子行缩进。第三排 .lite 降级。', [r1, r2, r3])
