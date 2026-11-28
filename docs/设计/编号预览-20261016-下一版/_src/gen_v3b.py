# -*- coding: utf-8 -*-
# N15-v3 / N17-v2（审核返修）。只新增文件，旧文件不动。
import os,re
D=os.path.dirname(os.path.abspath(__file__))
exec(open(D+'/_n10base.py',encoding='utf-8').read())
from glib import rw
def _load(fn):
    s=open(D+'/'+fn,encoding='utf-8').read()
    s=re.sub(r"^exec\(open\(os\.path\.join.*\n","",s,flags=re.M)
    s=re.sub(r"^(n16\(\)|n13\(\); n14\(\); n15\(\))\s*$","",s,flags=re.M)
    exec(s,globals())
_load('gen_n13_15.py'); _load('gen_n16.py')
CSS=CSS+'''
.pt{margin:0 2px}.pt h4{font-size:13.5px;font-weight:600;margin:0 0 2px}.pt p{font-size:13px;line-height:1.7;color:#25272A}
.fb2{display:flex;gap:18px;margin:0 2px;font-size:11.5px;color:#5F6368}.fb2 span:first-child{margin-right:auto}
.ans .fw{margin:0 2px}

html.shot .an,html.shot .arc,html.shot .cg{--t:5s}
.seg4{display:flex;margin:6px 14px 0;background:rgba(70,76,82,.10);border-radius:12px;padding:3px}
.seg4 div{flex:1;text-align:center;font-size:13px;padding:6px 0;border-radius:10px;color:#43464A}
.seg4 div.on{background:rgba(255,255,255,.92);font-weight:600;box-shadow:inset 0 1px 0 #fff,0 2px 6px rgba(60,66,72,.10)}
.stps{display:flex;gap:6px;margin:8px 14px 0;flex-wrap:wrap}
.stp{font-size:10.5px;color:#5F6368;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.55);box-shadow:0 0 0 .5px rgba(120,108,92,.18)}
.stp.wn{color:#8A3A34}
.ttl2{font-size:28px;font-weight:700;letter-spacing:-.5px;padding:2px 20px 0}
.aen{display:flex;align-items:center;gap:8px;margin:6px 14px 0;height:40px;padding:0 14px;border-radius:20px;font-size:13px;font-weight:600;background:linear-gradient(180deg,rgba(255,255,255,.8),rgba(255,255,255,.5));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(120,108,92,.18)}
.aen .ai{width:26px;height:26px;border-radius:50%;overflow:hidden;background:rgba(255,255,255,.8);position:relative}.aen img{position:absolute;left:5px;top:2px;width:17px;height:23px}
.aen i{margin-left:auto;font-style:normal;color:#80848A}
.bgp .rw.vr .kp{font-size:11px;padding:3px 10px;border-radius:999px;background:rgba(255,255,255,.85);box-shadow:0 0 0 .5px rgba(120,108,92,.25);margin-right:10px}
.rw .s.red{color:#9A4E3E}.rw .b small{font-size:11px;font-weight:500;color:#5F6368;margin-left:2px}
.rw .gd{width:11px;height:11px;border-radius:50%;margin-right:9px;flex:none;background:radial-gradient(circle at 40% 35%,#E8D4A0,#A8883E 75%)}
.rw .gy{width:8px;height:8px;border-radius:50%;margin:0 9px 0 1px;flex:none;background:#8F8880}
.rw.sb2{padding-left:30px}
.bgp .g .rw{min-height:42px;font-size:14px}
.bgp .g .rw.hl{background:rgba(62,111,216,.1);margin:0 -14px;padding:0 14px}
/* 看板 */
.phd{display:flex;align-items:center;gap:8px;margin:6px 16px 0}.phd .lg{width:30px;height:30px;border-radius:9px;background:linear-gradient(#6B5A44,#4A3D2E);color:#F2E6CC;text-align:center;line-height:30px;font-weight:700}
.phd b{display:block;font-size:15px}.phd small{font-size:10.5px;color:#5F6368}.phd .bell{margin-left:auto;width:30px;height:30px;border-radius:50%;background:rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(120,108,92,.2)}
.glab{margin:14px 20px 0;font-size:13px;color:#5F6368;display:flex}.glab em{margin-left:auto;font-style:normal;font-size:11px}
.mrow{display:flex;margin:6px 14px 0}.mcl{flex:1;text-align:center}.mcl .n{font-size:24px;font-weight:700;font-variant-numeric:tabular-nums}.mcl .n small{font-size:11px;color:#5F6368;font-weight:500;margin-left:2px}.mcl .mk3{font-size:11px;color:#5F6368;margin-top:2px}
.mcl .dt{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:5px}
.pills{display:flex;gap:8px;margin:12px 14px 0}
.pill2{display:inline-flex;align-items:center;height:30px;padding:0 14px;border-radius:15px;font-size:12.5px;color:#43464A;background:linear-gradient(180deg,rgba(255,255,255,.85),rgba(255,255,255,.5));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(120,108,92,.2)}
.pill2 .pd{width:7px;height:7px;border-radius:50%;background:#B0883A;margin-right:7px}
.pill2.hl{box-shadow:inset 0 1px 0 #fff,0 0 0 2px rgba(62,111,216,.45)}
.kc2{margin:8px 12px 0;height:42px;border-radius:18px 18px 0 0;background:linear-gradient(180deg,rgba(255,255,255,.6),rgba(255,255,255,.3));border:1px solid rgba(255,255,255,.72);border-bottom:0}
/* AI 建议卡 */
.ah{display:flex;align-items:center;margin:12px 20px 0;font-size:13px;font-weight:600;color:#43464A}
.ah em{margin-left:auto;font-style:normal;font-weight:400;font-size:11.5px;color:#5F6368}
.rcd{position:relative;margin:8px 12px 0;padding:12px 14px 10px;border-radius:22px;
--tc:168,128,66;--td:122,92,42;overflow:hidden;
background:radial-gradient(120% 90% at 0% 0%,rgba(255,255,255,.55),rgba(255,255,255,0) 55%),radial-gradient(90% 120% at 100% 100%,rgba(var(--tc),.34),rgba(var(--tc),0) 70%),linear-gradient(160deg,rgba(var(--tc),.26),rgba(var(--tc),.10) 55%,rgba(255,255,255,.30));
border:1px solid rgba(255,255,255,.72);backdrop-filter:blur(26px) saturate(1.25);
box-shadow:inset 0 1px 0 #fff,inset 0 -16px 26px -16px rgba(var(--tc),.30),0 10px 26px rgba(var(--tc),.18)}
.rcd>*{position:relative;z-index:1}
.rcd::after{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:0;background:linear-gradient(105deg,rgba(255,255,255,0) 36%,rgba(255,255,255,.7) 50%,rgba(255,255,255,0) 64%);transform:translateX(-115%);animation:shn 7s linear infinite;animation-delay:calc(var(--sd,0s) - var(--ts,0s))}
@keyframes shn{0%{transform:translateX(-115%)}17%,100%{transform:translateX(115%)}}
.mk2{z-index:20;backdrop-filter:blur(10px) saturate(1.1)}.sh{z-index:21}
.cg{position:absolute;inset:-9px;border-radius:31px;pointer-events:none}
.cg .m{position:absolute;inset:0;border-radius:31px;overflow:hidden;padding:10px;-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
.cg .m.bl{filter:blur(9px);opacity:.55}
.cg .m.rg{padding:10px 10px;opacity:.9}
.cg .m.rg{-webkit-mask:none;mask:none;padding:0;background:none}
.cg .rn{position:absolute;inset:8.5px;border-radius:22.5px;padding:1.5px;overflow:hidden;-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
.cg .sp{position:absolute;left:50%;top:50%;width:700px;height:700px;margin:-350px 0 0 -350px;background:conic-gradient(from 0deg,#E8B04A,#F0589B 28%,#8B5CF6 52%,#3E7BF0 72%,#E8B04A);animation:spin 10s linear infinite;animation-delay:calc(-1*var(--t,0s))}
.rcd .tg{display:flex;align-items:center;gap:6px;font-size:11px;color:rgb(var(--td));font-weight:600}
.rcd .tg i{width:16px;height:16px;line-height:16px;text-align:center;border-radius:50%;background:radial-gradient(circle at 40% 35%,rgba(255,255,255,.7),rgba(var(--tc),.55));color:rgb(var(--td));font-style:normal;font-size:11px}
.rcd .tg .ait{margin-left:auto}
.rcd .cc{font-size:17px;font-weight:700;line-height:1.35;margin-top:5px;letter-spacing:-.2px}
.rcd .mn{display:flex;align-items:center;margin-top:8px;gap:12px}
.big .l{font-size:10.5px;color:#5F6368}.big .n{font-size:30px;font-weight:700;line-height:1.1;font-variant-numeric:tabular-nums}.big .n small{font-size:12px;font-weight:500;color:#5F6368;margin-left:2px}
.sbx{margin-left:auto;display:flex;flex-direction:column;gap:5px;min-width:84px}.sbx .l{font-size:10.5px;color:#5F6368}.sbx .n{font-size:15px;font-weight:600;font-variant-numeric:tabular-nums}
.rcd .ft{display:flex;align-items:center;margin-top:9px}.rcd .src{font-size:10.5px;color:#5F6368}
.gb{margin-left:auto;height:32px;padding:0 18px;border-radius:16px;font-size:13px;font-weight:600;color:#fff;display:inline-flex;align-items:center;background:linear-gradient(180deg,rgba(var(--td),.92),rgba(var(--td),.78));border:.5px solid rgba(255,255,255,.28);box-shadow:inset 0 1px 0 rgba(255,255,255,.38),0 4px 12px rgba(var(--td),.28);backdrop-filter:blur(10px)}
.ringw{position:relative;flex:none;width:72px;height:72px}.ringw svg{width:72px;height:72px}
.ringw .c{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:20px;font-weight:700;line-height:1}.ringw .c small{font-size:10px;font-weight:500;color:#5F6368;margin-top:2px}
.arc1{animation:ar1 .7s ease-out both;animation-delay:calc(.45s - var(--t,0s))}.arc2{animation:ar2 .6s ease-out both;animation-delay:calc(1.1s - var(--t,0s))}
@keyframes ar1{from{stroke-dasharray:0 251.3}}@keyframes ar2{from{stroke-dasharray:0 251.3}}
.pk{position:relative;z-index:2;margin:-12px 22px 0;height:50px;border-radius:0 0 20px 20px;padding:24px 14px 0;font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
background:linear-gradient(180deg,rgba(var(--tc),.24),rgba(255,255,255,.4));border:1px solid rgba(255,255,255,.75);border-top:0;backdrop-filter:blur(20px);box-shadow:inset 0 -1px 0 rgba(255,255,255,.6),0 8px 18px rgba(var(--tc),.14)}
.pk.p2{z-index:1;margin:-20px 36px 0;height:48px;padding-top:28px;opacity:.92}
.pk b{font-size:10.5px;color:rgb(var(--td));margin-right:6px}
.sw3{display:flex;gap:10px;overflow:hidden;padding:0 12px 6px;margin-top:2px}
.sw3 .rcd{margin:6px 0 0;width:300px;flex:none}
.dots{display:flex;gap:6px;justify-content:center;margin-top:6px}.dots i{width:6px;height:6px;border-radius:3px;background:rgba(95,99,104,.3)}.dots i.on{width:16px;background:rgba(95,99,104,.7)}
.con2{margin:10px 12px 0;padding:12px 14px;border-radius:18px;background:linear-gradient(180deg,rgba(255,255,255,.6),rgba(255,255,255,.3));border:1px solid rgba(255,255,255,.72);box-shadow:inset 0 1px 0 #fff,0 10px 28px rgba(60,66,72,.12);font-size:15px;font-weight:700;line-height:1.45}
.con2 .dn{color:#8A3A34}
.rcd.xl .cc{font-size:20px;margin-top:6px}
.rcd.xl .mn{margin-top:12px;gap:14px}.rcd.xl .ringw,.rcd.xl .ringw svg{width:96px;height:96px}.rcd.xl .ringw .c{font-size:28px}
.rcd.xl .big .n{font-size:36px}
.cbar{height:6px;border-radius:3px;background:rgba(95,99,104,.16);margin-top:8px;overflow:hidden}.cbar i{display:block;height:100%;width:17%;border-radius:3px;background:linear-gradient(90deg,#D4B070,#B8564D)}
.bl2{font-size:10.5px;color:#5F6368;margin-top:4px}
.sx2{display:flex;gap:16px;margin-top:10px;padding-top:9px;border-top:.5px solid rgba(60,66,72,.14)}.sx2 .l{font-size:10.5px;color:#5F6368}.sx2 .n{font-size:16px;font-weight:600;margin-top:1px;font-variant-numeric:tabular-nums}
.old{margin:8px 12px 0;padding:10px 14px;border-radius:18px;background:linear-gradient(180deg,#F6EBD0,#F1EDE4);border:1px solid rgba(255,255,255,.8)}
.old .t{font-size:14px;font-weight:600}.old .cs{display:flex;margin-top:6px}.old .cs div{flex:1;border-right:.5px solid rgba(60,66,72,.14);padding-left:6px}.old .cs div:last-child{border:0}.old .cs .l{font-size:11px;color:#5F6368}.old .cs .n{font-size:15px;font-weight:600;margin-top:2px}
.old .of{display:flex;align-items:center;margin-top:8px;font-size:10.5px;color:#5F6368}.old .of b{margin-left:auto;height:30px;padding:0 16px;line-height:30px;border-radius:15px;background:#555E69;color:#fff;font-size:13px}
.lite .aen,.lite .rcd,.lite .pk,.lite .con2,.lite .stp,.lite .pill2,.lite .seg4 div.on{background:#FAFAF8!important;backdrop-filter:none!important;box-shadow:none!important;border:.5px solid rgba(60,66,72,.22)!important}
.lite .rcd::after{display:none}.lite .rcd .tg i{background:rgba(var(--tc),.28)!important}
.xp{margin-left:auto;font-weight:500;font-size:11.5px;color:#43464A;padding:3px 10px;border-radius:999px;background:linear-gradient(180deg,rgba(255,255,255,.85),rgba(255,255,255,.5));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(120,108,92,.22)}
.ex{position:relative;animation:exp .26s cubic-bezier(.2,.9,.3,1) both;animation-delay:calc(var(--i)*.03s - var(--tx,0s));z-index:calc(10 - var(--i))}
@keyframes exp{from{transform:translateY(calc(var(--o)*-1)) scale(.95);opacity:.55}}
html.shot .ex{--tx:5s}
@media (prefers-reduced-motion:reduce){.ex{animation:none!important}}
.lite .ex{animation:none!important}.lite .xp{background:#FAFAF8!important;box-shadow:none!important;border:.5px solid rgba(60,66,72,.22)}
.hl3{display:inline-block;margin-left:6px;font-size:10.5px;color:#5F6368}
@media (prefers-reduced-motion:reduce){.rcd::after{animation:none!important}}.lite .gb{background:#43464A!important;box-shadow:none;backdrop-filter:none}
.lite .arc1,.lite .arc2,.lite .an,.lite .rcd::after{animation:none!important}
.lite .bgp .g .rw.hl{background:#EEF1F8}
.rb{position:absolute;z-index:8;bottom:34px;width:36px;height:36px;border-radius:50%;background:linear-gradient(180deg,rgba(255,255,255,.85),rgba(255,255,255,.52));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(120,108,92,.2),0 4px 12px rgba(60,66,72,.12);backdrop-filter:blur(16px);display:flex;align-items:center;justify-content:center}
.rb.hot{box-shadow:inset 0 1px 0 #fff,0 0 0 2px rgba(62,111,216,.5),0 4px 12px rgba(60,66,72,.12)}
.rb svg{width:18px;height:18px}
.ib.h2{left:98px}
.lite .rb{background:#FAF8F4!important;box-shadow:none!important;border:.5px solid #D9D5CC;backdrop-filter:none!important}
table.inv{border-collapse:collapse;font-size:12px;margin:0 0 20px;background:rgba(255,255,255,.55)}
table.inv th,table.inv td{border:.5px solid rgba(60,66,72,.2);padding:5px 10px;text-align:left;vertical-align:top}
table.inv th{background:rgba(60,66,72,.08)}
'''
# ---------- 通用小件
def seg4(on=2): return '<div class=seg4>'+''.join('<div%s>%s</div>'%(' class=on' if i==on else '',t) for i,t in enumerate(['本周','上周','本月','自选']))+'</div>'
def stps(): return '<div class=stps><span class=stp>截至 10-16 09:40</span><span class=stp>封存 v3</span><span class=stp>取数完整</span><span class=stp>比较 09-01～09-30</span></div>'
HEADIMG='<img src="data:image/png;base64,%s">'%HEAD
def aen(): return '<div class=aen><span class=ai>%s</span>山晋智能体建议<i>›</i></div>'%HEADIMG
def bgreport(hl):
    h=lambda k:' hl' if hl==k else ''
    rows=('<div class="rw%s"><span class=gd></span><div class=a>暂估没转实际价</div><div class=b>35.784<small>吨</small> ›</div></div>'%h('est')+
          '<div class="rw%s"><span class=gd></span><div class=a>结算没核</div><div class=b>4<small>批</small> ›</div></div>'%h('settle')+
          '<div class=rw><span class=gy></span><div class=a>卡在谁手里</div></div>'+
          ''.join('<div class="rw sb2"><div class=a>%s</div><div class=b>%s</div></div>'%x for x in [('库管','8'),('业务经理','50'),('物采','1')]))
    top=('<div class="rw vr%s"><div class=a>在库货值<div class="s red">较比较期 −44.5 万</div></div><span class=kp>口径</span><div class=b>81.7<small>万</small> ›</div></div>'%h('val')+
         '<div class=rw><div class=a>库龄 30 天以上</div><div class=b>›</div></div>'+cells(C('吨','39.122'),C('货值 万','12.6'),C('未计价吨','0.000'),cls='c3')+
         '<div class=rw><div class=a>未结清订单金额</div><div class=b>0.0<small>万</small></div></div>')
    return '<div class=bgp>'+g(top)+g(rows,'卡在哪','3 项')+'</div>'
