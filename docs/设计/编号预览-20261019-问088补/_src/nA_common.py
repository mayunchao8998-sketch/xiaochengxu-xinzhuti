# -*- coding: utf-8 -*-
# nA_ 公共：问088补 16 号出图（沿用 mF_common 的样式与小函数，只读引用，不改原文件）
import sys, os, subprocess, time
sys.dont_write_bytecode = True
OLD = '/Users/machao/Desktop/小程序-新主体/docs/设计/编号预览-20261019-问088/_src'
sys.path.insert(0, OLD)
from mF_common import *
from nA_ibx import *
HERE = os.path.dirname(os.path.abspath(__file__))
OUTA = os.path.abspath(os.path.join(HERE, '..'))

def bld(name, title, meta, rows, n=2):
    gen.OUT = OUTA
    for t in range(15):
        try:
            SHEET(name, title, meta, rows, n, OUTA, h=len(rows) * 890 + 130)
            break
        except subprocess.CalledProcessError:
            fp = os.path.join(OUTA, name + '.png')
            if os.path.exists(fp) and time.time() - os.path.getmtime(fp) < 40: break
            if t == 14: raise
            time.sleep(8)
    print(name, 'done')

def fr(lab, body, lite=False, ex=''): return FR(lab, body, lite, ex)
SC = '查了：库存、待出库'
C1 = cells3('86.400', '28.000', '58.400')
QQ = '三级螺纹 25 还剩几吨'
gen.CSS += '''
.mut{color:#5F6368}
.apd{margin:8px 16px 0 56px;padding:12px 16px}
.apd .hd{display:flex;align-items:center;gap:8px;min-height:44px;font-size:12px;font-weight:600;color:#1F5A5C}
.apd .hd .pc{margin-left:auto}
.apd .ln{display:flex;align-items:center;min-height:44px;font-size:14px;color:#25272A;border-top:.5px solid rgba(60,66,72,.12)}
.apd .ln time{font-size:12px;color:#5F6368;width:48px;flex-shrink:0;font-variant-numeric:tabular-nums}
.apd .ln b{margin-left:auto;font-variant-numeric:tabular-nums}
.apd .in{display:flex;align-items:center;gap:8px;min-height:44px;border-top:.5px solid rgba(60,66,72,.12);padding-top:8px}
.apd .in .f{flex:1;min-height:44px;display:flex;align-items:center;font-size:14px;padding:0 12px;border-radius:14px;background:rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.1)}
.apd .in .f.ph{color:#80848A}
.lite .apd .in .f{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}
'''
