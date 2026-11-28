# -*- coding: utf-8 -*-
# 问094 卡片定义与出图主流程（依赖 gen.py）
import io, os, sys, csv, hashlib, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen import *
from concurrent.futures import ThreadPoolExecutor

OKC = 'up'
def sgn(x, f):
    return ('+' if x > 0 else '') + f(x)

D_G = G - GP
OPT_ASK = ('带入问 AI', ASK)
OPT_GO = ('去处理', GO)

def L(w=1.0):
    return w
SPEC_COLS = [('规格', 'l', 1.5), ('出库（吨）', 'r', 1.1), ('毛利（元）', 'r', 1.3)]
SPEC_ROWS = [[SN[i], t3(A[i]['t']), n2(A[i]['gross'])] for i in range(5)]
SPEC_TOT = ['合计', t3(T_t), n2(G)]

CARDS = []
def K(id, name, title, anchor, body, ai, src, aisrc, when, cer=False):
    CARDS.append(dict(id=id, name=name, title=title, anchor=anchor, body=body, ai=ai, src=src, aisrc=aisrc, when=when, cer=cer))

CMP = [('项', 'l', 1.3), ('本期', 'r', 1.2), ('上期', 'r', 1.2), ('差', 'r', 1.1)]
def cmp_row(n, a, b, f):
    d = a - b
    return [n, f(a), f(b), (cls_of(d), sgn(d, f))]

# 01 总结条
K('01', '总结条', '本周结论', ('con', 0),
  [CELLS(C('量（元）', sgn(FXV, n2), 'up'), C('价（元）', sgn(FXP, n2), 'up'), C('成本（元）', n2(FXC), 'dn')),
   TB(CMP, [cmp_row('毛利（元）', G, GP, n2), cmp_row('出库（吨）', T_t, P_t, t3), cmp_row('销售额（万元）', SALE / 1, SALEP / 1, lambda v: w3(v))], None)],
  AIB('本周怎么看', '毛利多了 %s 元，量贡献最大；价差把成本涨幅吃掉了大半' % '{:,.0f}'.format(D_G),
      [C('量贡献占比（%）', p2(FXV / D_G * 100)), C('成本拖累（元）', n2(FXC), 'dn'), C('较上周（元）', sgn(D_G, n2), 'up')],
      [OPT_ASK, ('看为什么变', GO)], '读 AI 每日预取 weekInsight', '成本涨幅这个月第一次超过价差'),
  'pages/report/weeklysay.js:31 conclusion；index.js:149 chg', 'ai/index.js AI.daily() weekInsight（_aiD 缓存）', '进页预取一天一次，点开读缓存；早于 06:00 标非今日；上周、自选不预取，读封存快照模板')

# 02-05 四大数
def kbody(name, val, prev, f, unit_note):
    return [CELLS(C(name, f(val)), C('上期', f(prev)), C('差', sgn(val - prev, f), cls_of(val - prev))),
            TB(SPEC_COLS, SPEC_ROWS, SPEC_TOT)]
K('02', '毛利', '毛利明细', ('k', 0),
  [CELLS(C('毛利（元）', n2(G)), C('上期（元）', n2(GP)), C('差（元）', sgn(D_G, n2), 'up')),
   TB([('规格', 'l', 1.5), ('本期（元）', 'r', 1.3), ('上期（元）', 'r', 1.3)], [[SN[i], n2(A[i]['gross']), n2(B[i]['gross'])] for i in range(5)], ['合计', n2(G), n2(GP)])],
  AIB('这个数为什么变', '主因：出库量增加，量贡献 %s 元\n次因：盘螺 Φ10 抬价，价贡献 %s 元\n异常：螺纹 Φ25 成本均价上移 %s 元每吨' % (n2(FXV), n2(FX[3][1]), n2(12.00)),
      [C('账本 FIFO 毛利（元）', n2(G)), C('AI 保本价毛利（元）', n2(G - 2418.60)), C('差额（元）', M + n2(2418.60), 'dn')],
      [OPT_ASK, ('看规格', GO)], '读本期 specs 与封存快照', '价差守 FIFO，AI 决策价另算'),
  'pages/report/index.js:113 cards；weeklyreport.js:133 metric', 'index.js:158 specs 现算；AI 句来自 AI.askFull 读快照', '点开时现算数格，句子读缓存')
K('03', '毛利率', '毛利率明细', ('k', 1),
  [CELLS(C('毛利率（%）', p2(RATE)), C('上期（%）', p2(RATEP)), C('差（个百分点）', sgn(RATE - RATEP, p2), 'up')),
   TB([('规格', 'l', 1.5), ('本期（%）', 'r', 1.2), ('上期（%）', 'r', 1.2)], [[SN[i], p2(A[i]['gross'] / A[i]['sale'] * 100), p2(B[i]['gross'] / B[i]['sale'] * 100)] for i in range(5)], ['整体', p2(RATE), p2(RATEP)])],
  AIB('这个数为什么变', '率升了，因为高线和盘螺卖价抬得比成本快',
      [C('价贡献（元）', sgn(FXP, n2), 'up'), C('成本贡献（元）', n2(FXC), 'dn'), C('净（元）', sgn(FXP + FXC, n2))],
      [OPT_ASK], '读 chg 与 specs', '率的分母是销售额，不含暂估'),
  'weeklyreport.js:133 metric', 'index.js:131 factors', '点开时现算，句子读缓存')
