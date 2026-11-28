# -*- coding: utf-8 -*-
# 22 AI 贸易新三页（aitrade/list、detail、settings）＋六岗入口。依据：手册 01 T07、02 §6、03 §11。数据均为合成。
from common import *
import common
common.CSS+='''
.dock{position:absolute;left:12px;right:12px;bottom:14px;height:68px;border-radius:34px;z-index:30;display:flex;align-items:center;gap:8px;padding:0 10px 0 22px;background:var(--noise),linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.30));border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.95),inset 0 -1px 0 rgba(60,66,72,.10),0 10px 26px rgba(30,36,40,.14);backdrop-filter:blur(20px) saturate(1.6);-webkit-backdrop-filter:blur(20px) saturate(1.6)}
.lite .dock{background:#FAF8F4;backdrop-filter:none;border:1px solid #D9D5CC;box-shadow:none}
.dock .sm{flex:1;line-height:1.2;font-size:12px;color:var(--ink3);min-width:0}.dock .sm b{display:block;font-size:16px;font-weight:700;color:var(--ink)}
.save{height:48px;border-radius:24px;padding:0 24px;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:600;white-space:nowrap}
.save.sub{padding:0 18px;font-size:15px}
.dock .save.sub2{color:var(--ink-g);text-shadow:none;background:linear-gradient(180deg,rgba(252,252,250,.99),rgba(244,244,241,.99));box-shadow:inset 0 1.5px 0 #fff,inset 0 0 0 1px rgba(255,255,255,.7),0 4px 10px rgba(30,36,40,.10)}.dock .save.sub2::before,.dock .save.sub2::after{opacity:.5}
.lite .dock .save.sub2{background:#F6F6F4;box-shadow:inset 0 0 0 1px #D2D4D2}
.tk{display:flex;gap:10px;align-items:flex-start;padding:13px 14px 12px;position:relative}.tk+.tk{border-top:1px solid var(--line)}
.tk .dot{margin:6px 0 0}
.tk .t{font-size:15px;font-weight:700;line-height:1.35}.tk .s{font-size:12px;color:var(--ink3);margin-top:3px;font-variant-numeric:tabular-nums}
.tk .g{display:flex;gap:6px;margin-top:7px;flex-wrap:wrap}
.tk .m{margin-left:auto;text-align:right;flex:none;padding-left:6px}.tk .m b{display:block;font-size:17px;font-weight:700;font-variant-numeric:tabular-nums}.tk .m small{font-size:10.5px;color:var(--ink3);font-weight:600}
.sc{padding:12px 14px 11px;position:relative}.sc+.sc{border-top:1px solid var(--line)}
.sc .h{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:700}.sc .h .rd{flex:none;width:18px;height:18px;border-radius:9px;border:1.5px solid var(--ink4);box-sizing:border-box}
.sc .nq{margin-top:9px}.sc .g{display:flex;gap:6px;margin-top:8px}
.sc.on{background:linear-gradient(180deg,rgba(255,255,255,.72),rgba(255,255,255,.44))}.sc.on .rd{border:5px solid var(--ink-g);background:#fff}
.lite .sc.on{background:#fff}
.hd2{padding:16px 16px 14px}.hd2 .k{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:rgba(255,255,255,.78);letter-spacing:.5px}
.hd2 .ti{font-size:20px;font-weight:700;line-height:1.38;margin-top:8px}
.hd2 .ft{display:flex;gap:8px;margin-top:12px}.hd2 .ft span{height:22px;line-height:22px;padding:0 10px;border-radius:11px;font-size:12px;font-weight:600;background:rgba(255,255,255,.2);border:1px solid rgba(255,255,255,.42);box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
.lite .hd2 .ft span{background:#5C6A6C;border:0;box-shadow:none}
.gcap.w{background:var(--warnbg);color:var(--warnfg);border-color:rgba(255,240,205,.7)}.gcap.e{background:rgba(176,88,72,.16);color:var(--out)}
.lite .gcap{background:#fff;border:1px solid #C4C6C6;box-shadow:none}.lite .gcap.w{background:#EFE5CC;border-color:#D8C9A0}.lite .gcap.e{background:#F0D6CF;border-color:#D9B8B0}
.tl{padding:6px 14px 8px}.tl .r{display:flex;gap:10px;padding:8px 0;position:relative;font-size:14px}.tl .r+.r::before{content:'';position:absolute;left:3.5px;top:-6px;height:14px;width:1px;background:var(--line)}
.tl .r .dot{margin:5px 0 0}.tl .r small{display:block;font-size:12px;color:var(--ink3);margin-top:1px;font-variant-numeric:tabular-nums}
.tg{width:46px;height:28px;border-radius:14px;background:rgba(60,66,72,.20);box-shadow:inset 0 1px 3px rgba(40,44,48,.22);position:relative;margin-left:auto;flex:none}
.tg::after{content:'';position:absolute;left:2px;top:2px;width:24px;height:24px;border-radius:12px;background:radial-gradient(90% 90% at 30% 15%,#fff,rgba(255,255,255,.82));box-shadow:0 2px 5px rgba(30,36,40,.28),inset 0 1px 0 #fff}
.tg.on{background:linear-gradient(180deg,rgba(98,128,112,.9),rgba(62,92,76,.92))}.tg.on::after{left:20px}
.lite .tg{background:#CFCBC3;box-shadow:none}.lite .tg.on{background:#46594E}
.bn{display:flex;align-items:center;gap:12px;padding:12px 14px}.bn .pr{width:36px;height:36px;border-radius:18px;font-size:16px}
.bn .t{font-size:16px;font-weight:600}.bn .s{font-size:12px;color:var(--ink3);margin-top:1px}.bn .a{margin-left:auto;color:var(--ink4);font-size:18px;display:flex;align-items:center;gap:8px}
.rk{display:flex;gap:8px;margin:2px 0 12px}.rk .btn{flex:1;height:44px;font-size:15px}.rk .btn:first-child:nth-last-child(3),.rk .btn:first-child:nth-last-child(3)~.btn{font-size:14px;padding:0 6px;white-space:nowrap}.rk .btn:first-child:nth-last-child(3)~.btn:nth-child(2){flex:1.8}
.rowk{display:flex;align-items:center;min-height:48px;padding:0 16px;font-size:15px;border-top:1px solid var(--line)}.rowk:first-child{border-top:0}
.rowk .k{width:84px;color:var(--ink3);font-size:14px;flex:none}.rowk .v{flex:1;font-weight:500;font-variant-numeric:tabular-nums}.rowk .v.ph2{color:var(--ink4);font-weight:400}.rowk .a{color:var(--ink4);font-size:18px}
.seg b{white-space:nowrap;font-size:14px;padding-left:4px;padding-right:4px}.seg b i{min-width:18px;height:18px;line-height:18px;padding:0 5px;margin-left:3px;font-size:11px}
.dk .mini small,.dk .nq small{color:rgba(255,255,255,.72)}.dk .mini b,.dk .nq b,.dk .nq u{color:#fff}
.mini{display:flex;gap:18px;margin-top:4px}.mini div{line-height:1.25}.mini small{display:block;font-size:10.5px;color:var(--ink3);font-weight:600}.mini b{font-size:13px;font-weight:600;font-variant-numeric:tabular-nums}
.tst{position:absolute;left:28px;right:28px;top:300px;z-index:41;border-radius:26px;padding:20px 22px;text-align:center;font-size:16px;font-weight:600;line-height:1.5;background:var(--noise),linear-gradient(180deg,rgba(255,255,255,.72),rgba(246,246,244,.58));backdrop-filter:blur(28px) saturate(1.7);-webkit-backdrop-filter:blur(28px) saturate(1.7);border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.95),0 14px 34px rgba(30,36,40,.22)}.lite .tst{background:#F6F6F4;backdrop-filter:none;border:1px solid #D2D4D2;box-shadow:none}
.nav2{display:flex;align-items:center;font-size:12px;color:var(--ink3);padding:2px 4px}
.sk{height:60px;border-radius:20px;margin-bottom:12px;background:rgba(60,66,72,.07)}.lite .sk{background:#E9E6E0}
.sp2{position:absolute;inset:0;z-index:35;background:rgba(36,40,44,.30)}
.act{position:absolute;left:12px;right:12px;bottom:14px;z-index:41;border-radius:26px;padding:6px;background:var(--noise),linear-gradient(180deg,rgba(255,255,255,.62),rgba(246,246,244,.50));backdrop-filter:blur(28px) saturate(1.7);-webkit-backdrop-filter:blur(28px) saturate(1.7);border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.95),0 14px 34px rgba(30,36,40,.22)}
.act .it{height:52px;line-height:52px;text-align:center;font-size:17px;font-weight:600;border-top:1px solid var(--line)}.act .it:first-child{border-top:0;height:auto;line-height:1.5;padding:12px 18px;font-size:13px;font-weight:500;color:var(--ink3)}
.lite .act{background:#F6F6F4;backdrop-filter:none;border:1px solid #D2D4D2;box-shadow:none}
'''
def mini(*x): return '<div class="mini">'+''.join('<div><small>%s</small><b>%s</b></div>'%y for y in x)+'</div>'
def sec(t,r=''): return '<div class="sec" style="display:flex">%s%s</div>'%(t,'<span style="margin-left:auto;font-weight:500">%s</span>'%r if r else '')
def nq(*x,c=None):
    c=c or len(x)
    return '<div class="nq" style="--c:%d">'%c+''.join('<div><small>%s</small><b class="%s">%s<u>%s</u></b></div>'%(y[0],y[3] if len(y)>3 else '',y[1],y[2] if len(y)>2 else '') for y in x)+'</div>'
