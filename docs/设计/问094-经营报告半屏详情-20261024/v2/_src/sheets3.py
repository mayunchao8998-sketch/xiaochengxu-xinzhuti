# -*- coding: utf-8 -*-
# 问111-B：17 个半屏的讲解版式定义（顶：标题＋期间＋数格组；怎么来的：等式条＋单据芯片；AI 一句话＋图形；明细；主按钮）
from v3lib import *

CWD = {'本周': '上周', '上周': '上上周', '本月': '上月同期', '自选': '上一段'}
SSH = ['螺纹 Φ25', '螺纹 Φ20', '高线 Φ8', '盘螺 Φ10', '其他规格']   # 图内短标签

def fm3(x):
    return '{:,.3f}'.format(x)

def terms_eq(lhs_label, lhs_txt, lhs_cls, terms, f, **kw):
    """lhs ＝ 项 ± 项……；项为 (标签, 数值)。第一项带符号，其后按符号写 + / −。"""
    tk = [B(lhs_label, lhs_txt, lhs_cls), O('＝')]
    for k, (l, v) in enumerate(terms):
        if k == 0:
            tk.append(B(l, ('−' if v < 0 else '') + f(abs(v))))
        else:
            tk += [O('−' if v < 0 else '+'), B(l, f(abs(v)))]
    return EQ(*tk, **kw)

def fx_sentence(items):
    """items [(名, 值)] 三因子；一句话：最大者＋最大的反向项。"""
    t0 = max(items, key=lambda x: abs(x[1])); rest = [x for x in items if x is not t0]
    if t0[1] >= 0:
        negs = [x for x in rest if x[1] < 0]
        if negs:
            n = min(negs, key=lambda x: x[1]); return '%s贡献最大，%s拖累 %s' % (t0[0], n[0], n2(abs(n[1])))
        t1 = max(rest, key=lambda x: abs(x[1])); return '%s贡献最大，%s其次' % (t0[0], t1[0])
    pos = [x for x in rest if x[1] > 0]
    if pos:
        p = max(pos, key=lambda x: x[1]); return '%s拖累最大，%s拉回 %s' % (t0[0], p[0], n2(p[1]))
    t1 = max(rest, key=lambda x: abs(x[1])); return '%s拖累最大，%s其次' % (t0[0], t1[0])

def mkV(eq, ai, prog, chart, grid2=None):
    html, meta = chart
    return dict(eq=eq, ai=ai, prog=prog, chart_html=html, chart=meta, grid2=grid2)

def v01(D, per):
    cw = CWD[per]; d = round(D['G'] - D['GP'], 2)
    items = [('出库量', D['FXV']), ('卖价', D['FXP']), ('成本', D['FXC'])]
    t0 = max(items, key=lambda x: abs(x[1]))
    eq = [EQ(B('毛利', n2(D['G'])), O('＝'), B('销售额', n2(D['SALE'])), O('−'), B('FIFO 成本', n2(D['COST'])))]
    return mkV(eq, fx_sentence(items), '毛利比%s%s %s 元，主因%s' % (cw, '多' if d > 0 else '少', n2(abs(d)), t0[0]),
               chart_div(items, d, n2, '元'))

def v02(D, per):
    d = round(D['RATE'] - D['RATEP'], 2)
    up_ = round((D['G'] - D['GP']) / D['SALEP'] * 100, 2); dn_ = round(d - up_, 2)
    eq = [EQ(B('毛利率（%）', p2(D['RATE'])), O('＝'), B('毛利（元）', n2(D['G'])), O('÷'), B('销售额（元）', n2(D['SALE'])), factor=100.0, tol=0.0051, exact=False)]
    return mkV(eq, '毛利多了拉高，销售额变大摊薄 %s 点' % p2(abs(dn_)), '毛利率比%s%s %s 个点' % (CWD[per], '高' if d > 0 else '低', p2(abs(d))),
               chart_div([('毛利推高', up_), ('销售额摊薄', dn_)], d, p2, '个点'))

def v03(D, per):
    d = round(D['T'] - D['P'], 3)
    inc = [round(a['t'] - b['t'], 3) for a, b in zip(D['A'], D['B'])]
    k = max(range(5), key=lambda i: abs(inc[i]))
    eq = [terms_eq('出库（吨）', t3(D['T']), '', [(SSH[i], D['A'][i]['t']) for i in range(5)], t3, tol=0.0005)]
    ai = '%s 增 %s 吨，占增量 %s%%' % (SSH[k], t3(inc[k]), p2(inc[k] / d * 100))
    return mkV(eq, ai, '出库比%s%s %s 吨' % (CWD[per], '多' if d > 0 else '少', t3(abs(d))),
               chart_div([(SSH[i], inc[i]) for i in range(5)], d, t3, '吨'))

