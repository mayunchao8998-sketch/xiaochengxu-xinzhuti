# -*- coding: utf-8 -*-
# N13-v3：在 v2 基础上只加动效；读 v2 的 CSS 与卡片 HTML，不改 v2 文件。同时输出 GIF 用的页面到 scratchpad。
import os,re,sys,subprocess
HERE=os.path.dirname(os.path.abspath(__file__)); OUT=os.path.abspath(os.path.join(HERE,'..'))
CH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
SCR=sys.argv[1] if len(sys.argv)>1 else '/tmp'
v2=open(os.path.join(OUT,'N13-v2-审批空状态AI建议着色与动效.html'),encoding='utf-8').read()
css=v2[v2.index('<style>')+7:v2.index('</style>')]
pb=v2[v2.index('<div class=cw><div class=cp>b'):v2.index('<div class=cw><div class=cp>c')]
i=pb.index('<div class=f1'); i=pb.index('>',i)+1
inner=pb[i:-len('</div>'*4)]
seg=inner[:inner.index('<div class=done>')]
rest=inner[inner.index('<div class=done>'):]
done=rest[:rest.index('<div class="sl an"')]
rest=rest[len(done):]
sl=rest[:rest.index('<div class="sg sg2 an"')]
cards=['<div class="sg sg2 an"'+c for c in rest[len(sl):].split('<div class="sg sg2 an"')[1:]]
assert len(cards)==3
# 光扫错开：入场落定后再扫
for a,b in (('--sd:0.0s','--sd:1.6s'),('--sd:0.9s','--sd:2.5s'),('--sd:1.8s','--sd:3.4s')):
    for k in range(3):
        if a in cards[k]: cards[k]=cards[k].replace(a,b); break
cards=[c for c in cards]
f1=seg+done+sl+''.join(cards)
def phone(body): return '<div class=ph><div class=sb><b>9:41</b><span>●●● 100%%</span></div><div class=head><span class=bk>‹</span><b>待审批</b></div><div>%s</div></div>'%body
PH=phone(f1)