K('04', '出库吨', '出库明细', ('k', 2),
  [CELLS(C('出库（吨）', t3(T_t)), C('直发（吨）', t3(96.400)), C('待核（吨）', t3(PEND)), C('比较期（吨）', t3(P_t))), dict(k='segs', items=['按客户', '按规格'], on=0),
   TB([('客户', 'l', 1.5), ('本期（吨）', 'r', 1.2), ('比较期（吨）', 'r', 1.3)], [[CUS[0][0], t3(CUS[0][2]), t3(210.000)], [CUS[1][0], t3(CUS[1][2]), t3(190.500)], [CUS[2][0], t3(CUS[2][2]), t3(160.000)], [CUS[3][0], t3(CUS[3][2]), t3(115.000)], ['其余客户', t3(REST_T), t3(60.000)]], ['合计', t3(T_t), t3(P_t)])],
  AIB('这个数为什么变', '多出的吨数里，太原兴业占四成',
      [C('太原兴业（吨）', t3(CUS[0][2])), C('占比（%）', p2(CUS[0][2] / T_t * 100)), C('较上期（吨）', sgn(T_t - P_t, t3), 'up')],
      [OPT_ASK, ('看客户', GO)], '读 mgrs 与出库明细', '未来单不算在库，出库按领导审批完'),
  'weeklyreport.js:133 metric；index.js:170 managers', 'AI.askFull 读快照', '点开时现算')
K('05', '销售额', '销售额明细', ('k', 3),
  [CELLS(C('销售额（万元）', w3(SALE)), C('上期（万元）', w3(SALEP)), C('差（万元）', sgn(SALE - SALEP, w3), 'up')),
   TB([('规格', 'l', 1.5), ('本期（万元）', 'r', 1.3), ('上期（万元）', 'r', 1.3)], [[SN[i], w3(A[i]['sale']), w3(B[i]['sale'])] for i in range(5)], ['合计', w3(SALE), w3(SALEP)])],
  AIB('这个数为什么变', '量增加了 %s 吨，均价抬了 %s 元每吨' % (t3(T_t - P_t), n2(SALE / T_t - SALEP / P_t)),
      [C('本期均价（元）', n2(SALE / T_t)), C('上期均价（元）', n2(SALEP / P_t)), C('差（元）', sgn(SALE / T_t - SALEP / P_t, n2), 'up')],
      [OPT_ASK], '读 specs', ''),
  'weeklyreport.js:133 metric', 'AI.askFull 读快照', '点开时现算')

# 06 提示条
K('06', '提示条（暂估与待核）', '没算进来的', ('con', 0),
  [CELLS(C('本期暂估出库（吨）', t3(42.000)), C('暂估在库（吨）', t3(EST)), C('待核（吨）', t3(PEND))),
   TB([('项', 'l', 1.6), ('吨', 'r', 1.1), ('卡在谁手里', 'l', 1.4)], [['暂估没转实际价', t3(EST), '物采'], ['结算没核', t3(PEND), '财务']], None)],
  AIB('风险提示', '待核 %s 吨按暂估价算，转实际价后毛利可能小幅变动' % t3(PEND),
      [C('暂估价差（元）', n2(30.00)), C('最大波动（元）', n2(PEND * 30)), C('涉及批次', '3')],
      [OPT_ASK, OPT_GO], '读 riskFacts', ''),
  'weeklyreport.js:323 riskFacts；index.js:212 stuck', 'AI.askFull(qLossRisk)', '读封存快照，不扣额度')

# 07 扣资金成本后收益
K('07', '扣资金成本后收益', '扣资金成本后收益', ('lst', 0),
  [CELLS(C('毛利（元）', n2(G)), C('资金成本（元）', M + n2(FUND), 'dn'), C('收益（元）', n2(AFTER))),
   TB([('规格', 'l', 1.5), ('占用（吨天）', 'r', 1.2), ('资金成本（元）', 'r', 1.3)], [[SN[i], '{:,.3f}'.format(A[i]['t'] * A[i]['d']), n2(A[i]['fund'])] for i in range(5)], ['合计', '{:,.3f}'.format(sum(r['t'] * r['d'] for r in A)), n2(FUND)])],
  AIB('AI 决策价对照', '账本 FIFO 收益 %s 元；AI 按保本价另算，差在高库龄的盘螺' % n2(AFTER),
      [C('FIFO 收益（元）', n2(AFTER)), C('AI 保本价收益（元）', n2(AFTER - 612.40)), C('差（元）', M + n2(612.40), 'dn')],
      [OPT_ASK, ('看亏损单', GO)], '读 aitrade/profit.js 双账', '亏损单须领导确认'),
  'weeklyreport.js:274 inventory；profit.js HOLD_RATE', 'aitrade/profit.js 现算', '点开时现算，句子模板')

