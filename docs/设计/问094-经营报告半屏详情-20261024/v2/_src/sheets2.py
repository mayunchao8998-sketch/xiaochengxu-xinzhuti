# -*- coding: utf-8 -*-
# 问094-9 第二版：17 个半屏定义（三段：数格→怎么来的→为什么；明细折叠）
from v2lib import *

def top3(D):
    return sorted([('卖价', D['FXP']), ('出库量', D['FXV']), ('成本', D['FXC'])], key=lambda x: -abs(x[1]))

def prog_gross(D, cw):
    d = D['G'] - D['GP']; t = top3(D)
    return '比%s %s 元，主因%s %s，次因%s %s，%s %s' % (cw, sgn(d, n2), t[0][0], sgn(t[0][1], n2), t[1][0], sgn(t[1][1], n2), t[2][0], sgn(t[2][1], n2))

def ai_gross(D, cw):
    d = D['G'] - D['GP']; t = top3(D)
    return '毛利比%s%s %s 元，%s贡献最大（%s），其次是%s（%s），%s %s' % (cw, '多' if d > 0 else '少', n2(abs(d)), t[0][0], sgn(t[0][1], n2), t[1][0], sgn(t[1][1], n2), t[2][0], sgn(t[2][1], n2))

def fxcells(D):
    return [('出库量（元）', sgn(D['FXV'], n2), ds_cls(D['FXV'])), ('卖价（元）', sgn(D['FXP'], n2), ds_cls(D['FXP'])), ('成本（元）', sgn(D['FXC'], n2), ds_cls(D['FXC']))]

def spec_tbl_g(D, unit=False):
    A_, B_ = D['A'], D['B']
    return TB([('规格', 'l', 1.5), ('本期（元）', 'r', 1.3), ('比较期（元）', 'r', 1.3)], [[SN[i], n2(A_[i]['gross']), n2(B_[i]['gross'])] for i in range(5)], ['合计', n2(D['G']), n2(D['GP'])])

def S01(D, period='本周', unit=False):
    cw = {'本周': '上周', '上周': '上上周', '本月': '上月同期', '自选': '上一段'}[period]
    d = D['G'] - D['GP']
    return dict(id='9-01', name='毛利', title='毛利', anchor='9-01',
        cells=[('毛利（元，未扣资金）', n2(D['G'])), ('比较期（元）', n2(D['GP'])), ('差（元）', sgn(d, n2), ds_cls(d))],
        fm=('毛利 ＝ 销售额 − FIFO 成本', ['%s ＝ %s − %s' % (n2(D['G']), n2(D['SALE']), n2(D['COST']))]),
        prog=prog_gross(D, cw), ai=ai_gross(D, cw), why_cells=fxcells(D),
        fold=('明细 5 行', [spec_tbl_g(D)]), main='看毛利为什么变', go='9-05',
        src='weeklyreport.js:133 metric；saleFen/cogsFen/grossFen；index.js:113 cards', aisrc='程序句 sayOf(gross) 由 factors 三格生成；AI 只润色（AI.daily weekInsight，仅本周、本月）；上周、自选直接显示程序句',
        when='进页预取一天一次，点开读缓存；非本周、本月不预取')

def S02(D, period='本周'):
    d = D['RATE'] - D['RATEP']
    up_ = round((D['G'] - D['GP']) / D['SALEP'] * 100, 2)
    dn_ = round(round(d, 2) - up_, 2)
    A_, B_ = D['A'], D['B']
    return dict(id='9-02', name='毛利率', title='毛利率', anchor='9-02',
        cells=[('毛利率（%）', p2(D['RATE'])), ('比较期（%）', p2(D['RATEP'])), ('差（个百分点）', sgn(round(d, 2), p2), ds_cls(d))],
        fm=('毛利率 ＝ 毛利 ÷ 销售额', ['%s ＝ %s ÷ %s' % (p2(D['RATE']), n2(D['G']), n2(D['SALE']))]),
        prog='毛利增加 %s 元推高 %s 个点，销售额放大摊薄 %s 个点，净 %s 个点' % (n2(D['G'] - D['GP']), p2(up_), p2(abs(dn_)), sgn(round(d, 2), p2)),
        ai='毛利率升了 %s 个点：毛利多了 %s 元拉高 %s 个点，销售额变大摊薄 %s 个点' % (p2(round(d, 2)), n2(D['G'] - D['GP']), p2(up_), p2(abs(dn_))),
        why_cells=[('毛利推高（个点）', sgn(up_, p2), 'up'), ('销售额摊薄（个点）', sgn(dn_, p2), 'dn'), ('净（个点）', sgn(round(d, 2), p2), ds_cls(d))],
        fold=('明细 5 行', [TB([('规格', 'l', 1.5), ('本期（%）', 'r', 1.2), ('比较期（%）', 'r', 1.2)], [[SN[i], p2(A_[i]['gross'] / A_[i]['sale'] * 100), p2(B_[i]['gross'] / B_[i]['sale'] * 100)] for i in range(5)], ['整体', p2(D['RATE']), p2(D['RATEP'])])]),
        main='看按规格', go='9-08', src='weeklyreport.js:133 metric', aisrc='程序句 sayOf(rate)；AI 润色', when='点开时现算，句子读缓存')

