# -*- coding: utf-8 -*-
# G10~G29 盈利提醒预览生成脚本（设计，只出图；自包含，不依赖 p16/p17）
import subprocess, os, html, sys
CH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
OUT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..'))
CSS='''
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,"PingFang SC",sans-serif;background:#ECE9E3;color:#25272A;padding:30px 40px}
h1{font-size:18px;font-weight:600;margin-bottom:6px}.meta{font-size:12px;color:#5F6368;margin-bottom:22px}
.grid{display:flex;gap:28px;align-items:flex-start;margin-bottom:30px}
.cw .cp{font-size:12px;color:#5F6368;margin-bottom:8px;width:391px}
.dev{width:391px;padding:8px;border-radius:50px;background:#1C1C1E}
.ph{width:375px;height:600px;border-radius:42px;overflow:hidden;position:relative;
 background:radial-gradient(120% 55% at 0% 80%,rgba(214,196,160,.40),transparent 62%),radial-gradient(90% 45% at 100% 6%,rgba(255,255,255,.75),transparent 60%),radial-gradient(80% 40% at 92% 97%,rgba(140,148,156,.34),transparent 60%),linear-gradient(165deg,#F2F0EC,#EAE7E2 58%,#E3DFD8)}
.sb{display:flex;justify-content:space-between;align-items:center;padding:14px 30px 0;font-size:14px}.sb span{font-size:11px;letter-spacing:1px}
.head{display:flex;align-items:center;padding:12px 16px 2px;gap:8px}.head .bk{font-size:18px;color:#43464A}.head b{font-size:16px}
.seg{display:flex;background:rgba(70,76,82,.10);border-radius:14px;padding:3px;margin:8px 16px 0}
.seg div{flex:1;text-align:center;font-size:13px;padding:6px 0;border-radius:11px;color:#43464A}
.seg div.on{background:rgba(255,255,255,.92);font-weight:600;color:#25272A;box-shadow:inset 0 1px 0 #fff,0 2px 6px rgba(60,66,72,.10)}
.glass{margin:10px 12px 0;padding:12px 14px;border-radius:20px;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.34));border:1px solid rgba(255,255,255,.72);box-shadow:inset 0 1px 0 #fff,0 10px 26px rgba(60,66,72,.12)}
.glass .t1{font-size:14px;font-weight:600}.glass .t2{font-size:12px;color:#5F6368;margin-top:3px}
.hi{padding:6px 16px 0;display:flex;align-items:center;gap:12px}.orb{width:44px;height:44px;border-radius:50%;background:radial-gradient(circle at 32% 28%,#fff,#D9DDE6 45%,#C9C2D6 70%,#CFD9CF);box-shadow:inset 0 1px 0 #fff,0 4px 12px rgba(60,66,72,.15);flex:none}
.hi b{font-size:18px}.hi div div{font-size:12px;color:#5F6368;margin-top:2px}
.sec{font-size:12px;color:#5F6368;padding:12px 18px 0}
.cells{display:flex;margin:8px 0 2px}
.ce{flex:1;text-align:center;padding:4px 0;border-right:.5px solid rgba(60,66,72,.14)}.ce:last-child{border:0}
.ce .l{font-size:10.5px;color:#5F6368}.ce .n{font-size:18px;font-weight:600;margin-top:3px;white-space:nowrap}.ce .n small{font-size:10px;font-weight:400;color:#5F6368;margin-left:1px}
.ce .n.am{color:#7A5F2E}
/* 提醒卡：统一组件，琥珀色染进玻璃 */
.rem{margin:10px 12px 0;padding:12px 14px 12px;border-radius:20px;position:relative;overflow:hidden;
 background:linear-gradient(165deg,rgba(244,226,182,.70),rgba(255,255,255,.40) 62%);border:1px solid rgba(255,255,255,.75);box-shadow:inset 0 1px 0 #fff,0 10px 26px rgba(122,95,46,.14)}
.rem:before{content:'';position:absolute;left:-20%;top:-70%;width:140%;height:100%;background:radial-gradient(60% 60% at 30% 40%,rgba(255,255,255,.55),transparent 70%)}
.rem>*{position:relative}
.rem .tt{display:flex;align-items:flex-start;gap:8px;font-size:14px;font-weight:600;line-height:1.35}
.rem .tt i{flex:none;width:18px;height:18px;border-radius:50%;background:rgba(122,95,46,.22);color:#7A5F2E;font:600 12px/18px sans-serif;text-align:center;margin-top:1px}
.rem .ft{display:flex;align-items:center;margin-top:8px}.rem .ft .src{font-size:11px;color:#5F6368;flex:1}
.btn{height:32px;padding:0 16px;border-radius:16px;background:linear-gradient(#6A747E,#555F69);color:#fff;font-size:13px;font-weight:600;display:flex;align-items:center;box-shadow:inset 0 1px 0 rgba(255,255,255,.3)}
.est{display:inline-block;font-size:10px;padding:1px 6px;border-radius:8px;background:rgba(122,95,46,.18);color:#7A5F2E;margin-left:4px;font-weight:600}
.rem.sm .ce .n{font-size:16px}.rem.sm{padding:10px 12px;margin-top:8px}
.row2{display:flex;align-items:center;min-height:40px;border-bottom:.5px solid rgba(60,66,72,.12);font-size:13px}.row2:last-child{border:0}
.row2 .a{flex:1}.row2 .b{font-weight:600;margin-left:10px}.row2 .c{width:62px;text-align:right;color:#5F6368;font-size:12px}
.row2 .b.am{color:#7A5F2E}
.pill{display:inline-flex;align-items:center;gap:5px;padding:2px 9px;border-radius:999px;font-size:11px;color:#3E5A4A;background:rgba(111,140,123,.22)}
.pill.n{color:#5F6368;background:rgba(95,99,104,.14)}
.two{display:flex;gap:10px;margin-top:10px}.two div{flex:1;height:36px;border-radius:18px;display:flex;align-items:center;justify-content:center;font-size:14px;background:rgba(70,76,82,.12);color:#43464A}
.two div.m{background:linear-gradient(#5A7064,#46594E);color:#fff;font-weight:600}
.ub{padding:10px 18px 0;font-size:15px;font-weight:600}
.chk{display:flex;align-items:center;gap:6px;padding:8px 18px 0;font-size:11px;color:#5F6368}.chk b{width:7px;height:7px;border-radius:50%;background:#6F8C7B}
.ans{padding:8px 18px 0;font-size:14px;line-height:1.5}
.acts{display:flex;gap:14px;padding:8px 18px 0;font-size:12px;color:#5F6368}
.inp{position:absolute;left:12px;right:12px;bottom:16px;height:48px;border-radius:24px;background:rgba(255,255,255,.88);box-shadow:inset 0 1px 0 #fff,0 8px 22px rgba(60,66,90,.12);display:flex;align-items:center;padding:0 16px;font-size:14px;color:#80848A}
.inp s{margin-left:auto;width:32px;height:32px;border-radius:50%;background:#5F6A74;color:#fff;text-align:center;line-height:32px;text-decoration:none}
.num{display:inline-flex;width:20px;height:20px;border-radius:50%;background:rgba(95,99,104,.20);font-size:12px;font-weight:600;align-items:center;justify-content:center;margin-right:8px;flex:none}
.stp{display:flex;align-items:center;gap:8px;font-size:13px}.stp span{min-width:50px;height:26px;border-radius:13px;background:rgba(255,255,255,.8);text-align:center;line-height:26px;font-weight:600;box-shadow:inset 0 1px 0 #fff}
.sw{width:34px;height:20px;border-radius:10px;background:linear-gradient(#6F8C7B,#5A7064);position:relative;flex:none;margin-left:10px}.sw:after{content:'';position:absolute;right:2px;top:2px;width:16px;height:16px;border-radius:50%;background:#fff}
.sw.off{background:rgba(70,76,82,.22)}.sw.off:after{right:auto;left:2px}
.hl{background:rgba(244,226,182,.55);border-radius:10px;margin:0 -6px;padding:0 6px}
/* lite 降级：实底、无模糊无渐变阴影、0.5px 细线、彩色降为单一浅灰 */
.lite .ph{background:#FAFAF8}
.lite .glass,.lite .rem{background:#fff;border:.5px solid rgba(60,66,72,.22);box-shadow:none;backdrop-filter:none}
.lite .rem{background:#F1F1EF}.lite .rem:before{display:none}
.lite .rem .tt i,.lite .est{background:#E4E4E2;color:#5F6368}
.lite .btn,.lite .two div.m{background:#5F6368;box-shadow:none}.lite .two div{background:#EDEDEB}
.lite .seg{background:#EDEDEB}.lite .seg div.on{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.2)}
.lite .orb{background:#D5D6D8;box-shadow:none}.lite .pill{background:#E8E8E6;color:#5F6368}.lite .chk b{background:#9A9EA3}
.lite .ce .n.am,.lite .row2 .b.am{color:#25272A}.lite .inp{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}.lite .inp s{background:#5F6368}
.lite .sw{background:#5F6368}.lite .sw.off{background:#D5D6D8}.lite .hl{background:#EDEDEB}
'''
sys.path.insert(0,'/Users/machao/Desktop/小程序-新主体/docs/设计/编号预览-20261015/C/_src')
import mascot as _mc
CSS+=_mc.MCSS
def page(title,meta,body): return '<!doctype html><meta charset=utf-8><style>%s</style><h1>%s</h1><div class=meta>%s</div>%s'%(CSS,title,meta,body)
def shot(name,title,meta,rows):
    body=''.join('<div class=grid>%s</div>'%''.join(r) for r in rows)
    h=page(title,meta,body)
    p=os.path.join(OUT,name+'.html'); open(p,'w',encoding='utf-8').write(h)
    w=3*391+2*28+80; hh=110+len(rows)*690
    subprocess.run([CH,'--headless=new','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=2','--window-size=%d,%d'%(w,hh),'--screenshot='+os.path.join(OUT,name+'.png'),'file://'+p],check=True,capture_output=True)