def gc(t,k=''): return '<span class="gcap %s">%s</span>'%(k,t)
def pg(inner,top=2,back='‹ 返回'): return '<div class="pg" style="padding-top:%dpx">%s%s</div>'%(top,'<div class="nav2">%s</div>'%back if back else '',inner)
def h1(t,scope=''): return '<div class="lt" style="padding-bottom:4px"><h1 style="font-size:28px">%s</h1>%s</div>'%(t,scope)
def card(inner,extra=''): return '<div class="card2 nb" style="%s">%s</div>'%(extra,inner)
def rk(*b): return '<div class="rk">'+''.join('<div class="btn %s">%s</div>'%(c,t) for t,c in b)+'</div>'
def dock(sm,sb,main,sub=None,off=False):
    return '<div class="dock"><div class="sm"><b>%s</b>%s</div>%s<div class="save%s">%s</div></div>'%(sm,sb,('<div class="save sub sub2">%s</div>'%sub if sub else ''),' off' if off else '',main)
def rowk(k,v,ph=False,a=False,kw=0): return '<div class="rowk"><span class="k" %s>%s</span><span class="v%s">%s</span>%s</div>'%('style="width:%dpx"'%kw if kw else '',k,' ph2' if ph else '',v,'<span class="a">›</span>' if a else '')
def tkrow(dot,t,s,g,n,u): return '<div class="tk"><span class="dot %s"></span><div style="min-width:0"><div class="t">%s</div><div class="s">%s</div><div class="g">%s</div></div><div class="m"><b>%s</b><small>%s</small></div></div>'%(dot,t,s,g,n,u)
def hd(k,ti,*ft): return '<div class="card2 dk hd2"><div class="k">%s</div><div class="ti">%s</div><div class="ft">%s</div></div>'%(k,ti,''.join('<span>%s</span>'%x for x in ft))
def tl(*r): return '<div class="tl">'+''.join('<div class="r"><span class="dot %s"></span><div>%s<small>%s</small></div></div>'%x for x in r)+'</div>'
TB={'boss':[('▦','看板'),('▤','报告'),('≡','流水'),('☺','我的')]}
TABS={'boss':['待我决定','正在跟进','观察机会','已关闭'],'sales':['待我核实','跟进中','已反馈'],'buy':['待询价','条件变化','跟进中'],'keep':['待核数量','待核资料','处理中'],'guest':['需我补信息','订单提醒','我的需求'],'admin':['失败待处理','恢复中','已恢复']}