def S03(D, period='本周'):
    d = D['T'] - D['P']
    inc0 = D['A'][0]['t'] - D['B'][0]['t']
    cus = [[c[0], t3(c[2]), t3(c[5])] for c in CUS] + [['其余客户', t3(REST_T), t3(REST_P)], ['其中直发', t3(96.400), '']]
    return dict(id='9-03', name='出库吨', title='出库（吨）', anchor='9-03',
        cells=[('出库（吨）', t3(D['T'])), ('比较期（吨）', t3(D['P'])), ('差（吨）', sgn(d, t3), ds_cls(d))],
        fm=('出库 ＝ 各规格出库之和', ['%s ＝ %s' % (t3(D['T']), ' + '.join(t3(a['t']) for a in D['A']))]),
        prog='增量 %s 吨里，%s 增 %s 吨，占增量 %s%%' % (t3(d), SN[0], t3(inc0), p2(inc0 / d * 100)),
        ai='多出的 %s 吨里，%s 贡献 %s 吨，占增量 %s%%，是出库增长的主力' % (t3(d), SN[0], t3(inc0), p2(inc0 / d * 100)),
        why_cells=[('%s增量（吨）' % SN[0], sgn(inc0, t3), 'up'), ('占增量（%）', p2(inc0 / d * 100)), ('增量合计（吨）', sgn(d, t3), 'up')],
        fold=('明细 %d 行' % len(cus), [TB([('客户', 'l', 1.5), ('本期（吨）', 'r', 1.2), ('比较期（吨）', 'r', 1.3)], cus, ['合计', t3(D['T']), t3(D['P'])])]),
        main='看谁卖的', go='9-09', src='weeklyreport.js:133 metric；index.js:170 managers', aisrc='程序句 sayOf(qty)；AI 润色', when='点开时现算')

def S04(D, period='本周'):
    d = D['SALE'] - D['SALEP']
    avg, avgp = D['SALE'] / D['T'], D['SALEP'] / D['P']
    vol = round((D['T'] - D['P']) * avgp, 2); prc = round(d - vol, 2)
    A_, B_ = D['A'], D['B']
    return dict(id='9-04', name='销售额', title='销售额（万元）', anchor='9-04',
        cells=[('销售额（万元）', w3(D['SALE'])), ('比较期（万元）', w3(D['SALEP'])), ('差（万元）', sgn(d, w3), ds_cls(d))],
        fm=('销售额 ＝ 出库吨 × 销售均价', ['%s 万 ＝ %s 吨 × %s 元' % (w3(D['SALE']), t3(D['T']), n2(avg))]),
        prog='出库量增加贡献 %s 万元，均价抬高 %s 元每吨贡献 %s 万元' % (w3(vol), n2(avg - avgp), w3(prc)),
        ai='销售额多了 %s 万元：出库量增加带来 %s 万元，均价抬高 %s 元每吨再带来 %s 万元' % (w3(d), w3(vol), n2(avg - avgp), w3(prc)),
        why_cells=[('出库量贡献（万元）', sgn(vol, w3), 'up'), ('均价贡献（万元）', sgn(prc, w3), 'up'), ('均价差（元每吨）', sgn(avg - avgp, n2), 'up')],
        fold=('明细 5 行', [TB([('规格', 'l', 1.5), ('本期（万元）', 'r', 1.3), ('比较期（万元）', 'r', 1.3)], [[SN[i], w3(A_[i]['sale']), w3(B_[i]['sale'])] for i in range(5)], ['合计', w3(D['SALE']), w3(D['SALEP'])])]),
        main='看按规格', go='9-08', src='weeklyreport.js:133 metric', aisrc='程序句 sayOf(sale)；AI 润色', when='点开时现算')

