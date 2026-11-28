# -*- coding: utf-8 -*-
# 问094-9 主页 11 块（照 问094-7-60）。data-a 记录点开哪个半屏。
from v2lib import *

def prog_gross_short(D, cw):
    parts = sorted([('卖价', D['FXP']), ('出库量', D['FXV']), ('成本', D['FXC'])], key=lambda x: -abs(x[1]))
    d = D['G'] - D['GP']
    return '毛利比%s%s %s 元，主因%s %s' % (cw, '多' if d > 0 else '少', n2(abs(d)), parts[0][0], sgn(parts[0][1], n2))

def home_html(D, period='本周', unit=False, hl=None):
    pt, ct, cw = PER[period]
    cwl = {'本周': '上周', '上周': '上上周', '本月': '上月同期', '自选': '上一段'}[period]
    G_, GP_, S_, SP_ = D['G'], D['GP'], D['SALE'], D['SALEP']
    ch = '<span class="ch">›</span>'
    def kc(label, val, delta, a, cls=''):
        return '<div class="kc" data-a="%s"><i>%s</i><b>%s</b><u class="%s">比%s %s</u>%s</div>' % (a, label, val, cls, cwl, delta, ch)
    k4 = '<div class="k4">' + kc('毛利（元，未扣资金）', n2(G_), sgn(G_ - GP_, n2), '9-01', 'up' if G_ > GP_ else 'dn') + kc('毛利率（%）', p2(D['RATE']), sgn(D['RATE'] - D['RATEP'], p2), '9-02', 'up') \
         + kc('出库（吨）', t3(D['T']), sgn(D['T'] - D['P'], t3), '9-03', 'up') + kc('销售额（万元）', w3(S_), sgn(S_ - SP_, w3), '9-04', 'up') + '</div>'
    stamp = '<div class="ub"><div class="stp"><span>%s</span><span>截至 10-24 14:30</span><span>成本 FIFO</span></div></div>' % (('贸易分公司 ' if unit else '') + pt)
    concl = ('<div class="ub cer" data-a="9-05"><div class="con2"><b>%s%s</b><span>含暂估出库 %s 吨，待核 %s 吨未计入</span></div></div>'
             % (prog_gross_short(D, cwl), ch, t3(round(42.0 * (D['T'] / T_t), 3)), t3(round(PEND * (D['T'] / T_t), 3))))
    rows2 = ('<div class="ub"><div class="ur" data-a="9-07"><span>扣资金成本后收益</span><b>%s 元%s</b></div><div class="ur" data-a="9-06"><span>待核</span><b>%s 吨%s</b></div></div>'
             % (n2(round(D['G'] - D['FUND'], 2)), ch, t3(round(PEND * (D['T'] / T_t), 3)), ch)) if not unit else ''
    chg = ('<div class="ub cer" data-a="9-05"><div class="hd">这周变了什么<i>%s%s</i></div>%s</div>' % ('比' + cwl, ch, cellhtml([('出库量（元）', sgn(D['FXV'], n2), ds_cls(D['FXV'])), ('卖价（元）', sgn(D['FXP'], n2), ds_cls(D['FXP'])), ('成本（元）', sgn(D['FXC'], n2), ds_cls(D['FXC']))])))
    todo = ''
    if not unit:
        todo = ('<div class="ub cer" data-a="9-17"><div class="hd">该定的三件事<i>AI 建议%s</i></div>'
                '<div class="ur" data-a="9-15"><span>亏损单待确认（单）</span><b>2<span class="act">去确认</span></b></div>'
                '<div class="ur" data-a="9-10"><span>压库处置（吨）</span><b>80.600<span class="act">去处理</span></b></div>'
                '<div class="ur" data-a="9-17"><span>补货（吨）</span><b>61.300<span class="act">去看</span></b></div></div>') % ch
    spec_rows = ''.join('<div class="tr" data-a="9-08"><div style="flex:1.5">%s</div><div class="r" style="flex:1.1">%s</div><div class="r" style="flex:1.3">%s</div><div class="r" style="flex:1.2"><span class="%s">%s</span></div></div>' % (
        SN[i], t3(D['A'][i]['t']), n2(D['A'][i]['gross']), ds_cls(D['A'][i]['gross'] - D['B'][i]['gross']), sgn(D['A'][i]['gross'] - D['B'][i]['gross'], n2)) for i in range(5))
    spec = ('<div class="ub"><div class="hd">按规格<i>%s</i></div><div class="tbl"><div class="tr th"><div style="flex:1.5">规格</div><div class="r" style="flex:1.1">出库（吨）</div><div class="r" style="flex:1.3">毛利（元）</div><div class="r" style="flex:1.2">比上期（元）</div></div>%s'
            '<div class="tr tt"><div style="flex:1.5">合计</div><div class="r" style="flex:1.1">%s</div><div class="r" style="flex:1.3">%s</div><div class="r" style="flex:1.2"><span class="up">%s</span></div></div></div></div>') % (ch, spec_rows, t3(D['T']), n2(G_), sgn(G_ - GP_, n2))
    f = D['T'] / T_t; gu = D['G'] / G
    ms = list(MGR.items())
    ch0 = ch.replace('<span class="ch">', '<span class="ch" style="margin:0">')
    mt = [round(v['t'] * (f if unit else D['T'] / T_t), 3) for k, v in ms]; mg = [round(v['g'] * (gu if unit else D['G'] / G), 2) for k, v in ms]
    rt_, rg_ = round(D['T'] - sum(mt), 3), round(D['G'] - sum(mg), 2)
    assert rt_ >= 0 and rg_ >= 0, (rt_, rg_)
    mg_rows = ''.join('<div class="tr" data-a="9-09"><div style="flex:1.2">%s</div><div class="r" style="flex:1.1">%s</div><div class="r" style="flex:1.3">%s</div><div class="r" style="flex:.3">%s</div></div>' % (k, t3(mt[n]), n2(mg[n]), ch0) for n, (k, v) in enumerate(ms))
    mg_rows += '<div class="tr" data-a="9-09"><div style="flex:1.2">其余客户</div><div class="r" style="flex:1.1">%s</div><div class="r" style="flex:1.3">%s</div><div class="r" style="flex:.3">%s</div></div>' % (t3(rt_), n2(rg_), ch0)
    mg_rows += '<div class="tr tt"><div style="flex:1.2">合计</div><div class="r" style="flex:1.1">%s</div><div class="r" style="flex:1.3">%s</div><div class="r" style="flex:.3"></div></div>' % (t3(D['T']), n2(D['G']))
    mg_rows = '<div class="tbl"><div class="tr th"><div style="flex:1.2">业务经理</div><div class="r" style="flex:1.1">出库（吨）</div><div class="r" style="flex:1.3">毛利（元）</div><div class="r" style="flex:.3"></div></div>' + mg_rows + '</div>'
    mgr = '<div class="ub"><div class="hd">谁卖的%s</div>%s</div>' % ('<i>仅本单位客户</i>' if unit else '', mg_rows)
    hold_items = [('本单位在库（吨）' if unit else '在库（吨）', t3(round(INV_TOT * (U if unit else 1), 3)), '9-10'), ('在库货值（万元）', w3(INV_VT * (U if unit else 1)), '9-10'), ('库龄 30 天以上（吨）', t3(round(80.6 * (U if unit else 1), 3)), '9-10'), ('本单位出库（吨）', t3(D['T']), '9-11')]
    if not unit:
        hold_items.append(('预付额度占用（%）', p2(QUOTA_USED / QUOTA_ALL * 100), '9-11'))
    hold = '<div class="ub"><div class="hd">货和钱压在哪</div>' + ''.join('<div class="ur" data-a="%s"><span>%s</span><b>%s%s</b></div>' % (a, l, v, ch) for l, v, a in hold_items) + '</div>'
    bars = [34, 42, 33, 52, 48, 62, 54, 74]
    trd = '<div class="ub" data-a="9-12"><div class="hd">8 周走势<i>毛利%s</i></div><div class="tb">%s</div></div>' % (ch, ''.join('<em style="height:%dpx"></em>' % v for v in bars))
    if unit:
        stuck_items = [('暂估没转实际价（吨）', t3(round(EST * U, 3)), '9-13'), ('结算没核（批）', '1', '9-06'), ('等审批超 24 小时（单）', '1', '9-13'), ('卡在谁手里（处）', '2', '9-13')]
        assert round(EST * U, 3) <= D['T']
    else:
        stuck_items = [('暂估没转实际价（吨）', t3(EST), '9-13'), ('结算没核（批）', '3', '9-06'), ('等审批超 24 小时（单）', '3', '9-13'), ('卡在谁手里（处）', '4', '9-13')]
    stuck = '<div class="ub"><div class="hd">卡在哪</div>' + ''.join('<div class="ur" data-a="%s"><span>%s</span><b>%s%s</b></div>' % (a, l, v, ch) for l, v, a in stuck_items) + '</div>'
    loss = ''
    if not unit:
        loss = ('<div class="ub"><div class="hd">亏损风险</div><div class="ur" data-a="9-14"><span>逐单亏损（元）</span><b>%s%s</b></div><div class="ur" data-a="9-14"><span>风险规格（个）</span><b>2%s</b></div><div class="ur" data-a="9-14"><span>滞销（个）</span><b>2%s</b></div></div>'
                '<div class="ub"><div class="hd">待我确认</div><div class="ur" data-a="9-15"><span>出账稿待确认（单）</span><b>2<span class="act">去确认</span></b></div></div>') % (n2(LOSS_TOT), ch, ch, ch)
    rt_items = [('压价排行（家）', '2' if unit else '4'), ('客户毛利（家）', '3' if unit else '5'), ('毛利率（%）', p2(D['RATE'])), ('进销差（吨）', t3(round(1.72 * U, 3)) if unit else t3(1.72)), ('改单作废（笔）', '1' if unit else '4')]
    rt = '<div class="ub"><div class="hd">实时提醒</div>' + ''.join('<div class="ur" data-a="9-16"><span>%s</span><b>%s%s</b></div>' % (l, v, ch) for l, v in rt_items) + '</div>'
    # 顺序：结论、四格、变了什么、三件事、规格、谁卖的、货钱、走势、卡在哪、亏损＋待确认、实时提醒
    return stamp + concl + k4 + rows2 + chg + todo + spec + mgr + hold + trd + stuck + loss + rt
