# -*- coding: utf-8 -*-
from common import *
TABS=[('☰','提货任务')]
def SEGW(on):
    return '<div class="seg g2" style="height:52px">'+''.join('<b class="%s" style="font-size:16px">%s%s</b>'%('on' if i==on else '',t,'<i style="height:20px;line-height:20px;font-size:13px">2</i>' if i==0 else '') for i,t in enumerate(['待上传','已完成','库存']))+'</div>'
def truck(plate,drv,rows,st='待上传'):
    r=''.join('<div class="row" style="min-height:48px;font-size:16px"><span class="v" style="font-weight:500">%s</span><span style="font-weight:600">%s</span></div>'%x for x in rows)
    return '<div class="card2 nb"><div class="row" style="min-height:56px"><span class="plate" style="font-size:17px;padding:4px 10px">%s</span><span class="v" style="margin-left:12px;font-size:16px">%s</span><span class="chip warn">%s</span></div>%s<div style="padding:10px 12px"><div class="btn" style="height:52px;font-size:17px">上传凭证</div></div></div>'%(plate,drv,st,r)
def notice(): return '<div class="sbar" style="margin-bottom:12px"><span><span class="dot d-i"></span>有 1 个新任务</span><a>查看</a></div>'
def f_list(cls):
    t='<div class="pg"><div class="lt"><h1>提货任务</h1></div>'+SEGW(0)+notice()+truck('晋H·12345','李师傅',[('HRB400E Φ18','4.800 吨'),('HRB400E Φ20','1.400 吨')])+truck('晋H·67890','赵师傅',[('HPB300 Φ8','5.000 吨')])+'</div>'+tabbar(TABS,0)
    lg=None
    if not cls:
        t+=mk(1,342,160)+mk(2,342,358)
        t=t.replace('class="sbar" style="margin-bottom:12px"','class="sbar" style="margin-bottom:12px"')
        lg=['新任务通知条：G2 条＋圆点（原左 3px 色条已改）','任务卡 G3，循环内不开 blur；按钮 ≥104rpx、字 ≥32rpx；客户存货入库任务分支随 V3 重出，本期不画']
    return frame(cls,'闻喜库 · 提货任务 · '+('正常态' if not cls else '.lite 降级态'),t,lg)
def slot(t,done):
    if done: return '<div style="flex:1;height:92px;border-radius:12px;background:linear-gradient(135deg,rgba(111,140,123,.55),rgba(92,112,100,.70));box-shadow:inset 0 1px 0 rgba(255,255,255,.45);display:flex;align-items:flex-end;padding:8px;font-size:15px;font-weight:600;color:#fff">%s ✓</div>'%t
    return '<div style="flex:1;height:92px;border-radius:12px;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.34));box-shadow:inset 0 1px 0 #fff,0 0 0 1px rgba(60,66,72,.14);display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:15px;font-weight:600;color:var(--ink2);gap:4px;border:1px dashed var(--ink4)"><span style="font-size:22px">＋</span>%s</div>'%t
def f_sheet(cls):
    base='<div class="pg"><div class="lt"><h1>提货任务</h1></div>'+SEGW(0)+truck('晋H·12345','李师傅',[('HRB400E Φ18','4.800 吨')])+'</div>'
    sh='<div class="mask"></div><div class="sheet" style="height:560px"><div class="sh-hd">上传凭证<i>✕</i></div><div style="padding:14px 16px 0"><div style="display:flex;gap:10px;margin-bottom:10px">%s%s</div><div style="display:flex;gap:10px">%s%s</div><div class="gh">实发件数</div><div class="grp"><div class="row" style="min-height:54px"><span class="v">HRB400E Φ18</span><span style="font-size:17px;font-weight:600">96<span class="unit">件</span></span></div><div class="row tint-w" style="min-height:54px"><span class="v"><span class="dot d-w"></span>HRB400E Φ20</span><span style="font-size:17px;font-weight:600">78</span><span class="tag w">差</span></div></div><div style="display:flex;align-items:center;gap:12px;margin-top:14px"><span class="chip warn" style="height:30px">还差 2 组</span><div class="btn dis" style="flex:1;height:54px">提交</div></div></div></div>'%(slot('盖章提货单',1),slot('盖章出库单',1),slot('车头照片',0),slot('车尾照片',0))
    t=base+sh
    lg=None
    if not cls:
        t+=mk(1,335,632)
        lg=['实发与计划不符：行淡染＋圆点＋短标「差」（原琥珀 150,96,31 换 warnfg token）；四组缺一不可，提交置灰＋「还差 N 组」']
    return frame(cls,'闻喜库 · 上传凭证（四组照片）· '+('正常态' if not cls else '.lite 降级态'),t,lg)
def f_stock():
    rows=''.join('<div class="row" style="min-height:50px"><span class="v">%s</span><span style="font-weight:700">%s</span><span class="unit">吨</span></div>'%x for x in [('HRB400E Φ18','128.400'),('HRB400E Φ20','96.200'),('HPB300 Φ8','41.050')])
    t='<div class="pg"><div class="lt"><h1>提货任务</h1></div>'+SEGW(2)+'<div class="grp card2" style="margin-top:2px"><div class="hd" style="padding-bottom:0"><b>库存</b><span class="r" style="font-size:20px">📎</span></div>'+rows+'</div></div>'+tabbar(TABS,0)+mk(1,342,262)
    return frame('','闻喜库 · 库存页签',t,['库存块 G3；回形针拟物保留（归档类，色相转中灰）'])
def f_state():
    t='<div class="pg"><div class="lt"><h1>提货任务</h1></div>'+SEGW(0)+'<div class="sec">读取失败</div><div class="card2 nb ge"><div class="ln" style="padding:14px 16px"><span class="dot d-e"></span><span style="font-weight:600">没加载出来 · 重试</span></div></div><div class="sec">空</div>'+exbs('暂无待上传任务')+'<div class="sec">提交中</div><div class="btn dis">提交中…</div><div class="sec">结果未明</div><div class="card2 nb tint-w"><div class="ln" style="padding:14px 16px"><span class="dot d-w"></span><span style="color:var(--warnfg);font-weight:600">结果未明，请刷新核对</span></div></div></div>'+tabbar(TABS,0)
    return frame('','闻喜库 · 状态',t,['空态沿用 emptydraw 现状图（已定保留），文案原样'])
write('03-闻喜库现场作业页',[f_list(''),f_list('lite'),f_sheet(''),f_sheet('lite'),f_stock(),f_state()])
