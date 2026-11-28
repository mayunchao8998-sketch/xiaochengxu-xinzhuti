# -*- coding: utf-8 -*-
# N10-v3：「今天的 3 条」提醒卡结构重做，A/B 两个方向。只新增文件，旧文件不动。
import os,re,subprocess
D=os.path.dirname(os.path.abspath(__file__))
s=open(D+'/gen_v2_cards.py',encoding='utf-8').read()
s=re.sub(r"^n10v2\(\); n13v2\(\)\s*$","",s,flags=re.M)
exec(s)
CSS=CSS+'''
.q{margin:7px 12px 0;position:relative;border-radius:26px;overflow:hidden;--tc:168,128,66;--td:122,92,42}
.q>*{position:relative;z-index:1}.q>.xb{position:absolute}
.q .xb{right:11px;top:9px;width:24px;height:24px;z-index:3}
.qA{background:
 radial-gradient(120% 90% at 0% 0%,rgba(255,255,255,.6),rgba(255,255,255,0) 55%),
 radial-gradient(90% 120% at 100% 100%,rgba(var(--tc),.36),rgba(var(--tc),0) 72%),
 linear-gradient(160deg,rgba(var(--tc),.26),rgba(var(--tc),.09) 58%,rgba(255,255,255,.30));
 border:1px solid rgba(255,255,255,.75);backdrop-filter:blur(24px) saturate(1.25);
 box-shadow:inset 0 1px 0 #fff,inset 0 -18px 28px -18px rgba(var(--tc),.32),0 10px 26px rgba(var(--tc),.18)}
.qA .qk{display:flex;align-items:center;gap:6px;padding:8px 14px 0;font-size:11.5px;font-weight:600;color:rgb(var(--td))}
.qA .qk b{width:8px;height:8px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,rgba(var(--tc),.9));box-shadow:0 0 0 3px rgba(var(--tc),.18)}
.qA .qk span{font-weight:500;font-size:10.5px;color:#6B6F74;margin-left:6px}
.qA .qh{padding:3px 44px 0 14px;font-size:14.5px;font-weight:700;line-height:1.3;letter-spacing:-.2px;white-space:nowrap}
.qA .qn{display:flex;align-items:flex-end;padding:1px 12px 0 14px}
.qA .qb .l{font-size:10px;color:#5F6368}
.qA .qb .n{font-size:27px;line-height:1.05;font-weight:700;letter-spacing:-1px;font-variant-numeric:tabular-nums;color:#25272A}
.qA .qb .n small{font-size:12px;font-weight:600;margin-left:3px;letter-spacing:0;color:#5F6368}
.qA .qc{display:flex;margin:4px 14px 0;padding:5px 0 7px;border-top:1px solid rgba(var(--td),.16)}
.qA .qc>div{flex:1;padding-left:10px;border-left:1px solid rgba(var(--td),.2)}.qA .qc>div:first-child{padding-left:0;border-left:0}
.qA .qc .l{font-size:9.5px;color:#6B6F74}.qA .qc .n{font-size:13px;font-weight:600;margin-top:1px;color:#43464A;font-variant-numeric:tabular-nums}
.qA .bt2{margin-left:auto;height:30px;line-height:30px;padding:0 13px;border-radius:15px;font-size:12.5px;font-weight:700;color:#fff;margin-bottom:1px;
 background:linear-gradient(180deg,rgba(var(--td),.92),rgba(var(--td),.78));box-shadow:inset 0 1px 0 rgba(255,255,255,.38),0 3px 8px rgba(var(--td),.28)}
.qB{border-radius:28px;background:
 radial-gradient(110% 70% at 10% 0%,rgba(255,255,255,.34),rgba(255,255,255,0) 55%),
 radial-gradient(80% 100% at 100% 100%,rgba(var(--tc),.34),rgba(var(--tc),0) 70%),
 linear-gradient(160deg,rgba(var(--td),.62),rgba(var(--td),.44));
 border:1px solid rgba(255,255,255,.62);backdrop-filter:blur(22px) saturate(1.05);color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.18);
 box-shadow:inset 0 1.5px 0 rgba(255,255,255,.8),inset 1.5px 0 2px -1px rgba(255,255,255,.55),inset -1.5px 0 2px -1px rgba(255,255,255,.3),inset 0 -2px 3px -1px rgba(255,255,255,.35),0 10px 24px rgba(var(--td),.2)}
.qB::before{content:'';position:absolute;left:10px;right:10px;top:0;height:46%;border-radius:28px 28px 60% 60%/28px 28px 18px 18px;z-index:0;pointer-events:none;background:linear-gradient(180deg,rgba(255,255,255,.34),rgba(255,255,255,0))}
.qB .qm{display:flex;align-items:center;padding:11px 14px 0 12px;gap:12px}
.qB .rg{position:relative;flex:none;width:58px;height:58px}
.qB .rg svg{width:100%;height:100%}
.qB .rg div{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1}
.qB .rg b{font-size:18px;font-weight:700;letter-spacing:-.6px;font-variant-numeric:tabular-nums;white-space:nowrap}
.qB .rg small{font-size:9.5px;opacity:.8;margin-top:3px}
.qB .qt2{min-width:0;flex:1}.qB .qk{font-size:11px;font-weight:600;opacity:.85;padding-right:30px}
.qB .qk span{font-weight:500;opacity:.8;margin-left:7px;font-size:10px}
.qB .qh{font-size:14.5px;font-weight:700;line-height:1.3;margin-top:2px;padding-right:2px}
.qB .qc{display:flex;gap:18px;align-items:flex-end;padding:7px 12px 11px 14px}
.qB .qc .l{font-size:10px;opacity:.72}.qB .qc .n{font-size:13.5px;font-weight:600;margin-top:1px;font-variant-numeric:tabular-nums}
.qB .qc b{margin-left:auto;height:28px;line-height:28px;padding:0 13px;border-radius:14px;font-size:12.5px;font-weight:700;color:rgb(var(--td));
 background:linear-gradient(180deg,rgba(255,255,255,.94),rgba(255,255,255,.72));box-shadow:inset 0 1px 0 #fff,0 3px 8px rgba(0,0,0,.14)}
.qB .xb{background:linear-gradient(180deg,rgba(255,255,255,.34),rgba(255,255,255,.14));border-color:rgba(255,255,255,.5);box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
.qB .xb::before,.qB .xb::after{background:#fff}
.q::after{z-index:2;content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;
 background:linear-gradient(105deg,rgba(255,255,255,0) 38%,rgba(255,255,255,.55) 50%,rgba(255,255,255,0) 62%);
 transform:translateX(-115%);animation:shn 7s linear infinite;animation-delay:calc(var(--sd,0s) - var(--ts,0s))}
.qB::after{opacity:.55}
.an2{animation:in2 .5s cubic-bezier(.2,.9,.3,1) both;animation-delay:calc(var(--d,0s) - var(--t,0s))}
@keyframes in2{from{opacity:0;transform:translateY(26px) scale(.95)}}
.an2 .qb .n,.an2 .rg b{animation:in3 .6s ease-out both;animation-delay:calc(var(--d,0s) + .2s - var(--t,0s))}
@keyframes in3{from{opacity:0;transform:scale(.8)}}
html.shot .f1 .an2,html.shot .f1 .an2 .qb .n,html.shot .f1 .an2 .rg b{--t:5s}
.rb{position:absolute;z-index:8;bottom:34px;width:36px;height:36px;border-radius:50%;background:linear-gradient(180deg,rgba(255,255,255,.85),rgba(255,255,255,.52));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(120,108,92,.2),0 4px 12px rgba(60,66,72,.12);backdrop-filter:blur(16px);display:flex;align-items:center;justify-content:center}
.rb.hot{box-shadow:inset 0 1px 0 #fff,0 0 0 2px rgba(62,111,216,.5),0 4px 12px rgba(60,66,72,.12)}
.rb svg{width:18px;height:18px}
.ib.h2{left:98px}
.lite .rb{background:#FAF8F4!important;box-shadow:none!important;border:.5px solid #D9D5CC;backdrop-filter:none!important}
.nw .hero{margin-top:-10px;margin-bottom:-2px}.nw .gt{margin-top:2px;font-size:21px}.nw .rmh2{margin-top:6px}
.rmh2{display:flex;justify-content:space-between;align-items:center;margin:12px 20px 0}
.rmh2 span{font-size:13px;color:#43464A}
.rmh2 em{font-style:normal;font-size:11.5px;font-weight:600;padding:2px 10px;border-radius:999px;color:#43464A;background:linear-gradient(180deg,rgba(255,255,255,.7),rgba(255,255,255,.4));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(120,108,92,.2);font-variant-numeric:tabular-nums}
@media (prefers-reduced-motion:reduce){.an2,.an2 *,.q::after{animation:none!important}.q::after{display:none}}
.lite .an2,.lite .an2 *,.lite .q::after{animation:none!important}.lite .q::after{display:none}
.lite .q{background:#FAFAF8!important;backdrop-filter:none!important;box-shadow:none!important;border:.5px solid rgba(60,66,72,.22)!important;color:#25272A!important}
.lite .qB{text-shadow:none}.lite .qB::before{display:none}.lite .qB .rg b,.lite .qB .qk,.lite .qB .qh,.lite .qB .qc{color:#25272A!important;opacity:1}
.lite .qB .qc .l,.lite .qB .qk span,.lite .qB .rg small{color:#6B6F74!important}
.lite .qB .rg svg circle:last-child{stroke:#6B6F74}.lite .qB .qc b{background:#43464A!important;color:#fff!important;box-shadow:none!important}
.lite .qA .bt2{background:#43464A!important;box-shadow:none!important}
.lite .qB .xb{background:#EEEEEC!important}.lite .qB .xb::before,.lite .qB .xb::after{background:#5F6368!important}
.lite .qA .qk b{box-shadow:none}
.lite .qA .qf{background:none}
'''
TT=[('168,128,66','122,92,42'),('88,118,160','62,86,128'),('160,98,112','128,66,82')]
DA=[('压库','三级螺纹 18 压库 41 天，占用资金偏高',('占用资金','62.400','万'),[('在库','126.000 吨'),('库龄','41 天')],'库龄表','看建议'),
    ('到货','盘螺 8 到货比计划晚 2 天',('晚到','2','天'),[('计划到货','10-14'),('预计到货','10-16'),('待收','60.000 吨')],'采购到货','看到货'),
    ('跌价','12×9 比上周跌价 40 元/吨',('跌','40','元/吨'),[('今天','3,860 元'),('上周','3,900 元'),('在库','38.500 吨')],'价格走势','看走势')]
