# -*- coding: utf-8 -*-
# 看板首页动效与光效预览。关键帧＝同一套 CSS 动画用负延迟暂停截取；动态预览＝同一套动画 JS 循环触发。
import gen
from gen import *
EASE=gen.EASE;SPR=gen.SPR
D='animation-delay:var(--d,0s);animation-fill-mode:both'
CSSK='''
.cell,.cell.lite{background:radial-gradient(78% 46% at 14% 18%,rgba(150,170,202,.30) 0%,rgba(150,170,202,0) 58%),radial-gradient(72% 46% at 90% 40%,rgba(212,162,120,.26) 0%,rgba(212,162,120,0) 58%),radial-gradient(64% 42% at 46% 88%,rgba(90,130,170,.18) 0%,rgba(90,130,170,0) 55%),linear-gradient(120deg,rgba(255,255,255,.5) 0%,rgba(255,255,255,0) 44%),linear-gradient(165deg,#F2F0EC 0%,#EAE7E2 58%,#E3DFD8 100%)}
.rc{position:relative;padding:20px;border-radius:22px;background:linear-gradient(180deg,rgba(255,255,255,.72) 0%,rgba(255,255,255,.54) 55%,rgba(255,255,255,.46) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,1),inset 0 0 0 1px rgba(255,255,255,.78),inset 0 -10px 20px -12px rgba(255,255,255,.6),0 0 0 .5px rgba(120,108,92,.16),0 1px 2px rgba(60,50,40,.04),0 10px 30px -6px rgba(60,50,40,.10)}
.k{position:relative;color:#2A251C}
.k small{display:block;font-size:11px;color:#766F65}
.k .bg{font-size:42px;font-weight:600;letter-spacing:-2px;line-height:1.05;position:relative;display:inline-block;white-space:nowrap}
.k .bg u{text-decoration:none;font-size:17px;font-weight:400;color:#8C867C;letter-spacing:0;margin-left:4px}
.k .hm{display:flex;align-items:center;margin-top:6px}
.k .bd{display:inline-flex;align-items:center;gap:4px;margin-left:8px;padding:4px 10px;border-radius:14px;font-size:11px;font-weight:500;background:rgba(118,112,104,.12);color:#436E4D;position:relative}
.k .bd .ar{display:inline-block;width:12px;height:12px;background:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23436E4D' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'><path d='M4 17L11 10l4 4 6-6'/><path d='M15 4h6v6'/></svg>") center/12px no-repeat}
.k1 .sw{position:absolute;top:-4px;bottom:-4px;left:0;width:44px;pointer-events:none;background:linear-gradient(100deg,rgba(255,255,255,0),rgba(255,255,255,.75),rgba(255,255,255,0));transform:translateX(-130%) skewX(-16deg);opacity:0}
.go .k1 .sw{animation:k1s 1200ms @E;@D}
@keyframes k1s{0%{opacity:1;transform:translateX(-30px) skewX(-16deg)}85%{opacity:1}100%{opacity:0;transform:translateX(140px) skewX(-16deg)}}
.k2 .wl{position:absolute;left:-30px;top:-44px;width:290px;height:150px;pointer-events:none;border-radius:50%;background:radial-gradient(closest-side,rgba(255,255,255,.85),rgba(255,255,255,0));opacity:.5}
.go .k2 .wl{animation:k2b 4800ms ease-in-out 3;@D}
@keyframes k2b{0%,100%{opacity:.42;transform:translate(0,0) scale(.94)}50%{opacity:.95;transform:translate(14px,6px) scale(1.1)}}
.go .k3 .bd{animation:k3p 900ms @S;@D}
.go .k3 .bd::after{animation:k3h 900ms @E;@D}
.go .k3 .bd .ar{animation:k3a 900ms @E;@D}
.k3 .bd::after{content:"";position:absolute;inset:0;border-radius:14px;border:1.5px solid rgba(255,255,255,.95);box-shadow:0 0 6px rgba(255,255,255,.8);opacity:0;transform:scale(1)}
@keyframes k3p{0%{opacity:0;transform:scale(.7) translateY(5px)}45%{opacity:1;transform:scale(1.07)}100%{opacity:1;transform:scale(1)}}
@keyframes k3h{0%,30%{opacity:.85;transform:scale(1)}100%{opacity:0;transform:scale(1.55,1.9)}}
@keyframes k3a{0%,30%{transform:translate(-5px,5px);opacity:0}100%{transform:translate(0,0);opacity:1}}
.dg{display:inline-block;height:1.05em;line-height:1.05em;overflow:hidden;vertical-align:top}
.dg .st{display:block;transform:translateY(calc(var(--t)*-1.05em))}
.dg .st i{display:block;font-style:normal;height:1.05em}
.go .k4 .dg.ch .st{animation:k4r 760ms @E;animation-delay:calc(var(--d,0s) + var(--k)*70ms);animation-fill-mode:both}
@keyframes k4r{from{transform:translateY(calc(var(--f)*-1.05em))}to{transform:translateY(calc(var(--t)*-1.05em))}}
.mt{height:6px;border-radius:3px;background:rgba(140,128,112,.16);box-shadow:inset 0 .5px 1px rgba(120,108,92,.20);position:relative;margin-top:12px}
.mt .f{position:absolute;left:0;top:0;bottom:0;border-radius:3px;background:linear-gradient(90deg,#8EAE84,#4E6B4E);transform-origin:0 50%}
.mt .f::after{content:"";position:absolute;right:-5px;top:50%;width:14px;height:14px;margin-top:-7px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.95) 0,rgba(255,255,255,.55) 38%,rgba(255,255,255,0) 70%);opacity:0}
.go .k5 .f{animation:k5f 900ms @E;@D}
.go .k5 .f::after{animation:k5g 900ms ease-out;@D}
.go .k5 .m2 .f,.go .k5 .m2 .f::after{animation-delay:calc(var(--d,0s) + 120ms)}
@keyframes k5f{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes k5g{0%{opacity:0}30%{opacity:1}100%{opacity:0}}
.dr{display:flex;align-items:center;height:42px;padding:0 6px;border-bottom:1px solid rgba(90,78,62,.08);font-size:14px;color:#1F1E1D;font-variant-numeric:tabular-nums;position:relative;overflow:hidden}
.dr b{margin-left:auto;font-weight:600;color:#2A251C}.dr .c{margin-left:14px;font-size:10px;width:30px;text-align:right}.dr .c.up{color:#B24A38}.dr .c.dn{color:#436E4D}
.go .k6 .c{animation:k6c 560ms @S;animation-delay:calc(var(--d,0s) + 120ms + var(--i)*90ms);animation-fill-mode:both}
@keyframes k6c{0%{opacity:0;transform:translateY(7px) scale(.6)}100%{opacity:1;transform:none}}
.dr .pg{position:absolute;inset:0;pointer-events:none;background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.7),rgba(255,255,255,0));opacity:0;transform:translateX(-100%)}
.go .k6 .dr.hit .pg{animation:k6h 520ms @E;animation-delay:calc(var(--d,0s) + 900ms);animation-fill-mode:both}
@keyframes k6h{0%{opacity:.9;transform:translateX(-100%)}100%{opacity:0;transform:translateX(100%)}}
.gr{display:flex;justify-content:space-around;padding-top:10px}
.gc{display:flex;flex-direction:column;align-items:center;font-size:12px;color:#3D3A35;gap:8px;position:relative}
.gc i{display:block;width:40px;height:40px;background:url("data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHZpZXdCb3g9JzAgMCAyNCAyNCcgZmlsbD0nbm9uZScgc3Ryb2tlPScjNUU4QjZFJyBzdHJva2Utd2lkdGg9JzEuOCcgc3Ryb2tlLWxpbmVjYXA9J3JvdW5kJyBzdHJva2UtbGluZWpvaW49J3JvdW5kJz48cGF0aCBkPSdNMyA3LjVsOS00LjUgOSA0LjV2OWwtOSA0LjUtOS00LjV6Jy8+PHBhdGggZD0nTTMgNy41bDkgNC41IDktNC41Jy8+PHBhdGggZD0nTTEyIDEydjknLz48L3N2Zz4=") center/40px no-repeat;position:relative}
.gc i::after{content:"";position:absolute;left:50%;top:50%;width:64px;height:64px;margin:-32px 0 0 -32px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.8),rgba(255,255,255,0) 66%);opacity:0}
.go .k7 .gc.p i{animation:k7b 520ms @S;@D}
.go .k7 .gc.p i::after{animation:k7h 520ms @E;@D}
.go .k7 .gc.p{animation:k7t 520ms @S;@D}
@keyframes k7b{0%{transform:scale(1)}20%{transform:scale(.92)}62%{transform:scale(1.06)}100%{transform:scale(1)}}
@keyframes k7t{0%{transform:scale(1)}20%{transform:scale(.96)}62%{transform:scale(1.02)}100%{transform:scale(1)}}
@keyframes k7h{0%{opacity:0}20%{opacity:.9}100%{opacity:0}}
.ln{position:relative;height:70px;overflow:hidden}
.ln .rd{position:absolute;left:0;right:0;top:35px;height:1px;background:repeating-linear-gradient(90deg,rgba(140,134,124,.30) 0 7px,rgba(140,134,124,0) 7px 14px)}
.tk{position:absolute;top:6px;left:0;width:48px;height:22px;background:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 22' fill='none' stroke='%23436E4D' stroke-width='1.5' stroke-linejoin='round' stroke-linecap='round'><path stroke-width='1.6' d='M1.5 16 h29.5 v-9 h6 l4.2 4.2 v4.8 h4.3'/><path stroke-width='1.6' d='M1.5 16 v-3.4'/><path stroke-width='1.3' opacity='.75' d='M33.4 8.6 h2.6 l2.6 2.6 h-5.2 z'/><circle cx='6.6' cy='18.2' r='2.6'/><circle cx='6.6' cy='18.2' r='.9'/><circle cx='38.4' cy='18.2' r='2.6'/><circle cx='38.4' cy='18.2' r='.9'/><circle cx='6.4' cy='12.6' r='3.2'/><circle cx='13.6' cy='12.6' r='3.2'/><circle cx='20.8' cy='12.6' r='3.2'/><circle cx='10' cy='7.2' r='3.2'/><circle cx='17.2' cy='7.2' r='3.2'/></svg>") center/48px 22px no-repeat}
.tk::after{content:"";position:absolute;left:100%;top:3px;width:56px;height:16px;margin-left:-2px;background:linear-gradient(90deg,rgba(255,255,255,.95),rgba(255,255,255,0));clip-path:polygon(0 30%,100% 0,100% 100%,0 70%);opacity:0}
.tk.o{top:37px;background:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 22' fill='none' stroke='%23BC5A36' stroke-width='1.5' stroke-linejoin='round' stroke-linecap='round'><path stroke-width='1.6' d='M1.5 16 h29.5 v-9 h6 l4.2 4.2 v4.8 h4.3'/><path stroke-width='1.6' d='M1.5 16 v-3.4'/><path stroke-width='1.3' opacity='.75' d='M33.4 8.6 h2.6 l2.6 2.6 h-5.2 z'/><circle cx='6.6' cy='18.2' r='2.6'/><circle cx='6.6' cy='18.2' r='.9'/><circle cx='38.4' cy='18.2' r='2.6'/><circle cx='38.4' cy='18.2' r='.9'/><circle cx='6.4' cy='12.6' r='3.2'/><circle cx='13.6' cy='12.6' r='3.2'/><circle cx='20.8' cy='12.6' r='3.2'/><circle cx='10' cy='7.2' r='3.2'/><circle cx='17.2' cy='7.2' r='3.2'/></svg>") center/48px 22px no-repeat}
.k8 .tk.i{transform:translateX(-60px)}
.go .k8 .tk.i{animation:k8m 3600ms cubic-bezier(.34,0,.5,1);@D}
.go .k8 .tk.i::after{animation:k8l 3600ms ease-in-out;@D}
@keyframes k8m{from{transform:translateX(-60px)}to{transform:translateX(300px)}}
@keyframes k8l{0%{opacity:0}18%,80%{opacity:.95}100%{opacity:0}}
'''
gen.EXTRA=CSSK.replace('@E',EASE).replace('@S',SPR).replace('@D',D)
def dg(old,new):
    out=''
    for i,(o,n) in enumerate(zip(old,new)):
        if not n.isdigit(): out+=n;continue
        out+='<span class="dg%s" style="--t:%s;--f:%s;--k:%d"><span class="st">%s</span></span>'%(' ch' if o!=n else '',n,o,len(new)-i,''.join('<i>%d</i>'%j for j in range(10)))
    return out