def bgboard():
    m=lambda c,n,k,t:'<div class=mcl><div class=n>%s<small>吨</small></div><div class=mk3><span class=dt style="background:%s"></span>%s · %s 车</div></div>'%(n,c,k,t)
    return ('<div class=bgp><div class=kc2></div><div class=glab>10 月进出<em>2026 年</em></div><div class=mrow>'+m('#6C86C4','128.400','入库','5')+m('#A8483F','96.300','出库','4')+m('#B0883A','31.500','直发','2')+
            '</div><div class=pills><span class="pill2 hl"><span class=pd></span>未结算 7</span></div></div>')
ROWS=[('RK-1008-2','10-08','螺纹 25','12.300','3,820'),('RK-1008-1','10-08','螺纹 20','9.884','3,860'),('RK-1005-3','10-05','盘螺 8','5.600','4,010'),('RK-1003-1','10-03','螺纹 25','3.800','3,830'),('RK-0930-2','09-30','12×9','2.100','3,900'),('RK-0928-1','09-28','螺纹 22','1.400','3,850'),('RK-0926-4','09-26','螺纹 25','0.700','3,820')]
assert abs(sum(float(r[3]) for r in ROWS)-35.784)<1e-9
def est(n=7):
    h='<div class=th><span class=k1>单号</span><span class=k2>入库日</span><span class=k3>规格</span><span class=k4>吨</span><span class=k5>暂估价</span></div>'
    for r in ROWS[:n]: h+='<div class=tr><span class=k1>%s</span><span class=k2>%s</span><span class=k3>%s</span><span class=k4>%s</span><span class=k5>%s</span><span class=k6>›</span></div>'%r
    return h+'<div class=tr style="font-weight:600"><span class=k1>合计</span><span class=k4 style="margin-left:auto;width:auto">35.784</span><span class=k5 style="width:56px"></span><span class=k6></span></div>'