X='<div class=xb role=button aria-label="删除"><i></i></div>'
def qa(i,d,t=None):
    tc,td=TT[i]; k,h,(bl,bn,bu),cs,src,btn=d
    c=''.join('<div><div class=l>%s</div><div class=n>%s</div></div>'%x for x in cs)
    return ('<div class="q qA an2" style="--d:%.2fs;--sd:%.1fs;--tc:%s;--td:%s">'+X+'<div class=qk><b></b>%s<span>出处 %s</span></div><div class=qh>%s</div><div class=qn><div class=qb><div class=l>%s</div><div class=n>%s<small>%s</small></div></div><div class=bt2>%s</div></div><div class=qc>%s</div></div>'
            )%(.1+i*.14,i*.9,tc,td,k,src,h,bl,bn,bu,btn,c)
def ringsvg(p):
    L=2*3.14159*32
    return '<svg viewBox="0 0 76 76" fill=none stroke-linecap=round><circle cx=38 cy=38 r=32 stroke="rgba(255,255,255,.22)" stroke-width=7 /><circle cx=38 cy=38 r=32 stroke="#fff" stroke-width=7 stroke-dasharray="%.1f %.1f" transform="rotate(-90 38 38)"/></svg>'%(L*p,L)
DB=[('压库','三级螺纹 18 压库 41 天，|占用资金偏高',('41','天'),.68,[('在库','126.000 吨'),('占用资金','62.400 万')],'库龄表','看建议'),
    ('到货','盘螺 8 到货比计划晚 2 天',('晚 2','天'),.28,[('计划到货','10-14'),('预计到货','10-16'),('待收','60.000 吨')],'采购到货','看到货'),
    ('跌价','12×9 比上周跌价 40 元/吨',('−40','元/吨'),.4,[('今天','3,860 元'),('上周','3,900 元'),('在库','38.500 吨')],'价格走势','看走势')]