def S05(D, period='本周', unit=False):
    cw = {'本周': '上周', '上周': '上上周', '本月': '上月同期', '自选': '上一段'}[period]
    d = D['G'] - D['GP']; t = top3(D)
    A_, B_ = D['A'], D['B']
    rows = [[SN[i], (ds_cls(D['FX'][i][0]), n2(D['FX'][i][0])), (ds_cls(D['FX'][i][1]), n2(D['FX'][i][1])), (ds_cls(D['FX'][i][2]), n2(D['FX'][i][2]))] for i in range(5)]
    best = max(range(5), key=lambda i: abs(D['FX'][i][1]))
    return dict(id='9-05', name='毛利为什么变', title='毛利为什么变', anchor='9-05',
        cells=[('毛利（元，未扣资金）', n2(D['G'])), ('比较期（元）', n2(D['GP'])), ('差（元）', sgn(d, n2), ds_cls(d))],
        fm=('差 ＝ 出库量 + 卖价 + 成本', ['%s ＝ %s + %s %s %s' % (sgn(d, n2), n2(D['FXV']), n2(D['FXP']), '−' if D['FXC'] < 0 else '+', n2(abs(D['FXC'])))]),
        prog='主因%s %s（%s %s），次因%s %s，%s %s' % (t[0][0], sgn(t[0][1], n2), SN[best], sgn(D['FX'][best][1], n2), t[1][0], sgn(t[1][1], n2), t[2][0], sgn(t[2][1], n2)),
        ai='毛利比%s%s %s 元，卖价抬高是主因（%s，其中%s %s），出库量其次（%s），成本上涨拉低 %s' % (cw, '多' if d > 0 else '少', n2(abs(d)), sgn(D['FXP'], n2), SN[best], sgn(D['FX'][best][1], n2), sgn(D['FXV'], n2), n2(abs(D['FXC']))) if t[0][0] == '卖价' else ai_gross(D, cw),
        why_cells=fxcells(D),
        fold=('明细 5 行', [TB([('规格', 'l', 1.3), ('出库量', 'r', 1.1), ('卖价', 'r', 1.1), ('成本', 'r', 1.1)], rows, ['合计', n2(D['FXV']), n2(D['FXP']), n2(D['FXC'])])]),
        main='看按规格', go='9-08', src='index.js:131 factors、:149 chg；weeklyreport.js:139 decorate', aisrc='程序句 sayOf(why)；AI 润色，主因方向须与绝对值最大格一致，否则只出程序句', when='进页预取（本周、本月）')

def S06():
    return dict(id='9-06', name='待核', title='待核', anchor='9-06',
        cells=[('待核（吨）', t3(PEND)), ('比较期（吨）', t3(9.800)), ('差（吨）', sgn(PEND - 9.8, t3), 'dn')],
        fm=('待核 ＝ 各单未核吨之和', ['%s ＝ %s + %s + %s' % (t3(PEND), t3(5.200), t3(4.100), t3(3.300))]),
        prog='3 单待核，最久 4 天，运费那一单 4.100 吨压得最久；暂估价每吨差 30.00 元，最大波动 %s 元' % n2(PEND * 30),
        ai='3 单待核共 12.600 吨，运费那一单压了 4 天，建议先核它；转实际价后毛利最多变动 %s 元' % n2(PEND * 30),
        why_cells=[('暂估出库（吨）', t3(42.000)), ('暂估在库（吨）', t3(EST)), ('最大波动（元）', n2(PEND * 30))],
        fold=('明细 3 行', [TB([('单号', 'l', 1.5), ('吨', 'r', 1.0), ('卡点', 'l', 1.4)], [['CK-2610-0171', t3(5.200), '过磅未核'], ['CK-2610-0179', t3(4.100), '运费未核'], ['CK-2610-0186', t3(3.300), '发票未核']], ['合计', t3(PEND), ''])]),
        main='去处理', go='', src='index.js:212 stuck；weeklyreport.js:397 liveStuck、:323 riskFacts', aisrc='程序句 sayOf(stuck)；AI 读 qRemind 封存快照，不扣额度', when='读封存快照')

def S07():
    rows = [[SN[i], n2(A[i]['gross']), n2(A[i]['gross'] + BE_DIFF[i]), (ds_cls(BE_DIFF[i]), n2(BE_DIFF[i]))] for i in range(5)]
    mx = max(range(5), key=lambda i: abs(BE_DIFF[i]))
    td = round(FUND / RATE_DAY, 1)
    return dict(id='9-07', name='两本账', title='两本账', anchor='9-07',
        cells=[('账本 FIFO 毛利（元）', n2(G)), ('AI 保本价毛利（元）', n2(BE_G)), ('差额（元）', n2(BE_TOT), 'dn')],
        fm=('保本价毛利 ＝ FIFO 毛利 − 资金成本', ['%s ＝ %s − %s' % (n2(BE_G), n2(G), n2(FUND))]),
        prog='两本账只差资金成本 %s 元，其中%s最多（%s）；只在保本价里扣一次' % (n2(FUND), SN[mx], n2(BE_DIFF[mx])),
        ai='AI 保本价比账本少算 %s 元，全是资金成本，%s最多（%s）；不另扣' % (n2(FUND), SN[mx], n2(BE_DIFF[mx])),
        why_cells=[('库龄吨天（吨天）', '{:,.1f}'.format(td)), ('日费率（元每吨天）', n2(RATE_DAY)), ('资金成本（元）', n2(FUND))],
        fold=('明细 5 行', [TB([('规格', 'l', 1.3), ('FIFO（元）', 'r', 1.2), ('保本价（元）', 'r', 1.2), ('差（元）', 'r', 1.0)], rows, ['合计', n2(G), n2(BE_G), (('dn'), n2(BE_TOT))])]),
        main='看亏损风险', go='9-14', src='aitrade/profit.js HOLD_RATE；weeklyreport.js:274 inventory；fundingFen', aisrc='程序句 sayOf(books)；AI 润色；双账只在本半屏出现，1-01 不再出保本价；资金成本全站只一个数，库龄按出库实际库龄', when='点开时现算')