NEW=r'''
/* ===== v3 只加动效 ===== */
body{padding:28px 40px 30px}
.an{animation:fu3 .5s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--d,0s) - var(--t,0s))}
@keyframes fu3{from{opacity:0;transform:translateY(18px) scale(.97)}to{opacity:1;transform:none}}
.rr.an .no{animation:fu3 .5s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--d,0s) - var(--t,0s))}
/* 主数滚动：1.1 秒，逐位错开 0.07 秒，落定微弹 */
.dc{animation:rl 1.1s cubic-bezier(.16,.84,.3,1) both;animation-delay:calc(var(--d,0s) + .3s + var(--dd,0s) - var(--t,0s))}
.n .dg:nth-of-type(2){--dd:.07s}.n .dg:nth-of-type(3){--dd:.14s}.n .dg:nth-of-type(4){--dd:.21s}.n .dg:nth-of-type(5){--dd:.28s}.n .dg:nth-of-type(6){--dd:.35s}
.sg2 .ce .n{animation:stl .45s ease-out both;animation-delay:calc(var(--d,0s) + 1.55s - var(--t,0s))}
@keyframes stl{0%{transform:scale(1)}40%{transform:scale(1.06)}100%{transform:scale(1)}}
/* 玻璃高光：更宽更亮，7 秒一周期 */
.rc2::after,.sg2::after{background:linear-gradient(105deg,rgba(255,255,255,0) 28%,rgba(255,255,255,.88) 50%,rgba(255,255,255,0) 72%)}
/* 完成态：对勾画完后光晕外扩一次，圆环轻呼吸 */
.ring{position:relative;animation:pop .5s ease-out both,brth 4.2s ease-in-out infinite;animation-delay:calc(.15s - var(--t,0s)),calc(1.6s - var(--t,0s))}
@keyframes brth{0%,100%{transform:scale(1);box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(120,108,92,.16),0 10px 30px -6px rgba(60,50,40,.14)}
50%{transform:scale(1.045);box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(120,108,92,.16),0 16px 40px -4px rgba(90,112,100,.42)}}
.ring::after{content:'';position:absolute;inset:-16px;border-radius:50%;pointer-events:none;opacity:0;
background:radial-gradient(circle,rgba(90,112,100,0) 58%,rgba(90,112,100,.32) 63%,rgba(90,112,100,0) 72%);
animation:halo .7s ease-out both;animation-delay:calc(.75s - var(--t,0s))}
@keyframes halo{0%{transform:scale(.75);opacity:0}30%{opacity:1}100%{transform:scale(1.45);opacity:0}}
/* 按钮按下回弹：按下 0.92，松手 0.42 秒弹到 1.06 再落定 */
.bt{transition:transform .08s ease-out,box-shadow .08s;cursor:pointer;-webkit-user-select:none;user-select:none}
.bt.dn{transform:scale(.92)}
.bt.up{animation:bnc .42s ease-out both}
@keyframes bnc{0%{transform:scale(.92)}50%{transform:scale(1.06)}75%{transform:scale(.985)}100%{transform:scale(1)}}
/* 降级：减弱动态效果与 .lite 一律静止，对勾画完 */
.rm *,.rm *::before,.rm *::after{animation:none!important;transition:none!important}
.rm .rg1,.rm .ck1{stroke-dashoffset:0}.rm .rc2::after,.rm .sg2::after,.rm .ring::after{display:none}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}.rg1,.ck1{stroke-dashoffset:0}.ring::after{display:none}}
.lite .ring::after{display:none}.lite .ring,.lite .sg2 .ce .n,.lite .bt{animation:none!important;transition:none!important}
/* 版面 */
.row{display:flex;gap:28px;align-items:flex-start;margin-bottom:26px;flex-wrap:nowrap}
.grp{display:flex;flex-direction:column}
.gt2{font-size:13px;font-weight:600;color:#25272A;margin:0 0 3px}.gs{font-size:11.5px;color:#5F6368;margin-bottom:8px}
.frs{display:flex;gap:12px;align-items:flex-start}
.fg{display:flex;flex-direction:column;gap:5px}.fg figcaption{font-size:11px;color:#5F6368;font-variant-numeric:tabular-nums}
.fm{position:relative;overflow:hidden;border-radius:16px}.fm.pf{border-radius:22px;box-shadow:0 0 0 3px #1C1C1E}
.fi{transform-origin:0 0}
.fi .ph{box-shadow:none}
.sec3{margin:2px 0 8px;padding-top:12px;border-top:.5px solid rgba(60,66,72,.18);font-size:14px;font-weight:600}
html.shot *,html.shot *::before,html.shot *::after{animation-play-state:paused!important}
html.shot .live{--t:3.2s;--ts:2.2s}
'''
CSS=css+NEW

def fm(title,html,w,h,scale=1,t=None,ts=None,cls='',ml=0,iw=375):
    st='width:%dpx;transform:scale(%s);margin-left:%dpx;'%(iw,scale,ml)
    if t is not None: st+='--t:%ss;--ts:%ss;'%(t,t if ts is None else ts)
    return '<figure class=fg><figcaption>%s</figcaption><div class="fm %s" style="width:%dpx;height:%dpx"><div class=fi style="%s">%s</div></div></figure>'%(title,cls,w,h,st,html)
def grp(t,s,frames): return '<div class=grp><div class=gt2>%s</div><div class=gs>%s</div><div class=frs>%s</div></div>'%(t,s,''.join(frames))