def v04(D, per):
    d = D['SALE'] - D['SALEP']
    avg, avgp = D['SALE'] / D['T'], D['SALEP'] / D['P']
    vol = round((D['T'] - D['P']) * avgp, 2)
    vol_w = round(vol / 1e4, 3); d_w = round(d / 1e4, 3); prc_w = round(d_w - vol_w, 3)
    eq = [EQ(B('销售额（万元）', w3(D['SALE'])), O('＝'), B('出库（吨）', t3(D['T'])), O('×'), B('销售均价（元每吨）', n2(avg)), factor=1e-4, tol=0.0009, exact=False)]
    if abs(vol_w) >= abs(prc_w):
        ai = '出库量贡献最大，均价每吨%s %s 元' % ('高' if avg > avgp else '低', n2(abs(avg - avgp)))
    else:
        ai = '均价贡献最大，出库量%s %s 吨' % ('增' if D['T'] > D['P'] else '减', t3(abs(D['T'] - D['P'])))
    return mkV(eq, ai, '销售额比%s%s %s 万元' % (CWD[per], '多' if d > 0 else '少', w3(abs(d))),
               chart_div([('出库量', vol_w), ('均价', prc_w)], d_w, fm3, '万元'))

def v05(D, per):
    cw = CWD[per]; d = round(D['G'] - D['GP'], 2)
    items = [('出库量', D['FXV']), ('卖价', D['FXP']), ('成本', D['FXC'])]
    t0 = max(items, key=lambda x: abs(x[1]))
    spec = [round(sum(x), 2) for x in D['FX']]
    bi = max(range(5), key=lambda i: abs(spec[i]))
    eq = [terms_eq('差（元）', ('+' if d > 0 else '') + n2(d), 'up' if d > 0 else 'dn', items, n2)]
    return mkV(eq, '%s是主因，%s 贡献最大' % (t0[0], SSH[bi]) if t0[1] >= 0 else '%s拖累最大，%s 变化最大' % (t0[0], SSH[bi]),
               '毛利比%s%s %s 元，主因%s' % (cw, '多' if d > 0 else '少', n2(abs(d)), t0[0]),
               chart_div([(SSH[i], spec[i]) for i in range(5)], d, n2, '元'))

def v06():
    eq = [EQ(B('待核（吨）', t3(PEND)), O('＝'), B('0171 过磅', t3(5.2)), O('+'), B('0179 运费', t3(4.1)), O('+'), B('0186 发票', t3(3.3)), tol=0.0005),
          EQ(B('最大波动（元）', n2(PEND * 30)), O('＝'), B('待核（吨）', t3(PEND)), O('×'), B('每吨差（元）', n2(30.0)), tol=0.005)]
    segs = [('过磅未核', 5.2, p2(5.2 / PEND * 100) + '%'), ('运费未核', 4.1, p2(4.1 / PEND * 100) + '%'), ('发票未核', 3.3, p2(3.3 / PEND * 100) + '%')]
    return mkV(eq, '运费那一单压了 4 天，先核它', '3 单待核，最久 4 天',
               chart_stack(segs), [('暂估出库（吨）', t3(42.0)), ('暂估在库（吨）', t3(EST))])

def v07():
    mx = max(range(5), key=lambda i: abs(BE_DIFF[i]))
    td = round(FUND / RATE_DAY, 1)
    eq = [EQ(B('保本价毛利（元）', n2(BE_G)), O('＝'), B('FIFO 毛利（元）', n2(G)), O('−'), B('资金成本（元）', n2(FUND))),
          EQ(B('资金成本（元）', n2(FUND)), O('＝'), B('库龄吨天', '{:,.1f}'.format(td)), O('×'), B('日费率（元每吨天）', n2(RATE_DAY)), tol=0.0226, exact=False)]
    return mkV(eq, '全是资金成本，%s 最多' % SSH[mx], '两本账只差资金成本 %s 元' % n2(FUND),
               chart_div([(SSH[i], BE_DIFF[i]) for i in range(5)], BE_TOT, n2, '元'))

