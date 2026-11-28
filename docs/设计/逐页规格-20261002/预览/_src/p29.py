# -*- coding: utf-8 -*-
# 29 分公司/科室领导「本单位销售收款对账」入口：流水页「按日导单」浮层第 4 个导出钮
from common import *
TABS=[('☰','审批'),('▦','看板'),('≡','流水'),('☺','我的')]
def mrow():
    r='<span style="font-size:13px;font-weight:600;color:var(--ink-g)">按日导单</span><span style="font-size:13px;font-weight:600;color:var(--ink-g);margin-left:14px">导出 Excel</span>'
    return '<div style="display:flex;align-items:center;padding:2px 6px 10px"><span style="font-weight:700;font-size:16px">2026 年 10 月 <span style="color:var(--ink4);font-weight:500;font-size:13px">切换 ›</span></span><span style="margin-left:auto">%s</span></div>'%r
def chips(): return '<div style="display:flex;gap:8px;padding:0 4px 10px">'+''.join('<span class="chip%s" style="height:30px;padding:0 14px;font-size:13px">%s</span>'%(' in' if i==0 else '',t) for i,t in enumerate(['全部','入库','出库','直发']))+'</div>'
def bl(k,ic,name,sub,w,tag,wc):
    col={'in':('rgba(111,140,123,.22)','var(--in)'),'out':('rgba(165,103,90,.18)','var(--out)'),'d':('rgba(90,102,121,.18)','var(--direct)')}[ic]
    return '<div class="ln" style="padding:10px 16px;border-top:1px solid var(--line)"><span style="width:34px;height:34px;border-radius:9px;background:%s;color:%s;font-weight:700;display:flex;align-items:center;justify-content:center">%s</span><div style="flex:1"><div class="big" style="font-size:14px">%s</div><div style="font-size:12px;color:var(--ink3)">%s<span class="tag%s">%s</span></div></div><span style="font-weight:700;color:%s">%s</span></div>'%(col[0],col[1],k,name,sub,' w' if tag.startswith('未') else '',tag,wc,w)
def day(): return '<div class="sec">10-01 · 周四</div><div class="card2 nb" style="margin-bottom:6px">'+bl('入','in','HRB400E Φ18','山西某某建设 · 晋A·12345','+6.200','已结算','var(--in)')+bl('出','out','HRB400E Φ20','晋城某某商贸 · 晋B·55021','−9.800','未结算','var(--out)')+'</div>'
def sheet(title,inner,h): return '<div class="mask"></div><div class="sheet" style="height:%dpx"><div class="sh-hd">%s<i>✕</i></div><div style="padding:16px">%s</div></div>'%(h,title,inner)
def F(cls):
    g=('<div class="grp" style="margin-bottom:14px"><div class="row"><span class="k">开始日期</span><span class="v">2026-10-01<span class="a" style="margin-left:6px">›</span></span></div>'
       '<div class="row"><span class="k">结束日期</span><span class="v">2026-10-03<span class="a" style="margin-left:6px">›</span></span></div></div>'
       '<div style="display:flex;flex-direction:column;gap:10px"><div class="btn">导出提货申请单 · 出库</div><div class="btn line">导出 Excel · 出入库流水</div><div class="btn line">本单位销售收款对账</div>'
       '<div style="text-align:center;font-size:15px;color:var(--ink3);padding:8px 0 0">取消</div></div>')
    t='<div class="pg"><div class="lt"><h1>出入库流水</h1></div>'+mrow()+chips()+day()+'</div>'+sheet('按日导单',g,500)
    lg=None
    if not cls:
        t+=mk(1,330,640)
        lg=['新增导出钮「本单位销售收款对账」（名称照任务书原文），次动作玻璃，排在「导出 Excel」之后、「取消」之前；只对分公司／科室领导渲染（scopeTag ≠ 空，utils/orgunits.js:20-25），公司领导、贸易分公司领导、其他岗位、客户、闻喜库一律不渲染；沿用同一浮层的开始／结束日期，点按走 runDocExport("unitrecon")（list/index.js:268）']
    return frame(cls,'流水 · 按日导单浮层 · 分公司／科室领导'+('' if not cls else ' · .lite 降级态'),t,lg)
write('29-本单位销售收款对账入口',[F(''),F('lite')])
