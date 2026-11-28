# -*- coding: utf-8 -*-
# exportsign 导出成功戳：现在 / 改后（审核 10-05 派，依据 §八-51）。尺寸全按组件 wxss（1rpx=0.5px@375）
import shutil
from lib import *
SEAL='file:///Users/machao/Desktop/小程序-新主体/miniprogram/images/seal-logo.png'
CSS9='''<style>
.dev .ph.es9{background:#F5F3EE;overflow:hidden}
.bgp{position:absolute;left:0;right:0;top:48px;bottom:0;padding:10px 16px}
.bgp i{display:block;height:64px;border-radius:14px;background:rgba(255,255,255,.7);margin-bottom:10px;box-shadow:0 2px 8px rgba(60,50,40,.06)}
.ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(240,237,231,.42);backdrop-filter:blur(4px) saturate(1.2)}
.esbox{position:relative;width:110px;height:140px}
.esbox svg{position:absolute;left:0;top:0;width:110px;height:140px}
.esbox img{position:absolute;right:7px;bottom:17px;width:52px;transform:rotate(-4deg)}
.esinfo{margin-top:16px;display:flex;flex-direction:column;align-items:center}
.est{font-size:13px;color:#3D3A35}
.est1{font-size:16px;font-weight:600;color:#2A251C;margin-top:7px}
.c9{display:flex;margin-top:9px}
.c9 .cl9{padding:0 12px;min-width:75px;display:flex;flex-direction:column;align-items:flex-start;border-left:.5px solid rgba(120,108,92,.18)}
.c9 .cl9:first-child{border-left:none}
.c9 .k{font-size:11px;color:#766F65}
.c9 .v{font-size:16px;font-weight:600;color:#2A251C;white-space:nowrap}
.c9 .v u{text-decoration:none;font-size:12px;font-weight:500;color:#3D3A35;margin-left:2px}
.tmark{position:absolute;left:0;right:0;text-align:center;font-size:11px;color:#8C867C;top:6px}
</style>'''
SV='''<svg viewBox="0 0 112 148" preserveAspectRatio="xMidYMid meet" fill="none" stroke="#A29A8F" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="2.4" d="M12,6 H74 L100,32 V140 H12 Z M74,6 V32 H100"/><path stroke-width="2" d="M28,56 H84 M28,74 H84 M28,92 H60"/></svg>'''
def stamp(info,w=375):
    return '<div class=dev style="width:%dpx"><div class="ph es9" style="width:%dpx"><div class=sb><b>9:41</b><span>●●● 100%%</span></div><div class=bgp><i></i><i></i><i></i><i></i><i></i></div><div class=ov><div class=esbox>%s<img src="%s"></div><div class=esinfo>%s</div></div></div></div>'%(w+16,w,SV,SEAL,info)
def cs(*a): return '<div class=c9>%s</div>'%''.join('<div class=cl9><span class=k>%s</span><span class=v>%s<u>%s</u></span></div>'%x for x in a)
now=stamp('<div class=est>提货申请单已导出 · 3 车 · 84.359 吨</div>')
new=stamp('<div class=est>提货申请单已导出</div>'+cs(('车数','3','车'),('吨数','84.359','吨')))
one=stamp('<div class=est>提货申请单已导出</div><div class=est1>84.359吨</div>')
big=stamp('<div class=est>提货申请单已导出</div>'+cs(('车数','128','车'),('吨数','1,284.359','吨')),w=320)
body=CSS9+G(cell('现在',now),cell('改后 · 两个数',new),cell('改后 · 只有一个数（不套数格）',one),cell('改后 · 320 宽 · 大数',big))
out('导出成功戳 · 现在 / 改后','提货申请单导出后盖章的那一帧（章已落定、文字已浮起）。底色按实机 #F5F3EE 加 42% 暖白遮罩。',body,'exportsign-现在改后',4,720)