RIG_CSS='''
.rig{display:block;position:relative;height:0;padding-bottom:133.63%;flex:none}.rig .l0,.rig .lay{position:absolute;top:0;left:0;width:100%;height:100%}
.rig .bd{position:absolute;top:0;left:0;width:100%;height:100%}.rig .lay{object-fit:contain}
.rig .lid{position:absolute;top:39.8%;width:11.6%;height:8%;border-radius:50%;transform:scaleY(0)}.rig .lid.l{left:35%}.rig .lid.r{left:54.6%}
'''
common.CSS+=RIG_CSS
def rig(w):
    return '<span class="rig" style="width:%dpx"><span class="bd"><img class="lay" src="ai-rig/ai-torso.png"><img class="lay" src="ai-rig/ai-arm.png"><span class="l0"><img class="lay" src="ai-rig/ai-head.png"><i class="lid l"></i><i class="lid r"></i></span></span></span>'%w
def bn(ic,t,s,right):
    w='<span style="width:44px;display:flex;justify-content:center;flex:none;margin:-8px 0">%s</span>' if ic.startswith('<span class="rig"') else '<span class="pr">%s</span>'
    return '<div class="bn">'+w%ic+'<div><div class="t">%s</div><div class="s">%s</div></div><div class="a">%s</div></div>'%(t,s,right)
SCOPE=gc('公司范围')
# ---------- 列表 ----------
def L_boss(tab=0,rows=None,extra='',cls='',title='山晋智能体建议 · 列表 · 领导 · 待我决定'):
    sg=seg(['待我决定<i>3</i>','正在跟进','观察机会','已关闭'],tab)
    r=rows or (tkrow('d-e','需要决定：HRB400E Φ25 老库存 80.000 吨怎么出',mini(('库龄','62 天'),('距上次出库','21 天')),gc('10-08 前','w')+gc('版本 2'),'80.000','吨')
     +tkrow('d-w','需要决定：Φ18 补货缺口 40.000 吨',mini(('已确认需求','40.000 吨'),('在途','10.000 吨')),gc('10-09 前'),'30.000','吨缺口')
     +tkrow('d-w','需要决定：快卖机会 Φ20 10.000 吨',mini(('询价','2 条')),gc('无期限'),'待核','毛利'))
    t=pg(h1('山晋智能体建议',SCOPE)+extra+sg+'<div style="height:10px"></div>'+card(r))
    if not cls: t+=mk(1,350,100)+mk(2,350,150)+mk(3,350,260)
    lg=None if cls else ['范围标签一直显示，公司领导＝公司范围；单位领导＝本单位名','四个页签对应 inbox／following／watch／closed，计数只在读到时显示','每条先写「需要决定」，右侧一个主数（吨），期限与版本用玻璃小胶囊，缺失写「无期限」']
    return frame(cls,title,t+tabbar(TB['boss'],1),lg)
def L_sales(cls=''):
    sg=seg(['待我核实<i>2</i>','跟进中','已反馈'],0)
    r=tkrow('d-w','山西某某建设 Φ25 近期还要不要','客户归属：你',gc('10-06 前','w'),'40.000','吨')+tkrow('d-i','晋城某某工程 Φ18 交期','客户归属：你',gc('无期限'),'12.000','吨')
    return frame(cls,'山晋智能体建议 · 列表 · 业务经理',pg(h1('山晋智能体建议',gc('我的客户'))+sg+'<div style="height:10px"></div>'+card(r))+tabbar([('▦','看板'),('▤','计划'),('≡','流水'),('☺','我的')],1))
def L_guest(cls=''):
    sg=seg(['需我补信息<i>1</i>','订单提醒','我的需求'],0)
    r=tkrow('d-w','JH-0925 提货日期','当前在业务经理处',gc('10-05 前','w'),'1','项')
    return frame(cls,'山晋智能体建议 · 列表 · 客户',pg(h1('山晋智能体建议',gc('本公司'))+sg+'<div style="height:10px"></div>'+card(r))+tabbar([('▦','现货'),('▤','提计划'),('☺','我的计划')],2))