# ---- 行 A：整页
S=.55; PW=int(375*S); PHh=int(720*S)
live='<div class="live"><div class=dev>%s</div></div>'%PH
A1=grp('a　落定帧','打开本网页即实时循环播放；按钮可点按试回弹',[ '<figure class=fg><figcaption>&nbsp;</figcaption>%s</figure>'%live ])
ent=[('起 0.30 秒',.3),('中 0.80 秒',.8),('中 1.30 秒',1.3),('落定 2.80 秒',2.8)]
A2=grp('b　入场依次浮入：每张 0.5 秒，间隔 0.14 秒','进页触发一次；顺序为完成态圆环、小标题、三张卡',
  [fm(c,PH,PW,PHh,S,t,ts=0 if t<2 else t,cls='pf') for c,t in ent])
A3=grp('f　静止降级：全部不动','减弱动态效果与 .lite 触发；对勾直接画完、数字直接落定',
  [fm('减弱动态效果：玻璃保留，全静止','<div class=rm>%s</div>'%PH,PW,PHh,S,cls='pf'),
   fm('.lite：实色细线，全静止','<div class=lite>%s</div>'%PH,PW,PHh,S,cls='pf')])
# ---- 行 B/C：卡 1
def c1(sd=None): return cards[0] if sd is None else re.sub(r'--sd:[\d.]+s','--sd:%s'%sd,cards[0])
def cardph(card,h): return '<div class=ph style="width:375px;height:%dpx;border-radius:20px">%s</div>'%(h,card)
CH1=200
B=grp('c　主数滚动落定：1.1 秒，逐位错开 0.07 秒，落定微弹 0.45 秒','卡浮入后触发一次；起点 0，缓出到目标值',
  [fm(c,cardph(c1(),CH1),375,CH1,1,t) for c,t in (('起 1.10 秒',1.1),('中 1.45 秒',1.45),('中 1.90 秒',1.9),('落定 3.00 秒',3.0))])
sw=[('起 0.00 秒',0.0),('中 0.40 秒',.4),('中 0.80 秒',.8),('止 1.40 秒，其余 5.60 秒静止',1.4)]
C=grp('d　玻璃高光扫过：7 秒一周期，扫过 1.2 秒，三张错开 0.9 秒','常驻循环；页面隐藏、卡离屏即停',
  [fm(c,cardph(c1('0s'),CH1),375,CH1,1,5,ts=ts) for c,ts in sw])
# ---- 行 D：对勾与呼吸
DW=190; ML=-92; DH=150
done_ph=lambda: '<div class=ph style="width:375px;height:%dpx;border-radius:20px">%s</div>'%(DH,done)
dk=[('起 0.25 秒',.25),('中 0.50 秒',.5),('中 0.70 秒',.7),('光晕 1.00 秒',1.0)]
D1=grp('e　完成态对勾描线：圆环 0.45 秒，对勾 0.30 秒，光晕外扩 0.70 秒','进页触发一次',
  [fm(c,done_ph(),DW,DH,1,t,cls='',ml=ML) for c,t in dk])
br=[('吸 0 秒',1.6),('呼 2.1 秒，放大 4.5%，光晕加深',3.7),('落 4.2 秒',5.8)]
D2=grp('g　空态图标呼吸：4.2 秒一周期','对勾画完后常驻；离屏即停',
  [fm(c,done_ph(),DW+30,DH,1,t,cls='',ml=ML-5-(0)) for c,t in br])
# ---- 行 E：按钮
def btnph(st): 
    s=cards[0]; m=re.search(r'<div class=ft>.*?</div></div>$',s,re.S)
    ft='<div class="sg sg2" style="--tc:100,128,108;--td:64,88,72"><div class=ft><span>出处 › 已处理记录</span><span class=bt style="%s">看已处理</span></div></div>'%st
    return '<div class=ph style="width:375px;height:70px;border-radius:20px">%s</div>'%ft
