# -*- coding: utf-8 -*-
"""问108-P 领导板块经营视角预览生成器（P1～P6 ＋ 总览）。只出图，不碰小程序代码。
样式基底：问106 gen106.py 的 CSS（拷成 base106.css），按问108 口径改：
  半屏及半屏内各分段一律中性液态玻璃（半透明白＋背景模糊，细分隔线，不铺底色、不加色带，问110）；
  降级帧 .98 近白；品牌色只留在按钮、芯片、涨跌数字。
示例数说明：
  真数：山西翔恒商贸有限公司、太原晟泰建材有限公司等客户名、Φ16/Φ22/Φ28/Φ32×12米 四规格、预付 480 万元、价差 103、0.45 元/吨/天。
  示例数（编的，量级合理，落地以服务端为准）：各批次入库日与剩余吨与进价、各计划吨数与售价、预付批次、
      本月八张出库单、直发单、客户预付余额、已锁吨、AI 句式里的天数等。
  所有衍生数（毛利、利息、保本价、合计、预付余、缺口、占用天数……）都由示例数算出，出图前程序自检，不过不出图。
"""
import io, os, re, sys, json, subprocess, tempfile, hashlib, datetime
from decimal import Decimal, ROUND_HALF_UP
from PIL import Image, ImageChops

CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
SRC = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(SRC, '..'))
BG = (0xD6, 0xD3, 0xCD)
TODAY = datetime.date(2026, 10, 25)
RATE = 0.45          # 元/吨/天
SPREAD = 103         # 93 到太原运费 + 10 让价

N_ASSERT = [0]


def ck(cond, msg):
    N_ASSERT[0] += 1
    if not cond:
        raise AssertionError('自检失败：' + msg)


def q2(x):
    return float(Decimal(repr(float(x))).quantize(Decimal('0.01'), ROUND_HALF_UP))


def fm(x, n=2):
    return ('{:,.%df}' % n).format(x)


def wan(x):
    return '%.3f' % (round(x / 10.0) / 1000.0)      # 元 -> 万元 3 位（10 元一档，与程序自检同口径）


def u10(x):
    return int(round(x / 10.0))


def wanu(u):
    return '%.3f' % (u / 1000.0)


def age(md):
    m, d = [int(t) for t in md.split('-')]
    return (TODAY - datetime.date(2026, m, d)).days


# ================= 数据 =================
LAYERS = [  # 规格, 批次, 入库日, 剩余吨, 进价
    ('Φ16×12米', 'R-202609-003', '09-12', 52.380, 3458.00), ('Φ16×12米', 'R-202610-003', '10-08', 121.620, 3466.00),
    ('Φ22×12米', 'R-202609-005', '09-16', 43.210, 3462.00), ('Φ22×12米', 'R-202610-002', '10-03', 118.790, 3470.00),
    ('Φ28×12米', 'R-202609-007', '09-19', 66.940, 3465.00), ('Φ28×12米', 'R-202610-004', '10-12', 112.060, 3471.00),
    ('Φ32×12米', 'R-202609-004', '09-14', 32.150, 3468.00), ('Φ32×12米', 'R-202610-001', '10-01', 104.850, 3472.00),
]
SPECS = ['Φ16×12米', 'Φ22×12米', 'Φ28×12米', 'Φ32×12米']
GUIDE = {'Φ16×12米': 3570.00, 'Φ22×12米': 3573.00, 'Φ28×12米': 3578.00, 'Φ32×12米': 3575.00}
HOLD = 15   # 旧口径（指导价暂估）按固定库龄 15 天扣资金成本


def draw(spec, tons):
    left = round(tons, 3)
    out = []
    for sp, b, d, t, p in LAYERS:
        if sp != spec or left <= 0:
            continue
        use = min(left, t)
        left = round(left - use, 3)
        a = age(d)
        out.append(dict(batch=b, date=d, tons=use, price=p, age=a, cost=q2(use * p), intr=q2(use * RATE * a)))
    ck(left == 0, '库存不够出 ' + spec)
    return out


def settle(spec, tons, price):
    dr = draw(spec, tons)
    sale = q2(tons * price)
    cost = q2(sum(x['cost'] for x in dr))
    intr = q2(sum(x['intr'] for x in dr))
    gross = q2(sale - cost)
    after = q2(gross - intr)
    be = q2((cost + intr) / tons)
    wage = sum(x['tons'] * x['age'] for x in dr) / tons
    avg = cost / tons
    ck(abs(be - (avg + RATE * wage)) < 0.011, '保本价≠FIFO均价+0.45×库龄 ' + spec)
    ck(abs(sum(x['tons'] for x in dr) - tons) < 1e-9, '配层吨数 ' + spec)
    return dict(spec=spec, tons=tons, price=price, draws=dr, sale=sale, cost=cost, intr=intr, gross=gross, after=after,
                be=be, avg=avg, wage=wage, rate=gross / sale * 100)


def pool(spec):
    ls = [l for l in LAYERS if l[0] == spec]
    t = sum(l[3] for l in ls)
    v = sum(q2(l[3] * l[4]) for l in ls)
    wage = sum(l[3] * age(l[2]) for l in ls) / t
    avg = v / t
    return dict(tons=t, val=q2(v), avg=avg, wage=wage, be=avg + RATE * wage)


# ---- 计划（审批页）----
PLAN_SRC = [  # 码, 客户, 规格, 吨, 售价, 提交人, 业务经理, 提交时间, 客户预付余额(元), 该规格已锁吨
    ('JH-202610-031', '山西翔恒商贸有限公司', 'Φ22×12米', 50.000, 3690.00, '杨晓锋', '杨晓锋', '10-24 15:20', 300000.00, 20.000),
    ('JH-202610-032', '晋中保供项目部', 'Φ28×12米', 60.000, 3455.00, '王建伟', '王建伟', '10-24 16:05', 250000.00, 30.000),
    ('JH-202610-033', '临汾恒达钢构有限公司', 'Φ32×12米', 30.000, 3660.00, '杨晓锋', '杨晓锋', '10-25 08:40', 150000.00, 10.000),
    ('JH-202610-034', '吕梁鑫源钢贸有限公司', 'Φ16×12米', 40.000, 3610.00, '李文博', '李文博', '10-25 09:12', 100000.00, 140.000),
]
PLANS = []
for code, cust, spec, tons, price, by, sm, tm, bal, lock in PLAN_SRC:
    s = settle(spec, tons, price)
    s.update(code=code, cust=cust, by=by, sm=sm, tm=tm, bal=bal, lock=lock)
    s['bal_left_u'] = u10(bal) - u10(s['sale'])               # 万元三位的 10 元档，保证 预付余＝余额−本单
    s['stock'] = pool(spec)['tons']
    s['avail'] = round(s['stock'] - lock, 3)
    s['short'] = round(max(0.0, tons - s['avail']), 3)
    s['est'] = q2(tons * (price - (GUIDE[spec] - SPREAD) - RATE * HOLD))   # 旧口径：指导价暂估，采购价＝指导价−103，扣 15 天资金成本
    s['est_rate'] = s['est'] / s['sale'] * 100
    PLANS.append(s)
PL = {p['code']: p for p in PLANS}
P1PL, P2PL, P3PL, P4PL = PLANS

# ---- 亏损待确认（P1）----
LOSS = settle('Φ16×12米', 60.000, 3452.00)
LOSS.update(code='XS-202610-024', cust='太原晟泰建材有限公司', by='杨晓锋', date='2026-10-24', at='10-24 16:42')
_pp = pool('Φ16×12米')
LOSS['whole'] = q2(LOSS['sale'] - _pp['avg'] * LOSS['tons'])       # 整体：按结算前整规格平均进价
LOSS['per_ton'] = q2(LOSS['gross'] / LOSS['tons'])
LOSS['day_intr'] = q2(RATE * LOSS['tons'])                        # 每多压一天的资金成本

# ---- 资金（P2 B / P4）----
STOCK = q2(sum(q2(l[3] * l[4]) for l in LAYERS))
STOCK_T = round(sum(l[3] for l in LAYERS), 3)
DIRECT_ORD = [('ZF-202610-003', '晋中保供项目部', 40.000, 3470.00), ('ZF-202610-005', '太原晟泰建材有限公司', 60.000, 3465.00),
              ('ZF-202610-007', '大同北方建工有限公司', 20.000, 3425.00)]
DIRECT = q2(sum(q2(t * p) for _, _, t, p in DIRECT_ORD))
OUT_COST = 1280000.00
for _i in range(2000):
    _used = STOCK + OUT_COST + DIRECT
    if u10(STOCK) + u10(OUT_COST) + u10(DIRECT) == u10(_used):
        break
    OUT_COST = q2(OUT_COST + 1)
USED = q2(STOCK + OUT_COST + DIRECT)
LIMIT_U = 480000          # 480.000 万元 ＝ 4,800,000 元，以 10 元为一档
USED_U = u10(USED)
AVAIL_U = LIMIT_U - USED_U
OUT_SALE_ALL = 1341600.00
DIRECT_SALE_ALL = 436000.00
SALE_ALL = q2(OUT_SALE_ALL + DIRECT_SALE_ALL)
BATCH_SRC = [(1, '09-05', 150000), (2, '09-18', 130000), (3, '10-02', 100000), (4, '10-15', 100000)]   # 单位：10 元档（万元×1000）
BATCHES = []
_left = USED_U
for no, d, tot in BATCH_SRC:
    use = min(tot, max(0, _left))
    _left -= use
    BATCHES.append(dict(no=no, date=d, tot=tot, used=use, remain=tot - use, days=age(d)))
BATCH_DONE = {1: ('09-27', 22), 2: ('10-12', 24), 3: ('10-22', 20)}
DAILY_U = 10200         # 近 14 天提货采购额 142.800 万元，日均 10.200 万元
DAYS_LEFT = AVAIL_U // DAILY_U

# ---- 本月出库单（P4 KPI、P5 试结）----
MORD_SRC = [  # 单号, 客户, 吨, 售价, 成本价(元/吨)
    ('SJTH-202610-012', '太原晟泰建材有限公司', 28.760, 3629.50, 3466.40),
    ('SJTH-202610-014', '山西翔恒商贸有限公司', 36.479, 3634.00, 3464.10),
    ('SJTH-202610-017', '晋中保供项目部', 31.205, 3625.00, 3468.20),
    ('SJTH-202610-019', '吕梁鑫源钢贸有限公司', 25.318, 3627.50, 3467.90),
    ('SJTH-202610-021', '大同北方建工有限公司', 22.640, 3598.00, 3471.30),
    ('SJTH-202610-022', '临汾恒达钢构有限公司', 19.870, 3642.00, 3462.50),
    ('SJTH-202610-023', '晋城鑫盛物资有限公司', 27.115, 3452.00, 3470.60),
    ('SJTH-202610-025', '阳泉宏业商贸有限公司', 15.930, 3448.00, 3469.10),
]
MORD = []
for c, cu, t, p, cp in MORD_SRC:
    sale = q2(t * p)
    cost = q2(t * cp)
    MORD.append(dict(code=c, cust=cu, tons=t, price=p, sale=sale, cost=cost, gross=q2(sale - cost)))
M_TONS = round(sum(o['tons'] for o in MORD), 3)
M_SALE = q2(sum(o['sale'] for o in MORD))
M_COST = q2(sum(o['cost'] for o in MORD))
M_GROSS = q2(M_SALE - M_COST)
# 直发（本月）：搜索 10 元整数倍的值，使 万元 3 位显示的合计、差都自洽
_found = None
for ds in range(412000, 424000, 10):
    for dc in range(386000, 400000, 10):
        S = M_SALE + ds; C = M_COST + dc
        if u10(S) == u10(M_SALE) + u10(ds) and u10(C) == u10(M_COST) + u10(dc) and u10(S - C) == u10(S) - u10(C):
            _found = (float(ds), float(dc)); break
    if _found:
        break
ck(_found is not None, '本月直发找不到自洽值')
M_DSALE, M_DCOST = _found
K_SALE = q2(M_SALE + M_DSALE)
K_COST = q2(M_COST + M_DCOST)
K_GROSS = q2(K_SALE - K_COST)
K_RATE = K_GROSS / K_SALE * 100
TOP = sorted(MORD, key=lambda o: -o['gross'])[:3]
BOT = sorted(MORD, key=lambda o: o['gross'])[:3]

# ---- 撤回、已完成（P6）----
WD = dict(code='JH-202610-026', cust='太原晟泰建材有限公司', tons=15.000, price=3676.00, by='杨晓锋', role='业务经理', tm='10-25 08:55',
          reason='客户改期，暂不提货')
WD['sale'] = q2(WD['tons'] * WD['price'])
WD['pool_t'] = WD['tons']
WD['pool_u'] = u10(WD['sale'])
DONE = [  # 码, 客户, 规格, 吨, 售价, 成本价
    ('JH-202610-027', '山西翔恒商贸有限公司', 'Φ22×12米', 20.000, 3680.00, 3468.50),
    ('JH-202610-029', '吕梁鑫源钢贸有限公司', 'Φ16×12米', 25.000, 3625.00, 3461.20),
]
DN = []
for c, cu, sp, t, p, cp in DONE:
    sale = q2(t * p); cost = q2(t * cp)
    DN.append(dict(code=c, cust=cu, spec=sp, tons=t, sale=sale, cost=cost, gross=q2(sale - cost)))

