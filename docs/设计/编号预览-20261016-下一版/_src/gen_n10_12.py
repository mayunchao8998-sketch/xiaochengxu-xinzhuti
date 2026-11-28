# -*- coding: utf-8 -*-
# N10 头像动起来 / N11 提醒卡删除 / N12 等待边缘光。只新增本目录文件。
import sys, os, base64, io, subprocess
sys.path.insert(0,'/Users/machao/Desktop/小程序-新主体/docs/设计/编号预览-20261015/G/_src')
import glib
from glib import ph,fr,row,cells,C,g,CH,W,H
from PIL import Image
OUT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
RIG='/Users/machao/Desktop/小程序-新主体/miniprogram/images/ai-rig/'
def b64(n):
    im=Image.open(RIG+n).convert('RGBA').resize((225,300),Image.LANCZOS); b=io.BytesIO(); im.save(b,'PNG',optimize=True); return base64.b64encode(b.getvalue()).decode()
HEAD=b64('ai-head.png'); TORSO=b64('ai-torso.png')

CSS=glib.CSS+'''
.ph{height:720px}
html.shot .edge{animation:none!important}
html.shot *,html.shot *::before,html.shot *::after{animation-play-state:paused!important}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
.hero{position:relative;display:flex;justify-content:center;margin-top:6px}
.gico{position:relative;width:100px;height:100px;border-radius:50%;overflow:hidden;display:flex;align-items:center;justify-content:center;
background:linear-gradient(180deg,rgba(255,255,255,.78),rgba(255,255,255,.5));backdrop-filter:blur(30px) saturate(1.5);
box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(120,108,92,.16),0 10px 30px -6px rgba(60,50,40,.14)}
.hero.sm .gico{width:75px;height:75px}
.aura{position:absolute;left:50%;top:50%;width:100px;height:100px;margin:-50px 0 0 -50px;border-radius:50%;
background:radial-gradient(circle,rgba(62,111,216,.42),rgba(139,92,246,.20) 52%,rgba(139,92,246,0) 72%);transform:scale(1.35);opacity:.5}
.mk{position:relative;width:75px;height:100px;flex:none}
.mk img{position:absolute;left:0;top:0;width:75px;height:100px;display:block}
.mk .tor{transform-origin:50% 90%}.mk .hd{transform-origin:50% 54%}
.hero.sm .mk{width:56px;height:75px}.hero.sm .mk img{width:56px;height:75px}
/* 动效：一个 6 秒周期，三层各自循环，页面隐藏时停（live=false） */
.mv .mk{animation:mkf 3s ease-in-out infinite;animation-delay:calc(-1*var(--t,0s))}
.mv .tor{animation:mkb 3s ease-in-out infinite;animation-delay:calc(-1*var(--t,0s))}
.mv .hd{animation:mkh 6s ease-in-out infinite;animation-delay:calc(-1*var(--t,0s))}
.mv .aura{animation:aur 3s ease-in-out infinite;animation-delay:calc(-1*var(--t,0s))}
@keyframes mkf{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes mkb{0%,100%{transform:scaleY(1)}50%{transform:scaleY(1.012)}}
@keyframes mkh{0%,60%,76%,100%{transform:rotate(0) translateY(0)}20%{transform:rotate(-2.4deg)}45%{transform:rotate(2deg)}68%{transform:rotate(3deg) translateY(2.2px)}}
@keyframes aur{0%,100%{transform:scale(1.35);opacity:.45}50%{transform:scale(1.62);opacity:.85}}
.gt{text-align:center;font-size:24px;font-weight:600;margin-top:8px;letter-spacing:-.3px}
.rmh{display:flex;justify-content:space-between;align-items:center;margin:12px 20px 0 20px;font-size:13px;color:#43464A}
.rmh em{font-style:normal;font-variant-numeric:tabular-nums}
.rr{display:flex;align-items:flex-start;margin:8px 12px 0 12px;position:relative}
.rr .no{flex:none;width:20px;height:20px;line-height:20px;text-align:center;margin:12px 6px 0 0;border-radius:50%;font-size:11px;font-weight:600;font-style:normal;color:#43464A;background:rgba(95,99,104,.14)}
.rc{flex:1;min-width:0;position:relative;padding:10px 12px 8px;border-radius:20px;
background:linear-gradient(165deg,rgba(176,136,58,.20),rgba(255,255,255,.42) 62%);border:1px solid rgba(255,255,255,.75);backdrop-filter:blur(24px);
box-shadow:inset 0 1px 0 #fff,0 8px 22px rgba(122,101,64,.12)}
.rc .rt{display:flex;align-items:center;gap:7px;font-size:13.5px;font-weight:600;padding-right:26px}
.rc .rt i{flex:none;width:16px;height:16px;line-height:16px;text-align:center;border-radius:50%;background:rgba(122,95,46,.22);color:#7A5F2E;font-size:11px;font-style:normal}
.rc .cells{margin:4px 0 0}.rc .ce{padding:3px 0}.rc .ce .n{font-size:15px;margin-top:1px}.rc .ce .l{font-size:10.5px}
.rc .rf{display:flex;align-items:center;margin-top:4px;font-size:10.5px;color:#5F6368}.rc .rf span:first-child{flex:1}
.rc .pb{height:28px;padding:0 14px;font-size:12.5px;border-radius:14px}
/* 删除键：玻璃小圆，× 用两条线画，热区 ::after 扩到 44px */
.xb{position:absolute;right:8px;top:8px;width:22px;height:22px;border-radius:50%;
background:linear-gradient(180deg,rgba(255,255,255,.82),rgba(255,255,255,.46));border:.5px solid rgba(255,255,255,.85);backdrop-filter:blur(12px);
box-shadow:inset 0 1px 0 #fff,0 2px 6px rgba(60,66,72,.16);cursor:pointer;transition:transform .16s ease-out,background .16s}
.xb::before,.xb::after{content:'';position:absolute;left:50%;top:50%;width:10px;height:1.5px;margin:-.75px 0 0 -5px;border-radius:1px;background:#5F6368;transform:rotate(45deg)}
.xb::after{transform:rotate(-45deg)}
.xb i{position:absolute;left:-11px;top:-11px;right:-11px;bottom:-11px}
.xb:active,.xb.pr{transform:scale(.88);background:linear-gradient(180deg,rgba(255,255,255,.95),rgba(255,255,255,.7))}
.xb.pr::before,.xb.pr::after{background:#8A3A34}
.rr.out{transition:opacity .22s ease-out,transform .28s cubic-bezier(.2,.8,.2,1),max-height .28s cubic-bezier(.2,.8,.2,1) .06s,margin .28s .06s;opacity:0;transform:translateX(28px);max-height:0!important;margin-top:0;overflow:hidden}
.rr{max-height:140px}
.tst{position:absolute;left:50%;transform:translateX(-50%);bottom:90px;display:flex;align-items:center;gap:14px;height:38px;padding:0 8px 0 16px;border-radius:19px;font-size:13px;white-space:nowrap;
background:linear-gradient(180deg,rgba(255,255,255,.88),rgba(255,255,255,.56));border:1px solid rgba(255,255,255,.8);backdrop-filter:blur(24px);box-shadow:inset 0 1px 0 #fff,0 8px 22px rgba(60,66,90,.16);transition:opacity .2s}
.tst b{font-weight:600;color:#3E6FD8;padding:6px 10px}
.tst.hide{opacity:0;pointer-events:none}
.none{text-align:center;font-size:13px;color:#5F6368;margin-top:40px}
.ib{position:absolute;z-index:8;left:14px;right:14px;bottom:26px;height:52px;border-radius:26px;display:flex;align-items:center;padding:0 8px 0 18px;font-size:14px;color:#80848A;background:linear-gradient(180deg,rgba(255,255,255,.88),rgba(255,255,255,.58));border:1px solid rgba(255,255,255,.8);backdrop-filter:blur(24px);box-shadow:inset 0 1px 0 #fff,0 8px 22px rgba(60,66,90,.13)}
.ib s{margin-left:auto;width:36px;height:36px;border-radius:50%;background:linear-gradient(180deg,#7A8693,#5C6672);color:#fff;text-align:center;line-height:36px;text-decoration:none}
.ib s.stop::after{content:'';display:inline-block;width:11px;height:11px;border-radius:2.5px;background:#fff;vertical-align:middle}
.um{margin:14px 14px 0 auto;width:fit-content;max-width:78%;padding:10px 14px;border-radius:18px;font-size:14px;background:linear-gradient(180deg,rgba(255,255,255,.8),rgba(255,255,255,.5));border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff,0 2px 8px rgba(60,66,90,.07)}
.wait{display:flex;align-items:center;height:26px;margin:20px 20px 0}
.wdot{width:10px;height:10px;border-radius:50%;background:#3E6FD8;box-shadow:0 0 0 4px rgba(62,111,216,.18);animation:wb 1.6s ease-in-out infinite;animation-delay:calc(-1*var(--t,0s))}
@keyframes wb{0%,100%{transform:scale(.7);opacity:.55}50%{transform:scale(1);opacity:1}}
/* N12 边缘光：描边环＋内向柔光，conic 彩带整体旋转，亮度呼吸 */
.edge{position:absolute;inset:0;border-radius:42px;pointer-events:none;z-index:5;overflow:hidden;animation:edgein .6s ease-out both}
.edge .gl,.edge .gw{position:absolute;inset:0}
.edge .rg,.edge .m{position:absolute;inset:0;border-radius:42px;overflow:hidden;
-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
.edge .rg{padding:5px}.edge .gl{filter:blur(14px);opacity:.6}.edge .gl .m{padding:16px}.edge .gw{filter:blur(26px);opacity:.26}.edge .gw .m{padding:30px}
.edge .sp{position:absolute;left:50%;top:50%;width:900px;height:900px;margin:-450px 0 0 -450px;
background:conic-gradient(from 0deg,#3E7BF0,#8B5CF6 22%,#F0589B 46%,#FF9A3C 62%,#F0589B 74%,#8B5CF6 86%,#3E7BF0);animation:spin 7s linear infinite;animation-delay:calc(-1*var(--t,0s))}
.edge .gl .sp{animation-duration:11s;animation-direction:reverse;animation-delay:calc(-1*var(--t,0s)*1.3)}
.edge .gw .sp{animation-duration:15s;animation-delay:calc(-1*var(--t,0s)*.7)}
.edge .gl,.edge .gw{animation:brt 2.8s ease-in-out infinite;animation-delay:calc(-1*var(--t,0s))}
.edge .gw{animation-name:brw}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes brt{0%,100%{opacity:.35}50%{opacity:.7}}
@keyframes brw{0%,100%{opacity:.14}50%{opacity:.34}}
@keyframes edgein{from{opacity:0}to{opacity:1}}
.lite .edge{animation:none;border-radius:42px;box-shadow:inset 0 0 0 1px rgba(110,100,190,.38),inset 0 0 28px 4px rgba(120,110,200,.26)}
.lite .edge .rg,.lite .edge .gl,.lite .edge .gw{display:none}
/* 静止角色在 .lite：无动效、无光晕 */
.lite .gico,.lite .rc,.lite .tst,.lite .xb,.lite .ib,.lite .um{background:#FAFAF8!important;backdrop-filter:none!important;box-shadow:none!important;border:.5px solid rgba(60,66,72,.22)!important}
.lite .aura{display:none}.lite .mv .mk,.lite .mv .tor,.lite .mv .hd{animation:none}
.lite .rc .pb{background:#43464A!important;color:#fff}.lite .rc .rt i{background:#EEEEEC;color:#43464A}
.lite .rr .no{background:#EEEEEC}
.pose{display:flex;gap:6px;justify-content:center;margin-top:10px}.pose figure{display:flex;flex-direction:column;align-items:center;gap:8px;font-size:11px;color:#5F6368;width:160px;text-align:center}
.pose .gico{width:100px;height:100px}.pose .mk{margin:0}
.pose .mv .mk{animation:none}
.pose .mv .tor{animation:none}
'''
SCRIPT='<script>if(location.hash==="#shot")document.documentElement.classList.add("shot")</script>'
def rig(mv=False,t=0,sm=False,aura=True):
    st=' style="--t:%ss"'%t if mv else ''
    return ('<div class="hero %s %s"%s>%s<div class=gico><div class=mk><img class=tor src="data:image/png;base64,%s"><img class=hd src="data:image/png;base64,%s"></div></div></div>'
            %('sm' if sm else '','mv' if mv else '',st,'<div class=aura></div>' if (mv and aura) else '',TORSO,HEAD))
