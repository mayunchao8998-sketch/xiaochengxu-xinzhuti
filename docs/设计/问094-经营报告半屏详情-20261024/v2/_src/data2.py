# -*- coding: utf-8 -*-
# 问094-9 第二版：数据层（全部由吨、单价推出，带断言）。只出预览，不碰小程序代码。
import sys, os
sys.path.insert(0, '/Users/machao/Desktop/小程序-新主体/docs/设计/问094-经营报告半屏详情-20261024/_src')
from gen import n2, t3, w3, p2, M, cls_of, CUR, PREV, SN, RATE_DAY

def sgn(x, f):
    return ('+' if x > 0 else '') + f(x)

def scale(rows, f):
    return [(round(t * f, 3), s, c, d) for (t, s, c, d) in rows]

def calc(cur, prev):
    def agg(ds):
        r = []
        for (t, s, c, d) in ds:
            sale = round(t * s, 2); cost = round(t * c, 2)
            r.append(dict(t=t, s=s, c=c, d=d, sale=sale, cost=cost, gross=round(sale - cost, 2), fund=round(t * d * RATE_DAY, 2)))
        return r
    A = agg(cur); B = agg(prev)
    S = lambda rows, k: round(sum(x[k] for x in rows), 2)
    D = dict(A=A, B=B, G=S(A, 'gross'), GP=S(B, 'gross'), SALE=S(A, 'sale'), SALEP=S(B, 'sale'), COST=S(A, 'cost'), COSTP=S(B, 'cost'),
             T=round(sum(x['t'] for x in A), 3), P=round(sum(x['t'] for x in B), 3), FUND=S(A, 'fund'))
    D['RATE'] = D['G'] / D['SALE'] * 100; D['RATEP'] = D['GP'] / D['SALEP'] * 100
    FX = []
    for a, b in zip(A, B):
        v_ = round((a['t'] - b['t']) * (b['s'] - b['c']), 2); p_ = round(a['t'] * (a['s'] - b['s']), 2)
        FX.append((v_, p_, round(round(a['gross'] - b['gross'], 2) - v_ - p_, 2)))  # 成本格取余，三格闭合到分
    D['FX'] = FX
    D['FXV'] = round(sum(x[0] for x in FX), 2); D['FXP'] = round(sum(x[1] for x in FX), 2); D['FXC'] = round(sum(x[2] for x in FX), 2)
    assert abs(D['FXV'] + D['FXP'] + D['FXC'] - (D['G'] - D['GP'])) < 0.0051, (D['FXV'] + D['FXP'] + D['FXC'], D['G'] - D['GP'])
    assert abs(D['FXC'] - round(-sum(a['t'] * (a['c'] - b['c']) for a, b in zip(A, B)), 2)) < 0.06, 'cost cell drift'
    assert abs(D['G'] - (D['SALE'] - D['COST'])) < 0.01
    return D

# 期间数据集：公司
PP = [(round(t * 0.93, 3), s - 9, c - 4, d + 1) for (t, s, c, d) in PREV]  # 上上周
DS = {
    '本周': calc(CUR, PREV),
    '上周': calc(PREV, PP),
    '本月': calc(scale(CUR, 3.7), scale(PREV, 3.5)),
    '自选': calc(scale(CUR, 2.6), scale(PREV, 2.4)),
}
U = 0.31
def urows(rows, f):  # 本单位：量按比例，单价按本单位口径略低
    return [(round(t * f, 3), s - 14, c - 3, d) for (t, s, c, d) in rows]
DU = {
    '本周': calc(urows(CUR, U), urows(PREV, U)),
    '上周': calc(urows(PREV, U), urows(PP, U)),
    '本月': calc(urows(CUR, U * 3.7), urows(PREV, U * 3.5)),
}
PER = {  # 期间文字、比较期、比较词
    '本周': ('10-19～10-24', '10-12～10-17', '上周'),
    '上周': ('10-12～10-17', '10-05～10-10', '上上周'),
    '本月': ('10-01～10-24', '09-01～09-24', '上月同期'),
    '自选': ('10-08～10-24', '09-21～10-07', '上一段'),
}
D0 = DS['本周']
A = D0['A']; B = D0['B']; G = D0['G']; GP = D0['GP']; SALE = D0['SALE']; SALEP = D0['SALEP']; T_t = D0['T']; P_t = D0['P']
RATE = D0['RATE']; RATEP = D0['RATEP']; FUND = D0['FUND']; AFTER = round(G - FUND, 2)
PEND = 12.600; EST = 138.000

