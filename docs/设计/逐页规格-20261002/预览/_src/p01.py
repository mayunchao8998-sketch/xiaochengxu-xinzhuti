# -*- coding: utf-8 -*-
import common
from common import *
TABS=[('☰','审批'),('▦','看板'),('≡','流水'),('☺','我的')]
SEG=lambda on,c1='3',c5=None:'<div class="seg g2" style="padding:3px 2px">'+''.join('<b class="%s" style="font-size:13px;padding:0;white-space:nowrap">%s%s</b>'%('on' if i==on else '',t,('<i style="margin-left:3px">%s</i>'%n if n else '')) for i,(t,n) in enumerate([('待我办',c1),('等别人',None),('我发起',None),('已完成',None),('异常',c5)]))+'</div>'
def top(): return '<div class="lt"><h1>待审批</h1></div>'
def wd():
    return '<div class="card2 nb"><div class="hd"><span class="tag" style="margin:0;color:var(--direct)">撤回申请</span><b>JH-0906 撤回</b></div><div class="ln" style="margin:0 16px;padding:8px 10px;border-radius:10px;background:var(--chip);font-size:13px">原因：客户改量，需重新提交</div><div class="ln s" style="color:var(--warnfg);font-weight:600"><span class="dot d-w"></span>通过后该计划作废，不可恢复</div><div class="acts"><span class="lk"></span><div class="btn out s">不同意</div><div class="btn s">同意撤回</div></div></div>'
common.CSS+='.stamp{text-align:center;line-height:1.15;outline:1px solid rgba(255,255,255,.35);outline-offset:2px}.stamp .s2{display:block;font-size:9px;font-weight:600;letter-spacing:3px}\n'
def ac(no,nm,t,amt,pay,body,btns=True):
    return '''<div class="ac nb"><div class="top">%s<div class="no">%s</div><div class="nm">%s</div><div class="m"><div><small>合计</small><b>%s<u>吨</u></b></div><div><small>金额</small><b>%s</b></div><div><small>付款</small><b class="t">%s</b></div></div></div>%s<div class="row" style="padding:10px 14px;gap:10px;min-height:64px"><div style="flex:1;font-weight:600;color:var(--ink-g)">看详情 ›</div><div class="btn out" style="width:78px;height:44px;padding:0">驳回</div><div class="btn" style="width:112px;height:44px;padding:0">批准</div></div></div>'''%(('<div class="stamp">先货后款<span class="s2">进 应 收</span></div>' if pay=='先货后款' else ''),no,nm,t,amt,pay,body)
def r(a,b,c=''):return '<div class="row" style="min-height:40px"><span class="v" style="font-weight:500;font-size:14px">%s</span><span style="font-weight:700">%s</span><span class="unit">%s</span></div>'%(a,b,c)
A1=ac('JH-0912','山西某某建设','6.200','29,884','先货后款',r('螺纹钢 HRB400E Φ18','4,820','元/吨')+'<div class="row" style="min-height:38px"><span class="v" style="color:var(--in);font-weight:600;font-size:14px">毛利 6,156 元 · 4.7%</span><span class="chip">暂估</span></div>')
A2=ac('JH-0915','晋城某某商贸','9.800','—','先款后货','<div class="row" style="min-height:40px"><span class="v" style="font-weight:600;font-size:14px">共 3 个规格 ›</span></div><div class="row" style="min-height:38px"><span class="v" style="font-size:14px;color:var(--ink3)">Φ25 螺纹钢</span><span class="chip warn">未录入</span></div><div class="row tint-w" style="min-height:38px"><span class="v" style="font-size:14px"><span class="dot d-w"></span>缺单价</span><span class="chip">暂估</span></div>')
def f_main(cls):
    t='<div class="pg">'+top()+SEG(0,'3','3')+wd()+A1+'</div>'+tabbar(TABS,0,{0:('e','3')})
    lg=None
    if not cls:
        t+=mk(1,342,588)
        lg=['卡上「批准／驳回」不直接提交 → 进详情，自动弹确认层（?act=approve｜reject），办完返回审批','「异常」只在有数或读取失败时才显示；「等别人」「我发起」暂无数据源，按空态']
    return frame(cls,'领导审批页 · 待我办 · '+('正常态' if not cls else '.lite 降级态'),t,lg)