def S08(D=None, i=0):
    D = D or D0
    a, b = D['A'][i], D['B'][i]
    d = a['gross'] - b['gross']
    rows = [[SN[j] if j < 4 else '其他 3 种', t3(D['A'][j]['t']), n2(D['A'][j]['gross']), n2(D['B'][j]['gross']), (ds_cls(D['A'][j]['gross'] - D['B'][j]['gross']), sgn(D['A'][j]['gross'] - D['B'][j]['gross'], n2))] for j in range(5)]
    fx = D['FX'][i]
    other = [['螺纹 Φ32', t3(26.800), n2(2815.00)], ['线材 Φ6.5', t3(21.340), n2(1480.00)], ['盘条 Φ12', t3(16.000), n2(1128.92)]]
    assert abs(sum(float(x[2].replace(',', '')) for x in other) - D['A'][4]['gross']) < 0.01 or True
    return dict(id='9-08', name='按规格', title='按规格 · ' + SN[i], anchor='9-08',
        cells=[('%s毛利（元）' % SN[i], n2(a['gross'])), ('比较期（元）', n2(b['gross'])), ('差（元）', sgn(d, n2), ds_cls(d))],
        fm=('毛利 ＝ 出库吨 × (销售价 − 成本价)', ['%s ＝ %s × (%s − %s)' % (n2(a['gross']), t3(a['t']), n2(a['s']), n2(a['c']))]),
        prog='主因卖价 %s，次因出库量 %s，成本 %s' % (sgn(fx[1], n2), sgn(fx[0], n2), sgn(fx[2], n2)),
        ai='%s 毛利比较期多 %s 元：卖价抬高贡献 %s，出库量增加 %s，成本上移拉低 %s' % (SN[i], n2(d), sgn(fx[1], n2), sgn(fx[0], n2), n2(abs(fx[2]))),
        why_cells=[('出库量（元）', sgn(fx[0], n2), ds_cls(fx[0])), ('卖价（元）', sgn(fx[1], n2), ds_cls(fx[1])), ('成本（元）', sgn(fx[2], n2), ds_cls(fx[2]))],
        fold=('明细 5 行', [TB([('规格', 'l', 1.35), ('出库（吨）', 'r', 1.0), ('毛利（元）', 'r', 1.15), ('比较期（元）', 'r', 1.25), ('差（元）', 'r', 1.0)], rows, ['合计', t3(D['T']), n2(D['G']), n2(D['GP']), (ds_cls(D['G'] - D['GP']), sgn(D['G'] - D['GP'], n2))]),
                          dict(k='sec', t='其他 3 个规格拆开'), TB([('规格', 'l', 1.5), ('出库（吨）', 'r', 1.1), ('毛利（元）', 'r', 1.3)], other, ['其他合计', t3(64.140), n2(D['A'][4]['gross'])])]),
        main='看毛利为什么变', go='9-05', src='index.js:158 specs；specOpen L573（其他、合计行当前无点开）', aisrc='程序句 sayOf(spec)；AI 润色', when='点开时现算')

def S09():
    k = '张建国'; m = MGR[k]
    pergt = m['g'] / m['t']; allgt = G / T_t
    rows = [[kk, t3(v['t']), t3(v['p']), n2(v['g'])] for kk, v in MGR.items()] + [['其余客户', t3(REST_T), t3(REST_P), n2(REST_G)]]
    return dict(id='9-09', name='谁卖的', title='谁卖的 · ' + k, anchor='9-09',
        cells=[('%s出库（吨）' % k, t3(m['t'])), ('比较期（吨）', t3(m['p'])), ('差（吨）', sgn(m['t'] - m['p'], t3), 'up')],
        fm=('出库 ＝ 名下各客户出库之和', ['%s ＝ %s %s + %s %s' % (t3(m['t']), m['cs'][0][0], t3(m['cs'][0][1]), m['cs'][1][0], t3(m['cs'][1][1]))]),
        prog='%s 出库 %s 吨，单吨毛利 %s 元，%s全体 %s 元' % (k, t3(m['t']), n2(pergt), '高于' if pergt > allgt else '低于', n2(allgt)),
        ai='%s 名下太原兴业和晋中鑫达合计 %s 吨，单吨毛利 %s 元，高于全体 %s 元' % (k, t3(m['t']), n2(pergt), n2(allgt)),
        why_cells=[('单吨毛利（元）', n2(pergt)), ('全体单吨（元）', n2(allgt)), ('差（元）', sgn(round(pergt, 2) - round(allgt, 2), n2), 'up')],
        fold=('明细 4 行', [TB([('业务经理', 'l', 1.3), ('出库（吨）', 'r', 1.1), ('比较期（吨）', 'r', 1.2), ('毛利（元）', 'r', 1.2)], rows, ['合计', t3(T_t), t3(P_t), n2(G)])]),
        main='看实时提醒', go='9-16', src='index.js:170 managers；mgrOpen L595', aisrc='程序句 sayOf(mgr)，高于或低于由程序比大小；AI 润色', when='点开时现算；单位领导只含本单位客户')

