# -*- coding: utf-8 -*-
# 14 入库录入页 重新设计（10-02 晚）：参照 iOS 26「设置」App 分组玻璃列表＋「钱包」卡片详情信息格；入口无色透明玻璃
from common import *
import common
common.CSS+='''
.gl{position:relative;border-radius:22px;margin-bottom:12px;background:var(--noise),linear-gradient(180deg,rgba(255,255,255,.52),rgba(255,255,255,.18));border:1px solid rgba(255,255,255,.66);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.95),inset 0 -1px 0 rgba(60,66,72,.10),0 8px 22px rgba(30,36,40,.08);backdrop-filter:blur(16px) saturate(1.5);-webkit-backdrop-filter:blur(16px) saturate(1.5)}
.gl.nb2{backdrop-filter:none;-webkit-backdrop-filter:none}
.gl.milk{background:var(--noise),linear-gradient(180deg,rgba(250,250,248,.97),rgba(238,238,235,.94));backdrop-filter:none}
.lite .gl{background:#FAF8F4!important;backdrop-filter:none;border:1px solid #D9D5CC;box-shadow:none}
.gh{font-size:13px;font-weight:600;color:var(--ink3);padding:2px 8px 6px}
.er{position:relative;display:flex;align-items:center;gap:12px;min-height:54px;padding:0 14px 0 12px;font-size:16px;color:var(--ink);font-weight:500}
.er+.er::before{content:'';position:absolute;left:58px;right:0;top:0;height:1px;background:var(--line)}
.er .a{margin-left:auto;color:var(--ink4);font-size:18px}
.eb{flex:none;width:34px;height:34px;border-radius:17px;display:flex;align-items:center;justify-content:center;background:var(--noise),radial-gradient(90% 90% at 30% 15%,rgba(255,255,255,.95),rgba(255,255,255,.34));border:1px solid rgba(255,255,255,.8);box-shadow:inset 0 1px 0 #fff,inset 0 -1px 0 rgba(60,66,72,.12),0 2px 6px rgba(30,36,40,.10)}
.lite .eb{background:#EDEBE6;border:1px solid #D2D4D4;box-shadow:none}
.cnt{margin-left:auto;display:flex;align-items:center;height:24px;padding:0 10px 0 9px;border-radius:12px;font-size:13px;font-weight:600;color:var(--ink);background:linear-gradient(180deg,rgba(255,255,255,.80),rgba(255,255,255,.34));border:1px solid rgba(255,255,255,.8);box-shadow:inset 0 1px 0 #fff,0 1px 3px rgba(30,36,40,.10)}
.cnt .dot{margin-right:5px}.cnt+.a{margin-left:8px}
.lite .cnt{background:#fff;border:1px solid #C4C6C6;box-shadow:none}
.hero2{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px}
.hero2 .gl{margin:0;height:100px;padding:12px 14px;display:flex;flex-direction:column;justify-content:space-between;border-radius:24px}
.hero2 .eb{width:42px;height:42px;border-radius:21px}
.hero2 b{font-size:16px;font-weight:600}
.ck{text-wrap:balance;width:25%;padding:0 4px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;position:relative;font-size:12px;color:var(--ink2);text-align:center;line-height:1.25;font-weight:500}
.ck u{text-decoration:none;position:relative;width:58px;height:58px;border-radius:29px;margin-bottom:6px;display:flex;align-items:center;justify-content:center;background:var(--noise),radial-gradient(90% 90% at 30% 15%,rgba(255,255,255,.95),rgba(255,255,255,.30));border:1px solid rgba(255,255,255,.8);box-shadow:inset 0 1.5px 0 #fff,inset 0 -1.5px 0 rgba(60,66,72,.12),0 6px 14px rgba(30,36,40,.12)}
.lite .ck u{background:#EDEBE6;border:1px solid #D2D4D4;box-shadow:none}
.ck .cnt{position:absolute;top:-4px;right:calc(50% - 38px);margin:0;height:22px}
.cells{display:grid;grid-template-columns:1fr 1fr}
.cl{position:relative;padding:10px 14px 11px;min-height:58px}
.cl:nth-child(even)::before{content:'';position:absolute;left:0;top:10px;bottom:10px;width:1px;background:var(--line)}
.cl:nth-child(n+3)::after{content:'';position:absolute;left:0;right:0;top:0;height:1px;background:var(--line)}
.cl:nth-child(even)::after{left:0}
.cl.full{grid-column:1/3}.cl.full::before{display:none}
.cl small{display:block;font-size:12px;color:var(--ink3);margin-bottom:3px}
.cl span{font-size:16px;font-weight:500;color:var(--ink)}.cl span.p{color:var(--ink4);font-weight:400}
.cl u{text-decoration:none;color:var(--ink3);font-size:13px;margin-left:4px}
.cl i{position:absolute;right:12px;top:30px;font-style:normal;color:var(--ink4);font-size:16px}
.cl.foc{background:linear-gradient(180deg,rgba(255,255,255,.96),rgba(255,255,255,.70));box-shadow:0 8px 18px rgba(40,44,48,.16);z-index:2;border-radius:16px;margin:-1px}
.cl.foc::before,.cl.foc::after{display:none}
.cl.err{background:rgba(176,88,72,.18)}
.cl.err small::before{content:'';display:inline-block;width:8px;height:8px;border-radius:4px;background:#B0584A;margin-right:6px;vertical-align:0}
.lite .cl.foc{background:#fff;box-shadow:none;outline:1px solid #D9D5CC}
.pl2{padding:14px 16px 10px}
.pl2 small{font-size:12px;color:var(--ink3)}
.pl2 .pv{display:flex;align-items:baseline;margin-top:2px}
.pl2 .pv span{font-size:28px;font-weight:600;letter-spacing:1px;color:var(--ink);font-variant-numeric:tabular-nums}
.pl2 .pv span.p{color:var(--ink4);font-weight:400}
.chip{display:inline-flex;align-items:center;height:30px;padding:0 6px 0 12px;border-radius:15px;font-size:12px;color:var(--ink2);background:linear-gradient(180deg,rgba(255,255,255,.68),rgba(255,255,255,.28));border:1px solid rgba(255,255,255,.8);box-shadow:inset 0 1.5px 0 #fff,inset 0 -1px 0 rgba(60,66,72,.08),0 2px 6px rgba(30,36,40,.08)}
.chip b{margin-left:8px;height:22px;line-height:22px;padding:0 10px;border-radius:11px;font-size:12px;font-weight:600;color:var(--ink);background:linear-gradient(180deg,rgba(255,255,255,.95),rgba(255,255,255,.55));box-shadow:inset 0 1px 0 #fff,0 1px 3px rgba(30,36,40,.12)}
.lite .chip{background:#F6F6F4;border:1px solid #D2D4D2;box-shadow:none}.lite .chip b{background:#fff;box-shadow:inset 0 0 0 1px #C4C6C6}
.sv{display:flex;background:rgba(70,76,82,.12);box-shadow:inset 0 1px 3px rgba(40,44,48,.14);border-radius:14px;padding:3px}
.sv b{flex:1;text-align:center;font-size:14px;padding:7px 0;border-radius:11px;color:var(--ink3);font-weight:500}
.sv b.on{background:linear-gradient(180deg,rgba(255,255,255,.96),rgba(255,255,255,.62));color:var(--ink);font-weight:600;box-shadow:inset 0 1.5px 0 #fff,0 2px 6px rgba(30,36,40,.14)}
.sv b.on.w{color:var(--warnfg)}
.lite .sv{background:#F3F0EB;box-shadow:none}.lite .sv b.on{background:#fff;box-shadow:inset 0 0 0 1px #C4C6C6}
.dock{position:absolute;left:12px;right:12px;bottom:14px;height:68px;border-radius:34px;z-index:30;display:flex;align-items:center;padding:0 10px 0 22px;background:var(--noise),linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.30));border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.95),inset 0 -1px 0 rgba(60,66,72,.10),0 10px 26px rgba(30,36,40,.14);backdrop-filter:blur(20px) saturate(1.6);-webkit-backdrop-filter:blur(20px) saturate(1.6)}
.lite .dock{background:#FAF8F4;backdrop-filter:none;border:1px solid #D9D5CC;box-shadow:none}
.dock .sm{flex:1;line-height:1.15}.dock .sm b{font-size:22px;font-weight:600;font-variant-numeric:tabular-nums}.dock .sm u{text-decoration:none;font-size:13px;color:var(--ink3);margin-left:3px}.dock .sm div{font-size:12px;color:var(--ink3)}
.save{height:48px;border-radius:24px;padding:0 30px;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:600}
.save.off{opacity:.5}
.bar2{display:flex;align-items:center;min-height:44px;padding:8px 14px;margin-bottom:10px;border-radius:22px;font-size:13px;color:var(--ink2)}
.bar2 b{margin-left:auto;color:var(--ink);font-weight:600;padding-left:10px}
.thumb{width:76px;height:76px;border-radius:20px;position:relative;background:linear-gradient(145deg,#CFCBC2,#E0DCD3);border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1px 0 rgba(255,255,255,.7)}
.thumb b{position:absolute;right:-6px;top:-6px;width:22px;height:22px;border-radius:11px;background:rgba(37,39,42,.62);color:#fff;font-size:11px;text-align:center;line-height:22px}
.thumb.add{background:rgba(255,255,255,.28);border:1.5px dashed var(--ink4);box-shadow:none;color:var(--ink4);font-size:28px;text-align:center;line-height:72px}
.note{margin:0 12px 12px;height:42px;border-radius:21px;display:flex;align-items:center;padding:0 16px;background:rgba(70,76,82,.08);box-shadow:inset 0 1px 3px rgba(40,44,48,.12);font-size:15px;color:var(--ink4)}
.lite .note{background:#F3F0EB;box-shadow:none}
.hint{font-size:12px;color:var(--ink4);text-align:center;padding:2px 0 8px}
'''
TABS=[('▦','看板'),('▤','提货'),('✚','入库'),('☰','流水'),('☺','我的')]
ATABS=[('▦','看板'),('✚','入库'),('☰','流水'),('☺','我的')]
BACK='<div style="position:absolute;top:50px;left:14px;font-size:15px;color:var(--ink2);z-index:31">‹ 返回</div>'
IC='<svg width="%d" height="%d" viewBox="0 0 24 24" fill="none" stroke="#43464A" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">%s</svg>'
G={'imp':'<path d="M12 3v12M8 11l4 4 4-4"/><path d="M4 15v5h16v-5"/>','plan':'<path d="M7 3h7l4 4v14H7z"/><path d="M10 12h5M10 16h5"/>','dir':'<path d="M2 7h12v9H2zM14 10h4l3 3v3h-7"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>','pool':'<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.4"/><path d="M3 20c0-4 3-6 6-6s6 2 6 6"/>','exp':'<path d="M12 15V3M8 7l4-4 4 4"/><path d="M4 14v6h16v-6"/>','wait':'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>','lst':'<path d="M5 4h14v16H5z"/><path d="M9 9h6M9 13h6M9 17h3"/>'}
def ic(k,s=18): return IC%(s,s,G[k])
def cnt(n,d='d-w'): return '<span class="cnt"><span class="dot %s"></span>%s</span>'%(d,n)
def row(k,t,n=None): return '<div class="er"><span class="eb">%s</span>%s%s%s</div>'%(ic(k),t,cnt(n) if n else '','<span class="a">›</span>')
def grp(h,rows): return '<div class="gh">%s</div><div class="gl">%s</div>'%(h,''.join(rows))
def keeper_entry(): return grp('导出',[row('exp','导出到货通知单'),row('wait','待导出提货申请单','3')])
def admin_entry():
    hero='<div class="hero2"><div class="gl nb2"><span class="eb">%s</span><b>录入计划</b></div><div class="gl nb2"><span class="eb">%s</span><b>直发录入</b></div></div>'%(ic('plan',22),ic('dir',22))
    return hero+grp('导入',[row('imp','导入建龙发货表'),row('imp','出库清单导入')])+grp('收件与导出',[row('pool','客户提交的计划','2'),row('exp','导出到货通知单'),row('wait','待导出提货申请单','3')])
