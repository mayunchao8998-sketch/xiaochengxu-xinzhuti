# -*- coding: utf-8 -*-
from common import *
TABS=[('☰','审批'),('▦','看板'),('≡','流水'),('☺','我的')]
def seg2(items,on): return '<div class="seg g2">'+''.join('<b class="%s">%s</b>'%('on' if i==on else '',t) for i,t in enumerate(items))+'</div>'
def mrow(exp=True):
    r='<span style="font-size:13px;font-weight:600;color:var(--ink-g)">按日导单</span><span style="font-size:13px;font-weight:600;color:var(--ink-g);margin-left:14px">导出 Excel</span>' if exp else ''
    return '<div style="display:flex;align-items:center;padding:2px 6px 10px"><span style="font-weight:700;font-size:16px">2026 年 9 月 <span style="color:var(--ink4);font-weight:500;font-size:13px">切换 ›</span></span><span style="margin-left:auto">%s</span></div>'%r
def chips(): return '<div style="display:flex;gap:8px;padding:0 4px 10px">'+''.join('<span class="chip%s" style="height:30px;padding:0 14px;font-size:13px">%s</span>'%(' in' if i==0 else '',t) for i,t in enumerate(['全部','入库','出库','直发']))+'</div>'
def bl(k,ic,name,sub,w,tag,wc):
    col={'in':('rgba(111,140,123,.22)','var(--in)'),'out':('rgba(165,103,90,.18)','var(--out)'),'d':('rgba(90,102,121,.18)','var(--direct)')}[ic]
    return '<div class="ln" style="padding:10px 16px;border-top:1px solid var(--line)"><span style="width:34px;height:34px;border-radius:9px;background:%s;color:%s;font-weight:700;display:flex;align-items:center;justify-content:center">%s</span><div style="flex:1"><div class="big" style="font-size:14px">%s</div><div style="font-size:12px;color:var(--ink3)">%s<span class="tag%s">%s</span></div></div><span style="font-weight:700;color:%s">%s</span></div>'%(col[0],col[1],k,name,sub,' w' if tag.startswith('未') else '',tag,wc,w)
def day(): return '<div class="sec">10-01 · 周四</div><div class="card2 nb" style="margin-bottom:6px">'+bl('入','in','HRB400E Φ18','山西某某建设 · 晋A·12345','+6.200','已结算','var(--in)')+bl('出','out','HRB400E Φ20','晋城某某商贸 · 晋B·55021','−9.800','未结算','var(--out)')+bl('直','d','HPB300 Φ8','太原某某 · 直发','5.000','已作废','var(--ink)')+'</div>'
def f_flow(cls,branch=False):
    t='<div class="pg"><div class="lt"><h1>出入库流水</h1></div>'+('' if branch else seg2(['出入库流水','库存台账'],0))+mrow(not branch)+chips()+day()+'</div>'+tabbar(TABS,2)
    lg=None
    if not cls and not branch:
        t+=mk(1,342,172)+mk(2,342,372)
        lg=['视图分段：G2，选中白玻璃胶囊；筛选 chip 选中改玻璃胶囊＋--in 字（原实绿）','入／出／直方章，重量带 +／− 号；状态小标改 token，已作废删除线']
    return frame(cls,'流水与台账 · 流水 · '+('分公司领导' if branch else '公司领导 · '+ ('正常态' if not cls else '.lite 降级态')),t,lg)
def f_branch():
    t='<div class="pg"><div class="lt"><h1>出入库流水</h1></div>'+mrow()+chips()+day()+'</div>'+tabbar(TABS,2)+mk(1,342,90)+mk(2,342,150)
    return frame('','分公司领导视图（领导页签；scopeTag ≠ 空）',t,['不显示「库存台账」段控，只留出入库流水；带 view=ledger 进来也落流水；台账视图的页头导出一并不出','「按日导单」「导出 Excel」（出入库流水）入口保留；浮层里不渲染「导出到货通知单 · 入库」，库存台账 Excel 不出（04 §0）'])