TREND = {  # 近 6 个月（5～10 月）
    'tons': [412.300, 389.750, 455.120, 431.900, 468.220, M_TONS],
    'gross': [9.884, 8.452, 10.731, 9.620, 11.095, u10(M_SALE - M_COST) / 1000.0],
    'val': [219.440, 231.870, 224.150, 238.620, 229.300, u10(STOCK) / 1000.0],
}
TABLE = [  # 试结表：项目, 业务发生日, 资料收到日（元）；调整后入账＝业务发生日口径
    ('销售收入', M_SALE, q2(M_SALE - 38620.00)),
    ('采购入库', 1186540.00, 1186540.00),
    ('运费', 41230.00, 28980.00),
    ('让价', 12400.00, 12400.00),
]
TB_DIFF = [(n, a, b) for n, a, b in TABLE if abs(a - b) > 0.004]
TB_AMT = q2(sum(abs(a - b) for _, a, b in TB_DIFF))
TB_LATE = 3

AI_P1 = '这单账面亏损，压着的老货已 %d 天，每多压一天资金成本再多 %s 元，建议退回改价后再出。' % (LOSS['draws'][0]['age'], fm(LOSS['day_intr']))
AI_P5 = '预付额度快用满了：照近两周的提货速度，约 %d 天后用完，建议本周追加预付。' % DAYS_LEFT
AI_P4 = '毛利集中在前三单；晋城、阳泉低于进价，复核报价。'


# ================= 自检（数）=================
def selfcheck():
    # 层
    ck(abs(STOCK_T - sum(pool(s)['tons'] for s in SPECS)) < 1e-9, '库存吨合计')
    ck(abs(STOCK - q2(sum(pool(s)['val'] for s in SPECS))) < 0.011, '库存货值合计')
    for s in SPECS:
        p = pool(s)
        ck(abs(p['be'] - (p['avg'] + RATE * p['wage'])) < 1e-9, '规格保本价公式 ' + s)
    # 计划
    for p in PLANS:
        ck(abs(p['sale'] - p['cost'] - p['gross']) < 0.005, '毛利＝销售−成本 ' + p['code'])
        ck(abs(sum(x['cost'] for x in p['draws']) - p['cost']) < 0.005, '配层成本和 ' + p['code'])
        ck(abs(p['gross'] - p['intr'] - p['after']) < 0.005, '扣利息后 ' + p['code'])
        ck(p['bal_left_u'] == u10(p['bal']) - u10(p['sale']), '预付余 ' + p['code'])
    ck(P2PL['gross'] < 0 and P2PL['price'] < P2PL['be'], '亏损计划应低于保本价')
    ck(P4PL['short'] == 6.000, '库存缺口 6.000 吨')
    ck(P4PL['bal_left_u'] < 0, '预付不足计划')
    ck(len([p for p in PLANS if p['short'] > 0]) == 1, '只有一张库存不够')
    # 待批金额
    tot_sale = q2(sum(p['sale'] for p in PLANS))
    ck(u10(tot_sale) == sum(u10(p['sale']) for p in PLANS), '待批金额合计（万元三位）')
    ck(len([p for p in PLANS if p['gross'] < 0]) == 1, '亏损张数')
    # 亏损单
    ck(abs(LOSS['sale'] - LOSS['cost'] - LOSS['gross']) < 0.005 and LOSS['gross'] < 0, '亏损单毛利')
    ck(abs(LOSS['per_ton'] * LOSS['tons'] - LOSS['gross']) < 0.5, '亏损单每吨')
    ck(LOSS['price'] < LOSS['be'], '亏损单低于保本价')
    ck(len(LOSS['draws']) == 2, '亏损单配两层')
    # 资金
    ck(u10(STOCK) + u10(OUT_COST) + u10(DIRECT) == USED_U, '已用＝存货占用＋出库成本＋直发')
    ck(LIMIT_U - USED_U == AVAIL_U and AVAIL_U > 0, '可用＝已预付−已用')
    ck(sum(b['tot'] for b in BATCHES) == LIMIT_U, '各批合计＝已预付')
    ck(sum(b['used'] for b in BATCHES) == USED_U, '各批已用合计＝已用')
    ck(sum(b['remain'] for b in BATCHES) == AVAIL_U, '各批剩余合计＝可用')
    ck(abs(DIRECT - 415200.00) < 0.005, '直发合计')
    ck(u10(SALE_ALL) == u10(OUT_SALE_ALL) + u10(DIRECT_SALE_ALL), '累计销售')
    ck(sum(1 for b in BATCHES if b['remain'] > 0) == 1, '只有一批在用')
    # 本月
    ck(abs(M_SALE - M_COST - M_GROSS) < 0.005, '本月出库毛利')
    ck(u10(K_SALE) == u10(M_SALE) + u10(M_DSALE) and u10(K_COST) == u10(M_COST) + u10(M_DCOST), '本月销售、成本合计')
    ck(u10(K_GROSS) == u10(K_SALE) - u10(K_COST), '本月毛利＝销售−成本（万元三位）')
    ck([o['code'] for o in TOP] == [o['code'] for o in sorted(MORD, key=lambda o: o['gross'], reverse=True)[:3]], '最大三单')
    ck(all(TOP[i]['gross'] >= TOP[i + 1]['gross'] for i in range(2)) and all(BOT[i]['gross'] <= BOT[i + 1]['gross'] for i in range(2)), '三单排序')
    ck(TOP[2]['gross'] > BOT[0]['gross'] and not (set(o['code'] for o in TOP) & set(o['code'] for o in BOT)), '最大三与最小三不重合')
    ck(abs(TREND['tons'][5] - M_TONS) < 1e-9 and abs(TREND['val'][5] - u10(STOCK) / 1000.0) < 1e-9, '趋势末点＝本月')
    ck(abs(TB_AMT - 38620.00 - 12250.00) < 0.005, '试结差异金额')
    # 撤回、已完成
    ck(WD['pool_t'] == WD['tons'] and WD['pool_u'] == u10(WD['sale']), '回池')
    for d in DN:
        ck(abs(d['sale'] - d['cost'] - d['gross']) < 0.005, '已完成毛利 ' + d['code'])
    ck(DAYS_LEFT == 8, '用完天数 %s' % DAYS_LEFT)
    return ('自检通过：%d 项断言；存货占用 %s 万元（%s 吨），已用 %s 万元，可用 %s 万元，待批金额 %s 万元，亏损 1 张，'
            '库存缺口 %s 吨，本月毛利 %s 万元（出库 %s 万元），亏损单毛利 %s 元，保本价 %s 元/吨') % (
        N_ASSERT[0], wanu(u10(STOCK)), fm(STOCK_T, 3), wanu(USED_U), wanu(AVAIL_U), wan(tot_sale), fm(P4PL['short'], 3),
        wanu(u10(K_GROSS)), wan(M_GROSS), fm(LOSS['gross']), fm(LOSS['be']))