TB=[('150,132,98','96,84,64'),('120,140,168','70,84,104'),('168,130,140','112,78,86')]
def qb(i,d):
    tc,td=TB[i]; k,h,(rn,ru),p,cs,src,btn=d
    hh=''.join('<span style="white-space:nowrap">%s</span>'%x for x in h.split('|'))
    c=''.join('<div><div class=l>%s</div><div class=n>%s</div></div>'%x for x in cs)
    return ('<div class="q qB an2" style="--d:%.2fs;--sd:%.1fs;--tc:%s;--td:%s">'+X+'<div class=qm><div class=rg>%s<div><b>%s</b><small>%s</small></div></div><div class=qt2><div class=qk>%s<span>出处 %s</span></div><div class=qh>%s</div></div></div><div class=qc>%s<b>%s</b></div></div>'
            )%(.1+i*.14,i*.9,tc,td,ringsvg(p),rn,ru,k,src,hh,c,btn)
def hdr(): return '<div class=rmh2><span>今天的 3 条</span><em>3 / 3</em></div>'
def scr(cards,wrap='class=f1',lite=False,hist=False):
    w=welcome(rig(False,sm=True),'',3,3).replace('<div class=rmh><span>今天的 3 条</span><em>3 / 3</em></div>',hdr()+cards)
    if hist:
        ghost='<svg viewBox="0 0 24 24" fill="none" stroke="#464C52" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V11a7 7 0 0 1 14 0v10l-3-2-2 2-2-2-2 2-2-2z"/><circle cx="9.5" cy="11" r=".6" fill="#464C52"/><circle cx="14.5" cy="11" r=".6" fill="#464C52"/></svg>'
        clock='<svg viewBox="0 0 24 24" fill="none" stroke="#464C52" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>'
        w=w.replace('<div class=ib>','<div class="ib h2">')+'<div class=rb style="left:14px">%s</div><div class="rb hot" style="left:56px">%s</div>'%(ghost,clock)
    return ph('AI 助手','<div %s>%s</div>'%(wrap.replace("class=f1","class='f1 nw'") if 'class=f1' in wrap else (wrap+" class=nw" if wrap else "class=nw"),w),lite=lite)