# 08 待核吨
K('08', '待核吨', '待核明细', ('lst', 1),
  [CELLS(C('待核（吨）', t3(PEND)), C('占出库（%）', p2(PEND / T_t * 100)), C('笔数', '3')),
   TB([('单号', 'l', 1.5), ('吨', 'r', 1.0), ('卡点', 'l', 1.4)], [['CK-2610-0171', t3(5.200), '过磅未核'], ['CK-2610-0179', t3(4.100), '运费未核'], ['CK-2610-0186', t3(3.300), '发票未核']], ['合计', t3(PEND), ''])],
  AIB('风险提示', '3 单里最久的已压 4 天，建议先核运费那一单',
      [C('最久（天）', '4'), C('影响毛利（元）', n2(PEND * 30)), C('涉及客户', '2')],
      [OPT_GO, OPT_ASK], '读 stuck', ''),
  'index.js:212 stuck', 'AI.askFull(qRemind)', '读封存快照')

# 09 这周变了什么
K('09', '这周变了什么', '这周变了什么', ('chg', 0),
  [TB([('项', 'l', 1.4), ('本期', 'r', 1.3), ('变化', 'r', 1.2)], [['毛利（元）', n2(G), (OKC, sgn(D_G, n2))], ['出库（吨）', t3(T_t), (OKC, sgn(T_t - P_t, t3))], ['库存货值（万元）', w3(INV_VT), (OKC, sgn(INV_VT - INV_VP, w3))], ['待核（吨）', t3(PEND), (OKC, '0.000')]], None)],
  AIB('这个数为什么变', '库存货值多了，主要是螺纹 Φ25 补进 %s 吨' % t3(INV_T[0] - INV_P[0]),
      [C('Φ25 增量（吨）', t3(INV_T[0] - INV_P[0])), C('货值增（万元）', w3(INV_VT - INV_VP)), C('出库（吨）', t3(T_t))],
      [OPT_ASK], '读 chg', ''),
  'index.js:149 chg', 'AI.askFull 读快照', '点开时现算')

# 10 为什么变
K('10', '为什么变', '量价成本拆解', ('why', 0),
  [CELLS(C('量（元）', sgn(FXV, n2), 'up'), C('价（元）', sgn(FXP, n2), 'up'), C('成本（元）', n2(FXC), 'dn')),
   TB([('规格', 'l', 1.3), ('量', 'r', 1.1), ('价', 'r', 1.1), ('成本', 'r', 1.1)], [[SN[i], n2(FX[i][0]), n2(FX[i][1]), n2(FX[i][2])] for i in range(5)], ['合计', n2(FXV), n2(FXP), n2(FXC)])],
  AIB('这个数为什么变', '价这一项里，盘螺 Φ10 贡献了 %s 元，是本周唯一抬价的规格' % n2(FX[3][1]),
      [C('Φ10 价（元）', n2(FX[3][1])), C('Φ25 成本（元）', n2(FX[0][2]), 'dn'), C('净（元）', sgn(D_G, n2), 'up')],
      [OPT_ASK, ('看规格', GO)], '读 factors', ''),
  'index.js:131 factors；weeklyreport.js:139 decorate', 'AI.askFull 读快照', '点开时现算')

# 11 该定的三件事
K('11', '该定的三件事', '该定的三件事', ('todo', 0),
  [TB([('事项', 'l', 1.6), ('规模', 'r', 1.2), ('谁定', 'l', 1.0)], [['亏损单待确认', '2 单', '领导'], ['压库处置', t3(80.6) + ' 吨', '领导'], ['补货', t3(61.3) + ' 吨', '物采']], None)],
  AIB('建议动作', '先确认两单亏损，再处理压库，补货等价格稳了再下',
      [C('亏损待确认（元）', M + n2(-LOSS_PEND)), C('压库（吨）', t3(80.6)), C('补货（吨）', t3(61.3))],
      [('去确认亏损', GO), OPT_ASK], '读 todoOf 与 hitrate', '历史命中 7 周中提前 4'),
  'index.js:244 todoOf', 'hitrate.js 命中率；AI.askFull(qRemindTrend)', '读封存快照')