# ================= 样式 =================
EXTRA = '''
.ph{--ink:#2A251C}
.mk{position:absolute;inset:0;background:rgba(0,0,0,.30)}
.xs{position:absolute;left:0;right:0;bottom:0;border-radius:18px 18px 0 0;padding:8px 16px 28px;
 background:linear-gradient(180deg,rgba(255,255,255,.82),rgba(255,255,255,.66));backdrop-filter:blur(28px) saturate(1.4);
 box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 -4px 20px rgba(0,0,0,.12)}
.lite .xs{background:rgba(255,255,255,.98);backdrop-filter:none;box-shadow:0 -1px 0 rgba(0,0,0,.12)}
.xs .hdl{width:36px;height:4px;border-radius:2px;background:rgba(0,0,0,.18);margin:0 auto 8px}
.xs .tt{display:flex;justify-content:space-between;align-items:baseline;height:44px}
.xs .tt b{font-size:17px;font-weight:600}
.xs .tt .big{font-size:24px;font-weight:600;font-variant-numeric:tabular-nums}
.xs .tt .big i{font-style:normal;font-size:12px;color:var(--gray2);font-weight:400;margin-left:4px}
.xs .sg{border-top:.5px solid rgba(0,0,0,.12);padding:10px 0}
.xs .sg h5{font-size:12px;line-height:16px;font-weight:600;color:var(--gray);margin-bottom:6px}
.xs .sg p{font-size:15px;line-height:22px;font-weight:500}
.xs .eq2{display:grid;align-items:end}
.xs .eq2 .c .k{font-size:12px;line-height:16px;color:var(--gray);white-space:nowrap}
.xs .eq2 .c .n{font-size:15px;line-height:26px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.xs .eq2 .op{font-size:14px;line-height:26px;padding:0 3px;text-align:center;color:var(--gray)}
.xs .dl{border-top:.5px solid rgba(0,0,0,.10)}
.xs .dl.h{border-top:0}
.xs .kscr{overflow:hidden;position:relative}
.xs .rw{display:flex;justify-content:space-between;align-items:center;min-height:44px;border-top:.5px solid rgba(0,0,0,.10);font-size:14px}
.xs .rw:first-child{border-top:0}
.xs .rw .v{font-weight:600;font-variant-numeric:tabular-nums}
.xs .rw.hl{font-weight:600}
.xs .rw.sbr{padding-left:16px;color:var(--gray)}
.xs .rw.sbr .v{color:var(--ink)}
.xs .tr3{display:grid;grid-template-columns:1fr 64px 92px;align-items:center;min-height:48px;border-top:.5px solid rgba(0,0,0,.10)}
.xs .tr3.h{min-height:20px;border-top:0;font-size:12px;color:var(--gray)}
.xs .tr3>div{font-size:14px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;text-align:right;padding:0 2px}
.xs .tr3>div:first-child{text-align:left;overflow:hidden;text-overflow:ellipsis}
.xs .tr3.h>div{font-weight:400}
.xs .tr3 .cu2{font-size:12px;font-weight:400;color:var(--gray);line-height:16px;overflow:hidden;text-overflow:ellipsis}
.xs .aiL{font-size:12px;font-weight:600;color:var(--kink)}
.xs .aiT{font-size:11px;color:var(--gray2);margin-left:6px}
.xs .more{height:48px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600;color:var(--kink);border-top:.5px solid rgba(0,0,0,.12)}
.neg{color:var(--warnfg)}.pos{color:var(--kink)}
/* ---- 页面部件 ---- */
.pg2{position:absolute;left:0;right:0;top:88px;bottom:0;padding:8px 16px 0;overflow:hidden}
.pg2.nt{top:88px}
.ngr{display:grid}
.ngr .nc{padding:6px 6px;min-width:0;position:relative}
.ngr .nc+.nc{border-left:.5px solid rgba(60,50,40,.14)}
.ngr .nk{font-size:11px;line-height:16px;color:var(--gray);white-space:nowrap}
.ngr .nv{font-size:18px;line-height:26px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;margin-top:1px}
.ngr .nv.s{font-size:15px}
.ngr .nv.mut{color:var(--gray2);font-weight:500}
.ngr .nv.big{font-size:22px;line-height:30px}
.ngr.l2 .nc{border-top:.5px solid rgba(60,50,40,.12)}
.ngr .nc.hit{min-height:56px}
.ngr .nk u{text-decoration:none;color:var(--kink);position:absolute;right:4px;top:6px;font-size:13px}
.ngr.c4 .nc{padding:6px 4px}.ngr.c4 .nv{font-size:13px}
.gcard{border-radius:20px;padding:12px 16px;margin-top:12px}
.ghd{display:flex;justify-content:space-between;align-items:baseline}
.ghd b{font-size:15px;font-weight:600}
.ghd span{font-size:13px;color:var(--kink);font-weight:600}
.lpc{border-radius:20px;padding:14px 16px;margin-top:12px}
.lpc .cd1{display:flex;justify-content:space-between;align-items:baseline;font-size:13px;font-weight:600;color:var(--gray)}
.lpc .cd1 span:last-child{color:var(--kink)}
.lpc .cd2{font-size:17px;font-weight:600;line-height:26px;margin-top:4px;display:flex;justify-content:space-between;align-items:baseline}
.lpc .cd2 i{font-style:normal;font-size:13px;color:var(--gray);font-weight:500}
.lossal2{margin-top:12px;border-radius:14px;padding:10px 14px;background:linear-gradient(180deg,rgba(255,238,200,.55),rgba(246,218,160,.32));box-shadow:inset 0 0 0 .5px rgba(150,96,31,.30);font-size:14px;line-height:21px}
.lossal2 b{display:block;font-size:13px;color:var(--warnfg);margin-bottom:2px}
.lbar{position:absolute;left:16px;right:16px;bottom:24px;display:flex;gap:10px}
.lbar div{flex:1;height:48px;border-radius:24px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:500;background:rgba(255,255,255,.55);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.7),0 0 0 .5px rgba(60,50,40,.14)}
.lbar div.go{flex:1.4;color:var(--kink);font-weight:600;background:var(--krh),var(--kgp);box-shadow:var(--kshp)}
.aib{display:flex;align-items:flex-start;gap:8px;border-radius:16px;padding:10px 14px;font-size:14px;line-height:21px;margin-top:4px}
.aib .aiL{flex:none;font-size:12px;font-weight:600;color:var(--kink);line-height:21px}
.aib .aiT{flex:none;font-size:11px;color:var(--gray2);line-height:21px}
.tcard{margin-top:8px;border-radius:20px;padding:12px 8px 12px}
.tct{font-size:15px;font-weight:600;padding:0 8px 4px}
.tcrow{display:flex;align-items:center;justify-content:space-between;margin:8px 8px 0;padding-top:10px;border-top:.5px solid rgba(60,50,40,.14)}
.tcrow .a b{display:block;font-size:15px;font-weight:600;line-height:22px}
.tcrow .a span{font-size:12px;color:var(--gray)}
.tcrow .p{font-size:12px;font-weight:600;color:var(--warnfg);padding:0 10px;height:24px;line-height:24px;border-radius:12px;background:linear-gradient(180deg,rgba(255,238,200,.85),rgba(246,218,160,.55));box-shadow:0 0 0 .5px rgba(150,96,31,.35)}
.tcl{font-size:12px;font-weight:600;color:var(--gray);padding:10px 8px 0}
.seg5{margin:4px 0 0;height:44px;border-radius:14px;padding:4px;display:flex;background:linear-gradient(180deg,rgba(255,255,255,.36),rgba(255,255,255,.24));box-shadow:inset 0 1px 0 rgba(255,255,255,.8),0 4px 12px rgba(0,0,0,.06)}
.seg5 div{flex:1;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:500;color:var(--gray);border-radius:10px}
.seg5 div.on{background:#fff;color:var(--ink);font-weight:600;box-shadow:0 2px 7px rgba(0,0,0,.10)}
.seg5 sup{font-size:11px;color:var(--warnfg);margin-left:4px;font-weight:600}
.alb{display:flex;justify-content:space-between;font-size:13px;font-weight:600;color:var(--gray);margin:12px 4px 4px}
.apc{border-radius:20px;margin-top:8px;overflow:hidden}
.apc .band{padding:12px 16px 10px}
.apc .code{font-size:14px;font-weight:600;color:var(--kink);display:flex;align-items:center;gap:8px}
.apc .cust{font-size:17px;font-weight:600;line-height:26px;margin-top:2px}
.apc .by{font-size:13px;color:var(--gray);margin-top:6px}
.apc .tg{font-size:11px;font-weight:600;line-height:18px;padding:0 7px;border-radius:9px;color:var(--warnfg);background:linear-gradient(180deg,rgba(255,238,200,.85),rgba(246,218,160,.55));box-shadow:0 0 0 .5px rgba(150,96,31,.35)}
.apc .tg.r{color:var(--red);background:linear-gradient(180deg,rgba(255,226,220,.85),rgba(244,196,186,.55));box-shadow:0 0 0 .5px rgba(178,74,56,.35)}
.apc .spr{display:flex;justify-content:space-between;font-size:14px;padding:6px 16px 0}
.apc .spr b{font-weight:600}
.apc .spr i{font-style:normal;font-size:12px;color:var(--gray2);margin-left:3px}
.apc .meta2{padding:6px 16px 0;font-size:13px;color:var(--gray)}
.apc .sum2{padding:8px 16px 0}
.apc .g1{display:flex;align-items:baseline;gap:8px;font-size:14px}
.apc .g1 .gl1{color:var(--gray)}
.apc .g1 .gn{font-size:17px;font-weight:600;font-variant-numeric:tabular-nums}
.apc .g1 .gest{font-size:11px;color:var(--warnfg);font-weight:600}
.apc .g1 .grt{margin-left:auto;font-size:13px;color:var(--gray);font-variant-numeric:tabular-nums}
.apc .act{display:flex;align-items:center;gap:10px;padding:8px 16px 12px}
.apc .act .lk{flex:1;font-size:14px;font-weight:600;color:var(--kink)}
.apc .act .bt{height:44px;padding:0 20px;border-radius:22px;display:flex;align-items:center;font-size:14px;font-weight:600;background:rgba(255,255,255,.55);box-shadow:inset 0 0 0 .5px rgba(60,50,40,.2)}
.apc .act .bt.ok{color:var(--kink);background:var(--krh),var(--kgp);box-shadow:var(--kshp)}
.apc .kv3{display:grid;grid-template-columns:1fr 1.3fr 1fr;margin-top:8px}
.apc .kv3 .k{font-size:12px;line-height:16px;color:var(--gray);white-space:nowrap}
.apc .kv3 .n{font-size:16px;line-height:24px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.apc .nm3{display:grid;grid-template-columns:1fr 1.2fr 1fr;margin:8px 0 0}
.apc .nm3 .nc{padding:4px 0}
.apc .nm3 .nk{font-size:12px;line-height:16px;color:var(--gray);white-space:nowrap}
.apc .nm3 .nv{font-size:15px;line-height:22px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.apc .nm3 .nv.main{font-size:19px;line-height:26px}
.apc .nm3 .nv.ref{color:var(--gray2);font-weight:500}
.apc .nm3.top .nc:first-child{padding-left:0}
.apc .c1sum2{padding:4px 16px 0}
.apc .c1sum2 .ngr .nc{padding:4px 6px}
.apc .c1sum2 .ngr .nc:first-child{padding-left:0}
.wdk2{display:flex;justify-content:space-between;font-size:14px;padding:6px 16px 0}
.wdk2 span:first-child{color:var(--gray)}
.wdr{padding:6px 16px 0;font-size:14px;line-height:21px}
.wdw{padding:6px 16px 0;font-size:13px;color:var(--warnfg);line-height:19px}
.dn2{display:flex;justify-content:space-between;align-items:center;padding:10px 16px;border-top:.5px solid rgba(60,50,40,.14);min-height:56px}
.dn2:first-child{border-top:0}
.dn2 .a b{display:block;font-size:15px;font-weight:600;line-height:22px}
.dn2 .a span{font-size:13px;color:var(--gray)}
.dn2 .t{font-size:16px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.dn2 .t i{font-style:normal;font-size:12px;color:var(--gray2);font-weight:400;margin-left:3px}
.dn3{padding:10px 16px;border-top:.5px solid rgba(60,50,40,.14)}
.dn3:first-child{border-top:0}
.dn3 .h1{display:flex;justify-content:space-between;align-items:baseline}
.dn3 .h1 b{font-size:15px;font-weight:600}
.dn3 .cu3{font-size:13px;color:var(--gray);margin-top:2px}
.dn3 .ngr{margin-top:6px}
.dn3 .ngr .nc{padding:4px 8px}
.dn3 .ngr .nc:first-child{padding-left:0}
.fring2{display:flex;align-items:center;gap:16px;margin-top:10px}
.rg{width:104px;height:104px;border-radius:50%;flex:none;position:relative}
.rg::after{content:"";position:absolute;inset:11px;border-radius:50%;background:rgba(246,244,240,.92)}
.rg .rc{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:1}
.rg .rc b{font-size:20px;font-weight:600;font-variant-numeric:tabular-nums}
.rg .rc span{font-size:12px;color:var(--gray)}
.rdet{flex:1}
.rdet .r1{display:flex;justify-content:space-between;align-items:baseline;min-height:36px;border-top:.5px solid rgba(60,50,40,.12)}
.rdet .r1:first-child{border-top:0}
.rdet .r1 span:first-child{font-size:13px;color:var(--gray)}
.rdet .r1 b{font-size:16px;font-weight:600;font-variant-numeric:tabular-nums}
.rdet .r1 b.big{font-size:20px}
.rdet .r1 i{font-style:normal;font-size:11px;color:var(--gray2);margin-left:2px;font-weight:400}
.rdet .r1 u{text-decoration:none;color:var(--kink);margin-left:4px;font-size:12px}
.frow2{display:grid;grid-template-columns:repeat(3,1fr);margin-top:10px;border-top:.5px solid rgba(60,50,40,.14);padding-top:10px}
.frow2>div{padding:0 8px;min-height:44px}
.frow2>div+div{border-left:.5px solid rgba(60,50,40,.14)}
.frow2 .a{font-size:19px;font-weight:600;font-variant-numeric:tabular-nums;line-height:28px}
.frow2 .b{font-size:12px;color:var(--gray);white-space:nowrap}
.frow2 .b u{text-decoration:none;color:var(--kink);margin-left:2px}
.dnv{font-size:14px;line-height:22px;padding:2px 0}
.mrow2{display:flex;align-items:center;justify-content:space-between;height:44px;margin-top:4px}
.mrow2 .mt{font-size:17px;font-weight:600}
.mrow2 .ar{width:44px;height:44px;display:flex;align-items:center;justify-content:center;font-size:20px;color:var(--gray)}
.mrow2 .chp{height:36px;padding:0 16px;border-radius:18px;display:flex;align-items:center;font-size:14px;font-weight:600;color:var(--kink);background:var(--krh),var(--kgs);box-shadow:var(--ksht)}
.trg3{display:grid;grid-template-columns:repeat(3,1fr);margin-top:6px}
.trg3>div{padding:0 8px;min-width:0}
.trg3>div+div{border-left:.5px solid rgba(60,50,40,.14)}
.trg3 .k{font-size:12px;line-height:16px;color:var(--gray);white-space:nowrap}
.trg3 .v{font-size:17px;font-weight:600;line-height:26px;font-variant-numeric:tabular-nums}
.trg3 svg{display:block;width:100%;height:36px;margin-top:2px}
.trg3 .x{display:flex;justify-content:space-between;font-size:11px;color:var(--gray2)}
.sec3{font-size:15px;font-weight:600;margin:4px 0 2px}
.t4{display:grid;grid-template-columns:1fr 68px 96px;align-items:center;min-height:48px;border-top:.5px solid rgba(0,0,0,.10)}
.t4.h{min-height:20px;border-top:0;font-size:12px;color:var(--gray)}
.t4>div{font-size:14px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;text-align:right;padding:0 2px}
.t4>div:first-child{text-align:left;overflow:hidden;text-overflow:ellipsis}
.t4.h>div{font-weight:400}
.t4 .cu2{font-size:12px;font-weight:400;color:var(--gray);line-height:16px;overflow:hidden;text-overflow:ellipsis}
.t4.s>div{font-size:13px;color:var(--gray);font-weight:600}
.tbl4{display:grid;grid-template-columns:1fr 1fr 1fr 1fr;align-items:center;min-height:40px;border-top:.5px solid rgba(0,0,0,.10);font-size:13px;font-variant-numeric:tabular-nums}
.tbl4.h{border-top:0;min-height:22px;font-size:12px;color:var(--gray)}
.tbl4>div{text-align:right;white-space:nowrap;font-weight:600;padding:0 2px}
.tbl4>div:first-child{text-align:left}
.tbl4.h>div{font-weight:400}
.hdr2{display:flex;justify-content:space-between;align-items:center;margin-top:6px}
.bk2{padding:2px 16px}
.bk2 .bi{padding:10px 0;border-top:.5px solid rgba(60,50,40,.14)}
.bk2 .bi:first-child{border-top:0}
.bk2 .bh{display:flex;align-items:baseline;gap:8px}
.bk2 .bh b{font-size:15px;font-weight:600}
.bk2 .bh span{font-size:13px;color:var(--gray)}
.bk2 .bh .rm{margin-left:auto;font-size:19px;font-weight:600;color:var(--ink);font-variant-numeric:tabular-nums}
.bk2 .bh .rm i{font-style:normal;font-size:12px;color:var(--gray2);font-weight:400;margin-left:3px}
.bk2 .bdone{display:flex;align-items:baseline;gap:8px;font-size:14px}
.bk2 .bdone .r{margin-left:auto;font-weight:600;font-variant-numeric:tabular-nums}
.bk2 .bs{font-size:12px;color:var(--gray);margin-top:2px}
.sec0{font-size:13px;font-weight:600;color:var(--gray);margin:14px 4px 6px}
.ov2 .row2{display:flex;gap:28px;align-items:flex-start;margin-bottom:34px}
.ov2 .cl{display:flex;gap:10px;flex-wrap:wrap;align-items:flex-start}
.ov2 .tt2{font-size:14px;font-weight:700;margin-bottom:4px}
.ov2 .cp{font-size:12px;font-weight:600;color:#4A463F;margin-bottom:4px}
.col{display:flex;flex-direction:column;gap:14px}
.grid3{display:grid;grid-template-columns:repeat(3,375px);gap:20px 22px;align-items:start}
.notes{font-size:12px;line-height:19px;color:#4A463F;margin:6px 0 16px;max-width:1500px}
.notes b{margin-right:6px}
'''
GLASS = io.open('/Users/machao/Desktop/小程序-新主体/docs/设计/问111-半屏液态玻璃与讲解版式-20261025/_共用/glass_sheet.css', encoding='utf-8').read()
G_CSS = '''
.mk2{position:absolute;inset:0;background:rgba(20,22,26,.18)}
.sw{position:absolute;left:0;right:0;bottom:0}
.gs{padding:8px 16px 28px;color:var(--ink)}
.gs .hdl{width:36px;height:4px;border-radius:2px;background:rgba(60,60,60,.22);margin:0 auto}
.gs .gh{display:flex;justify-content:space-between;align-items:baseline;height:48px;padding-top:12px}
.gs .gh b{font-size:17px;font-weight:600}
.gs .gh .big{font-size:24px;font-weight:600;font-variant-numeric:tabular-nums}
.gs .gh .big i{font-style:normal;font-size:12px;color:var(--gray2);font-weight:400;margin-left:4px}
.gs .gp{margin-top:8px;padding:12px}
.gs .gu{font-size:12px;line-height:16px;color:var(--gray);margin-bottom:4px}
.gs .geq{display:grid;align-items:end}
.gs .geq .k{font-size:12px;line-height:16px;color:var(--gray)}
.gs .geq .n{font-size:15px;line-height:24px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.gs .geq .op{font-size:16px;line-height:24px;text-align:center;color:var(--gray);padding:0 4px}
.gs .pos{color:var(--kink)}.gs .neg{color:#A4553F}
.gchip{display:inline-flex;align-items:center;height:24px;padding:0 8px;border-radius:12px;font-size:12px;font-weight:600;color:var(--ink);white-space:nowrap;
 background:rgba(255,255,255,.62);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 .5px rgba(60,64,72,.22),0 1px 3px rgba(40,44,52,.08)}
.gchip.ai{color:var(--kink);padding:0 10px;flex:none;background:var(--krh),var(--kgs);box-shadow:var(--ksht)}
.gwhy{display:flex;gap:8px;align-items:flex-start;font-size:14px;line-height:24px;font-weight:500;margin-bottom:8px}
.gdr{padding:6px 0 4px}
.gdr .l1{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
.gdr .lb{font-size:13px;line-height:18px;font-weight:600}
.gdr .lb small{display:block;font-size:12px;line-height:16px;color:var(--gray);font-weight:400}
.gdr .vv{font-size:13px;line-height:18px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--kink)}
.gdr .vv.neg{color:#A4553F}
.gdr .t{position:relative;height:12px;margin-top:4px}
.gdr .t i{position:absolute;top:2px;height:8px;border-radius:4px}
.gdr .t u{position:absolute;top:0;bottom:0;width:1px;background:rgba(60,60,60,.38)}
.gg{font-size:12px;line-height:16px;font-weight:600;color:var(--gray);margin-top:8px}
.gsb{display:flex;gap:2px;height:16px;border-radius:8px;overflow:hidden}
.gsb i{display:block;min-width:2px}
.glg{display:grid;grid-template-columns:1fr 1fr;gap:8px 12px;margin-top:12px}
.glg .k{font-size:12px;line-height:16px;color:var(--gray);white-space:nowrap;display:flex;align-items:center;gap:4px}
.glg .k b{display:block;width:8px;height:8px;border-radius:4px;flex:none}
.glg .n{font-size:15px;line-height:22px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.gnd{display:grid;grid-template-columns:repeat(3,1fr)}
.gnd .nd{position:relative;padding-top:28px}
.gnd .nd i{position:absolute;top:0;left:0;width:20px;height:20px;border-radius:10px;font-style:normal;font-size:12px;line-height:20px;text-align:center;color:#fff;font-weight:600}
.gnd .nd::before{content:"";position:absolute;top:9px;left:24px;right:4px;height:2px;border-radius:1px;background:rgba(118,112,104,.28)}
.gnd .nd:last-child::before{display:none}
.gnd .nd.done i{background:#3E9A9C}
.gnd .nd.done::before{background:#3E9A9C}
.gnd .nd.cur i{background:#fff;box-shadow:inset 0 0 0 2px #3E9A9C,0 0 0 4px rgba(62,154,156,.22)}
.gnd .nd.todo i{box-shadow:inset 0 0 0 2px rgba(118,112,104,.42)}
.gnd .nl{font-size:14px;line-height:20px;font-weight:600}
.gnd .nd.cur .nl{color:var(--kink)}
.gnd .ns{font-size:12px;line-height:16px;color:var(--gray)}
.gsrc{display:grid;column-gap:4px;align-items:center;min-height:52px;border-top:.5px solid rgba(60,60,60,.12)}
.gsrc.h{min-height:32px;border-top:0;font-size:12px;line-height:14px;color:var(--gray);align-items:end;padding-bottom:4px}
.gsrc>div{text-align:right;font-size:13px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;min-width:0}
.gsrc.h>div{font-weight:400;white-space:normal}
.gsrc>div:first-child{text-align:left;white-space:normal}
.gsrc.tt{min-height:44px;border-top:.5px solid rgba(60,60,60,.34)}
.gsrc .sb2{display:block;font-size:12px;line-height:16px;color:var(--gray);font-weight:400;margin-top:2px}
.gsrc .mb{display:block;height:4px;border-radius:2px;margin:4px 0 0 auto;background:rgba(62,154,156,.72)}
.gs .ngr .nk{font-size:12px}
.gs .ngr .nc+.nc{border-left-color:rgba(60,60,60,.14)}
.gs .ngr.l2 .nc{border-top-color:rgba(60,60,60,.12)}
.gs .geq.gq1 .n{font-size:13px}
.gs .geq.gq2 .n{font-size:12px;letter-spacing:-.3px}
.gs .gp.gw{padding:12px 6px}
.gs .geq.gq1 .op,.gs .geq.gq2 .op{font-size:13px}
.gs .geq.gq1 .op,.gs .geq.gq2 .op{padding:0 2px}
.gs .geq.gq1 .k,.gs .geq.gq2 .k{font-size:11px}
.gs .kscr{overflow:hidden;position:relative}
.gs .more{height:48px;margin-top:8px;border-radius:24px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600;color:var(--kink)}
.gs .gbtn{background:var(--krh),var(--kgp);box-shadow:var(--kshp)}
'''
CSS = io.open(os.path.join(SRC, 'base106.css'), encoding='utf-8').read() + EXTRA + GLASS + G_CSS