def keys(items):
    return '<div style="display:flex;flex-wrap:wrap;row-gap:14px;margin:4px 0 16px">'+''.join('<div class="ck"><u>%s</u>%s%s</div>'%(ic(k,24),t,cnt(n) if n else '') for k,t,n in items)+'</div>'
def cell(k,v,p=False,a='',u='',cls='',full=False): return '<div class="cl %s%s"><small>%s</small><span class="%s">%s</span>%s%s</div>'%(cls,' full' if full else '',k,'p' if p else '',v,('<u>%s</u>'%u if u else ''),('<i>%s</i>'%a if a else ''))
def basic():
    return '<div class="gl nb2"><div class="pl2"><small>车牌号</small><div class="pv"><span>晋M·A8821</span></div><div style="margin-top:10px"><span class="chip">上次：张师傅 · 建龙钢铁<b>带入</b></span></div></div><div style="height:1px;background:var(--line)"></div><div class="cells">'+cell('入库单号','RK-0918')+cell('入库日期','2026-10-02',a='›')+cell('对方单位','建龙钢铁')+cell('司机','张师傅')+cell('库房','闻喜承岳库',a='›')+cell('时间','09:14',a='›')+'</div></div>'
def item(i,hint='',price=False):
    h='<div class="gl nb2"><div style="display:flex;padding:12px 16px 0;font-size:12px"><span style="color:var(--ink4)">第 %d 项</span><span style="margin-left:auto;color:var(--out);font-size:13px">删除</span></div>'%i
    h+='<div class="cells" style="margin-top:2px">'+cell('规格','HRB400E Φ18',a='›')+'<div class="cl"><small>理论重量</small><span style="font-size:24px;font-weight:600;font-variant-numeric:tabular-nums">6.200</span><u>吨</u></div>'+cell('件数','120',u='件')+(cell('销售单价','3,830',u='元/吨') if price else cell('炉批号','炉批号',True))+'</div>'
    return h+hint+'</div>'
