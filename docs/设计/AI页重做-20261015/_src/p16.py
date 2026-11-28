# -*- coding: utf-8 -*-
import os
from lib import *
import gen
HERE=os.path.dirname(os.path.abspath(__file__)); OUTD=os.path.abspath(os.path.join(HERE,'..'))
CSS16='''
/* 10-17 间距修订：画布 375x812；状态栏54；顶栏44（微信胶囊87x32 右7 顶58）；Home 34；4 倍网格 */
.dev .ph{width:375px;height:812px;position:relative;overflow:hidden;background:
 radial-gradient(90% 40% at 0% 0%,rgba(168,184,214,.55),transparent 70%),
 radial-gradient(80% 36% at 100% 22%,rgba(200,186,224,.42),transparent 70%),
 radial-gradient(100% 42% at 0% 100%,rgba(226,202,166,.55),transparent 70%),
 radial-gradient(80% 36% at 100% 96%,rgba(170,200,184,.42),transparent 70%),
 linear-gradient(170deg,#F1F0EE,#E9E7E3)}
.dev .ph.lite{background:#FAFAF8}
.ph *{line-height:1.35}
.sb{height:54px;display:flex;justify-content:space-between;align-items:center;padding:12px 32px 0;font-size:15px}.sb span{font-size:11px;letter-spacing:1px}
.cap0{position:absolute;top:58px;right:7px;width:87px;height:32px;border-radius:16px;display:flex;align-items:center;background:rgba(255,255,255,.55);border:.5px solid rgba(60,66,72,.22);font-size:14px;color:#25272A;letter-spacing:2px;z-index:5}
.cap0 span{flex:1;text-align:center}.cap0 i{width:.5px;height:16px;background:rgba(60,66,72,.3)}
.hb{position:absolute;bottom:8px;left:120px;width:134px;height:5px;border-radius:3px;background:rgba(37,39,42,.85);z-index:5}
.g{background:linear-gradient(180deg,rgba(255,255,255,.72),rgba(255,255,255,.44));border:1px solid rgba(255,255,255,.8);backdrop-filter:blur(24px);box-shadow:inset 0 1px 0 #fff,0 8px 24px rgba(60,66,90,.10);border-radius:20px}
.lite .g,.lite .sc2,.lite .ibar,.lite .sheet3,.lite .bubA,.lite .w{background:#fff!important;backdrop-filter:none!important;box-shadow:none!important;border:.5px solid rgba(60,66,72,.16)!important}
.orb{border-radius:50%;flex-shrink:0;position:relative;background:radial-gradient(circle at 30% 26%,#fff 0 6%,rgba(255,255,255,0) 34%),conic-gradient(from 20deg,#AFC0E6,#E6D3B4,#B7D6C4,#CDBDE8,#F0C9CF,#AFC0E6);box-shadow:inset -5px -7px 14px rgba(70,74,110,.28),inset 3px 5px 10px rgba(255,255,255,.85),0 6px 18px rgba(110,120,170,.35)}
.orb:after{content:'';position:absolute;inset:-4px;border-radius:50%;border:1.5px solid rgba(255,255,255,.7);box-shadow:0 0 14px rgba(170,180,240,.5)}
.lite .orb{background:#D9DDE3;box-shadow:none}.lite .orb:after{display:none}
/* 热区：视觉可小，可点元素热区 >=44x44（伪元素扩展），相邻热区不重叠 */
.t,.sg3 div,.acts2 span,.hp span,.src,.sw,.eye2,.mem .x,.bk{position:relative}
.t:after,.sg3 div:after,.acts2 span:after,.hp span:after,.src:after,.sw:after,.eye2:after,.mem .x:after,.bk:after{content:'';position:absolute;left:50%;top:50%;width:max(100%,44px);height:max(100%,44px);transform:translate(-50%,-50%)}
.tp{height:44px;display:flex;align-items:center;padding:0 16px;gap:8px}
.sg3{display:flex;padding:4px;border-radius:999px;background:rgba(255,255,255,.45);box-shadow:inset 0 1px 0 rgba(255,255,255,.8)}.sg3 div{height:28px;padding:0 12px;display:flex;align-items:center;border-radius:999px;font-size:14px;color:#5F6368;white-space:nowrap}.sg3 div.on{background:#fff;color:#25272A;font-weight:700;box-shadow:0 2px 8px rgba(60,66,90,.14)}.lite .sg3{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.16)}
.sg3 div:after{width:100%}
.eye2{width:32px;height:32px;border-radius:50%;background:rgba(255,255,255,.7);display:flex;align-items:center;justify-content:center;box-shadow:inset 0 1px 0 #fff}
.gr{margin:12px 16px 0;padding:16px;display:flex;align-items:center;gap:12px}
.gr .a{font-size:17px;font-weight:700;color:#25272A}.gr .b{font-size:13px;color:#43464A;margin-top:8px}
.caps{display:flex;gap:12px;margin:12px 16px 0}.cap2{flex:1;display:flex;align-items:center;gap:8px;height:56px;padding:0 16px;font-size:14px;font-weight:600;color:#25272A;white-space:nowrap}.cap2 .ch{margin-left:auto;color:#80848A}
.ic{width:32px;height:32px;border-radius:50%;background:rgba(255,255,255,.85);display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:inset 0 1px 0 #fff,0 2px 6px rgba(60,66,90,.10)}
.gobtn{margin-top:12px;height:48px;border-radius:24px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:700;color:#fff;background:linear-gradient(180deg,#7A8693,#5C6672);box-shadow:inset 0 1px 0 rgba(255,255,255,.3),0 6px 14px rgba(60,66,90,.22)}.lite .gobtn{background:#5C6672;box-shadow:none}
.sec2{font-size:15px;font-weight:700;margin:24px 16px 0;color:#25272A}.sec2+.tc{margin-top:8px}
.tc{margin:12px 16px 0;padding:16px}
.tc .h{font-size:16px;font-weight:700;color:#25272A}.tc .w2{font-size:13px;color:#43464A;margin-top:8px}
.steps{display:flex;gap:8px;margin-top:12px}
.st4{flex:1;border-radius:14px;padding:12px 0;text-align:center;font-size:12px;background:rgba(255,255,255,.62);box-shadow:inset 0 1px 0 #fff,0 3px 8px rgba(60,66,90,.08);color:#43464A}
.st4 i{display:flex;width:28px;height:28px;border-radius:50%;margin:0 auto 4px;align-items:center;justify-content:center;font-style:normal;font-size:13px}
.st4.done i{background:rgba(94,143,118,.9);color:#fff}.st4.now{background:linear-gradient(180deg,rgba(255,244,214,.95),rgba(250,232,190,.8));color:#6A4F1A;font-weight:700;box-shadow:inset 0 1px 0 #fff,0 0 0 1.5px rgba(176,136,58,.7),0 6px 16px rgba(176,136,58,.28)}
.st4.now i{background:#fff;border:2px solid #B0883A;color:#B0883A}.st4.next i{border:1.5px solid rgba(92,100,107,.4)}
.big{padding:8px 16px 0}.big .l{font-size:13px;color:#43464A;display:flex;align-items:center;justify-content:space-between;min-height:32px}.big .n{font-size:36px;font-weight:700;letter-spacing:.5px;margin-top:4px;color:#25272A}
.stk2{margin:12px 16px 0}
.sc2{position:relative;height:96px;border-radius:22px;padding:16px;margin-top:-40px;display:flex;justify-content:space-between;font-size:15px;font-weight:700;border:1px solid rgba(255,255,255,.75);box-shadow:inset 0 1px 0 #fff,0 -4px 12px rgba(60,66,90,.08)}
.sc2:first-child,.sc2.open:first-child{margin-top:0}
.t-sand{background:linear-gradient(135deg,rgba(226,206,166,.92),rgba(240,228,196,.7));color:#5A4620}
.t-slate{background:linear-gradient(135deg,rgba(176,192,222,.92),rgba(206,216,236,.7));color:#34476A}
.t-sage{background:linear-gradient(135deg,rgba(176,208,190,.92),rgba(208,228,214,.7));color:#2F5642}
.t-lav{background:linear-gradient(135deg,rgba(196,186,230,.92),rgba(220,214,242,.7));color:#4A4180}
.t-rose{background:linear-gradient(135deg,rgba(228,190,186,.92),rgba(242,214,210,.7));color:#7A3F3A}
.sc2.open{height:auto;margin-top:-40px;padding:16px;display:block}
.sc2.open .h{display:flex;justify-content:space-between}
.say2{display:flex;align-items:center;gap:12px;margin:12px 16px 0;padding:12px 16px}
.say2 b{font-size:13px;color:#7A6540}.say2 .q{font-size:14px;font-weight:600;color:#25272A;margin-top:4px}.say2 .ch{margin-left:auto;color:#80848A}
.wg{display:flex;gap:12px;margin:12px 16px 0}.w{flex:1;padding:16px;border-radius:20px;background:linear-gradient(180deg,rgba(255,255,255,.8),rgba(255,255,255,.56));border:1px solid rgba(255,255,255,.8);box-shadow:inset 0 1px 0 #fff,0 6px 18px rgba(60,66,90,.09);min-height:112px}
.w .t0{font-size:13px;color:#43464A;font-weight:600}.w .cs2{display:flex;margin-top:8px}.w .cs2>div{flex:1}.w .cs2>div+div{border-left:.5px solid rgba(60,66,72,.14);padding-left:12px}
.w .k{white-space:nowrap;font-size:11px;color:#5F6368}.w .v{font-size:20px;font-weight:700;margin-top:4px}.w .v u{font-size:11px;font-weight:500;text-decoration:none;margin-left:4px;color:#5F6368}
.w .l1{font-size:13px;font-weight:600;margin-top:8px}
.hp2{display:inline-flex;align-items:center;height:32px;padding:0 16px;border-radius:999px;font-size:12px;color:#5F6368;background:rgba(255,255,255,.6);position:relative}.hp2:after{content:'';position:absolute;left:50%;top:50%;width:max(100%,44px);height:44px;transform:translate(-50%,-50%)}
.hp{text-align:center;margin-top:8px}.hp span{display:inline-flex;align-items:center;height:32px;padding:0 16px;border-radius:999px;font-size:12px;color:#5F6368;background:rgba(255,255,255,.55);box-shadow:inset 0 1px 0 #fff}
.hi{display:flex;gap:12px;margin:16px 16px 0;align-items:flex-end}
.bubA{padding:12px 16px;border-radius:20px 20px 20px 6px;font-size:15px;color:#25272A;background:linear-gradient(180deg,rgba(255,255,255,.82),rgba(255,255,255,.56));box-shadow:inset 0 1px 0 #fff,0 4px 14px rgba(60,66,90,.09);max-width:240px}
.rc{display:flex;align-items:center;gap:8px;margin:12px 0 0 16px;width:fit-content;height:44px;padding:0 16px 0 8px;border-radius:999px;font-size:14px;background:linear-gradient(180deg,rgba(255,255,255,.82),rgba(255,255,255,.56));box-shadow:inset 0 1px 0 #fff,0 4px 12px rgba(60,66,90,.08);color:#25272A}
.rc .ic{width:28px;height:28px}
.ibar{position:absolute;left:16px;right:16px;bottom:132px;height:56px;border-radius:28px;display:flex;align-items:center;gap:8px;padding:0 4px;background:linear-gradient(180deg,rgba(255,255,255,.86),rgba(255,255,255,.62));box-shadow:inset 0 1px 0 #fff,0 8px 22px rgba(60,66,90,.12);font-size:15px;color:#80848A}
.ibar .snap{width:44px;height:44px;border-radius:50%;background:linear-gradient(160deg,#fff,#E8ECF6);display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(80,90,140,.2)}
.ibar .pl{width:44px;height:44px;display:flex;align-items:center;justify-content:center;font-size:24px}.ibar .nl{width:12px}
.ibar .p{flex:1}.ibar .vc{width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center}
.q4{position:absolute;left:16px;right:16px;bottom:56px;display:flex;justify-content:center;gap:12px}
.q4>div{text-align:center;font-size:12px;color:#25272A;width:76px}.q4 .ic{width:44px;height:44px;border-radius:16px;margin:0 auto 4px}
.foot{position:absolute;left:0;right:0;bottom:36px;text-align:center;font-size:11px;color:#9A9EA3}
.ub{margin:12px 16px 0 auto;width:fit-content;max-width:72%;padding:12px 16px;border-radius:20px 20px 6px 20px;background:linear-gradient(160deg,#7D8795,#5C6572);color:#fff;font-size:14px;box-shadow:0 4px 12px rgba(60,66,90,.2)}
.cells2{display:flex;margin-top:8px}.cells2>div{flex:1;text-align:center;padding:8px 0}.cells2>div+div{border-left:.5px solid rgba(60,66,72,.14)}
.cells2 .k{font-size:11px;color:#5F6368}.cells2 .v{font-size:22px;font-weight:700;margin-top:4px}
.tbl .r{display:flex;align-items:center;min-height:44px;font-size:13px;border-top:.5px solid rgba(60,66,72,.12)}.tbl .r:first-child{border:0}.tbl .r span{flex:1}.tbl .r b{width:128px;text-align:right;display:flex;align-items:center;justify-content:flex-end}
.fu{display:flex;gap:8px;margin:12px 16px 0 56px;flex-wrap:wrap}.fu span{display:flex;align-items:center;height:36px;padding:0 16px;border-radius:999px;font-size:13px;background:rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff,0 2px 8px rgba(60,66,90,.07);position:relative}.fu span:after{content:'';position:absolute;left:50%;top:50%;width:100%;height:44px;transform:translate(-50%,-50%)}
.sheet3{position:absolute;left:0;right:0;bottom:0;padding:0 16px 52px;border-radius:28px 28px 0 0;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(246,246,248,.84));box-shadow:inset 0 1px 0 #fff;backdrop-filter:blur(28px)}
.sheet3:before{content:'';display:block;height:20px;background:linear-gradient(rgba(60,66,72,.25),rgba(60,66,72,.25)) center/36px 4px no-repeat}
.scrim2{position:absolute;inset:0;background:rgba(37,39,60,.30)}
.op{display:flex;align-items:center;gap:12px;height:56px;padding:0 16px;border-radius:16px;margin-top:8px;font-size:16px;font-weight:600;background:rgba(255,255,255,.6)}
.op .u{margin-left:auto;font-size:12px;font-weight:400;color:#80848A}
.edge{position:absolute;inset:0;border-radius:42px;pointer-events:none;box-shadow:inset 0 0 0 2px rgba(255,255,255,.7),inset 0 0 30px 4px rgba(120,150,255,.55),inset 0 0 60px 8px rgba(240,150,200,.35),inset 0 0 90px 10px rgba(255,200,120,.2)}
.docv{margin:12px 16px 0;height:440px;border-radius:24px;position:relative;overflow:hidden;background:linear-gradient(160deg,#E2E4E8,#CDD1D8)}
.docv .d{position:absolute;left:40px;right:40px;top:40px;bottom:40px;background:#fff;border-radius:8px;box-shadow:0 8px 22px rgba(60,66,90,.25);padding-bottom:16px;overflow:hidden}
.docv .d u{display:block;height:8px;border-radius:4px;background:rgba(92,100,107,.16);margin:16px 16px 0}
.docv .glow{position:absolute;left:-20%;right:-20%;top:38%;height:96px;background:radial-gradient(60% 100% at 50% 50%,rgba(130,160,255,.75),rgba(240,160,210,.5) 60%,transparent 80%);filter:blur(10px)}
.rt2{display:flex;font-size:11px;color:#5F6368;padding:8px 0}.rt2 .a{flex:1}.rt2 .b,.rt2 .rv{width:96px;text-align:right}
.rw{display:flex;align-items:center;min-height:48px;font-size:14px;border-top:.5px solid rgba(60,66,72,.12)}.rw .a{flex:1;display:flex;align-items:center}.rw .b{width:96px;text-align:right;font-weight:600}.rw .rv{width:96px;text-align:right;font-weight:600;color:#25272A}
.rw.bad{background:rgba(224,180,80,.22);border-radius:10px;margin:0 -8px;padding:0 8px;border:0}.rw.bad .b,.rw.bad .rv{color:#7A5A10}
.pb{display:flex;gap:12px;position:absolute;left:16px;right:16px;bottom:40px}
.pb div{height:48px;border-radius:24px;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:600}
.pb .s{flex:0 0 104px;background:rgba(255,255,255,.8)}.pb .m{flex:1;background:linear-gradient(180deg,#6E8A7C,#4F6A5C);color:#fff;box-shadow:0 6px 16px rgba(60,100,80,.3)}
.hd3{display:flex;align-items:center;height:44px;padding:0 16px 0 4px;gap:0}.hd3 b{font-size:17px}.hd3 .bk{width:44px;height:44px;display:flex;align-items:center;justify-content:center;font-size:22px;color:#43464A}.hd3 .bk:after{display:none}
.gh2{font-size:13px;color:#5F6368;font-weight:600;padding:24px 16px 8px}
.hrow2{display:flex;align-items:center;gap:12px;padding:12px 16px;border-top:.5px solid rgba(60,66,72,.12)}.hrow2:first-child{border:0}
.hrow2 .q{font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600}.hrow2 .tm{font-size:12px;color:#80848A;margin-top:4px}
.dg2{position:absolute;left:32px;right:32px;top:300px;padding:24px 16px 16px;border-radius:24px;background:linear-gradient(180deg,rgba(255,255,255,.94),rgba(246,246,248,.9));box-shadow:0 18px 44px rgba(37,39,60,.3);text-align:center}
.dg2 b{font-size:17px}.dg2 .bs{display:flex;gap:12px;margin-top:16px}.dg2 .bs div{flex:1;height:44px;border-radius:22px;display:flex;align-items:center;justify-content:center;background:rgba(70,76,82,.1);font-size:15px}.dg2 .bs .x{background:#A8564F;color:#fff;font-weight:600}
.old2{opacity:.72}.stamp2{font-size:11px;color:#80848A;margin-bottom:4px}
.ck{position:absolute;right:12px;top:12px;width:14px;height:14px;border-radius:50%;border:1.5px solid #80848A}.ck:after{content:'';position:absolute;left:5px;top:2px;width:1.5px;height:5px;background:#80848A}
.sepd2{text-align:center;margin:16px 0 0}.sepd2 span{padding:4px 12px;border-radius:999px;font-size:11px;color:#5F6368;background:rgba(255,255,255,.6)}
.ph.eg{box-shadow:none}
'''
gen.CSS+=CSS16
IC={ # name:(path,color)
'box':('M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10','#B0883A'),
'doc':('M6 3h9l4 4v14H6zM15 3v4h4M9 12h6M9 16h6','#5C78A8'),
'yen':('M7 4l5 7 5-7M12 11v9M8 14h8M8 17h8','#8A74B0'),
'scan':('M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3M4 12h16','#5C78A8'),
'truck':('M2 6h12v10H2zM14 10h4l3 3v3h-7zM6 19a1.6 1.6 0 100-.1M17 19a1.6 1.6 0 100-.1','#5E8F76'),
'check':('M5 12l5 5 9-10','#5E8F76'),
'list':('M8 6h12M8 12h12M8 18h12M4 6h.1M4 12h.1M4 18h.1','#5E8F76'),
'chart':('M4 20V10M10 20V4M16 20v-8M22 20H2','#B26F66'),
'plan':('M5 4h14v16H5zM9 9h6M9 13h4','#5C78A8'),
'chat':('M4 5h16v11H9l-5 4z','#8A74B0'),
'spark':('M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z','#B0883A'),
'pie':('M12 3a9 9 0 109 9h-9z','#8A74B0'),
'ask':('M9 9a3 3 0 116 0c0 2-3 2-3 4M12 17h.1','#B0883A'),
'pulse':('M2 12h5l3-7 4 14 3-7h5','#B26F66'),
'eye':('M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6','#43464A'),
}
def ic(n,sz=30,col=None,inner=17):
    p,c=IC[n]
    return '<span class=ic style="width:%dpx;height:%dpx"><svg width=%d height=%d viewBox="0 0 24 24" fill=none stroke="%s" stroke-width=1.9 stroke-linecap=round stroke-linejoin=round><path d="%s"/></svg></span>'%(sz,sz,inner,inner,col or c,p)