# ================= 部件 =================
def ph(inner, H=812, lite=False, cls=''):
    return '<div class="ph%s%s" style="height:%dpx">%s</div>' % (' lite' if lite else '', (' ' + cls) if cls else '', H, inner)


def sb(title=''):
    return '<div class=sb><span>9:41</span><span>●●● 71</span></div><div class=nav>%s</div><div class=cap2></div>' % title


def tabbar(on):
    t = ''
    for n in ['审批', '看板', '流水', '我的']:
        t += '<span class=%s>%s</span>' % ('on' if n == on else '', n)
    return '<div class=tb>' + t + '</div>'


def ngr(cells, cols=None, cls='', hit=False):
    """数格：标签在上、数字在下、列对齐。cells: (标签, 值, 附加类[, 标签尾])"""
    n = len(cells)
    cols = cols or n
    h = '<div class="ngr %s" style="grid-template-columns:repeat(%d,1fr)">' % (cls, cols)
    for c in cells:
        k, v = c[0], c[1]
        xc = c[2] if len(c) > 2 else ''
        tail = ('<u>%s</u>' % c[3]) if len(c) > 3 and c[3] else ''
        h += '<div class="nc%s"><div class=nk>%s%s</div><div class="nv %s">%s</div></div>' % (' hit' if hit else '', k, tail, xc, v)
    return h + '</div>'


def red(v):
    return 'neg' if v < 0 else ''


def mask():
    return '<div class=mk></div>'


def xs(inner, lite=False, H=None):
    st = (' style="height:%dpx"' % H) if H else ''
    return '<div class=xs%s><div class=hdl></div>%s</div>' % (st, inner)


def explain(name, big, unit, formula, eq, src, ex='', ai=None):
    """讲解半屏：标题＋大数；公式一行；代入（数格带运算符）；来源列表。各分段之间细分隔线，不铺底色。
    eq: [(标签, 值, cls), op, (标签, 值, cls), ...]；src: (列定义, 行, 合计行) 其中列定义为 [(标题, 栏宽)]。"""
    cols = ''
    for e in eq:
        cols += ' auto' if isinstance(e, str) else ' 1fr'
    eqh = '<div class=eq2 style="grid-template-columns:%s">' % cols.strip()
    for e in eq:
        if isinstance(e, str):
            eqh += '<div class=op>%s</div>' % e
        else:
            eqh += '<div class=c><div class=k>%s</div><div class="n %s">%s</div></div>' % (e[0], e[2] if len(e) > 2 else '', e[1])
    eqh += '</div>'
    head, rows, tot = src
    gt = ' '.join(w for _, w in head)
    sh = '<div class="dl h" style="grid-template-columns:%s">%s</div>' % (gt, ''.join('<div>%s</div>' % t for t, _ in head))
    sr = ''
    for r in rows:
        sr += '<div class=dl style="grid-template-columns:%s">%s</div>' % (gt, ''.join('<div>%s</div>' % x for x in r))
    if tot:
        sr += '<div class=dl style="grid-template-columns:%s;border-top:.5px solid rgba(0,0,0,.30)">%s</div>' % (gt, ''.join('<div>%s</div>' % x for x in tot))
    return ('<div class=tt><b>%s</b><span class=big>%s<i>%s</i></span></div>'
            '<div class=sg><h5>公式</h5><p>%s</p></div>'
            '<div class=sg><h5>代入</h5>%s</div>'
            '<div class=sg><h5>来源</h5>%s%s</div>%s') % (name, big, unit, formula, eqh, sh, sr, ex)


# ================= 改前／改后 页面 =================
def lp_old():
    L = LOSS
    text = '账面亏 %s 元，整体亏 %s 元，至少卖到 %s 元/吨' % (fm(-L['gross']), fm(-L['whole']), fm(L['be']))
    cells = [('结算毛利', '-' + fm(-L['gross']), 'neg'), ('每吨', '-' + fm(-L['per_ton']), 'neg'), ('保本价 元/吨', fm(L['be']), '')]
    return ph(sb('待我确认') + '<div class=pg2>'
              '<div class="lpc glass"><div class=cd1><span>%s · %s · %s</span><span>出处 ›</span></div>'
              '%s</div>'
              '<div class=lossal2><b>亏损结算</b>%s</div></div>'
              '<div class=lbar><div>加一句备注</div><div>退回</div><div class=go>知道亏，照出</div></div>'
              % (L['code'], L['by'], L['cust'], ngr(cells, 3).replace('style=\"grid', 'style=\"margin-top:8px;grid'), text))


def lp_new(sheet=False, lite=False):
    L = LOSS
    cells1 = [('结算毛利（元）', fm(L['gross']), 'neg', '›'), ('每吨（元/吨）', fm(L['per_ton']), 'neg', '›'), ('保本价（元/吨）', fm(L['be']), '', '›')]
    cells2 = [('整体盈亏（元）', fm(L['whole']), 'neg', '›'), ('业务日期', L['date'], 's'), ('送审时间', L['at'], 's')]
    inner = (sb('待我确认') + '<div class=pg2>'
             '<div class="aib gl"><span class=aiL>混元</span><span>%s</span><span class=aiT>句式示意</span></div>'
             '<div class="lpc glass"><div class=cd1><span>%s</span><span>出处 ›</span></div>'
             '<div class=cd2>%s<i>%s 提交</i></div>'
             '<div style="margin-top:8px">%s</div><div style="margin-top:2px">%s</div></div></div>'
             '<div class=lbar><div>加一句备注</div><div>退回</div><div class=go>知道亏，照出</div></div>'
             % (AI_P1, L['code'], L['cust'], L['by'], ngr(cells1, 3, hit=True), ngr(cells2, 3, 'l2', hit=True)))
    if sheet:
        d = L['draws']
        rows = [[x['batch'], x['date'], fm(x['tons'], 3), fm(x['price']), fm(x['cost'])] for x in d]
        tot = ['合计', '', fm(L['tons'], 3), fm(L['cost'] / L['tons']), fm(L['cost'])]
        body = gross_sheet('结算毛利', L, node=True)
        inner += put_sheet(body, lite)
    return ph(inner, lite=lite)


def g01_card(arrows):
    p = P1PL
    pp = pool(p['spec'])
    a = '›' if arrows else ''
    cells = [('本单毛利' + (' ›' if arrows else ''), fm(p['gross']), '', ''), ('压库利息' + (' ›' if arrows else ''), fm(p['intr']), '', ''),
             ('扣利息后' + (' ›' if arrows else ''), fm(p['after']), '', ''), ('保本价' + (' ›' if arrows else ''), fm(pp['be']), '', '')]
    subs = ['先进先出', '元', '元', '整规格']
    h = '<div class="gcard glass"><div class=ghd><b>盈亏对照%s</b><span>出处 ›</span></div>'.replace('%s', '（先进先出）' if arrows else ' · 先进先出') + '<div class="ngr c4" style="grid-template-columns:repeat(4,1fr);margin-top:6px">'
    for (k, v, c, _), s in zip(cells, subs):
        h += '<div class="nc%s"><div class=nk>%s</div><div class="nv s">%s</div><div class=nk>%s</div></div>' % (' hit' if arrows else '', k, v, s)
    h += '</div>'
    for k, v in [('运费', '93.00 元/吨'), ('最低能卖到', fm(p['be']) + ' 元/吨'), (p['spec'] + ' 销售', fm(p['price']) + ' 元/吨')]:
        h += '<div class=rw2 style="display:flex;justify-content:space-between;font-size:14px;min-height:36px;align-items:center;border-top:.5px solid rgba(60,50,40,.12);margin-top:0"><span>%s</span><b>%s</b></div>' % (k, v)
    return h + '</div>'


