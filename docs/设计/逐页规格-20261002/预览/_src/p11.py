# -*- coding: utf-8 -*-
from common import *
TABS=[('▦','现货'),('✎','提计划'),('☰','我的计划')]
K=.933
def crop(y0,h,r='22px',mb=10): return '<div style="width:343px;height:%dpx;border-radius:%s;margin-bottom:%dpx;background:url(img/cust_real.png) no-repeat;background-size:%dpx %dpx;background-position:%dpx %dpx"></div>'%(round(h*K),r,mb,round(1400*K),round(2300*K),-round(299*K),-round((167+y0)*K))
def frozen(): return crop(150,140)+crop(774,100,'22px 22px 0 0',12)
def full(dy=0,z=40): return '<div style="position:absolute;left:0;right:0;top:%dpx;bottom:0;z-index:%d;background:url(img/cust_real.png) no-repeat;background-size:%dpx %dpx;background-position:%dpx %dpx"></div>'%(dy,z,round(1400*K),round(2300*K),-round(282*K),-round((167)*K)+0)
def board(): return '<div class="dk" style="border-radius:20px;padding:12px 14px;margin-bottom:12px"><div style="font-size:12px;opacity:.8;margin-bottom:8px">行情播报</div>'+''.join('<div style="display:flex;align-items:center;padding:5px 0;border-top:1px solid rgba(255,255,255,.1)"><span style="flex:1;font-weight:600;font-size:14px">%s</span><span style="font-weight:700;color:%s">%s %s</span></div>'%(a,c,s,b) for a,c,s,b in [('螺纹钢 Φ18','#EDAE92','▲','+20'),('螺纹钢 Φ25','#A3C5AC','▼','−10'),('高线 Φ8','#F2EFE9','—','0')])+'</div>'
def dp(): return '<div class="card2 c3"><div class="hd"><b>今日报价</b><span class="r" style="font-size:12px">太原 ›</span></div><div class="seg g2" style="margin:4px 14px 6px"><b class="on">螺纹钢</b><b>高线</b><b>盘螺</b></div><div class="ln s" style="color:var(--ink4);font-size:12px"><span style="flex:1">规格 · 元/吨</span><span style="width:60px;text-align:right">自提价</span><span style="width:60px;text-align:right">送货价</span></div><div class="ln"><span style="flex:1">Φ18</span><b style="width:60px;text-align:right">4,820</b><b style="width:60px;text-align:right">4,870</b></div><div class="ln s" style="padding-top:0"><span style="margin-left:auto;color:var(--out)">▲ 20</span></div></div>'
def entry(t): return '<div class="btn ent" style="height:60px;border-radius:18px;font-size:17px;justify-content:flex-start;padding:0 22px;margin-bottom:12px">%s<span style="margin-left:auto">›</span></div>'%t
def f_main(cls):
    t=full()
    lg=None
    if not cls: t+=mk(1,300,176)+mk(2,330,730); lg=['首屏视觉带为真代码截图（docs/ui-preview 20260923 冻结核对），位置、结构、版式、blur 配方一律不动','「现货在库」大数卡 .total 完全冻结，连 blur 配方也不换（审核 10-02 定）']
    return frame(cls,'客户现货 · 首屏（冻结，真代码截图）· '+('正常态' if not cls else '.lite 降级态'),t,lg)
def f_mid():
    t='<div class="pg" style="padding-top:2px">'+board()+dp()+entry('锁货锁价')+'<div class="card2 c3" style="margin-bottom:6px"><div class="ln" style="min-height:48px;padding:0 16px"><b style="flex:1;font-weight:600">我的存货</b><span class="dot d-w"></span><span style="color:var(--ink4)">›</span></div></div></div>'+tabbar(TABS,0)+mk(1,342,62)+mk(2,342,190)+mk(3,342,404)
    return frame('','客户现货 · 首屏以下：行情 / 报价 / 主入口 / 我的存货',t,['行情播报：面板改深色液态玻璃（顶边亮线＋明暗渐变＋透底，与 05 同；.lite 实色），去黄点脉冲（审核 10-02 定：不算改行情口径），涨跌＝箭头＋符号＋数字','今日报价 G3 循环卡无 backdrop，只显示服务端算好的自提价/送货价/涨跌','「我的存货」入口原样不动，随 V3 寄存改造；琥珀点＝有待办'])
def f_list():
    rows=''.join('<div style="display:flex;align-items:center;padding:11px 4px;border-bottom:1px solid var(--line)"><span style="width:84px;font-weight:600">%s</span><div style="flex:1;height:6px;border-radius:3px;background:rgba(118,112,104,.12);margin:0 10px"><div style="width:%s;height:6px;border-radius:3px;background:linear-gradient(90deg,#6F8C7B,#3E5A4A)"></div></div><span style="font-weight:600">%s</span></div>'%x for x in [('Φ18','72%','128.4 吨 · 52 件'),('Φ20','45%','96.2 吨 · 38 件'),('Φ25','20%','41.0 吨 · 17 件')])
    t='<div class="pg" style="padding-top:2px"><div style="height:44px;border-radius:22px;background:rgba(255,255,255,.55);border:1px solid rgba(255,255,255,.7);display:flex;align-items:center;padding:0 16px;color:var(--ink4);margin-bottom:10px">查型号看余量</div><div class="sec">各规格现货</div>'+rows+'<div style="text-align:center;font-size:12px;color:var(--ink3);padding:16px">数量实时变动，以实际发货为准</div></div>'+tabbar(TABS,0)+mk(1,342,36)+mk(2,342,128)
    return frame('','客户现货 · 搜索条 / 规格现货列表',t,['搜索条 G3 玻璃胶囊单块；占位只写字段名','列表为裸行不套卡；脚注属合规告知保留'])
def f_sheet():
    t=full(0,40)+'<div class="mask"></div><div class="sheet" style="height:380px"><div class="sh-hd">行情详情<i>✕</i></div><div style="padding:16px">'+board()+'<div class="tint-e" style="border-radius:12px;padding:10px 14px;font-size:13px;color:var(--ink2)"><span class="dot d-e"></span>行情较上期上行。</div></div></div>'+mk(1,330,662)
    return frame('','客户现货 · 行情详情半屏（sheet 档）',t,['qd-judge 6rpx 左条删，改行淡染＋圆点＋陈述句，不给交易建议；底下首屏为真代码截图，不重画'])
def f_state():
    t=full(0,40)+'<div style="position:absolute;left:16px;right:16px;top:92px;z-index:50"><div class="card2 c3" style="background:#EAD4CE!important;margin-bottom:0"><div class="ln" style="padding:12px 16px"><span class="dot d-e"></span><b style="font-weight:600">没加载出来，点此重试</b></div></div></div>'+mk(1,342,86)
    return frame('','客户现货 · 出错条（占提示条位，页面最顶）',t,['出错条占首屏最顶提示条的位置，位置不变；读取失败绝不显示「暂无现货」；首屏带、大数卡均为真截图垫底，不重画'])
write('11-客户现货一览页',[f_main(''),f_main('lite'),f_mid(),f_list(),f_sheet(),f_state()])