# 在库
INV_T = [436.200, 288.700, 241.350, 168.900, 101.330]; INV_C = [3958, 3985, 3930, 4008, 4015]
INV_P = [418.680, 284.450, 233.800, 166.800, 94.470]; INV_PC = [3955, 3984, 3932, 4005, 4012]
INV_TOT = round(sum(INV_T), 3); INV_PTOT = round(sum(INV_P), 3)
INV_V = [round(t * c, 2) for t, c in zip(INV_T, INV_C)]; INV_VT = round(sum(INV_V), 2)
INV_VP = round(sum(t * c for t, c in zip(INV_P, INV_PC)), 2)
assert abs(INV_TOT - 1236.480) < 1e-6 and abs(INV_VT - 4909245.75) < 0.01
APPROVING = 24.500
AGED = [0.0, 0.0, 12.0, 27.4, 41.2]  # 库龄30天以上，其他=螺纹Φ32
assert abs(sum(AGED) - 80.6) < 1e-9

# 客户
CUS = [('太原兴业', '张建国', 238.400, 4132, 150, 210.000), ('临汾远通', '李志强', 196.300, 4108, 145, 190.500),
       ('晋中鑫达', '张建国', 171.250, 4101, 140, 160.000), ('长治盛和', '王海涛', 118.700, 4122, 135, 115.000)]
REST_T = round(T_t - sum(c[2] for c in CUS), 3); REST_P = round(P_t - sum(c[5] for c in CUS), 3)
cg = [round(c[2] * c[4], 2) for c in CUS]
REST_G = round(G - sum(cg), 2)
MGR = {}
for i, c in enumerate(CUS):
    m = MGR.setdefault(c[1], dict(t=0, p=0, g=0, cs=[]))
    m['t'] += c[2]; m['p'] += c[5]; m['g'] += cg[i]; m['cs'].append((c[0], c[2]))
for m in MGR.values():
    m['t'] = round(m['t'], 3); m['p'] = round(m['p'], 3); m['g'] = round(m['g'], 2)

# 亏损单
LOSS = [('CK-2610-0176', '长治盛和', 24.600, -3812.40, '待确认'), ('CK-2610-0191', '其余客户', 18.200, -1455.60, '待确认'), ('CK-2610-0158', '临汾远通', 9.800, -294.00, '已确认')]
LOSS_TOT = round(sum(x[3] for x in LOSS), 2); LOSS_PEND = round(sum(x[3] for x in LOSS if x[4] == '待确认'), 2)
LOSS_PREV = -3120.00
# 风险规格（在库成本高于现价）
RB = [('09-12', 15.000, 4190.00), ('09-30', 26.200, 4182.00)]
RB_T = round(sum(b[1] for b in RB), 3); RB_COST = round(sum(b[1] * b[2] for b in RB), 2); RB_AVG = RB_COST / RB_T
PX = 4065.00
RB_LOSS = round(RB_COST - RB_T * PX, 2)  # 总亏（正数）
RB2 = ('线材 Φ6.5', 18.600, 4110.00, 4095.00); RB2_LOSS = round(RB2[1] * (RB2[2] - RB2[3]), 2)

# 8 周
W_LAB = ['W37', 'W38', 'W39', 'W40', 'W41', 'W42', 'W43', 'W44']
W_G = [86420.50, 91876.30, 83205.80, 102318.40, 97904.60, 108552.20, GP, G]
W_T = [701.200, 712.800, 688.400, 756.300, 731.900, 768.500, P_t, T_t]
W_AVG = round(sum(W_G) / 8, 2)

# 保本价
BE_DIFF = [-a['fund'] for a in A]  # 两本账只差一项：资金成本（0.45 元每吨天 × 出库库龄），只在保本价里扣一次
BE_TOT = round(sum(BE_DIFF), 2); assert abs(BE_TOT + FUND) < 0.005
BE_G = round(G + BE_TOT, 2)

# 预付额度
QUOTA_USED = 5180000.00; QUOTA_ALL = 8340000.00; PREPAID = 930000.00; QUOTA_PREV = 4960000.00
assert abs(INV_VT + PREPAID - QUOTA_USED - 659245.75) < 0.01