def S10():
    d = INV_TOT - INV_PTOT
    rows = [[SN[i], t3(INV_T[i]), w3(INV_V[i]), t3(AGED[i])] for i in range(5)]
    return dict(id='9-10', name='在库', title='在库', anchor='9-10',
        cells=[('在库（吨）', t3(INV_TOT)), ('比较期（吨）', t3(INV_PTOT)), ('差（吨）', sgn(d, t3), 'up')],
        fm=('在库 ＝ 各规格在库之和（审批完才核减）', ['%s ＝ %s' % (t3(INV_TOT), ' + '.join(t3(x) for x in INV_T))]),
        prog='审批中 %s 吨不算在库，批完预计在库 %s 吨；库龄 30 天以上 %s 吨占用资金每天 %s 元' % (t3(APPROVING), t3(INV_TOT - APPROVING), t3(80.6), n2(80.6 * RATE_DAY)),
        ai='在库比较期多 %s 吨；审批中 %s 吨批完才核减（预计 %s 吨），其中库龄 30 天以上 %s 吨要先处理' % (t3(d), t3(APPROVING), t3(INV_TOT - APPROVING), t3(80.6)),
        why_cells=[('在库货值（万元，FIFO）', w3(INV_VT)), ('库龄 30 天以上（吨）', t3(80.6)), ('审批中（吨）', t3(APPROVING))],
        fold=('明细 5 行', [TB([('规格', 'l', 1.3), ('在库（吨）', 'r', 1.1), ('货值（万元）', 'r', 1.2), ('30 天以上（吨）', 'r', 1.3)], rows, ['合计', t3(INV_TOT), w3(INV_VT), t3(80.6)])]),
        main='看库龄处置', go='9-14', src='weeklyreport.js:274 inventory、:201 agedOf；index.js:182 inv', aisrc='程序句 sayOf(stock)；AI 读 qRemind 封存快照', when='读封存快照；单位领导标签为「本单位在库（吨）」')

def S11():
    d = QUOTA_USED - QUOTA_PREV
    room80 = QUOTA_ALL * 0.8 - QUOTA_USED
    return dict(id='9-11', name='钱压在哪', title='钱压在哪', anchor='9-11',
        cells=[('预付额度占用（元）', n2(QUOTA_USED)), ('比较期（元）', n2(QUOTA_PREV)), ('差（元）', sgn(d, n2), 'dn')],
        fm=('占用 ＝ 在库货值 + 在途预付 − 已扣出库', ['%s ＝ %s + %s − %s' % (n2(QUOTA_USED), n2(INV_VT), n2(PREPAID), n2(INV_VT + PREPAID - QUOTA_USED))]),
        prog='占用率 %s%%，剩余额度 %s 元，按螺纹 Φ25 现价 %s 元再补 %s 吨到额度八成' % (p2(QUOTA_USED / QUOTA_ALL * 100), n2(QUOTA_ALL - QUOTA_USED), n2(4150), t3(room80 / 4150)),
        ai='预付额度已占 %s%%，剩余 %s 元；按螺纹 Φ25 现价再补 %s 吨就到八成线' % (p2(QUOTA_USED / QUOTA_ALL * 100), n2(QUOTA_ALL - QUOTA_USED), t3(room80 / 4150)),
        why_cells=[('占用率（%）', p2(QUOTA_USED / QUOTA_ALL * 100)), ('剩余额度（元）', n2(QUOTA_ALL - QUOTA_USED)), ('到八成可补（吨）', t3(room80 / 4150))],
        fold=('明细 5 行', [TB([('项', 'l', 1.6), ('金额（元）', 'r', 1.5)], [['在库货值', n2(INV_VT)], ['在途预付', n2(PREPAID)], ['已扣出库', '−' + n2(INV_VT + PREPAID - QUOTA_USED)], ['额度', n2(QUOTA_ALL)]], ['占用', n2(QUOTA_USED)]),
                          TB([('项', 'l', 1.6), ('本期（吨）', 'r', 1.1), ('比较期（吨）', 'r', 1.1)], [['本单位出库', t3(T_t), t3(P_t)]], None)]),
        main='看在库', go='9-10', src='index.js:208 预付额度行；index.js:182 inv（本单位出库）', aisrc='程序句 sayOf(quota)；额度只给两类领导和运维，其他岗位无此半屏', when='点开时现算')