bf=[('静止 0 秒，1.00','transform:scale(1)'),('按下 0.08 秒，0.92','transform:scale(.92);box-shadow:inset 0 1px 0 rgba(255,255,255,.3)'),('松手 0.21 秒，过冲 1.06','transform:scale(1.06)'),('落定 0.42 秒，1.00','transform:scale(1)')]
E=grp('h　按钮按下回弹：缩到 0.92，松手 0.42 秒弹到 1.06 再落定','每次点按触发',
  [fm(c,btnph(s),270,126,1.8,ml=-405) for c,s in bf])

TITLE='N13-v3　审批空状态「AI 建议」动效加强（颜色、结构、文字同 v2）'
META='卡依次浮入 0.5 秒、间隔 0.14 秒；主数逐位滚动 1.1 秒；玻璃高光每 7 秒一道；完成态对勾描线后光晕外扩；空态图标 4.2 秒呼吸；按钮按下回弹。页面隐藏、减弱动态效果、.lite 全部静止。参照：苹果钱包卡片入场、通知堆叠浮入'
body='<h1>%s</h1><div class=meta>%s</div><div class=row>%s<div class=grp style="gap:22px">%s%s</div></div><div class=sec3>分帧</div><div class=row>%s</div><div class=row>%s</div><div class=row>%s%s</div><div class=row>%s</div>'%(TITLE,META,A1,A2,A3,B,C,D1,D2,E)
JS='''<script>if(location.hash==="#shot")document.documentElement.classList.add("shot");
document.querySelectorAll('.bt').forEach(function(b){b.addEventListener('pointerdown',function(){b.classList.remove('up');b.classList.add('dn')});
function rel(){if(b.classList.contains('dn')){b.classList.remove('dn');b.classList.add('up')}}
b.addEventListener('pointerup',rel);b.addEventListener('pointerleave',rel);b.addEventListener('animationend',function(e){if(e.animationName==='bnc')b.classList.remove('up')})});</script>'''
html='<!doctype html><meta charset=utf-8><title>N13-v3 审批空状态动效加强</title><style>%s</style>%s%s'%(CSS,body,JS)
open(os.path.join(OUT,'N13-v3-审批空状态AI建议动效加强.html'),'w',encoding='utf-8').write(html)

# ---- GIF 页（scratchpad，不进目录）
gjs='''<script>var g=parseFloat((location.hash.match(/g=([\\d.]+)/)||[0,0])[1]);document.documentElement.classList.add("shot");
var L=document.querySelector('.live');L.style.setProperty('--t',g+'s');L.style.setProperty('--ts',g+'s');
var b=document.querySelector('.bt');var u=g-5.2,s=1;
if(g>=5.1&&g<5.2)s=1-.08*(g-5.1)/.1;else if(u>=0&&u<.15)s=.92;else if(u>=.15&&u<.42+.15){var v=(u-.15)/.42;s=v<.5?.92+(1.06-.92)*(v/.5):v<.75?1.06+(.985-1.06)*((v-.5)/.25):.985+(1-.985)*((v-.75)/.25)}
b.style.transform='scale('+s+')';</script>'''
ghtml='<!doctype html><meta charset=utf-8><style>%s body{padding:12px;background:#ECE9E3}</style><body><div class="live"><div class=dev>%s</div></div>%s'%(CSS,PH,gjs)
open(os.path.join(SCR,'n13v3_gif.html'),'w',encoding='utf-8').write(ghtml)

# ---- PNG
p=os.path.join(OUT,'N13-v3-审批空状态AI建议动效加强.html'); png=os.path.join(OUT,'N13-v3-审批空状态AI建议动效加强.png')
subprocess.run([CH,'--headless=new','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=2','--window-size=1760,2600','--screenshot='+png,'file://'+p+'#shot'],check=True,capture_output=True)
from PIL import Image,ImageChops
im=Image.open(png).convert('RGB'); bg=Image.new('RGB',im.size,im.getpixel((5,5)))
bb=ImageChops.difference(im,bg).getbbox(); print(im.size,bb)
im.crop((0,0,im.size[0],min(im.size[1],bb[3]+60))).save(png)
