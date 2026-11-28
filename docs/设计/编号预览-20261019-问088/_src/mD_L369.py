# -*- coding: utf-8 -*-
from mD_common import *
gen.CSS += '''
.stp{margin-left:auto;display:flex;align-items:center;gap:8px;font-size:17px;font-weight:700}
.stp i{width:40px;height:40px;border-radius:20px;background:rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(60,66,72,.14);display:flex;align-items:center;justify-content:center;font-style:normal;font-weight:400;position:relative}
.stp i:after{content:'';position:absolute;left:-2px;right:-2px;top:-2px;bottom:-2px}
.stp.chg b{color:#1F5A5C}
.slab{font-size:13px;color:#5F6368;margin:12px 0 4px}
'''
def mk(lab, f, lite=False):
    h, e = f(lite); return FR(lab, h, lite, e)
def stp(v, chg): return '<span class="stp%s"><i>－</i><b>%s</b><i>＋</i></span>' % (' chg' if chg else '', v)
def page(price, chg):
    d = '+900.00' if chg else ''
    r = [('现在卖（元）', '−1,800.00' if chg else '−2,700.00', 'neg', d), ('压 30 天（元）', '−2,205.00' if chg else '−3,105.00', 'neg', d), ('压 60 天（元）', '−2,610.00' if chg else '−3,510.00', 'neg', d)]
    top = GL('<div class=lr style="gap:12px;min-height:56px"><span>现价（元/吨）</span>%s</div>' % (stp(price, chg) if price else '<span style="margin-left:auto">3,010.00</span>') + '<div class=lr style="gap:12px;min-height:56px"><span>数量（吨）</span><span style="margin-left:auto">30.000</span></div>')
    return NAV('卖还是压') + top + GL('<div style="font-size:15px;font-weight:600;margin-bottom:8px">各方案盈亏</div>' + NG(r, 'sm2') + '<div class=slab>新增利息（元）</div>' + NG([('现在卖', '0.00'), ('压 30 天', '405.00'), ('压 60 天', '810.00')], 'sm2'))
gen.CSS += '.ngc.sm2 .v{font-size:17px}\n'
def a1(l): return page(None, False), ''
def a2(l): return page('3,010.00', False), ''
def a3(l): return page('3,040.00', True), ''
rws = [[mk('改前　现价固定，要改只能退出重算', a1), mk('改后　现价可调　±', a2)],
       [mk('改后　现价调到 3,040.00　数格联动，显示变化量', a3), mk('改后 .lite 降级　调整后', a3, True)]]
SH('L369-假设联动重算', 'L369 改一个假设，下游数格联动重算并显示变化量，由程序算',
   '左改前、右改后；第二排为调整后与 .lite。落在：公司领导，卖还是压测算（G03）、保本价。', rws)
