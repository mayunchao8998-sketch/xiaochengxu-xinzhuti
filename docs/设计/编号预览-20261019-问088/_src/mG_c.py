# -*- coding: utf-8 -*-
from mG_common import *
gen.CSS += '''
.lvl{display:flex;align-items:center;gap:8px;padding:8px 0;min-height:44px;border-top:.5px solid rgba(60,66,72,.12)}
.lvl:first-of-type{border-top:0}.lvl .s{flex:1;font-size:13px;min-width:0}.lvl .p{text-align:right;flex-shrink:0}.lvl .p span{display:block;font-size:11px;color:#5F6368}.lvl .p b{font-size:14px}
.lvl .lw{width:88px;flex-shrink:0}
.hh2{display:flex;font-size:11px;color:#5F6368;padding:0 0 4px}.hh2 .lw{width:88px}.hh2 .s{flex:1}.hh2 .p{min-width:72px;text-align:right}
.rcap{font-size:13px;font-weight:600}
.sm3{margin-top:12px}.sm3 .lb{font-size:13px;font-weight:600;color:#43464A;margin-top:12px}
.who2{display:flex;align-items:center;gap:8px;min-height:44px;font-size:13px;border-top:.5px solid rgba(60,66,72,.12)}.who2 b{flex:1}
.qt{padding:12px;border-radius:14px;background:rgba(255,255,255,.55);font-size:14px;line-height:1.6;box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,66,72,.1)}
.lite .qt{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.14)}
.tri{width:100%}
.tri .hh,.tri .rr{display:flex;align-items:center;padding:8px 0}
.tri .hh{font-size:11px;color:#5F6368;border-bottom:.5px solid rgba(60,66,72,.14)}
.tri .rr{font-size:13px;min-height:48px;border-bottom:.5px solid rgba(60,66,72,.1)}.tri .rr:last-child{border-bottom:0}
.tri .hh .tc{white-space:nowrap}.tri .t1c{width:88px;flex-shrink:0}.tri .tc{flex:1;min-width:0;text-align:right}.tri .rr .tc{font-weight:700}
.tri .hh .t1c,.tri .rr .t1c{text-align:left}
.tri .am{color:#8A6A1E}
.fcell{font-size:15px;line-height:1.7}
'''

# ---------- L414 来源分级 ----------
def price(new):
    rows = [('1', '钢厂指导价', '某某钢厂', '4,120.00'), ('2', '协会或交易所', '某某钢铁协会', '4,085.00'), ('3', '媒体转载', '某某行业媒体', '4,060.00')]
    kd = {'1': 'cer', '2': 'blu', '3': 'gry'}
    if new:
        hd = '<div class=hh2><div class=lw>来源级别</div><div class=s>来源</div><div class=p>价格（元/吨）</div></div>'
        body = ''.join('<div class=lvl><div class=lw><span class=%s>%s</span></div><div class=s>%s</div><div class=p><b>%s</b></div></div>' % (kd[a], b, c, d) for a, b, c, d in rows)
        body += '<div style="margin-top:8px"><span class=src>出处 ›</span></div>'
    else:
        hd = '<div class=hh2><div class=s>来源</div><div class=p>价格（元/吨）</div></div>'
        body = ''.join('<div class=lvl><div class=s>%s</div><div class=p><b>%s</b></div><span class=src>出处 ›</span></div>' % (c, d) for a, b, c, d in rows)
    return TOP() + UM('三级螺纹 25 今天各家报价') + A('今日行情：', hd + body, '查了：价格行情')
def pricesheet():
    rows = [('1', '钢厂指导价', '某某钢厂', '4,120.00', '10-19 08:30'), ('2', '协会或交易所', '某某钢铁协会', '4,085.00', '10-19 09:00'), ('3', '媒体转载', '某某行业媒体', '4,060.00', '10-18 17:40')]
    kd = {'1': 'cer', '2': 'blu', '3': 'gry'}
    hd = '<div class=hh2><div class=lw>来源级别</div><div class=s>来源</div><div class=p style="min-width:88px">价格（元/吨）</div><div class=p style="min-width:80px">取价时间</div></div>'
    b = ''.join('<div class=lvl><div class=lw><span class=%s>%s</span></div><div class=s>%s</div><div class=p style="min-width:88px"><b>%s</b></div><div class=p style="min-width:80px"><b style="font-size:12px">%s</b></div></div>' % (kd[a], bb, c, d, e) for a, bb, c, d, e in rows)
    return SHT('<div class=sht>来源明细　三级螺纹 25</div><div style="margin-top:12px">%s%s</div>' % (hd, b))
a = [FR('L414　价格行情回答　改前', price(False)), FR('L414-1　改后：每个价标来源级别，高级排前', price(True))]
b = [FR('L414-2　点来源级别看明细', price(True), False, pricesheet()), FR('L414-1　.lite 降级', price(True), True)]
three('L414-价格来源分级', 'L414 价格行情来源分级：钢厂官方指导价、协会或交易所、媒体转载', '左改前、右改后；第二排左为点开明细，右为 .lite 降级。落点：物采和领导的价格行情回答。', [a, b], 2, h=2 * 890 + 130)