def page(title,meta,body): return '<!doctype html><meta charset=utf-8><style>%s</style><h1>%s</h1><div class=meta>%s</div>%s%s'%(CSS,title,meta,body,SCRIPT)
def shot(name,title,meta,body,n):
    p=os.path.join(OUT,name+'.html'); open(p,'w',encoding='utf-8').write(page(title,meta,body))
    subprocess.run([CH,'--headless=new','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=2','--window-size=%d,%d'%(W(n),H(1)),'--screenshot='+os.path.join(OUT,name+'.png'),'file://'+p+'#shot'],check=True,capture_output=True)

CARDS=[('三级螺纹 18 压库 41 天，占用资金偏高',[('在库','126.000 吨'),('库龄','41 天'),('占用资金','62.400 万')],'库龄表','看建议'),
       ('盘螺 8 到货比计划晚 2 天',[('计划到货','10-14'),('预计到货','10-16'),('待收','60.000 吨')],'采购到货','看到货'),
       ('12×9 比上周跌价 40 元/吨',[('今天','3,860 元'),('上周','3,900 元'),('在库','38.500 吨')],'价格走势','看走势')]
def card(i,c,x=True,pr=False,style=''):
    cs=cells(*[C(a,b) for a,b in c[1]],cls='c3')
    return ('<div class=rr style="%s"><i class=no>%d</i><div class=rc><div class=rt><i>!</i>%s</div>%s<div class=rf><span>出处 › %s</span><span class=pb>%s</span></div>%s</div></div>'
            %(style,i,c[0],cs,c[2],c[3],('<div class="xb %s" role=button aria-label="删除"><i></i></div>'%('pr' if pr else '')) if x else ''))
