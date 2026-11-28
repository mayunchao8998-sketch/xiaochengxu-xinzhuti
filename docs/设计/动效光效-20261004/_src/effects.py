# -*- coding: utf-8 -*-
import gen
from gen import *
D='animation-delay:calc(var(--d,0s) + var(--s,0s));animation-fill-mode:both'
gen.EXTRA='''
.sw{position:absolute;top:0;bottom:0;left:0;width:55%;z-index:2;pointer-events:none;background:linear-gradient(100deg,rgba(255,255,255,0) 0,rgba(255,255,255,.62) 50%,rgba(255,255,255,0) 100%);transform:translateX(-140%) skewX(-18deg)}
.go .e1 .sw{animation:sweep 900ms @E;@D}
.go .e1{animation:press1 900ms @E;@D}
@keyframes sweep{from{transform:translateX(-140%) skewX(-18deg)}to{transform:translateX(300%) skewX(-18deg)}}
@keyframes press1{0%{transform:scale(1)}12%{transform:scale(.965)}34%{transform:scale(1.012)}52%,100%{transform:scale(1)}}
.hlp{position:absolute;inset:0;z-index:2;pointer-events:none;border-radius:inherit;opacity:0;background:radial-gradient(60% 140% at 50% 30%,rgba(255,255,255,.75),rgba(255,255,255,0) 70%)}
.go .e2{animation:bounce 520ms @S;@D}
.go .e2 .hlp{animation:hl2 520ms @E;@D}
@keyframes bounce{0%{transform:scale(1)}18%{transform:scale(.95)}60%{transform:scale(1.025)}100%{transform:scale(1)}}
@keyframes hl2{0%{opacity:0}18%{opacity:.8}100%{opacity:0}}
.e3 .dot,.e3 .dot::after{animation:none!important}.e3 .dot::after{display:none}
.nd{position:relative;display:inline-flex;width:8px;height:8px;margin-right:8px;vertical-align:1px}
.nd .dot{margin:0}
.hlo{position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:radial-gradient(circle,var(--gl) 0,rgba(255,255,255,0) 66%);opacity:.45;transform:scale(.85)}
.rg{position:absolute;left:50%;top:50%;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;border:1.5px solid var(--gl);opacity:0;transform:scale(.6)}
.go .e3 .hlo{animation:halo 2.4s ease-in-out infinite;@D}
.go .e3 .rg{animation:ring 2.4s @E infinite;@D}
.go .e3 .rg.r2{--s:-1.2s}
.go .e3 .bd{animation:bdb 2.4s ease-in-out infinite;@D}
.bd{position:relative;display:inline-block}
.bdh{position:absolute;left:50%;top:50%;width:44px;height:30px;margin:-15px 0 0 -22px;border-radius:50%;background:radial-gradient(closest-side,rgba(176,88,72,.6),rgba(176,88,72,0));opacity:.25}
.go .e3 .bdh{animation:halo 2.4s ease-in-out infinite;@D}
@keyframes halo{0%,100%{opacity:.35;transform:scale(.85)}50%{opacity:1;transform:scale(1.35)}}
@keyframes ring{0%{opacity:.85;transform:scale(.6)}80%,100%{opacity:0;transform:scale(2.6)}}
@keyframes bdb{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}
.e3 .ln3,.e3n .ln3{display:flex;align-items:center;min-height:46px;padding:0 16px;font-size:15px;font-weight:600;color:var(--ink)}.e3n .ln3+.ln3,.e3 .ln3+.ln3{border-top:1px solid var(--line)}.e3n .ln3 .mb,.e3 .ln3 .bd{margin-left:auto}
.go .e4 .li{animation:rise 440ms @E;animation-delay:calc(var(--d,0s) + var(--i)*70ms);animation-fill-mode:both}
@keyframes rise{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:translateY(0)}}
.e4 .li{display:flex;align-items:center;padding:0 16px;height:50px;margin-bottom:9px;font-size:15px;font-weight:600;gap:8px}.e4 .li b{margin-left:auto;font-variant-numeric:tabular-nums}
.dg{display:inline-block;height:1.25em;line-height:1.25em;overflow:hidden;vertical-align:top}
.dg .st{display:block;transform:translateY(calc(var(--t)*-1.25em))}
.dg .st i{display:block;font-style:normal;height:1.25em}
.go .e5 .dg.ch .st{animation:roll 760ms @E;animation-delay:calc(var(--d,0s) + var(--k)*70ms);animation-fill-mode:both}
@keyframes roll{from{transform:translateY(calc(var(--f)*-1.25em))}to{transform:translateY(calc(var(--t)*-1.25em))}}
.e5 .nbig{font-size:30px;font-weight:700;color:var(--ink);line-height:1.25;white-space:nowrap}.e5 .nbig u{text-decoration:none;font-size:13px;font-weight:600;color:var(--ink3);margin-left:3px}
.e6w{position:relative;height:72px}
.e6w .ly{position:absolute;inset:0;border-radius:20px;display:flex;align-items:center;gap:10px;padding:0 16px;font-size:16px;font-weight:600;color:var(--ink)}
.e6w .ly small{display:block;font-size:12px;color:var(--ink3);font-weight:500;margin-top:1px}
.e6w .band{position:absolute;inset:0;border-radius:20px;overflow:hidden;pointer-events:none;z-index:3}
.e6w .band i{position:absolute;top:0;bottom:0;left:0;width:50%;background:linear-gradient(100deg,rgba(255,255,255,0),rgba(255,255,255,.7),rgba(255,255,255,0));transform:translateX(-140%) skewX(-18deg)}
.e6w .ck{display:inline-flex;width:24px;height:24px;border-radius:12px;align-items:center;justify-content:center;background:radial-gradient(circle at 34% 28%,#CFE3D6,#4F7360);color:#fff;font-size:14px;font-weight:700;box-shadow:inset 0 1px 0 rgba(255,255,255,.7),0 0 10px rgba(111,140,123,.55)}
.go .e6w .a{animation:fa 900ms ease-in-out;@D}
.go .e6w .b{animation:fb 900ms ease-in-out;@D}
.go .e6w .band i{animation:sweep6 900ms @E;@D}
.go .e6w .ck{animation:pop 900ms @S;@D}
@keyframes fa{0%,12%{opacity:1}58%,100%{opacity:0}}
@keyframes fb{0%,12%{opacity:0}58%,100%{opacity:1}}
@keyframes sweep6{0%,8%{transform:translateX(-140%) skewX(-18deg)}75%,100%{transform:translateX(300%) skewX(-18deg)}}
@keyframes pop{0%,36%{transform:scale(.3);opacity:0}62%{transform:scale(1.25);opacity:1}82%{transform:scale(.95)}100%{transform:scale(1);opacity:1}}
.e7 .mk7{position:absolute;inset:0;z-index:40;background:rgba(36,40,44,.30);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
.go .e7 .mk7{animation:fadein 460ms @E;@D}
.go .e7 .sheet{animation:up 460ms cubic-bezier(.25,.9,.3,1);@D}
@keyframes fadein{from{opacity:0}to{opacity:1}}
@keyframes up{0%{transform:translateY(100%)}72%{transform:translateY(-7px)}100%{transform:translateY(0)}}
.e7 .sheet{height:150px}.e7 .sh-hd{height:46px;font-size:15px}
.e7 .back{padding:16px}
.wal8{position:relative;height:225px}
.wal8 .wc{position:absolute;left:0;right:0;height:70px;padding:11px 16px;transform:none}
.wal8 .wc .b{margin-top:4px;font-size:12px}.wal8 .wc .b b{font-size:18px}
.wal8 .wc:nth-child(1){top:0;z-index:3}.wal8 .wc:nth-child(2){top:77px;z-index:2}.wal8 .wc:nth-child(3){top:154px;z-index:1}
.go .wal8 .wc{animation:unstack 520ms @S;animation-delay:calc(var(--d,0s) + var(--i)*40ms);animation-fill-mode:both}
@keyframes unstack{from{transform:translateY(calc(var(--o)*-1px)) scale(var(--sc))}to{transform:translateY(0) scale(1)}}
.shine{position:absolute;top:0;bottom:0;left:0;width:42%;z-index:2;pointer-events:none;background:linear-gradient(105deg,rgba(255,255,255,0),rgba(255,255,255,.42),rgba(255,255,255,0));transform:translateX(-130%) skewX(-16deg)}
.go .e9 .shine{animation:shine 6s ease-in-out 3;animation-delay:var(--d,0s);animation-fill-mode:both}
@keyframes shine{0%{transform:translateX(-130%) skewX(-16deg)}42%,100%{transform:translateX(330%) skewX(-16deg)}}
.e9 .big{font-size:34px;font-weight:700;line-height:1.1;margin-top:10px}.e9 .big u{text-decoration:none;font-size:14px;margin-left:4px;color:rgba(255,255,255,.82)}
.e10 .tab{left:0;right:0;bottom:auto;top:14px;position:absolute}
.e10 .tab div.pill{position:absolute;flex:none;left:4px;top:4px;bottom:4px;width:calc((100% - 8px)/4);z-index:0;transform:translateX(200%)}
.e10 .tab div:not(.pill){z-index:1}
.go .e10 .pill{animation:slide 420ms @S;@D}
@keyframes slide{0%{transform:translateX(0) scaleX(1)}38%{transform:translateX(110%) scaleX(1.2)}100%{transform:translateX(200%) scaleX(1)}}
.live .dot,.live .dot::after{animation-play-state:running!important}
'''
gen.EXTRA=gen.EXTRA.replace('@E',EASE).replace('@S',SPR).replace('@D',D)
from common import mk
# ---------- makes ----------
def e1(): return '<div style="display:flex;flex-direction:column;gap:16px;margin-top:6px"><div class="btn e1" style="width:100%">提交<i class="sw"></i></div><div class="btn line" style="width:100%">取消</div></div>'
def e2():
    return ('<div style="display:flex;flex-direction:column;gap:14px;margin-top:4px"><div class="btn line e2" style="width:100%">选择规格<i class="hlp"></i></div>'
     '<div class="grp e2" style="height:50px"><div class="row" style="height:50px;min-height:50px"><span class="k">客户</span><span class="v">晋城分公司</span><span class="a">›</span></div><i class="hlp"></i></div></div>')
