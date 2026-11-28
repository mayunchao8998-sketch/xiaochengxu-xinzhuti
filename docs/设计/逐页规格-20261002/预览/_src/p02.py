# -*- coding: utf-8 -*-
from common import *
TABS=[('▦','现货'),('✎','提计划'),('☰','我的计划')]
def row(k,v,a='',cls='',ph=False,unit=''):
    return '<div class="row %s"><span class="k">%s</span><span class="v %s">%s</span>%s%s</div>'%(cls,k,'ph2' if ph else '',v,('<span class="unit">%s</span>'%unit if unit else ''),('<span class="a">%s</span>'%a if a else ''))
def car(n,body):
    return '<div class="ac nb" style="margin-bottom:12px"><div class="top" style="padding:10px 16px"><div class="no">第 %d 辆</div><div style="margin-top:2px"><span class="plate" style="background:rgba(255,255,255,.16);box-shadow:inset 0 0 0 1px rgba(255,255,255,.4)">晋A·12345</span><span style="margin-left:10px;font-size:14px">张师傅</span></div></div>%s</div>'%(n,body)
def cargo(): return '<div class="grp card2" style="margin:10px 12px"><div class="row" style="min-height:46px"><span class="v" style="font-size:14px">HRB400E Φ18</span><span style="font-weight:700">6.200</span><span class="unit">吨</span></div></div>'
def seg2(items,on): return '<div class="seg g2" style="height:38px;margin:6px 16px 10px">'+''.join('<b class="%s" style="font-size:13px">%s</b>'%('on' if i==on else '',t) for i,t in enumerate(items))+'</div>'
def bar(total): return '<div class="abar g1" style="bottom:96px;left:16px;right:16px"><div class="t">合计<b>%s</b></div><div class="btn">提交计划</div></div>'%total
def f_entry():
    t='<div class="pg"><div class="lt"><h1>提计划</h1></div><div class="grp card2" style="padding:14px"><div style="font-size:15px;font-weight:600;margin-bottom:12px">本次提货</div><div style="display:flex;gap:10px"><div class="btn" style="flex:1">单车</div><div class="btn line" style="flex:1">多车</div></div></div><div class="sec">我的计划</div><div class="card2 nb"><div class="ln" style="padding:12px 16px"><span class="dot d-i"></span><div style="flex:1"><div class="big" style="font-size:14px">JH-0912 · 6.200 吨</div><div class="ln s" style="padding:0">10-01 · 待确认</div></div><span style="color:var(--ink4)">›</span></div></div></div>'+tabbar(TABS,1)+mk(1,340,170)
    return frame('','客户提计划 · 入口',t,['「单车」主动作灰绿渐变，「多车」次动作玻璃描边'])
def f_fill(cls):
    t='<div class="pg"><div class="lt"><h1>提计划</h1></div>'+car(1,'<div class="grp card2" style="margin:10px 12px 12px;border-radius:14px">'+row('车牌','晋A·12345')+row('规格','HRB400E Φ18','›')+row('吨数','6.200','',cls='focus',unit='吨')+row('单价','请输入','缺单价',cls='err',ph=True,unit='元/吨')+'</div>')+'<div class="grp card2"><div class="row"><span class="k">项目地点</span><span class="v">太原 · 小店区</span><span class="a">›</span></div><div class="row"><span class="k">锁货锁价</span><span class="v"></span><span style="width:44px;height:26px;border-radius:13px;background:var(--in)"></span></div></div></div>'+bar('6.200 吨')+tabbar(TABS,1)
    lg=None
    if not cls:
        t+=mk(1,342,448)+mk(2,336,150)
        lg=['输入聚焦＝该行抬亮＋光标，去掉香槟描边；出错＝行淡染＋圆点＋短标「缺单价」','车卡着色玻璃（slate），循环内不开 blur；switch 色改 --in']
    return frame(cls,'客户提计划 · 单车填写 · '+('正常态' if not cls else '.lite 降级态'),t,lg)
def f_multi():
    t='<div class="pg"><div class="lt"><h1>提计划</h1></div><div class="grp card2" style="padding:12px 14px"><div style="font-size:14px;font-weight:600;margin-bottom:10px">几辆车</div><div style="display:flex;gap:8px">'+''.join('<span class="chip%s" style="height:34px;padding:0 16px;font-size:15px">%s</span>'%(' in' if i==1 else '',n) for i,n in enumerate([1,2,3,4,5]))+'</div></div><div style="height:12px"></div>'+car(1,cargo())+car(2,cargo())+'<div style="border:1.5px dashed var(--direct);color:var(--direct);border-radius:24px;height:44px;display:flex;align-items:center;justify-content:center;font-weight:600">＋ 再加一辆车</div></div>'+bar('12.400 吨')+tabbar(TABS,1)
    return frame('','客户提计划 · 多车',t)
def f_sheet():
    base='<div class="pg"><div class="lt"><h1>提计划</h1></div>'+car(1,cargo())+'</div>'
    sh='<div class="mask"></div><div class="sheet" style="height:420px"><div class="sh-hd">核对摘要<i>✕</i></div><div style="padding:16px"><div class="grp">'+row('客户','山西某某建设')+row('车辆','晋A·12345')+row('合计','6.200 吨')+row('金额','29,884 元')+'</div><div style="display:flex;gap:10px;margin-top:16px"><div class="btn line" style="flex:1">返回修改</div><div class="btn" style="flex:1">确认提交</div></div></div></div>'
    return frame('','客户提计划 · 核对摘要（sheet 档）',base+sh)
def f_done():
    t='<div class="pg"><div class="lt"><h1>提计划</h1></div><div class="grp card2" style="padding:26px 16px;text-align:center"><div style="width:52px;height:52px;border-radius:26px;background:var(--in-fill);color:#fff;font-size:28px;line-height:52px;margin:0 auto 12px">✓</div><div style="font-size:18px;font-weight:700;margin-bottom:16px">已提交</div><div style="display:flex;gap:10px"><div class="btn line" style="flex:1">查看计划</div><div class="btn" style="flex:1">照这张再提</div></div></div><div class="sec">状态</div><div class="card2 nb tint-w"><div class="ln" style="padding:14px 16px"><span class="dot d-w"></span><span style="font-weight:600;color:var(--warnfg)">结果未明，请到「我的计划」核对</span></div></div><div class="card2 nb ge"><div class="ln" style="padding:14px 16px"><span class="dot d-e"></span><span style="font-weight:600">提交失败 · 重试</span></div></div></div>'+tabbar(TABS,1)
    return frame('','客户提计划 · 成功 / 结果未明 / 失败',t)
write('02-客户提计划页',[f_entry(),f_fill(''),f_fill('lite'),f_multi(),f_sheet(),f_done()])
