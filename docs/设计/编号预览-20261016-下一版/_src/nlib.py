# -*- coding: utf-8 -*-
import sys, os, subprocess
sys.path.insert(0,'/Users/machao/Desktop/小程序-新主体/docs/设计/编号预览-20261015/G/_src')
sys.path.insert(0,'/Users/machao/Desktop/小程序-新主体/docs/设计/编号预览-20261015/C/_src')
import glib
from glib import ph,fr,row,cells,C,g,rw,CH
import mascot as _mc
OUT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
CSS=glib.CSS+_mc.MCSS+'''
.ph{height:720px}
.hlr{background:linear-gradient(180deg,rgba(176,84,76,.20),rgba(176,84,76,.08));border-radius:12px;margin:2px -8px;padding:0 8px;box-shadow:inset 0 1px 0 rgba(255,255,255,.6)}
.hla{background:linear-gradient(180deg,rgba(176,136,58,.22),rgba(176,136,58,.08));border-radius:12px;margin:2px -8px;padding:0 8px;box-shadow:inset 0 1px 0 rgba(255,255,255,.6)}
.tb{font-size:12.5px;font-variant-numeric:tabular-nums}
.tb .tr{display:flex;align-items:center;min-height:36px;border-bottom:.5px solid rgba(60,66,72,.12)}
.tb .tr:last-child{border:0}
.tb .tr.th{min-height:26px;font-size:11px;color:#5F6368}
.tb .tr>span{text-align:right;padding-left:4px}.tb .tr>span:first-child{text-align:left;padding-left:0}
.tb .tr .neg{color:#8A3A34;font-weight:600}.tb .tr .am{color:#7A6540;font-weight:600}.tb .tr .pos{color:#3E5A4A;font-weight:600}
.tb .tr small{display:block;font-size:10.5px;color:#80848A}
.tk{margin:10px 12px 0;padding:12px 14px 12px;border-radius:20px;position:relative;
background:linear-gradient(165deg,rgba(176,84,76,.20),rgba(255,255,255,.40) 62%);border:1px solid rgba(255,255,255,.75);backdrop-filter:blur(24px);box-shadow:inset 0 1px 0 #fff,0 10px 26px rgba(138,58,52,.12)}
.tk.am{background:linear-gradient(165deg,rgba(176,136,58,.24),rgba(255,255,255,.40) 62%);box-shadow:inset 0 1px 0 #fff,0 10px 26px rgba(122,101,64,.13)}
.tk.pl{background:linear-gradient(180deg,rgba(255,255,255,.60),rgba(255,255,255,.30));box-shadow:inset 0 1px 0 #fff,0 10px 28px rgba(60,66,72,.12)}
.tk .tt{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:600}
.tk .tt i{width:8px;height:8px;border-radius:50%;background:#A8483F;box-shadow:0 0 8px rgba(168,72,63,.55);flex:none}
.tk.am .tt i{background:#B0883A;box-shadow:0 0 8px rgba(176,136,58,.55)}.tk.pl .tt i{background:#6F8C7B;box-shadow:0 0 8px rgba(111,140,123,.5)}
.tk .tt em{margin-left:auto;font-style:normal;font-size:11px;font-weight:400;color:#5F6368}
.tk .ft{display:flex;align-items:center;margin-top:8px}.tk .ft .s{font-size:11px;color:#5F6368;flex:1}
.pb{display:inline-flex;align-items:center;justify-content:center;height:32px;padding:0 16px;border-radius:16px;font-size:13px;font-weight:600;color:#25272A;
background:linear-gradient(180deg,rgba(255,255,255,.88),rgba(255,255,255,.52));border:1px solid rgba(255,255,255,.8);backdrop-filter:blur(20px);box-shadow:inset 0 1px 0 #fff,0 4px 12px rgba(60,66,72,.14)}
.chip{display:inline-flex;padding:2px 9px;border-radius:999px;font-size:11px;background:linear-gradient(180deg,rgba(255,255,255,.7),rgba(255,255,255,.35));border:1px solid rgba(255,255,255,.7);color:#43464A}
.chip.rd{background:linear-gradient(180deg,rgba(176,84,76,.30),rgba(176,84,76,.12));color:#7A302A}
.chip.am{background:linear-gradient(180deg,rgba(176,136,58,.32),rgba(176,136,58,.12));color:#6A5320}
.chip.gn{background:linear-gradient(180deg,rgba(111,140,123,.34),rgba(111,140,123,.12));color:#34503F}
.tabs{display:flex;gap:8px;margin:8px 12px 0}
.tabs span{padding:6px 14px;border-radius:999px;font-size:12.5px;color:#43464A;background:linear-gradient(180deg,rgba(255,255,255,.55),rgba(255,255,255,.25));border:1px solid rgba(255,255,255,.65)}
.tabs span.on{font-weight:600;background:linear-gradient(180deg,rgba(255,255,255,.95),rgba(255,255,255,.7));box-shadow:inset 0 1px 0 #fff,0 3px 9px rgba(60,66,72,.12)}
.step{display:flex;gap:10px;padding:9px 0;border-bottom:.5px solid rgba(60,66,72,.12)}.step:last-child{border:0}
.step .no{width:22px;height:22px;border-radius:50%;background:linear-gradient(180deg,rgba(111,140,123,.45),rgba(111,140,123,.2));font-size:12px;font-weight:600;color:#34503F;display:flex;align-items:center;justify-content:center;flex:none;margin-top:1px}
.step .no.am{background:linear-gradient(180deg,rgba(176,136,58,.5),rgba(176,136,58,.2));color:#6A5320}
.step .no.off{background:rgba(95,99,104,.16);color:#80848A}
.step .bd{flex:1;font-size:13px}.step .bd b{font-weight:600}.step .bd .s{font-size:11px;color:#5F6368;margin-top:2px}
.step .rt{font-weight:600;font-size:13px;font-variant-numeric:tabular-nums;text-align:right}
.chat{padding:6px 14px}
.um{margin:10px 0 0 auto;width:fit-content;max-width:78%;padding:10px 14px;border-radius:18px;font-size:14px;background:linear-gradient(180deg,rgba(255,255,255,.8),rgba(255,255,255,.5));border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff,0 2px 8px rgba(60,66,90,.07)}
.ar{display:flex;gap:10px;margin-top:16px;align-items:flex-start}.ar .at{flex:1;font-size:14.5px;line-height:1.6;padding-top:2px}.ar .at .g{margin:10px 0 0}
.ib{position:absolute;left:14px;right:14px;bottom:26px;height:52px;border-radius:26px;display:flex;align-items:center;padding:0 8px 0 18px;font-size:14px;color:#80848A;background:linear-gradient(180deg,rgba(255,255,255,.88),rgba(255,255,255,.58));border:1px solid rgba(255,255,255,.8);backdrop-filter:blur(24px);box-shadow:inset 0 1px 0 #fff,0 8px 22px rgba(60,66,90,.13)}
.ib s{margin-left:auto;width:36px;height:36px;border-radius:50%;background:linear-gradient(180deg,#7A8693,#5C6672);color:#fff;text-align:center;line-height:36px;text-decoration:none}
.cells.c4w .ce .n{font-size:14px}
.sub{font-size:11px;color:#5F6368}
.lite .ph{background:#FAFAF8!important}
.lite .tk,.lite .tk.am,.lite .tk.pl,.lite .hlr,.lite .hla,.lite .um,.lite .ib,.lite .pb,.lite .chip,.lite .tabs span,.lite .tabs span.on{background:#FAFAF8!important;backdrop-filter:none!important;box-shadow:none!important;border:.5px solid rgba(60,66,72,.22)!important}
.lite .hlr,.lite .hla{background:#EFEFED!important}.lite .tk .tt i{background:#5F6368;box-shadow:none}
.lite .step .no,.lite .step .no.am{background:#EEEEEC;color:#43464A}
.lite .tb .tr .neg,.lite .tb .tr .am,.lite .tb .tr .pos{color:#25272A}
.lite .ib s{background:#43464A}
'''
def page(title,meta,body): return '<!doctype html><meta charset=utf-8><style>%s</style><h1>%s</h1><div class=meta>%s</div>%s'%(CSS,title,meta,body)
def shot(name,title,meta,body,n=3):
    p=os.path.join(OUT,name+'.html'); open(p,'w',encoding='utf-8').write(page(title,meta,body))
    w=n*391+(n-1)*28+80; h=720+16+60+110
    subprocess.run([CH,'--headless=new','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=2','--window-size=%d,%d'%(w,h),'--screenshot='+os.path.join(OUT,name+'.png'),'file://'+p],check=True,capture_output=True)