def orb(s): return '<div class=orb style="width:%dpx;height:%dpx"></div>'%(s,s)
def P(inner,lite=False,extra=''):
    return '<div class=dev><div class="ph%s"><div class=sb><b>9:41</b><span>●●● 100%%</span></div>%s%s<div class=cap0><span>···</span><i></i><span>◎</span></div><div class=hb></div></div></div>'%(' lite' if lite else '',inner,extra)
def topb(on,eye=False,guest=False):
    segs=['问 AI'] if guest else ['今天先办','我的数','问 AI']
    sg='<div class=sg3>%s</div>'%''.join('<div class="%s">%s</div>'%('on' if t==on else '',t) for t in segs)
    return '<div class=tp><span class=t style="width:32px;height:32px;display:block;flex-shrink:0">%s</span>%s</div>'%(orb(32),sg)
def steps(st,labels):
    ic_={'done':'✓','now':'!','next':''}
    return '<div class=steps>%s</div>'%''.join('<div class="st4 %s"><i>%s</i>%s</div>'%(s_,ic_[s_],l) for s_,l in zip(st,labels))
def tcard(h,why,st,labels=None,btn=None):
    tail=steps(st,labels) if st else '<div class=gobtn>%s ›</div>'%btn
    return '<div class="g tc"><div class=h>%s</div><div class=w2>%s</div>%s</div>'%(h,why,tail)
