# -*- coding: utf-8 -*-
# 全站动效与光效预览生成器。关键帧＝同一套 CSS 动画用负延迟暂停截取；动态预览＝同一套动画 JS 循环触发。
# 只用 transform / opacity / 背景渐变位移（半屏背景模糊为单层固定模糊罩的 opacity，已单列开销）。
import sys,os,subprocess
sys.path.insert(0,os.path.abspath('../../../逐页规格-20261002/预览/_src'))
import common
from common import CSS as BASE
OUT=os.path.abspath('../预览')
CH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
BG='radial-gradient(200px 160px at 80% 10%,rgba(255,255,255,.85),transparent 70%),radial-gradient(220px 180px at 8% 60%,rgba(96,124,110,.30),transparent 70%),radial-gradient(240px 200px at 92% 90%,rgba(100,116,136,.26),transparent 70%),linear-gradient(165deg,#F2F0EC,#E8E5E0 58%,#DEDAD3)'
EASE='cubic-bezier(.2,.8,.2,1)';SPR='cubic-bezier(.34,1.45,.5,1)'
CSS=BASE+'''
body{background:#CFCFCC}
.sheetw{padding:36px 40px 40px;display:flex;flex-direction:column;gap:22px;width:max-content}
.hd1{font-size:26px;font-weight:700;color:#25272A}.hd2s{font-size:14px;color:#3A3D41;line-height:1.6;max-width:1500px}
.rowc{display:flex;gap:22px;align-items:flex-start}
.cw{display:flex;flex-direction:column;gap:9px;align-items:center}.cw .cp{font-size:13px;font-weight:700;color:#3A3D41;letter-spacing:.5px}.cw .cp i{font-style:normal;color:#2F6FEB;margin-left:6px}
.cell{position:relative;width:272px;overflow:hidden;border-radius:24px;box-shadow:0 0 0 1px rgba(255,255,255,.55),0 8px 22px rgba(30,36,40,.12);background:%s;--noise:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 .06 0'/></filter><rect width='120' height='120' filter='url(%%23n)'/></svg>")}
.cell.lite{background:linear-gradient(165deg,#F2F0EC,#EAE7E2 58%%,#E3DFD8)}
.cell.now{outline:2px dashed rgba(47,111,235,.0)}
.pad{position:absolute;inset:0;padding:16px}
.go *,.go{animation-play-state:running}
.still.go *,.still.go,.still.go *::before,.still.go *::after{animation-play-state:paused!important}
.lite *,.lite *::before,.lite *::after{animation:none!important}
@media (prefers-reduced-motion:reduce){.go *,.go,.go *::before,.go *::after{animation:none!important}}
'''%BG
def cellh(h,cls='',inner='',d=None,cap='',tag=''):
    st='height:%dpx'%h+(';--d:-%ss'%d if d is not None else '')
    return '<div class="cw"><div class="cp">%s%s</div><div class="cell %s" style="%s">%s</div></div>'%(cap,('<i>%s</i>'%tag) if tag else '',cls,st,inner)
def effect(slug,title,meta,cycle,times,make,h=170,now=None,note='',pad=True,live_ms=2400):
    P=(lambda x:'<div class="pad">%s</div>'%x) if pad else (lambda x:x)
    """make(final:bool)->inner；返回整页 html。现在=now 或 make 的静态末态（不带 .go）。"""
    cells=[cellh(h,'now',now() if now else P(make()),cap='现在',tag='')]
    for t in times:
        cells.append(cellh(h,'go still',P(make()),d=t,cap='%.2f 秒'%t if t else '起'))
    cells.append(cellh(h,'lite',P(make()),cap='.lite 降级（不动·无光·无糊）'))
    return '<div class="sheetw"><div class="hd1">%s</div><div class="hd2s">%s</div><div class="rowc">%s</div></div>'%(title,meta,''.join(cells))
def live_cell(h,make,live_ms,now=None,pad=True):
    P=(lambda x:'<div class="pad">%s</div>'%x) if pad else (lambda x:x)
    return ('<div class="rowc"><div class="cw"><div class="cp">现在</div><div class="cell" style="height:%dpx">%s</div></div>'
      '<div class="cw"><div class="cp">新（循环播放）</div><div class="cell go liveanim" data-cycle="%d" style="height:%dpx">%s</div></div></div>')%(h,now() if now else P(make()),live_ms,h,P(make()))
PAGES=[]  # (slug,title,meta,cycle,times,make,h,now)
def reg(*a,**k): PAGES.append((a,k))
def shot(slug,html,w,h):
    f=os.path.join(OUT,'..','_src',slug+'.html')
    open(f,'w',encoding='utf-8').write('<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="v2.css"><style>%s</style></head><body>%s</body></html>'%(CSS+EXTRA,html))
    subprocess.run([CH,'--headless=new','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=1','--window-size=%d,%d'%(w,h),'--screenshot='+os.path.join(OUT,slug+'.png'),'file://'+os.path.abspath(f)],capture_output=True)
    print(slug)
EXTRA=''