def L_empty():
    return frame('','山晋智能体建议 · 列表 · 空态',pg(h1('山晋智能体建议',SCOPE)+seg(TABS['boss'],0)+exb('暂无待我决定的建议'))+tabbar(TB['boss'],1))
def L_fail():
    e='<div class="card2 ge" style="margin:12px 0"><div class="ln" style="padding:13px 16px"><span class="dot d-e"></span><b style="font-weight:600">没加载出来，点此重试</b></div></div>'
    t=pg(h1('山晋智能体建议',SCOPE)+seg(TABS['boss'],0)+e+'<div class="sk"></div><div class="sk"></div>')+tabbar(TB['boss'],1)+mk(1,350,200)
    return frame('','山晋智能体建议 · 列表 · 读取失败',t,['读取失败：页签不出计数，不写 0、不写「暂无」；骨架灰条占位；有旧可信内容时改走「旧数据」帧'])
def L_stale():
    s='<div class="card2 gw" style="margin:12px 0"><div class="ln" style="padding:12px 16px"><span class="dot d-w"></span><b style="font-weight:600;font-variant-numeric:tabular-nums">数据截至 10-02 18:00</b><span class="tag w" style="margin-left:auto">刷新</span></div></div>'
    r=tkrow('d-g','需要决定：HRB400E Φ25 老库存 80.000 吨怎么出',mini(('库龄','62 天')),gc('10-08 前'),'80.000','吨')+tkrow('d-g','需要决定：Φ18 补货缺口 40.000 吨',mini(('在途','10.000 吨')),gc('10-09 前'),'30.000','吨缺口')
    t=pg(h1('山晋智能体建议',SCOPE)+seg(['待我决定<i>2</i>','正在跟进','观察机会','已关闭'],0)+s+'<div style="opacity:.62">'+card(r)+'</div>')+tabbar(TB['boss'],1)+mk(1,350,170)
    return frame('','山晋智能体建议 · 列表 · 旧数据过期',t,['旧数据：保留内容与来源时间，圆点转中灰，整块降透明度；详情里决策按钮禁用，先刷新'])
def L_unk():
    r=tkrow('d-w','HRB400E Φ25 老库存 80.000 吨','你刚确认了方案 A',gc('结果未明','w'),'80.000','吨')+tkrow('d-e','需要决定：Φ18 补货缺口 40.000 吨',mini(('在途','10.000 吨')),gc('10-09 前'),'30.000','吨缺口')
    t=pg(h1('山晋智能体建议',SCOPE)+seg(['待我决定<i>2</i>','正在跟进','观察机会','已关闭'],0)+'<div style="height:10px"></div>'+card(r))+tabbar(TB['boss'],1)+mk(1,350,250)
    return frame('','山晋智能体建议 · 列表 · 结果未明',t,['提交超时的那条：琥珀胶囊「结果未明」，点进详情走共用层「查看现在的状态」；不显示失败，也不写已完成'])
# ---------- 详情（六岗） ----------
def D_boss(cls=''):
    sch=('<div class="sc on"><div class="h"><span class="rd"></span>按当前条件销售<span class="mr2" style="margin-left:auto">%s</span></div>'%gc('方案 A')
         +nq(('数量','80.000','吨'),('收入','24.800','万元'),('毛利','+0.800','万元','up'))+'<div class="g">'+gc('成本 24.000 万元')+gc('资金 0.050 万元')+gc('回款 账期 30 天')+'</div></div>'
         +'<div class="sc"><div class="h"><span class="rd"></span>按另一报价销售<span class="mr2" style="margin-left:auto">'+gc('方案 B')+'</span></div>'
         +nq(('数量','80.000','吨'),('收入','待核报价','',''),('毛利','—','',''))+'<div class="g">'+gc('成本 24.000 万元')+gc('报价待核实','w')+'</div></div>'
         +'<div class="sc"><div class="h"><span class="rd"></span>持有 14 天再卖<span class="mr2" style="margin-left:auto">'+gc('方案 C')+'</span></div>'
         +nq(('数量','80.000','吨'),('新增资金','0.050','万元'),('复查日','10-17','',''))+'<div class="g">'+gc('累计资金 0.100 万元')+gc('售价或需求变化时复查')+'</div></div>')
    ev=card(rowk('库龄','62 天')+rowk('库龄基准','账面成本层库龄',kw=96)+rowk('距上次出库','21 天')+rowk('来源','JH-0925',a=True),'')
    t=pg(hd('山晋智能体建议 · 公司范围','需要决定：HRB400E Φ25 老库存 80.000 吨怎么出','10-08 前','版本 2')+sec('方案')+card(sch,'padding:0')+rk(('拒绝','line'),('安排核实','line'),('问AI','line'))+sec('依据','查看依据 ›')+ev+sec('进度')+card(tl(('d-i','已生成','10-03 09:00'),('d-w','等你决定','已等 1 天')),'padding:0'),back='‹ 山晋智能体建议')
    t+=dock('方案 A','按当前条件销售','确认方案','暂缓')
    if not cls: t+=mk(1,350,70)+mk(2,350,300)+mk(3,350,560)+mk(4,350,720)
    lg=None if cls else ['顶部深玻璃块先写「需要决定：……」，下接期限、版本；范围标签随身','三方案纵向并排比数量／收入／毛利（成本、资金、回款放胶囊）；缺报价写「待核报价」，不写 0；选中＝白底＋实心单选点','拒绝／安排核实／问AI 并排三枚；查看依据＝依据标题右侧文字链；库龄写明「账面成本层」','悬浮坞：左显示所选方案，右主按钮「确认方案」、次按钮「暂缓」']
    return frame(cls,'山晋智能体建议 · 详情 · 公司领导 · '+('正常态' if not cls else '.lite 降级态'),t,lg)