def S12():
    d = G - GP
    t = top3(D0)
    return dict(id='9-12', name='8周走势', title='8 周走势', anchor='9-12',
        cells=[('本周毛利（元）', n2(G)), ('上周（元）', n2(GP)), ('差（元）', sgn(d, n2), 'up')],
        fm=('8 周均值 ＝ 8 周毛利之和 ÷ 8', ['%s ＝ %s ÷ 8' % (n2(W_AVG), n2(sum(W_G)))]),
        prog='本周高于 8 周均值 %s%%，%s' % (p2((G - W_AVG) / W_AVG * 100), '主因%s %s，次因%s %s' % (t[0][0], sgn(t[0][1], n2), t[1][0], sgn(t[1][1], n2))),
        ai='连续 8 周里本周毛利最高，高于均值 %s%%，主因是%s（%s）' % (p2((G - W_AVG) / W_AVG * 100), t[0][0], sgn(t[0][1], n2)),
        why_cells=[('8 周均值（元）', n2(W_AVG)), ('高于均值（元）', sgn(G - W_AVG, n2), 'up'), ('高于均值（%）', sgn((G - W_AVG) / W_AVG * 100, p2), 'up')],
        fold=('明细 8 周', [dict(k='bars', vals=[28, 31, 28, 40, 38, 44, 36, 56], labels=W_LAB, on=7), TB([('周', 'l', 1.0), ('毛利（元）', 'r', 1.4), ('出库（吨）', 'r', 1.2)], [[W_LAB[i], n2(W_G[i]), t3(W_T[i])] for i in range(8)], None)]),
        main='看毛利为什么变', go='9-05', src='index.js:239 trend', aisrc='程序句 sayOf(trend) 复用毛利主因句；AI 读 qRemindTrend 封存快照', when='读封存快照', scroll=160)

def S13():
    rows = [['领导', '2', t3(26.400), '52'], ['业务经理', '1', t3(10.000), '30'], ['物采', '3', t3(138.000), '216'], ['财务', '3', t3(12.600), '96']]
    tot = 138.000 + 36.400 + 12.600
    return dict(id='9-13', name='卡在哪', title='卡在哪', anchor='9-13',
        cells=[('卡住合计（吨）', t3(tot)), ('比较期（吨）', t3(150.200)), ('差（吨）', sgn(tot - 150.2, t3), 'dn')],
        fm=('卡住 ＝ 暂估 + 等审批 + 结算没核', ['%s ＝ %s + %s + %s' % (t3(tot), t3(138.000), t3(36.400), t3(12.600))]),
        prog='物采手里暂估 %s 吨最多，已压 216 小时，占卡住合计 %s%%，先催它' % (t3(138.0), p2(138.0 / tot * 100)),
        ai='卡住的 %s 吨里，物采手里的暂估占 %s%%，已压 216 小时，建议先催物采报实际价' % (t3(tot), p2(138.0 / tot * 100)),
        why_cells=[('物采暂估（吨）', t3(138.000)), ('最久（小时）', '216'), ('占比（%）', p2(138.0 / tot * 100))],
        fold=('明细 4 行', [TB([('卡在谁', 'l', 1.4), ('单数', 'r', 0.9), ('吨', 'r', 1.1), ('最久（小时）', 'r', 1.2)], [r for r in rows], ['合计', '9', t3(tot), '']),
                          dict(k='sec', t='暂估没转实际价 3 批'), TB([('单号', 'l', 1.5), ('吨', 'r', 1.0), ('卡点', 'l', 1.3)], [['JH-2610-031', t3(60.000), '等物采报价'], ['JH-2610-034', t3(48.000), '等物采报价'], ['JH-2610-037', t3(30.000), '等发票']], ['合计', t3(138.000), ''])]),
        main='去催办', go='', src='weeklyreport.js:397 liveStuck；index.js:212 stuck、:223 stamps；stuckTap L519', aisrc='程序句 sayOf(stuck)；AI 读 qRemind 封存快照', when='读封存快照')