def evid(): return '<div class="gl nb2"><div style="display:flex;gap:12px;padding:14px 14px 12px"><div class="thumb"><b>✕</b></div><div class="thumb add">＋</div></div><div class="note">备注</div></div>'
def dock(txt='提交',off=False,w=''):
    return '<div class="dock"><div class="sm"><div><b>12.400</b><u>吨</u></div><div>2 项 · 登记人 马超</div></div><div class="save%s" %s>%s</div></div>'%(' off' if off else '','style="%s"'%w if w else '',txt)
def pg(inner,top=None,extra=''): return '<div class="pg"%s>%s</div><div class="fadeb"></div>'%((' style="top:%dpx"'%top) if top else '',inner)
def T(c,s): return '%s · %s'%(s,'正常态' if not c else '.lite')
def f_top(cls,v='A'):
    if v=='A': ent=keeper_entry()
    else: ent=keys([('exp','导出到货通知单',None),('wait','待导出提货申请单','3')])
    t=pg('<div class="lt"><h1>入库</h1></div>'+ent+basic())+tabbar(TABS,2)
    lg=None
    if not cls:
        if v=='A':
            t+=mk(1,350,120)+mk(2,350,282)+mk(3,350,356)
            lg=['入口（库管 2 块）：iOS「设置」式分组玻璃列表，无色透明；线描图标在玻璃珠里，待导出角标＝玻璃胶囊＋琥珀点','车牌号升为大字主位，建议行改玻璃胶囊（上次…＋「带入」小胶囊，bindtouchstart 保留）','其余六项＝「钱包」卡片详情式信息格：标签在上、值在下，两列，hairline 分隔']
        else:
            t+=mk(1,350,120)+mk(2,350,335)
            lg=['入口（库管 2 块）：「控制中心」式圆形玻璃键＋下方名称，无外卡；角标＝玻璃胶囊','基本信息同 A']
    return frame(cls,T(cls,'入库 · 库管视角 入口＋基本信息 · '+v+' 版'),t,lg)
