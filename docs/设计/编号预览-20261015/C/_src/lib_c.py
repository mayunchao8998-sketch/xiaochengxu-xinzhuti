# -*- coding: utf-8 -*-
import subprocess, os
CH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
OUT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..'))
CSS='''
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,"PingFang SC",sans-serif;background:#ECE9E3;color:#25272A;padding:30px 40px}
h1{font-size:18px;font-weight:600;margin-bottom:6px}.meta{font-size:12px;color:#5F6368;margin-bottom:22px}
.row{display:flex;gap:28px;align-items:flex-start;margin-bottom:34px}
.cw .cp{font-size:12px;color:#5F6368;margin-bottom:8px;width:391px}.cw .cp b{color:#25272A;font-weight:600}
.dev{width:391px;padding:8px;border-radius:50px;background:#1C1C1E}
.ph{width:375px;height:700px;border-radius:42px;overflow:hidden;position:relative;background:radial-gradient(120% 55% at 0% 80%,rgba(214,196,160,.40),transparent 62%),radial-gradient(90% 45% at 100% 6%,rgba(255,255,255,.75),transparent 60%),radial-gradient(80% 40% at 92% 97%,rgba(140,148,156,.34),transparent 60%),linear-gradient(165deg,#F2F0EC,#EAE7E2 58%,#E3DFD8)}
.sb{display:flex;justify-content:space-between;align-items:center;padding:14px 30px 0;font-size:14px;color:#25272A;font-weight:600}.sb span{font-size:11px;letter-spacing:1px}
svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.orb{border-radius:50%;flex-shrink:0;position:relative;background:radial-gradient(circle at 30% 26%,#fff 0 6%,rgba(255,255,255,0) 34%),conic-gradient(from 20deg,#AFC0E6,#E6D3B4,#B7D6C4,#CDBDE8,#F0C9CF,#AFC0E6);box-shadow:inset -5px -7px 14px rgba(70,74,110,.28),inset 3px 5px 10px rgba(255,255,255,.85),0 6px 18px rgba(110,120,170,.35)}
.orb:after{content:'';position:absolute;inset:-5px;border-radius:50%;border:1.5px solid rgba(255,255,255,.7);box-shadow:0 0 14px rgba(170,180,240,.5)}
.gl{background:linear-gradient(180deg,rgba(255,255,255,.66),rgba(255,255,255,.38));border:1px solid rgba(255,255,255,.74);backdrop-filter:blur(24px);box-shadow:inset 0 1px 0 #fff,0 10px 28px rgba(60,66,72,.12)}
.tp{display:flex;align-items:center;gap:8px;padding:8px 14px 0}
.seg2{flex:1;display:flex;background:rgba(70,76,82,.10);border-radius:999px;padding:3px}
.seg2 div{flex:1;text-align:center;font-size:12.5px;padding:6px 0;border-radius:999px;color:#43464A}
.seg2 div.on{background:rgba(255,255,255,.92);font-weight:600;color:#25272A;box-shadow:inset 0 1px 0 #fff,0 2px 6px rgba(60,66,72,.10)}
.ibtn{width:28px;height:28px;display:flex;align-items:center;justify-content:center;color:#43464A}
.msgs{padding:16px 20px 0}
.u{margin-left:auto;max-width:80%;width:fit-content;padding:10px 14px;border-radius:20px 20px 6px 20px;font-size:15px;line-height:22px;background:linear-gradient(180deg,rgba(150,157,163,.34),rgba(120,128,134,.26));border:1px solid rgba(255,255,255,.6);backdrop-filter:blur(24px);box-shadow:inset 0 1px 0 rgba(255,255,255,.7)}
.a{margin-top:20px;font-size:15px;line-height:26px;color:#25272A}
.a .sc{font-size:11px;line-height:16px;color:#5F6368;display:flex;align-items:center;gap:5px;margin-bottom:8px}
.a .sc i{width:6px;height:6px;border-radius:50%;background:#6F8C7B}
.a p{margin-bottom:12px}.a b{font-weight:600}.a h3{font-size:17px;line-height:24px;font-weight:600;margin:18px 0 6px}
.ncells{display:flex;margin:4px 0 14px;border-top:.5px solid rgba(60,66,72,.18);border-bottom:.5px solid rgba(60,66,72,.18)}
.nc{flex:1;padding:10px 0 8px;text-align:center;border-right:.5px solid rgba(60,66,72,.18)}.nc:last-child{border:0}
.nc .l{font-size:11px;line-height:16px;color:#5F6368}.nc .n{font-size:22px;line-height:28px;font-weight:600}.nc .n.r{color:#8A4A42}.nc .n.g{color:#3E5A4A}.nc .s{font-size:10px;line-height:14px;color:#80848A}
.a table{width:100%;border-collapse:collapse;margin:2px 0 12px}
.a th{font-size:12px;line-height:18px;font-weight:400;color:#5F6368;text-align:right;padding:6px 0;border-bottom:.5px solid rgba(60,66,72,.22)}
.a td{font-size:14px;line-height:20px;padding:11px 0;text-align:right;border-bottom:.5px solid rgba(60,66,72,.14);font-variant-numeric:tabular-nums}
.a th:first-child,.a td:first-child{text-align:left}.a td.r{color:#8A4A42}.a td.g{color:#3E5A4A}
.acts{display:flex;gap:20px;color:#6B6F74;margin-top:4px;padding:4px 0;align-items:center}.acts .go{margin-left:auto;font-size:12px;padding:4px 10px;border-radius:999px;background:rgba(70,76,82,.10);color:#43464A}
.q4{position:absolute;left:14px;right:14px;bottom:26px;display:flex;justify-content:space-around;font-size:10px;line-height:14px;color:#43464A;text-align:center}.q4 div{width:70px}.q4 i{display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:14px;margin:0 auto 3px;color:#43464A;background:linear-gradient(180deg,rgba(255,255,255,.66),rgba(255,255,255,.38));border:1px solid rgba(255,255,255,.74);box-shadow:inset 0 1px 0 #fff,0 4px 10px rgba(60,66,72,.08)}
.lite .q4 i{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}.lite .acts .go{background:#EFEFEC}
.ib{position:absolute;left:14px;right:14px;bottom:96px;height:50px;border-radius:26px;display:flex;align-items:center;padding:0 8px 0 8px;gap:8px}
.ib .p{flex:1;font-size:14px;color:#80848A}.ib .t{flex:1;font-size:14px;color:#25272A}
.ib .c1{width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#43464A;background:rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff}
.ib .c2{width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;background:linear-gradient(#6A727A,#464C52);box-shadow:inset 0 1px 0 rgba(255,255,255,.35)}
.ib.rel{position:relative;left:auto;right:auto;bottom:auto;width:347px;height:60px;border-radius:30px}
.foot{position:absolute;bottom:6px;left:0;right:0;text-align:center;font-size:10px;color:#80848A}
.wl{position:absolute;left:0;right:0;top:56px;bottom:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding-bottom:60px}
.gt{font-size:24px;line-height:32px;font-weight:600;margin:16px 0 26px;text-align:center}
.chips{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;padding:0 22px;margin-top:18px}
.chip{padding:9px 15px;border-radius:999px;font-size:13px;color:#43464A;background:linear-gradient(180deg,rgba(255,255,255,.60),rgba(255,255,255,.34));border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff,0 4px 12px rgba(60,66,72,.07)}
.chip.rec{color:#25272A;font-weight:600}
.pill{display:inline-block;padding:1px 8px;border-radius:999px;font-size:11px;color:#3E5A4A;background:rgba(111,140,123,.22);margin-left:6px;font-weight:400}
.scrim{position:absolute;inset:0;background:rgba(37,39,42,.34)}
.sheet{position:absolute;left:0;right:0;bottom:0;padding:10px 16px 22px;border-radius:26px 26px 0 0;background:linear-gradient(180deg,rgba(255,255,255,.88),rgba(246,246,244,.80));border-top:1px solid #fff;backdrop-filter:blur(28px);box-shadow:inset 0 1px 0 #fff}
.grab{width:36px;height:4px;border-radius:2px;background:rgba(60,66,72,.25);margin:0 auto 10px}
.sh{display:flex;align-items:center;gap:6px;margin-bottom:6px}.sh b{font-size:16px;flex:1}
.btn{margin-top:14px;height:46px;border-radius:14px;background:linear-gradient(#5A7064,#46594E);color:#fff;font-size:15px;font-weight:600;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 1px 0 rgba(255,255,255,.3)}
.btn2{flex:1;height:44px;border-radius:14px;font-size:14px;display:flex;align-items:center;justify-content:center;background:rgba(70,76,82,.10);color:#43464A}
@property --a{syntax:'<angle>';initial-value:0deg;inherits:false}
@keyframes flow{to{--a:360deg}}
@keyframes edgein{0%{opacity:0}100%{opacity:1}}
.edge{position:absolute;inset:0;border-radius:42px;pointer-events:none;animation:edgein .5s ease-out both}
.edge:before,.edge:after{content:'';position:absolute;inset:0;border-radius:42px;background:conic-gradient(from var(--a),#F5A867,#EE8DB4,#A57DF0,#6C9CF4,#6FD3CE,#F5A867,#EE8DB4,#A57DF0,#6C9CF4,#6FD3CE,#F5A867);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;animation:flow 6s linear infinite}
.edge:before{padding:8px;filter:blur(11px);opacity:.78}
.edge:after{padding:3px;filter:blur(.8px);opacity:1}
.doc{display:inline-flex;align-items:center;gap:10px;padding:10px 14px 10px 12px;border-radius:16px;font-size:14px;margin-bottom:12px}
.doc .d{width:30px;height:36px;border-radius:7px;background:rgba(95,99,104,.16);display:flex;align-items:center;justify-content:center;color:#43464A}
.doc small{display:block;font-size:11px;color:#5F6368}
.panel{position:absolute;left:0;right:0;bottom:0;border-radius:26px 26px 0 0;padding:10px 20px 20px;background:linear-gradient(180deg,rgba(255,255,255,.90),rgba(247,247,245,.84));border-top:1px solid #fff;backdrop-filter:blur(30px);box-shadow:inset 0 1px 0 #fff,0 -10px 30px rgba(60,66,72,.14)}
.panel.full{top:0;border-radius:42px;padding:46px 20px 20px}
.ph2{display:flex;align-items:center;gap:4px;margin-bottom:8px}.ph2 b{flex:1;font-size:16px;line-height:22px}.ph2 small{display:block;font-size:11px;color:#5F6368;font-weight:400}
.kf{width:375px;height:230px;border-radius:30px;overflow:hidden;position:relative;background:linear-gradient(165deg,#F2F0EC,#EAE7E2 58%,#E3DFD8);box-shadow:0 8px 30px rgba(60,66,72,.14)}
.spec{width:391px;min-height:620px;padding:22px 20px;border-radius:30px;background:rgba(255,255,255,.55);border:1px solid rgba(255,255,255,.8);font-size:13px;line-height:20px}
.spec h4{font-size:14px;margin-bottom:12px}.spec .r{display:flex;gap:10px;padding:9px 0;border-bottom:.5px solid rgba(60,66,72,.14)}.spec .r span:first-child{width:78px;color:#5F6368;flex-shrink:0}
/* 现行稿 */
.oh{display:flex;justify-content:space-between;padding:12px 18px 0}.oh span{padding:5px 14px;border-radius:999px;font-size:12px;background:rgba(255,255,255,.6);color:#5F6368}
.obig{display:flex;align-items:center;gap:8px;padding:12px 14px 0}.obig .bb{flex:1;padding:12px 14px;border-radius:18px;font-size:15px;line-height:22px;background:rgba(255,255,255,.72)}
.oq{margin:8px 0 0 70px;display:flex;flex-direction:column;gap:8px;align-items:flex-start}.oq div{display:flex;align-items:center;gap:8px;padding:7px 14px 7px 8px;border-radius:999px;font-size:13px;background:rgba(255,255,255,.72);box-shadow:0 4px 12px rgba(60,66,72,.08)}.oq i{width:22px;height:22px;border-radius:50%;background:rgba(122,101,64,.18);display:inline-block}
.o4{position:absolute;left:14px;right:14px;bottom:28px;display:flex;justify-content:space-around;font-size:10px;color:#43464A;text-align:center}.o4 i{display:block;width:42px;height:42px;border-radius:14px;background:rgba(255,255,255,.8);margin:0 auto 4px;box-shadow:0 4px 10px rgba(60,66,72,.08)}
.ub{margin:14px 14px 0 auto;width:fit-content;max-width:80%;padding:9px 14px;border-radius:16px;font-size:14px;background:#5C646B;color:#fff;margin-right:14px}
.oa{display:flex;gap:8px;padding:12px 14px 0;align-items:flex-start}.oa .cd{flex:1;padding:12px 14px;border-radius:20px 20px 20px 6px;background:rgba(255,255,255,.8);box-shadow:0 4px 14px rgba(60,66,72,.08);font-size:14px;line-height:21px}
.oa .sc{font-size:11px;color:#5F6368;margin-bottom:6px}.oa .ncells{border:0}
.oact{display:flex;gap:6px;margin:6px 0 0 56px;flex-wrap:wrap}.oact span{padding:4px 10px;border-radius:10px;font-size:11px;background:rgba(70,76,82,.10);color:#43464A}
/* lite */
.lite .ph{background:#FAFAF8}
.lite .gl,.lite .chip,.lite .sheet,.lite .panel,.lite .spec{background:#fff;backdrop-filter:none;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}
.lite .u{background:#EFEFEC;backdrop-filter:none;box-shadow:none;border:.5px solid rgba(60,66,72,.18)}
.lite .orb{background:#D9DDE3;box-shadow:none}.lite .orb:after{display:none}
.lite .seg2{background:#EFEFEC}.lite .seg2 div.on{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}
.lite .edge{display:none}.lite .ib .c1{background:#EFEFEC;box-shadow:none}.lite .ib .c2{background:#5C646B;box-shadow:none}
.lite .scrim{background:rgba(37,39,42,.28)}.lite .btn{box-shadow:none}.lite .pill{background:#E6ECE8}
.lite .oh span,.lite .obig .bb,.lite .oq div,.lite .o4 i,.lite .oa .cd{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.2)}
.lite .doc .d{background:#EFEFEC}.lite .kf{background:#FAFAF8;box-shadow:none}
'''
IC={
'copy':'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
'redo':'<path d="M20 12a8 8 0 1 1-2.5-5.8"/><path d="M20 4v5h-5"/>',
'up':'<path d="M7 11v9H4v-9zM7 11l4-7c1.5 0 2.5 1 2.2 2.5L12.7 10H19a1.5 1.5 0 0 1 1.5 1.8l-1.3 6.2A2 2 0 0 1 17.3 20H7"/>',
'down':'<g transform="rotate(180 12 12)"><path d="M7 11v9H4v-9zM7 11l4-7c1.5 0 2.5 1 2.2 2.5L12.7 10H19a1.5 1.5 0 0 1 1.5 1.8l-1.3 6.2A2 2 0 0 1 17.3 20H7"/></g>',
'clock':'<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
'new':'<path d="M4 20h4L19 9l-4-4L4 16z"/>',
'scan':'<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 12h8"/>',
'wave':'<path d="M6 10v4M10 7v10M14 9v6M18 11v2"/>',
'send':'<path d="M12 19V6M6 11l6-6 6 6"/>',
'stop':'<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/>',
'close':'<path d="M6 6l12 12M18 6L6 18"/>',
'expand':'<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>',
'down2':'<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
'doc':'<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/>',
'box':'<path d="M12 3l8 4v10l-8 4-8-4V7z"/><path d="M4 7l8 4 8-4M12 11v10"/>',
'check':'<path d="M5 12l5 5 9-10"/>',
'pie':'<path d="M12 4a8 8 0 1 0 8 8h-8z"/><path d="M14 3a7 7 0 0 1 7 7h-7z"/>',
'truck':'<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17" r="1.6"/><circle cx="17" cy="17" r="1.6"/>',
'chev':'<path d="M9 6l6 6-6 6"/>',
}
def ic(n,s=18): return '<svg viewBox="0 0 24 24" style="width:%dpx;height:%dpx">%s</svg>'%(s,s,IC[n])
from mascot import *
CSS+=MCSS
def orbo(s): return '<div class=orb style="width:%dpx;height:%dpx"></div>'%(s,s)  # 现行稿专用：现状就是单个彩色气泡，不动
def orb(s): return av(s) if s<36 else big(s)
def sb(): return '<div class=sb>9:41<span>●●● 100%</span></div>'
def top(on='问 AI',guest=False,old=False):
    if guest: seg='<div class=seg2 style="flex:0 0 120px;margin:0 auto"><div class=on>问 AI</div></div>'; return '<div class=tp><div style="flex:1"></div>%s<div style="flex:1"></div></div>'%seg
    seg='<div class=seg2>%s</div>'%''.join('<div class="%s">%s</div>'%('on' if t==on else '',t) for t in ['今天先办','我的数','问 AI'])
    return '<div class=tp>%s%s<div class=ibtn>%s</div><div class=ibtn>%s</div></div>'%((orbo if old else orb)(26),seg,ic('clock'),ic('new'))