PLAN=('计划','审批','出库');PLAN_KG=PLAN;RK=('到货','拍单据','填数','入库确认');JX=('收票','核对','核销');XX=('开票信息','开票','寄出');CK=('下发','出库','客户签收');XJ=('发询价','收报价','选定')
ROLE={
'公司领导':dict(g='眼下 3 件要你办',s='上午好，FAKE_马总',caps=[('check','待批'),('box','库存')],
   cards=[('FAKE_华澳 · 提货计划 · 差你批','客户明天提货，今天批才赶得上',('done','now','next'),PLAN),('FAKE_批次 0830 压库 62 天 · 差定价确认','不定价这批继续压着',None,None,'去定价'),('FAKE_宏远 · 销项发票 · 差开票信息','客户月底前要票',('now','next','next'),XX)]),
'业务经理':dict(g='眼下 3 件要你办',s='上午好，FAKE_周经理',caps=[('plan','我的计划'),('doc','待开票')],
   cards=[('FAKE_华澳 · 提货计划 · 差车牌司机','车牌不补，库里排不了车',('now','next','next'),PLAN),('FAKE_恒基 · 出库单 · 差客户签收','签收后才能走结算',('done','done','now'),CK),('FAKE_宏远 · 销项发票 · 差开票信息','客户月底前要票',('now','next','next'),XX)]),
'库管':dict(g='眼下 2 件要你办',s='上午好，FAKE_老李',caps=[('truck','待出库'),('list','资料缺项')],
   cards=[('FAKE_华澳 · 出库单 · 差称重复核','车在门口等',('done','now','next'),CK),('FAKE_批次 0911 · 入库 · 差拍照单据','单据不齐不能对账',('done','now','next','next'),RK)]),
'物采':dict(g='眼下 2 件要你办',s='上午好，FAKE_小王',caps=[('doc','待对账'),('ask','询价')],
   cards=[('FAKE_钢厂甲 · 进项发票 · 差上传发票','票不到不能付款',('now','next','next'),JX),('FAKE_询价 0914 · 差回复报价','报价今天到期',('done','now','next'),XJ)]),
'运维':dict(g='眼下 1 件要你办',s='上午好，FAKE_运维',caps=[('pulse','AI 运行状态'),('list','失败任务')],
   cards=[('智能体任务 · 失败 3 条 · 差重试','失败的任务不会自己重来',None,None,'去看失败任务')]),
}
def f_today(role,lite=False,empty=False,lab=None,glyph=None):
    r=ROLE[role]
    if empty: g,s_,cards='眼下无事，有新的我盯着','上午好，FAKE_周经理',[]
    else: g,s_,cards=r['g'],r['s'],r['cards']
    av=glyph or orb(52)
    body=topb('今天先办')+'<div class="g gr">%s<div><div class=a>%s</div><div class=b>%s</div></div></div>'%(av,g,s_)
    body+='<div class=caps>%s</div>'%''.join('<div class="g cap2">%s%s<span class=ch>›</span></div>'%(ic(n,28,None,16),t) for n,t in r['caps'])
    if cards: body+='<div class=sec2>为你精选</div>'+''.join(tcard(*c) for c in cards)
    return cell(lab or (role+('·无待办' if empty else '')),P(body,lite))