def f_full(cls,v='A'):
    if v=='A': ent=admin_entry()
    else: ent=keys([('imp','导入建龙发货表',None),('imp','出库清单导入',None),('plan','录入计划',None),('dir','直发录入',None),('pool','客户提交的计划','2'),('exp','导出到货通知单',None),('wait','待导出提货申请单','3')])
    t=pg('<div class="lt"><h1>入库</h1></div>'+ent+basic())+tabbar(ATABS,1)
    lg=None
    if not cls:
        if v=='A':
            t+=mk(1,350,150)+mk(2,350,232)+mk(3,350,340)
            lg=['录入计划、直发录入是高频：放大成两块大玻璃块；','低频的导入、导出、客户提交按「导入／收件与导出」分组成两张玻璃列表（共 7 项一个不少，role.js:171–173）','基本信息被推到首屏以下，下滑可见，不压块高']
        else:
            t+=mk(1,350,120)+mk(2,350,360)
            lg=['7 项＝4+3 圆形玻璃键，名称两行；占首屏 200 高，基本信息首屏就能看见车牌与单号','只有运维 7 项全出；页签＝看板/入库/流水/我的']
    return frame(cls,T(cls,'入库 · 运维视角（7 块全出）· '+v+' 版'),t,lg)
def f_bot(cls):
    hint='<div style="padding:0 14px 12px"><div style="border-radius:12px;padding:8px 12px;font-size:12px;color:var(--ink2);background:rgba(122,101,64,.14)"><span class="dot d-w"></span>低于进货成本 3,820，（无现货，按当期指导价估算）</div></div>'
    t=pg('<div class="fh2" style="font-size:20px;font-weight:700;padding:4px 4px 8px;display:flex;align-items:baseline">货物明细<span class="mr2"><small>2 件</small><b style="font-size:17px">12.400 吨</b></span></div>'+item(1)+item(2)+'<div class="btn line" style="height:44px;margin-bottom:12px;font-size:15px">＋ 添加货物</div>'+evid(),top=44)+dock()
    lg=None
    if not cls:
        t+=mk(1,350,180)+mk(2,350,430)+mk(3,350,740)
        lg=['货物明细卡：左规格、右大号理论重量，下排件数／炉批号，无色玻璃；入库模式不出售价提示；「删除」out 字保留','凭证：缩略图圆角 20 在前，备注改嵌入式胶囊输入','提交区：悬浮玻璃坞，左合计吨数与登记人，右主按钮（着色玻璃胶囊）；submit 流程不变']
    return frame(cls,T(cls,'入库 · 入库模式 货物明细＋凭证＋提交'),t,lg)