def welcome(hero,cards,title_n,cnt,extra='',empty=False):
    h='<div class=sec></div>'
    body=hero+'<div class=gt>晚上好</div>'
    if empty: body+='<div class=none>眼下无事，有新的我盯着</div>'
    else: body+='<div class=rmh><span>今天的 %d 条</span><em>%d / 3</em></div>'%(title_n,cnt)+cards
    body+=extra+'<div class=ib>问点什么<s>↑</s></div>'
    return body
# ---------------- N10
def pose(cap,t):
    return '<figure>%s%s</figure>'%(rig(True,t,aura=False).replace('class="hero  mv"','class="hero mv"'),cap)
def n10():
    mini=lambda c,t:'<figure><div class=mv style="--t:%ss"><div class=gico><div class=mk><img class=tor src="data:image/png;base64,%s"><img class=hd src="data:image/png;base64,%s"></div></div></div>%s</figure>'%(t,TORSO,HEAD,c)
    cs=''.join(card(i+1,c,x=False) for i,c in enumerate(CARDS))
    f1=ph('AI 助手',welcome(rig(False),cs,3,3))
    f2=ph('AI 助手',welcome(rig(True,4.08),cs,3,3))
    strip='<div class=pose>'+mini('0 秒　站定',0)+mini('1.2 秒　左倾',1.2)+mini('2.7 秒　右倾',2.7)+mini('4.08 秒　点头',4.08)+'</div>'
    grid='<div class=pose style="flex-wrap:wrap;margin-top:40px;gap:22px 8px">'+mini('0 秒　站定',0)+mini('1.2 秒　左倾 2.4 度',1.2)+mini('2.7 秒　右倾 2 度',2.7)+mini('4.08 秒　点头 3 度并下沉 2 像素',4.08)+'</div>'
    f3=ph('AI 助手',grid)
    f4=ph('AI 助手',welcome(rig(False),cs,3,3),lite=True)
    body=row(fr('a　现状＝静止（对照）',f1),fr('b　动作中，4.08 秒：点头峰值，身体上浮 3 像素，光晕在最亮',f2),fr('c　一个周期里四个姿态并排对照',f3),fr('d　.lite 降级：不动、无光晕、实色＋细线',f4))
    shot('N10-头像动起来','N10　头像动起来（问 AI 欢迎区）','上浮 3 秒、呼吸 3 秒、头部倾斜与点头 6 秒，三层各自循环；减弱动态效果或 .lite 时全部静止；页面隐藏时停',body,4)
