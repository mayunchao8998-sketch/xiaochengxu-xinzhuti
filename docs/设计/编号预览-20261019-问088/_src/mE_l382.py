# -*- coding: utf-8 -*-
from mE_common import *
def LONGP(n):
    z, d, k = ('86.400', '28.000', '58.400') if n == '25' else ('41.200', '12.500', '28.700')
    return '<div style="font-size:14px;line-height:22px;color:#43464A;margin-top:12px">在库 %s 吨里有 %s 吨已排给某某钢构的出库计划，下周二前发出，剩余 %s 吨可以继续接单；另有两批在途货按到港日期排在周四之后，需要等入库确认才算可用。</div>' % (z, d, k)
def lg(n='25'):
    c = cells3('86.400', '28.000', '58.400') if n == '25' else cells3('41.200', '12.500', '28.700')
    return A('三级螺纹 %s 当前库存如下：' % n, c + LONGP(n), SCOPE)
def sh(n='25'):
    c = cells3('86.400', '28.000', '58.400') if n == '25' else cells3('41.200', '12.500', '28.700')
    return A('三级螺纹 %s：' % n, c, SCOPE)
def HDX():
    hist = '<span class=tg>%s</span>' % svg(IC['clock'][0], '#43464A', 20, 1.9)
    return '<div class=tp style="margin-top:44px">%s<div style="flex:1"></div>%s%s%s</div>' % (hist, pc('详略 简洁'), pc('无痕'), pc('新对话', 'cel'))
def pg(on, ans, q='三级螺纹 25 还剩几吨', br=''):
    return HDX() + UM(q) + br + ans + IBX()
r1 = [FR('场景一　点重新回答，改前：简洁档变回长篇', pg('', lg())), FR('场景一　点重新回答，改后：仍是简洁档', pg('', sh()))]
BRW = '<div style="display:flex;justify-content:flex-end;margin:8px 16px 0">%s</div>' % BR(2, 2)
r2 = [FR('场景二　改问重问，改前：新分支变回长篇', pg('', lg('32'), '三级螺纹 32 还剩几吨', BRW)), FR('场景二　改问重问，改后：新分支仍是简洁档', pg('', sh('32'), '三级螺纹 32 还剩几吨', BRW))]
r3 = [FR('改后 .lite　重新回答', pg('', sh()), True), FR('改后 .lite　改问重问', pg('', sh('32'), '三级螺纹 32 还剩几吨', BRW), True)]
build('L382-风格立即生效', 'L382 回答详略风格改了立即生效', '顶栏详略选「简洁」后，重新回答与改问重问沿用当前档（档名同 L389：简洁、正式、讲解）。第三排 .lite 降级。', [r1, r2, r3])