def f_sales(cls):
    hero='<div class="gl nb2" style="display:flex;padding:14px 16px;align-items:center"><div style="flex:1"><div style="font-size:12px;color:var(--ink3)">本月出货</div><div style="display:flex;align-items:baseline;gap:4px"><b style="font-size:38px;font-weight:600;font-variant-numeric:tabular-nums">1,286.4</b><span style="color:var(--ink3)">吨</span></div></div><div style="width:1px;align-self:stretch;background:var(--line);margin:0 14px"></div><div style="text-align:center"><div><b style="font-size:20px">64</b><div style="font-size:11px;color:var(--ink3)">车次</div></div><div style="margin-top:6px"><b style="font-size:20px">12</b><div style="font-size:11px;color:var(--ink3)">客户</div></div></div></div>'
    def tk(top,d,tt,n,b,z): return '<div class="gl milk" style="position:absolute;left:0;right:0;top:%dpx;margin:0;z-index:%d;border-radius:22px;padding:12px 16px;height:92px"><div style="display:flex;align-items:center;font-weight:600"><span class="dot %s" style="margin:0 8px 0 0"></span>%s<span class="cnt" style="margin-left:auto">%s 笔</span></div><div style="font-size:13px;color:var(--ink2);margin-top:8px;line-height:1.5">%s</div></div>'%(top,z,d,tt,n,b)
    stk='<div style="position:relative;height:132px;margin-bottom:8px">'+tk(52,'d-e','待确认价格','2','<b>晋城某某商贸</b> 9.800 吨<br>忻州某某　6.200 吨',1)+tk(0,'d-w','待补车牌','1','<b>太原某某钢贸</b> 2 车',2)+'</div>'
    stk=stk.replace('z-index:1','z-index:2',1) if False else '<div style="position:relative;height:132px;margin-bottom:8px">'+tk(0,'d-e','待确认价格','2','',1)+tk(0,'d-w','待补车牌','1','<b>太原某某钢贸</b> 2 车',2).replace('top:0px','top:40px')+'</div>'
    fl=''.join('<div class="er" style="min-height:58px;padding-left:16px"><div><b style="font-weight:600">%s</b><div style="font-size:12px;color:var(--ink3);font-weight:400">%s</div></div><div style="margin-left:auto;text-align:right"><b style="font-weight:600">%s 吨</b><div style="font-size:12px;color:var(--ink2);font-weight:400"><span class="dot %s"></span>%s</div></div></div>'%x for x in [('晋城某某商贸','HRB400E Φ25','9.800','d-i','已出库'),('太原某某钢贸','Φ18 + Φ20','15.600','d-w','待结算')])
    fl=fl.replace('padding-left:16px','padding:0 16px')
    t=BACK+pg('<div class="lt"><h1>入库</h1></div>'+hero+'<div class="gh">我的待办</div>'+stk+'<div class="gh" style="display:flex">最近流水<span style="margin-left:auto;color:var(--ink2);font-weight:500">全部 ›</span></div><div class="gl nb2">'+fl+'</div>',top=72)
    lg=None
    if not cls:
        t+=mk(1,350,170)+mk(2,350,310)+mk(3,350,526)
        lg=['hero：左大数、右车次／客户竖排，一块无色玻璃；读不到＝淡红行＋点，不显示 0','待办＝钱包式叠放的乳白玻璃卡，卡面不染色，类别只由标题前的点（out/warnfg）＋计数胶囊承担','最近流水＝分组玻璃列表，状态＝点＋字']
    return frame(cls,T(cls,'入库 · 业务经理视角（工具页，无页签栏，带返回）'),t,lg)