# ---------- N16-v2
def n16v2():
    sp=lambda n,a,b,c,k:'<div class=sp><div class=nm>%s</div>%s</div>'%(n,cells(C('在库',a),C('货值',b),C('较比较期',c,k),cls='c3'))
    f1=ph('经营报告',bgreport('est')+sheet('暂估入库 7 张',est()))
    f2=ph('经营报告',bgreport('settle')+sheet('结算没核 4 批',
        '<div class=th><span class=k1>批次</span><span class=k2>出库日</span><span class=k3>规格</span><span class=k4>吨</span><span class=k5>金额</span></div>'+
        ''.join('<div class=tr><span class=k1>%s</span><span class=k2>%s</span><span class=k3>%s</span><span class=k4>%s</span><span class=k5>%s</span><span class=k6>›</span></div>'%r for r in [('0905','10-12','螺纹 25','40.200','15.4 万'),('0922','10-13','螺纹 25','28.700','11.0 万'),('1008','10-14','盘螺 8','17.500','7.0 万'),('0930','10-15','12×9','9.000','3.5 万')]),
        foot='<span class=pl>去结算页处理</span>'))
    f3=ph('经营报告',bgreport('val')+sheet('在库货值',cells(C('在库','212.2 吨'),C('货值','81.7 万'),C('较比较期','−44.5 万','neg'),cls='c3')+
        sp('三级螺纹 25','140.0 吨','53.9 万','−28.4 万','neg')+sp('12×9','38.5 吨','14.9 万','−10.2 万','neg')+sp('盘螺 8','33.7 吨','12.9 万','−5.9 万','neg')))
    f4=ph('',bgboard()+sheet('未结算 7 单',
        '<div class=th><span class=k1>单号</span><span class=k2>日期</span><span class=k3>往来</span><span class=k4>吨</span></div>'+
        ''.join('<div class=tr><span class=k1>%s</span><span class=k2>%s</span><span class=k3>%s</span><span class=k4>%s</span><span class=k6>›</span></div>'%r for r in [('RK-1008-2','10-08','FAKE_华澳','40.200'),('RK-1008-1','10-08','FAKE_通达','22.500'),('RK-1005-3','10-05','FAKE_华澳','8.524'),('RK-1003-1','10-03','FAKE_北辰','12.000')])),back=False)
    f5=ph('AI 助手',bgai()+sheet('可用现金',cells(C('额度','500.0 万'),C('已用','312.4 万'),C('可用','187.6 万'),cls='c3')+
        '<div class=th style="margin-top:8px"><span class=k1 style="width:120px">批次</span><span class=k4 style="margin-left:auto">余额</span></div>'+
        ''.join('<div class=tr><span class=k1 style="width:120px">%s</span><span class=k4 style="margin-left:auto;width:auto">%s</span></div>'%r for r in [('0905 批','82.0 万'),('0922 批','61.5 万'),('1008 批','44.1 万')])))
    f6=ph('经营报告',bgreport('est')+sheet('暂估入库 7 张',est())).replace('<div class="dev ','<div class="dev tall ',1)
    f7=ph('经营报告',bgreport('est')+sheet('暂估入库 7 张',est()),lite=True)
    body=row(fr('1　「暂估没转实际价」点开：一单一行，合计 35.784 吨与页上一致',f1),fr('2　经营报告「结算没核」：列批次，底部一颗「去结算页处理」',f2),fr('3　「在库货值」：按规格数格，合计 212.2 吨、81.7 万、−44.5 万',f3),fr('4　看板「未结算」点开后（上滑到胶囊处；「待补磅单」09-19 已撤，不画）',f4))
    body+=row(fr('5　AI 页「出处 ›」可用现金：额度、已用、可用三格＋各批余额',f5),fr('6　上拉到最高：顶部留约 36 像素看得见原页，遮罩略深',f6),fr('7　.lite：实色加细线，无模糊，直接出现',f7))
    shot('N16-数字点开半屏-v2','N16-v2　点数字不跳页，弹液态玻璃半屏（背后页面照实机重画）','背后页面：标题「经营报告」，期间条本周／上周／本月／自选（上滑后不在视野），卡在哪里「暂估没转实际价 35.784 吨」；半屏上滑 0.32 秒带弹性回弹，下拉或点遮罩关闭；减弱动态效果与 .lite 直接出现',body,4,2)
