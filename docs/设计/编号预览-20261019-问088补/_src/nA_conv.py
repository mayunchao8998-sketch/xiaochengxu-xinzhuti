# -*- coding: utf-8 -*-
from nA_hist import *
gen.CSS += '''
.um.hl{box-shadow:0 0 0 2px rgba(66,146,150,.55),0 6px 16px rgba(48,120,124,.2)}
.jmp{display:flex;justify-content:flex-end;margin:0 8px}
.dn3{opacity:.55}
'''
def TH(t='三级螺纹 25'): return THEAD(t)
def jump(cur, tot):
    return '<div class=jmp><div class=brn><span class="ar3%s">‹</span><div class=g2><div><div class=k>提问</div><div class=v>%d</div></div><div><div class=k>共（条）</div><div class=v>%d</div></div></div><span class="ar3%s">›</span></div></div>' % (' off' if cur == 1 else '', cur, tot, ' off' if cur == tot else '')
C2 = cells3('42.000', '10.000', '32.000')
def U(t, hl=False): return UM(t).replace('class=um', 'class="um hl"') if hl else UM(t)
def conv(hl=None, tail=True):
    b = U(QQ, hl == 1) + A('三级螺纹 25 现在这样：', C1, SC)
    b += U('盘螺 8 呢', hl == 2) + A('盘螺 8 现在这样：', C2, SC)
    if tail: b += U('某某钢构 这周能提哪些货', hl == 3) + A('某某钢构 这周可提 三级螺纹 25 与盘螺 8：', cells3('58.400', '12.000', '70.400').replace('在库（吨）', '三级螺纹 25（吨）').replace('待出（吨）', '盘螺 8（吨）').replace('可用（吨）', '合计（吨）'), SC)
    return b