def D_unit():
    s=card(nq(('本单位在库','80.000','吨'),('库龄','60 天以上','',''),('近 14 天出库','0.000','吨')),'padding:14px 16px')
    s2=card(rowk('60 天以上','80.000 吨')+rowk('30–59 天','20.000 吨')+rowk('30 天内','50.000 吨'),'')
    t=pg(hd('山晋智能体建议 · 晋城分公司','需要决定：本单位 Φ25 老库存怎么出','10-08 前')+sec('本单位汇总')+s+sec('按库龄')+s2+sec('进度')+card(tl(('d-w','等你决定','已等 1 天')),'padding:0'),back='‹ 山晋智能体建议')+dock('','','确认方案','暂缓')
    t+=mk(1,350,70)+mk(2,350,470)
    return frame('','山晋智能体建议 · 详情 · 分公司／科室领导',t,['范围标签＝本单位名；无批次、日期、单号、供应商、成本、毛利，只出汇总与库龄档（02 §6）','整块不出：依据里的来源单据与成本行'])
def D_sales():
    f=card(rowk('客户','山西某某建设',a=True)+rowk('规格','HRB400E Φ25',a=True)+rowk('吨数','40.000')+rowk('需要日期','10-12',a=True)+rowk('意向价（非报价）','',ph=True,kw=130),'')
    t=pg(hd('山晋智能体建议 · 我的客户','山西某某建设 近期是否还要 Φ25','10-06 前')+sec('客户')+card(rowk('客户归属','你')+rowk('最近成交日','09-12')+rowk('成交吨数','20.000 吨'),'')+sec('确认需求')+seg(['有需求','暂无需求','其他'],0)+'<div style="height:10px"></div>'+f+rk(('查看自己的单','line'),('问AI','line')),back='‹ AI 建议')+dock('','','反馈需求','进入原计划')
    t+=mk(1,350,70)+mk(2,350,340)
    return frame('','山晋智能体建议 · 详情 · 业务经理',t,['先写客户归属与要核实的事；客户从授权名单里选；「意向价（非报价）」明示不是承诺报价','「暂无需求／其他」只选原因，不出数量字段','不出采购价、利润、底价；其他经理的客户不出现'])
def D_buy():
    tbl=card(rowk('供应来源','',ph=True,a=True)+rowk('同规格采购价','',ph=True,kw=110)+rowk('含税运费','',ph=True,a=True)+rowk('付款条件','',ph=True,a=True)+rowk('交期','',ph=True,a=True)+rowk('报价有效期','',ph=True,a=True,kw=96),'')
    t=pg(hd('山晋智能体建议 · 采购','HRB400E Φ25 补货询价','10-09 前')+sec('方案内约束')+card(nq(('数量上限','40.000','吨'),('单价上限','3,050','元/吨')),'padding:14px 16px')+sec('报价')+tbl+rk(('条件变化','line'),('进入原采购或结算','line'),('问AI','line')),back='‹ 山晋智能体建议')+dock('','','核报价','暂无货源')
    t+=mk(1,350,70)+mk(2,350,230)
    return frame('','山晋智能体建议 · 详情 · 物采',t,['只核条件、不承诺采购；约束数格写清上限，超出提示领导重新判断','能带已有资料的行自动带入；不出销售价、毛利','「进入原采购或结算」＝原采购／结算页'])
def D_keep():
    t=pg(hd('山晋智能体建议 · 库房','HRB400E Φ25 库存数量','今天')+sec('要核实的')+card(rowk('规格','HRB400E Φ25')+rowk('库房','晋城库')+rowk('系统数量','80.000 吨')+rowk('原单','JH-0925',a=True),'')+rk(('查看原单','line'),('问AI','line')),back='‹ 山晋智能体建议')+dock('','','核实并反馈','报告差异')
    t+=mk(1,350,70)
    return frame('','山晋智能体建议 · 详情 · 库管',t,['只出规格、数量、原单；不出进价、毛利、销售策略；正式数量与证据仍在原业务页保存'])
def D_guest():
    t=pg(hd('我的订单 · 本公司','JH-0925 的提货日期','10-05 前')+sec('订单')+card(rowk('订单状态','提货计划审核中')+rowk('当前岗位','业务经理')+rowk('你的下一步','补提货日期'),'')+sec('进度')+card(tl(('d-i','已提交','10-03 09:20'),('d-w','等你补日期','已等 1 天')),'padding:0')+rk(('查本公司允许订单','line'),('追问状态','line')),back='‹ AI 建议')+dock('','','补需求','更正需要时间')
    t+=mk(1,350,70)
    return frame('','山晋智能体建议 · 详情 · 客户',t,['写清订单状态、当前处理岗位、你下一步做什么；不出内部价、盈亏、他人客户','自然语言补需求只整理成草稿；规格数量不明先核实'])