# 12 单规格行
K('12', '按规格行', '螺纹 Φ25 明细', ('spec', 0),
  [CELLS(C('出库（吨）', t3(A[0]['t'])), C('销售均价（元）', n2(A[0]['s'])), C('成本均价（元）', n2(A[0]['c']))),
   TB([('批次入库日', 'l', 1.4), ('吨', 'r', 1.0), ('采购价（元）', 'r', 1.2)], [['09-28', t3(200.000), n2(3950)], ['10-05', t3(80.000), n2(3980)], ['10-12', t3(32.480), n2(3990.25)]], ['合计', t3(A[0]['t']), n2(A[0]['c'])])],
  AIB('这个数为什么变', '先进先出走到 10-12 批，成本均价被拉高 %s 元' % n2(12.00),
      [C('毛利（元）', n2(A[0]['gross'])), C('单吨（元）', n2(A[0]['gross'] / A[0]['t'])), C('上期单吨（元）', n2(B[0]['gross'] / B[0]['t']))],
      [OPT_ASK, ('看批次', GO)], '读 fifo 批次', ''),
  'index.js:158 specs；specOpen L573', 'AI.askFull 读快照', '点开时现算')

# 13 其他与合计
K('13', '规格其他与合计', '其他规格明细', ('spec', 4),
  [TB([('规格', 'l', 1.5), ('出库（吨）', 'r', 1.1), ('毛利（元）', 'r', 1.3)], [['螺纹 Φ32', t3(26.800), n2(2815.00)], ['线材 Φ6.5', t3(21.340), n2(1480.00)], ['盘条 Φ12', t3(16.000), n2(1128.92)]], ['其他合计', t3(64.140), n2(A[4]['gross'])])],
  AIB('这个数为什么变', '其他三个规格合计占毛利 %s%%，单个都不大' % p2(A[4]['gross'] / G * 100),
      [C('占比（%）', p2(A[4]['gross'] / G * 100)), C('出库（吨）', t3(64.140)), C('规格数', '3')],
      [OPT_ASK], '读 specs', ''),
  'index.js:158 specs（其他行、合计行当前无点开）', 'AI.askFull 读快照', '点开时现算')

# 14 谁卖的
K('14', '谁卖的', '业务经理明细', ('mgr', 0),
  [TB([('客户', 'l', 1.4), ('出库（吨）', 'r', 1.1), ('毛利（元）', 'r', 1.3)], [[c[0], t3(c[2]), n2(cus_gross[i])] for i, c in enumerate(CUS)] + [['其余客户', t3(REST_T), n2(REST_GROSS)]], ['合计', t3(T_t), n2(G)])],
  AIB('这个数为什么变', '张建国名下太原兴业和晋中鑫达合计 %s 吨，单吨毛利略低于均值' % t3(CUS[0][2] + CUS[2][2]),
      [C('张建国（吨）', t3(CUS[0][2] + CUS[2][2])), C('单吨毛利（元）', n2((cus_gross[0] + cus_gross[2]) / (CUS[0][2] + CUS[2][2]))), C('全体单吨（元）', n2(G / T_t))],
      [OPT_ASK, ('看客户', GO)], '读 mgrs', ''),
  'index.js:170 managers；mgrOpen L595', 'AI.askFull 读快照', '点开时现算')

# 15-19 库存
def inv_tab():
    return TB([('规格', 'l', 1.4), ('在库（吨）', 'r', 1.1), ('货值（万元）', 'r', 1.2)], [[SN[i], t3(INV_T[i]), w3(INV_V[i])] for i in range(5)], ['合计', t3(INV_TOT), w3(INV_VT)])
K('15', '在库吨', '在库明细', ('inv', 0),
  [CELLS(C('在库（吨）', t3(INV_TOT)), C('上期（吨）', t3(INV_PTOT)), C('差（吨）', sgn(INV_TOT - INV_PTOT, t3))), inv_tab()],
  AIB('这个数为什么变', '审批中 %s 吨不算在库，批完才核减' % t3(PENDING_APPROVAL),
      [C('审批中（吨）', t3(PENDING_APPROVAL)), C('批完后在库（吨）', t3(INV_TOT - PENDING_APPROVAL)), C('库龄 30 天以上（吨）', t3(80.6))],
      [OPT_ASK, ('看库龄', GO)], '读 inventory', ''),
  'weeklyreport.js:274 inventory；index.js:182 inv', 'AI.askFull(qRemind)', '读封存快照')
K('16', '本单位出库', '本单位出库', ('inv', 1),
  [CELLS(C('出库（吨）', t3(T_t)), C('上期（吨）', t3(P_t)), C('差（吨）', sgn(T_t - P_t, t3), 'up')),
   TB([('规格', 'l', 1.5), ('本期（吨）', 'r', 1.2), ('上期（吨）', 'r', 1.2)], [[SN[i], t3(A[i]['t']), t3(B[i]['t'])] for i in range(5)], ['合计', t3(T_t), t3(P_t)])],
  AIB('这个数为什么变', '出库和在库同步增长，周转天数没变', [C('周转（天）', '10.8'), C('上期（天）', '11.2'), C('差（天）', M + '0.4', 'up')], [OPT_ASK], '读 inventory', ''),
  'index.js:182 inv', 'AI.askFull 读快照', '点开时现算')
