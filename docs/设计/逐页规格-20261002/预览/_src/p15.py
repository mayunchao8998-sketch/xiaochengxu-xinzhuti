# -*- coding: utf-8 -*-
import subprocess,os
from common import CSS
def bead(c1,c2,gl,sc,op,glow):
    return '<span style="display:inline-block;position:relative;width:60px;height:60px;margin:30px"><span style="position:absolute;inset:18px;border-radius:50%%;background:radial-gradient(circle at 34%% 28%%,rgba(255,255,255,.95) 0 16%%,rgba(255,255,255,0) 17%%),radial-gradient(circle at 50%% 55%%,%s,%s);box-shadow:inset 0 -1px 1px rgba(0,0,0,.2),0 0 0 1.5px rgba(255,255,255,.62),0 0 %dpx %dpx %s"></span><span style="position:absolute;inset:18px;border-radius:50%%;border:1.5px solid %s;transform:scale(%s);opacity:%s"></span></span>'%(c1,c2,glow[0],glow[1],gl,gl,sc,op)
def badge(txt,glow,sc):
    return '<span style="display:inline-block;margin:30px 24px;min-width:22px;height:20px;line-height:20px;border-radius:10px;padding:0 7px;text-align:center;color:#fff;font-size:11px;font-weight:600;background:linear-gradient(180deg,rgba(204,128,114,.95),rgba(165,88,74,.88));box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 0 0 1px rgba(255,255,255,.45),0 0 %dpx %dpx rgba(176,88,72,.55);transform:scale(%s)">%s</span>'%(glow[0],glow[1],sc,txt)
E=('#D78A7B','#A5483C','rgba(176,88,72,.55)');W=('#E0CB90','#A88D4E','rgba(181,155,98,.55)');I=('#A9C6B4','#4F7360','rgba(111,140,123,.45)')
rows=[('异常／待你办（out）· 呼吸＋外扩光环 · 2.4s','cubic-bezier(.4,0,.2,1)','infinite',[bead(*E,1.0,.0,(5,0)),bead(*E,1.9,.35,(10,3)),bead(*E,2.3,0,(5,0))]),
('提醒类（warnfg）· 同型，节奏放慢 3.2s','cubic-bezier(.4,0,.2,1)','infinite',[bead(*W,1.0,.0,(5,0)),bead(*W,1.9,.35,(10,3)),bead(*W,2.3,0,(5,0))]),
('完成（in）· 静止，只留玻璃珠＋常亮淡光','—','none',[bead(*I,1,0,(7,1)),bead(*I,1,0,(7,1)),bead(*I,1,0,(7,1))]),
('计数胶囊（页签／段控／入口块）· 辉光呼吸 2.4s','cubic-bezier(.4,0,.2,1)','infinite',[badge('3',(6,0),1),badge('3',(13,3),1.04),badge('3',(6,0),1)])]
h='<div style="padding:40px;width:1500px"><h2 style="font:700 22px sans-serif;margin-bottom:6px">圆点／徽章 动效关键帧（0% · 50% · 100%）</h2><div style="font:13px sans-serif;color:#555;margin-bottom:18px">周期 2.4s/3.2s · 缓动 cubic-bezier(.4,0,.2,1) · 无限循环 · prefers-reduced-motion：全部停止、不显示光环 · .lite：实色圆点，无光、无动 · 参照 iOS 26/27 Liquid Glass 与 Apple Wallet 通知角标</div>'
for t,e,l,fs in rows:
    h+='<div style="display:flex;align-items:center;border-top:1px solid #bbb;padding:6px 0"><div style="width:520px;font:600 14px sans-serif">%s<div style="font:12px sans-serif;color:#555;font-weight:400;margin-top:4px">缓动 %s · 循环 %s</div></div>'%(t,e,l)
    for k,f in zip(['0%','50%','100%'],fs): h+='<div style="width:260px;text-align:center;background:linear-gradient(165deg,#F2F0EC,#E3DFD8);border-radius:18px;margin-right:14px;position:relative">%s<div style="position:absolute;left:10px;top:6px;font:11px sans-serif;color:#777">%s</div></div>'%(f,k)
    h+='</div>'
open('p15.html','w',encoding='utf-8').write('<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="v2.css"></head><body style="background:#CFCFCC">%s</div></body></html>'%h)
out=os.path.abspath('../15-圆点徽章动效关键帧.png')
subprocess.run(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','--headless=new','--disable-gpu','--force-device-scale-factor=1','--window-size=1580,720','--screenshot='+out,'file://'+os.path.abspath('p15.html')],capture_output=True);print(out)