def detail_page(arrows, with_sheet=None, lite=False):
    p = P1PL
    inner = (sb('计划详情') + '<div class=pg2 style="top:88px">' + g01_card(arrows) +
             '<div class="gcard glass" style="margin-top:12px">'
             '<div style="display:flex;justify-content:space-between;min-height:40px;align-items:center;font-size:14px"><span>客户</span><b>%s</b></div>'
             '<div style="display:flex;justify-content:space-between;min-height:40px;align-items:center;font-size:14px;border-top:.5px solid rgba(60,50,40,.12)"><span>合计（吨）</span><b>%s</b></div></div></div>'
             % (p['cust'], fm(p['tons'], 3)))
    if with_sheet:
        inner += put_sheet(with_sheet, lite)
    return ph(inner, lite=lite)


def ring_style(pct):
    return 'background:conic-gradient(#3E9A9C 0 %.1f%%,rgba(118,112,104,.18) %.1f%% 100%%)' % (pct, pct)


def fund_card(arrows):
    pct = USED_U / LIMIT_U * 100
    a = (lambda s: ' ›') if arrows else (lambda s: '')
    uarr = '<u>›</u>' if arrows else ''
    return ('<div class="gcard glass"><div class=ghd><b>预付额度</b></div>'
            '<div class=fring2><div class=rg style="%s"><div class=rc><b>%.0f%%</b><span>已用</span></div></div>'
            '<div class=rdet>'
            '<div class=r1><span>可用%s</span><b class=big>%s<i>万元</i></b></div>'
            '<div class=r1><span>已用%s</span><b>%s<i>万元</i></b></div>'
            '<div class=r1><span>已预付%s</span><b>%s<i>万元</i></b></div></div></div>'
            '<div class=frow2><div><div class=a>%s</div><div class=b>存货占用（万元）%s</div></div>'
            '<div><div class=a>%s</div><div class=b>累计销售（万元）%s</div></div>'
            '<div><div class=a>%s</div><div class=b>直发金额（万元）%s</div></div></div></div>') % (
        ring_style(pct), pct, uarr, wanu(AVAIL_U), uarr, wanu(USED_U), uarr, wanu(LIMIT_U),
        wanu(u10(STOCK)), uarr, wanu(u10(SALE_ALL)), uarr, wanu(u10(DIRECT)), uarr)


def board_page(arrows, sheet=None, H=812, lite=False, scr=''):
    inner = sb('看板') + '<div class=pg2>' + fund_card(arrows) + '</div>' + tabbar('看板')
    if sheet:
        inner += put_sheet(sheet, lite)
    return ph(inner, H, lite)


# ---- 问111-C：半屏液态玻璃＋图形化版式（共用材质 glass_sheet.css）----
N2 = [0]
WHY = []
GSUM = []
TEAL = '#3E9A9C'
OCHRE = '#A4553F'
MARK = '<!--g-->'


def ck2(cond, msg):
    N2[0] += 1
    if not cond:
        raise AssertionError('自检失败：' + msg)


def gmask():
    return '<div class=mk2></div>'


def gsheet(inner, lite=False):
    return '<div class=sw><div class="gs%s"><div class=hdl></div>%s</div></div>' % (' lite' if lite else '', inner)


def put_sheet(body, lite=False):
    if body.startswith(MARK):
        return gmask() + gsheet(body[len(MARK):], lite)
    return mask() + xs(body, lite)


def gchip(t):
    return '<span class=gchip>%s</span>' % t


def ghead(name, big, unit):
    return '<div class=gh><b>%s</b><span class=big>%s<i>%s</i></span></div>' % (name, big, unit)


def geq(parts, unit=''):
    """等式条：数字块标签上、数字下，块间运算符。"""
    cols = ' '.join('auto' if isinstance(e, str) else 'minmax(0,1fr)' for e in parts)
    dn = ' gq2' if len(parts) >= 9 else (' gq1' if len(parts) >= 7 else '')
    h = '<div class="gp gs-pane%s">' % (' gw' if dn else '')
    if unit:
        h += '<div class=gu>%s</div>' % unit
    h += '<div class="geq%s" style="grid-template-columns:%s">' % (dn, cols)
    for e in parts:
        if isinstance(e, str):
            h += '<div class=op>%s</div>' % e
        else:
            h += '<div class=c><div class=k>%s</div><div class="n %s">%s</div></div>' % (e[0], e[2] if len(e) > 2 else '', e[1])
    return h + '</div></div>'


def gsum(name, parts, total, tol=0.011):
    GSUM.append(name)
    ck2(abs(sum(parts) - total) <= tol, '对平失败：%s  各项和 %s ≠ 总数 %s' % (name, sum(parts), total))


def gwhy(text, ai=False):
    ck2(len(text) <= 28, '一句超 28 字（%d）：%s' % (len(text), text))
    WHY.append(text)
    tag = '<span class="gchip ai">混元</span>' if ai else ''
    return '<div class=gwhy>%s<span>%s</span></div>' % (tag, text)


def gdiv(items):
    """以 0 为轴的发散横条（正青瓷、负赭红，长度按比例）；也用作横条排行。items: (标签, 副标, 数值, 文字) 或分组标题字符串。"""
    vals = [it[2] for it in items if not isinstance(it, str)]
    pos = max([v for v in vals if v > 0] or [0])
    neg = max([-v for v in vals if v < 0] or [0])
    span = (pos + neg) or 1
    ax = neg / span * 100.0
    h = '<div class=gfx>'
    for it in items:
        if isinstance(it, str):
            h += '<div class=gg>%s</div>' % it
            continue
        lab, sub, v, txt = it
        w = abs(v) / span * 100.0
        left = ax if v >= 0 else ax - w
        col = TEAL if v >= 0 else OCHRE
        h += ('<div class=gdr><div class=l1><span class=lb>%s%s</span><span class="vv%s">%s</span></div>'
              '<div class=t><u style="left:%.2f%%"></u><i style="left:%.2f%%;width:%.2f%%;background:%s"></i></div></div>'
              % (lab, ('<small>%s</small>' % sub) if sub else '', '' if v >= 0 else ' neg', txt, ax, left, w, col))
    return h + '</div>'


def gstack(segs, hl=None):
    """堆叠条：segs (标签, 数值, 文字)；hl 为高亮标签集合（青瓷深浅），其余中性灰；下接数格图例。"""
    hi = [i for i, s in enumerate(segs) if hl is None or s[0] in hl]
    h = '<div class=gfx><div class=gsb>'
    lg = ''
    for i, (lab, v, txt) in enumerate(segs):
        if i in hi:
            col = 'rgba(62,154,156,%.2f)' % max(1.0 - 0.2 * hi.index(i), .35)
        else:
            col = 'rgba(118,112,104,.30)'
        h += '<i style="flex:%s;background:%s"></i>' % (v, col)
        lg += '<div class=lgc><div class=k><b style="background:%s"></b>%s</div><div class=n>%s</div></div>' % (col, lab, txt)
    return h + '</div><div class=glg>%s</div></div>' % lg


def gnode(steps):
    h = '<div class="gfx gnd">'
    for lab, sub, st in steps:
        h += '<div class="nd %s"><i>%s</i><div class=nl>%s</div><div class=ns>%s</div></div>' % (st, '✓' if st == 'done' else '', lab, sub)
    return h + '</div>'


def mbar(frac, left=False):
    return '<span class="mb gfx" style="width:%.1f%%%s"></span>' % (frac * 100, ';margin-left:0' if left else '')


def gsrc(head, rows, tot=None):
    """来源单据表：首列为单据芯片＋副行，行高 ≥52px（整行可点开单据）。"""
    gt = ' '.join(w for _, w in head)
    h = '<div class="gp gs-pane"><div class="gsrc h" style="grid-template-columns:%s">%s</div>' % (gt, ''.join('<div>%s</div>' % t for t, _ in head))
    for r in rows:
        h += '<div class=gsrc style="grid-template-columns:%s">%s</div>' % (gt, ''.join('<div>%s</div>' % x for x in r))
    if tot:
        h += '<div class="gsrc tt" style="grid-template-columns:%s">%s</div>' % (gt, ''.join('<div>%s</div>' % x for x in tot))
    return h + '</div>'


def pane(*parts):
    return '<div class="gp gs-pane">' + ''.join(parts) + '</div>'


# ---- 讲解半屏内容 ----
def gross_sheet(name, o, node=False):
    per = o['gross'] / o['tons']
    n = {1: '一', 2: '两', 3: '三'}[len(o['draws'])]
    txt = ('卖价压过%s批进价，每吨多赚 %s 元。' % (n, fm(per))) if o['gross'] >= 0 else ('卖价低于%s批进价，每吨亏 %s 元。' % (n, fm(-per)))
    gsum(name + ' ' + o['code'] + '：销售−成本＝毛利', [o['sale'], -o['cost']], o['gross'], 0.005)
    rows = []
    tmax = max(x['tons'] for x in o['draws'])
    for x in o['draws']:
        rows.append([gchip(x['batch']) + '<span class=sb2>%s</span>' % x['date'], fm(x['tons'], 3) + mbar(x['tons'] / tmax), fm(x['price']), fm(x['cost'])])
    tot = ['合计', fm(o['tons'], 3), fm(o['cost'] / o['tons']), fm(o['cost'])]
    cls = 'pos' if o['gross'] >= 0 else 'neg'
    body = (MARK + ghead(name, fm(o['gross']), '元') +
            geq([('销售金额（元）', fm(o['sale'])), '−', ('FIFO 成本（元）', fm(o['cost'])), '＝', (name + '（元）', fm(o['gross']), cls)]) +
            pane(gwhy(txt), gdiv([('销售金额', '', o['sale'], fm(o['sale'])), ('FIFO 成本', '', -o['cost'], fm(-o['cost'])), (name, '', o['gross'], fm(o['gross']))])))
    if node:
        body += pane(gnode([('提交', o['at'] + ' ' + o['by'], 'done'), ('等我放行', '待确认', 'cur'), ('放行／退回', '待选', 'todo')]))
    body += gsrc([('批次／入库日', '104px'), ('吨', '46px'), ('进价（元/吨）', '58px'), ('成本（元）', '1fr')], rows, tot)
    return body


def sheet_plan_gross():
    return gross_sheet('本单毛利', P1PL)


def sheet_stock():
    sp_val = [(sp, pool(sp)['val']) for sp in SPECS]
    gsum('存货占用：四规格货值之和', [v for _, v in sp_val], STOCK, 0.011)
    gsum('存货占用：八层货值之和', [q2(l[3] * l[4]) for l in LAYERS], STOCK, 0.011)
    tmax = max(l[3] for l in LAYERS)
    rows = [[gchip(b) + '<span class=sb2>%s</span>' % sp, fm(t, 3) + mbar(t / tmax), fm(pr), fm(q2(t * pr))] for sp, b, d, t, pr in LAYERS]
    tot = ['合计', fm(STOCK_T, 3), fm(STOCK / STOCK_T), fm(STOCK)]
    return (MARK + ghead('存货占用', wanu(u10(STOCK)), '万元') +
            geq([('剩余吨（吨）', fm(STOCK_T, 3)), '×', ('FIFO 均价（元/吨）', fm(STOCK / STOCK_T)), '＝', ('存货占用（万元）', wanu(u10(STOCK)), 'pos')]) +
            pane(gwhy('八层库存，加权均价 %s 元/吨。' % fm(STOCK / STOCK_T)),
                 gstack([(sp + '（元）', v, fm(v)) for sp, v in sp_val])) +
            gsrc([('批次／规格', '104px'), ('剩余吨', '50px'), ('进价（元/吨）', '56px'), ('货值（元）', '1fr')], rows, tot))


def comp480(hl):
    segs = [('存货占用（万元）', u10(STOCK), wanu(u10(STOCK))), ('出库成本（万元）', u10(OUT_COST), wanu(u10(OUT_COST))),
            ('直发（万元）', u10(DIRECT), wanu(u10(DIRECT))), ('可用（万元）', AVAIL_U, wanu(AVAIL_U))]
    gsum('资金卡构成：存货占用＋出库成本＋直发＋可用＝已预付（万元三位）', [s[1] for s in segs], LIMIT_U, 0)
    return gstack(segs, hl)


def batch_rows():
    rows = []
    for b in BATCHES:
        rows.append([gchip('第 %d 批' % b['no']) + '<span class=sb2>%s</span>' % b['date'], wanu(b['tot']),
                     wanu(b['used']) + mbar(b['used'] / b['tot']), wanu(b['remain'])])
    return rows