K('17', '在库货值', '在库货值明细', ('inv', 2),
  [CELLS(C('货值（万元）', w3(INV_VT)), C('上期（万元）', w3(INV_VP)), C('差（万元）', sgn(INV_VT - INV_VP, w3))), inv_tab()],
  AIB('AI 决策价对照', '货值按 FIFO 记账；AI 按保本价另算少 %s 万元' % w3(21800),
      [C('FIFO 货值（万元）', w3(INV_VT)), C('AI 保本价货值（万元）', w3(INV_VT - 21800)), C('差（万元）', M + w3(21800), 'dn')],
      [OPT_ASK], '读 profit.js 双账', '库存货值一律 FIFO'),
  'index.js:182 inv；profit.js', 'aitrade/profit.js 现算', '点开时现算')
K('18', '库龄 30 天以上', '库龄 30 天以上', ('inv', 3),
  [CELLS(C('吨', t3(80.6)), C('资金成本（元每天）', n2(80.6 * RATE_DAY)), C('最久（天）', '38')),
   TB([('规格', 'l', 1.5), ('吨', 'r', 1.0), ('库龄（天）', 'r', 1.1)], [['螺纹 Φ32', t3(41.2), '38'], ['盘螺 Φ10', t3(27.4), '33'], ['高线 Φ8', t3(12.0), '31']], ['合计', t3(80.6), ''])],
  AIB('建议动作', '盘螺 Φ10 按当前价卖会亏，先请领导确认再降价处理',
      [C('盘螺单吨亏（元）', M + n2(120.00), 'dn'), C('每天占用（元）', n2(27.4 * RATE_DAY)), C('命中率（周）', '4/7')],
      [('去处理', GO), OPT_ASK], '读 hitrate、profit', '亏损单须领导确认'),
  'weeklyreport.js:201 agedOf；index.js:182', 'hitrate.js；profit.js', '读封存快照')
K('19', '预付额度占用', '预付额度占用', ('inv', 4),
  [CELLS(C('占用（元）', n2(5_180_000)), C('额度（元）', n2(8_340_000)), C('占用率（%）', p2(62.1))),
   TB([('项', 'l', 1.6), ('金额（元）', 'r', 1.5)], [['在库货值', n2(INV_VT)], ['在途预付', n2(930_000)], ['已扣出库', M + n2(INV_VT + 930_000 - 5_180_000)]], ['占用', n2(5_180_000)])],
  AIB('风险提示', '再补 %s 吨螺纹就到额度的八成' % t3(120.000),
      [C('剩余（元）', n2(3_160_000)), C('可补（吨）', t3(760.000)), C('八成线（吨）', t3(120.000))],
      [OPT_ASK, OPT_GO], '读额度', '额度只给两类领导和运维'),
  'index.js:208 预付额度行', 'AI.askFull 读快照', '点开时现算')

# 20 8周走势
K('20', '8 周走势', '8 周走势', ('trd', 0),
  [dict(k='bars', vals=[34, 42, 33, 52, 48, 62, 54, 74], labels=['W37', 'W38', 'W39', 'W40', 'W41', 'W42', 'W43', 'W44'], on=7),
   TB([('周', 'l', 1.0), ('毛利（元）', 'r', 1.4), ('出库（吨）', 'r', 1.2)], [['W43', n2(GP), t3(P_t)], ['W44', n2(G), t3(T_t)]], None)],
  AIB('这个数为什么变', '连续 8 周里，本周毛利最高，涨幅主要靠出库吨',
      [C('8 周均值（元）', n2((G + GP) / 2 * 0.86)), C('本周（元）', n2(G)), C('高于均值（%）', p2(16.3))],
      [OPT_ASK, ('看压库趋势', GO)], '读 trend', ''),
  'index.js:239 trend', 'remindtrend.js；AI.askFull(qRemindTrend)', '读封存快照')

# 21-24 卡在哪
def stuck_tab(rows, tot):
    return TB([('单号', 'l', 1.5), ('吨', 'r', 1.0), ('卡点', 'l', 1.3)], rows, tot)
K('21', '暂估没转实际价', '暂估没转实际价', ('stuck', 0),
  [CELLS(C('本期暂估出库（吨）', t3(42.000)), C('暂估在库（吨）', t3(EST)), C('笔数', '3')), stuck_tab([['JH-2610-031', t3(60.000), '等物采报价'], ['JH-2610-034', t3(48.000), '等物采报价'], ['JH-2610-037', t3(30.000), '等发票']], ['合计', t3(EST), ''])],
  AIB('建议动作', '三批暂估合计 %s 吨，转实际价前毛利带水分' % t3(EST), [C('暂估吨', t3(EST)), C('可能偏差（元）', n2(EST * 30)), C('最久（天）', '9')], [('去处理', GO), OPT_ASK], '读 liveStuck', ''),
  'weeklyreport.js:397 liveStuck；index.js:212 stuckTap L519', 'AI.askFull(qRemind)', '读封存快照')