def D_admin():
    t=pg(hd('山晋智能体建议 · 运维','故障：规则扫描失败','今天 09:05')+sec('诊断')+card(rowk('runId','r-20261003-0905')+rowk('类别','源读取失败')+rowk('源完整性','orders 完整')+rowk('','prices 不完整')+rowk('重试','已重试')+rowk('发送','未发送'),'')+rk(('查看设置','line'),('反馈恢复','line')),back='‹ 山晋智能体建议')+dock('','','诊断','有界重试')
    t+=mk(1,350,70)
    return frame('','山晋智能体建议 · 详情 · 运维',t,['只出故障类别、时间、runId、源完整性与恢复动作，不带密钥与业务全文；恢复以重跑成功为准，没有「已修好」键'])
# ---------- 详情四种状态 ----------
def D_fail():
    e='<div class="card2 ge" style="margin:12px 0"><div class="ln" style="padding:13px 16px"><span class="dot d-e"></span><b style="font-weight:600">没加载出来，点此重试</b></div></div>'
    return frame('','山晋智能体建议 · 详情 · 读取失败',pg(e+'<div class="sk" style="height:110px"></div><div class="sk"></div><div class="sk"></div>',back='‹ 山晋智能体建议')+dock('','','确认方案','暂缓',off=True)+mk(1,350,70),['读不到：不出任何数字，按钮禁用，保留重试'])
def D_stale():
    s='<div class="card2 gw" style="margin:12px 0"><div class="ln" style="padding:12px 16px"><span class="dot d-w"></span><b style="font-weight:600;font-variant-numeric:tabular-nums">数据截至 10-02 18:00</b><span class="tag w" style="margin-left:auto">刷新</span></div></div>'
    t=pg(s+'<div style="opacity:.62">'+hd('山晋智能体建议 · 公司范围','需要决定：HRB400E Φ25 老库存 80.000 吨怎么出','10-08 前','版本 2')+sec('方案 A')+card(nq(('数量','80.000','吨'),('收入','24.800','万元'),('毛利','+0.800','万元')),'padding:14px 16px')+'</div>',back='‹ 山晋智能体建议')+dock('','','确认方案','暂缓',off=True)+mk(1,350,90)
    return frame('','山晋智能体建议 · 详情 · 旧数据过期',t,['旧数据：保留内容与来源时间，整块降透明度；确认／暂缓禁用，先刷新；服务端另按版本拒旧确认'])
def D_unk():
    t=pg(hd('山晋智能体建议 · 公司范围','需要决定：HRB400E Φ25 老库存 80.000 吨怎么出','10-08 前','版本 2')+sec('方案')+card('<div class="sc on"><div class="h"><span class="rd"></span>按当前条件销售</div>'+nq(('数量','80.000','吨'),('收入','24.800','万元'),('毛利','+0.800','万元'))+'</div>','padding:0'),back='‹ 山晋智能体建议')
    t+='<div class="sp2"></div><div class="act"><div class="it">还没确认是否提交上</div><div class="it" style="color:var(--ink-g)">查看这张单现在的状态</div><div class="it" style="color:var(--ink-g)">再交一次</div><div class="it" style="color:var(--ink-g)">转运维核实</div><div class="it" style="color:var(--ink3)">取消</div></div>'+mk(1,350,420)
    return frame('','山晋智能体建议 · 详情 · 结果未明',t,['提交超时：共用层结果未明半屏原文（api.js:298 unknownSheet），按钮类不加「填的内容都还在」；表单类（业务经理反馈需求、客户补需求）才加'])
def D_inv():
    bt=lambda x:'<span style="display:inline-block;margin:0 5px;padding:9px 20px;border-radius:20px;background:rgba(255,255,255,.7);border:1px solid rgba(255,255,255,.9);font-size:14px;font-weight:600;color:var(--ink2)">%s</span>'%x
    one=lambda tx,bs:'<div style="zoom:.8;margin-bottom:26px">'+exb(tx)+'</div><div style="text-align:center">'+''.join(bt(x) for x in bs)+'</div>'
    t=pg(one('这次定位已失效',['去所属列表','重试']),back='‹ 山晋智能体建议')
    return frame('','山晋智能体建议 · 详情 · 失效（含无权、旧分享链接）',t+mk(1,200,120),['失效、无权、旧分享链接合为一帧：「这次定位已失效」＋去所属列表、重试（detail wxml:569～572）；为隔离合并，不告诉人「这一单存在但你看不到」；回本人建议列表，不去其他岗位首页'])
# ---------- 设置 ----------
def S_all(cls='',admin=False,guest=False):
    if guest: g=card(rowk('站内提醒','')+'',''); 
    def sw(k,on,sub=''): return '<div class="rowk" style="min-height:54px"><div><div style="font-size:15px">%s</div>%s</div><span class="tg %s"></span></div>'%(k,('<div style="font-size:12px;color:var(--ink3);margin-top:1px">%s</div>'%sub) if sub else '','on' if on else '')
    if guest:
        p=card(sw('微信通知',0)+rowk('免打扰','22:00～08:00'),'')
        ti='设置 · 客户（商业供货建议：政策确认后才出）'
    else:
        p=card(sw('微信通知',1)+rowk('免打扰','22:00～08:00'),'')
        ti='设置 · '+('运维' if admin else '领导／业务经理／物采／库管')
    body=h1('设置')+sec('个人偏好')+p
    if admin:
        body+=sec('技术配置')+card(rowk('模型方式','仅规则',a=True),'')
        body+='<div class="btn line" style="height:46px;margin-top:2px">手动扫描</div>'
    t=pg(body,back='‹ 返回')
    lg=None
    if not cls and not guest and not admin: lg=['个人偏好：微信通知（未授权时右侧改「去开启 ›」）、免打扰 22:00～08:00（全员共用，只读，无箭头）；所有岗位都有','不出「怎么用」类说明字']
    if admin and not cls: lg=['技术配置区只有运维可见：模型方式、手动扫描（带签名令牌）；定时扫描开关、今日预算数格未实施，图中不画']
    if guest and not cls: lg=['「商业供货建议」：政策确认后才出（手册 03 §11），默认不画这一行；出现时默认关']
    return frame(cls,ti+(' · .lite 降级态' if cls else ''),t+(mk(1,350,150) if lg else ''),lg)
