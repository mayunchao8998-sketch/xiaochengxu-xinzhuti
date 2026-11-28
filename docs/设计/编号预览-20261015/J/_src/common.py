# -*- coding: utf-8 -*-
import sys, os, re
BASE='/Users/machao/Desktop/小程序-新主体/docs/设计/AI页重做-20261015/_src'
sys.path.insert(0,BASE)
_cwd=os.getcwd(); os.chdir(BASE)
_src=open(os.path.join(BASE,'p16.py'),encoding='utf-8').read().rstrip()
assert _src.endswith('build()')
_src=_src[:-len('build()')]
exec(compile(_src,'p16_nobuild','exec'))
os.chdir(_cwd)
IC['dl']=('M12 4v11M7 11l5 5 5-5M5 20h14','#5C78A8')
IC['ghost']=('M6 20V11a6 6 0 0112 0v9l-3-2-3 2-3-2zM10 11h.1M14 11h.1','#43464A')
IC['bell']=('M6 17V11a6 6 0 0112 0v6l2 2H4zM10 21h4','#B0883A')
IC['xls']=('M6 3h9l4 4v14H6zM15 3v4h4M9 12l4 5M13 12l-4 5','#5E8F76')
IC['back']=('M15 5l-7 7 7 7','#43464A')
IC['clock']=('M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2','#8A74B0')
# ---- 形象：单个彩色气泡 → 智能体＋彩色气泡（10-15 用户意见）----
sys.path.insert(0,'/Users/machao/Desktop/小程序-新主体/docs/设计/编号预览-20261015/C/_src')
import mascot as _mc
gen.CSS+=_mc.MCSS
def orb(s): return _mc.av(s)
CSSX='''
.ar{display:flex;gap:10px;margin:16px 16px 0;align-items:flex-start}
.ar .at{flex:1;font-size:15px;line-height:1.6;color:#25272A;padding-top:2px}
.ar .at .g{margin-top:10px;padding:12px 14px}
.um{margin:14px 16px 0 auto;width:fit-content;max-width:75%;padding:10px 14px;border-radius:18px;font-size:14.5px;background:rgba(255,255,255,.62);box-shadow:inset 0 1px 0 #fff,0 2px 8px rgba(60,66,90,.07);color:#25272A}
.lite .um{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.16)}
.ib2{position:absolute;left:14px;right:14px;bottom:30px;min-height:56px;border-radius:28px;display:flex;align-items:center;gap:8px;padding:0 10px;background:linear-gradient(180deg,rgba(255,255,255,.88),rgba(255,255,255,.64));border:1px solid rgba(255,255,255,.8);box-shadow:inset 0 1px 0 #fff,0 8px 22px rgba(60,66,90,.12);font-size:15px;color:#80848A}
.ib2 .p{flex:1}.ib2 .snap{width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.8);display:flex;align-items:center;justify-content:center;box-shadow:inset 0 1px 0 #fff,0 2px 6px rgba(60,66,90,.12)}
.ib2 .go2{width:38px;height:38px;border-radius:50%;background:linear-gradient(180deg,#7A8693,#5C6672);color:#fff;display:flex;align-items:center;justify-content:center;font-size:16px}
.lite .ib2{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.2);backdrop-filter:none}
.foot2{position:absolute;left:0;right:0;bottom:9px;text-align:center;font-size:10.5px;color:#9A9EA3}
.exp{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 11px 0 8px;border-radius:14px;font-size:12px;font-weight:600;color:#25272A;background:linear-gradient(180deg,rgba(255,255,255,.86),rgba(255,255,255,.58));border:1px solid rgba(255,255,255,.85);box-shadow:inset 0 1px 0 #fff,0 2px 8px rgba(60,66,90,.10);white-space:nowrap}
.lite .exp{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.25)}
.hrow{display:flex;align-items:center;gap:8px}.hrow .tt{font-size:14px;font-weight:700;flex:1}
.fcard{display:flex;align-items:center;gap:12px;margin-top:10px;padding:12px 14px}
.fcard .nm2{font-size:14px;font-weight:700;line-height:1.3;word-break:break-all}.fcard .sub2{display:flex;gap:0;margin-top:8px}
.fcard .sub2 div{flex:1}.fcard .sub2 div+div{border-left:.5px solid rgba(60,66,72,.14);padding-left:10px}
.k2{font-size:11px;color:#5F6368}.v2{font-size:15px;font-weight:700;margin-top:2px}
.ba{display:flex;gap:8px;margin-top:12px}.ba div{flex:1;height:38px;border-radius:19px;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:600;background:rgba(255,255,255,.8);box-shadow:inset 0 1px 0 #fff,0 2px 8px rgba(60,66,90,.08)}
.ba .m{background:linear-gradient(180deg,#6E8A7C,#4F6A5C);color:#fff;box-shadow:0 5px 12px rgba(60,100,80,.28)}
.lite .ba div{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.2)}.lite .ba .m{background:#4F6A5C;color:#fff;border:0}
.pk{display:flex;align-items:center;gap:10px;padding:9px 0;border-top:.5px solid rgba(60,66,72,.12);font-size:13px}.pk:first-of-type{border:0}
.pk .cb{width:20px;height:20px;border-radius:7px;border:1.5px solid rgba(92,100,107,.5);flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:12px;color:#fff}
.pk .cb.on{background:#5E8F76;border-color:#5E8F76}.pk .a{flex:1}.pk .a b{display:block;font-size:13px}.pk .a span{font-size:11px;color:#5F6368}.pk .q{font-weight:700}
.cap2x{font-size:12px;color:#5F6368;margin-bottom:8px}
.lim{margin-top:10px;font-size:11.5px;color:#7B7F85}
.chipr{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.chipr span{padding:8px 14px;border-radius:999px;font-size:13px;font-weight:600;background:linear-gradient(180deg,rgba(255,255,255,.88),rgba(255,255,255,.6));box-shadow:inset 0 1px 0 #fff,0 3px 10px rgba(60,66,90,.1)}
.lite .chipr span,.lite .fch span{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.2)}
.fch{display:flex;gap:8px;margin:10px 14px 0;flex-wrap:wrap}.fch span{padding:7px 12px;border-radius:999px;font-size:12.5px;background:rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff,0 2px 8px rgba(60,66,90,.07);display:flex;gap:4px;align-items:center}
.fch span.on{background:linear-gradient(180deg,rgba(255,244,214,.95),rgba(250,232,190,.8));box-shadow:inset 0 1px 0 #fff,0 0 0 1.5px rgba(176,136,58,.6);font-weight:700;color:#6A4F1A}
.rowx{display:flex;align-items:center;padding:11px 14px;font-size:13px;border-top:.5px solid rgba(60,66,72,.12)}.rowx:first-child{border:0}.rowx .a{flex:1}.rowx .a span{display:block;font-size:11px;color:#5F6368;margin-top:2px}.rowx .b{font-weight:700}
.mini{width:391px;height:330px;overflow:hidden;position:relative;border-radius:30px}
.mini .ph{height:330px!important;border-radius:30px}.mini .dev{height:330px}
.dev.mn{height:338px;overflow:hidden}.dev.mn .ph{height:322px}
.tint2{background:linear-gradient(135deg,rgba(176,192,222,.55),rgba(255,255,255,.35))!important}
.scr{display:flex;justify-content:flex-start;gap:10px}
.nt{margin:16px 14px 0;padding:14px}.nt .tp2{display:flex;align-items:center;gap:8px;font-size:12px;color:#5F6368}
.nt .h2{font-size:15px;font-weight:700;margin-top:8px}
.ghost{width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff,0 2px 6px rgba(60,66,90,.12)}
.ghost.on{background:linear-gradient(180deg,#6A7480,#4A525C);box-shadow:inset 0 1px 0 rgba(255,255,255,.3)}
.ph.inc{background:radial-gradient(90% 40% at 0% 0%,rgba(110,120,140,.45),transparent 70%),radial-gradient(100% 42% at 0% 100%,rgba(90,100,110,.4),transparent 70%),linear-gradient(170deg,#4A4F57,#33373D)!important}
.inc .ar .at,.inc .um{color:#F2F2F0}.inc .um{background:rgba(255,255,255,.14);box-shadow:inset 0 1px 0 rgba(255,255,255,.25)}
.inc .sb,.inc .sb b{color:#F2F2F0}.inc .ib2{background:linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,.10));border:1px solid rgba(255,255,255,.28);color:#C9CCD0}
.inc .foot2{color:#A9ADB3}.inc .g{background:linear-gradient(180deg,rgba(255,255,255,.2),rgba(255,255,255,.1));border-color:rgba(255,255,255,.25);color:#F2F2F0}.inc .g .k,.inc .g .scope{color:#C9CCD0}
.inc .ghost{background:rgba(255,255,255,.2)}
.lite .ph.inc,.ph.inc.lite{background:#3A3E44!important}
.inpill{display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:999px;font-size:12.5px;font-weight:600;background:rgba(255,255,255,.2);color:#F2F2F0;box-shadow:inset 0 1px 0 rgba(255,255,255,.3)}
.cap{font-size:12px;color:#5F6368;margin-bottom:8px}
.wk{margin:12px 14px 0;padding:14px}
.wk .cells2 div{padding:6px 0}.wk .cells2 .v{font-size:22px}
.srcc{display:inline-block;margin-top:5px;padding:1px 7px;border-radius:999px;font-size:10px;color:#5C78A8;background:rgba(92,120,168,.14);white-space:nowrap}
.pend{display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:999px;font-size:13px;font-weight:700;color:#7A6540;background:linear-gradient(180deg,rgba(255,244,214,.95),rgba(250,232,190,.8));box-shadow:inset 0 1px 0 #fff,0 0 0 1.5px rgba(176,136,58,.55)}
.resume{margin:14px 14px 0;padding:14px}
.resume .h3{font-size:15px;font-weight:700;line-height:1.4}
.dots{display:flex;gap:6px;margin-top:12px;align-items:center}.dots i{flex:1;height:5px;border-radius:3px;background:rgba(92,100,107,.2)}.dots i.d{background:#5E8F76}.dots i.n{background:#B0883A}
.dl{display:flex;margin-top:6px;font-size:10.5px;color:#5F6368}.dl span{flex:1;text-align:center}
.stp{display:flex;gap:10px;align-items:center;font-size:14px;padding:7px 0}.stp i{width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:12px;font-weight:700;background:rgba(255,255,255,.9);color:#5C78A8;flex-shrink:0}
.stp i.d{background:#5E8F76;color:#fff}.stp i.n{background:#fff;border:2px solid #B0883A;color:#B0883A}
.edit{margin:12px 14px 0;padding:6px 0}
.stepper{display:inline-flex;align-items:center;gap:0;border-radius:14px;background:rgba(70,76,82,.1);overflow:hidden}.stepper b{width:34px;height:30px;display:flex;align-items:center;justify-content:center;font-size:16px}.stepper span{min-width:64px;text-align:center;font-weight:700;font-size:14px;background:rgba(255,255,255,.7);height:30px;line-height:30px}
.chlist{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.chlist span{padding:8px 14px;border-radius:999px;font-size:13px;background:rgba(255,255,255,.75);box-shadow:inset 0 1px 0 #fff,0 2px 8px rgba(60,66,90,.08)}
.chlist span.on{background:linear-gradient(180deg,rgba(255,244,214,.95),rgba(250,232,190,.8));box-shadow:inset 0 1px 0 #fff,0 0 0 1.5px rgba(176,136,58,.6);font-weight:700;color:#6A4F1A}
.toastx{position:absolute;left:50%;transform:translateX(-50%);bottom:104px;padding:9px 18px;border-radius:999px;background:rgba(50,54,60,.82);color:#fff;font-size:13px}
.lite .toastx{background:#3A3E44}
'''
CSSX+='.ph.inc.lite .g{background:rgba(255,255,255,.12)!important;border:.5px solid rgba(255,255,255,.3)!important;color:#F2F2F0}.ph.inc.lite .g .v,.ph.inc.lite .g .k{color:#F2F2F0}.ph.inc.lite .ib2{background:rgba(255,255,255,.12)!important}\n'
gen.CSS+=CSSX
def OUTDIR(grp):
    d=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
    return d