K('22', '结算没核', '结算没核', ('stuck', 1),
  [CELLS(C('批数', '3'), C('涉及（吨）', t3(PEND)), C('最久（天）', '4')), stuck_tab([['CK-2610-0171', t3(5.200), '过磅未核'], ['CK-2610-0179', t3(4.100), '运费未核'], ['CK-2610-0186', t3(3.300), '发票未核']], ['合计', t3(PEND), ''])],
  AIB('建议动作', '运费那一单压得最久，先核它', [C('最久（天）', '4'), C('涉及（吨）', t3(4.100)), C('涉及客户', '1')], [('去处理', GO), OPT_ASK], '读 stuck', ''),
  'index.js:212 stuck', 'AI.askFull(qRemind)', '读封存快照')
K('23', '等审批超 24 小时', '等审批超 24 小时', ('stuck', 2),
  [CELLS(C('单数', '3'), C('涉及（吨）', t3(36.400)), C('最久（小时）', '52')), stuck_tab([['CK-2610-0188', t3(14.000), '等领导'], ['CK-2610-0190', t3(12.400), '等领导'], ['CK-2610-0193', t3(10.000), '等业务经理']], ['合计', t3(36.400), ''])],
  AIB('建议动作', '两单卡在领导，其中一单已 52 小时', [C('最久（小时）', '52'), C('等领导（单）', '2'), C('货值（万元）', w3(36.4 * 4100))], [('去催办', GO), OPT_ASK], '读 stuck', ''),
  'index.js:212 stuck', 'AI.askFull(qRemind)', '读封存快照')
K('24', '卡在谁手里', '卡在谁手里', ('stuck', 3),
  [TB([('谁', 'l', 1.4), ('单数', 'r', 0.9), ('吨', 'r', 1.1), ('最久（小时）', 'r', 1.2)], [['领导', '2', t3(26.400), '52'], ['业务经理', '1', t3(10.000), '30'], ['物采', '3', t3(138.000), '216']], ['合计', '6', t3(174.400), ''])],
  AIB('建议动作', '物采手里的暂估最久，先催它', [C('物采（吨）', t3(138.000)), C('最久（小时）', '216'), C('占比（%）', p2(138 / 174.4 * 100))], [('去催办', GO), OPT_ASK], '读 liveStuck', ''),
  'index.js:223 stamps/L519', 'AI.askFull(qRemind)', '读封存快照')

# 25 逐单亏损
K('25', '逐单亏损', '亏损单明细', ('lossall', 0),
  [CELLS(C('亏损合计（元）', n2(LOSS_TOT), 'dn'), C('待确认（元）', n2(LOSS_PEND), 'dn'), C('单数', '3')),
   TB([('单号', 'l', 1.3), ('吨', 'r', 0.9), ('亏损（元）', 'r', 1.2), ('状态', 'l', 0.9)], [[x[0], t3(x[3]), (OKC if False else 'dn', n2(x[4])), x[5]] for x in LOSS], ['合计', t3(sum(x[3] for x in LOSS)), n2(LOSS_TOT), ''])],
  AIB('AI 决策价对照', '两单待确认，AI 按保本价这两单本可少亏 %s 元' % n2(1100.00),
      [C('FIFO 亏（元）', n2(LOSS_PEND), 'dn'), C('AI 保本价亏（元）', n2(LOSS_PEND + 1100), 'dn'), C('差（元）', '+' + n2(1100.00), 'up')],
      [('去确认', GO), OPT_ASK], '读 lossOrdersOf 与 profit.js', '亏损单须领导确认'),
  'weeklyreport.js:182 lossOrdersOf；index.js:467 lossOpen', 'profit.js；AI.askFull(qLossRisk)', '读封存快照')

# 26-27 亏损风险
RISK = [('盘螺 Φ10', -3040.20, 24.6, 3), ('高线 Φ8', -1120.50, 18.2, 2)]
K('26', '亏损风险概览', '亏损风险概览', ('risk', 0),
  [CELLS(C('风险规格', '3'), C('预计亏（元）', n2(-4160.70 - 540.00), 'dn'), C('涉及（吨）', t3(52.600))),
   TB([('规格', 'l', 1.4), ('预计亏（元）', 'r', 1.3), ('涉及（吨）', 'r', 1.1)], [[r[0], (('dn'), n2(r[1])), t3(r[2])] for r in RISK] + [['螺纹 Φ32', ('dn', n2(-540.00)), t3(9.8)]], None)],
  AIB('风险提示', '盘螺 Φ10 在库价高于现价，继续出会亏', [C('现价（元）', n2(4065)), C('在库成本（元）', n2(4185)), C('单吨亏（元）', M + n2(120.00), 'dn')], [('去处理', GO), OPT_ASK], '读 weekrisk', ''),
  'weekrisk.js；weeklyreport.js:323 riskFacts；index.js:436 riskLoad', 'AI.askFull(qLossRisk)', '读封存快照')