def f_direct(cls):
    def sg(k,a,b,on,w=''): return '<div style="padding:10px 14px 12px"><small style="display:block;font-size:12px;color:var(--ink3);margin-bottom:6px">%s</small><div class="sv"><b class="%s">%s</b><b class="%s%s">%s</b></div></div>'%(k,'on' if on==0 else '',a,'on' if on==1 else '',w,b)
    pills='<div style="display:flex;gap:8px;margin:0 0 6px;padding:0 0 6px;overflow:hidden">'+''.join('<span class="chip" style="flex:none;padding:0 14px;height:32px;font-size:13px;%s"><span class="dot %s" style="width:6px;height:6px"></span>%s</span>'%('color:var(--ink);font-weight:600;background:linear-gradient(180deg,rgba(255,255,255,.96),rgba(255,255,255,.66))' if on else '','d-i' if on else 'd-g',n) for n,on in [('晋城某某商贸',1),('太原某某钢贸',0),('忻州某某',0)])+'</div>'
    q='<div style="padding:4px 14px 12px;font-size:12px"><div style="display:flex;align-items:center;color:var(--ink3)"><span class="dot d-w"></span>建议售价 3,950（晋城）<span class="chip" style="margin-left:8px;height:26px;padding:0 4px"><b style="margin:0">填入</b></span></div><div style="margin-top:8px;color:var(--ink2)"><div class="mr" style="align-items:center"><span style="font-size:13px;font-weight:600"><span class="dot d-e"></span>亏 <span style="font-variant-numeric:tabular-nums">120</span> 元/吨</span><span class="gcap" style="margin-left:auto">荐批 RK-0801</span></div><div class="nq" style="--c:3;margin-top:7px"><div><small>入库</small><b>08-01</b></div><div><small>进价</small><b>4,070</b></div><div><small>余量</small><b>3.2<u>吨</u></b></div></div></div><div style="margin-top:6px;color:var(--ink2);border-radius:10px;padding:7px 12px;background:rgba(122,101,64,.14)"><span class="dot d-w"></span>低于进货成本 4,070，（无现货，按当期指导价估算）</div></div>'
    body='<div class="gl nb2">'+sg('销售渠道','对内保供','对外销售',1)+'<div style="height:1px;background:var(--line)"></div>'+sg('回款方式','先款后货','先货后款',0)+'<div style="height:1px;background:var(--line)"></div><div class="cells">'+cell('交货地区','晋城',a='›')+cell('车牌号','晋M·A8821')+cell('对方单位','建龙钢铁',full=True)+'</div></div>'+pills+item(1,q,True)
    t=BACK+pg('<div style="zoom:.84"><div class="lt" style="padding:4px"><h1>入库</h1></div>'+body+'</div>',top=98)
    lg=None
    if not cls:
        t+=mk(1,350,130)+mk(2,350,330)+mk(3,350,560)
        lg=['渠道／回款＝标签在上、V2 小号段控在下，各占一行；先货后款选中＝warnfg 字＋点，不整块染色','常用客户：玻璃胶囊，选中白亮＋8px 点','售价提示（mode≠in 才出）：单价格并入明细信息格，下接建议行（填入＝小胶囊）；低于成本＝行底淡琥珀＋点']
    return frame(cls,T(cls,'入库页 · 直发录入模式（出库/直发才有售价提示）'),t,lg)