def sheet_avail():
    return (MARK + ghead('可用', wanu(AVAIL_U), '万元') +
            geq([('已预付（万元）', wanu(LIMIT_U)), '−', ('已用（万元）', wanu(USED_U)), '＝', ('可用（万元）', wanu(AVAIL_U), 'pos')]) +
            pane(gwhy('按日均 %s 万，约 %d 天用完。' % (wanu(DAILY_U), DAYS_LEFT)), comp480({'可用（万元）'})) +
            gsrc([('批次／打款日', '88px'), ('共（万元）', '1fr'), ('已用（万元）', '1fr'), ('余（万元）', '1fr')], batch_rows(),
                 ['合计', wanu(LIMIT_U), wanu(USED_U), wanu(AVAIL_U)]))


def gshare_rows(rows, total):
    """两列来源表：名称＋占比条 | 金额。"""
    out = []
    for name, v in rows:
        out.append([name + mbar(v / total, True), wanu(v)])
    return out


def sheet_used():
    u = u10(STOCK) + u10(OUT_COST) + u10(DIRECT)
    pc = u10(STOCK) / u * 100
    pd = u10(DIRECT) / u * 100
    ck2(u == USED_U, '已用三项之和')
    rows = [('在库货（存货占用）', u10(STOCK)), ('已出库货成本', u10(OUT_COST)), ('直发采购', u10(DIRECT))]
    return (MARK + ghead('已用', wanu(USED_U), '万元') +
            geq([('存货占用', wanu(u10(STOCK))), '＋', ('出库成本', wanu(u10(OUT_COST))), '＋', ('直发', wanu(u10(DIRECT))), '＝', ('已用', wanu(USED_U), 'pos')], '万元') +
            pane(gwhy('在库货占已用的 %.1f%%，直发占 %.1f%%。' % (pc, pd)),
                 comp480({'存货占用（万元）', '出库成本（万元）', '直发（万元）'})) +
            gsrc([('构成', '1fr'), ('金额（万元）', '88px')], gshare_rows(rows, USED_U), ['合计', wanu(USED_U)]))


def sheet_prepay():
    segs = [('第 %d 批（万元）' % b['no'], b['tot'], wanu(b['tot'])) for b in BATCHES]
    gsum('已预付：四批之和', [b['tot'] for b in BATCHES], LIMIT_U, 0)
    ck2(all(b['remain'] == 0 for b in BATCHES[:3]) and BATCHES[3]['remain'] == AVAIL_U, '前三批用完、第 4 批余＝可用')
    rows = [[gchip('第 %d 批' % b['no']) + '<span class=sb2>%s</span>' % b['date'], wanu(b['tot']) + mbar(b['tot'] / 150000.0)] for b in BATCHES]
    parts = []
    for i, b in enumerate(BATCHES):
        if i:
            parts.append('＋')
        parts.append(('第 %d 批' % b['no'], wanu(b['tot'])))
    parts += ['＝', ('已预付', wanu(LIMIT_U), 'pos')]
    return (MARK + ghead('已预付', wanu(LIMIT_U), '万元') + geq(parts, '万元') +
            pane(gwhy('前三批已用完，第 4 批还剩 %s 万。' % wanu(BATCHES[3]['remain'])), gstack(segs)) +
            gsrc([('批次／打款日', '1fr'), ('金额（万元）', '96px')], rows, ['合计', wanu(LIMIT_U)]))


def sheet_sale():
    a, b = u10(OUT_SALE_ALL), u10(DIRECT_SALE_ALL)
    gsum('累计销售：出库＋直发', [a, b], u10(SALE_ALL), 0)
    pa = a / (a + b) * 100
    rows = [('出库销售额', a), ('直发销售额', b)]
    return (MARK + ghead('累计销售', wanu(u10(SALE_ALL)), '万元') +
            geq([('出库销售（万元）', wanu(a)), '＋', ('直发销售（万元）', wanu(b)), '＝', ('累计销售（万元）', wanu(u10(SALE_ALL)), 'pos')]) +
            pane(gwhy('出库销售占 %.1f%%，直发占 %.1f%%。' % (pa, 100 - pa)),
                 gstack([('出库销售（万元）', a, wanu(a)), ('直发销售（万元）', b, wanu(b))])) +
            gsrc([('构成', '1fr'), ('金额（万元）', '88px')], gshare_rows(rows, u10(SALE_ALL)), ['合计', wanu(u10(SALE_ALL))]))


def sheet_direct():
    amts = [q2(t * p) for _, _, t, p in DIRECT_ORD]
    gsum('直发金额：各单金额之和', amts, DIRECT, 0.011)
    big = max(range(3), key=lambda i: amts[i])
    tm = max(t for _, _, t, _ in DIRECT_ORD)
    rows = [[gchip(c) + '<span class=sb2>%s</span>' % f, fm(t, 3) + mbar(t / tm), fm(p), fm(q2(t * p))] for c, f, t, p in DIRECT_ORD]
    tot = ['合计', fm(sum(t for _, _, t, _ in DIRECT_ORD), 3), '', fm(DIRECT)]
    parts = []
    for i, a in enumerate(amts):
        if i:
            parts.append('＋')
        parts.append((DIRECT_ORD[i][0][-3:] + ' 号单（元）', fm(a)))
    parts += ['＝', ('直发（元）', fm(DIRECT), 'pos')]
    return (MARK + ghead('直发金额', wanu(u10(DIRECT)), '万元') + geq(parts) +
            pane(gwhy('%s一张就占 %.1f%%。' % (DIRECT_ORD[big][1][:4], amts[big] / DIRECT * 100)),
                 gdiv([(c, f, q2(t * p), fm(q2(t * p))) for c, f, t, p in DIRECT_ORD])) +
            gsrc([('单号／客户', '108px'), ('吨', '48px'), ('单价（元/吨）', '64px'), ('金额（元）', '1fr')], rows, tot))


def kpi_sheet_g(scroll=0):
    gsum('本月利润：销售额−成本（万元三位）', [u10(K_SALE), -u10(K_COST)], u10(K_GROSS), 0)
    gsum('本月销售额：出库＋直发（万元三位）', [u10(M_SALE), u10(M_DSALE)], u10(K_SALE), 0)
    gsum('本月成本：出库＋直发（万元三位）', [u10(M_COST), u10(M_DCOST)], u10(K_COST), 0)
    ck2(BOT[0]['gross'] < 0 and BOT[1]['gross'] < 0 and '晋城' in BOT[0]['cust'] + BOT[1]['cust'] and '阳泉' in BOT[0]['cust'] + BOT[1]['cust'], '混元句里的晋城、阳泉两单确为亏损单')
    eq = geq([('销售额（万元）', wanu(u10(K_SALE))), '−', ('成本（万元）', wanu(u10(K_COST))), '＝', ('毛利（万元）', wanu(u10(K_GROSS)), 'pos')])
    grid = pane(ngr([('出库销售额（万元）', wanu(u10(M_SALE))), ('直发销售额（万元）', wanu(u10(M_DSALE))),
                     ('出库成本（万元）', wanu(u10(M_COST))), ('直发成本（万元）', wanu(u10(M_DCOST))),
                     ('毛利率（%）', '%.1f' % K_RATE)], 2, 'l2'))
    items = (['贡献最大 3 单'] + [(o['code'], o['cust'], o['gross'], fm(o['gross'])) for o in TOP] +
             ['拖累最大 3 单'] + [(o['code'], o['cust'], o['gross'], fm(o['gross'])) for o in BOT])
    rank = pane(gwhy(AI_P4, True), gdiv(items),
                ngr([('贡献三单合计（元）', fm(q2(sum(o['gross'] for o in TOP))), 'pos'), ('拖累三单合计（元）', fm(q2(sum(o['gross'] for o in BOT))), 'neg')], 2, 'l2'))
    more = '<div class="more gbtn">查看完整经营报告 ›</div>'
    return (MARK + ghead('本月利润', wanu(u10(K_GROSS)), '万元') +
            '<div class=kscr style="height:500px" data-scroll="%d"><div>%s%s%s</div></div>%s' % (scroll, eq, grid, rank, more))


def kpi_rows(new):
    sub = '　其中 ' if False else ''
    rows = [('销售额（出库＋直发）', wanu(u10(K_SALE)) + ' 万元', ''), ('出库销售额', wanu(u10(M_SALE)) + ' 万元', 'sbr'), ('直发销售额', wanu(u10(M_DSALE)) + ' 万元', 'sbr'),
            ('成本（出库＋直发）', wanu(u10(K_COST)) + ' 万元', ''), ('出库成本（先进先出）', wanu(u10(M_COST)) + ' 万元', 'sbr'), ('直发成本', wanu(u10(M_DCOST)) + ' 万元', 'sbr'),
            ('毛利 = 销售额 − 成本', wanu(u10(K_GROSS)) + ' 万元', 'hl'), ('毛利率 = 毛利 ÷ 销售额', '%.1f%%' % K_RATE, '')]
    h = ''
    for k, v, c in rows:
        if not new:
            k = ('　· ' + k) if c == 'sbr' else k
        h += '<div class="rw %s"><span>%s</span><span class=v>%s</span></div>' % (c, k, v)
    return h


def top_table(title, lst, pos):
    h = '<div class=sec3>%s</div><div class="t4 h"><div>单号 / 客户</div><div>吨（吨）</div><div>毛利（元）</div></div>' % title
    for o in lst:
        h += '<div class=t4><div>%s<div class=cu2>%s</div></div><div>%s</div><div class="%s">%s</div></div>' % (o['code'], o['cust'], fm(o['tons'], 3), 'pos' if o['gross'] > 0 else 'neg', fm(o['gross']))
    h += '<div class="t4 s"><div>三单合计</div><div>%s</div><div class="%s">%s</div></div>' % (fm(sum(o['tons'] for o in lst), 3), 'pos' if pos else 'neg', fm(q2(sum(o['gross'] for o in lst))))
    return h


def kpi_sheet(new, scroll=0, lite=False):
    if new:
        return kpi_sheet_g(scroll)
    head = '<div class=tt><b>本月利润</b><span class=big>%s<i>万元</i></span></div>' % wanu(u10(K_GROSS))
    body = kpi_rows(new)
    if new:
        body += ('<div class=sg style="margin-top:6px">%s</div><div class=sg>%s</div>'
                 '<div class=sg><div style="display:flex;align-items:baseline"><span class=aiL>混元</span><span class=aiT>句式示意</span></div><p style="margin-top:4px">%s</p></div>'
                 % (top_table('本月毛利最大 3 单', TOP, True), top_table('本月毛利最小 3 单', BOT, False), AI_P4))
    more = '<div class=more>查看完整经营报告 ›</div>'
    h = head + '<div class=kscr style="height:%dpx" data-scroll="%d"><div>%s</div></div>%s' % (500 if new else 440, scroll, body, more)
    return h


def board_kpi(new, scroll=0, lite=False):
    inner = (sb('看板') + '<div class=pg2><div class="gcard glass" style="margin-top:4px"><div class=ghd><b>本月利润</b><span>%s 万元</span></div></div></div>' % wanu(u10(K_GROSS)) + tabbar('看板'))
    inner += put_sheet(kpi_sheet(new, scroll), lite)
    return ph(inner, 900 if new else 812, lite)


# ---- 审批页 ----
def seg5(n, on='待我办', red=False):
    return '<div class=seg5><div class="%s">待我办<sup>%s</sup></div><div class="%s">已完成</div></div>' % ('on' if on == '待我办' else '', n, 'on' if on == '已完成' else '')


def todaycard(new):
    c1 = [('需用计划', len(PLANS), ''), ('单据申请', 2, ''), ('注册申请', 1, '')]
    if new:
        c1.append(('亏损单等我放行', 1, 'neg'))
    h = '<div class="tcard glass"><div class=tct>今天要处理</div>' + ngr([(a, str(b), c) for a, b, c in c1], 3 if len(c1) == 3 else 2, 'l2' if len(c1) == 4 else '', hit=True)
    if new:
        tot = sum(u10(p['sale']) for p in PLANS)
        h += ngr([('待批金额（万元）', wanu(tot), 'pos'), ('亏损（张）', str(len([p for p in PLANS if p['gross'] < 0])), 'neg')], 2, 'l2', hit=True)
        h += '<div class=tcl>今天先办</div><div class=tcrow><div class=a><b>%s</b><span>%s</span></div><span class=p>低于保本价</span></div>' % (P2PL['cust'], P2PL['code'])
    return h + '</div>'


def approve_top(new, lite=False):
    abn = 2 if new else 1
    inner = (sb('') + '<div class=pg2 style="top:96px">' + seg5(len(PLANS)) + todaycard(new) +
             ngr([('待批（张）', str(len(PLANS))), ('异常（张）', str(abn), 'neg'), ('正常（张）', str(len(PLANS) - abn))], 3).replace('style=\"grid', 'style=\"margin-top:10px;grid') +
             '<div class=alb><span>异常单</span><span>%d 张</span></div>' % abn + (card_new(P2PL) + card_new(P4PL) if new else card_old(P2PL)) + '</div>' + tabbar('审批'))
    return ph(inner, 1480 if new else 812, lite)