K('27', '亏损风险规格行', '盘螺 Φ10 风险明细', ('risk', 1),
  [CELLS(C('在库（吨）', t3(INV_T[3])), C('在库成本（元）', n2(4185)), C('现价（元）', n2(4065))),
   TB([('批次入库日', 'l', 1.4), ('吨', 'r', 1.0), ('成本（元）', 'r', 1.2)], [['09-12', t3(70.000), n2(4190)], ['09-30', t3(98.900), n2(4182)]], ['合计', t3(INV_T[3]), n2(4185)])],
  AIB('建议动作', '压库 %s 吨，建议领导确认后按现价让利出' % t3(INV_T[3]), [C('每吨亏（元）', M + n2(120.00), 'dn'), C('总亏（元）', M + n2(120 * INV_T[3]), 'dn'), C('每天占用（元）', n2(INV_T[3] * RATE_DAY))], [('去确认', GO), OPT_ASK], '读 weekrisk', '亏损单须领导确认'),
  'index.js:467 lossOpen（规格行已有展开，此为详情）', 'weekrisk.js；hitrate.js', '读封存快照')

# 28 滞销
K('28', '滞销', '滞销明细', ('slow', 0),
  [TB([('规格', 'l', 1.5), ('在库（吨）', 'r', 1.1), ('无出库（天）', 'r', 1.2)], [['螺纹 Φ32', t3(41.2), '27'], ['线材 Φ6.5', t3(18.6), '19']], ['合计', t3(59.8), ''])],
  AIB('建议动作', '螺纹 Φ32 已 27 天没动，建议主动报价客户', [C('占用（元每天）', n2(41.2 * RATE_DAY)), C('已无出库（天）', '27'), C('命中率（周）', '4/7')], [OPT_ASK, ('去处理', GO)], '读 hitrate', ''),
  'weeklyreport.js:201 agedOf', 'hitrate.js', '读封存快照')

# 29-33 rt
RT_AI = lambda q, cells: AIB('这个数为什么变', q, cells, [OPT_ASK], '读 rtrend', '')
K('29', '压价排行', '压价排行', ('rt', 0),
  [TB([('客户', 'l', 1.4), ('让价（元每吨）', 'r', 1.3), ('吨', 'r', 1.0)], [['长治盛和', n2(30.00), t3(118.7)], ['临汾远通', n2(15.00), t3(196.3)], ['太原兴业', n2(10.00), t3(238.4)], ['晋中鑫达', n2(0.00), t3(171.25)]], None)],
  RT_AI('长治盛和让价最多，每吨 30.00 元，吨数不大', [C('让价合计（元）', n2(30 * 118.7 + 15 * 196.3 + 10 * 238.4)), C('最高（元每吨）', n2(30.00)), C('客户', '4')]),
  'weeklyreport.js:388 rtrendOf', 'AI.askFull 读快照', '点开时现算')
K('30', '客户毛利', '客户毛利', ('rt', 1),
  [TB([('客户', 'l', 1.4), ('吨', 'r', 1.0), ('毛利（元）', 'r', 1.3)], [[c[0], t3(c[2]), n2(cus_gross[i])] for i, c in enumerate(CUS)] + [['其余客户', t3(REST_T), n2(REST_GROSS)]], ['合计', t3(T_t), n2(G)])],
  RT_AI('太原兴业毛利最高，占全部的 %s%%' % p2(cus_gross[0] / G * 100), [C('占比（%）', p2(cus_gross[0] / G * 100)), C('毛利（元）', n2(cus_gross[0])), C('单吨（元）', n2(CUS[0][4]))]),
  'weeklyreport.js:388 rtrendOf', 'AI.askFull 读快照', '点开时现算')
K('31', '毛利率（rt）', '客户毛利率', ('rt', 2),
  [TB([('客户', 'l', 1.4), ('毛利率（%）', 'r', 1.3), ('上期（%）', 'r', 1.2)], [[CUS[0][0], p2(3.63), p2(3.51)], [CUS[1][0], p2(3.52), p2(3.60)], [CUS[2][0], p2(3.42), p2(3.30)], [CUS[3][0], p2(3.28), p2(3.45)]], ['整体', p2(RATE), p2(RATEP)])],
  RT_AI('长治盛和率降了 0.17 个百分点，是让价所致', [C('降幅（个百分点）', M + p2(0.17), 'dn'), C('让价（元每吨）', n2(30.00)), C('吨', t3(118.7))]),
  'weeklyreport.js:388 rtrendOf', 'AI.askFull 读快照', '点开时现算')
