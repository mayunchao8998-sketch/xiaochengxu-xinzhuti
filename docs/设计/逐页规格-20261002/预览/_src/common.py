# -*- coding: utf-8 -*-
import subprocess,os
CSS='''
.gut{position:absolute;left:0;top:0;width:1px;height:1px;z-index:70;pointer-events:none}.ann{position:absolute;width:24px;height:24px;border-radius:6px;background:#2F6FEB;color:#fff;font:700 13px/24px -apple-system,sans-serif;text-align:center;box-shadow:0 0 0 2px #fff}.ann-l{position:absolute;height:0;border-top:1.5px dashed #2F6FEB}.ann-d{position:absolute;width:9px;height:9px;border-radius:50%;border:1.5px solid #2F6FEB;background:rgba(255,255,255,.7);margin:-4.5px 0 0 -4.5px}
.col{position:relative;padding-right:46px}
.lg{width:375px;font-size:12px;line-height:1.5;color:#3A3D41}.lg div{display:flex;gap:6px;margin-bottom:3px}.lg i{flex:none;width:16px;height:16px;border-radius:4px;background:#2F6FEB;color:#fff;font-style:normal;text-align:center;line-height:16px;font-size:11px;font-weight:700;margin-top:1px}

.pg{position:absolute;top:48px;left:0;right:0;bottom:0;overflow:hidden;padding:0 16px}
.dot{display:inline-block;width:8px;height:8px;border-radius:4px;margin-right:6px;vertical-align:1px}
.d-e{background:#B0584A}.d-w{background:#B59B62}.d-i{background:#6F8C7B}.d-g{background:#80848A}
.tint-e{background:rgba(176,88,72,.14)}.tint-w{background:rgba(122,101,64,.14)}
.tag{display:inline-block;font-size:11px;font-weight:600;padding:1px 7px;border-radius:9px;background:var(--chip);color:var(--ink3);margin-left:6px}
.tag.e{background:rgba(176,88,72,.16);color:var(--out)}.tag.w{background:var(--warnbg);color:var(--warnfg)}
.an{position:absolute;z-index:60;font-size:11px;line-height:1.35;font-weight:600;color:#fff;background:#1F1E1D;padding:3px 8px;border-radius:8px;max-width:190px;box-shadow:0 2px 8px rgba(0,0,0,.3)}
.an::before{content:'';position:absolute;left:12px;top:-5px;border:5px solid transparent;border-top:0;border-bottom-color:#1F1E1D}
.an.up::before{top:auto;bottom:-5px;border:5px solid transparent;border-bottom:0;border-top-color:#1F1E1D}
.card2{position:relative;border-radius:20px;overflow:hidden;margin-bottom:12px;border:1px solid rgba(255,255,255,.45);box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 10px 28px rgba(0,0,0,.07)}
.lite .card2{box-shadow:none;border:1px solid #D2D4D4}
.card2 .hd{display:flex;align-items:center;padding:12px 16px 4px;font-size:13px;color:var(--ink3);gap:8px}
.card2 .hd b{font-size:16px;color:var(--ink);font-weight:700}
.card2 .hd .r{margin-left:auto;color:var(--ink4);font-size:18px}
.card2 .ln{display:flex;align-items:center;padding:6px 16px;font-size:14px;color:var(--ink2);gap:8px}
.card2 .ln .big{font-weight:700;color:var(--ink);font-size:15px}
.card2 .ln.s{color:var(--ink3);font-size:13px}
.card2 .acts{display:flex;gap:10px;padding:10px 14px 14px;align-items:center}
.card2 .acts .lk{flex:1;font-weight:600;color:var(--ink-g);font-size:14px}
.btn.s{height:40px;font-size:14px;padding:0 18px}
.btn.dg{background:linear-gradient(180deg,#8F4F43,#7C4338)}
.lite .btn.dg{background:#7C4338}
.lite .tab div,.lite .tab{color:var(--ink)}
.sbar::before{display:none!important}
.sec{font-size:13px;font-weight:600;color:var(--ink4);padding:10px 6px 6px;letter-spacing:.5px}
.skel{height:14px;border-radius:7px;background:rgba(60,66,72,.10);margin:8px 16px}
.c3,.nb{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;background:var(--noise),linear-gradient(180deg,rgba(255,255,255,.30),rgba(255,255,255,.18))!important;border:1px solid rgba(255,255,255,.45)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.9),inset 1px 0 0 rgba(255,255,255,.55),0 14px 32px rgba(40,44,48,.09)!important}
.lite .c3,.lite .nb{background:#FAF8F4!important;background-image:none!important;border:1px solid #D9D5CC!important;box-shadow:none!important}

/* ===== 10-02 晚 用户退回：全站覆盖层 ===== */
/* 背景光斑：仅预览用，让玻璃折射可见；实机是页面真实内容 */
.ph{background:radial-gradient(260px 220px at 88% 18%,rgba(111,140,123,.22),transparent 70%),radial-gradient(300px 260px at 6% 62%,rgba(181,155,98,.18),transparent 70%),radial-gradient(240px 200px at 80% 92%,rgba(120,134,150,.18),transparent 70%),linear-gradient(165deg,#F2F0EC 0%,#EAE7E2 58%,#E3DFD8 100%)}
.lite.ph{background:linear-gradient(165deg,#F2F0EC 0%,#EAE7E2 58%,#E3DFD8 100%)}
/* 胶囊：横向内边距≥半字宽，高度加到 22–24 */
.tag{padding:3px 11px;border-radius:12px;line-height:16px;height:22px}
.chip{height:24px;padding:0 12px;border-radius:12px}
.seg b i{min-width:24px;height:22px;border-radius:11px;line-height:22px;padding:0 9px;margin-left:8px}
.tab div em{min-width:22px;height:20px;line-height:20px;border-radius:10px;padding:0 7px;top:1px;right:calc(50% - 26px)}
.row.err .a{padding:3px 12px;border-radius:12px}
/* 圆点＝玻璃珠＋光晕；待办/异常类呼吸，完成类静止 */
.dot{position:relative;width:8px;height:8px;border-radius:50%;--c1:#B4B7BC;--c2:#7A7E84;--gl:rgba(128,132,138,.30);background:radial-gradient(circle at 34% 28%,rgba(255,255,255,.95) 0 16%,rgba(255,255,255,0) 17%),radial-gradient(circle at 50% 55%,var(--c1),var(--c2));box-shadow:inset 0 -1px 1px rgba(0,0,0,.20),inset 0 0 0 .5px rgba(255,255,255,.55),0 0 0 1.5px rgba(255,255,255,.62),0 0 8px 1px var(--gl)}
.dot.d-e,.dot.d-w,.dot.d-i,.dot.d-g{background:radial-gradient(circle at 34% 28%,rgba(255,255,255,.95) 0 16%,rgba(255,255,255,0) 17%),radial-gradient(circle at 50% 55%,var(--c1),var(--c2))}
.d-e{--c1:#D78A7B;--c2:#A5483C;--gl:rgba(176,88,72,.55)}
.d-w{--c1:#E0CB90;--c2:#A88D4E;--gl:rgba(181,155,98,.55)}
.d-i{--c1:#A9C6B4;--c2:#4F7360;--gl:rgba(111,140,123,.45)}
.d-g{--c1:#B4B7BC;--c2:#7A7E84;--gl:rgba(128,132,138,.25)}
.dot.d-e::after,.dot.d-w::after{content:'';position:absolute;inset:-2px;border-radius:50%;border:1.5px solid var(--gl);animation:dpulse 2.4s cubic-bezier(.4,0,.2,1) infinite;animation-play-state:paused;animation-delay:-.95s}
.dot.d-w::after{animation-duration:3.2s;animation-delay:-1.3s}
@keyframes dpulse{0%{transform:scale(.9);opacity:.85}70%{transform:scale(2.3);opacity:0}100%{transform:scale(2.3);opacity:0}}
@keyframes dbreath{0%,100%{box-shadow:inset 0 -1px 1px rgba(0,0,0,.2),0 0 0 1.5px rgba(255,255,255,.62),0 0 5px 0 var(--gl)}50%{box-shadow:inset 0 -1px 1px rgba(0,0,0,.2),0 0 0 1.5px rgba(255,255,255,.62),0 0 11px 3px var(--gl)}}
.dot.d-e,.dot.d-w{animation:dbreath 2.4s cubic-bezier(.4,0,.2,1) infinite;animation-play-state:paused;animation-delay:-1.2s}
.lite .dot{background:var(--c2)!important;box-shadow:none;animation:none!important}.lite .dot::after{display:none}
.row.err::before,.fr.err::before{width:8px;height:8px;border-radius:50%;background:radial-gradient(circle at 34% 28%,rgba(255,255,255,.95) 0 16%,rgba(255,255,255,0) 17%),radial-gradient(circle at 50% 55%,#D78A7B,#A5483C);box-shadow:0 0 0 1.5px rgba(255,255,255,.62),0 0 9px 2px rgba(176,88,72,.55)}
.lite .row.err::before,.lite .fr.err::before{background:#A5483C;box-shadow:none}
/* 计数胶囊＝着色玻璃 */
.tab div em,.seg b i,.mb{background:linear-gradient(180deg,rgba(204,128,114,.95),rgba(165,88,74,.88));color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.55),inset 0 -1px 0 rgba(90,30,20,.25),0 0 0 1px rgba(255,255,255,.45),0 0 9px rgba(176,88,72,.5);font-weight:600}
.tab div em.u{background:linear-gradient(180deg,rgba(204,180,120,.95),rgba(150,122,66,.9));box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 0 0 1px rgba(255,255,255,.45),0 0 9px rgba(181,155,98,.5)}
.lite .tab div em,.lite .seg b i,.lite .mb{background:#A5483C;box-shadow:none}
@keyframes bpulse{0%,100%{filter:brightness(1)}50%{filter:brightness(1.12)}}
@media (prefers-reduced-motion:reduce){.dot,.dot::after,.tab div em{animation:none!important}.dot::after{display:none}}
/* 着色玻璃行：错误／驳回／提示／低于成本／草稿 */
.ge,.tint-e,.row.err,.fr.err,.sbar.er{background:var(--noise),linear-gradient(180deg,rgba(190,104,90,.34),rgba(176,88,72,.18))!important;border:1px solid rgba(255,225,218,.7)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.85),inset 0 -1px 0 rgba(143,79,67,.20),0 6px 18px rgba(176,88,72,.14)!important}
.gw,.tint-w,.sbar.un{background:var(--noise),linear-gradient(180deg,rgba(196,170,110,.36),rgba(181,155,98,.20))!important;border:1px solid rgba(255,240,205,.7)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.85),inset 0 -1px 0 rgba(122,101,64,.20),0 6px 18px rgba(181,155,98,.14)!important}
.gi{background:var(--noise),linear-gradient(180deg,rgba(130,164,142,.34),rgba(111,140,123,.18))!important;border:1px solid rgba(225,245,232,.7)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.85),inset 0 -1px 0 rgba(62,90,74,.18),0 6px 18px rgba(111,140,123,.14)!important}
.gn{background:var(--noise),linear-gradient(180deg,rgba(255,255,255,.34),rgba(255,255,255,.18))!important;border:1px solid rgba(255,255,255,.6)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.9),inset 0 -1px 0 rgba(60,66,72,.10),0 6px 18px rgba(40,44,48,.08)!important}
.ge,.gw,.gi,.gn,.tint-e,.tint-w{position:relative}
.ge::after,.gw::after,.gi::after,.gn::after{content:'';position:absolute;left:0;right:0;top:0;height:46%;border-radius:inherit;background:linear-gradient(180deg,rgba(255,255,255,.34),rgba(255,255,255,0));pointer-events:none}
.lite .ge,.lite .tint-e,.lite .row.err,.lite .fr.err{background:#F0D6CF!important;border:1px solid #D9B8B0!important;box-shadow:none!important}
.lite .gw,.lite .tint-w{background:#EFE5CC!important;border:1px solid #D8C9A0!important;box-shadow:none!important}
.lite .gi{background:#DCE8DF!important;border:1px solid #BCCFC2!important;box-shadow:none!important}
.lite .gn{background:#FAF8F4!important;border:1px solid #D9D5CC!important;box-shadow:none!important}
.lite .ge::after,.lite .gw::after,.lite .gi::after,.lite .gn::after{display:none}
/* 深色块＝深着色液态玻璃（透底、边光、高光、底沿亮线） */
.dk,.brand,.ac .top,.tile{position:relative;background:var(--noise),radial-gradient(120% 90% at 12% 0%,rgba(255,255,255,.22),rgba(255,255,255,0) 55%),linear-gradient(145deg,rgba(46,60,64,.82),rgba(40,52,58,.66))!important;backdrop-filter:blur(24px) saturate(1.8);-webkit-backdrop-filter:blur(24px) saturate(1.8);border:1px solid rgba(255,255,255,.50)!important;box-shadow:inset 0 1.5px 0 rgba(255,255,255,.65),inset 1px 0 0 rgba(255,255,255,.35),inset 0 -1px 0 rgba(255,255,255,.22),0 12px 30px rgba(36,48,52,.20)!important;color:#fff;text-shadow:0 1px 2px rgba(20,30,34,.35)}
.ac .top{border:0!important;border-bottom:1px solid rgba(255,255,255,.28)!important;border-radius:0}
.dk::before,.tile::before{content:'';position:absolute;left:8%;right:8%;top:0;height:1px;background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.95),rgba(255,255,255,0))}
.dk .strip{margin:0 -16px -14px;padding:10px 16px;background:rgba(255,255,255,.12);border-top:1px solid rgba(255,255,255,.34);box-shadow:inset 0 1px 0 rgba(255,255,255,.18);font-size:13px;display:flex;align-items:center}
.lite .dk,.lite .brand,.lite .ac .top,.lite .tile{background:#4E5A5E!important;backdrop-filter:none;border:0!important;box-shadow:none!important;text-shadow:none}
.lite .dk .strip{background:#44504F;border-top:1px solid #5E6A68}
.ib{background:var(--noise),linear-gradient(145deg,rgba(255,255,255,.52),rgba(255,255,255,.18))!important;border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff,inset 0 -1px 0 rgba(90,112,100,.18),0 3px 10px rgba(70,89,78,.12);position:relative}
.lite .ib{background:#EDEBE6!important;border:1px solid #D2D4D4;box-shadow:none}
/* 空状态：透明液态玻璃块＋线描图标，不斜、不用纯灰 */
.eg{width:100px;height:100px;border-radius:30px;margin:0 auto;display:flex;align-items:center;justify-content:center;position:relative;background:var(--noise),radial-gradient(90% 70% at 22% 8%,rgba(255,255,255,.62),rgba(255,255,255,0) 60%),linear-gradient(145deg,rgba(120,150,134,.26),rgba(255,255,255,.10));backdrop-filter:blur(20px) saturate(1.8);-webkit-backdrop-filter:blur(20px) saturate(1.8);border:1px solid rgba(255,255,255,.75);box-shadow:inset 0 1.5px 0 #fff,inset 1px 0 0 rgba(255,255,255,.6),inset 0 -1px 0 rgba(70,100,84,.22),0 14px 30px rgba(60,80,70,.14)}
.lite .eg{background:#E6EAE5;backdrop-filter:none;border:1px solid #CBD2CB;box-shadow:none}
.ph .tile{background:var(--noise),radial-gradient(120% 90% at 12% 0%,rgba(255,255,255,.34),rgba(255,255,255,0) 55%),linear-gradient(145deg,rgba(78,104,92,.62),rgba(70,92,86,.42))!important}
/* 钱包卡栈 */
.wal{position:relative;margin:0 0 10px}
.wc{isolation:isolate;position:relative;height:150px;border-radius:24px;padding:14px 18px;color:#fff;overflow:hidden;border:1px solid rgba(255,255,255,.55);text-shadow:0 1px 2px rgba(20,24,28,.30);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.7),inset 0 -1px 0 rgba(255,255,255,.2),0 -8px 16px rgba(30,36,40,.16)}
.wc::before{content:'';position:absolute;left:0;right:0;top:0;height:52%;background:linear-gradient(180deg,rgba(255,255,255,.34),rgba(255,255,255,.04));border-radius:inherit}
.wc::after{content:'';position:absolute;right:-30px;top:-40px;width:150px;height:150px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.28),rgba(255,255,255,0) 70%)}
.wc.e{background:linear-gradient(135deg,#BE7062,#86463C)}
.wc.w{background:linear-gradient(135deg,#BEA66C,#80683A)}
.wc.n{background:linear-gradient(135deg,#687A8A,#465462)}
.wc .h{position:relative;z-index:1;display:flex;align-items:center;gap:8px;font-size:15px;font-weight:700}
.wc .h .c{margin-left:auto;font-size:12px;font-weight:600;height:22px;line-height:22px;padding:0 11px;border-radius:11px;background:rgba(255,255,255,.22);border:1px solid rgba(255,255,255,.45);box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
.wc .b{position:relative;z-index:1;font-size:13px;margin-top:8px;color:rgba(255,255,255,.92);line-height:1.6}
.wc .b b{font-size:22px;font-weight:700;margin-right:6px}
.wc .dot{box-shadow:inset 0 -1px 1px rgba(0,0,0,.2),0 0 0 1.5px rgba(255,255,255,.8),0 0 9px 2px rgba(255,255,255,.6)}
.lite .wc{background:#7A5A52!important;border:0;box-shadow:none;text-shadow:none}.lite .wc.w{background:#7D6B44!important}.lite .wc.n{background:#56606A!important}.lite .wc::before,.lite .wc::after{display:none}
'''
def exb(text):
    return '<div style="text-align:center;padding:46px 0 0"><div class="eg"><svg width="64" height="50" viewBox="0 0 130 90" fill="none" stroke="#46594E" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" style="filter:drop-shadow(0 1px 0 rgba(255,255,255,.7))"><rect x="26" y="58" width="30" height="16" rx="3"/><rect x="60" y="58" width="30" height="16" rx="3"/><rect x="34" y="43" width="30" height="14" rx="3"/><rect x="68" y="43" width="22" height="14" rx="3"/><rect x="44" y="29" width="30" height="13" rx="3"/><path d="M14 80h102" stroke-opacity=".6"/></svg></div><div style="font-size:15px;font-weight:600;color:var(--ink2);margin-top:22px">%s</div></div>'%text
