# -*- coding: utf-8 -*-
# N10-v2 / N13-v2：AI 卡片区重做（分类着色液态玻璃＋入场＋常驻光扫）。只新增文件，旧 N10、N13 不动。
import os,re
D=os.path.dirname(os.path.abspath(__file__))
exec(open(D+'/_n10base.py',encoding='utf-8').read())
def _load(fn):
    s=open(D+'/'+fn,encoding='utf-8').read()
    s=re.sub(r"^exec\(open\(os\.path\.join.*\n","",s,flags=re.M)
    s=re.sub(r"^(n13\(\); n14\(\); n15\(\))\s*$","",s,flags=re.M)
    exec(s,globals())
_load('gen_n13_15.py')
_n10shot=None
CSS=CSS+'''
.rc2,.sg2{--tc:168,128,66;--td:122,92,42;overflow:hidden}
.rc.rc2,.sg.sg2{background:
 radial-gradient(120% 90% at 0% 0%,rgba(255,255,255,.55),rgba(255,255,255,0) 55%),
 radial-gradient(90% 120% at 100% 100%,rgba(var(--tc),.34),rgba(var(--tc),0) 70%),
 linear-gradient(160deg,rgba(var(--tc),.26),rgba(var(--tc),.10) 55%,rgba(255,255,255,.30));
 border:1px solid rgba(255,255,255,.72);backdrop-filter:blur(24px) saturate(1.25);
 box-shadow:inset 0 1px 0 #fff,inset 0 -16px 26px -16px rgba(var(--tc),.30),0 10px 26px rgba(var(--tc),.18)}
.rr.an{max-height:none}
.rc2>*,.sg2>*{position:relative;z-index:1}
.rc2::after,.sg2::after{z-index:0;content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;
 background:linear-gradient(105deg,rgba(255,255,255,0) 36%,rgba(255,255,255,.7) 50%,rgba(255,255,255,0) 64%);
 transform:translateX(-115%);animation:shn 7s linear infinite;animation-delay:calc(var(--sd,0s) - var(--ts,0s))}
@keyframes shn{0%{transform:translateX(-115%)}17%,100%{transform:translateX(115%)}}
.rc2 .rt i{background:radial-gradient(circle at 40% 35%,rgba(255,255,255,.7),rgba(var(--tc),.55));color:rgb(var(--td));animation:dot 3.2s ease-in-out infinite}
@keyframes dot{0%,100%{box-shadow:0 0 0 0 rgba(var(--tc),.35)}50%{box-shadow:0 0 0 5px rgba(var(--tc),0)}}
.rc2 .pb,.sg2 .bt{color:#fff;background:linear-gradient(180deg,rgba(var(--td),.92),rgba(var(--td),.78));box-shadow:inset 0 1px 0 rgba(255,255,255,.38),0 3px 8px rgba(var(--td),.28)}
.rc2 .ce .n,.sg2 .ce .n{line-height:1.25}
.dg{display:inline-block;height:1.25em;line-height:1.25em;overflow:hidden;vertical-align:top;font-variant-numeric:tabular-nums}
.dc{display:block;transform:translateY(calc(var(--k)*-1.25em));animation:rl .8s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--d,0s) + .3s - var(--t,0s))}
.dc b{display:block;font-weight:inherit;height:1.25em}
@keyframes rl{from{transform:translateY(0)}}
.rr.an .no{animation:fu .4s ease-out both;animation-delay:calc(var(--d,0s) - var(--t,0s))}
.sg2 .days b{background:linear-gradient(rgba(var(--td),.55),rgba(var(--tc),.40))}
.sg2 .days div.mx b{background:linear-gradient(rgb(var(--td)),rgba(var(--tc),.7))}
.f1 .dc,.f1 .rc2::after{}
html.shot .f1 .an,html.shot .f1 .no{--t:3s}
@media (prefers-reduced-motion:reduce){.an,.dc,.rc2::after,.sg2::after,.rc2 .rt i,.rr.an .no{animation:none!important}}
.lite .an,.lite .dc,.lite .rc2::after,.lite .sg2::after,.lite .rc2 .rt i,.lite .no{animation:none!important}
.lite .rc2::after,.lite .sg2::after{display:none}
.lite .rc.rc2,.lite .sg.sg2{background:#FAFAF8!important;backdrop-filter:none!important;box-shadow:none!important;border:.5px solid rgba(60,66,72,.22)!important}
.lite .rc2 .pb,.lite .sg2 .bt{background:#43464A!important;box-shadow:none!important;color:#fff!important}
.lite .rc2 .rt i{background:rgba(var(--tc),.28)!important;box-shadow:none}
'''
def roll(s):
    o=''
    for ch in s:
        if ch.isdigit(): o+='<span class=dg><span class=dc style="--k:%s">%s</span></span>'%(ch,''.join('<b>%d</b>'%i for i in range(10)))
        else: o+=ch
    return o