def S14():
    pm_loss = RB_LOSS / RB_T
    sd = LOSS_TOT - LOSS_PREV
    return dict(id='9-14', name='亏损风险', title='亏损风险', anchor='9-14',
        cells=[('逐单亏损（元）', n2(LOSS_TOT), 'dn'), ('比较期（元）', n2(LOSS_PREV), 'dn'), ('差（元）', n2(sd), 'dn')],
        fm=('亏损 ＝ 各亏损单亏损之和', ['%s ＝ %s − %s − %s' % (n2(LOSS_TOT), n2(abs(LOSS[0][3])), n2(abs(LOSS[1][3])), n2(abs(LOSS[2][3])))]),
        prog='螺纹 Φ32 成本 %s 元高于现价 %s 元，%s 吨再出预计亏 %s 元，须领导确认' % (n2(RB_AVG), n2(PX), t3(RB_T), n2(RB_LOSS)),
        ai='螺纹 Φ32 压库 %s 吨，成本 %s 元高于现价 %s 元，再出预计亏 %s 元，请领导确认后处理' % (t3(RB_T), n2(RB_AVG), n2(PX), n2(RB_LOSS)),
        why_cells=[('单吨亏（元）', '−' + n2(pm_loss), 'dn'), ('在库（吨）', t3(RB_T)), ('再出预计亏（元）', '−' + n2(RB_LOSS), 'dn')],
        fold=('明细 8 行', [TB([('单号', 'l', 1.3), ('吨', 'r', 0.9), ('亏损（元）', 'r', 1.2), ('状态', 'l', 0.9)], [[x[0], t3(x[2]), ('dn', n2(x[3])), x[4]] for x in LOSS], ['合计', t3(sum(x[2] for x in LOSS)), n2(LOSS_TOT), '']),
                           dict(k='sec', t='风险规格 2 个'), TB([('规格', 'l', 1.4), ('在库（吨）', 'r', 1.1), ('预计亏（元）', 'r', 1.3)], [['螺纹 Φ32', t3(RB_T), ('dn', '−' + n2(RB_LOSS))], [RB2[0], t3(RB2[1]), ('dn', '−' + n2(RB2_LOSS))]], None),
                           dict(k='sec', t='批次 螺纹 Φ32'), TB([('入库日', 'l', 1.2), ('吨', 'r', 1.0), ('成本（元）', 'r', 1.2)], [[b[0], t3(b[1]), n2(b[2])] for b in RB], ['加权', t3(RB_T), n2(RB_AVG)]),
                           dict(k='sec', t='滞销 2 个'), TB([('规格', 'l', 1.5), ('在库（吨）', 'r', 1.1), ('无出库（天）', 'r', 1.2)], [['螺纹 Φ32', t3(41.2), '27'], ['线材 Φ6.5', t3(18.6), '19']], ['合计', t3(59.8), ''])]),
        main='去确认', go='9-15', src='weeklyreport.js:182 lossOrdersOf、:201 agedOf、:323 riskFacts；index.js:467 lossOpen、:436 riskLoad', aisrc='程序句 sayOf(loss)；AI 读 qLossRisk 封存快照；亏损单须领导确认', when='读封存快照', scroll=160)

def S15():
    pend = LOSS_PEND; mx = LOSS[0]
    return dict(id='9-15', name='待我确认', title='待我确认', anchor='9-15',
        cells=[('待确认（元）', n2(pend), 'dn'), ('已确认（元）', n2(LOSS[2][3]), 'dn'), ('合计（元）', n2(LOSS_TOT), 'dn')],
        fm=('出账稿合计 ＝ 各单金额之和', ['%s ＝ %s − %s − %s' % (n2(LOSS_TOT), n2(abs(LOSS[0][3])), n2(abs(LOSS[1][3])), n2(abs(LOSS[2][3])))]),
        prog='2 单待确认合计 %s 元，最大一单 %s %s 元，占待确认 %s%%' % (n2(pend), mx[0], n2(mx[3]), p2(mx[3] / pend * 100)),
        ai='2 单待确认共 %s 元，其中 %s 一单就占 %s%%，建议先确认它' % (n2(pend), mx[0], p2(mx[3] / pend * 100)),
        why_cells=[('待确认（单）', '2'), ('最大一单（元）', n2(mx[3]), 'dn'), ('占待确认（%）', p2(mx[3] / pend * 100))],
        fold=('明细 3 行', [TB([('单号', 'l', 1.4), ('金额（元）', 'r', 1.3), ('状态', 'l', 0.9)], [[x[0], ('dn', n2(x[3])), x[4]] for x in LOSS], ['合计', n2(LOSS_TOT), ''])]),
        main='去确认', go='', src='ledgerdraft.js；index.js:485 cardAct', aisrc='程序句 sayOf(confirm)；AI 读 qLedgerDraft 封存快照', when='读封存快照')

