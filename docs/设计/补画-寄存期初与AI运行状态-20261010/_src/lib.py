# -*- coding: utf-8 -*-
import gen
from gen import *
gen.OUT=os.path.abspath('..')
EXTRA='''
.tb{position:absolute;left:12px;right:12px;bottom:12px;height:58px;border-radius:22px;display:flex;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.40));box-shadow:inset 0 1px 0 #fff,0 6px 20px rgba(60,66,72,.14);align-items:center}
.tb div{flex:1;text-align:center;font-size:11px;color:#5F6368;display:flex;flex-direction:column;align-items:center;gap:3px}
.tb div i{width:20px;height:20px;border-radius:7px;background:rgba(70,76,82,.22)}
.tb div.on{color:#25272A;font-weight:600}.tb div.on i{background:linear-gradient(160deg,rgba(92,100,107,.9),rgba(92,100,107,.6))}
.tb div.new i{background:linear-gradient(160deg,rgba(90,112,100,.9),rgba(70,89,78,.65))}
.cells{display:flex;margin:6px 0 4px}
.cells .ce{flex:1;text-align:center;padding:8px 0;border-right:.5px solid rgba(60,66,72,.12)}.cells .ce:last-child{border:0}
.ce .l{font-size:11px;color:#5F6368}.ce .n{font-size:22px;font-weight:600;margin-top:2px;color:#25272A}.ce .n.am{color:#7A6540}
.row2{display:flex;align-items:center;min-height:50px;padding:0 4px;border-bottom:.5px solid rgba(60,66,72,.12);font-size:13px}
.row2:last-child{border:0}.row2 .a{flex:1}.row2 .b{font-weight:600}.row2 .s{font-size:11px;color:#5F6368;margin-top:2px}
.seg{display:flex;background:rgba(70,76,82,.10);border-radius:12px;padding:3px;margin:8px 0}
.seg div{flex:1;text-align:center;font-size:13px;padding:7px 0;border-radius:10px;color:#43464A}
.seg div.on{background:rgba(255,255,255,.92);font-weight:600;color:#25272A;box-shadow:inset 0 1px 0 #fff,0 2px 6px rgba(60,66,72,.10)}
.pill{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;font-size:11px;color:#7A6540;background:rgba(122,101,64,.16)}
.pill.g{color:#3E5A4A;background:rgba(111,140,123,.20)}.pill.n{color:#5F6368;background:rgba(95,99,104,.14)}
.todo{margin:8px 12px 0;padding:12px 14px;border-radius:18px;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.40));box-shadow:inset 0 1px 0 #fff,0 6px 18px rgba(60,66,72,.08)}
.todo .t1{display:flex;align-items:center;font-size:14px;font-weight:600}.todo .t1 .pill{margin-left:auto}
.todo .t2{font-size:12px;color:#43464A;margin-top:6px}
.inp{height:44px;border-radius:12px;background:rgba(255,255,255,.72);box-shadow:inset 0 1px 0 #fff;display:flex;align-items:center;padding:0 12px;font-size:13px;margin-top:8px;color:#25272A}
.inp.am{background:rgba(255,255,255,.9);box-shadow:inset 0 1px 0 #fff,0 0 0 0 transparent}.inp.am .pill{margin-left:auto}
.head{display:flex;align-items:center;padding:14px 16px 4px;gap:8px}.head .bk{font-size:18px;color:#43464A}.head b{font-size:16px}
.cap{font-size:12px;color:#5F6368;margin-top:10px}
.big2{font-size:34px;font-weight:600;letter-spacing:.5px}
.lite{background:#FAFAF8!important}
img.s{width:375px;border-radius:18px;box-shadow:0 8px 30px rgba(60,66,72,.14)}
.mini{width:150px;display:inline-block}

.dev{width:391px;padding:8px;border-radius:50px;background:#1C1C1E;box-sizing:border-box;width:391px}
.dev .ph{width:375px;height:560px;border-radius:42px;box-shadow:none}
.sb{display:flex;justify-content:space-between;align-items:center;padding:14px 30px 0;font-size:14px;color:#25272A}
.sb span{font-size:11px;letter-spacing:1px}
.dev .ph{background:radial-gradient(120% 55% at 0% 80%,rgba(214,196,160,.40),transparent 62%),radial-gradient(90% 45% at 100% 6%,rgba(255,255,255,.75),transparent 60%),radial-gradient(80% 40% at 92% 97%,rgba(140,148,156,.34),transparent 60%),linear-gradient(165deg,#F2F0EC,#EAE7E2 58%,#E3DFD8)}
.dev .glass,.dev .todo{background:linear-gradient(180deg,rgba(255,255,255,.60),rgba(255,255,255,.30));border:1px solid rgba(255,255,255,.72);backdrop-filter:blur(24px);box-shadow:inset 0 1px 0 #fff,inset 0 -1px 0 rgba(255,255,255,.35),0 10px 28px rgba(60,66,72,.13)}
.dev .tb{backdrop-filter:blur(24px);border:1px solid rgba(255,255,255,.7)}
.dev .glass.tint{background:linear-gradient(165deg,rgba(128,136,142,.94),rgba(78,86,92,.90));border:1px solid rgba(255,255,255,.32);color:#fff;position:relative;overflow:hidden;box-shadow:inset 0 1px 0 rgba(255,255,255,.5),inset 0 -1px 0 rgba(0,0,0,.18),0 12px 30px rgba(50,56,62,.28)}
.glass.tint:before{content:'';position:absolute;left:-20%;top:-60%;width:140%;height:100%;background:radial-gradient(60% 60% at 30% 40%,rgba(255,255,255,.28),transparent 70%);pointer-events:none}
.tint .sec,.tint .l{color:rgba(255,255,255,.78)}.tint .n,.tint .big2{color:#fff}.tint .ce{border-color:rgba(255,255,255,.26)}.tint .big2.am{color:#F0DDB0}
.tint .pill.am2{background:rgba(240,221,176,.26);color:#F0DDB0}
.mask{position:relative;display:inline-block}.mask i{position:absolute;left:48px;top:243px;width:90px;height:18px;background:#5C646B;color:#fff;font:12px/18px sans-serif;font-style:normal;padding-left:2px}
'''
gen.CSS=gen.CSS+EXTRA
def tabbar(items,on,new=()): return '<div class=tb>%s</div>'%''.join('<div class="%s%s"><i></i>%s</div>'%('on' if t==on else '',' new' if t in new else '',t) for t in items)
def ph(title,inner,extra='',back=False): return '<div class=dev><div class=ph><div class=sb><b>9:41</b><span>●●● 100%%</span></div>%s%s%s</div></div>'%('<div class=head>%s<b>%s</b></div>'%('<span class=bk>‹</span>' if back else '',title),inner,extra)
def glass(inner,sec=''): return '<div class=glass>%s%s</div>'%(('<div class=sec>%s</div>'%sec) if sec else '',inner)
def cells(*c): return '<div class=cells>%s</div>'%''.join('<div class=ce><div class=l>%s</div><div class="n%s">%s</div></div>'%(l,' am' if am else '',n) for l,n,am in c)
def cell(cap,p): return '<div class=cw><div class=cp>%s</div>%s</div>'%(cap,p)
def G(*c): return '<div class=grid>%s</div>'%''.join(c)
def out(title,meta,body,name,n=3,h=680): shot(page(title,meta,body),name,n*391+(n-1)*28+80,h)