def exbs(text): return '<div style="zoom:.62">'+exb(text)+'</div>'
import re
def frame(cls,title,inner,legend=None):
    lg=''
    if legend: lg='<div class="lg">'+''.join('<div><i>%d</i>%s</div>'%(i+1,t) for i,t in enumerate(legend))+'</div>'
    ms=re.findall(r'<b class="mk" style="left:(-?\d+)px;top:(-?\d+)px">(\d+)</b>',inner)
    inner=re.sub(r'<b class="mk" style="[^"]*">\d+</b>','',inner)
    g=''
    for x,y,n in ms:
        x=int(x)+10;y=int(y)+10
        ty=y-12
        g+='<div class="ann-l" style="left:%dpx;top:%dpx;width:%dpx"></div><div class="ann-d" style="left:%dpx;top:%dpx"></div><div class="ann" style="left:%dpx;top:%dpx">%s</div>'%(x,y,375+16-x,x,y,375+18,ty,n)
    return '<div class="col"><div class="cap">%s</div><div class="phw" style="position:relative"><div class="ph %s"><div class="sb"><span>9:41</span><span>●●● 100%%</span></div>%s</div><div class="gut2" style="position:absolute;left:0;top:0;width:0;height:0;z-index:70">%s</div></div>%s</div>'%(title,cls,inner,g,lg)