def rcells(items): return cells(*[C(a,roll(b)) for a,b in items],cls='c3')
TINT=[('168,128,66','122,92,42'),('88,118,160','62,86,128'),('160,98,112','128,66,82')]
def card2(i,c,lite=False):
    tc,td=TINT[i]
    return ('<div class="rr an" style="--d:%.2fs;--sd:%.1fs"><i class=no>%d</i><div class="rc rc2" style="--tc:%s;--td:%s"><div class=rt><i>!</i>%s</div>%s<div class=rf><span>出处 › %s</span><span class=pb>%s</span></div></div></div>'
            %(.1+i*.14,i*.9,i+1,tc,td,c[0],rcells(c[1]),c[2],c[3]))
def n10v2():
    old=''.join(card(i+1,c,x=False) for i,c in enumerate(CARDS))
    new=''.join(card2(i,c) for i,c in enumerate(CARDS))
    def scr(cards,wrap='',lite=False): return ph('AI 助手','<div %s>%s</div>'%(wrap,welcome(rig(False),cards,3,3)),lite=lite)
    fa=scr(old)
    fb=scr(new,'class=f1 style="--ts:.75s"')
    fc=scr(new,'style="--t:.6s"')
    fd=scr(new,'class=f1',lite=True)
    body=row(fr('a　现状：三张同一种琥珀色',fa),fr('b　v2 落定：三类各染一色（压库赭、到货雾蓝、跌价玫瑰灰）；此帧光扫在三张卡的不同位置',fb),fr('c　入场中帧 0.6 秒：序号与卡依次浮入，数字逐位滚到位',fc),fr('d　.lite 降级：实色细线，色只留标记点，不动',fd))
    shot('N10-v2-提醒卡着色与动效','N10-v2　问 AI 欢迎区「今天的 3 条」重做（颜色与动效）','入场：卡依次浮入 0.4 秒、间隔 0.14 秒，数字逐位滚动 0.8 秒；常驻：每 7 秒一道光扫（三张错开 0.9 秒）、提示点呼吸 3.2 秒；页面隐藏、减弱动态效果、.lite 全部静止。头像动效不动。参照：苹果天气卡按天气染色、钱包卡面染色',body,4)
def sg2(i,title,cs,mid,src,btn):
    tc,td=[('100,128,108','64,88,72'),('88,118,160','62,86,128'),('176,108,84','138,70,52')][i]
    return ('<div class="sg sg2 an" style="--d:%.2fs;--sd:%.1fs;--tc:%s;--td:%s"><div class=t>%s%s</div>%s%s<div class=ft><span>出处 › %s</span><span class=bt>%s</span></div></div>'
            %(.7+i*.14,i*.9,tc,td,title,AIT,rcells(cs),mid,src,btn))
def n13cards2(lite=False):
    c1=sg2(0,'本周已批 9 单，周三最多',[('已批','9 单'),('计划吨数','412.000 吨'),('驳回','1 单')],days([2,1,3,2,1],3,'五'),'已处理记录','看已处理')
    prop='<div class=prop><i style="flex:6;background:#6C86C4"></i><i style="flex:2;background:#B0883A"></i><i style="flex:1;background:#8A9199"></i></div>'
    c2=sg2(1,'最近批的多是计划单',[('计划单','6 单'),('出库修改','2 单'),('资料修改','1 单')],prop,'已处理记录','看计划单')
    c3=sg2(2,'FAKE_华澳 60 吨批后 3 天没出库',[('待出库','60.000 吨'),('已等','3 天'),('车辆','2 辆')],'','出库计划','看出库')
    return c1,c2,c3
def n13v2():
    lab='<div class="sl an" style="--d:.6s">AI 建议%s</div>'%AIT
    def screen(cs,wrap,t=None,lite=False):
        inner=seg2('待办 0','已处理')+done(t)+lab+''.join(cs)
        return ph('待审批','<div %s>%s</div>'%(wrap,inner),lite=lite)
    fa=screen(n13cards(),'class=f1')
    fb=screen(n13cards2(),'class=f1 style="--ts:.75s"')
    fc=screen(n13cards2(),'style="--t:1.05s"',t=1.05)
    fd=screen(n13cards2(),'class=f1',lite=True)
    body=row(fr('a　现状：三张同一种白玻璃',fa),fr('b　v2 落定：已批汇总鼠尾草绿、类型占比雾蓝、批后没出库赤陶；光扫在三张卡的不同位置',fb),fr('c　入场中帧 1.05 秒：完成态圆环对勾已画完，卡依次浮入，数字逐位滚动',fc),fr('d　.lite 降级：实色细线，不动',fd))
    shot('N13-v2-审批空状态AI建议着色与动效','N13-v2　审批空状态「AI 建议」三张卡重做（颜色与动效）','入场：卡依次浮入 0.4 秒、间隔 0.14 秒，数字逐位滚动 0.8 秒；常驻：每 7 秒一道光扫（三张错开 0.9 秒）；页面隐藏、减弱动态效果、.lite 全部静止。完成态圆环对勾不动。参照：苹果天气卡按天气染色、钱包卡面染色',body,4)
n10v2(); n13v2()