def card_old(p, wide=True, short_tag=False):
    sp = '<div class=spr><span>%s<i>%s 吨</i></span><b>%s<i>元/吨</i></b></div>' % (p['spec'], fm(p['tons'], 3), fm(p['price']))
    tg = '<span class="tg r">预付不足</span>' if p['bal_left_u'] < 0 else ''
    pm = '<div class=meta2>预付不足</div>' if p['bal_left_u'] < 0 else ''
    return ('<div class="apc glass"><div class="band gl"><div class=code>%s%s</div><div class=cust>%s</div>'
            '<div class=kv3><div><div class=k>合计（吨）</div><div class=n>%s</div></div><div><div class=k>金额（元）</div><div class=n>%s</div></div><div><div class=k>付款</div><div class=n>先款后货</div></div></div>'
            '<div class=by>%s 提交 · %s · 业务经理 %s</div></div>%s%s'
            '<div class=c1sum2 style="padding-top:8px"><div class=g1><span class=gl1>毛利</span><span class=gn style="%s">%s元</span><span class=gest>暂估</span><span class=grt>%s%%</span></div></div>'
            '<div class=act><span class=lk>看详情 ›</span><span class=bt>驳回</span><span class="bt ok">通过</span></div></div>'
            % (p['code'], tg, p['cust'], fm(p['tons'], 3), fm(p['sale']), p['by'], p['tm'], p['sm'], sp, pm,
               'color:var(--warnfg)' if p['est'] < 0 else '', fm(p['est']), fm(p['est_rate'])))


def card_new(p, lite=False):
    tags = ''
    if p['short'] > 0:
        tags += '<span class="tg r">库存不够</span>'
    if p['bal_left_u'] < 0:
        tags += '<span class="tg">预付不足</span>'
    if p['gross'] < 0:
        tags += '<span class="tg r">低于保本价</span>'
    sp = '<div class=spr><span>%s<i>%s 吨</i></span><b>%s<i>元/吨</i></b></div>' % (p['spec'], fm(p['tons'], 3), fm(p['price']))
    r1 = ngr([('FIFO 毛利（元）', fm(p['gross']), 'main ' + red(p['gross'])), ('毛利率（%）', fm(p['rate']), red(p['gross'])), ('保本价（元/吨）', fm(p['be']))], 3).replace('class="ngr ', 'class="ngr nm3x ')
    r2c = [('预付余（万元）', wanu(p['bal_left_u']), red(p['bal_left_u'])), ('暂估参考（元）', fm(p['est']), 'mut')]
    if p['short'] > 0:
        r2c.append(('缺口（吨）', fm(p['short'], 3), 'neg'))
    else:
        r2c.append(('可售（吨）', fm(p['avail'], 3), ''))
    r2 = ngr(r2c, 3, 'l2')
    return ('<div class="apc glass"><div class="band gl"><div class=code>%s%s</div><div class=cust>%s</div>'
            '<div class=kv3><div><div class=k>合计（吨）</div><div class=n>%s</div></div><div><div class=k>金额（元）</div><div class=n>%s</div></div><div><div class=k>付款</div><div class=n>先款后货</div></div></div>'
            '%s</div>%s'
            '<div class=c1sum2>%s%s</div>'
            '<div class=act><span class=lk>看详情 ›</span><span class=bt>驳回</span><span class="bt ok">通过</span></div></div>'
            % (p['code'], tags, p['cust'], fm(p['tons'], 3), fm(p['sale']),
               ngr([('提交人', p['by'], 's'), ('业务经理', p['sm'], 's'), ('提交时间', p['tm'], 's')], 3).replace('style=\"grid', 'style=\"margin-top:6px;grid'),
               sp, r1, r2))


def wd_card(new):
    w = WD
    h = ('<div class="apc glass"><div class="band" style="padding-bottom:4px"><div class=code>%s<span class=tg>撤回申请</span></div>' % w['code'])
    if new:
        h += ngr([('提交人', w['by'], 's'), ('角色', w['role'], 's'), ('提交时间', w['tm'], 's')], 3).replace('style=\"grid', 'style=\"margin-top:6px;grid')
    else:
        h += '<div class=by><b>%s</b>（%s） 提交 · %s</div>' % (w['by'], w['role'], w['tm'])
    h += '</div><div class=wdk2><span>状态</span><span>已批准 → 撤回</span></div><div class=wdr>%s</div><div class=wdw>已出提货申请单，批准撤回后提货申请单同时作废</div>' % w['reason']
    if new:
        h += '<div class=c1sum2 style="padding-top:8px">%s</div>' % ngr([('回池吨（吨）', fm(w['pool_t'], 3), 'pos'), ('回池预付（万元）', wanu(w['pool_u']), 'pos')], 2)
    h += '<div class=act><span class=lk>看详情 ›</span><span class="bt ok">同意撤回</span></div></div>'
    return h


def p6_a(new):
    inner = sb('') + '<div class=pg2 style="top:96px">' + seg5(len(PLANS)) + wd_card(new) + (card_new(P2PL) if new else card_old(P2PL)) + '</div>' + tabbar('审批')
    return ph(inner, 1230)


def p6_b(new):
    inner = sb('') + '<div class=pg2 style="top:96px">' + (card_new(P4PL) if new else card_old(P4PL)) + '</div>' + tabbar('审批')
    return ph(inner, 780)


def p6_c(new):
    h = '<div class="apc glass" style="margin-top:12px">'
    for d in DN:
        if new:
            h += ('<div class=dn3><div class=h1><b>%s</b><span style="font-size:15px;font-weight:600">%s<i style="font-style:normal;font-size:12px;color:var(--gray2);margin-left:3px;font-weight:400">吨</i></span></div>'
                  '<div class=cu3>%s %s</div>%s</div>' % (d['code'], fm(d['tons'], 3), d['cust'], d['spec'],
                                                         ngr([('金额（万元）', wan(d['sale'])), ('毛利（元）', fm(d['gross']), 'pos')], 2)))
        else:
            h += ('<div class=dn2><div class=a><b>%s</b><span>%s · %s</span></div><div class=t>%s<i>吨</i></div></div>' % (d['code'], d['cust'], d['spec'], fm(d['tons'], 3)))
    h += '</div>'
    inner = sb('') + '<div class=pg2 style="top:96px"><div class=seg5><div>待我办</div><div class=on>已完成</div></div>' + h + '</div>' + tabbar('审批')
    return ph(inner, 560)


# ---- P5 ----
def hero_cl():
    pct = USED_U / LIMIT_U * 100
    return ('<div class="gcard glass" style="margin-top:4px"><div class=ghd><b>可用额度</b><span>导出</span></div>'
            '<div style="font-size:30px;font-weight:600;line-height:40px;margin-top:4px;font-variant-numeric:tabular-nums">%s<span style="font-size:13px;color:var(--gray2);margin-left:4px;font-weight:400">万元</span></div>'
            '<div style="height:8px;border-radius:4px;background:rgba(118,112,104,.18);margin:6px 0"><div style="height:8px;border-radius:4px;width:%.1f%%;background:#3E9A9C"></div></div>%s</div>'
            % (wanu(AVAIL_U), pct, ngr([('已预付（万元）', wanu(LIMIT_U)), ('已用（万元）', wanu(USED_U)), ('使用率（%）', '%.0f' % pct)], 3, 's')))


def batch_block(new):
    h = '<div class=sec0>额度批次</div><div class="gcard glass bk2" style="margin-top:0;padding:2px 16px">'
    for b in BATCHES:
        if b['remain'] == 0:
            dd, td = BATCH_DONE[b['no']]
            h += ('<div class=bi><div class=bdone><span style="color:var(--grn)">✓</span><b>第 %d 批</b><span style="color:var(--gray)">%s 打款</span><span class=r>%s 万元</span></div>'
                  '<div class=bs>用完 %s　周转 %d 天</div></div>' % (b['no'], b['date'], wanu(b['tot']), dd, td)) if not new else \
                ('<div class=bi><div class=bdone><span style="color:var(--grn)">✓</span><b>第 %d 批</b><span style="color:var(--gray)">%s 打款</span><span class=r>%s 万元</span></div>'
                 '%s</div>' % (b['no'], b['date'], wanu(b['tot']), ngr([('用完日', dd, 's'), ('周转（天）', str(td), 's')], 2)))
        else:
            cells = [('共（万元）', wanu(b['tot']), 's'), ('已用（万元）', wanu(b['used']), 's')]
            if new:
                cells.append(('占用天数（天）', str(b['days']), 's'))
            h += ('<div class=bi><div class=bh><b>第 %d 批</b><span>%s 打款</span><span class=rm>%s<i>万元</i></span></div>%s</div>'
                  % (b['no'], b['date'], wanu(b['remain']), ngr(cells, len(cells)).replace('style=\"grid', 'style=\"margin-top:4px;grid')))
    return h + '</div>'


def climit_page(new):
    ai = '<div class="aib gl" style="margin-top:8px"><span class=aiL>混元</span><span>%s</span><span class=aiT>句式示意</span></div>' % AI_P5 if new else ''
    inner = sb('预付额度') + '<div class=pg2 style="top:92px">' + ai + hero_cl() + batch_block(new) + '</div>'
    return ph(inner, 1020 if new else 880)


def spark(vals, w=100, h=34):
    lo, hi = min(vals), max(vals)
    pts = []
    for i, v in enumerate(vals):
        x = 4 + i * (w - 8) / (len(vals) - 1)
        y = h - 4 - (v - lo) / (hi - lo + 1e-9) * (h - 8)
        pts.append('%.1f,%.1f' % (x, y))
    return ('<svg viewBox="0 0 %d %d" preserveAspectRatio="none"><polyline points="%s" fill="none" stroke="#3E9A9C" stroke-width="2" stroke-linejoin="round"/></svg>' % (w, h, ' '.join(pts)))


def monthtrial_page(new):
    head = ngr([('差异项', str(len(TB_DIFF))), ('差异金额（元）', fm(TB_AMT)), ('迟到发票（张）', str(TB_LATE))], 3)
    tr = ('<div class="gcard glass"><div class=ghd><b>近 6 个月（先进先出）</b></div><div class=trg3>'
          '<div><div class=k>出库吨（吨）</div><div class=v>%s</div>%s<div class=x><span>5月</span><span>10月</span></div></div>'
          '<div><div class=k>毛利（万元）</div><div class=v>%s</div>%s<div class=x><span>5月</span><span>10月</span></div></div>'
          '<div><div class=k>货值（万元）</div><div class=v>%s</div>%s<div class=x><span>5月</span><span>10月</span></div></div></div></div>'
          % (fm(TREND['tons'][5], 3), spark(TREND['tons']), '%.3f' % TREND['gross'][5], spark(TREND['gross']), '%.3f' % TREND['val'][5], spark(TREND['val'])))
    contrib = ''
    if new:
        contrib = '<div class="gcard glass">' + top_table('本月贡献最大 3 单', TOP, True).replace('class=sec3', 'class=sec3') + '</div><div class="gcard glass">' + top_table('本月拖累最大 3 单', BOT, False) + '</div>'
        contrib = contrib.replace('class=t4', 'class=t4').replace('单号 / 客户', '单号 / 客户')
    tb = '<div class="gcard glass"><div class=ghd><b>试结表（元）</b></div><div class="tbl4 h"><div>项目</div><div>业务发生日</div><div>资料收到日</div><div>调整后入账</div></div>'
    for n, a, b in TABLE:
        tb += '<div class=tbl4><div>%s</div><div>%s</div><div>%s</div><div>%s</div></div>' % (n, fm(a), fm(b), fm(a))
    tb += '</div>'
    inner = (sb('月末试结') + '<div class=pg2 style="top:92px"><div class=mrow2><span class=ar>‹</span><span class=mt>2026年10月</span><span class=ar>›</span><span class=chp>试结</span></div>'
             '<div class="gcard glass" style="margin-top:4px">%s</div>%s%s%s</div>' % (head, tr, contrib, tb))
    return ph(inner, 1460 if new else 860)


# ================= 页面组装 =================
def col(title, phones, grid=False):
    body = ''.join('<div>%s</div>' % p for p in phones)
    return '<div><div class=cap>%s</div><div class="%s">%s</div></div>' % (title, 'grid3' if grid else 'col', body)


def two(left, right, rgrid=False, lt='改前（现有页面还原）', rt='改后'):
    return '<div class=pair>%s%s</div>' % (col(lt, left), col(rt, right, rgrid))


NOTES = {}


def P(key, title, left, right, notes, rgrid=False, w=1400):
    NOTES[key] = (title, left, right, notes, rgrid, w)


