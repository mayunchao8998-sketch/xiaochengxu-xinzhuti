# -*- coding: utf-8 -*-
import subprocess, os
CH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
OUT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..'))
CSS='''
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,"PingFang SC",sans-serif;background:#ECE9E3;color:#25272A;padding:28px 40px 20px}
h1{font-size:18px;font-weight:600;margin-bottom:4px}.meta{font-size:12px;color:#5F6368;margin-bottom:20px}
.grid{display:flex;gap:28px;align-items:flex-start;margin-bottom:30px;flex-wrap:wrap}
.cp{height:34px;font-size:12px;color:#5F6368;margin-bottom:8px;width:391px;line-height:1.4}
.dev{width:391px;padding:8px;border-radius:50px;background:#1C1C1E}
.ph{width:375px;height:720px;border-radius:42px;overflow:hidden;position:relative;
background:radial-gradient(120% 55% at 0% 80%,rgba(214,196,160,.40),transparent 62%),radial-gradient(90% 45% at 100% 6%,rgba(255,255,255,.75),transparent 60%),radial-gradient(80% 40% at 92% 97%,rgba(140,148,156,.34),transparent 60%),linear-gradient(165deg,#F2F0EC,#EAE7E2 58%,#E3DFD8)}
.sb{display:flex;justify-content:space-between;padding:14px 30px 0;font-size:14px}.sb span{font-size:11px;letter-spacing:1px}
.head{display:flex;align-items:center;padding:12px 16px 4px;gap:8px}.head .bk{font-size:18px;color:#43464A}.head b{font-size:16px}
.g{margin:8px 12px 0;padding:8px 14px 12px;border-radius:18px;position:relative;
background:linear-gradient(180deg,rgba(255,255,255,.60),rgba(255,255,255,.30));border:1px solid rgba(255,255,255,.72);backdrop-filter:blur(24px);
box-shadow:inset 0 1px 0 #fff,inset 0 -1px 0 rgba(255,255,255,.35),0 10px 28px rgba(60,66,72,.13)}
.sec{font-size:12px;color:#5F6368;padding:2px 0 4px;display:flex;align-items:center;gap:6px}
.sec .r{margin-left:auto}
.cells{display:flex;margin:4px 0}
.ce{flex:1;text-align:center;padding:7px 0;border-right:.5px solid rgba(60,66,72,.14)}.ce:last-child{border:0}
.ce .l{font-size:11px;color:#5F6368}.ce .n{font-size:19px;font-weight:600;margin-top:3px;font-variant-numeric:tabular-nums}
.ce .n small{font-size:11px;font-weight:400;color:#5F6368;margin-left:1px}
.ce .n.neg{color:#8A3A34}.ce .n.pos{color:#3E5A4A}.ce .n.am{color:#7A6540}
.ce .s{font-size:10px;color:#80848A;margin-top:2px}
.cells.c3 .ce .n{font-size:17px}.cells.c4 .ce .n{font-size:16px}.cells.c4 .ce .l{font-size:10px}
.rw{display:flex;align-items:center;min-height:38px;border-bottom:.5px solid rgba(60,66,72,.12);font-size:13px}
.rw:last-child{border:0}.rw .a{flex:1}.rw .b{font-weight:600;font-variant-numeric:tabular-nums}.rw .s{font-size:11px;color:#5F6368;margin-top:2px}
.rw .b.neg{color:#8A3A34}.rw .b.pos{color:#3E5A4A}
/* 强提醒：红色玻璃条，颜色染进玻璃 */
.alert{margin:8px 12px 0;padding:10px 14px;border-radius:16px;position:relative;
background:linear-gradient(180deg,rgba(176,84,76,.26),rgba(176,84,76,.12));border:1px solid rgba(255,255,255,.6);backdrop-filter:blur(24px);
box-shadow:inset 0 1px 0 rgba(255,255,255,.8),0 8px 22px rgba(138,58,52,.14);color:#6E2C27;font-size:13px;line-height:1.5}
.alert b{font-weight:600}.alert .t{display:flex;align-items:center;gap:6px;font-weight:600;margin-bottom:4px}
.alert .t i{width:8px;height:8px;border-radius:50%;background:#A8483F;box-shadow:0 0 8px rgba(168,72,63,.6)}
.alert .cells{margin:6px 0 0}.alert .ce{border-color:rgba(110,44,39,.18)}.alert .ce .l{color:#7C4A45}.alert .ce .n{color:#6E2C27}
.alert.am{background:linear-gradient(180deg,rgba(176,136,58,.26),rgba(176,136,58,.12));color:#5E4B26;box-shadow:inset 0 1px 0 rgba(255,255,255,.8),0 8px 22px rgba(122,101,64,.14)}
.alert.am .t i{background:#B0883A;box-shadow:0 0 8px rgba(176,136,58,.6)}
.pill{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;font-size:11px;color:#5F6368;background:rgba(95,99,104,.14)}
.pill.am{color:#7A6540;background:rgba(122,101,64,.18)}.pill.rd{color:#8A3A34;background:rgba(168,72,63,.16)}.pill.gn{color:#3E5A4A;background:rgba(111,140,123,.22)}
.src{display:inline-block;font-size:10px;color:#4A5A6E;background:rgba(90,110,140,.14);border-radius:999px;padding:1px 7px;margin-left:6px;font-weight:400}
.bar{position:absolute;left:12px;right:12px;bottom:14px;display:flex;gap:10px;padding:10px;border-radius:22px;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.40));border:1px solid rgba(255,255,255,.7);backdrop-filter:blur(24px);box-shadow:inset 0 1px 0 #fff,0 8px 22px rgba(60,66,72,.14)}
.btn{flex:1;height:44px;border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:600;background:rgba(70,76,82,.12);color:#43464A;box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
.btn.m{background:linear-gradient(#5A7064,#46594E);color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.3)}
.btn.w{background:linear-gradient(#8A6F3C,#725B30);color:#fff}
.btn.f{flex:2}
.inp{display:flex;align-items:center;height:38px;border-radius:12px;background:rgba(255,255,255,.76);box-shadow:inset 0 1px 0 #fff;padding:0 12px;font-size:14px}
.inp .u{margin-left:auto;font-size:11px;color:#80848A}.inp.warn{background:rgba(190,150,70,.22);box-shadow:inset 0 0 0 1px rgba(176,136,58,.55)}
.inp.bad{background:rgba(176,84,76,.18);box-shadow:inset 0 0 0 1px rgba(168,72,63,.5)}
.scrim{position:absolute;inset:0;background:rgba(37,39,42,.40)}
.sheet{position:absolute;left:0;right:0;bottom:0;padding:10px 14px 16px;border-radius:24px 24px 0 0;background:linear-gradient(180deg,rgba(255,255,255,.84),rgba(246,246,244,.76));box-shadow:inset 0 1px 0 #fff;backdrop-filter:blur(28px)}
.grab{width:36px;height:4px;border-radius:2px;background:rgba(60,66,72,.25);margin:0 auto 10px}
.st{display:flex;align-items:center;font-size:15px;font-weight:600;margin-bottom:8px}.st .x{margin-left:auto;font-weight:400;color:#5F6368;font-size:12px}
.acts{display:flex;gap:8px;margin-top:8px}.acts span{padding:6px 12px;border-radius:12px;font-size:12px;color:#43464A;background:rgba(70,76,82,.10);box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
.seg{display:flex;background:rgba(70,76,82,.10);border-radius:12px;padding:3px;margin:8px 12px 0}
.seg div{flex:1;text-align:center;font-size:13px;padding:6px 0;border-radius:10px;color:#43464A}.seg div.on{background:rgba(255,255,255,.92);font-weight:600;box-shadow:inset 0 1px 0 #fff,0 2px 6px rgba(60,66,72,.10)}
.dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:#6F8C7B;margin-right:5px}
.dot.rd{background:#A8483F}.dot.am{background:#B0883A}
.fld{display:flex;gap:8px;margin-top:6px}.fld .inp{flex:1}
.lbl{font-size:11px;color:#5F6368;margin:8px 0 3px}
/* lite：实底、无模糊、0.5px 细线、彩色降为浅灰 */
.lite .ph{background:#FAFAF8!important}
.lite .g,.lite .alert,.lite .bar,.lite .sheet,.lite .seg div.on{background:#FAFAF8!important;backdrop-filter:none!important;box-shadow:none!important;border:.5px solid rgba(60,66,72,.22)!important}
.lite .alert{background:#EFEFED!important;color:#43464A}.lite .alert .t i{background:#5F6368;box-shadow:none}.lite .alert .ce .n,.lite .alert .ce .l{color:#43464A}
.lite .pill,.lite .src{background:#EEEEEC!important;color:#5F6368!important}
.lite .ce .n.neg,.lite .ce .n.pos,.lite .ce .n.am,.lite .rw .b.neg,.lite .rw .b.pos{color:#25272A}
.lite .btn{background:#EEEEEC;box-shadow:none}.lite .btn.m,.lite .btn.w{background:#43464A;color:#fff}
.lite .inp,.lite .inp.warn,.lite .inp.bad{background:#F2F2F0;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}
.lite .scrim{background:rgba(37,39,42,.30)}
.lite .acts span,.lite .seg{background:#EEEEEC;box-shadow:none}
.lite .dot,.lite .dot.rd,.lite .dot.am{background:#80848A}
'''
def page(title,meta,body): return '<!doctype html><meta charset=utf-8><style>%s</style><h1>%s</h1><div class=meta>%s</div>%s'%(CSS,title,meta,body)
def ph(title,inner,back=True,lite=False):
    return '<div class="dev %s"><div class=ph><div class=sb><b>9:41</b><span>●●● 100%%</span></div><div class=head>%s<b>%s</b></div>%s</div></div>'%('lite' if lite else '','<span class=bk>‹</span>' if back else '',title,inner)