def tb(widths,head,rows):
    def r(cs,cls=''):
        return '<div class="tr %s">%s</div>'%(cls,''.join('<span style="flex:%s">%s</span>'%(w,c) for w,c in zip(widths,cs)))
    return '<div class=tb>%s%s</div>'%(r(head,'th'),''.join(r(x[0],x[1]) if isinstance(x,tuple) else r(x) for x in rows))
def tk(title,when,inner,foot='',btn='',cls=''):
    return '<div class="tk %s"><div class=tt><i></i>%s<em>%s</em></div>%s%s</div>'%(cls,title,when,inner,('<div class=ft><span class=s>%s</span>%s</div>'%(foot,('<span class=pb>%s</span>'%btn) if btn else '')) if (foot or btn) else '')
def chip(t,k=''): return '<span class="chip %s">%s</span>'%(k,t)
def tabs(*a): return '<div class=tabs>%s</div>'%''.join('<span class="%s">%s</span>'%('on' if i==0 else '',t) for i,t in enumerate(a))
def three(a,b,c_cap=None):
    return row(*[fr(*x) if len(x)==2 else '<div class=cw><div class=cp>%s</div>%s</div>'%(x[0],x[1]) for x in (a,b)])
def lite(html): return html  # 调用方用 ph(...,lite=True)