def build():
    P('P1-亏损待确认', '亏损待确认 pages/losspending（问108-29、30）',
      [lp_old()], [lp_new(False), lp_new(True)],
      [('对应', '问108-29：渲染服务端已回的整体盈亏、业务日期、送审时间；每个数点开讲解半屏；页顶混元一句'),
       ('混元句', '句子由混元按模板生成，图上为句式示意；真实句子以服务端为准'),
       ('第二张', '点「结算毛利」开讲解半屏，其他格点开用同一组件'),
       ('改动', '原「亏损结算」整句的三个数已全部落成数格，整句去掉不丢信息'),
       ('示例数', '计划、批次、售价为示例数，全部衍生数由程序算出并自检')], w=1300)
    P('P2-讲解半屏组件', '讲解半屏组件（问108-09、38）',
      [detail_page(False), board_page(False)],
      [detail_page(True, sheet_plan_gross()), board_page(True, sheet_stock(), 1000), detail_page(True, sheet_plan_gross(), lite=True)],
      [('对应', '问108-09、38、20：公式一行、代入一行、来源列表；样例 A「本单毛利」、样例 B「存货占用」'),
       ('材质', '半屏与各分段不铺底色、不加色带，只中性液态玻璃＋细分隔线；第三张为降级帧（.gs.lite，近白、无模糊）；材质取共用 glass_sheet.css（.gs、.gs-pane），遮罩 alpha ≤ .18'),
       ('来源', '用了哪几层、每层多少吨、均价多少'),
       ('范围', '全站共用此一个组件，数全部取自已有字段，不新算')], w=1850)
    P('P3-审批页今日要处理', '审批页 今天要处理（问108-07、08、33）',
      [approve_top(False)], [approve_top(True)],
      [('对应', '问108-07：第二行加待批金额、亏损张数；问108-33：第三行引用「今天先办」；问108-30：第一行加「亏损单等我放行」'),
       ('保留', '改前三格（需用计划、单据申请、注册申请）张数不变'),
       ('异常', '问108-08：FIFO 亏损、库存不够进异常分拣，异常张数由 1 变 2'),
       ('示例数', '四张待批计划，金额之和 = 待批金额')], w=1000)
    fund6 = [board_page(True), None, None, None, None, None, None]
    fund6 = [board_page(True), board_page(True, sheet_avail()), board_page(True, sheet_used()), board_page(True, sheet_prepay()),
             board_page(True, sheet_stock(), 1000), board_page(True, sheet_sale()), board_page(True, sheet_direct()),
             board_kpi(True, 0), board_kpi(True, 330)]
    P('P4-看板资金卡与KPI半屏', '看板资金卡六格讲解 与 KPI 半屏增补（问108-20、21）',
      [board_page(False), board_kpi(False)], fund6,
      [('对应', '问108-20：资金卡六格点开各有讲解半屏；问108-21：本月利润半屏加毛利最大、最小各三单与混元一句'),
       ('冻结', '看板首屏 hero、KPI 三格、预付各批、四宫格结构一字不动，只画半屏；资金卡在四宫格之下'),
       ('混元句', '句式示意，真实句子以服务端为准'),
       ('KPI 半屏', '最后两张为同一个半屏：上半与下滑后；改前字段全部保留，「其中」行去掉点号')], rgrid=True, w=1790)
    P('P5-预付额度与月末试结', '预付额度页、月末试结页增补（问108-31、32）',
      [climit_page(False), monthtrial_page(False)], [climit_page(True), monthtrial_page(True)],
      [('对应', '问108-31：在用批次加占用天数，页顶一句；问108-32：试结加本月贡献最大、拖累最大各三单'),
       ('已用完批次', '保留用完日与周转天数，落成数格'),
       ('混元句', '句式示意'),
       ('示例数', '试结表、近 6 个月趋势为示例数；最后一个月与本月出库单、库存货值同数')], w=1000)
    P('P6-审批卡', '审批卡（问108-01～06）',
      [p6_a(False), p6_b(False), p6_c(False)], [p6_a(True), p6_b(True), p6_c(True)],
      [('对应', '问108-01：主数为 FIFO 毛利，保本价另占一格，指导价暂估降为参考；02：库存不够；03：预付余；04：提交行改数格；05：已完成加金额、毛利；06：撤回卡加回池吨、回池预付'),
       ('保本价', 'FIFO 均价 加 0.45 乘库龄'),
       ('取舍', '改前的「暂估」标改为「指导价暂估（元）」一格，仅作参考；毛利率保留')], w=2300)


def page_html(key):
    title, left, right, notes, rgrid, w = NOTES[key]
    nt = '<div class=notes>' + ''.join('<b>%s</b>%s　' % (a, b) for a, b in notes) + '</div>'
    body = two(left, right, rgrid)
    return ('<!doctype html><meta charset=utf-8><style>%s</style><body><div class=hdr>问108-%s　改前｜改后</div>'
            '<div class=sub>示例数，生成脚本见 _src/gen108.py</div>%s%s%s</body>' % (CSS, key.split('-')[0] + ' ' + title, nt, body, CHK_JS)), w


CHK_JS = '''<script>
window.addEventListener('load',function(){
 document.querySelectorAll('.kscr').forEach(function(a){a.scrollTop=+a.getAttribute('data-scroll')||0;});
 var o={ovf:0,hot:0,dot:0,bgn:0,code:0,clip:0,nogfx:0,sheets:0,maskmax:0,oldmask:0,d:[]};function D(t,e){if(o.d.length<40)o.d.push(t+':'+e.className+':'+(e.innerText||'').slice(0,18).replace(/\\n/g,'/'));}
 function neu(s){var re=/rgba?\\(\\s*(\\d+)[ ,]+(\\d+)[ ,]+(\\d+)(?:[ ,\\/]+([\\d.]+))?\\s*\\)/g,m,bad=0;while((m=re.exec(s))){var a=m[4]===undefined?1:+m[4];if(a>0){var r=+m[1],g=+m[2],b=+m[3];if(Math.max(r,g,b)-Math.min(r,g,b)>8)bad++;}}return bad;}
 document.querySelectorAll('.gs, .gs *').forEach(function(e){
  if(e.closest('.kbtn,.gbtn,.gfx,.gchip'))return;
  var cs=getComputedStyle(e);
  if(neu(cs.backgroundColor)||neu(cs.backgroundImage)){o.bgn++;D('bgn',e);}
  ['Top','Right','Bottom','Left'].forEach(function(sd){if(parseFloat(cs['border'+sd+'Width'])>0&&cs['border'+sd+'Style']!=='none'&&neu(cs['border'+sd+'Color'])){o.bgn++;D('bd',e);}});
 });
 document.querySelectorAll('.ph').forEach(function(p){
  var inNew=!!p.closest('.newcol');
  p.querySelectorAll('.n,.v,.nv,.nk,.k,.cust,.cu2,.dl>div,.t4>div,.tbl4>div,.eq2 .n,.eq2 .k,.geq .n,.geq .k,.gsrc>div,.gchip,.gdr .lb,.gdr .vv,.glg .n,.glg .k,.gh b,.gh .big,.gwhy').forEach(function(e){if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).textOverflow!=='ellipsis'){o.ovf++;D('ovf',e);}});
  if(inNew){
   p.querySelectorAll('.gsrc:not(.h),.gbtn,.hit,.t4:not(.h):not(.s),.tr3:not(.h),.rw,.more,.act .bt,.lbar div,.dn3,.dn2').forEach(function(e){if(e.getBoundingClientRect().height<43.5){o.hot++;D('hot',e);}});
   if(/·/.test(p.innerText)){o.dot++;D('dot',p);}
   if(/\\b(q[A-Z][A-Za-z]+|pl4|g01|g06|fifoBuild|calcPL\\w*|planPl4|reconBoard|layerEvenMap|fundSeeOk|bossOnly)\\b/.test(p.innerText))o.code++;
  }
  var pb=p.getBoundingClientRect().bottom;
  p.querySelectorAll('.apc,.gcard,.lpc,.sw').forEach(function(e){if(e.getBoundingClientRect().bottom>pb+0.5){o.clip++;D('clip',e);}});
  var pt=p.getBoundingClientRect().top;p.querySelectorAll('.gs').forEach(function(e){o.sheets++;if(e.getBoundingClientRect().top<pt+88){o.clip++;D('top',e);}if(!e.querySelector('.gfx')){o.nogfx++;D('nogfx',e);}});
  p.querySelectorAll('.mk2').forEach(function(e){var m=/rgba?\\([^)]*\\)/.exec(getComputedStyle(e).backgroundColor);var a=1;if(m){var t=m[0].replace(/[^\\d.,]/g,'').split(',');a=t.length>3?+t[3]:1;}if(a>o.maskmax)o.maskmax=a;});
  if(inNew&&p.querySelectorAll('.mk').length){o.oldmask++;D('oldmask',p);}
 });
 document.body.setAttribute('data-chk',JSON.stringify(o));});</script>'''


def run_chrome_dom(p, w):
    r = subprocess.run([CH, '--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + tempfile.mkdtemp(prefix='w108_'),
                        '--dump-dom', '--window-size=%d,4000' % w, 'file://' + p], capture_output=True, timeout=180)
    m = re.search(rb'data-chk="([^"]*)"', r.stdout)
    return json.loads(m.group(1).decode('utf-8').replace('&quot;', '"')) if m else None


def shot(p, png, w):
    for k in range(4):
        r0 = subprocess.run([CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--user-data-dir=' + tempfile.mkdtemp(prefix='w108_'),
                             '--force-device-scale-factor=2', '--window-size=%d,%d' % (w, 4200), '--screenshot=' + png, 'file://' + p],
                            capture_output=True, timeout=240)
        if r0.returncode == 0:
            break
    im = Image.open(png).convert('RGB')
    bg = Image.new('RGB', im.size, BG)
    box = ImageChops.difference(im, bg).getbbox()
    im.crop((0, 0, im.size[0], min(im.size[1], box[3] + 48))).save(png)


def main():
    SC = selfcheck()
    print(SC)
    build()
    pages = {}
    keys = sorted(NOTES.keys(), key=lambda k: int(k.split('-')[0][1:]))
    for key in keys:
        html, w = page_html(key)
        html = html.replace('<div><div class=cap>改后</div>', '<div class=newcol><div class=cap>改后</div>')
        name = '问108-' + key
        p = os.path.join(OUT, name + '.html')
        io.open(p, 'w', encoding='utf-8').write(html)
        pages[name] = (p, w)
    # 总览
    ov = ''
    for key in keys:
        title, left, right, notes, rgrid, w = NOTES[key]
        ov += ('<div class=row2><div><div class=tt2>问108-%s　%s</div><div class=cp>改前</div><div class=cl>%s</div></div>'
               '<div class=newcol><div class=tt2>&nbsp;</div><div class=cp>改后</div><div class=cl>%s</div></div></div>'
               % (key.split('-')[0], title, ''.join('<div style="zoom:.42">%s</div>' % x for x in left), ''.join('<div style="zoom:.42">%s</div>' % x for x in right)))
    ovh = '<!doctype html><meta charset=utf-8><style>%s</style><body class=ov2><div class=hdr>问108-00 总览　领导板块经营视角（P1～P6）</div><div class=sub>全部帧缩略，改前｜改后；示例数见 _src/gen108.py</div>%s%s</body>' % (CSS, ov, CHK_JS)
    p = os.path.join(OUT, '问108-00-总览.html')
    io.open(p, 'w', encoding='utf-8').write(ovh)
    pages['问108-00-总览'] = (p, 2400)
    # 出图前 DOM 自检
    res = {}
    bad = []
    for name, (p, w) in sorted(pages.items()):
        o = run_chrome_dom(p, w)
        res[name] = o
        if o is None or o['bgn'] or o['dot'] or o['code'] or o['nogfx'] or o['oldmask'] or o['maskmax'] > 0.1801 or (not name.endswith('总览') and (o['ovf'] or o['hot'] or o['clip'])):
            bad.append((name, o))
    print('DOM 自检：' + json.dumps(res, ensure_ascii=False))
    print('明细：' + json.dumps({k:(v or {}).get('d') for k,v in res.items()}, ensure_ascii=False))
    if bad:
        print('DOM 自检未过，不出图：' + json.dumps(bad, ensure_ascii=False))
        sys.exit(2)
    for name, (p, w) in sorted(pages.items()):
        shot(p, os.path.join(OUT, name + '.png'), w)
    md = {}
    for f in sorted(os.listdir(OUT)):
        if f.endswith('.png'):
            md.setdefault(hashlib.md5(open(os.path.join(OUT, f), 'rb').read()).hexdigest(), []).append(f)
    print('md5 重复：', [v for v in md.values() if len(v) > 1])
    dn = {k: {kk: vv for kk, vv in v.items()} for k, v in res.items()}
    io.open(os.path.join(SRC, 'selfcheck.json'), 'w', encoding='utf-8').write(json.dumps(dict(num=SC, dom=dn), ensure_ascii=False, indent=1))
    tot = lambda k: sum(v[k] for n, v in res.items() if not n.endswith('总览'))
    ov = res['问108-00-总览']
    nsh = sum(v['sheets'] for n, v in res.items() if not n.endswith('总览'))
    mx = max(v['maskmax'] for n, v in res.items() if not n.endswith('总览'))
    print(SC)
    print('末行：原 %d 项数值断言全过；新增自检 %d 项（发散条／堆叠条各项之和与总数对平 %d 组，一句话≤28字 %d 句最长 %d 字）；'
          '半屏 %d 个：背景含品牌色相 %d、无图形元素 %d、遮罩最大 alpha %.2f（≤0.18）；点号串 %d，代码名 %d，溢出 %d，热区不足 %d，越屏 %d；'
          '总览缩放图热区项 %d 单列不计' % (N_ASSERT[0], N2[0], len(GSUM), len(WHY), max(len(w) for w in WHY),
                                  nsh, tot('bgn'), tot('nogfx'), mx, tot('dot'), tot('code'), tot('ovf'), tot('hot'), tot('clip'), ov['hot']))


if __name__ == '__main__':
    main()