# ---------- N15-v2
def n15v3():
    clock='<svg viewBox="0 0 24 24" fill="none" stroke="#464C52" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>'
    ghost='<svg viewBox="0 0 24 24" fill="none" stroke="#464C52" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V11a7 7 0 0 1 14 0v10l-3-2-2 2-2-2-2 2-2-2z"/><circle cx="9.5" cy="11" r=".6" fill="#464C52"/><circle cx="14.5" cy="11" r=".6" fill="#464C52"/></svg>'
    def home(lite=False):
        w=welcome(rig(False,sm=True),''.join(card(i+1,c) for i,c in enumerate(CARDS)),3,3).replace('<div class=ib>','<div class="ib h2">')
        w+='<div class=rb style="left:14px">%s</div><div class="rb hot" style="left:56px">%s</div>'%(ghost,clock)
        return ph('AI 助手',w,lite=lite)
    entry=home()
    lst=ph('历史会话',hlist()); swp=ph('历史会话',hlist(('今天',0)))
    cf=ph('历史会话',hlist(('今天',0))+'<div class=scr></div><div class=cf><div class=ct>删除这条会话？</div><div class=cs>三级螺纹 25 还剩几吨<br>删除后不能恢复</div><div class=cb2><div>取消</div><div class=rd>删除</div></div></div>')
    emp=ph('历史会话','<div class=none style="margin-top:120px">还没有聊过</div><div style="text-align:center;margin-top:12px"><span class=hbtn>去问一个</span></div>')
    def stock3():
        h='<div class=ans><div class=cb>三级螺纹 25 在库 86.400 吨</div><div class=oc><p>共 3 个批次，库龄最长 41 天。</p><div class=lk><a>看库存 ›</a><a>看批次 ›</a></div>'+cells(C('在库','86.400 吨'),C('已占用','25.000 吨'),C('可用','61.400 吨'),cls='c3')+'<div class=ftl><span>查了：库存表、计划单　数据截至 10-16 09:40</span></div></div>'
        h+='<div class=pt><h4>按批次</h4><p>0905 批 40.200 吨，库龄 41 天。<br>0922 批 28.700 吨，库龄 24 天。<br>1008 批 17.500 吨，库龄 8 天。</p></div>'
        h+='<div class=pt><h4>占用情况</h4><p>2 张计划单占用，均待提货。</p></div>'
        h+='<div class=fb2><span>出处 ▾</span><span>有用</span><span>没用</span></div><div class=fw><span>看批次明细</span><span>三级螺纹 18 呢</span><span>去提计划</span></div></div>'
        return h
    oldq=lambda lite:ph('三级螺纹 25 还剩几吨','<div class=um>三级螺纹 25 还剩几吨</div>'+stock3()+'<div class=ib style="color:#80848A">继续问…<s>↑</s></div>',lite=lite)
    body=row(fr('a　入口：输入栏左侧、无痕键旁加一颗同尺寸时钟键（蓝圈）；首屏其余不动，对话态同位',entry),fr('b　列表：按今天、昨天、更早分组，行内粗标题＋两行以内结论',lst),fr('c　左滑：行左移露出「删除」',swp),fr('d　二次确认：底部半屏，取消／删除',cf))
    body+=row(fr('e　空态',emp),fr('f　打开旧会话：结论气泡、总答卡照旧；分块不包卡，粗体小标题＋正文，末尾「出处 ▾　有用　没用」再接追问胶囊',oldq(False)),fr('g　.lite 列表',ph('历史会话',hlist(),lite=True)),fr('h　.lite 旧会话（同 f 排版）',oldq(True)))
    shot('N15-历史会话-v3','N15-v3　历史会话（入口在现有输入栏；旧会话回答不包卡）','入口位置照 pages/aiask 现有首屏：输入栏左侧本来只有一颗无痕键，旁边加一颗；欢迎态与对话态共用 inbar 模板；其余帧同 N15',body,4,2)
