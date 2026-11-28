# -*- coding: utf-8 -*-
from common import *
TABS=[('☰','流水'),('▦','看板'),('▤','计划'),('☺','我的')]
G2='background:linear-gradient(180deg,rgba(255,255,255,.4),rgba(255,255,255,.28));'
def frozen(h=200): return '<div style="height:%dpx;border-radius:22px;background:repeating-linear-gradient(135deg,#C9CCCB,#C9CCCB 8px,#D3D6D5 8px,#D3D6D5 16px);display:flex;align-items:center;justify-content:center;color:#3A3D41;font-weight:700;font-size:13px;margin-bottom:12px">首屏：大图 · 山晋国贸 · 塔 · 闻喜库 · 在库合计（冻结）</div>'%h
def kcard(): return '<div class="card2" style="%s"><div class="hd"><b>本月利润</b><span class="r" style="font-size:12px">周转 ›</span></div><div class="ln"><span style="font-size:28px;font-weight:700;color:var(--ink)">186,400</span><span style="color:var(--ink3)">元</span></div><div class="ln s"><span style="flex:1;height:4px;border-radius:2px;background:var(--chip)"><i style="display:block;width:46%%;height:4px;border-radius:2px;background:var(--in-fill)"></i></span><b style="color:var(--ink)">毛利率 4.6%%</b></div><div class="tint-w" style="padding:9px 16px;font-size:13px;font-weight:600;color:var(--warnfg)"><span class="dot d-w"></span>没有进价，利润偏高</div></div>'%G2
def fb(): return '<div class="card2" style="%s"><div class="hd"><b>预付额度</b></div>'%G2+''.join('<div class="ln" style="border-top:1px solid var(--line)"><span style="flex:1">%s</span><b style="color:%s">%s</b>%s</div>'%x for x in [('山西某某建设','var(--ink)','12.0 / 20.0 万',''),('晋城某某商贸','var(--out)','31.0 / 30.0 万','<span class="tag e">超</span>')])+'</div>'
def dp(): return '<div class="card2 nb"><div class="hd"><b>每日指导价</b></div><div class="seg g2" style="margin:2px 14px 6px"><b class="on">螺纹钢</b><b>高线</b><b>盘螺</b></div>'+''.join('<div class="ln"><span style="flex:1">%s</span><b>%s</b><span style="color:%s;width:56px;text-align:right">%s</span></div>'%x for x in [('Φ18','4,820','var(--out)','▲ +20'),('Φ20','4,790','var(--in)','▼ −10')])+'</div>'
def ptr(): return '<div class="card2 nb"><div class="hd"><b>进货价趋势</b></div><div class="ln s"><span style="flex:1">Φ18</span><span style="color:var(--out)">▲ +20</span><span style="color:var(--in)">▼ −5</span></div></div>'
def fund(): return '<div class="card2 nb"><div class="hd"><b>资金诊断</b></div><div class="ln s tint-e" style="padding:9px 16px"><span class="dot d-e"></span><span style="flex:1">Φ25 进价</span><span class="tag e">缺</span></div></div>'
def flap(): return '<div style="padding:4px 4px 10px"><div class="sec" style="padding:0 0 6px">本月进出</div><div style="display:flex;gap:6px">'+''.join('<span style="width:34px;height:46px;border-radius:7px;background:linear-gradient(180deg,#5B5F66,#3F434A);color:#F2EFE9;font-size:26px;font-weight:700;display:flex;align-items:center;justify-content:center">%s</span>'%c for c in '1286')+'<span style="align-self:flex-end;color:var(--ink3);margin-left:4px">吨 进</span></div><div style="height:6px;border-radius:3px;background:var(--out);width:40%;margin-top:10px"></div></div>'
def spec(): return '<div class="card2" style="%s"><div class="hd"><b>库存规格</b><span class="r" style="font-size:12px">导出现货图</span></div><div class="ln"><span style="flex:1">Φ18</span><b>128.4 吨</b></div><div class="acts"><div class="btn s" style="flex:1">导出现货图</div></div></div>'%G2
def f_a(cls):
    t='<div class="pg" style="padding-top:2px">'+frozen(150)+'<div style="font-size:12px;color:var(--ink3);padding:0 4px 8px">正在更新…</div>'+kcard()+fb()+'</div>'+tabbar(TABS,1)
    lg=None
    if not cls: t+=mk(1,342,150)+mk(2,342,330)+mk(3,342,440); lg=['首屏冻结：灰斜纹块仅占位，不是真实样子，落地后并排截图零差异','kcard／fbcard 保持 G2；缺进价行淡染＋圆点；超额＝红「超」字＋out 数字，不整行变色','blur 总层数收到 ≤6：dp／ptrend／fund 去 blur，改 G1']
    return frame(cls,'看板 · 首屏（冻结）以下 · '+('正常态' if not cls else '.lite 降级态'),t,lg)