def f_ledger():
    rows=''.join('<div style="padding:10px 16px;border-top:1px solid var(--line)"><div style="display:flex"><span class="big" style="font-weight:700">%s</span><span style="margin-left:auto;font-weight:700">%s 吨</span></div><div style="display:flex;font-size:12px;color:var(--ink3);margin-top:4px;gap:12px"><span>期初 %s</span><span>进 %s</span><span>出 %s</span><span style="margin-left:auto">货值 %s<span class="tag w">估价</span></span></div><div style="height:4px;border-radius:2px;background:var(--chip);margin-top:6px"><div style="width:%s;height:4px;border-radius:2px;background:var(--in-fill)"></div></div></div>'%x for x in [('HRB400E Φ18','128.400','120.0','48.2','39.8','52.1 万','62%'),('HRB400E Φ20','96.200','90.5','30.0','24.3','40.3 万','46%')])
    t='<div class="pg"><div class="lt"><h1>库存台账</h1></div>'+seg2(['出入库流水','库存台账'],1)+mrow()+'<div class="grp card2" style="margin-top:2px">'+rows+'<div class="tint-w" style="padding:10px 16px;font-size:13px;font-weight:600;color:var(--warnfg)"><span class="dot d-w"></span>缺指导价 1 个规格，货值为估价</div></div></div>'+tabbar(TABS,2)+mk(1,342,420)
    return frame('','流水与台账 · 台账（公司领导）',t,['台账卡保留「有框」（用户 09-05 定）；缺指导价：行淡染＋圆点，数字照显'])
def sheet(title,inner,h): return '<div class="mask"></div><div class="sheet" style="height:%dpx"><div class="sh-hd">%s<i>✕</i></div><div style="padding:16px">%s</div></div>'%(h,title,inner)
def f_detail():
    g='<div class="grp">'+''.join('<div class="row" style="min-height:46px"><span class="k">%s</span><span class="v">%s</span></div>'%x for x in [('单号','RK-0918'),('客户','山西某某建设'),('规格','HRB400E Φ18'),('吨数','+6.200'),('状态','已结算')])+'</div>'
    return frame('','流水 · 行详情（sheet 档）','<div class="pg"><div class="lt"><h1>出入库流水</h1></div>'+seg2(['出入库流水','库存台账'],0)+day()+'</div>'+sheet('单据详情',g,420))
def f_export():
    g='<div class="grp" style="margin-bottom:14px"><div class="row"><span class="k">开始</span><span class="v">10-01</span><span class="a">›</span></div><div class="row"><span class="k">结束</span><span class="v">10-02</span><span class="a">›</span></div></div><div style="display:flex;flex-direction:column;gap:10px"><div class="btn">导出到货通知单 · 入库</div><div class="btn line">导出提货单 · 出库</div><div class="btn line">导出 Excel · 库存</div></div>'
    return frame('','按日导单浮层（一主两次）','<div class="pg"><div class="lt"><h1>出入库流水</h1></div>'+day()+'</div>'+sheet('按日导单',g,440)+mk(1,330,640),['三个导出钮只有第一个主动作（灰绿实色），其余次动作玻璃，避免三个同色绿；分公司领导整块导出钮不渲染'])
def f_state():
    t='<div class="pg"><div class="lt"><h1>出入库流水</h1></div>'+seg2(['出入库流水','库存台账'],0)+'<div class="sec">读取失败</div><div class="card2 nb ge"><div class="ln" style="padding:14px 16px"><span class="dot d-e"></span><span style="font-weight:600">没加载出来 · 重试</span></div></div><div class="sec">空</div><div class="card2 nb"><div style="padding:28px;text-align:center;color:var(--ink4)">本月暂无流水</div></div><div style="text-align:center;font-size:12px;color:var(--ink4);padding:14px">已加载全部</div></div>'+tabbar(TABS,2)
    return frame('','流水与台账 · 状态',t)
write('04-流水与台账页',[f_flow(''),f_flow('lite'),f_branch(),f_ledger(),f_detail(),f_export(),f_state()])
