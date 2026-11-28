# -*- coding: utf-8 -*-
import subprocess,os
import common
from common import *
OLDHL='''
.o .btn::before,.o .save::before{inset:auto;left:5%;right:5%;top:2px;height:42%;border-radius:999px 999px 50% 50%/100% 100% 70% 70%;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.06));box-shadow:inset 0 1px 0 rgba(255,255,255,.55)}
.o .btn.line::before{background:linear-gradient(180deg,rgba(255,255,255,.80),rgba(255,255,255,.10))}
.cp{zoom:2;display:grid;grid-template-columns:1fr 1fr;gap:20px;padding:20px;width:760px;background:#E9E6E0}
.cp .p{border-radius:20px;padding:14px;background:#F4F2EE}.cp h4{margin:0 0 10px;font:600 13px sans-serif}
.cp .r{display:flex;gap:10px;margin-bottom:10px}.cp .btn,.cp .save{height:48px;border-radius:24px;display:flex;align-items:center;justify-content:center;font-weight:600;font-size:15px}
'''
common.CSS+=OLDHL
def col(cls,t):
    return '<div class="p %s"><h4>%s</h4><div class="r"><div class="btn" style="flex:1">提交订正</div></div><div class="r"><div class="btn line" style="flex:1">取消</div><div class="btn dg" style="width:96px">驳回</div></div><div class="r"><div class="save" style="flex:1">关闭这 2 笔</div></div></div>'%(cls,t)
html='<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="v2.css"><style>%s</style></head><body style="margin:0"><div class="cp">%s%s</div></body></html>'%(common.CSS,col('o','旧（方形高光）'),col('','新（轮廓同胶囊）'))
open('cmp_hl.html','w',encoding='utf-8').write(html)
out=os.path.abspath('../对照-胶囊高光-新旧.png')
subprocess.run(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','--headless=new','--disable-gpu','--hide-scrollbars','--window-size=1600,700','--screenshot='+out,'file://'+os.path.abspath('cmp_hl.html')],capture_output=True)
print(out)