# ---------- L418 离线回顾 ----------
def hello(role, new):
    if role == 'boss':
        g = '上午好，马总。'
        cells = CE(('待审（张）', '3'), ('已批（张）', '5'), ('变化（条）', '2'), big=22, sty='margin-top:8px')
        old = '上午好，马总。有 3 件等你批。'
        recs = [('chart', '本月毛利多少'), ('box', '三级螺纹 25 还剩几吨')]
        qa = QA['公司领导']
    else:
        g = '上午好，周经理。'
        cells = CE(('审批中（张）', '2'), ('已批（张）', '4'), ('变化（条）', '3'), big=22, sty='margin-top:8px')
        old = '上午好，周经理。今天有 3 件要你办。'
        recs = [('box', '三级螺纹 25 还剩几吨'), ('plan', '某某钢构 这周能提哪些货')]
        qa = QA['业务经理']
    r = ''.join('<div class=rc>%s%s</div>' % (ic(n, 28, None, 15), t) for n, t in recs)
    bub = ('<div class=bubA>%s回来先看：%s</div>' % (g, cells)) if new else '<div class=bubA>%s</div>' % old
    body = topb('问 AI') + '<div class=hp><span>历史记录</span></div><div class=hi>%s%s</div>%s' % (orb(84), bub, r)
    return body + inputb('snap') + q4(qa) + '<div class=foot>内容由AI生成</div>'
a = [FR('L418　领导　改前', hello('boss', False)), FR('L418-1　改后　领导：首句回顾待我审、已批、与我相关的变化', hello('boss', True))]
b = [FR('L418　业务经理　改前', hello('sm', False)), FR('L418-2　改后　业务经理：只含自己的单', hello('sm', True))]
c = [FR('L418-1　领导　.lite 降级', hello('boss', True), True), FR('L418-2　业务经理　.lite 降级', hello('sm', True), True)]
three('L418-离线回顾', 'L418 离线一段时间后再进 AI 页，先给一句话回顾', '左改前、右改后；第三排为 .lite 降级。落点：AI 页首句；走统一权限，不含他人的单。', [a, b, c], 2)

# ---------- L419 往来摘要 ----------
def detail(new):
    top = '<div class="g" style="margin:12px 16px 0;padding:16px"><div style="display:flex;align-items:center;gap:8px"><b style="font-size:18px;flex:1">JH-1012-03</b><span class=blu>待审批</span></div><div style="font-size:13px;color:#5F6368;margin-top:8px">某某钢构　三级螺纹 25</div>%s</div>' % CE(('数量（吨）', '40.000'), ('金额（万元）', '16.000'), ('提货日期', '10-20'), big=20)
    s = ''
    if new:
        cells = ''.join('<div><div class=k>%s</div><div class=v style="font-size:18px">%s</div><span class=src style="margin:4px auto 0;display:flex;width:fit-content">出处 ›</span></div>' % x for x in [('数量（吨）', '40.000'), ('单价（元/吨）', '4,000.00'), ('提货日期', '10-20')])
        s = ('<div class="g" style="margin:12px 16px 0;padding:16px"><div style="display:flex;align-items:center"><b style="font-size:15px;flex:1">往来摘要</b><span class=cer>AI 摘要</span></div>'
             '<div class=sm3><div class=lb style="margin-top:0">定了什么</div><div class=cells2 style="background:rgba(255,255,255,.5);border-radius:14px">%s</div>'
             '<div class=lb>待谁办</div><div class=who2 style="margin-top:4px"><b>财务</b><span class=amb>确认回款</span></div><div class=who2><b>库管</b><span class=amb>排车</span></div></div></div>') % cells
    return HD('计划详情') + top + s
def srcsheet():
    c = '<div class=cmp><div><div class=ch>摘要里的数</div><div class=kv><div class=k>数量（吨）</div><div class=v>40.000</div></div></div><div><div class=ch>原文里的数</div><div class=kv><div class=k>数量（吨）</div><div class=v>40.000</div></div></div></div>'
    return SHT('<div class=sht>出处　往来记录</div><div class=sub>10-17 14:20　某某钢构</div><div class=qt style="margin-top:12px">三级螺纹 25 要 40 吨，4000 一吨，20 号提。</div>' + c + '<div style="margin-top:12px"><span class=cer>已回查　一致</span></div>')
a = [FR('L419　计划详情　改前', detail(False)), FR('L419-1　改后：多「往来摘要」，定了什么、待谁办', detail(True))]
b = [FR('L419-2　点数字旁「出处」：回查原文，摘要里的数程序核', detail(True), False, srcsheet()), FR('L419-1　.lite 降级', detail(True), True)]
three('L419-往来摘要', 'L419 计划或客户往来历史摘要成「定了什么、待谁办」', '左改前、右改后；第二排左为点出处回查原文，右为 .lite 降级。落点：计划详情页。', [a, b], 2, h=2 * 890 + 130)
