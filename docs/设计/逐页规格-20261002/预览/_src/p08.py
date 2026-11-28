# -*- coding: utf-8 -*-
from common import *
import common
common.CSS+='''
.lite .fl{background:#F6F3EE!important;border:0!important;border-top:1px solid #D2D4D4!important;border-radius:22px 22px 0 0!important;left:0!important;right:0!important;bottom:92px!important;height:52px!important;box-shadow:none!important}
.fl{background:rgba(255,255,255,.36)!important;border:1px solid rgba(255,255,255,.55)!important;backdrop-filter:blur(26px) saturate(1.7);-webkit-backdrop-filter:blur(26px) saturate(1.7);box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 8px 24px rgba(0,0,0,.08)}
'''
TABS=[('▦','看板'),('▤','计划'),('≡','流水'),('☺','我的')]
def sec(t,n=''): return '<div class="sec">%s%s</div>'%(t,('<span style="margin-left:6px;background:var(--ink);color:#fff;border-radius:9px;padding:0 7px;font-size:11px">%s</span>'%n if n else ''))
def pool(name,pay,sum_,act,credit=False,done=None):
    tg='<span class="tag w"><span class="dot d-w" style="width:6px;height:6px"></span>%s</span>'%pay if credit else '<span class="tag">%s</span>'%pay
    d='<div class="ln s"><span class="dot d-i"></span>%s</div>'%done if done else ''
    return '<div class="card2 c3"><div class="hd"><b>%s</b>%s<span style="margin-left:auto;font-size:12px">10-02 09:14</span></div><div class="ln s"><div class="mr"><span>%s</span><span class="mr2"><small>%s 车</small><b>%s 吨</b></span></div></div>%s<div class="acts"><span class="lk">看详情 ›</span><div class="btn s" style="width:140px">%s</div></div></div>'%(name,tg,sum_[0],sum_[2],sum_[1],d,act)
def f_main(cls):
    t='<div class="pg"><div class="lt"><h1>销售计划</h1></div>'+sec('计划池',2)+pool('晋城某某商贸','先款后货',('HRB400E Φ25','9.800','1'),'确认报领导')+pool('太原某某钢贸','赊销',('Φ18 + Φ20','15.600','2'),'填报价再报',True)+'</div>'+tabbar(TABS,1)
    t+='<div class="btn line fl" style="position:absolute;left:60px;right:60px;bottom:110px;height:44px;z-index:5">＋ 录入计划</div>'
    lg=None
    if not cls:
        t+=mk(1,342,214)+mk(2,342,264)+'<b class="mk" style="left:300px;top:auto;bottom:148px">3</b>'
        lg=['主按钮渐变灰绿，去绿色投影；循环卡改 G3（填充 .30→.18＋白 .45 边＋边光，不开 blur），同 01','赊销：右侧琥珀条删，改 ctag 内 warnfg 小点＋「赊销」','底部「＋ 录入计划」浮层玻璃，不升主按钮（审核 10-02 定）']
    return frame(cls,'销售计划 · 业务经理 · 计划池 · '+('正常态' if not cls else '.lite 降级态'),t,lg)