def phone(inner,lite=False): return '<div class="dev%s"><div class=ph>%s%s</div></div>'%(' lite' if lite else '',sb(),inner)
def inputb(mode='idle',guest=False,text=''):
    l='' if guest else '<div class=c1>%s</div>'%ic('scan',17)
    if mode=='stop': m='<div class=p>发消息…</div><div class=c2>%s</div>'%ic('stop',16)
    elif mode=='typing': m='<div class=t>%s</div><div class=c2>%s</div>'%(text,ic('send',17))
    else: m='<div class=p>发消息或按住说话…</div><div class=c2>%s</div>'%ic('wave',17)
    return '<div class="ib gl">%s%s</div>'%(l,m)
QK={
'公司领导':[('check','看待批'),('doc','待开票'),('box','库存'),('pie','额度')],
'业务经理':[('doc','提计划'),('box','查库存'),('scan','拍单据'),('doc','待开票')],
'库管':[('check','出库确认'),('truck','入库'),('box','查库存'),('scan','拍单据')],
'物采':[('doc','询价'),('doc','采购单'),('doc','进项发票'),('scan','拍单据')],
'运维':[('pie','AI 运行状态'),('doc','失败任务'),('clock','用量'),('doc','查询')],
'客户':[('doc','帮提计划')]}
def q4(role='业务经理'): return '<div class=q4>%s</div>'%''.join('<div><i>%s</i>%s</div>'%(ic(i,19),t) for i,t in QK[role])
def foot(): return '<div class=foot>内容由AI生成</div>'
def user(t): return '<div class=u>%s</div>'%t
def sc(t='查了：库存、待出库　·　数据截至 09:41'): return '<div class=sc><i></i>%s</div>'%t
def cellsN(*c):
    h=''
    for x in c:
        l,n=x[0],x[1]; cls=x[2] if len(x)>2 else ''; s=x[3] if len(x)>3 else '出处 ›'
        h+='<div class=nc><div class=l>%s</div><div class="n %s">%s</div><div class=s>%s</div></div>'%(l,cls,n,s)
    return '<div class=ncells>%s</div>'%h