def e3_now():
    r=lambda c,t,b:'<div class="ln3"><span class="nd"><span class="dot %s"></span></span>%s%s</div>'%(c,t,b)
    return '<div class="pad e3n"><div class="grp" style="margin-top:2px">%s%s</div></div>'%(r('d-w','待核数量','<span class="mb" style="margin-left:auto;font-size:11px;min-width:20px;height:18px;line-height:18px;border-radius:9px;text-align:center;padding:0 6px">3</span>'),r('d-e','失败待处理','<span class="mb" style="margin-left:auto;font-size:11px;min-width:20px;height:18px;line-height:18px;border-radius:9px;text-align:center;padding:0 6px">2</span>'))
def e3():
    r=lambda c,t,n:'<div class="ln3"><span class="nd"><b class="hlo"></b><b class="rg"></b><b class="rg r2"></b><span class="dot %s"></span></span>%s<span class="bd"><i class="bdh"></i><span class="mb" style="font-size:11px;min-width:20px;height:18px;line-height:18px;border-radius:9px;text-align:center;padding:0 6px;display:inline-block;position:relative">%s</span></span></div>'%(c,t,n)
    return '<div class="e3"><div class="grp" style="margin-top:2px">%s%s</div></div>'%(r('d-w','待核数量',3),r('d-e','失败待处理',2))
