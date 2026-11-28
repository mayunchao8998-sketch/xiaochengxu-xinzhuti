# -*- coding: utf-8 -*-
from mD_common import *
gen.CSS += '''
.tapn{display:inline-block;padding:0 6px;border-radius:8px;color:#1F5A5C;font-weight:700;position:relative;background:linear-gradient(158deg,rgba(92,170,172,.34),rgba(66,146,150,.17) 52%,rgba(255,255,255,.4));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.38)}
.tapn:after{content:'';position:absolute;left:-4px;right:-4px;top:-12px;bottom:-12px}
.lite .tapn{background:#CDE5E4}
'''
def mk(lab, f, lite=False):
    h, e = f(lite); return FR(lab, h, lite, e)
def ans(tap):
    a, b = ('<span class=tapn>86.400</span>', '<span class=tapn>28.000</span>') if tap else ('86.400', '28.000')
    return TOP() + UM('三级螺纹 25 还剩几吨') + A('三级螺纹 25 在库 %s 吨，待出 %s 吨。' % (a, b), '', SCOPE) + ACTS()
def src(hl):
    rows = ''
    for i, (n, t) in enumerate([('盘螺 8', '52.000'), ('三级螺纹 25', '86.400'), ('三级螺纹 20', '40.250')]):
        rows += '<div class="lr%s" style="gap:12px;min-height:64px;border-radius:16px;padding:0 12px"><span style="flex:1">%s</span><div style="text-align:right"><div style="font-size:12px;font-weight:400;color:#5F6368">在库（吨）</div><div>%s</div></div></div>' % (' glow0' if (hl and i == 1) else '', n, t)
    return NAV('库存') + '<div class="g lst">%s</div>' % rows
def a1(l): return ans(False) + INB(), ''
def a2(l): return ans(True) + INB(), ''
def a3(l): return src(False), ''
def a4(l): return src(True), ''
rws = [[mk('改前　回答里的数是普通文字', a1), mk('改后　数可点', a2)],
       [mk('改前　去原页只到库存列表', a3), mk('改后　点数后跳到原单行并高亮', a4)],
       [mk('改后 .lite 降级　数可点', a2, True), mk('改后 .lite 降级　原行高亮', a4, True)]]
SH('L370-点数跳原行', 'L370 回答里的数点击后跳到原单行并高亮',
   '左改前、右改后；第二排为原页的前后，第三排为 .lite。落在：业务经理、领导，问 AI 页。', rws)