def f_b():
    t='<div class="pg" style="padding-top:2px">'+dp()+ptr()+fund()+'</div>'+tabbar(TABS,1)+mk(1,342,80)+mk(2,342,330)
    return frame('','看板 · 指导价 / 趋势 / 资金诊断（G1 去 blur）',t,['dp／ptrend／fund 去 blur 改 G1 普通卡〔待审核定：是否算改看板结构，默认否〕；涨跌带 ▲▼＋符号，涨 out、跌 in','资金诊断缺失行：error 淡染＋点＋「缺」'])
def f_c():
    t='<div class="pg" style="padding-top:2px">'+flap()+'<div style="display:flex;gap:8px;padding:0 4px 10px"><span class="chip"><span class="dot d-w" style="margin-right:4px"></span>待结算 3</span><span class="chip"><span class="dot d-g" style="margin-right:4px"></span>未开票 2</span></div>'+spec()+'<div class="sec">最近单据</div><div class="ln" style="opacity:.86;padding:8px 4px;border-top:1px solid var(--line)"><span style="flex:1;text-decoration:line-through">RK-0912</span><span class="tag">已作废</span></div></div>'+tabbar(TABS,1)+mk(1,342,140)+mk(2,342,330)
    return frame('','看板 · 月进出翻牌 / 胶囊 / 库存规格 / 最近单据',t,['翻牌拟物保留，金棕高光转中灰；〔待审核定〕默认不算动冻结','speccard 是本页唯一保留的大 blur 卡；作废行降透明＋「已作废」短标'])
def f_sheet():
    g='<div class="grp" style="margin-bottom:14px"><div class="row"><span class="k">规格</span><span class="v">Φ18</span></div><div class="row"><span class="k">加价</span><span class="v">+50</span></div></div><div style="display:flex;gap:10px"><div class="btn line" style="flex:1;color:var(--out)">删除</div><div class="btn" style="flex:1">按这个算</div></div>'
    t='<div class="pg" style="padding-top:2px">'+frozen(150)+kcard()+'</div><div class="mask"></div><div class="sheet" style="height:340px"><div class="sh-hd">调加价<i>✕</i></div><div style="padding:16px">'+g+'</div></div>'+mk(1,330,540)
    return frame('','看板 · 弹层（sheet 档，仅领导/运维可达）',t,['明细抽屉 blur16 换 sheet 档；「按这个算」渐变主按钮，「删除」danger 字不加框'])
def f_ro():
    t='<div class="pg" style="padding-top:2px">'+frozen(150)+dp()+'<div style="text-align:center;font-size:12px;color:var(--ink4);padding:8px">只读，无「调加价」入口</div></div>'+tabbar(TABS,1)+mk(1,342,200)
    return frame('','看板 · 业务经理视角（报价块只读）',t,['用户 10-02 令：调加价只给领导和运维；业务经理看报价块只读，无调加价按钮、无调加价半屏入口'])
def f_err():
    t='<div class="pg" style="padding-top:2px">'+frozen(150)+'<div class="card2 nb" style="background:rgba(176,88,72,.20)!important"><div class="ln" style="padding:14px 16px"><span class="dot d-e"></span><b style="font-weight:600">没加载出来，点此重试</b></div></div><div class="sec">取数未就绪</div><div style="text-align:center;color:var(--ink4);padding:14px">未就绪的卡不渲染，不显示 0</div></div>'+tabbar(TABS,1)+mk(1,342,215)
    return frame('','看板 · 状态',t,['取数失败不显示 0；首屏 loaderr 标记冻结不动，新块一律在其后'])
write('13-看板页',[f_a(''),f_a('lite'),f_b(),f_c(),f_sheet(),f_ro(),f_err()])