def f_tips(cls):
    b1='<div class="bar2 gl nb2" style="margin-bottom:10px"><span>草稿：晋M·A8821，10-02 08:50</span><b>清掉</b></div>'
    b2='<div class="bar2 gl nb2" style="margin-bottom:10px"><span class="dot d-i"></span><span>已提交 · RK-0918，已生效</span><b>回结算页继续对账 ›</b></div>'
    b3='<div class="gl nb2" style="padding:12px 16px"><div style="color:var(--ink2);font-size:13px">‹ 返回结算对账</div><div style="font-weight:600;color:var(--ink);margin:4px 0">结算单补录</div><div style="color:var(--ink3);font-size:12px">结算金额 52,300 元</div><div style="color:var(--ink2);margin-top:6px;font-size:13px">清空重新填写</div></div>'
    cs='<div class="gh">字段状态</div><div class="gl nb2"><div class="cells">'+cell('车牌号','晋M·A88',cls='foc')+cell('件数','',True,u='件',cls='err')+cell('理论重量','6.200',u='吨',full=True)+'</div></div>'
    t=pg('<div class="lt"><h1>入库</h1></div>'+b1+b2+b3+cs)
    lg=None
    if not cls:
        t+=mk(1,350,100)+mk(2,350,190)+mk(3,350,470)
        lg=['提示条＝玻璃胶囊单块；完成态前 in 点；返回链 ink2','聚焦＝信息格玻璃抬起，无彩框','出错＝格底淡红＋标签前红点，不只靠颜色']
    return frame(cls,T(cls,'入库 · 提示条 / 字段聚焦与出错'),t,lg)
def f_state(cls):
    sh='<div class="mask" style="position:absolute;inset:0;background:rgba(0,0,0,.32);z-index:40"></div><div style="position:absolute;left:10px;right:10px;bottom:16px;z-index:41"><div style="border-radius:16px;background:%s;border:1px solid rgba(255,255,255,.45);overflow:hidden;font-size:16px;text-align:center"><div style="padding:12px;font-size:13px;color:var(--ink3)">还没确认是否提交上，填的内容都还在</div><div style="padding:14px;border-top:1px solid var(--line)">查看这张单现在的状态</div><div style="padding:14px;border-top:1px solid var(--line)">再交一次</div><div style="padding:14px;border-top:1px solid var(--line)">转运维核实</div></div><div style="margin-top:8px;border-radius:16px;background:%s;padding:14px;text-align:center;font-weight:600">取消</div></div>'%(('#F6F6F4','#fff') if cls else ('linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.5))','rgba(255,255,255,.7)'))
    s1=pg('<div class="lt"><h1>入库</h1></div><div class="gh">读取失败</div><div class="gl nb2" style="padding:16px"><span class="dot d-e"></span><b style="font-weight:600">没加载出来，点此重试</b></div><div class="gh">加载中</div><div class="gl nb2" style="padding:14px 0"><div class="skel" style="width:120px;height:30px"></div><div class="skel" style="width:200px"></div></div><div class="gh">提交中</div><div class="gl nb2" style="padding:10px"><div class="save" style="opacity:.7">提交中…</div></div><div class="gh">补录未拍凭证（禁用）</div><div class="gl nb2" style="padding:10px"><div class="save off">先拍一张凭证才能交</div></div>')
    l1=l2=None
    if not cls:
        s1+=mk(1,350,100)+mk(2,350,340)+mk(3,350,470)
        l1=['读取失败绝不显示 0／暂无；加载为骨架条','禁用 .50，原因写在按钮上（现有文案）','提交中按钮 loading，不可再点']
        l2=['api.js:298 共用层 action sheet 原文：「还没确认是否提交上，填的内容都还在」＋三条出路＋取消；本页不改文案，只换玻璃材质']
    s2=pg('<div class="lt"><h1>入库</h1></div>'+item(1))+sh+(mk(1,350,560) if not cls else '')
    return frame(cls,T(cls,'入库 · 状态'),s1,l1),frame(cls,T(cls,'入库 · 结果未明（共用层 submitFlow F11，只换材质）'),s2,l2)
def deck(cls,withB):
    fs=[f_top(cls),f_full(cls),f_bot(cls),f_sales(cls),f_direct(cls),f_tips(cls)]+list(f_state(cls))
    if withB: fs+=[f_top(cls,'B'),f_full(cls,'B')]
    return fs
write('14-入库录入页',deck('',True))
write('14-入库录入页-lite',deck('lite',True))