def hero(big,extra='',cls=''):
    return '<div class="k %s"><small>在库合计</small><div class="hm"><span class="bg">%s%s<u>吨</u></span><span class="bd"><i class="ar"></i>较月初 +42.6 吨</span></div><small style="margin-top:8px">共 1,286 件</small></div>'%(cls,big,extra)
def k1(): return hero('1,286.4','<i class="sw"></i>','k1')
def k2(): return '<div class="k2" style="position:relative"><i class="wl"></i>'+hero('1,286.4')+'</div>'
def k3(): return hero('1,286.4','','k3')
def k4(): return hero(dg('1,244.2','1,286.4'),'','k4')
def k5():
    return ('<div class="k k5 rc"><small>本月利润</small><div style="font-size:26px;font-weight:600;margin-top:2px">42.8<span style="font-size:13px;color:#8C867C;font-weight:400;margin-left:3px">万元</span></div>'
      '<div class="mt"><i class="f" style="width:72%"></i></div><small style="margin-top:12px">预付额度已用 61%</small><div class="m2"><div class="mt" style="margin-top:6px"><i class="f" style="width:61%"></i></div></div></div>')
def k6():
    rows=[('Φ12',4520,'+30','up'),('Φ16',4480,'+20','up'),('Φ20',4460,'−10','dn')]
    return '<div class="k k6 rc" style="padding:8px 14px">%s</div>'%''.join('<div class="dr%s"><span>%s</span><b>%d</b><span class="c %s" style="--i:%d">%s</span><i class="pg"></i></div>'%(' hit' if i==1 else '',a,b,c,i,t) for i,(a,b,t,c) in enumerate(rows))