def AI(txt,inner='',lite=False): return '<div class=ar>%s<div class=at>%s%s</div></div>'%(orb(26),txt,inner)
def UM(t): return '<div class=um>%s</div>'%t
def IB(on=False,txt=None,ghost=None,send=False,role='业务经理'):
    g=''
    if ghost is not None:
        g='<div style="position:absolute;left:16px;bottom:176px;display:flex"><span class="ghost%s" style="position:static">%s</span></div>'%(' on' if ghost else '',ic('ghost',38,'#fff' if ghost else None,19).replace('class=ic','class=x'))
    return g+inputb('snap')+q4(QA[role])+'<div class=foot>内容由AI生成</div>'
def TOP(inc=False,hist=True):
    return '<div class=tp>%s<div style="flex:1"></div>%s</div>'%(orb(30),'<span class=inpill>无痕</span>' if inc else '')
def FR(lab,inner,lite=False,extra='',cls=''):
    h=P(inner,lite,extra)
    if cls: h=h.replace('class="ph%s"'%(' lite' if lite else ''),'class="ph%s %s"'%(' lite' if lite else '',cls),1)
    return cell(lab,h)
def SHEET(name,title,meta,rows,n,outdir,h=None):
    gen.OUT=outdir
    shot(page(title,meta,''.join(G(*r) for r in rows)),name,n*391+(n-1)*28+80,h or (len(rows)*800+130))

gen.CSS+=".ph.inc .ibar{background:rgba(255,255,255,.16)!important;border-color:rgba(255,255,255,.28)!important;color:#F2F2F0}.ph.inc .ibar .p{color:#C9CCD0}.ph.inc .q4 div{color:#E4E6E8}.ph.inc .foot{color:#A9ADB3}\n"