# ---------- N17
def ring(thr=20,idle=41,mx=60,size=''):
    C_=251.3; a1=C_*thr/mx; a2=C_*(idle-thr)/mx
    tx=''
    return ('<div class=ringw><svg viewBox="0 0 100 100" fill="none" stroke-linecap="round"><circle cx="50" cy="50" r="40" stroke="rgba(95,99,104,.16)" stroke-width="9"/>'
      '<g transform="rotate(-90 50 50)"><circle class=arc1 cx="50" cy="50" r="40" stroke="#D4B070" stroke-width="9" stroke-dasharray="%.1f 251.3"/>'
      '<circle class=arc2 cx="50" cy="50" r="40" stroke="#B8564D" stroke-width="9" stroke-dasharray="%.1f 251.3" stroke-dashoffset="-%.1f"/></g>'
      '<line x1="50" y1="3" x2="50" y2="16" stroke="#43464A" stroke-width="2.2" transform="rotate(%.1f 50 50)"/></svg><div class=c>%d<small>天</small></div></div>')%(a1,a2,a1,360*thr/mx,idle)
def glow(t): return ''
AI_=AIT
TN={'亏损':('176,108,84','138,70,52'),'滞销':('168,128,66','122,92,42'),'价差':('160,98,112','128,66,82'),'趋势':('88,118,160','62,86,128'),'研判':('100,128,108','64,88,72')}
def rcd(tag,cc,big,subs,src,btn,t=0,viz='',d=0,xl=False,extra=''):
    lbl,num,unit=big
    sb=''.join('<div><div class=l>%s</div><div class=n>%s</div></div>'%s for s in subs)
    return ('<div class="rcd an%s" style="--d:%.2fs;--tc:%s;--td:%s">%s<div class=tg><i>!</i>%s%s</div><div class=cc>%s</div><div class=mn><div class=big><div class=l>%s</div><div class=n>%s<small>%s</small></div></div>%s<div class=sbx>%s</div></div>%s<div class=ft><span class=src>出处 › %s</span><span class=gb>%s</span></div></div>'
            %(' xl' if xl else '',d,TN[tag][0],TN[tag][1],glow(t),tag,AI_,cc,lbl,num,unit,viz,sb,extra,src,btn))