# 我的数
TINT={'库存':'t-sand','我的计划':'t-slate','待开票':'t-sage','额度':'t-lav','寄存货':'t-rose','待出库确认':'t-sand','采购':'t-sage','AI 运行状态':'t-slate','问 AI 用量':'t-sand','智能体失败任务':'t-rose','待对账':'t-slate'}
VAL={'库存':'1,284.600 吨','我的计划':'7 单','待开票':'12 单','额度':'86.400 万元','寄存货':'236.0 吨','待出库确认':'5 单','采购':'10 项','AI 运行状态':'正常','问 AI 用量':'128 次','智能体失败任务':'3 条','待对账':'4 张'}
CL={'我的计划':(('待审批','2'),('已下发','5')),'待开票':(('待开票单数','12'),('待开票吨数','312.500')),'库存':(('今日出库（吨）','8.200'),('在途（吨）','36.500'),('批次','9')),'待出库确认':(('待出库确认','5'),('资料缺项','2'),('今日出库车数','7')),'采购':(('待对账结算单','4'),('待收进项票','3'),('有效询价','6')),'智能体失败任务':(('今日失败','3'),('待重试','2'),('累计','7')),'额度':(('已用（万元）','52.100'),('剩余（万元）','34.300'),('次数','3'))}
WG={'领导':(('盯出入 | 本周',(('入库（吨）','86.400',''),('出库（吨）','52.000',''))),'FAKE_批次 0830 压库 62 天'),
'业务经理':(('盯计划 | 本周',(('新增（单）','4',''),('已下发（单）','3',''))),'FAKE_恒基 有 2 单待开票'),
'库管':(('盯出入 | 本周',(('入库（吨）','86.400',''),('出库（吨）','52.000',''))),'FAKE_批次 0911 缺拍照单据'),
'物采':(('盯进项 | 本周',(('已收票（张）','5',''),('待收票（张）','3',''))),'FAKE_钢厂甲 报价今天到期'),
'运维':(('盯任务 | 本周',(('成功（条）','41',''),('失败（条）','3',''))),'智能体失败 3 条待重试')}
def f_mine(lab,wk,big,names,front=None,masked=False,say='哪几单还没开票',lite=False,open_=None):
    cs=''
    for n in names:
        if n==open_: continue
        cs+='<div class="sc2 %s"><span>%s</span><span>%s</span></div>'%(TINT[n],n,'＊＊＊＊' if masked else VAL[n])
    if open_:
        cl=''.join('<div><div class=k>%s</div><div class=v>%s</div></div>'%(l,'＊＊' if masked else v) for l,v in CL[open_])
        cs+='<div class="sc2 open %s"><div class=h><span>%s</span></div><div class=cells2 style="background:rgba(255,255,255,.55);border-radius:14px;margin-top:8px">%s</div></div>'%(TINT[open_],open_,cl)
    (t,vals),line=WG[wk]
    w1='<div class=w><div class=t0>%s</div><div class=cs2>%s</div></div>'%(t,''.join('<div><div class=k>%s</div><div class=v>%s</div></div>'%(a,'＊' if masked else b) for a,b,c in vals))
    w2='<div class=w><div class=t0>AI 提醒 %s</div><div class=l1>%s</div></div>'%(ic('spark',22,None,13).replace('class=ic','class=x'),line)
    eye='<div class=eye2>%s</div>'%ic('eye',22,None,15).replace('class=ic','class=x')
    body=topb('我的数')+'<div class=big><div class=l><span>%s ▾</span>%s</div><div class=n>%s</div></div>'%(big[0],eye,'＊＊＊＊＊＊' if masked else big[1])
    body+='<div class=stk2>%s</div>'%cs
    body+='<div class="g say2">%s<div><b>AI 说 ✦</b><div class=q>%s</div></div><span class=ch>›</span></div><div class=wg>%s%s</div>'%(orb(36),say,w1,w2)
    return cell(lab,P(body,lite))