def shot2(name,title,meta,body,n,rows,extra=330):
    p=os.path.join(OUT,name+'.html'); open(p,'w',encoding='utf-8').write(page(title,meta,body))
    subprocess.run([CH,'--headless=new','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=2','--window-size=%d,%d'%(W(n),H(rows)+extra),'--screenshot='+os.path.join(OUT,name+'.png'),'file://'+p+'#shot'],check=True,capture_output=True)
def n10v3():
    A=''.join(qa(i,d) for i,d in enumerate(DA)); B=''.join(qb(i,d) for i,d in enumerate(DB))
    old=''.join(card2(i,c) for i,c in enumerate(CARDS))
    oldscr=ph('AI 助手','<div class=f1 style="--ts:.75s">%s</div>'%welcome(rig(False,sm=True),old,3,3))
    body=row(fr('现状（N10-v2 帧 b）：序号圆圈、「!」图标、三列等大小数字、出处与按钮各占一角',oldscr),
             fr('A　摘要条：一句结论＋一个大数；其余两个数退后成细线分隔的小数格；底部一行「看建议 ›」；删除键在右上留出边距',scr(A)),
             fr('B　活动胶囊：深染玻璃，环里是主数、右边是结论；两个小数格在下；浅色玻璃按钮',scr(B)))
    body+=row(fr('A　入场中帧 0.35 秒：三张自下浮入，依次错开，大数缩放落定',scr(A,'style="--t:.35s"')),
              fr('B　入场中帧 0.35 秒：同上，环里的数同时落定',scr(B,'style="--t:.35s"')),
              fr('A　.lite：实色细线，无模糊，不动（减弱动态效果同）',scr(A,lite=True)),
              fr('B　.lite：深染变浅底，环保留灰线，按钮深灰',scr(B,lite=True)))
    body+=row(fr('帧 a　历史会话入口（A 的卡，时钟键位置不变）',scr(A,hist=True)),
              fr('帧 a　历史会话入口（B 的卡）',scr(B,hist=True)))
    shot2('N10-v3b-提醒卡重做','N10-v3b　问 AI 欢迎区「今天的 3 条」提醒卡重做（结构与材质）','v3b 修订：吨数三位小数、标题不在数与单位间断行、B 降饱和并加高光与边缘折射、补回被去掉的数；参照：苹果健康「摘要」卡（一句结论加一个大数）、iOS 实时活动大胶囊（环形主数加深染玻璃）；入场卡自下浮入 0.5 秒、间隔 0.14 秒，每 7 秒一道光扫；删除手势照 N11（左滑或 ×）；减弱动态效果与 .lite 静止；头像、输入栏、时钟键不动；数为示意',body,4,3,0)
n10v3()