R1=lambda **k:rcd('滞销','Φ14×9000 已 41 天没出过一吨',('占库存资金','13.9','万'),[('在库','36.4 吨'),('超门槛','21 天')],'出库单','看测算',viz=ring(),**k)
R2=lambda **k:rcd('价差','三级螺纹 25 报价比成本低 60 元/吨',('每吨少赚','60','元'),[('报价','3,780'),('成本','3,840')],'价格库、先进先出','看测算',**k)
R3=lambda **k:rcd('趋势','12×9 毛利连续 3 周下滑',('本周毛利','62','元/吨'),[('上周','95'),('4 周前','143')],'周报 8 周走势','看走势',**k)
R4=lambda **k:rcd('研判','本月毛利下滑主因是 12×9 压价',('比上月','−12.6','万'),[('12×9 毛利','62 元/吨'),('占降幅','71%')],'周报结论','看研判',**k)
R5=lambda **k:rcd('亏损','三级螺纹 25 浮亏 1.2 万',('浮亏','1.2','万'),[('在库','86.4 吨'),('库龄档','31～60 天')],'亏损风险规格','看规格',**k)
def exl(cs,t=None,i0=0):
    os_=[0,130,235,340,445]
    o=''
    for k,c in enumerate(cs):
        st='--i:%d;--o:%d'%(k,os_[k+i0]) + (';--tx:%ss'%t if t is not None else '')
        o+='<div class=ex style="%s">%s</div>'%(st,c)
    return o