# 问 AI
def inputb(mode='snap'):
    if mode is True: mode='snap'
    if mode=='snap': l='<span class=snap><svg width=20 height=20 viewBox="0 0 24 24" fill=none stroke="#43464A" stroke-width=1.9 stroke-linecap=round stroke-linejoin=round><path d="%s"/></svg></span>'%IC['scan'][0]
    elif mode=='plus': l='<span class=pl>＋</span>'
    else: l='<span class=nl></span>'
    return '<div class=ibar>%s<span class=p>发消息或按住说话…</span><span class=vc><svg width=18 height=18 viewBox="0 0 24 24" fill=none stroke="#43464A" stroke-width=2 stroke-linecap=round><path d="M4 10v4M9 6v12M14 3v18M19 8v8"/></svg></span></div>'%l
def q4(items): return '<div class=q4>%s</div>'%''.join('<div>%s%s</div>'%(ic(n,48,None,22),t) for n,t in items)
QA={'业务经理':[('plan','提计划'),('box','查库存'),('scan','拍单据'),('yen','待开票')],'库管':[('check','出库确认'),('list','对账'),('box','查库存'),('scan','拍单据')],'公司领导':[('check','看待批'),('yen','待开票'),('box','库存'),('pie','额度')],'物采':[('ask','询价'),('list','采购单'),('doc','进项发票'),('scan','拍单据')],'运维':[('pulse','AI 运行状态'),('list','失败任务'),('pie','用量'),('chat','查询')],'客户':[('plan','帮提计划')]}
HELLO={'业务经理':'上午好，FAKE_周经理。今天有 3 件要你办。','库管':'上午好，FAKE_老李。今天有 7 车要出。','公司领导':'上午好，FAKE_马总。有 3 件等你批。','物采':'上午好，FAKE_小王。有 3 张进项票没收到。','运维':'上午好。智能体任务失败 3 条。','客户':'你好，需要提货可以直接告诉我。'}
RECS={'业务经理':[('box','三级螺纹 25 还剩几吨'),('plan','FAKE_华澳 这周能提哪些货'),('yen','FAKE_恒基 还有几单没开票')],'库管':[('truck','FAKE_华澳 今天几车要出'),('list','FAKE_批次 0911 入库差几吨')],'公司领导':[('chart','本月毛利多少'),('yen','FAKE_恒基 还有几单没开票'),('pie','额度用了多少')],'物采':[('ask','FAKE_钢厂甲 最新报价'),('doc','本周待收发票几张')],'运维':[('pulse','AI 运行状态'),('list','智能体任务失败几条')],'客户':[('plan','帮我提个计划')]}
def f_ask(role,snap=True,lite=False,lab=None,glyph=None):
    guest=role=='客户'
    r=''.join('<div class=rc>%s%s</div>'%(ic(n,28,None,15),t) for n,t in RECS[role])
    body=topb('问 AI',guest=guest)+'<div class=hp><span>历史记录</span></div><div class=hi>%s<div class=bubA>%s</div></div>%s'%(glyph or orb(84),HELLO[role],r)
    body+=inputb({'客户':'none','运维':'plus'}.get(role,'snap'))+q4(QA[role])+'<div class=foot>内容由AI生成</div>'
    return cell(lab or role,P(body,lite))
