# -*- coding: utf-8 -*-
from common import *
TABS=[('▦','现货'),('✎','提计划'),('☰','我的计划')]
def pill(d,t): return '<span style="margin-left:auto;font-size:12px;font-weight:600;padding:3px 13px;border-radius:13px;background:linear-gradient(180deg,rgba(255,255,255,.55),rgba(255,255,255,.25));border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff;color:var(--ink2)"><span class="dot %s" style="width:7px;height:7px"></span>%s</span>'%(d,t)
def ucard():
    c=uc('山西某某建设工程有限公司','张建国','客户','138****5521')
    k=c.rindex('</div>')
    return c[:k]+'<div class="strip" style="margin-top:0"><span>员工管理<span class="dot d-e" style="margin-left:8px"></span>2 人申请加入</span><span>›</span></div></div><div style="height:10px"></div>'
def segc(on): return '<div class="seg g2" style="margin-bottom:10px">'+''.join('<b class="%s">%s</b>'%('on' if i==on else '',t) for i,t in enumerate(['进行中 2','已完成']))+'</div>'
def plan(no,st,sd,meta,t,extra='',acts=''):
    return '<div class="card2 c3"><div class="hd"><b>%s</b>%s</div><div class="ln s">%s<span style="margin-left:auto;font-weight:700;color:var(--ink);font-size:15px">%s 吨</span></div>%s%s</div>'%(no,pill(sd,st),meta,t,extra,acts)
def f_main(cls):
    nx='<div class="ln s" style="font-size:12px">下一步：等业务经理确认价格</div>'
    acts='<div class="acts"><div class="btn line s" style="flex:1">补司机车牌</div><div class="btn s" style="flex:1.2">去提货</div></div>'
    t='<div class="pg"><div class="lt" style="padding-bottom:4px"><h1>我的计划</h1></div>'+ucard()+segc(0)+plan('JH-0930','待确认','d-w','10-02 09:14 提交','9.800',nx)+plan('JH-0928','已锁价','d-i','10-01 16:40 提交','6.200','',acts)+'<div style="text-align:center;color:var(--ink3);font-size:14px;padding:14px 0 0">退出登录</div></div>'+tabbar(TABS,2)
    lg=None
    if not cls:
        t+=mk(1,342,238)+mk(2,342,300)+mk(3,222,538)
        lg=['状态标：中性底＋8px 语义点＋状态词，不靠字色','主按钮渐变灰绿，次按钮槽色胶囊；循环卡无 backdrop','身份卡新规：公司名一行在上、姓名在下（最大）、手机号与「客户」岗位胶囊、「账号资料 ›」；员工管理行红点＋「2 人申请加入」文字并存；底部「退出登录」居中文字钮，ink3，按下转 out']
    return frame(cls,'客户我的计划 · 进行中 · '+('正常态' if not cls else '.lite 降级态'),t,lg)
def f_br():
    pend='<div class="tint-w" style="margin:2px 14px 12px;border-radius:10px;padding:8px 12px;font-size:13px;color:var(--ink2)"><span class="dot d-w"></span>撤回申请待审批 · 业务经理</div>'
    call='<div class="ln" style="min-height:44px;color:var(--ink-g);font-weight:600;border-top:1px solid var(--line)">联系业务经理<span style="margin-left:auto;color:var(--ink4)">›</span></div>'
    gate='<div class="acts"><div class="btn line s" style="flex:1">补司机车牌</div><div class="btn s" style="flex:1.2;opacity:.4">补齐司机才能出单</div></div>'
    t='<div class="pg"><div class="lt"><h1>我的计划</h1></div>'+segc(0)+plan('JH-0927','撤回待批','d-w','10-01 11:02 提交','4.500',pend)+plan('JH-0925','缺司机','d-w','09-30 15:20 提交','7.000',call,gate)+'</div>'+tabbar(TABS,2)+mk(1,342,200)+mk(2,342,420)
    return frame('','客户我的计划 · 撤回待批 / 缺司机 / 联系业务经理',t,['撤回待批：6rpx 左条删，改行淡染＋warnfg 点＋文字','缺司机：主位换置灰「补齐司机才能出单」.40，不弹说明'])
def f_ops():
    t='<div class="pg"><div class="lt"><h1>我的计划</h1></div><div class="gi" style="border-radius:12px;padding:10px 14px;font-size:13px;font-weight:600;color:var(--in);margin-bottom:10px"><span class="dot d-i" style="background:var(--in)"></span>正在以客户视角预览 · 点此退出预览</div>'+ucard()+segc(1)+''+exb('还没有已完成的计划')+'</div>'+tabbar(TABS,2)+mk(1,342,160)
    return frame('','客户我的计划 · 运维预览条 / 已完成空态',t,['预览条：6rpx in 左条删，改行淡染＋点＋整行可点；空态 emptydraw 旧拟物，文案原样'])
def f_sheet():
    def r(n,s,b): return '<div class="row" style="min-height:56px"><div style="flex:1"><div style="font-weight:600">%s</div><div style="font-size:12px;color:var(--ink3)">%s</div></div>%s</div>'%(n,s,b)
    g='<div style="font-size:12px;color:var(--ink4);padding:0 4px 6px">申请加入</div><div class="grp">'+r('李**','138****0021 · 今天 09:02','<span class="btn line s" style="height:34px;padding:0 14px;margin-right:6px">拒绝</span><span class="btn s" style="height:34px;padding:0 14px">同意</span>')+'</div><div style="font-size:12px;color:var(--ink4);padding:12px 4px 6px">员工</div><div class="grp">'+r('王**','137****8812','<span style="color:var(--out);font-weight:600">移除</span>')+'</div>'
    t='<div class="pg"><div class="lt"><h1>我的计划</h1></div>'+ucard()+segc(0)+'</div><div class="mask"></div><div class="sheet" style="height:470px"><div class="sh-hd">员工管理<i>✕</i></div><div style="padding:16px">'+g+'</div></div>'+mk(1,300,424)
    return frame('','客户我的计划 · 员工管理半屏（sheet 档）',t,['行内右侧：拒绝(次)／同意(主)；移除为 out 文字按钮；申请区在上'])
def f_state():
    t='<div class="pg"><div class="lt"><h1>我的计划</h1></div>'+segc(0)+'<div class="sec">读取失败</div><div class="card2 c3 ge"><div class="ln" style="padding:14px 16px"><span class="dot d-e"></span><b style="font-weight:600">没加载出来，点此重试</b></div></div><div class="sec">提交中</div><div class="card2 c3"><div class="acts"><div class="btn s" style="flex:1;opacity:.4">提交中…</div></div></div><div class="sec">结果未明</div><div class="card2 c3"><div class="tint-w" style="margin:12px 14px;border-radius:10px;padding:8px 12px;font-size:13px"><span class="dot d-w"></span>结果未明，请刷新核对</div></div><div class="sec">成功</div><div class="card2 c3"><div class="ln" style="padding:14px 16px"><span class="dot d-i"></span>已出单<span style="margin-left:auto;color:var(--in);font-weight:700">✓</span></div></div></div>'+tabbar(TABS,2)+mk(1,342,200)
    return frame('','客户我的计划 · 状态',t,['结果未明不得显示出单成功，也不让重复点「去提货」；读取失败不显示空态'])
write('09-客户我的计划页',[f_main(''),f_main('lite'),f_br(),f_ops(),f_sheet(),f_state()])