def f_other(which):
    if which=='wait':
        body=''+exb('暂无')+''
        t='<div class="pg">'+top()+SEG(1)+body+'</div>'+tabbar(TABS,0)
        return frame('','领导审批页 · 等别人（无数据源，空态）',t,['空态沿用 emptydraw 现状图，文案原样「暂无」'])
    if which=='done':
        rows=''.join('<div class="card2 nb" style="min-height:60px"><div class="ln" style="padding:14px 16px"><span class="dot %s"></span><div><div class="big">%s</div><div class="ln s" style="padding:0">%s</div></div><span class="big" style="margin-left:auto">%s 吨</span></div></div>'%x for x in [('d-i','入库单 RK-0910','山西某某建设 · 10-01 · 已批准','5.400'),('d-e','出库单 CK-0905','晋城某某商贸 · 09-30 · 已驳回','9.800'),('d-w','计划 JH-0899','太原某某 · 09-29 · 已撤回','3.100')])
        t='<div class="pg">'+top()+SEG(3)+rows+'</div>'+tabbar(TABS,0)
        return frame('','领导审批页 · 已完成（行内圆点，默认折叠）',t,['已处理卡并入「已完成」，行内圆点：绿＝批准、赭＝驳回、琥珀＝撤回，另有文字，不只靠色'])+''
    if which=='err':
        t='<div class="pg">'+top()+SEG(0,'未知','')+'<div class="card2 nb ge"><div class="ln" style="padding:16px"><span class="dot d-e"></span><span style="font-weight:600">没加载出来</span><span style="margin-left:auto;color:var(--out);font-weight:600">重试</span></div></div><div class="ac nb soft"><div class="top" style="height:90px"><div class="no">上次数据</div><div class="nm">JH-0912 山西某某建设</div></div></div></div>'+tabbar(TABS,0)+mk(1,336,236)
        return frame('','领导审批页 · 读取失败（计数「未知」，已有数据不清空）',t,['读取失败时计数显示「未知」，绝不显示 0；整卡可点重试'])
def f_miss():
    t='<div class="pg">'+top()+SEG(0,'3','3')+A2+'</div>'+tabbar(TABS,0,{0:('e','3')})+mk(1,342,420)
    return frame('','领导审批页 · 多规格＋缺价',t,['缺价：「未录入」胶囊＋行底淡染＋圆点，金额显示「—」，不留空白'])
def f_act():
    base='<div class="pg">'+top()+SEG(0,'3','3')+A1+'</div>'
    sh='<div class="mask"></div><div class="sheet" style="height:330px"><div class="sh-hd">确认批准<i>✕</i></div><div style="padding:16px"><div class="grp"><div class="row"><span class="k">客户</span><span class="v">山西某某建设</span></div><div class="row"><span class="k">合计</span><span class="v">6.200 吨</span></div><div class="row"><span class="k">毛利</span><span class="v" style="color:var(--in)">6,156 元（暂估）</span></div></div><div style="display:flex;gap:10px;margin-top:16px"><div class="btn line" style="flex:1">取消</div><div class="btn" style="flex:1">确认批准</div></div></div></div>'
    return frame('','详情页 · 自 ?act=approve 进入，自动弹确认层',base.replace('class="pg"','class="pg" style="opacity:.0"')+'<div class="pg"><div class="lt"><h1>计划详情</h1></div>'+A1+'</div>'+sh,['数据就绪且可批时才弹；办完 navigateBack 回审批'])
write('01-领导审批页',[f_main(''),f_main('lite'),f_miss(),f_other('wait'),f_other('done'),f_other('err'),f_act()])