def f_mine():
    node='<div style="display:flex;align-items:center;gap:6px;padding:4px 16px 6px;font-size:12px;color:var(--ink3)"><span class="dot d-i"></span>业务<span>—</span><span class="dot d-i"></span>领导<span>—</span><span class="dot d-g"></span>库管</div>'
    rej='<div class="tint-e" style="margin:4px 14px 0;border-radius:10px;padding:8px 12px;font-size:13px;color:var(--ink2)"><span class="dot d-e"></span>驳回：价格低于成本</div>'
    def c(n,s,extra,nx): return '<div class="card2 c3"><div class="hd"><b>%s</b><span class="tag">%s</span></div><div class="ln s"><div class="mr"><span>HRB400E Φ18</span><i style="font-size:15px">6.200<u>吨</u></i></div></div>%s%s<div class="ln s" style="font-size:12px">%s</div></div>'%(n,s,node,extra,nx)
    t='<div class="pg"><div class="lt"><h1>销售计划</h1></div>'+sec('我的计划',3)+c('山西某某建设','待领导','','下一步：等领导审批')+c('晋城某某商贸','已驳回',rej,'下一步：改价后重报')+'<div class="card2 c3"><div class="hd"><b>忻州某某</b><span class="tag">已出库</span></div><div style="padding:4px 16px 2px"><table style="width:100%;font-size:13px;color:var(--ink2);border-collapse:collapse"><tr style="color:var(--ink4)"><td>规格</td><td style="text-align:right">吨</td><td style="text-align:right">单价</td></tr><tr><td>Φ18</td><td style="text-align:right">6.200</td><td style="text-align:right">4,820</td></tr></table></div><div class="ln s" style="color:var(--ink-g);font-weight:600">查看完整单据 ›</div></div></div>'+tabbar(TABS,1)+mk(1,342,262)+mk(2,342,330)
    return frame('','销售计划 · 业务经理 · 我的计划（节点卡、驳回、展开）',t,['驳回：左红条删；整卡不染色，仅 rej-note 行淡染＋圆点＋「驳回：原因」，字 ink2','展开明细：表头 ink4，数字右对齐；计数胶囊改 ink 底，红色不给计数'])
def f_entry():
    t='<div class="pg"><div class="lt"><h1>销售计划</h1></div><div class="card2" style="background:linear-gradient(180deg,rgba(255,255,255,.4),rgba(255,255,255,.28))"><div class="ln" style="min-height:48px;padding:0 16px"><span class="big" style="flex:1">出库清单导入</span><span style="color:var(--ink4)">›</span></div><div class="ln" style="min-height:48px;padding:0 16px;border-top:1px solid var(--line)"><span class="big" style="flex:1">直发录入</span><span style="color:var(--ink4)">›</span></div></div>'+sec('我的计划')+'<div style="text-align:center;padding:50px 0 0"><div class="eg"><svg width="70" height="49" viewBox="0 0 130 90"><g fill="#6B7570" fill-opacity=".9"><rect x="26" y="58" width="30" height="16" rx="2"/><rect x="60" y="58" width="30" height="16" rx="2"/><rect x="34" y="43" width="30" height="14" rx="2"/><rect x="68" y="43" width="22" height="14" rx="2"/><rect x="44" y="29" width="30" height="13" rx="2"/></g><rect x="14" y="75" width="102" height="3" rx="1.5" fill="#6B7570" fill-opacity=".5"/></svg></div><div style="font-size:15px;font-weight:600;color:var(--ink2);margin-top:22px">暂无计划</div></div></div>'+tabbar(TABS,1)+mk(1,342,110)+mk(2,232,262)
    return frame('','销售计划 · 业务经理 · 录入入口 / 空态',t,['入口卡 G2 玻璃单块（非循环），行间 hairline，›真跳走，入口位置不动','空态按 emptydraw 组件现状：品牌图标块（摆正不倾斜，透明玻璃块，与 01/03/06 同）＋钢材垛，文案「暂无计划」'])
def f_state():
    t='<div class="pg"><div class="lt"><h1>销售计划</h1></div>'+sec('读取失败')+'<div class="card2 c3 ge"><div class="ln" style="padding:14px 16px"><span class="dot d-e"></span><span style="font-weight:600">没加载出来，点此重试</span></div></div>'+sec('提交中 / 禁用')+'<div class="card2 c3"><div class="hd"><b>晋城某某商贸</b></div><div class="acts"><span class="lk">看详情 ›</span><div class="btn s" style="width:140px;opacity:.4">确认报领导</div></div></div>'+sec('结果未明')+'<div class="card2 c3"><div class="hd"><b>太原某某钢贸</b></div><div class="ln s"><span class="dot d-w"></span>结果未明，请刷新核对</div></div>'+sec('成功')+'<div class="card2 c3"><div class="ln" style="padding:14px 16px"><span class="dot d-i"></span><span>已报领导</span><span style="margin-left:auto;color:var(--in);font-weight:700">✓</span></div></div></div>'+tabbar(TABS,1)+mk(1,342,150)
    return frame('','销售计划 · 业务经理 · 状态',t,['读取失败绝不显示「暂无计划」；结果未明不报成功'])
write('08-销售计划页',[f_main(''),f_main('lite'),f_mine(),f_entry(),f_state()])
