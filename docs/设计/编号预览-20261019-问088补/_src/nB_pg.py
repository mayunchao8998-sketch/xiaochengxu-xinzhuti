# -*- coding: utf-8 -*-
import sys, os
sys.dont_write_bytecode = True
OLD = '/Users/machao/Desktop/小程序-新主体/docs/设计/编号预览-20261019-问088/_src'
sys.path.insert(0, OLD)
import mG_common as _g
from mG_common import *
HERE = os.path.dirname(os.path.abspath(__file__))
OUTB = os.path.abspath(os.path.join(HERE, '..'))
_g.OUT = OUTB
gen.OUT = OUTB
def bld(name, title, meta, rows, n=2):
    three(name, title, meta, rows, n)
    print(name, 'done')
def plan_top(tag='待审批', cls='blu'):
    return '<div class="g" style="margin:12px 16px 0;padding:16px"><div style="display:flex;align-items:center;gap:8px"><b style="font-size:18px;flex:1">JH-1012-03</b><span class=%s>%s</span></div><div style="font-size:13px;color:#5F6368;margin-top:8px">某某钢构　三级螺纹 25</div>%s</div>' % (cls, tag, CE(('数量（吨）', '20.000'), ('金额（万元）', '8.000'), ('提货日期', '10-20'), big=18))
def frm(extra=''):
    return '<div class="g frm"><div class=li0><span>客户</span><b>某某钢构</b></div><div class=li0><span>提货方式</span><b>自提</b></div>%s</div>' % extra
gen.CSS += '''
.frm{margin:12px 16px 0;padding:4px 16px}
.frm .li0{display:flex;align-items:center;justify-content:space-between;min-height:56px;border-top:.5px solid rgba(60,66,72,.12);font-size:14px}
.frm .li0:first-child{border-top:0}.frm .li0 span{color:#5F6368;font-size:13px}.frm .li0 b{font-weight:600}
'''