# ---------- 六岗入口 ----------
def entry(ic,t,s,cnt,k='u'):
    return '<div class="grp" style="margin-bottom:12px">'+bn(ic,t,s,'<span class="tag %s" style="margin:0">%s</span>›'%('w' if k=='u' else '',cnt))+'</div>'
def blocks(n=3,h=84): return ''.join('<div class="card2 nb" style="height:%dpx;padding:16px"><div class="skel" style="margin:0 0 10px;width:46%%"></div><div class="skel" style="margin:0;width:78%%"></div></div>'%h for _ in range(n))
def E_boss():
    return frame('','入口 · 领导 · 经营报告顶部「山晋智能体建议」',pg(h1('经营报告')+entry(rig(42),'山晋智能体建议','公司范围','3 待我决定')+blocks(3,110),back='')+tabbar(TB['boss'],1)+mk(1,350,130),['领导：经营报告页顶，一行玻璃入口＋「N 待我决定」；不动报告原指标。我的页另有同名入口（运维／库管／物采／业务经理同）'])
def E_sales():
    return frame('','入口 · 业务经理 · 计划页',pg(h1('计划')+entry(rig(42),'山晋智能体建议','我的客户','2 待我核实')+blocks(3,100),back='')+tabbar([('▦','看板'),('▤','计划'),('≡','流水'),('☺','我的')],1)+mk(1,350,130),['业务经理：计划页顶部一行入口；页签仍是 看板／计划／流水／我的'])
def E_buy():
    return frame('','入口 · 物采 · 结算页',pg(h1('结算')+entry(rig(42),'山晋智能体建议','采购','1 待询价')+blocks(3,100),back='')+tabbar([('▦','看板'),('▤','结算'),('≡','流水'),('☺','我的')],1)+mk(1,350,130),['物采：结算页顶部一行；页签不变'])
def E_keep():
    return frame('','入口 · 库管 · 提货页（planexport）',pg(h1('提货')+entry(rig(42),'山晋智能体建议','库房','1 待核数量')+blocks(3,100),back='')+tabbar([('▦','看板'),('▤','提货'),('✚','入库'),('≡','流水'),('☺','我的')],1)+mk(1,350,130),['库管：提货页顶部一行；不加在闻喜库；库管页签 看板／提货／入库／流水／我的 不变；入口文件 planexport＝库管「提货」页签，同一页（审核定）'])
def E_guest():
    return frame('','入口 · 客户 · 我的计划',pg(h1('我的计划')+entry(rig(42),'山晋智能体建议','本公司','1 需我补信息')+blocks(3,100),back='')+tabbar([('▦','现货'),('▤','提计划'),('☺','我的计划')],2)+mk(1,350,130),['客户：我的计划页顶部一行；现货首页不加；商业供货建议默认关'])
def E_admin():
    P='<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>'
    def it0(t,d=False): return '<div style="width:25%%;text-align:center;padding:6px 0;position:relative"><div class="ib" style="width:44px;height:44px;border-radius:13px;margin:0 auto"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#7C756A" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="margin-top:11px">%s</svg></div><div style="font-size:11px;margin-top:4px;white-space:nowrap">%s</div>%s</div>'%(P,t,'<span class="dot d-e" style="position:absolute;top:4px;right:16px;margin:0"></span>' if d else '')
    def it(t,d=False):
        if t!='山晋智能体建议': return it0(t,d)
        return '<div style="width:25%%;text-align:center;padding:6px 0;position:relative"><div style="width:44px;height:44px;margin:0 auto;position:relative"><div style="position:absolute;left:0;top:-13px;width:44px">'+rig(44)+'</div></div><div style="font-size:11px;margin-top:4px;white-space:nowrap">'+t+'</div>'+('<span class="dot d-e" style="position:absolute;top:4px;right:7px;margin:0"></span>' if d else '')+'</div>'
    g='<div class="card2" style="background:linear-gradient(180deg,rgba(255,255,255,.4),rgba(255,255,255,.28));padding:10px 4px;display:flex;flex-wrap:wrap">'+it('单号自检')+it('AI 使用统计')+it('山晋智能体建议',True)+it('建议设置')+'</div>'
    t=pg('<div class="lt" style="padding-bottom:2px"><h1>我的</h1></div>'+uc('山晋国贸','马某某','运维','150****3388')+'<div style="height:10px"></div>'+sec('业务工具')+g,back='')+tabbar([('▦','看板'),('✚','入库'),('≡','流水'),('☺','我的')],3)+mk(1,350,430)
    return frame('','入口 · 运维 · 我的 · 业务工具宫格',t,['运维：我的页业务工具宫格加「山晋智能体建议」「建议设置」两格（红点＝有失败待处理）；原有宫格不动'])

