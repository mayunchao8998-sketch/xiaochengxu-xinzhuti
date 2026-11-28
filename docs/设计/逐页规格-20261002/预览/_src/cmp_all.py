# -*- coding: utf-8 -*-
import subprocess,os
import common
from common import *
common.CSS+='''
.o .btn::before,.o .save::before{inset:auto;left:5%;right:5%;top:2px;height:42%;border-radius:999px 999px 50% 50%/100% 100% 70% 70%;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.06));box-shadow:inset 0 1px 0 rgba(255,255,255,.55)}
.o .btn.line::before,.o .btn.out::before{background:linear-gradient(180deg,rgba(255,255,255,.80),rgba(255,255,255,.10))}
.o .btn::after,.o .save::after,.o .seg b.on::after,.o .tab div.on::after{-webkit-mask-image:none;mask-image:none}
.o .seg b.on::before,.o .tab div.on::before{inset:auto;left:6%;right:6%;top:2px;height:44%;border-radius:999px 999px 50% 50%/100% 100% 70% 70%;background:linear-gradient(180deg,rgba(255,255,255,.85),rgba(255,255,255,.08))}
.cp{zoom:4;display:grid;grid-template-columns:210px 210px;gap:10px 14px;padding:10px;width:450px;background:#E9E6E0}
.cp .p{border-radius:12px;padding:8px;background:#F4F2EE}.cp h5{margin:0 0 4px;font:600 6px sans-serif;color:#333}
.cp .btn,.cp .save{height:44px;border-radius:22px;display:flex;align-items:center;justify-content:center;font-weight:600;font-size:14px}
.cp .tabw{display:flex;padding:3px;border-radius:24px;background:rgba(255,255,255,.4)}.cp .tabw div{flex:1;height:40px;border-radius:20px;display:flex;align-items:center;justify-content:center;font-size:12px;position:relative;isolation:isolate}
.cp .dockw{padding:8px;border-radius:34px;background:rgba(255,255,255,.5)}
'''
T=[('主 .btn','<div class="btn">批准</div>'),('危险 .btn.dg','<div class="btn dg">确认驳回</div>'),('次 .btn.line','<div class="btn line">看详情</div>'),('.btn.out','<div class="btn out">不同意</div>'),('禁用 .btn.dis','<div class="btn dis">提交中…</div>'),('按下 .btn.press','<div class="btn press">批准</div>'),('小号 .btn.s','<div class="btn s" style="height:40px;border-radius:20px;font-size:13px">同意</div>'),('整行 .save','<div class="save" style="padding:0">关闭这 2 笔</div>'),('坞内 .save','<div class="dockw"><div class="save" style="height:48px;border-radius:24px">提交</div></div>'),('.save.off','<div class="save off">先拍一张凭证才能交</div>'),('分段 .seg 选中','<div class="seg g2" style="display:flex;border-radius:22px"><b class="on" style="flex:1;text-align:center;line-height:38px;border-radius:19px">进行中</b><b style="flex:1;text-align:center;line-height:38px">已完成</b></div>'),('底 tab 选中','<div class="tab g1" style="position:static;height:50px;width:auto;border-radius:25px;display:flex"><div class="on" style="flex:1;border-radius:22px"><u>▦</u>看板</div><div style="flex:1"><u>≡</u>流水</div></div>'),('11 入口 .ent（半径18）','<div class="btn ent" style="height:60px;border-radius:18px;justify-content:flex-start;padding:0 14px">锁货锁价</div>')]
def col(cls,items):
    return ''.join('<div class="p %s"><h5>%s</h5>%s</div>'%(cls,n,h) for n,h in items)
rows=''
for n,h in T:
    rows+=col('o',[(n+' · 旧',h)])+col('',[(n+' · 新',h)])
html='<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="v2.css"><style>%s</style></head><body style="margin:0"><div class="cp">%s</div></body></html>'%(common.CSS,rows)
open('cmp_all.html','w',encoding='utf-8').write(html)
out=os.path.abspath('../对照-全胶囊-新旧-4倍.png')
subprocess.run(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','--headless=new','--disable-gpu','--hide-scrollbars','--window-size=1820,5400','--screenshot='+out,'file://'+os.path.abspath('cmp_all.html')],capture_output=True)
print(out)