def k7():
    g=[('库存',0),('进货价',1),('经营周报',0)]
    return '<div class="k k7"><div class="gr">%s</div></div>'%''.join('<div class="gc%s"><i></i>%s</div>'%(' p' if p else '',t) for t,p in g)
def k8():
    return '<div class="k k8" style="margin-top:6px"><div class="ln"><i class="rd"></i><i class="tk i"></i><i class="tk o" style="left:120px"></i></div><div style="display:flex;justify-content:space-between;font-size:11px"><span style="color:#436E4D;font-size:11px">进 3 车 · 82 吨</span><span style="color:#BC5A36;font-size:11px">出 2 车 · 46 吨</span></div></div>'
SPEC=[
 ('K1-大数光泽扫过','K1 · 在库合计大数光泽扫过（首屏·wxss）','页面进入后，一道很淡的高光斜扫过「在库合计」大数，只扫一遍。位置、字号、字色不动；高光是叠在数字上的一层半透明渐变，长在大数自己的 ::after 上。触发：页面入场一次。1200ms，cubic-bezier(.2,.8,.2,1)。仅 transform、opacity。参照：Apple 钱包 Apple Card 余额的光泽、iOS 27 液态玻璃高光。',1.2,[0.0,0.15,0.3,0.55],k1,170,2600),
 ('K2-白光呼吸','K2 · 大数背后白光缓慢呼吸（首屏·wxss）','大数背后一团白色柔光，缓慢飘移加呼吸（4.8 秒一遍，只做 3 遍就停，不永久循环），像 Apple 天气的背景光。纯白无色，不改底色。触发：页面入场后 14 秒。仅 transform、opacity，一层径向渐变（长在 .hero::before 上）。',4.8,[0.0,1.2,2.4,3.6],k2,170,0),
 ('K3-涨跌胶囊','K3 · 涨跌胶囊入场弹出与光环（首屏·wxss）','「较月初」胶囊在数字落定后弹出（缩放 0.7→1.07→1），同时一圈细光环向外扩散一次，箭头从左下滑入。涨为绿、跌为红，文字、位置、胶囊形状不动。触发：页面入场一次、数据刷新时重播。900ms，弹簧 cubic-bezier(.34,1.45,.5,1)。仅 transform、opacity。参照：Apple 股市涨跌标签、iOS 通知角标弹出。',.9,[0.0,0.15,0.35,0.7],k3,170,2600),
 ('K4-大数翻滚','K4 · 在库合计大数逐位翻滚（首屏·需改 wxml）','数据刷新时，在库合计的变化位像里程表一样翻滚（右位先动、错 70ms），没变的位不动。要把大数拆成逐位的 view，必须改首屏 wxml，所以单列在「必须改 wxml」清单，由审核报用户定；不改就没有这一条，其余七条不受影响。触发：数据刷新、下拉刷新后。760ms。仅 transform。参照：Apple 股市自选股价格翻动、Apple 钱包余额。',1.0,[0.0,0.2,0.42,0.85],k4,170,2600),
 ('K5-进度条充填','K5 · 利润与额度进度条充填（首屏以下·wxss）','本月利润的周转条、预付额度条进入页面时从 0 充到当前值（900ms），充到头时端点一点高光掠过后消失；两条错 120ms。数值、宽度、颜色不动，只是从 0 长出来（用 transform 缩放，不动 width）。触发：页面入场、数据刷新。仅 transform、opacity。参照：Apple 健身圆环合拢、Apple 电池条。',.9,[0.0,0.2,0.45,0.85],k5,200,2400),
 ('K6-指导价','K6 · 指导价涨跌小标弹出与行高光（首屏以下·wxss）','指导价表里的涨跌小标逐行弹入（错 90ms），弹完后有涨跌的行被一道淡光从左扫到右一次，告诉人哪一行动了。字段、顺序、行高不动。触发：页面入场一次。560ms，弹簧。仅 transform、opacity。参照：Apple 股市自选列表涨跌闪色、iOS 27 液态玻璃扫光。',1.5,[0.0,0.2,0.5,1.0],k6,150,2800),
 ('K7-图标按下回弹','K7 · 捷径图标按下回弹与高光（首屏以下·wxss）','「库存、进货价、经营周报」图标按下缩到 .92，回弹过冲 1.06，按点一团白光渐隐；文字同步缩 .96。保留现有 7 秒扫光不动。触发：按下（:active，松手回弹用 transition）。520ms 弹簧。仅 transform、opacity。参照：iOS 26 主屏图标按下、控制中心磁贴。图里按下的是中间一个。',.52,[0.0,0.1,0.3,0.52],k7,120,2200),
 ('K8-车灯光锥','K8 · 今日进出车灯光锥（首屏以下·wxss）','进库卡车前方带一道白色光锥，跟着车走，淡入、行驶、淡出；出库车不加。路、车位置与现有 5 秒往返不动，光锥长在 .truck.in::after 上，随车一起动，不多一个动画。触发：随车常驻（车本来就在循环）。仅 opacity。参照：Apple 地图导航车头光、Apple 天气夜间场景。',3.6,[0.0,0.9,1.8,2.9],k8,130,0),
]
NOW={'K2-白光呼吸':lambda:'<div class="pad">'+hero('1,286.4')+'</div>'}
only=sys.argv[1:]
for slug,title,meta,cyc,times,make,h,live in SPEC:
    if only and not any(o in slug for o in only): continue
    html=effect(slug,title,meta,cyc,times,make,h,NOW.get(slug),pad=True)
    shot(slug,html,40*2+7*272+6*22+20,h+215+int(len(meta)/150)*22)
body='<div class="sheetw live"><div class="hd1">看板首页 · 动效与光效 动态预览</div><div class="hd2s">每组左边是现在，右边是新（循环播放）。闻喜库账号没有看板页，看不到任何一条。</div>'
for slug,title,meta,cyc,times,make,h,live in SPEC:
    body+='<div class="hd2s" style="margin-top:14px"><b>%s</b>　%s</div>'%(title,meta)+live_cell(h,make,live,NOW.get(slug),True)
body+='''</div><script>
document.querySelectorAll('.liveanim').forEach(function(c){var ms=+c.dataset.cycle;if(!ms)return;setInterval(function(){c.classList.remove('go');void c.offsetWidth;c.classList.add('go')},ms)});
</script>'''
open(os.path.join(gen.OUT,'动态预览.html'),'w',encoding='utf-8').write('<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="../_src/v2.css"><style>%s</style></head><body>%s</body></html>'%(gen.CSS+gen.EXTRA,body))