def e4(): 
    rows=[('待核数量','3 件'),('正在跟进','12 单'),('已关闭','47 单')]
    return '<div class="e4" style="margin-top:2px">%s</div>'%''.join('<div class="card2 nb li" style="--i:%d">%s<b>%s</b></div>'%(i,t,n) for i,(t,n) in enumerate(rows))
def e4_now(): return '<div class="pad">'+e4().replace('class="e4"','class="e4n"')+'</div>'
def _digits(old,new,k0=0):
    out='';idx=0
    for i,(o,n) in enumerate(zip(old,new)):
        if not n.isdigit(): out+=n;continue
        ch=(o!=n)
        out+='<span class="dg%s" style="--t:%s;--f:%s;--k:%d"><span class="st">%s</span></span>'%(' ch' if ch else '',n,o,len(new)-i,''.join('<i>%d</i>'%j for j in range(10)))
    return out
def e5():
    return ('<div class="e5"><div class="card2 nb" style="padding:12px 14px;margin-top:4px"><div class="nq" style="--c:2"><div><small>吨数</small><div class="nbig">%s<u>吨</u></div></div><div><small>件数</small><div class="nbig">%s<u>件</u></div></div></div></div></div>'%(_digits('12.000','17.460'),_digits('48','52')))
def e5_now(): return '<div class="pad"><div class="e5"><div class="card2 nb" style="padding:12px 14px;margin-top:4px"><div class="nq" style="--c:2"><div><small>吨数</small><div class="nbig" style="">17.460<u>吨</u></div></div><div><small>件数</small><div class="nbig">52<u>件</u></div></div></div></div></div></div>'
def e6():
    return ('<div class="e6w" style="margin-top:6px"><div class="ly b gi"><span class="ck">✓</span><div>已同意<small>领导 王某某 10-04 10:05</small></div></div>'
            '<div class="ly a gw"><span class="dot d-w"></span><div>待审批<small>提议人 张某某</small></div></div><div class="band"><i></i></div></div>')