def D_nf():
    sch=('<div class="sc on"><div class="h"><span class="rd"></span>按当前条件销售<span class="mr2" style="margin-left:auto">%s</span></div>'%gc('方案 A')
         +nq(('数量','80.000','吨'),('收入','待核','',''),('毛利','—','',''))+'</div>'
         +'<div class="sc"><div class="h"><span class="rd"></span>持有 14 天再卖<span class="mr2" style="margin-left:auto">'+gc('方案 C')+'</span></div>'
         +nq(('数量','80.000','吨'),('新增资金','待核','',''),('复查日','10-17','',''))+'</div>')
    ev=card(rowk('库龄','62 天')+rowk('来源','JH-0925',a=True),'')
    t=pg(hd('山晋智能体建议 · 公司范围','需要决定：HRB400E Φ25 老库存 80.000 吨怎么出','10-08 前','版本 2')+sec('方案')+card(sch,'padding:0')+rk(('拒绝','line'),('安排核实','line'),('问AI','line'))+sec('依据','查看依据 ›')+ev,back='‹ 山晋智能体建议')+dock('方案 A','按当前条件销售','确认方案','暂缓')
    t+=mk(1,350,300)+mk(2,350,420)
    return frame('','山晋智能体建议 · 详情 · 公司领导 · 待核',t,['FIFO 引擎未就绪：盈亏、毛利、收入一律不出，写「待核」或「—」，不写 0、不写估算；按钮仍可用（决定不依赖盈亏结论）'])
def D_saved():
    t=pg(hd('山晋智能体建议 · 公司范围','需要决定：HRB400E Φ25 老库存 80.000 吨怎么出','10-08 前','版本 2')+sec('方案')+card('<div class="sc on"><div class="h"><span class="rd"></span>按当前条件销售</div>'+nq(('数量','80.000','吨'),('收入','24.800','万元'),('毛利','+0.800','万元','up'))+'</div>','padding:0'),back='‹ 山晋智能体建议')+dock('方案 A','按当前条件销售','确认方案','暂缓')
    t+='<div class="sp2"></div><div class="tst">经营安排已保存，业务仍按原审批流程办理</div>'+mk(1,350,330)
    return frame('','山晋智能体建议 · 详情 · 领导点「确认方案」之后',t,['结果提示用手册 03 §11 原话；不写「采购已完成」「锁货成功」；提示消失后详情进度加一行「已决定」'])
def E_me(cls=''):
    P={'山晋智能体建议':'<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>','山晋智能体建议':'<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>'}
    def it0(t,d=False): return '<div style="width:25%%;text-align:center;padding:6px 0;position:relative"><div class="ib" style="width:44px;height:44px;border-radius:13px;margin:0 auto"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#7C756A" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="margin-top:11px">%s</svg></div><div style="font-size:11px;margin-top:4px;white-space:nowrap">%s</div>%s</div>'%(P[t],t,'<span class="dot d-e" style="position:absolute;top:4px;right:16px;margin:0"></span>' if d else '')
    def it(t,d=False):
        if t!='山晋智能体建议': return it0(t,d)
        return '<div style="width:25%%;text-align:center;padding:6px 0;position:relative"><div style="width:44px;height:44px;margin:0 auto;position:relative"><div style="position:absolute;left:0;top:-13px;width:44px">'+rig(44)+'</div></div><div style="font-size:11px;margin-top:4px;white-space:nowrap">'+t+'</div>'+('<span class="dot d-e" style="position:absolute;top:4px;right:7px;margin:0"></span>' if d else '')+'</div>'
    g='<div class="card2" style="background:linear-gradient(180deg,rgba(255,255,255,.4),rgba(255,255,255,.28));padding:10px 4px;display:flex;flex-wrap:wrap">'+it('山晋智能体建议',True)+'</div>'
    t=pg('<div class="lt" style="padding-bottom:2px"><h1>我的</h1></div>'+uc('山晋国贸','王某某','领导','136****0001')+'<div style="height:10px"></div>'+sec('业务工具')+g,back='')+tabbar(TB['boss'],3)+mk(1,350,300)
    return frame('','入口 · 领导／库管／物采／业务经理 · 我的 · 业务工具宫格（以领导为例）',t,['非运维四岗「我的」页业务工具宫格各加一格，红点＝有待办：领导、库管、物采＝「山晋智能体建议」，业务经理＝「AI建议」（手册 §11）；原宫格不动','客户入口在「我的计划」，不在这里；运维另有两格（见上一帧）'])
def main():
    write('22-AI贸易列表',[L_boss(),L_sales(),L_guest(),L_empty(),L_fail(),L_stale(),L_unk(),L_boss(cls='lite',title='山晋智能体建议 · 列表 · 领导 · .lite 降级态')])
    write('22-AI贸易详情-岗位',[D_boss(),D_boss('lite'),D_unit(),D_sales(),D_buy(),D_keep(),D_guest(),D_admin()])
    write('22-AI贸易详情-状态',[D_nf(),D_saved(),D_fail(),D_stale(),D_unk(),D_inv()])
    write('22-AI贸易设置',[S_all(),S_all(guest=True),S_all(admin=True),S_all('lite')])
    write('22-AI贸易六岗入口',[E_boss(),E_sales(),E_buy(),E_keep(),E_guest(),E_me(),E_admin()])
if __name__=='__main__': main()