K('32', '进销', '进销对照', ('rt', 3),
  [TB([('项', 'l', 1.4), ('本期（吨）', 'r', 1.2), ('上期（吨）', 'r', 1.2)], [['进', t3(40.0), t3(35.0)], ['销', t3(38.28), t3(33.1)], ['差', t3(1.72), t3(1.9)]], None)],
  RT_AI('进大于销 %s 吨，库存略增' % t3(1.72), [C('进（吨）', t3(40.0)), C('销（吨）', t3(38.28)), C('差（吨）', t3(1.72))]),
  'weeklyreport.js:388 rtrendOf', 'AI.askFull 读快照', '点开时现算')
K('33', '改单作废', '改单作废', ('rt', 4),
  [TB([('单号', 'l', 1.4), ('原因', 'l', 1.4), ('吨', 'r', 1.0)], [['CK-2610-0151', '改规格', t3(3.2)], ['CK-2610-0160', '客户取消', t3(6.0)], ['CK-2610-0166', '改数量', t3(1.8)], ['CK-2610-0169', '改规格', t3(2.5)]], ['合计', '4 笔', t3(13.5)])],
  RT_AI('事后只能记，4 笔里 2 笔是改规格，建议下单前核规格', [C('笔数', '4'), C('改规格', '2'), C('吨', t3(13.5))]),
  'weeklyreport.js:417 badOrderRows', 'AI.askFull 读快照', '点开时现算')

# 34 出账稿
K('34', '出账稿与待我确认', '出账稿', ('chg', 0),
  [CELLS(C('待我确认', '2'), C('已确认', '1'), C('金额（元）', n2(5561.99))),
   TB([('单号', 'l', 1.4), ('金额（元）', 'r', 1.3), ('状态', 'l', 0.9)], [['CK-2610-0176', n2(3812.40), '待确认'], ['CK-2610-0191', n2(1455.60), '待确认'], ['CK-2610-0158', n2(294.00), '已确认']], ['合计', n2(5562.00), ''])],
  AIB('建议动作', '两单待确认，金额合计 %s 元，建议先确认大的那单' % n2(5268.00), [C('待确认（元）', n2(5268.00)), C('最大（元）', n2(3812.40)), C('单数', '2')], [('去确认', GO), OPT_ASK], '读 ledgerdraft', ''),
  'ledgerdraft.js；index.js:485 cardAct', 'AI.askFull(qLedgerDraft)', '读封存快照')

MAP = {'02':'1-01','03':'1-02','04':'1-03','05':'1-04','07':'1-05','08':'1-06','21':'1-07','22':'1-08a','23':'1-08b','24':'1-08c','20':'1-09','15':'1-10a','16':'1-10b','17':'1-10c','18':'1-10d','19':'1-10e','25':'1-11a','26':'1-11b','27':'1-11c','28':'1-11d',
 '01':'1-X01','06':'1-X02','09':'1-X03','10':'1-X04','11':'1-X05','12':'1-X06','13':'1-X07','14':'1-X08','29':'1-X09','30':'1-X10','31':'1-X11','32':'1-X12','33':'1-X13','34':'1-X14'}
for _c in CARDS:
    _c['old'] = _c['id']; _c['id'] = MAP[_c['id']]
CARDS.sort(key=lambda c: c['id'])
def slug(c):
    return '问094-%s-%s' % (c['id'], c['name'].replace('（', '').replace('）', '').replace(' ', ''))

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    jobs = []
    for c in CARDS:
        s = slug(c)
        for (suf, st, lite, probe) in [('', 'ok', False, False), ('-lite', 'ok', True, False), ('-失败', 'fail', False, False), ('-额度用尽', 'quota', False, False)]:
            hp = os.path.join(OUT, '_src', 'html', s + suf + '.html')
            os.makedirs(os.path.dirname(hp), exist_ok=True)
            io.open(hp, 'w', encoding='utf-8').write(page(c, st, lite, False))
            jobs.append((hp, os.path.join(OUT, s + suf + '.png')))
        # 探针：玻璃版和 lite 版在条纹底上
        for suf, lite in [('-p', False), ('-pl', True)]:
            hp = os.path.join(OUT, '_src', 'html', s + suf + '.html')
            io.open(hp, 'w', encoding='utf-8').write(page(c, 'ok', lite, True))
            jobs.append((hp, os.path.join(OUT, '_src', 'probe', s + suf + '.png')))
    os.makedirs(os.path.join(OUT, '_src', 'probe'), exist_ok=True)
    t0 = time.time()
    with ThreadPoolExecutor(4) as ex:
        list(ex.map(lambda j: shoot(j[0], j[1]), jobs))
    print('shots', len(jobs), 'sec', int(time.time() - t0))
    # 量高
    hs = {}
    with ThreadPoolExecutor(4) as ex:
        res = list(ex.map(lambda c: (c['id'], dump_h(os.path.join(OUT, '_src', 'html', slug(c) + '.html'))), CARDS))
    for k, v in res:
        hs[k] = v
    print('heights', json.dumps(hs, ensure_ascii=False))
    json.dump(hs, io.open(os.path.join(OUT, '_src', 'heights.json'), 'w', encoding='utf-8'))