def mk(n,x,y): return '<b class="mk" style="left:%dpx;top:%dpx">%d</b>'%(x,y,n)
def tabbar(items,on,badge=None):
    h='<div class="tab g1">'
    for i,(ic,t) in enumerate(items):
        b=''
        if badge and i in badge: b='<em class="%s">%s</em>'%badge[i]
        h+='<div class="%s"><u>%s</u>%s%s</div>'%('on' if i==on else '',ic,t,b)
    return h+'</div>'
def seg(items,on):
    return '<div class="seg g2">'+''.join('<b class="%s">%s</b>'%('on' if i==on else '',t) for i,t in enumerate(items))+'</div>'
def write(name,frames):
    html='<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="v2.css"><style>%s</style></head><body><div class="board">%s</div></body></html>'%(CSS,''.join(frames))
    open(name+'.html','w',encoding='utf-8').write(html)
    out=os.path.abspath('../'+name+'.png')
    n=len(frames)
    w=40*2+n*(375+46)+(n-1)*40+n*20
    subprocess.run(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','--headless=new','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=1','--window-size=%d,1040'%w,'--screenshot='+out,'file://'+os.path.abspath(name+'.html')],capture_output=True)
    print(out)

CSS+='''
.uk{margin:0;border-radius:24px;padding:14px 16px 0;overflow:hidden}
.uk .top{display:flex;align-items:center;min-height:24px}
.uk .br{font-size:13px;font-weight:700;letter-spacing:2px;color:rgba(255,255,255,.92)}
.uk .rl{margin-left:auto;height:24px;line-height:24px;padding:0 13px;border-radius:12px;font-size:12px;font-weight:600;background:rgba(255,255,255,.2);border:1px solid rgba(255,255,255,.45);box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
.uk .mid{display:flex;align-items:center;gap:12px;margin-top:12px}
.uk .av{flex:none;width:48px;height:48px;border-radius:50%;background:linear-gradient(145deg,rgba(255,255,255,.4),rgba(255,255,255,.12));border:1px solid rgba(255,255,255,.6);box-shadow:inset 0 1px 0 rgba(255,255,255,.7);display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:700}
.uk .id{min-width:0;flex:1}
.uk .og{font-size:13px;color:rgba(255,255,255,.92);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.uk .nm{font-size:22px;font-weight:700;line-height:1.25;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.uk .strip{margin:14px -16px 0;justify-content:space-between}
.lite .uk .rl{background:#5C6A6C;border:0;box-shadow:none}.lite .uk .av{background:#5C6A6C;border:0;box-shadow:none}
'''

def uc(unit,name,role,ph,brand=True,ini=None):
    show=brand and unit!='山晋国贸'
    top='<div class="top">%s<span class="rl">%s</span></div>'%('<span class="br">山晋国贸</span>' if show else '',role)
    og='<div class="og">%s</div>'%unit if unit else ''
    return '<div class="card2 dk uk">'+top+'<div class="mid"><div class="av">%s</div><div class="id">%s<div class="nm">%s</div></div></div><div class="strip"><span>%s</span><span>账号资料 ›</span></div></div>'%(ini or name[0],og,name,ph)


CSS+='''
.ph{background:radial-gradient(200px 180px at 78% 8%,rgba(255,255,255,.85),transparent 70%),radial-gradient(240px 200px at 10% 26%,rgba(96,124,110,.38),transparent 70%),radial-gradient(260px 220px at 92% 40%,rgba(255,255,255,.70),transparent 70%),radial-gradient(300px 260px at 6% 70%,rgba(181,155,98,.30),transparent 70%),radial-gradient(240px 200px at 80% 94%,rgba(100,116,136,.30),transparent 70%),linear-gradient(165deg,#F2F0EC 0%,#E8E5E0 58%,#DEDAD3 100%)}
.dk,.brand,.ac .top,.tile{background:var(--noise),radial-gradient(70% 55% at 14% 0%,rgba(255,255,255,.34),rgba(255,255,255,0) 70%),radial-gradient(60% 50% at 92% 100%,rgba(255,255,255,.14),rgba(255,255,255,0) 70%),linear-gradient(180deg,rgba(255,255,255,.22) 0%,rgba(255,255,255,.04) 42%,rgba(10,14,18,.26) 100%),linear-gradient(160deg,rgba(78,92,98,.74),rgba(48,60,66,.66))!important;backdrop-filter:blur(14px) saturate(1.9);-webkit-backdrop-filter:blur(14px) saturate(1.9);border:1px solid rgba(255,255,255,.55)!important;box-shadow:inset 0 2.5px 0 rgba(255,255,255,.80),inset 0 3.5px 3px rgba(255,255,255,.22),inset 1px 0 0 rgba(255,255,255,.34),inset -1px 0 0 rgba(255,255,255,.14),inset 0 -2px 0 rgba(8,12,16,.40),inset 0 -8px 12px rgba(8,12,16,.14),0 14px 30px rgba(30,40,46,.24)!important}
.dk::before,.tile::before{left:6%;right:6%;top:1px;height:2px;border-radius:2px;background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,1) 25%,rgba(255,255,255,.9) 70%,rgba(255,255,255,0))}
.dk .strip{background:linear-gradient(180deg,rgba(255,255,255,.06),rgba(8,12,16,.16));border-top:1px solid rgba(255,255,255,.30);box-shadow:inset 0 1px 0 rgba(255,255,255,.16)}
.ph .tile{background:var(--noise),radial-gradient(70% 55% at 14% 0%,rgba(255,255,255,.40),rgba(255,255,255,0) 70%),linear-gradient(180deg,rgba(255,255,255,.22),rgba(10,14,18,.22)),linear-gradient(160deg,rgba(92,116,104,.60),rgba(66,84,80,.46))!important}
.wc.e{background:linear-gradient(135deg,#A98078,#7B544D)}
.lite .wc.e{background:#755851!important}
'''

CSS+='''
.ac.soft .top{background:var(--noise),radial-gradient(70% 55% at 14% 0%,rgba(255,255,255,.42),rgba(255,255,255,0) 70%),linear-gradient(180deg,rgba(255,255,255,.26),rgba(255,255,255,.04) 50%,rgba(10,14,18,.12)),linear-gradient(160deg,rgba(110,124,130,.42),rgba(84,98,104,.34))!important;box-shadow:inset 0 2.5px 0 rgba(255,255,255,.75),inset 0 -2px 0 rgba(8,12,16,.28),0 8px 20px rgba(30,40,46,.12)!important}
.lite .ac.soft .top{background:#7C878A!important}
'''


# ---- 着色液态玻璃胶囊 v2（审核 10-02 夜退回重做：真透、弧形高光、两端折射亮弧）----
CSS+='''
.btn,.save{position:relative;isolation:isolate;overflow:hidden;color:#fff;text-shadow:0 1px 1.5px rgba(16,30,22,.40);
 background:linear-gradient(180deg,rgba(98,128,112,.60),rgba(48,74,60,.64));
 backdrop-filter:blur(20px) saturate(1.6);-webkit-backdrop-filter:blur(20px) saturate(1.6);
 box-shadow:inset 0 1.5px 0 rgba(255,255,255,.55),inset 0 -1px 0 rgba(10,26,18,.28),inset 0 0 0 1px rgba(255,255,255,.26),0 8px 18px rgba(30,36,40,.16),0 1px 3px rgba(30,36,40,.12);transition:none}
.btn::before,.save::before{content:'';position:absolute;z-index:-1;inset:1px;border-radius:inherit;background:linear-gradient(180deg,rgba(255,255,255,.58),rgba(255,255,255,0) 48%)}
.btn::after,.save::after{content:'';position:absolute;z-index:-1;inset:0;border-radius:inherit;box-shadow:inset 4px 0 4px -3px rgba(255,255,255,.95),inset -4px 0 4px -3px rgba(255,255,255,.95),inset 0 -6px 8px -6px rgba(255,255,255,.35)}
.card2 .btn,.gl .btn,.c3 .btn,.nb .btn,.card2 .save,.gl .save,.c3 .save,.dock .save{backdrop-filter:none;-webkit-backdrop-filter:none;background:linear-gradient(180deg,rgba(98,128,112,.99),rgba(48,74,60,.99))}
.btn.dg{background:linear-gradient(180deg,rgba(150,72,58,.62),rgba(108,42,32,.66));box-shadow:inset 0 1.5px 0 rgba(255,255,255,.50),inset 0 -1px 0 rgba(48,14,10,.34),inset 0 0 0 1px rgba(255,255,255,.24),0 8px 18px rgba(60,30,26,.18),0 1px 3px rgba(30,36,40,.12)}
.card2 .btn.dg,.gl .btn.dg,.c3 .btn.dg,.nb .btn.dg{background:linear-gradient(180deg,rgba(150,72,58,.99),rgba(108,42,32,.99))}
.btn.line{color:var(--ink-g);text-shadow:0 1px 0 rgba(255,255,255,.6);background:linear-gradient(180deg,rgba(255,255,255,.44),rgba(255,255,255,.34));box-shadow:inset 0 1.5px 0 rgba(255,255,255,.95),inset 0 -1px 0 rgba(60,76,68,.18),inset 0 0 0 1px rgba(255,255,255,.7),0 6px 14px rgba(30,36,40,.12),0 1px 2px rgba(30,36,40,.08)}
.btn.out{color:var(--out);text-shadow:0 1px 0 rgba(255,255,255,.6);background:linear-gradient(180deg,rgba(255,232,226,.46),rgba(214,150,138,.24));box-shadow:inset 0 1.5px 0 rgba(255,255,255,.95),inset 0 -1px 0 rgba(120,50,40,.20),inset 0 0 0 1px rgba(255,255,255,.65),0 6px 14px rgba(60,30,26,.10),0 1px 2px rgba(30,36,40,.08)}
.card2 .btn.line,.gl .btn.line,.c3 .btn.line,.nb .btn.line{background:linear-gradient(180deg,rgba(252,252,250,.99),rgba(244,244,241,.99))}
.btn.line::before,.btn.out::before{background:linear-gradient(180deg,rgba(255,255,255,.80),rgba(255,255,255,0) 50%)}
.btn.line::after,.btn.out::after{box-shadow:inset 4px 0 4px -3px #fff,inset -4px 0 4px -3px #fff,inset 0 -6px 8px -6px rgba(60,76,68,.18)}
.btn.dis,.save.off{opacity:1;text-shadow:none;color:rgba(255,255,255,.88);background:linear-gradient(180deg,rgba(128,136,132,.46),rgba(96,104,100,.50));filter:saturate(.3) contrast(.86);box-shadow:inset 0 1px 0 rgba(255,255,255,.45),inset 0 -1px 0 rgba(30,36,34,.18),inset 0 0 0 1px rgba(255,255,255,.22),0 2px 6px rgba(30,36,40,.08)}
.btn.dis::before,.save.off::before{opacity:.65}.btn.dis::after,.save.off::after{opacity:.6}
.btn.press{transform:scale(.97);background:linear-gradient(180deg,rgba(78,106,92,.74),rgba(40,64,52,.76));box-shadow:inset 0 2px 4px rgba(10,26,18,.30),inset 0 0 0 1px rgba(255,255,255,.18),0 2px 5px rgba(30,36,40,.12)}
.btn.press::before{display:none}
.btn.press::after{box-shadow:inset 2px 0 2px -1.5px rgba(255,255,255,.55),inset -2px 0 2px -1.5px rgba(255,255,255,.55)}
.btn.dg.press{background:linear-gradient(180deg,rgba(128,58,46,.76),rgba(92,34,26,.78))}
.seg{background:rgba(255,255,255,.30);box-shadow:inset 0 1px 3px rgba(40,44,48,.16),inset 0 0 0 1px rgba(255,255,255,.45)}
.seg b.on,.tab div.on{position:relative;isolation:isolate;overflow:hidden;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.30));backdrop-filter:blur(12px) saturate(1.8);-webkit-backdrop-filter:blur(12px) saturate(1.8);box-shadow:inset 0 1.5px 0 #fff,inset 0 -1px 0 rgba(60,76,68,.16),inset 0 0 0 1px rgba(255,255,255,.7),0 4px 12px rgba(40,44,48,.18),0 1px 2px rgba(40,44,48,.10)}
.seg b.on::before,.tab div.on::before{content:'';position:absolute;z-index:-1;inset:1px;border-radius:inherit;background:linear-gradient(180deg,rgba(255,255,255,.85),rgba(255,255,255,0) 50%)}
.seg b.on::after,.tab div.on::after{content:'';position:absolute;z-index:-1;inset:0;border-radius:inherit;box-shadow:inset 4px 0 4px -3px #fff,inset -4px 0 4px -3px #fff}
.lite .btn,.lite .save{background:#46594E;backdrop-filter:none;-webkit-backdrop-filter:none;filter:none;box-shadow:inset 0 1px 0 rgba(255,255,255,.42);text-shadow:none;color:#fff}.lite .btn::before,.lite .btn::after,.lite .save::before,.lite .save::after,.lite .seg b.on::before,.lite .seg b.on::after,.lite .tab div.on::before,.lite .tab div.on::after{display:none}
.lite .btn.dg{background:#7C4338}
.lite .btn.line{color:var(--ink-g)}.lite .btn.out{color:var(--out)}
.lite .btn.line,.lite .btn.out{background:#F6F6F4;box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px #D2D4D2}
.lite .btn.dis,.lite .save.off{opacity:.5;filter:none}
.lite .seg{background:#F3F0EB;box-shadow:none}
.lite .seg b.on,.lite .tab div.on{background:#fff;backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px #C4C6C6}
'''

CSS+='''
/* 卡内不透底（审核 10-03）：整颗盖住背后字，玻璃感靠高光/内亮边/端弧 */
.card2 .btn.dis,.gl .btn.dis,.c3 .btn.dis,.nb .btn.dis,.card2 .save.off,.gl .save.off,.c3 .save.off,.dock .save.off{background:linear-gradient(180deg,rgba(160,168,164,.99),rgba(132,140,136,.99))}
.card2 .btn.press,.gl .btn.press,.c3 .btn.press,.nb .btn.press{background:linear-gradient(180deg,rgba(78,106,92,.97),rgba(40,64,52,.98))}
.card2 .btn.dg.press,.gl .btn.dg.press,.c3 .btn.dg.press,.nb .btn.dg.press{background:linear-gradient(180deg,rgba(128,58,46,.97),rgba(92,34,26,.98))}
.btn.press,.btn.dg.press{box-shadow:inset 0 3px 6px rgba(10,26,18,.38),inset 0 0 0 1px rgba(255,255,255,.18),0 1px 3px rgba(30,36,40,.12)}
.fadeb{position:absolute;left:0;right:0;bottom:0;height:150px;z-index:15;pointer-events:none;background:linear-gradient(180deg,rgba(228,224,217,0),rgba(228,224,217,.97) 62%)}
.lite .card2 .btn,.lite .gl .btn,.lite .c3 .btn,.lite .nb .btn,.lite .dock .save,.lite .card2 .save,.lite .gl .save{background:#46594E}
.lite .card2 .btn.dg,.lite .gl .btn.dg,.lite .c3 .btn.dg,.lite .nb .btn.dg{background:#7C4338}
.lite .card2 .btn.line,.lite .gl .btn.line,.lite .c3 .btn.line,.lite .nb .btn.line{background:#F6F6F4}
.lite .card2 .btn.dis,.lite .gl .btn.dis,.lite .c3 .btn.dis,.lite .nb .btn.dis,.lite .card2 .save.off,.lite .gl .save.off,.lite .dock .save.off{background:#46594E;opacity:.5}
.lite .card2 .btn.press,.lite .gl .btn.press,.lite .c3 .btn.press,.lite .nb .btn.press{background:#3A4C42}
.lite .card2 .btn.dg.press,.lite .gl .btn.dg.press,.lite .c3 .btn.dg.press,.lite .nb .btn.dg.press{background:#6B382F}
.lite .fadeb{background:linear-gradient(180deg,rgba(228,224,217,0),rgba(228,224,217,.98) 62%)}
.lite .card2 .btn.out,.lite .gl .btn.out,.lite .c3 .btn.out,.lite .nb .btn.out{background:#F6F6F4}
.btn::after,.save::after,.seg b.on::after,.tab div.on::after{-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 30%,#000 70%,transparent 100%);mask-image:linear-gradient(180deg,transparent 0,#000 30%,#000 70%,transparent 100%)}
.ac .top{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;border-radius:22px 22px 0 0}
.ac.soft .top,.ac .top:only-child{border-radius:22px;border-bottom-color:transparent!important}
'''
CSS+='''
.nq{display:grid;grid-template-columns:repeat(var(--c,3),1fr)}
.nq>div{border-left:1px solid var(--line);padding-left:10px;min-width:0}.nq>div:first-child{border-left:0;padding-left:0}
.nq small{display:block;font-size:10.5px;color:var(--ink3);font-weight:600;line-height:1.3}
.nq b{display:block;font-size:16px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.3;color:var(--ink);white-space:nowrap}.nq b u{text-decoration:none;font-size:11px;font-weight:600;color:var(--ink3);margin-left:2px}
.nq b.up{color:var(--ink-g)}.nq b.dn{color:var(--out)}
.mr{display:flex;align-items:baseline;width:100%}.mr>i{font-style:normal;margin-left:auto;font-size:20px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--ink)}.mr>i u{text-decoration:none;font-size:11px;font-weight:600;color:var(--ink3);margin-left:2px}
.mr>em{font-style:normal;margin-left:auto;font-size:12px;font-weight:600;color:var(--ink3);font-variant-numeric:tabular-nums}
.mr2{display:flex;align-items:baseline;gap:8px;margin-left:auto}.mr2 small{font-size:12px;color:var(--ink3);font-weight:600;font-variant-numeric:tabular-nums}.mr2 b{font-size:15px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--ink)}
.gcap{display:inline-block;height:18px;line-height:18px;padding:0 8px;border-radius:9px;background:rgba(255,255,255,.62);border:1px solid rgba(255,255,255,.8);box-shadow:inset 0 1px 0 rgba(255,255,255,.95),0 1px 2px rgba(30,36,40,.08);font-size:10.5px;font-weight:600;color:var(--ink2);white-space:nowrap;font-variant-numeric:tabular-nums}
'''