# ---------------- N11
def n11():
    # 帧 a：可真点
    live='<div class=live>'+''.join(card(i+1,c) for i,c in enumerate(CARDS))+'</div>'
    fa=ph('AI 助手',welcome(rig(False,sm=True),live,3,3,extra='<div class="tst hide" id=tst>已删除 1 条<b id=undo>撤销</b></div>').replace('<div class=rmh><span>','<div class=rmh id=rmh><span id=rmt>',1).replace('<em>3 / 3</em>','<em id=rmc>3 / 3</em>',1).replace('<div class=gt>晚上好</div>','<div class=gt>晚上好</div><div class=none id=none style="display:none">眼下无事，有新的我盯着</div>',1))
    hero=rig(False,sm=True)
    cs=[card(i+1,c) for i,c in enumerate(CARDS)]
    fb=ph('AI 助手',welcome(hero,cs[0]+card(2,CARDS[1],pr=True,style='opacity:.5;transform:translateX(18px) scale(.97)')+cs[2],3,3))
    two=card(1,CARDS[0])+card(2,CARDS[2])
    fc=ph('AI 助手',welcome(hero,two,2,2,extra='<div class=tst>已删除 1 条<b>撤销</b></div>'))
    fd=ph('AI 助手',welcome(hero,'',0,0,empty=True))
    fe=ph('AI 助手',welcome(hero,two,2,2,extra='<div class=tst>已删除 1 条<b>撤销</b></div>'),lite=True)
    body=row(fr('a　默认，可真点右上 ×（html 里能点、能撤销）',fa),fr('b　按下 ×：键缩 .88、× 转赤陶；该卡右滑淡出，下面的卡补上',fb),fr('c　删完一条：序号重排，标题变「今天的 2 条」，底部撤销条 4 秒',fc),fr('d　全删光：空态用现有「眼下无事」一行',fd),fr('e　.lite 降级：实色＋细线，无模糊无投影',fe))
    js='''<script>(function(){var live=document.querySelector('.live');if(!live)return;var tst=document.getElementById('tst'),timer,last=null;
function sync(){var rs=live.querySelectorAll('.rr:not(.out)');rs.forEach(function(r,i){r.querySelector('.no').textContent=i+1});
document.getElementById('rmt').textContent='今天的 '+rs.length+' 条';document.getElementById('rmc').textContent=rs.length+' / 3';
document.getElementById('none').style.display=rs.length?'none':'';document.getElementById('rmh').style.display=rs.length?'':'none'}
live.addEventListener('click',function(e){var x=e.target.closest('.xb');if(!x)return;var r=x.closest('.rr');var idx=Array.prototype.indexOf.call(live.children,r);
r.style.maxHeight=r.offsetHeight+'px';void r.offsetHeight;r.classList.add('out');last={el:r,idx:idx};sync();tst.classList.remove('hide');clearTimeout(timer);
timer=setTimeout(function(){tst.classList.add('hide');if(last){last.el.remove();last=null}},4000)});
document.getElementById('undo').addEventListener('click',function(){if(!last)return;last.el.classList.remove('out');last.el.style.maxHeight='';last=null;tst.classList.add('hide');clearTimeout(timer);sync()});
})()</script>'''
    p=os.path.join(OUT,'N11-提醒卡删除.html'); open(p,'w',encoding='utf-8').write(page('N11　提醒卡删除（今天的 N 条）','右上玻璃圆形 ×，热区扩到 44 像素；删后卡右滑淡出、余下上移、序号与计数随之变；底部撤销条 4 秒；删光为空态',body)+js)
    subprocess.run([CH,'--headless=new','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=2','--window-size=%d,%d'%(W(5),H(1)),'--screenshot='+os.path.join(OUT,'N11-提醒卡删除.png'),'file://'+p+'#shot'],check=True,capture_output=True)