XP=lambda t:'<span class=xp>%s</span>'%t
def expA(lite=False,t=None):
    cs=[R1(t=1.4,d=.2),R2(t=3.2,d=.4),R4(t=5,d=.5),R3(t=5,d=.6)]
    inner='<div class=ah>AI 建议%s%s</div>'%(AIT,XP('收起 ⌃'))+exl(cs,t)
    return top_page_s(inner,lite)
def expB(lite=False):
    cs=[R3(t=5,d=.6),R5(t=5,d=.7)]
    inner='<div class=ah>AI 建议%s%s</div>'%(AIT,XP('收起 ⌃'))+exl(cs,None,3)+CON2
    return top_page_s(inner,lite)
def top_page_s(inner,lite=False):
    return ph('经营报告',inner,lite=lite)
def top_page(inner,lite=False,over=''):
    return ph('经营报告',aen()+'<div class=ttl2>经营报告</div>'+seg4()+stps()+inner+over,lite=lite)
CON='<div class=con2>本月毛利比上月低 <span class=dn>12.6 万</span>，主要是 12×9 压价出货</div>'
CON2='<div class=con2>本月毛利比上月低 <span class=dn>12.6 万</span>，主要是 12×9 压价出货</div>'
def stackA(lite=False):
    inner=('<div class=ah>AI 建议%s%s</div>'%(AIT,XP('1 / 5　展开 ⌄'))+R1(t=1.4,d=.2)+
      '<div class="pk an" style="--d:.45s;--tc:160,98,112;--td:128,66,82"><b>价差</b>三级螺纹 25 报价比成本低 60 元/吨</div><div class="pk p2 an" style="--d:.65s;--tc:100,128,108;--td:64,88,72"><b>研判</b>本月毛利下滑主因是 12×9 压价</div>'+CON2)
    return top_page(inner,lite)
def detail():
    ex=('<div class=cbar><i></i></div><div class=bl2>占在库货值 81.7 万的 17%</div>')
    c=('<div class="rcd xl an" style="--d:.2s">%s<div class=tg><i>!</i>滞销%s</div><div class=cc>Φ14×9000 已 41 天没出过一吨</div>'
       '<div class=mn>%s<div style="flex:1"><div class=big><div class=l>占库存资金</div><div class=n>13.9<small>万</small></div></div>%s</div></div>'
       '<div class=sx2><div><div class=l>在库</div><div class=n>36.4 吨</div></div><div><div class=l>门槛</div><div class=n>20 天</div></div><div><div class=l>超门槛</div><div class=n>21 天</div></div></div>'
       '<div class=ft><span class=src>出处 ›</span><span class=gb>看测算</span></div></div>')%(glow(1.4),AIT,ring(),ex)
    return top_page('<div class=ah>AI 建议%s%s</div>'%(AIT,XP('1 / 5　展开 ⌄'))+c+CON2)
def oldframe():
    o=('<div class=old><div class=t>Φ14×9000 已 41 天没出过一吨</div><div class=cs><div><div class=l>没出货</div><div class=n style="color:#7A6540">41 天</div></div><div><div class=l>在库</div><div class=n>36.4 吨</div></div><div><div class=l>占库存资金</div><div class=n>1.1 万</div></div><div><div class=l>门槛</div><div class=n>20 天</div></div></div>'
       '<div class=of><span>出处 › 出库单 最近一笔 暂不可用</span><b>看测算</b></div></div>')
    return ph('经营报告','<div class=bgp>'+g(cells(C('规格','Φ14×9000'),C('连续没出货','41 天'),C('在库','36.4 吨'),cls='c3'),'滞销规格')+'</div>'+o)
def sheet3(lite=False):
    body=(cells(C('占库存资金','13.9 万'),C('每天占用','16.4 元'),C('累计约','672 元'),cls='c3')+
          '<div class=sec style="margin-top:8px">价格对照</div>'+rw('挂牌价','3,860 元/吨')+rw('在库成本（先进先出）','3,810 元/吨')+rw('挂牌高于成本','50 元/吨','pos'))
    return top_page('<div class=ah>AI 建议%s%s</div>'%(AIT,XP('1 / 5　展开 ⌄'))+R1(t=1.4)+'<div class="pk" style="--tc:160,98,112;--td:128,66,82"><b>价差</b>三级螺纹 25 报价比成本低 60 元/吨</div><div class="pk p2" style="--tc:100,128,108;--td:64,88,72"><b>研判</b>本月毛利下滑主因是 12×9 压价</div>'+CON2,lite=lite,over=sheet('Φ14×9000 的测算',body,foot='<span class=pl>去优先级页</span>',h=372))
