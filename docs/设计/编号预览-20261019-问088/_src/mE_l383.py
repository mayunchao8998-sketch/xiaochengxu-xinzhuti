# -*- coding: utf-8 -*-
from mE_common import *
def pair(q, a): return UM(q) + a
A1 = A('三级螺纹 25 现在这样：', cells3('86.400', '28.000', '58.400'), SCOPE)
A2 = A('盘螺 8 现在这样：', cells3('32.600', '6.000', '26.600'), SCOPE)
A3 = A('三级螺纹 32 现在这样：', cells3('41.200', '12.500', '28.700'), SCOPE)
def hl(q): return '<div class=um style="box-shadow:0 0 0 2px rgba(66,146,150,.45)">%s</div>' % q
def conv(mid_hl=False):
    return TOP() + UM('三级螺纹 25 还剩几吨') + A1 + (hl('盘螺 8 还剩几吨') if mid_hl else UM('盘螺 8 还剩几吨')) + A2 + UM('三级螺纹 32 还剩几吨')
def opr(t, cel=False): return '<div class="opr%s"><span>%s</span></div>' % (' on' if cel else '', t)
SHT = SH('回退到这条', opr('恢复到这条', True) + opr('压缩此条之前') + opr('压缩此条之后') + opr('算了'))
def mark(n):
    return '<div style="display:flex;align-items:center;gap:12px;margin:16px 16px 0"><i style="flex:1;height:1px;background:rgba(66,146,150,.35)"></i>%s<i style="flex:1;height:1px;background:rgba(66,146,150,.35)"></i></div>' % pc('已恢复到这条', 'cel')
rest = TOP() + UM('三级螺纹 25 还剩几吨') + A1 + hl('盘螺 8 还剩几吨') + mark(0) + '<div style="margin:16px 16px 0">%s</div>' % GRID([('移除后续（条）', '2')]) + IBX()
r1 = [FR('改前　长按没有任何反应', conv() + IBX()), FR('改后　长按某条：青瓷描边，底部弹出回退菜单', conv(True) + IBX(), False, SHT)]
r2 = [FR('改后　点「恢复到这条」：后续对话收起', rest), FR('改后 .lite　回退菜单', conv(True) + IBX(), True, SHT)]
build('L383-长按回退菜单', 'L383 长按任一条出回退菜单', '四项：恢复到这条、压缩此条之前、压缩此条之后、算了。第二排右为 .lite 降级。', [r1, r2])