def cells(cs):
    o=''
    for c in cs:
        l,n=c[0],c[1]; am=len(c)>2 and c[2]
        if len(c)>3 and c[3]: l+='<span class=est>估算</span>'
        o+='<div class=ce><div class=l>%s</div><div class="n%s">%s</div></div>'%(l,' am' if am else '',n)
    return '<div class=cells>%s</div>'%o
def rem(title,cs,src,btn='看测算',est=False,sm=False):
    return '<div class="rem%s"><div class=tt><i>!</i><span>%s%s</span></div>%s<div class=ft><span class=src>出处 › %s</span><div class=btn>%s</div></div></div>'%(' sm' if sm else '',title,'<span class=est>估算</span>' if est else '',cells(cs),src,btn)
def top(on):
    return '<div class=seg>%s</div>'%''.join('<div class="%s">%s</div>'%('on' if t==on else '',t) for t in ['今天先办','我的数','问 AI'])
def ph(inner,lite=False):
    return '<div class="dev%s"><div class=ph><div class=sb><b>9:41</b><span>●●● 100%%</span></div>%s</div></div>'%(' lite' if lite else '',inner)
def head(t,back=True): return '<div class=head>%s<b>%s</b></div>'%('<span class=bk>‹</span>' if back else '',t)
def fr(cap,inner,lite=False): return '<div class=cw><div class=cp>%s</div>%s</div>'%(cap,ph(inner,lite))
# ---- 四种出现位置 ----
def appr(h,base,r=None,btns=True,t='审批'):
    return head(t)+'<div class=glass><div class=t1>%s</div><div class=t2>待审批</div>%s</div>%s%s'%(h,cells(base),r or '', '<div class=glass style="padding:6px 14px"><div class=two style="margin:6px 0"><div>驳回</div><div class=m>通过</div></div></div>' if btns else '')