def v08(D, per, i):
    a, b = D['A'][i], D['B'][i]; d = round(a['gross'] - b['gross'], 2); fx = D['FX'][i]
    items = [('出库量', fx[0]), ('卖价', fx[1]), ('成本', fx[2])]
    eq = [EQ(B('毛利（元）', n2(a['gross'])), O('＝'), B('出库（吨）', t3(a['t'])), O('×'), O('（'), B('销售价', n2(a['s'])), O('−'), B('成本价', n2(a['c'])), O('）'))]
    t0 = max(items, key=lambda x: abs(x[1]))
    return mkV(eq, fx_sentence(items), '%s 毛利比%s%s %s 元' % (SN[i], CWD[per], '多' if d > 0 else '少', n2(abs(d))),
               chart_div(items, d, n2, '元'))

def v09():
    k = '张建国'; m = MGR[k]
    pergt = m['g'] / m['t']; allgt = G / T_t
    diff = round(round(pergt, 2) - round(allgt, 2), 2)
    eq = [EQ(B('出库（吨）', t3(m['t'])), O('＝'), B(m['cs'][0][0], t3(m['cs'][0][1])), O('+'), B(m['cs'][1][0], t3(m['cs'][1][1])), tol=0.0005)]
    s = '单吨毛利%s全体 %s 元' % ('高于' if diff > 0 else '低于', n2(abs(diff)))
    return mkV(eq, s, s, chart_hbar([(k, round(pergt, 2)), ('全体', round(allgt, 2)), ('差', abs(diff))], n2, unit='元'))

def v10():
    eq = [terms_eq('在库（吨）', t3(INV_TOT), '', [(SSH[i], INV_T[i]) for i in range(5)], t3, tol=0.0005)]
    segs = [(SSH[i], INV_T[i], p2(INV_T[i] / INV_TOT * 100) + '%') for i in range(5)]
    return mkV(eq, '库龄 30 天以上 %s 吨要先处理' % t3(80.6), '审批中 %s 吨，批完才核减' % t3(APPROVING),
               chart_stack(segs), [('在库货值（万元，FIFO）', w3(INV_VT)), ('库龄 30 天以上（吨）', t3(80.6)), ('审批中（吨）', t3(APPROVING))])

def v11():
    used_ = INV_VT + PREPAID - QUOTA_USED
    room80 = QUOTA_ALL * 0.8 - QUOTA_USED
    eq = [EQ(B('占用（元）', n2(QUOTA_USED)), O('＝'), B('在库货值', n2(INV_VT)), O('+'), B('在途预付', n2(PREPAID)), O('−'), B('已扣出库', n2(used_)))]
    rows = [('本期', QUOTA_USED / QUOTA_ALL, p2(QUOTA_USED / QUOTA_ALL * 100) + '%'), ('比较期', QUOTA_PREV / QUOTA_ALL, p2(QUOTA_PREV / QUOTA_ALL * 100) + '%')]
    return mkV(eq, '按现价再补 %s 吨到八成线' % t3(room80 / 4150), '占用率 %s%%，再补 %s 吨到八成' % (p2(QUOTA_USED / QUOTA_ALL * 100), t3(room80 / 4150)),
               chart_prog(rows, 0.8, '八成线'), [('剩余额度（元）', n2(QUOTA_ALL - QUOTA_USED)), ('到八成可补（吨）', t3(room80 / 4150))])

def v12():
    eq = [EQ(B('8 周均值（元）', n2(W_AVG)), O('＝'), B('8 周毛利之和（元）', n2(sum(W_G))), O('÷'), B('周数', '8'), tol=0.0051, exact=False)]
    assert G == max(W_G)
    gp = (G - W_AVG) / W_AVG * 100
    t = top3(D0)
    return mkV(eq, '本周毛利 8 周最高，主因%s' % t[0][0], '本周高于 8 周均值 %s%%' % p2(gp),
               chart_mini(W_G, W_LAB, W_AVG, n2(G)), [('高于均值（元）', sgn(G - W_AVG, n2), 'up'), ('高于均值（%）', sgn(gp, p2), 'up')])

def v13():
    tot = 138.000 + 36.400 + 12.600
    eq = [EQ(B('卡住合计（吨）', t3(tot)), O('＝'), B('暂估', t3(138.0)), O('+'), B('等审批', t3(36.4)), O('+'), B('结算没核', t3(12.6)), tol=0.0005)]
    segs = [('暂估没转实际价', 138.0, p2(138.0 / tot * 100) + '%'), ('等审批', 36.4, p2(36.4 / tot * 100) + '%'), ('结算没核', 12.6, p2(12.6 / tot * 100) + '%')]
    return mkV(eq, '物采暂估压 216 小时，先催它', '物采暂估占 %s%%，先催它' % p2(138.0 / tot * 100),
               chart_stack(segs), [('物采暂估最久（小时）', '216'), ('占卡住合计（%）', p2(138.0 / tot * 100))])