def fr(cap,html): return '<div class=cw><div class=cp>%s</div>%s</div>'%(cap,html)
def row(*f): return '<div class=grid>%s</div>'%''.join(f)
def cells(*c,cls=''):
    return '<div class="cells %s">%s</div>'%(cls,''.join('<div class=ce><div class=l>%s</div><div class="n %s">%s</div>%s</div>'%(l,k,n,('<div class=s>%s</div>'%s) if s else '') for l,n,k,s in c))
def C(l,n,k='',s=''): return (l,n,k,s)
def g(inner,sec='',r=''): return '<div class=g>%s%s</div>'%(('<div class=sec>%s<span class=r>%s</span></div>'%(sec,r)) if sec else '',inner)
def rw(a,b,k='',s=''): return '<div class=rw><div class=a>%s%s</div><div class="b %s">%s</div></div>'%(a,('<div class=s>%s</div>'%s) if s else '',k,b)
def shot(name,title,meta,body,w,h):
    p=os.path.join(OUT,name+'.html'); open(p,'w',encoding='utf-8').write(page(title,meta,body))
    subprocess.run([CH,'--headless=new','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=2','--window-size=%d,%d'%(w,h),'--screenshot='+os.path.join(OUT,name+'.png'),'file://'+p],check=True,capture_output=True)
def W(n): return n*391+(n-1)*28+80
def H(rows): return rows*(720+16+60+30)+110
SRC='<span class=src>出处 ›</span>'