def tbl(head,rows):
    h='<table><tr>%s</tr>'%''.join('<th>%s</th>'%x for x in head)
    for r in rows: h+='<tr>%s</tr>'%''.join('<td class="%s">%s</td>'%((c[1] if isinstance(c,tuple) else ''),(c[0] if isinstance(c,tuple) else c)) for c in r)
    return h+'</table>'
def acts(): return '<div class=acts>%s%s%s%s<span class=go>去原页 ›</span></div>'%(ic('copy'),ic('redo'),ic('up'),ic('down'))
def ans(*parts): return '<div class=a>%s</div>'%''.join(parts)
def conv(*parts,inp=None,extra='',role='业务经理'):
    return top()+'<div class=msgs>%s</div>%s%s%s%s'%(''.join(parts),inp if inp is not None else inputb(),q4(role),foot(),extra)
# 现行稿
def old_home(chips,four):
    return top(old=True)+'<div class=oh><span>历史记录</span><span style="background:none">新对话</span></div><div class=obig>%s<div class=bb>上午好，FAKE_周经理。今天有 3 件要你办。</div></div><div class=oq>%s</div><div class="ib gl" style="bottom:86px"><div class=c1>%s</div><div class=p>发消息或按住说话…</div><div class=c2>%s</div></div><div class=o4>%s</div>%s'%(orbo(76),''.join('<div><i></i>%s</div>'%c for c in chips),ic('scan',17),ic('wave',17),''.join('<div><i></i>%s</div>'%f for f in four),foot())
def old_ans(q,inner,acts_=True):
    a='<div class=oact><span>重新回答</span><span>改了再问</span><span>复制</span><span>去原页</span><span>踩</span></div>' if acts_ else ''
    return top(old=True)+'<div class=ub>%s</div><div class=oa>%s<div class=cd>%s</div></div>%s%s%s%s'%(q,orbo(30),inner,a,inputb(),q4(),foot())
def row(frames): return '<div class=row>%s</div>'%''.join('<div class=cw><div class=cp>%s</div>%s</div>'%(c,p) for c,p in frames)
def shot(name,title,meta,rows,ncols=3,h=None):
    body='<h1>%s</h1><div class=meta>%s</div>%s'%(title,meta,''.join(rows))
    html='<!doctype html><meta charset=utf-8><style>%s</style>%s'%(CSS,body)
    p=os.path.join(OUT,name+'.html'); open(p,'w',encoding='utf-8').write(html)
    w=ncols*391+(ncols-1)*28+80; hh=h or (90+len(rows)*(720+34+30))
    subprocess.run([CH,'--headless=new','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=2','--window-size=%d,%d'%(w,hh),'--screenshot='+os.path.join(OUT,name+'.png'),'file://'+p],check=True,capture_output=True)