CSS17='''
.src{display:inline-flex;align-items:center;height:20px;margin-left:4px;padding:0 8px;border-radius:999px;font-size:11px;font-weight:500;color:#5C78A8;background:rgba(92,120,168,.14);white-space:nowrap}
.scope{display:flex;align-items:center;gap:8px;font-size:11px;color:#5F6368;margin-bottom:8px}.scope i{width:6px;height:6px;border-radius:50%;background:#5E8F76;flex-shrink:0}
.cells2 .v .src{display:flex;margin:4px auto 0;width:fit-content}
.dis{display:flex;gap:8px;margin:12px 16px 0 56px;flex-wrap:wrap}.dis span{display:flex;align-items:center;height:36px;padding:0 16px;border-radius:999px;font-size:13px;font-weight:600;background:linear-gradient(180deg,rgba(255,255,255,.85),rgba(255,255,255,.6));box-shadow:inset 0 1px 0 #fff,0 3px 10px rgba(60,66,90,.1);position:relative}.dis span:after{content:'';position:absolute;left:50%;top:50%;width:100%;height:44px;transform:translate(-50%,-50%)}
.acts2{display:flex;gap:8px;margin:8px 16px 0 56px;font-size:12px;color:#43464A;flex-wrap:wrap}.acts2 span{display:flex;align-items:center;height:32px;padding:0 8px;border-radius:999px;background:rgba(255,255,255,.62);box-shadow:inset 0 1px 0 #fff}
.stop{margin:12px auto 0;width:fit-content;min-width:96px;height:44px;padding:0 24px;display:flex;align-items:center;justify-content:center;border-radius:999px;font-size:14px;font-weight:600;background:rgba(255,255,255,.8);box-shadow:inset 0 1px 0 #fff,0 3px 10px rgba(60,66,90,.12)}
.go{display:inline-flex;align-items:center;height:36px;padding:0 20px;border-radius:999px;font-size:14px;font-weight:600;color:#fff;background:linear-gradient(180deg,#7A8693,#5C6672);position:relative}.go:after{content:'';position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}
.chk{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.chk span{display:flex;align-items:center;height:36px;padding:0 16px;border-radius:999px;font-size:13px;background:rgba(255,255,255,.75);box-shadow:inset 0 1px 0 #fff,0 2px 8px rgba(60,66,90,.08);position:relative}.chk span:after{content:'';position:absolute;left:50%;top:50%;width:100%;height:44px;transform:translate(-50%,-50%)}.chk span.on{background:linear-gradient(180deg,rgba(255,244,214,.95),rgba(250,232,190,.8));box-shadow:inset 0 1px 0 #fff,0 0 0 1.5px rgba(176,136,58,.7);font-weight:700;color:#6A4F1A}
.mem{display:flex;align-items:center;gap:12px;min-height:56px;padding:8px 16px;border-top:.5px solid rgba(60,66,72,.12);font-size:14px}.mem:first-child{border:0}.mem .x{margin-left:auto;color:#80848A;font-size:16px;width:32px;height:32px;display:flex;align-items:center;justify-content:center;flex-shrink:0}
.sw{width:48px;height:28px;border-radius:14px;background:#5E8F76;position:relative;margin-left:auto;flex-shrink:0}.sw:before{content:'';position:absolute;right:4px;top:4px;width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.25)}.sw.off{background:rgba(70,76,82,.25)}.sw.off:before{right:auto;left:4px}
.plan{margin:0;padding:16px}.plan .h{font-size:15px;font-weight:700}.plan .s{display:flex;gap:8px;align-items:flex-start;margin-top:12px;font-size:14px}.plan .s i{width:24px;height:24px;border-radius:50%;background:rgba(255,255,255,.9);display:flex;align-items:center;justify-content:center;font-style:normal;font-size:12px;font-weight:700;color:#5C78A8;flex-shrink:0;box-shadow:inset 0 1px 0 #fff,0 1px 4px rgba(60,66,90,.15)}
.plan .b{display:flex;gap:12px;margin-top:16px}.plan .b div{flex:1;height:44px;border-radius:22px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600;background:rgba(255,255,255,.8)}.plan .b .m{background:linear-gradient(180deg,#6E8A7C,#4F6A5C);color:#fff}
.srcsheet .tt{font-size:16px;font-weight:700;margin-bottom:8px}
'''
gen.CSS+=CSS17
SRC='<span class=src>出处 ›</span>'
ACTS='<div class=acts2><span>重新回答</span><span>改了再问</span><span>复制</span><span>去原页</span><span>👎</span></div>'
def A(txt,card,scope='查了：库存、待出库　·　数据截至 09:41'):
    return '<div class=hi style="align-items:flex-start;gap:8px">%s<div style="flex:1;min-width:0"><div class=g style="padding:16px;border-radius:20px 20px 20px 6px"><div class=scope><i></i>%s</div><div class=tx style="font-size:14px">%s</div>%s</div></div></div>'%(orb(32),scope,txt,card)
def ans_frame(kind,lite=False):
    if kind=='数格':
        tx='三级螺纹 25 现在这样：';card='<div class=cells2><div><div class=k>在库（吨）</div><div class=v>86.400</div>%s</div><div><div class=k>待出（吨）</div><div class=v>28.000</div>%s</div><div><div class=k>可用（吨）</div><div class=v>58.400</div>%s</div></div>'%(SRC,SRC,SRC)
        fu=['再看三级螺纹 32','FAKE_华澳 要多少'];lab='数格卡';q='三级螺纹 25 还剩几吨';sc='查了：库存、待出库　·　数据截至 09:41'
    elif kind=='进度':
        tx='FAKE_华澳 提货计划，卡在审批：';card=steps(('done','now','next'),PLAN)+'<div style="text-align:right;margin-top:12px"><span class=go>去原单</span></div>';fu=['谁在批','改日期'];lab='进度卡';q='FAKE_华澳 这单到哪了';sc='查了：提货计划　·　数据截至 09:41'
    else:
        tx='FAKE_华澳 本周能提：';card='<div class=tbl><div class=r><span>三级螺纹 25</span><b>28.000 吨 %s</b></div><div class=r><span>三级螺纹 32</span><b>12.500 吨 %s</b></div><div class=r><span>盘螺 8</span><b>6.000 吨 %s</b></div></div>'%(SRC,SRC,SRC);fu=['帮我提计划','只看三级螺纹'];lab='表格卡';q='FAKE_华澳 这周能提哪些货';sc='查了：库存、待出库　·　数据截至 09:41'
    body=topb('问 AI')+'<div class=ub>%s</div>'%q+A(tx,card,sc)
    body+=ACTS+'<div class=fu>%s</div>'%''.join('<span>%s</span>'%f for f in fu)
    body+=inputb('snap')+q4(QA['业务经理'])+'<div class=foot>内容由AI生成</div>'
    return cell('回答 · '+lab+(' · .lite' if lite else ''),P(body,lite))
def out2(name,title,meta,rows,n=3):
    gen.OUT=OUTD
    shot(page(title,meta,''.join(G(*r) for r in rows)),name,n*391+(n-1)*28+80,len(rows)*(812+16+34+26)+130)