def v14():
    pm_loss = RB_LOSS / RB_T
    eq = [terms_eq('逐单亏损（元）', n2(LOSS_TOT), 'dn', [('0176', LOSS[0][3]), ('0191', LOSS[1][3]), ('0158', LOSS[2][3])], n2)]
    return mkV(eq, '螺纹 Φ32 压库，再出预计亏 %s' % n2(RB_LOSS), '逐单亏损 %s 元，须领导确认' % n2(LOSS_TOT),
               chart_div([('0176', LOSS[0][3]), ('0191', LOSS[1][3]), ('0158', LOSS[2][3])], LOSS_TOT, n2, '元'),
               [('单吨亏（元）', '−' + n2(pm_loss), 'dn'), ('在库（吨）', t3(RB_T)), ('再出预计亏（元）', '−' + n2(RB_LOSS), 'dn')])

def v15():
    pend = LOSS_PEND; mx = LOSS[0]
    eq = [terms_eq('合计（元）', n2(LOSS_TOT), 'dn', [('0176 待确认', LOSS[0][3]), ('0191 待确认', LOSS[1][3]), ('0158 已确认', LOSS[2][3])], n2)]
    rows = [('待确认', pend / LOSS_TOT, p2(pend / LOSS_TOT * 100) + '%'), ('已确认', LOSS[2][3] / LOSS_TOT, p2(LOSS[2][3] / LOSS_TOT * 100) + '%')]
    return mkV(eq, '0176 一单占待确认 %s%%，先确认它' % p2(mx[3] / pend * 100), '2 单待确认，最大一单占 %s%%' % p2(mx[3] / pend * 100),
               chart_prog(rows, None, ''), [('待确认（单）', '2'), ('最大一单（元）', n2(mx[3]), 'dn'), ('占待确认（%）', p2(mx[3] / pend * 100))])

def v16():
    ring = round(30 * 118.7 + 15 * 196.3 + 10 * 238.4, 2)
    eq = [EQ(B('进销差（吨）', t3(1.72)), O('＝'), B('进', t3(40.0)), O('−'), B('销', t3(38.28)), tol=0.0005)]
    return mkV(eq, '长治盛和让价最多，每吨 30.00 元', '让价合计 %s 元，作废 4 笔' % n2(ring),
               chart_hbar([('长治盛和', 30.0), ('临汾远通', 15.0), ('太原兴业', 10.0), ('晋中鑫达', 0.0)], n2, unit='元每吨'),
               [('让价合计（元）', n2(ring)), ('作废（吨）', t3(13.5))])

def v17():
    eq = [EQ(B('补货（吨）', t3(61.3)), O('＝'), B('安全库存（吨）', t3(INV_TOT - APPROVING + 61.3)), O('−'), B('批完预计在库（吨）', t3(INV_TOT - APPROVING)), tol=0.0005)]
    return mkV(eq, '先确认 2 单亏损，再处理压库 %s 吨' % t3(80.6), '先确认 2 单亏损，再压库、补货',
               chart_prog([('近 7 周命中', 4 / 7.0, '4 / 7 周')], None, '', labw=72), [('待确认（元）', n2(LOSS_PEND), 'dn'), ('压库占用（元每天）', n2(80.6 * RATE_DAY))])

def spec_for(sid, D=None, per='本周', i=0):
    S, V = _spec_for(sid, D, per, i)
    S['title'] = S['title'].replace(' · ', ' ')
    return S, V

def _spec_for(sid, D=None, per='本周', i=0):
    D = D or D0
    if sid == '9-01': return S01(D, per), v01(D, per)
    if sid == '9-02': return S02(D, per), v02(D, per)
    if sid == '9-03': return S03(D, per), v03(D, per)
    if sid == '9-04': return S04(D, per), v04(D, per)
    if sid == '9-05': return S05(D, per), v05(D, per)
    if sid == '9-06': return S06(), v06()
    if sid == '9-07': return S07(), v07()
    if sid == '9-08': return S08(D, i), v08(D, per, i)
    if sid == '9-09': return S09(), v09()
    if sid == '9-10': return S10(), v10()
    if sid == '9-11': return S11(), v11()
    if sid == '9-12': return S12(), v12()
    if sid == '9-13': return S13(), v13()
    if sid == '9-14': return S14(), v14()
    if sid == '9-15': return S15(), v15()
    if sid == '9-16': return S16(), v16()
    if sid == '9-17': return S17(), v17()
    raise KeyError(sid)

IDS = ['9-%02d' % k for k in range(1, 18)]
def all_specs():
    return [spec_for(s) for s in IDS]
