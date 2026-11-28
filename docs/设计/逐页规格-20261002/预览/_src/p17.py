# -*- coding: utf-8 -*-
import subprocess,os
import common
from common import *
OLD='''
.old .btn{background:linear-gradient(180deg,#5A7064,#46594E)!important;color:#fff;text-shadow:none;box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 4px 12px rgba(40,56,48,.22)!important;overflow:visible}
.old .btn::before,.old .btn::after{display:none}
.old .btn.dg{background:linear-gradient(180deg,#8F4F43,#7C4338)!important}
.old .btn.line{background:rgba(255,255,255,.45)!important;color:var(--ink-g);box-shadow:inset 0 0 0 1px rgba(62,90,74,.35),inset 0 1px 0 rgba(255,255,255,.8)!important}
.old .btn.out{background:rgba(255,255,255,.45)!important;color:var(--out);box-shadow:inset 0 0 0 1px rgba(143,79,67,.35),inset 0 1px 0 rgba(255,255,255,.8)!important}
.old .btn{backdrop-filter:none!important;filter:none}
.old .btn.dis{opacity:.4}
.old .btn.press{transform:scale(.97);filter:brightness(1.1)!important}
.old .seg{background:rgba(255,255,255,.3);box-shadow:none}
.old .seg b.on{background:linear-gradient(180deg,rgba(255,255,255,.96),rgba(255,255,255,.62) 55%,rgba(238,241,239,.52))!important;backdrop-filter:none!important;box-shadow:inset 0 1.5px 0 #fff,inset 0 -1.5px 0 rgba(60,76,68,.16),inset 0 0 0 1px rgba(255,255,255,.75),0 3px 10px rgba(40,44,48,.16)!important}
.old .seg b.on::before,.old .seg b.on::after{display:none}
.sh .r{position:relative}
.bgt{position:absolute;left:38px;right:0;top:-2px;bottom:-2px;z-index:0;border-radius:10px;overflow:hidden;font:600 15px/48px -apple-system,sans-serif;color:rgba(34,36,38,.42);white-space:nowrap;letter-spacing:2px;background:repeating-linear-gradient(90deg,transparent 0 50px,rgba(214,160,64,.92) 50px 96px,transparent 96px 150px,rgba(52,104,150,.88) 150px 196px,transparent 196px 270px,rgba(150,70,120,.82) 270px 312px,transparent 312px 380px,rgba(70,140,100,.86) 380px 420px)}
.sh .r .btn,.sh .r .seg{z-index:1}
.sh.lite .bgt{opacity:.9}
.sh{zoom:2;width:520px;padding:14px;border-radius:20px;position:relative}
.sh h4{margin:0 0 8px;font-size:13px;color:#3A3D41}
.sh .r{display:flex;gap:12px;align-items:center;margin-bottom:12px}.sh .r .btn{flex:1;height:44px;font-size:15px}.sh .r small{width:34px;font-size:11px;color:#555}
.sh.bg{background:radial-gradient(200px 160px at 80% 10%,rgba(255,255,255,.9),transparent 70%),radial-gradient(240px 200px at 8% 60%,rgba(96,124,110,.45),transparent 70%),radial-gradient(240px 200px at 90% 100%,rgba(181,155,98,.4),transparent 70%),linear-gradient(165deg,#F0EEEA,#DCD8D0)}
.sh.in .card2{padding:14px;margin:0}
.board{display:grid;grid-template-columns:repeat(2,auto);gap:30px;padding:30px;width:auto}
.cap{font:600 13px -apple-system,sans-serif;margin-bottom:6px;color:#222}
'''
common.CSS+=OLD
BG='<i class="bgt">山晋国贸闻喜库 0918 批准驳回</i>'
def rows(lite=False):
    BG=globals()['BG'] if not lite else ''
    h=''
    for lab,cl,t in [('主','',' 批准'),('危险','dg','确认驳回'),('次','line','看详情'),('禁用','dis','提交中…')]:
        h+='<div class="r">'+BG+'<small>%s</small><div class="btn %s">%s</div><div class="btn %s s" style="flex:.7">%s</div></div>'%(lab,cl,t.strip(),cl,'按下' if False else t.strip())
    h+='<div class="r">'+BG+'<small>按下</small><div class="btn press">批准</div><div class="btn dg press" style="flex:.7">驳回</div></div>'
    h+='<div class="r">'+BG+'<small>选中</small><div class="seg g2" style="flex:1"><b class="on">进行中</b><b>已完成</b></div></div>'
    return h
def panel(old,bg,lite=False):
    inner=rows(lite)
    if bg=='card': inner='<div class="card2 c3" style="margin:0;padding:14px">'+inner+'</div>'
    return '<div><div class="cap">%s · %s%s</div><div class="%s"><div class="sh %s %s">%s</div></div></div>'%('现版' if old else '新版','浅底' if bg=='bg' else '卡内（循环卡，无 backdrop）','  .lite' if lite else '','old' if old else '','bg' if bg=='bg' else 'bg in','lite' if lite else '',inner)
html='<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="v2.css"><style>%s body{background:#cfd0cb}</style></head><body><div class="board">%s</div></body></html>'%(common.CSS,panel(1,'bg')+panel(0,'bg')+panel(1,'card')+panel(0,'card')+panel(0,'bg',True)+panel(0,'card',True))
open('17-胶囊按钮材质.html','w',encoding='utf-8').write(html)
out=os.path.abspath('../17-胶囊按钮材质.png')
subprocess.run(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','--headless=new','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=1','--window-size=2240,2760','--screenshot='+out,'file://'+os.path.abspath('17-胶囊按钮材质.html')],capture_output=True)
print(out)