def after():
    g_=g(cells(C('规格','Φ14×9000'),C('连续没出货','41 天'),C('在库','36.4 吨'),cls='c3'),'滞销规格')
    rk=g('<div class=rw><div class=a><b style="margin-right:6px">1</b>三级螺纹 25</div><div class=b>›</div></div>'+cells(C('在库 吨','86.400'),C('库龄档','31～60 天'),C('浮亏 元','12,300','neg'),cls='c3'),'亏损风险规格 · 按最该处理排')
    rows=('<div class=rw><span class=gd></span><div class=a>暂估没转实际价</div><div class=b>35.784<small>吨</small> ›</div></div><div class=rw><span class=gy></span><div class=a>卡在谁手里</div></div>')
    return ph('经营报告','<div class=bgp>'+CON2.replace('class=con2','class=con2 style="margin:8px 0 0"')+g(rows,'卡在哪','2 项')+g_+rk+'</div>')
def inv():
    rows=[('山晋智能体建议入口行 ai-entry','页顶第 1 块','老板','不动（已在最顶）'),
          ('AI 研判一行 ai.line（aiOpen）','本期结论卡内第 3 行','有 AI 研判的岗位','并入 AI 建议区（叠放第 3 层，图 1A、4）；结论卡内不再留此行'),
          ('v.alerts 数据告警条','四个数格下方','全部','留原位（是数据口径提示，不是推荐）'),
          ('待我确认的亏损单 lossN','出账稿之后','领导','留原位（是待办）'),
          ('G05／G09 标题＋数格＋remind-strip（onSpreadAct「看测算」）','出账稿与亏损风险规格之间','老板、运维','strip 移进 AI 建议；标题和数格留'),
          ('亏损风险规格列表（展开「卖还是压」、去提计划、问 AI）','G05 之后','老板、运维','留原位（是数据列表，按钮是操作）'),
          ('G17 滞销规格 三格＋ sl.hit 琥珀卡（看测算）','亏损风险规格之后','老板、运维','三格留；琥珀卡移进 AI 建议并重做'),
          ('盈亏注意点 rk.items（结论、建议、出处）','G17 之后','老板、运维','整块移进 AI 建议（空了不留标题）'),
          ('G22～G29 rt.secs 的 item.alert 琥珀卡','页面靠下','按岗位','alert 移进 AI 建议；节内数格、数据行留')]
    return '<table class=inv><tr><th>块</th><th>现在在页面里的位置</th><th>谁看到</th><th>处理</th></tr>'+''.join('<tr>%s</tr>'%''.join('<td>%s</td>'%c for c in r) for r in rows)+'</table>'
def shot2(name,title,meta,body,n,rows,extra=330):
    p=os.path.join(OUT,name+'.html'); open(p,'w',encoding='utf-8').write(page(title,meta,body))
    subprocess.run([CH,'--headless=new','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=2','--window-size=%d,%d'%(W(n),H(rows)+extra),'--screenshot='+os.path.join(OUT,name+'.png'),'file://'+p+'#shot'],check=True,capture_output=True)
def n17():
    body=inv()+row(fr('0　现状（照实机截图）：卡埋在滞销规格下，四格一样大，出处「最近一笔 暂不可用」',oldframe()),
        fr('1A　收起态（每次进页面的默认）：叠 3 层；点叠放区或点右上「展开 ⌄」展开（数为示意）',stackA()),
        fr('1A-过渡　展开中约 0.35 秒（此帧 0.09 秒）：像钱包一样，后面的卡从第一张后面依次滑出，间隔 0.03 秒',top_page_s('<div class=ah>AI 建议%s%s</div>'%(AIT,XP('收起 ⌃'))+exl([R1(t=1.4,d=.2),R2(t=3.2,d=.4),R4(t=5,d=.5),R3(t=5,d=.6)],.09))),
        fr('1A-展开态（上，第 1～3 张）：5 张竖排，每张完整，右上「收起 ⌃」；各类各染一色（数为示意）',expA()))
    body+=row(fr('1A-展开态（下滑到底）：第 4、5 张，之后接本期结论',expB()),
        fr('2　「看测算」卡重做：主数＋副数分层，圆环＝天数对门槛 20 天，细条＝占在库货值 17%（数为示意）',detail()),
        fr('3　点「看测算」：背后页面整体模糊，液态玻璃半屏完整露出，不跳页（数为示意）',sheet3()),
        fr('4　旧块搬走后：本期结论卡不再有 AI 研判行，滞销规格只留三格，无琥珀卡，无「盈亏注意点」空标题',after()))
    body+=row(fr('5　.lite 收起：实色细线，无光扫无模糊；点「展开 ⌄」直接切换，不做动画',stackA(True)),
        fr('6　.lite 展开：同样直接切换，点「收起 ⌃」直接回',expA(True)))
    shot2('N17-经营报告AI建议置顶-v3','N17-v3　经营报告：AI 推荐置顶，可展开、收起','收起态默认，展开状态不跨页记住，每次进页面都是收起；展开约 0.35 秒（后面的卡依次从第一张后面滑出），收起反向；减弱动态效果与 .lite 点击后直接切换，不做动画；其余同 v2',body,4,3)
n17()