def build():
    # 形象
    B='''<svg width=120 height=120 viewBox="0 0 120 120"><circle cx=60 cy=60 r=58 fill="#E3E7F2"/><path d="M26 108c4-22 18-30 34-30s30 8 34 30z" fill="#7C8CA8"/><circle cx=60 cy=54 r=24 fill="#F7E9DA"/><path d="M34 54c-2-26 16-34 28-34 16 0 28 10 24 34-6-12-14-16-26-16-14 0-20 6-26 16z" fill="#4A4F5C"/><circle cx=51 cy=56 r=2.6 fill="#3A3D42"/><circle cx=69 cy=56 r=2.6 fill="#3A3D42"/><path d="M52 66q8 7 16 0" stroke="#3A3D42" stroke-width=2.4 fill=none stroke-linecap=round /><path d="M34 54v10a6 6 0 006 6M86 54v10a6 6 0 01-6 6" stroke="#B0883A" stroke-width=4 fill=none stroke-linecap=round/><path d="M96 24l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#E6C77A"/></svg>'''
    def avc(lab,g,small):
        return cell(lab,'<div style="display:flex;gap:24px;align-items:center;padding:20px;background:rgba(255,255,255,.5);border-radius:24px;width:360px">%s<div style="display:flex;flex-direction:column;gap:12px">%s</div></div>'%(g(120),small))
    A=lambda s:orb(s)
    Bg=lambda s:'<div style="width:%dpx;height:%dpx">%s</div>'%(s,s,B.replace('width=120 height=120','width=%d height=%d'%(s,s)))
    sm=lambda g:'<div style="display:flex;gap:12px;align-items:center">%s%s%s</div>'%(g(30),g(52),g(84))
    greetA=f_today('公司领导',glyph=orb(52),lab='A 在「今天先办」招呼卡')
    greetB=f_today('公司领导',glyph='<div style="width:52px;height:52px">%s</div>'%B.replace('width=120 height=120','width=52 height=52'),lab='B 在「今天先办」招呼卡')
    askA=f_ask('业务经理',glyph=orb(84),lab='A 在「问 AI」开场')
    askB=f_ask('业务经理',glyph='<div style="width:84px;height:84px">%s</div>'%B.replace('width=120 height=120','width=84 height=84'),lab='B 在「问 AI」开场')
    out2('形象A-B','AI 形象 A／B（原创，两版给用户选）','A 液态玻璃光球：待机呼吸、思考时流光（Gemini 流动渐变）；B 简笔人物：原创，不用支付宝阿宝形象',[[avc('A 抽象液态玻璃光球',A,sm(A)),avc('B 简笔人物',Bg,sm(Bg))],[greetA,greetB,askA],[askB]],n=3)
    # 今天先办
    out2('今天先办','今天先办（≈ 支付宝「服务」页）','招呼卡＋两个大胶囊入口＋每件待办一张大卡（标题／为什么今天办／按单据类型的步骤小卡或直达按钮）；岗位各一帧＋无待办',[[f_today('公司领导'),f_today('业务经理'),f_today('库管')],[f_today('物采'),f_today('运维'),f_today('业务经理',empty=True)]])
    L=['库存','待开票','额度']
    BG=('库存（吨）','1,284.600')
    m1=f_mine('公司领导','领导',BG,L)
    m2=f_mine('公司领导 · 眼睛遮住','领导',BG,L,masked=True)
    m3=f_mine('公司领导 · 展开「库存」','领导',BG,L,open_='库存')
    m4=f_mine('业务经理（贸易分公司以外）','业务经理',('待开票','12 单'),['待开票','我的计划'],open_='我的计划')
    m5=f_mine('业务经理（贸易分公司）','业务经理',BG,['库存','待开票','我的计划'],open_='我的计划')
    m6=f_mine('库管','库管',('待出库确认','5 单'),['待出库确认'],open_='待出库确认',say='今天哪几车要出')
    m7=f_mine('物采','物采',('待对账结算单','4 张'),['采购'],open_='采购',say='哪几张结算单待对账')
    m8=f_mine('运维','运维',('智能体失败任务','3 条'),['AI 运行状态','问 AI 用量','智能体失败任务'],open_='智能体失败任务',say='失败的是哪几个任务')
    out2('我的数','我的数（≈ 支付宝「资产」页）','顶部大数＋眼睛、彩色玻璃叠卡（颜色染在玻璃里）、「AI 说」气泡、底部两格小组件（学「盯收支」「省钱锦囊」）',[[m1,m2,m3],[m4,m5,m6],[m7,m8]])
    out2('问AI','问 AI（≈ 支付宝「阿宝」页）','历史记录胶囊＋AI 形象招呼气泡＋彩色图标推荐问题＋输入框左侧拍单据圆钮＋四个图标快捷钮；回答出卡片并跟「继续问」',[[f_ask('业务经理'),f_ask('库管',False),f_ask('公司领导')],[f_ask('物采'),f_ask('运维',False),f_ask('客户',False,lab='客户（guest）')],[ans_frame('数格'),ans_frame('进度'),ans_frame('表格')]])
    # 拍单据
    s1=f_ask('业务经理',lab='① 点输入框左侧「拍单据」')
    def sheet(lab,ops): return cell(lab,P(topb('问 AI')+'<div class=scrim2></div><div class=sheet3>'+''.join('<div class=op>%s%s<span class=u>%s</span></div>'%(ic(i,36,None,20),n,u) for i,n,u in ops)+'</div>'))
    s2=sheet('② 选拍哪种（业务经理）',[('doc','结算单','结算页'),('yen','销项发票','销项发票页')])
    s2b=sheet('② 物采',[('box','发货表','导入页'),('list','进项发票','发票页'),('doc','结算单','结算页')])
    s2c=sheet('② 库管',[('truck','出库资料','出库资料页')])
    s3=cell('③ 识别中（屏幕边缘彩光＋流动光晕）',P('<div class=hd3><span class=bk>‹</span><b>拍销项发票</b></div><div class=docv><div class=d>'+'<u></u>'*10+'</div><div class=glow></div></div><div style="text-align:center;font-size:15px;font-weight:600;margin-top:12px">识别中</div><div class=stop>取消</div>','' ,'<div class=edge></div>').replace('class="ph"','class="ph eg"'))
    def res(lite):
        return P('<div class=hd3><span class=bk>‹</span><b>识别结果</b></div><div class="g" style="margin:12px 16px 0;padding:4px 16px 8px"><div class=rt2><span class=a>项目</span><span class=b>AI 读法</span><span class=rv>规则值</span></div><div class=rw><span class=a>发票号</span><span class=b>FAKE_0042</span><span class=rv>FAKE_0042</span></div><div class=rw><span class=a>购方</span><span class=b>FAKE_华澳</span><span class=rv>FAKE_华澳</span></div><div class="rw bad"><span class=a>金额 <span class=src>出处 ›</span></span><span class=b>128,400.00</span><span class=rv>124,800.00</span></div><div class="rw bad"><span class=a>税率 <span class=src>出处 ›</span></span><span class=b>13%</span><span class=rv>9%</span></div><div class=rw><span class=a>开票日</span><span class=b>10-12</span><span class=rv>10-12</span></div></div><div class=pb><div class=s>重拍</div><div class=m>带进导入页</div></div>',lite)
    s4=cell('④ 识别结果（不一致格标黄）',res(False))
    s5=cell('⑤ 直达销项发票导入页',P('<div class=hd3><span class=bk>‹</span><b>销项发票导入</b></div><div class="g" style="margin:12px 16px 0;padding:4px 16px 8px"><div class=rw style="border:0"><span class=a>发票号</span><span class=b>FAKE_0042</span></div><div class=rw><span class=a>购方</span><span class=b>FAKE_华澳</span></div><div class="rw bad"><span class=a>金额</span><span class=b></span></div><div class="rw bad"><span class=a>税率</span><span class=b></span></div><div class=rw><span class=a>开票日</span><span class=b>10-12</span></div></div><div style="margin:12px 16px 0"><span style="display:inline-block;padding:4px 12px;border-radius:999px;background:rgba(255,255,255,.7);font-size:12px">已带入 3 项</span></div>'))
    s6=cell('⑥ .lite 识别结果',res(True))
    s4b=cell('④b 点「出处」看原图那一块',P('<div class=hd3><span class=bk>‹</span><b>识别结果</b></div><div class=scrim2></div><div class="sheet3 srcsheet"><div class=tt>金额 · 原图</div><div class=docv style="height:160px;margin:8px 0 0"><div class=d style="top:16px;bottom:16px"><u></u><u style="background:rgba(224,180,80,.5);height:16px"></u><u></u></div></div><div class=pb style="position:static;margin-top:16px"><div class=m>回到结果</div></div></div>'))
    out2('拍单据流程','拍单据流程（≈ 支付宝「拍资产」）','入口为输入框左侧大圆钮；选单据按岗位只出本岗；识别中边缘彩光＋流动光晕＋取消；不一致格留空标黄，点出处看原图',[[s1,s2,s2b],[s2c,s3,s4],[s4b,s5,s6]])
    # 历史会话
    def hi(q,t,c): return '<div class=hrow2>%s<div style="min-width:0"><div class=q>%s</div><div class=tm>%s</div></div></div>'%(ic(c,36,None,18),q,t)
    def lst(lite=False,dlg=False,swipe=False):
        a=hi('三级螺纹 25 还剩几吨','09:41','box')+hi('FAKE_华澳 这周能提哪些货','08:20','plan')
        if swipe: a='<div style="position:relative">'+hi('三级螺纹 25 还剩几吨','09:41','box')+'<span style="position:absolute;right:0;top:0;bottom:0;width:80px;background:#A8564F;color:#fff;display:flex;align-items:center;justify-content:center;font-size:14px;border-radius:0 20px 0 0">删除</span></div>'+hi('FAKE_华澳 这周能提哪些货','08:20','plan')
        b=hi('FAKE_恒基 还有几单没开票','昨天 16:20','yen')
        c=hi('本月毛利多少','10-08','chart')+hi('FAKE_批次 0905 入库差几吨','09-30','list')
        body='<div class=hd3><span class=bk>‹</span><b>历史记录</b></div><div class=gh2>今天</div><div class="g" style="margin:0 16px">%s</div><div class=gh2>昨天</div><div class="g" style="margin:0 16px">%s</div><div class=gh2>更早</div><div class="g" style="margin:0 16px">%s</div>'%(a,b,c)
        if dlg: body+='<div class=scrim2></div><div class=dg2><b>删除这条对话</b><div class=bs><div>取消</div><div class=x>删除</div></div></div>'
        return P(body,lite)
    h1=cell('① 入口：同一行「历史记录」＋「新对话」',P(topb('问 AI')+'<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 16px 0"><span class=hp2>历史记录</span><span class=hp2 style="background:none;box-shadow:none;color:#43464A;font-size:13px;padding:0">新对话</span></div><div class=ub>三级螺纹 25 还剩几吨</div><div class=hi style="align-items:flex-start;gap:8px">'+orb(32)+'<div class=bubA>三级螺纹 25 现存 86.400 吨。</div></div>'+inputb()+q4(QA['业务经理'])+'<div class=foot>内容由AI生成</div>'))
    h5=cell('⑤ 空状态',P('<div class=hd3><span class=bk>‹</span><b>历史记录</b></div><div style="display:flex;flex-direction:column;align-items:center;margin-top:160px;gap:16px">'+orb(72)+'<div style="font-size:15px;color:#5F6368">暂无历史对话</div></div>'))
    def old(kind,lite=False):
        if kind=='A':
            o='<div class="bubA old2" style="margin:12px 16px 0;max-width:260px"><div class=stamp2>昨天 16:20</div>FAKE_恒基 待开票 9 单。</div><div class=sepd2><span>今天 09:41</span></div><div class=ub>现在呢</div><div class=bubA style="margin:12px 16px 0">FAKE_恒基 待开票 8 单。</div>'
        else:
            o='<div class="bubA old2" style="margin:12px 16px 0;max-width:260px;position:relative">FAKE_恒基 待开票 9 单。<span class=ck></span></div><div class=ub>现在呢</div><div class=bubA style="margin:12px 16px 0">FAKE_恒基 待开票 8 单。</div>'
        return P('<div class=hd3><span class=bk>‹</span><b>历史记录</b></div><div class=ub>FAKE_恒基 还有几单没开票</div>'+o+inputb()+'<div class=foot>内容由AI生成</div>',lite)
    out2('历史会话','「问 AI」历史会话（视觉跟新版）','交互同上一版；旧回答标记 A／B 两版由审核发用户选',[[h1,cell('② 历史列表',lst()),cell('③ 左滑露出删除',lst(swipe=True))],[cell('④ 删除二次确认',lst(dlg=True)),h5,cell('⑥ 旧会话 A：时间戳＋日期分隔',old('A'))],[cell('⑦ 旧会话 B：时钟标记＋减淡',old('B')),cell('⑧ .lite 列表',lst(True)),cell('⑨ .lite 旧会话 A',old('A',True))]])
    out2('lite降级','.lite 降级帧','实底 #FAFAF8，无模糊无渐变阴影，只留 0.5px 细线；彩色改为单一浅灰；光球改纯灰圆',[[f_today('业务经理',True),f_mine('业务经理','业务经理',('待开票','12 单'),['待开票','我的计划'],open_='我的计划',lite=True),f_ask('业务经理',lite=True)]])
build()