# ---------------- N12
def edge(t): return '<div class=edge style="--t:%ss"><div class=gw><div class=m><div class=sp></div></div></div><div class=gl><div class=m><div class=sp></div></div></div><div class=rg><div class=sp></div></div></div>'%t
def n12(t,lt=False):
    inner='<div class=um>这周补 200 吨三级螺纹，钱够吗</div><div class=wait style="--t:%ss"><div class=wdot></div></div><div class=ib style="color:#80848A">问点什么<s class=stop></s></div>'%t
    f=ph('AI 助手',inner+edge(t),lite=lt)
    return f
def build12():
    body=row(fr('a　思考中，1.2 秒：蓝紫在上、粉橙在下沿，亮度偏高',n12(1.2)),fr('b　思考中，4.6 秒：色带已转过约 235 度，粉橙到了顶部，亮度回落',n12(4.6)),fr('c　.lite 降级：静态柔边，无动画无模糊',n12(0,True)))
    shot('N12-等待边缘光','N12　等待光效（照 Apple Intelligence 的全屏边缘光重画）','沿屏幕圆角的蓝、紫、粉、橙流动彩带：10rpx 实环＋约 64rpx 内向柔光＋更宽的淡外晕，色带 7 秒一圈、柔光反向 11 秒一圈，亮度 2.8 秒呼吸；不挡点按，输入框在光之上',body,3)
n10(); n11(); build12()
