# -*- coding: utf-8 -*-
from common import *
TABS=[('☰','审批'),('▦','看板'),('≡','流水'),('☺','我的')]
def req_card(cls_extra=''):
    return '''<div class="card2 nb"><div class="hd"><span class="tag" style="margin:0">单据申请</span><b>入库单 RK-0918</b><span class="r">›</span></div>
<div class="ln"><div class="mr"><span class="big">山西某某建设</span><i>6.200<u>吨</u></i></div></div>
<div class="ln s"><div class="mr"><span>申请人 李会计</span><em>10-02 09:12</em></div></div>
<div class="acts"><span class="lk">看详情 ›</span><div class="btn out s">驳回</div><div class="btn s">批准</div></div></div>'''
def close_card():
    return '''<div class="card2 nb"><div class="hd"><span class="tag" style="margin:0">封账单</span><b>9 月结账</b></div>
<div class="ln tint-w"><span class="dot d-w"></span><span class="big" style="font-size:14px">已有 3 张单据待结算</span><span class="tag w">警示</span></div>
<div class="ln s"><div class="mr"><span>申请人 张主管</span><em>10-02 08:40</em></div></div>
<div class="acts"><span class="lk">看详情 ›</span><div class="btn out s">驳回</div><div class="btn s">批准</div></div></div>'''
def info_card():
    return '''<div class="card2 nb"><div class="hd"><span class="tag" style="margin:0">资料修改</span><b>客户电话变更</b></div>
<div class="ln"><span style="text-decoration:line-through;color:var(--ink4)">138****2201</span><span>→</span><span class="big">139****7788</span></div>
<div class="ln tint-e"><span class="dot d-e"></span><span style="font-size:14px;color:var(--out);font-weight:600">金额变动 −1,200 元</span></div>
<div class="acts"><span class="lk"></span><div class="btn out s">驳回</div><div class="btn s">通过</div></div></div>'''
def todo(cls,extra=''):
    inner='''<div class="pg"><div class="lt"><h1>审批</h1><div class="rbtn g2">⌕</div></div>%s
<div class="card2 nb" style="margin-top:6px"><div class="hd"><span class="tag" style="margin:0">计划单</span><b>3 张待审批</b><span class="r">›</span></div></div>%s%s%s</div>%s'''%(seg(['待办 · 4','已处理'],0),req_card(),close_card(),'',tabbar(TABS,0,{0:('e','4')}))
    return inner
def f_todo(cls):
    t=todo(cls)
    lg=None
    if not cls:
        t+=mk(1,336,346)+mk(2,336,452)
        lg=['单据申请卡「批准／驳回」→ 进详情，自动弹确认层（?act=approve｜reject），办完返回审批','封账单警示：原 6rpx 左色条删除 → 行底淡染＋8px 圆点＋短标']
    return frame(cls,'审批页 · 待办 · '+('正常态' if not cls else '.lite 降级态'),t,lg)
def f_done():
    inner='<div class="pg"><div class="lt"><h1>审批</h1><div class="rbtn g2">⌕</div></div>'+seg(['待办','已处理'],1)+mk(1,350,232)+'''
<div class="sec">已处理</div>
<div class="card2 nb" style="opacity:.86"><div class="hd"><span class="tag" style="margin:0">单据申请</span><b>入库单 RK-0910</b><span class="r" style="font-size:13px;font-weight:600;color:var(--in)">✓ 已批准</span></div><div class="ln s"><div class="mr"><span>山西某某建设</span><span class="mr2"><small>10-01</small><b>5.400 吨</b></span></div></div></div>
<div class="card2 nb" style="opacity:.86"><div class="hd"><span class="tag" style="margin:0">单据申请</span><b>出库单 CK-0905</b><span class="r" style="font-size:13px;font-weight:600;color:var(--out)">✕ 已驳回</span></div><div class="ln s"><div class="mr"><span>晋城某某商贸</span><span class="mr2"><small>09-30</small><b>9.800 吨</b></span></div></div></div>
<div class="card2 nb" style="opacity:.86"><div class="hd"><span class="tag" style="margin:0">注册申请</span><b>赵某某</b><span class="r" style="font-size:13px;font-weight:600;color:var(--in)">✓ 已通过</span></div><div class="ln s"><div class="mr"><span>晋城分公司</span><em>09-29</em></div></div></div>
</div>'''+tabbar(TABS,0)
    return frame('','审批页 · 已处理',inner,['已处理卡透明度 .75→.86；结果字加 ✓ ✕，不只靠颜色'])
def f_sheet():
    inner=todo('')+'''<div class="mask"></div><div class="sheet" style="height:340px"><div class="sh-hd">驳回原因<i>✕</i></div>
<div style="padding:16px"><div class="grp" style="margin-bottom:14px"><div class="row" style="min-height:84px;align-items:flex-start;padding-top:14px;color:var(--ink4)">请输入驳回原因</div></div>
<div style="display:flex;gap:10px"><div class="btn line" style="flex:1">取消</div><div class="btn dg" style="flex:1">确认驳回</div></div></div></div>'''
    return frame('','审批页 · 半屏（驳回，sheet 档）',inner)
def f_state():
    inner='''<div class="pg"><div class="lt"><h1>审批</h1><div class="rbtn g2">⌕</div></div>%s
<div class="sec">加载中</div><div class="card2 nb"><div class="skel" style="width:40%%"></div><div class="skel" style="width:70%%"></div><div class="skel" style="width:55%%;margin-bottom:16px"></div></div>
<div class="sec">加载失败</div><div class="card2 nb tint-e ge"><div class="ln" style="padding:14px 16px"><span class="dot d-e"></span><span style="font-weight:600">加载失败 · 重试</span><span style="margin-left:auto;color:var(--ink4)">›</span></div></div>
<div class="sec">空</div>%s
<div class="sec">结果未明</div><div class="card2 nb tint-w"><div class="ln" style="padding:14px 16px"><span class="dot d-w"></span><span style="font-weight:600;color:var(--warnfg)">结果未明，请刷新核对</span></div></div></div>%s'''%(seg(['待办','已处理'],0),exbs('暂无待办'),tabbar(TABS,0))
    return frame('','审批页 · 加载 / 失败 / 空 / 结果未明',inner,['空态沿用 emptydraw 现状图，文案原样「暂无待办」'])
def f_info():
    inner='<div class="pg"><div class="lt"><h1>审批</h1><div class="rbtn g2">⌕</div></div>%s<div class="sec">资料修改</div>%s<div class="sec">注册申请</div><div class="card2 nb"><div class="hd"><span class="tag" style="margin:0">注册申请</span><b>赵某某</b><span class="tag w">第 2 次申请</span></div><div class="ln s">晋城分公司</div><div class="ln tint-w"><span class="dot d-w"></span><span style="color:var(--warnfg);font-size:13px;font-weight:600">上次驳回：资料不全</span></div><div class="acts"><span class="lk"></span><div class="btn out s">驳回</div><div class="btn s">通过</div></div></div></div>%s'%(seg(['待办 · 4','已处理'],0),info_card(),tabbar(TABS,0))+mk(1,336,322)
    return frame('','审批页 · 无 orderId 的两类（仍在卡上办）',inner,['资料修改、注册申请没有 orderId：「通过／驳回」仍在卡上直接办，不进详情'])
write('06-审批页',[f_todo(''),f_todo('lite'),f_done(),f_sheet(),f_state(),f_info()])