def push(who,n,r=None,more=''):
    g='眼下 %d 件要你办'%n if r else '眼下无事，有新的我盯着'
    return top('今天先办')+'<div class=hi>'+_mc.av(44)+'<div><b>%s</b><div>上午好，%s</div></div></div>'%(g,who)+('<div class=sec>为你精选</div>'+r if r else '')+more
def wk(sec,base,r=None,extra='',t='周报'):
    return head(t,False)+('<div class=seg><div class=on>本周</div><div>本月</div></div>' if t=='周报' else '')+'<div class=sec>%s</div><div class=glass style="margin-top:6px">%s%s</div>%s'%(sec,cells(base),extra,r or '')
def ans(q,line,body,r=None):
    return top('问 AI')+'<div class=ub>%s</div><div class=chk><b></b>查了：%s　·　数据截至 10:20</div><div class=ans>%s</div>%s<div class=acts><span>重新回答</span><span>复制</span><span>去原页</span><span>👎</span></div><div class=inp>继续问<s>↑</s></div>'%(q,line,body,r or '')
def plainans(cs): return '<div class=glass style="margin-top:6px">%s</div>'%cells(cs)
def tbl(rows):
    return ''.join('<div class=row2><span class=a>%s</span><span class=b%s>%s</span><span class=c>%s</span></div>'%(a,' am' if am else '',b,c) for a,b,c,am in rows)
def trio(a,b,c): return [a,b,c]