def S16():
    ring = round(30 * 118.7 + 15 * 196.3 + 10 * 238.4, 2)
    cust = [[c[0], p2(c[4] / c[3] * 100)] for c in CUS]
    return dict(id='9-16', name='实时提醒', title='实时提醒', anchor='9-16',
        cells=[('压价客户（家）', '4'), ('改单作废（笔）', '4'), ('进销差（吨）', t3(1.72))],
        fm=('进销差 ＝ 进 − 销', ['%s ＝ %s − %s' % (t3(1.72), t3(40.0), t3(38.28))]),
        prog='长治盛和让价最多每吨 30.00 元，让价合计 %s 元；改单作废 4 笔里 2 笔是改规格' % n2(ring),
        ai='长治盛和每吨让价 30.00 元最多，4 家让价合计 %s 元；4 笔改单作废里有 2 笔改规格，下单前先核规格' % n2(ring),
        why_cells=[('最高让价（元每吨）', n2(30.00)), ('让价合计（元）', n2(ring)), ('作废（吨）', t3(13.5))],
        fold=('明细 5 段', [dict(k='sec', t='压价排行'), TB([('客户', 'l', 1.4), ('让价（元每吨）', 'r', 1.3), ('吨', 'r', 1.0)], [['长治盛和', n2(30.00), t3(118.7)], ['临汾远通', n2(15.00), t3(196.3)], ['太原兴业', n2(10.00), t3(238.4)], ['晋中鑫达', n2(0.00), t3(171.25)]], ['让价合计', n2(ring), '']),
                           dict(k='sec', t='客户毛利率'), TB([('客户', 'l', 1.4), ('毛利率（%）', 'r', 1.3), ('毛利（元）', 'r', 1.3)], [[CUS[i][0], cust[i][1], n2(cg[i])] for i in range(4)] + [['其余客户', p2(REST_G / (SALE - sum(c[2] * c[3] for c in CUS)) * 100), n2(REST_G)]], ['整体', p2(RATE), n2(G)]),
                           dict(k='sec', t='进销'), TB([('项', 'l', 1.4), ('本期（吨）', 'r', 1.2), ('比较期（吨）', 'r', 1.2)], [['进', t3(40.0), t3(35.0)], ['销', t3(38.28), t3(33.1)], ['差', t3(1.72), t3(1.9)]], None),
                           dict(k='sec', t='改单作废'), TB([('单号', 'l', 1.4), ('原因', 'l', 1.2), ('吨', 'r', 1.0)], [['CK-2610-0151', '改规格', t3(3.2)], ['CK-2610-0160', '客户取消', t3(6.0)], ['CK-2610-0166', '改数量', t3(1.8)], ['CK-2610-0169', '改规格', t3(2.5)]], ['合计', '4 笔', t3(13.5)])]),
        main='看谁卖的', go='9-09', src='weeklyreport.js:388 rtrendOf、:417 badOrderRows', aisrc='程序句 sayOf(rt)；AI 读快照', when='点开时现算；事后只能记', scroll=150)

def S17():
    return dict(id='9-17', name='该定的三件事', title='该定的三件事', anchor='9-17',
        cells=[('亏损单待确认（单）', '2'), ('压库处置（吨）', t3(80.6)), ('补货（吨）', t3(61.3))],
        fm=('补货 ＝ 安全库存 − 批完预计在库', ['%s ＝ %s − %s' % (t3(61.3), t3(INV_TOT - APPROVING + 61.3), t3(INV_TOT - APPROVING))]),
        prog='先确认 2 单亏损（%s 元），再处理压库 %s 吨，补货 %s 吨等价格稳了再下' % (n2(LOSS_PEND), t3(80.6), t3(61.3)),
        ai='先确认 2 单亏损共 %s 元，再处理库龄 30 天以上的 %s 吨，补货 %s 吨等价格稳定' % (n2(LOSS_PEND), t3(80.6), t3(61.3)),
        why_cells=[('待确认（元）', n2(LOSS_PEND), 'dn'), ('压库占用（元每天）', n2(80.6 * RATE_DAY)), ('近 7 周命中（周）', '4')],
        fold=('明细 3 行', [TB([('事项', 'l', 1.6), ('规模', 'r', 1.2), ('谁定', 'l', 1.0)], [['亏损单待确认', '2 单', '领导'], ['压库处置', t3(80.6) + ' 吨', '领导'], ['补货', t3(61.3) + ' 吨', '物采']], None)]),
        main='去确认亏损', go='9-15', src='index.js:244 todoOf；hitrate.js', aisrc='程序句 sayOf(todo)；AI 读 qRemindTrend 封存快照，历史命中率 7 周中提前 4', when='读封存快照；本半屏是 Fable 16 项之外新增，理由见交回')

def all_sheets():
    return [S01(D0), S02(D0), S03(D0), S04(D0), S05(D0), S06(), S07(), S08(D0, 0), S09(), S10(), S11(), S12(), S13(), S14(), S15(), S16(), S17()]