def e6_now(): return '<div class="pad"><div class="e6w" style="margin-top:6px"><div class="ly gi"><span class="ck">✓</span><div>已同意<small>领导 王某某 10-04 10:05</small></div></div></div></div>'
def e7(sh=True):
    return ('<div class="e7"><div class="back"><div style="font-size:22px;font-weight:700;margin:2px 0 10px">寄存出库单</div><div class="grp"><div class="row"><span class="k">车牌</span><span class="v">晋H·67890</span></div><div class="row"><span class="k">吨数</span><span class="v">12.000</span></div></div></div>'
            '<div class="mk7"></div><div class="sheet"><div class="sh-hd">补核数量<i>✕</i></div><div style="padding:12px 16px"><div class="btn" style="width:100%;height:44px">提交</div></div></div></div>')
def e7_now(): return e7().replace('backdrop-filter:blur(8px)','').replace('class="mk7"','class="mk7" style="backdrop-filter:none;-webkit-backdrop-filter:none;background:rgba(36,40,44,.36)"')
def e8():
    cs=[('e','待我决定','3','待审批 张某某','e'),('w','正在跟进','12','报价待回','w'),('n','观察机会','5','价格观察','n')]
    o=[(0,1),(60,.95),(120,.9)]
    return '<div class="wal8" style="margin-top:2px">%s</div>'%''.join('<div class="wc %s" style="--i:%d;--o:%d;--sc:%s"><div class="h"><span class="dot d-%s"></span>%s<span class="c">%s</span></div><div class="b">%s</div></div>'%(c,i,o[i][0],o[i][1],c if c!='n' else 'g',t,n,b) for i,(c,t,n,b,_) in enumerate(cs))
def e9():
    return ('<div class="e9"><div class="card2 dk" style="padding:14px 16px 16px;margin-top:6px;height:122px;color:#fff"><div style="font-size:12px;color:rgba(255,255,255,.75)">寄存出库单 CK-0930</div><div class="big">12.000<u>吨</u></div><div style="font-size:12px;color:rgba(255,255,255,.8);margin-top:8px">晋城分公司</div><i class="shine"></i></div></div>')
def e10(now=False):
    t=[('▦','看板'),('▤','报告'),('≡','流水'),('☺','我的')]
    items=''.join('<div%s><u>%s</u>%s</div>'%(' class="on"' if now and i==2 else '',a,b) for i,(a,b) in enumerate(t))
    pill='' if now else '<div class="on pill"></div>'
    return '<div class="e10" style="height:70px;position:relative"><div class="tab g1">%s%s</div></div>'%(pill,items)
def e10_now(): return '<div class="pad">'+e10(True)+'</div>'

gen.EXTRA+='.lite .e6w .a{display:none}'
