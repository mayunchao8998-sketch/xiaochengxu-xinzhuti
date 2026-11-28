# -*- coding: utf-8 -*-
# 问161 预览 161-02 / 161-03：Word 报告样张（A4，样张假数）与单位领导版对照。预览阶段，未落地。
# 假数一律由本脚本按同一份明细算出，表间加总一致；仿宋＝华文仿宋、黑体＝华文黑体（本机替身，Word 里是仿宋、黑体）。
import io, os, subprocess, sys
from decimal import Decimal as D, ROUND_HALF_UP
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, '..'))
CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
def q(x, n): return D(x).quantize(D(1).scaleb(-n), rounding=ROUND_HALF_UP)
def f(x, n): return u'{:,.{}f}'.format(q(x, n), n)
def t3(x): return u'{:.3f}'.format(q(x, 3))

# ---------------- 假数（9 月，已封存样张） ----------------
SP = [u'盘螺Φ8', u'盘螺Φ10', u'螺纹Φ16', u'螺纹Φ20', u'螺纹Φ25', u'螺纹Φ28']
CAT = [u'盘螺', u'盘螺', u'螺纹钢', u'螺纹钢', u'螺纹钢', u'螺纹钢']
OPEN = [D('62.380'), D('55.120'), D('118.460'), D('181.250'), D('149.870'), D('72.310')]
SOLD = [D('118.640'), D('96.350'), D('142.880'), D('205.220'), D('168.410'), D('83.760')]
COST = [D('3198.37'), D('3201.12'), D('3059.84'), D('2958.46'), D('2985.71'), D('3109.65')]
MARG = [D('96.40'), D('88.15'), D('71.30'), D('58.20'), D('64.85'), D('52.60')]
PRICE = [c + m for c, m in zip(COST, MARG)]
OFF = [240, 240, 30, 0, 25, 60]
SCHED = [(u'09月01日', 3065), (u'09月09日', 3085), (u'09月18日', 3050), (u'09月25日', 3070)]
def base(day):
    b = 3065
    for i, (d, p) in enumerate(SCHED):
        if day >= int(d[:2] and d[3:5]): b = p
    return b
def guide(si, day): return base(day) + OFF[si]
# 入库 18 单（每单一车）：(日, 规格序号, 吨, 结算)
INB = [(3,3,'35.482','已结算'),(4,2,'36.110','已结算'),(6,0,'35.260','已结算'),(8,5,'36.480','已结算'),(10,4,'35.940','已结算'),(11,1,'35.620','已结算'),
       (12,3,'36.205','未结算'),(14,2,'36.870','已结算'),(16,0,'35.340','已结算'),(17,3,'35.118','未结算'),(19,4,'36.020','未结算'),(20,2,'36.455','未结算'),
       (22,0,'35.080','未结算'),(23,1,'35.400','未结算'),(24,5,'36.510','未结算'),(26,2,'36.975','未结算'),(27,4,'35.670','未结算'),(29,3,'36.330','未结算')]
inb = []
for (d, si, tn, st) in INB:
    tn = D(tn); pr = D(guide(si, d) - 103); inb.append((d, si, tn, pr, q(tn * pr, 2), st))
IN_T = [sum((r[2] for r in inb if r[1] == i), D(0)) for i in range(6)]
CLOSE = [OPEN[i] + IN_T[i] - SOLD[i] for i in range(6)]
assert all(c > 0 for c in CLOSE), CLOSE
tot_open = sum(OPEN); tot_in = sum(IN_T); tot_sold = sum(SOLD); tot_close = sum(CLOSE)
tot_buy = sum(r[4] for r in inb)
# 客户分摊（毫吨最大余数法）
CUS = [(u'样张客户01', u'样张经理甲'), (u'样张客户02', u'样张经理甲'), (u'样张客户03', u'样张经理甲'),
       (u'样张客户04', u'样张经理乙'), (u'样张客户05', u'样张经理乙'), (u'样张客户06', u'样张经理乙')]
W = [[30,10,40,25,15,5],[20,25,10,20,15,5],[10,15,15,15,20,10],[15,20,15,20,10,25],[15,15,10,10,20,30],[10,15,10,10,20,25]]
alloc = [[D(0)] * 6 for _ in CUS]
for s in range(6):
    tot = int(SOLD[s] * 1000); ws = [W[c][s] for c in range(6)]; sw = sum(ws)
    base_ = [tot * w // sw for w in ws]; rem = tot - sum(base_)
    order = sorted(range(6), key=lambda c: -((tot * ws[c]) % sw))
    for k in range(rem): base_[order[k]] += 1
    for c in range(6): alloc[c][s] = D(base_[c]) / 1000
rev = [sum(q(alloc[c][s] * PRICE[s], 2) for c in range(6)) for s in range(6)]
cst = [sum(q(alloc[c][s] * COST[s], 2) for c in range(6)) for s in range(6)]
gro = [rev[i] - cst[i] for i in range(6)]
T_rev, T_cst, T_gro = sum(rev), sum(cst), sum(gro)
cus = []
for c in range(6):
    tn = sum(alloc[c]); r_ = sum(q(alloc[c][s] * PRICE[s], 2) for s in range(6)); k_ = sum(q(alloc[c][s] * COST[s], 2) for s in range(6))
    cus.append(dict(name=CUS[c][0], mgr=CUS[c][1], tn=tn, rev=r_, g=r_ - k_, trk=int((tn / D('33.5')).to_integral_value(rounding='ROUND_CEILING'))))
assert sum(c['tn'] for c in cus) == tot_sold and sum(c['rev'] for c in cus) == T_rev
trucks_out = sum(c['trk'] for c in cus)
trucks_in = len(inb)
GM = T_gro / T_rev * 100
GT = T_gro / tot_sold
# 周转：期末在库吨 ÷ （销量 ÷ 期间自然日）
DAYS = 30
turn = tot_close / (tot_sold / DAYS)
cust_n = len(cus)
# 在库货值（FIFO 剩余层均价）
SC = [D('3202.00'), D('3202.00'), D('3062.00'), D('2962.00'), D('2987.00'), D('3112.00')]
EARLY = [(9, 22), (8, 14), (9, 12), (7, 28), (9, 15), (8, 29)]
import datetime
def age(m, d): return (datetime.date(2026, 9, 30) - datetime.date(2026, m, d)).days
AGE = [age(*e) for e in EARLY]
val = [q(CLOSE[i] * SC[i], 2) for i in range(6)]
T_val = sum(val)
def stat(a): return u'正常' if a <= 30 else (u'关注' if a <= 60 else u'需加快消化')
over30 = [i for i in range(6) if AGE[i] > 30]
aged_t = sum((CLOSE[i] for i in over30), D(0)); aged_v = sum((val[i] for i in over30), D(0))
# 比较期（8 月，假）
P_sold = D('752.500'); P_rev = D('2396420.50') ; P_g = D('3.4260') ; P_val = D('150.2100')
wan = lambda x: x / D(10000)
# 分周（自然周）
WK = [(u'09月01日～09月06日', 1, 6), (u'09月07日～09月13日', 7, 13), (u'09月14日～09月20日', 14, 20), (u'09月21日～09月27日', 21, 27), (u'09月28日～09月30日', 28, 30)]
fr = [D(x) for x in (18, 24, 22, 21, 15)]
tm = int(tot_sold * 1000); wo = [int(tm * x // 100) for x in fr]; wo[-1] += tm - sum(wo)
wo = [D(x) / 1000 for x in wo]
wt = [int((x / D('33.5')).to_integral_value(rounding='ROUND_CEILING')) for x in wo]; wt[-1] += trucks_out - sum(wt)
wr = [q(T_rev * w / tot_sold, 2) for w in wo]; wr[-1] += T_rev - sum(wr)
wk = []
for i, (lab, a, b) in enumerate(WK):
    rs = [r for r in inb if a <= r[0] <= b]
    wk.append((lab, len(rs), sum((r[2] for r in rs), D(0)), wt[i], wo[i], wr[i]))
assert sum(w[3] for w in wk) == trucks_out
# ---------------- 页面框架 ----------------
CSS = u'''
*{box-sizing:border-box;margin:0;padding:0}
body{background:#D9DBDE;font-family:"STFangsong","FangSong","仿宋";color:#000;-webkit-font-smoothing:antialiased}
.row{display:flex;gap:40px;padding:40px;width:max-content;align-items:flex-start}
.pg{position:relative;width:794px;height:1123px;background:#fff;overflow:hidden;box-shadow:0 2px 14px rgba(0,0,0,.18);padding:92px 90px 0}
.pg.single{box-shadow:none}
.hd{position:absolute;left:90px;right:90px;top:46px;height:30px;display:flex;justify-content:space-between;align-items:flex-end;font-size:12px;border-bottom:.75px solid #000;padding-bottom:6px}
.ft{position:absolute;left:90px;right:90px;bottom:42px;height:30px;display:flex;justify-content:space-between;align-items:flex-start;font-size:12px;border-top:.75px solid #000;padding-top:6px}
.hd b,.ft b{font-weight:400}
.hd .w,.ft .w{font-family:"STHeiti","Heiti SC","黑体";font-weight:700;color:#7A4B00}
h1{font-family:"STSong","Songti SC","宋体";font-size:29px;font-weight:700;text-align:center;line-height:1.35;margin:6px 0 4px}
.sub{font-family:"STKaiti","Kaiti SC","楷体";font-size:19px;text-align:center;margin-bottom:12px}
h2{font-family:"STHeiti","Heiti SC","黑体";font-size:21px;font-weight:400;margin:14px 0 6px}
h3{font-family:"STHeiti","Heiti SC","黑体";font-size:17px;font-weight:400;margin:10px 0 4px}
p{font-size:18.5px;line-height:1.62;text-indent:2em;margin:0 0 4px;text-align:justify}
.cap{font-family:"STHeiti","Heiti SC","黑体";font-size:15px;text-align:center;margin:8px 0 3px}
table{width:100%;border-collapse:collapse;font-size:13.3px;margin-bottom:3px}
td,th{border:.75px solid #000;padding:2px 4px;text-align:center;line-height:1.35;font-weight:400}
th{font-family:"STHeiti","Heiti SC","黑体";background:#F0F0F0}
td.l{text-align:left;white-space:nowrap} td.r{text-align:right;font-variant-numeric:tabular-nums}
tr.s td{font-family:"STHeiti","Heiti SC","黑体"}
.note{font-size:13.5px;line-height:1.5;margin:2px 0 6px}
.ai{background:#E3F1F0;border:.75px solid #8EC9CB;border-radius:4px;padding:6px 10px 4px;margin:4px 0 6px}
.ai p{margin-bottom:2px}
.sign{text-align:right;font-size:18.5px;line-height:1.7;margin-top:24px}
.ver{text-align:right;font-size:12px;color:#444;margin-top:2px}
.gap{height:8px}
.n2 td.k{width:32%;text-align:left} .n2 td.v{width:18%;text-align:right}
'''
def hdr(sealed, stamp):
    if sealed:
        return u'<div class=hd><b>闻喜厂边库运营情况报告</b><b class=w>已封存　快照 revision 3</b></div>'
    return u'<div class=hd><b>闻喜厂边库运营情况报告</b><b class=w>数据未封存</b></div>'
def ftr(sealed, n, tot):
    left = u'样张假数' if sealed else u'样张假数　数据未封存　以生成时为准　生成 2026-10-29 16:20'
    cls = u'' if sealed else u' class=w'
    return u'<div class=ft><b%s>%s</b><b>第 %d 页　共 %d 页</b></div>' % (cls, left, n, tot)
def tbl(head, rows, cls=u'', tot_rows=()):
    h = u'<tr>%s</tr>' % u''.join(u'<th>%s</th>' % x for x in head)
    b = []
    for i, r in enumerate(rows):
        isTot = i in tot_rows
        b.append(u'<tr%s>%s</tr>' % (u' class=s' if isTot else u'', u''.join(u'<td%s>%s</td>' % (u' class=r' if (j > 0 and any(ch.isdigit() for ch in str(c)) and not isTot) else (u' class=r' if (isTot and j > 0) else u'' if isTot else u' class=l' if j == 0 else u''), c) for j, c in enumerate(r))))
    return u'<table class="%s">%s%s</table>' % (cls, h, u''.join(b))
def aibox(inner): return u'<div class=ai>%s</div>' % inner
def pct(a, b): return f(a / b * 100, 1) + u'%'
def sgn(x, n):
    return (u'+' if x >= 0 else u'−') + f(abs(x), n)

# ---- 文字（程序句；AI 三段另标） ----
top_cus = sorted(cus, key=lambda c: -c['tn'])
c3 = sum(c['tn'] for c in top_cus[:3])
cat_t = {u'盘螺': sum(SOLD[i] for i in range(6) if CAT[i] == u'盘螺'), u'螺纹钢': sum(SOLD[i] for i in range(6) if CAT[i] == u'螺纹钢')}
cat_g = {k: sum(gro[i] for i in range(6) if CAT[i] == k) for k in cat_t}
cat_r = {k: sum(rev[i] for i in range(6) if CAT[i] == k) for k in cat_t}
cat_gt = {k: cat_g[k] / cat_t[k] for k in cat_t}
hi = u'螺纹钢' if cat_gt[u'螺纹钢'] > cat_gt[u'盘螺'] else u'盘螺'; lo = u'盘螺' if hi == u'螺纹钢' else u'螺纹钢'
settled = sum(1 for r in inb if r[5] == u'已结算'); unsett = trucks_in - settled
avgbuy = tot_buy / tot_in
top_spec = max(range(6), key=lambda i: SOLD[i])
sd = tot_sold - P_sold
AI1_T = u'%s，闻喜厂边库销售出库%d车、%s吨，毛利润%s万元，毛利率%s%%，较上月销量增加%s吨。%s在库%s吨，其中库龄超过30天的%s吨，占比%s，库存结构以快销规格为主、慢销规格仍有压库。'
def ai1(head, tail): return AI1_T % (head,
    trucks_out, t3(tot_sold), t3(wan(T_gro)), f(GM, 2), t3(sd), tail, t3(tot_close), t3(aged_t), pct(aged_t, tot_close))
s2 = [u'螺纹Φ20库龄%d天，结存%s吨，已超60天，需加快消化。' % (AGE[3], t3(CLOSE[3])),
      u'盘螺Φ10、螺纹Φ28库龄分别为%d天、%d天，进入关注区间。' % (AGE[1], AGE[5]),
      u'本月入库%d车中%d车尚未结算，需跟进钢厂结算与发票。' % (trucks_in, unsett),
      u'吨钢毛利%s元/吨，%s盘螺与螺纹钢差距明显，螺纹Φ25、Φ28偏低。' % (f(GT, 2), u''),
      u'逐单核算有%d单亏损，合计亏损%s元，需复核定价。' % (3, u'1,236.50')]
s2[3] = u'吨钢毛利%s元/吨，%s的吨钢毛利高于%s，规格间差距明显。' % (f(GT, 2), hi, lo)
s3 = [u'螺纹Φ20优先安排出库，必要时对相关客户让价促销，月内压至库龄60天以内。',
      u'盘螺Φ10、螺纹Φ28纳入每周盯库清单，库龄接近60天的先行出库。',
      u'逐车跟进未结算入库单，督促钢厂尽快开具发票并核对结算金额。',
      u'提高%s出库占比，对低毛利规格按指导价重新测算报价。' % hi,
      u'对亏损单逐单复盘，核对规格、客户与让价幅度，纳入经理周例会。']

def pages(sealed):
    rows1 = [(u'期初库存（吨）', t3(tot_open)), (u'毛利润（万元）', t3(wan(T_gro))), (u'入库车数（车）', trucks_in), (u'毛利率（%）', f(GM, 2)),
             (u'入库量（吨）', t3(tot_in)), (u'吨钢毛利（元/吨）', f(GT, 2)), (u'采购金额（万元）', t3(wan(tot_buy))), (u'供货客户数（家）', cust_n),
             (u'出库车数（车）', trucks_out), (u'期末库存（吨）', t3(tot_close)), (u'销售量（吨）', t3(tot_sold)), (u'库存货值（万元）', t3(wan(T_val))),
             (u'销售额（万元）', t3(wan(T_rev))), (u'平均周转天数（天）', f(turn, 1)), (u'销售成本（万元）', t3(wan(T_cst))), (u'待核吨（吨）', u'0.000')]
    t1 = u'<table class=n2><tr><th>指标</th><th>数值</th><th>指标</th><th>数值</th></tr>%s</table>' % u''.join(
        u'<tr><td class=k>%s</td><td class=v>%s</td><td class=k>%s</td><td class=v>%s</td></tr>' % (rows1[i] + rows1[i + 1]) for i in range(0, 16, 2))
    cmp_rows = [(u'销售量较上月（吨）', sgn(sd, 3), u'销售额较上月（万元）', sgn(wan(T_rev - P_rev), 3)),
                (u'毛利润较上月（万元）', sgn(wan(T_gro) - P_g, 3), u'毛利率较上月（百分点）', sgn(GM - P_g / wan(P_rev) * 100, 2)),
                (u'库存货值较上月（万元）', sgn(wan(T_val) - P_val, 3), u'库龄超30天在库（吨）', t3(aged_t)),
                (u'库龄超30天货值（万元）', t3(wan(aged_v)), u'', u'')]
    t1b = u'<table class=n2>%s</table>' % u''.join(u'<tr><td class=k>%s</td><td class=v>%s</td><td class=k>%s</td><td class=v>%s</td></tr>' % r for r in cmp_rows)
    if sealed:
        titleblock = u'<h1>闻喜厂边库2026年9月运营情况报告</h1><div class=sub>（统计期间：2026年9月1日—9月30日，数据截至9月30日）</div>'
        PERIOD = u'9月份'; AI1 = ai1(u'9月', u'月末')
    else:
        titleblock = u'<h1>闻喜厂边库2026年10月运营情况报告</h1><div class=sub>（统计期间：2026年10月1日—10月29日，数据截至10月29日）</div>'
        PERIOD = u'10月份'; AI1 = ai1(u'10月1日至29日', u'截至29日')
    P = []
    # --- 第 1 页
    p1 = titleblock + u'<h2>一、总体情况</h2>' + aibox(u'<p>%s</p>' % AI1) + \
        u'<div class=cap>表1　%s主要经营指标</div>' % PERIOD + t1 + t1b + \
        u'<div class=note>注：毛利、销售成本、库存货值按先进先出法核算；平均周转天数＝期末库存÷日均销量（日均销量按期间自然日30天计）；出库数量一律以闻喜库现场所填数量为准。</div>'
    P.append(p1)
    # --- 第 2 页：二
    rin = [(u'09月%02d日' % r[0], u'样张%02d%02d-%02d' % (9, r[0], k + 1), SP[r[1]], t3(r[2]), f(r[3], 2), f(r[4], 2), r[5]) for k, r in enumerate(inb)]
    rin.append((u'合计', u'%d车' % trucks_in, u'—', t3(tot_in), f(avgbuy, 2), f(tot_buy, 2), u'—'))
    p2 = u'<h2>二、入库情况</h2><p>本月共入库%d车、%s吨，采购金额%s万元，平均采购单价%s元/吨。采购单价均按建龙出厂价减103元/吨（93元/吨运费加10元/吨让价）确定。本月入库已结算%d车、未结算%d车。</p>' % (
        trucks_in, t3(tot_in), t3(wan(tot_buy)), f(avgbuy, 2), settled, unsett) + \
        u'<div class=cap>表2　%s入库明细</div>' % PERIOD + tbl([u'日期', u'发货单号', u'规格', u'重量（吨）', u'采购单价（元/吨）', u'采购金额（元）', u'结算状态'], rin, tot_rows=(len(rin) - 1,))
    P.append(p2)
    # --- 第 3 页：三
    top = top_cus[0]
    p3 = u'<h2>三、销售情况</h2><h3>（一）按客户</h3><p>本月共向%d家客户供货。%s提货%s吨，占本月销量的%s，为第一大客户；前三家客户合计提货%s吨，占%s。</p>' % (
        cust_n, top['name'], t3(top['tn']), pct(top['tn'], tot_sold), t3(c3), pct(c3, tot_sold))
    rc = []; idx = []
    for m in (u'样张经理甲', u'样张经理乙'):
        sub = [c for c in cus if c['mgr'] == m]
        for c in sub:
            rc.append((m, c['name'], c['trk'], t3(c['tn']), pct(c['tn'], tot_sold), t3(wan(c['rev'])), t3(wan(c['g'])), f(c['g'] / c['rev'] * 100, 2) + u'%'))
        st = sum(c['tn'] for c in sub); sr = sum(c['rev'] for c in sub); sg = sum(c['g'] for c in sub)
        rc.append((m + u'小计', u'—', sum(c['trk'] for c in sub), t3(st), pct(st, tot_sold), t3(wan(sr)), t3(wan(sg)), f(sg / sr * 100, 2) + u'%')); idx.append(len(rc) - 1)
    rc.append((u'合计', u'—', trucks_out, t3(tot_sold), u'100.0%', t3(wan(T_rev)), t3(wan(T_gro)), f(GM, 2) + u'%')); idx.append(len(rc) - 1)
    p3 += u'<div class=cap>表3　%s销售情况（按客户）</div>' % PERIOD + tbl([u'业务经理', u'客户名称', u'车次', u'销量（吨）', u'销量占比', u'销售额（万元）', u'毛利（万元）', u'毛利率'], rc, tot_rows=idx)
    r4 = [(SP[i], t3(SOLD[i]), f(PRICE[i], 2), f(COST[i], 2), f(gro[i] / SOLD[i], 2), f(gro[i], 2), f(gro[i] / rev[i] * 100, 2) + u'%') for i in range(6)]
    r4.append((u'合计', t3(tot_sold), f(T_rev / tot_sold, 2), f(T_cst / tot_sold, 2), f(GT, 2), f(T_gro, 2), f(GM, 2) + u'%'))
    p3 += u'<h3>（二）按规格</h3><p>销量最大的规格为%s，%s吨，占%s。成本均按先进先出法核算。</p>' % (SP[top_spec], t3(SOLD[top_spec]), pct(SOLD[top_spec], tot_sold)) + \
        u'<div class=cap>表4　%s销售情况（按规格）</div>' % PERIOD + tbl([u'规格', u'销量（吨）', u'平均售价（元/吨）', u'平均成本（元/吨）', u'吨钢毛利（元/吨）', u'毛利（元）', u'毛利率'], r4, tot_rows=(6,))
    r5 = [(k, t3(cat_t[k]), pct(cat_t[k], tot_sold), t3(wan(cat_r[k])), t3(wan(cat_g[k])), f(cat_gt[k], 2), f(cat_g[k] / cat_r[k] * 100, 2) + u'%') for k in (u'螺纹钢', u'盘螺')]
    p3 += u'<h3>（三）按品类</h3><p>%s吨钢毛利%s元/吨，高于%s的%s元/吨。</p>' % (hi, f(cat_gt[hi], 2), lo, f(cat_gt[lo], 2)) + \
        u'<div class=cap>表5　%s销售情况（按品类）</div>' % PERIOD + tbl([u'品类', u'销量（吨）', u'销量占比', u'销售额（万元）', u'毛利（万元）', u'吨钢毛利（元/吨）', u'毛利率'], r5)
    P.append(p3)
    # --- 第 4 页：四、五
    r6 = [(a, b, t3(c), d, t3(e), t3(wan(g))) for (a, b, c, d, e, g) in wk]
    r6.append((u'合计', trucks_in, t3(tot_in), trucks_out, t3(tot_sold), t3(wan(T_rev))))
    p4 = u'<h2>四、分周进出</h2><p>本月入库集中在第%d周，出库高峰为第2周，各周按自然周划分。</p>' % (1 + max(range(5), key=lambda i: wk[i][2])) + \
        u'<div class=cap>表6　%s分周进出情况</div>' % PERIOD + tbl([u'时间段', u'入库车数', u'入库量（吨）', u'出库车数', u'出库量（吨）', u'销售额（万元）'], r6, tot_rows=(5,))
    keys = [0, 3, 4]
    r7 = []
    for (d, b) in SCHED:
        dd = int(d[3:5]); r7.append([d + (u'（期初）' if dd == 1 else u'')] + sum([[u'%s' % f(guide(k, dd), 0), u'%s' % f(guide(k, dd) - 103, 0)] for k in keys], []))
    r7.append([u'期间我方均售价'] + sum([[f(PRICE[k], 2), u''] for k in keys], []))
    t7 = u'<table><tr><th rowspan=2>调价日</th><th colspan=2>%s</th><th colspan=2>%s</th><th colspan=2>%s</th></tr><tr>%s</tr>%s</table>' % (
        SP[0], SP[3], SP[4], u'<th>指导价</th><th>采购价</th>' * 3,
        u''.join(u'<tr>%s</tr>' % u''.join(u'<td class=%s>%s</td>' % (u'l' if j == 0 else u'r', c) for j, c in enumerate(r)) for r in r7[:-1]) +
        u'<tr class=s><td>%s</td>%s</tr>' % (r7[-1][0], u''.join(u'<td colspan=2>%s</td>' % r7[-1][1 + 2 * i] for i in range(3))))
    p4 += u'<h2>五、价格情况</h2><p>本月建龙共调价%d次，下旬指导价较月初%s。采购价＝指导价−103元/吨。</p>' % (len(SCHED) - 1, u'上调5元/吨' if guide(3, 25) > guide(3, 1) else u'持平') + \
        u'<div class=cap>表7　建龙指导价与我方采购价（元/吨）</div>' + t7
    P.append(p4)
    # --- 第 5 页：六
    r8 = [(SP[i], t3(OPEN[i]), t3(IN_T[i]), t3(SOLD[i]), t3(CLOSE[i])) for i in range(6)]
    r8.append((u'合计', t3(tot_open), t3(tot_in), t3(tot_sold), t3(tot_close)))
    r9 = [(SP[i], t3(CLOSE[i]), t3(wan(val[i])), f(SC[i], 2), u'%02d月%02d日' % EARLY[i], AGE[i], stat(AGE[i])) for i in range(6)]
    r9.append((u'合计', t3(tot_close), t3(wan(T_val)), f(T_val / tot_close, 2), u'—', u'—', u'—'))
    p5 = u'<h2>六、库存情况</h2><p>月末在库%d个规格共%s吨，库存货值%s万元，平均周转天数%s天。库龄超过30天的规格%d个，合计%s吨，其中需加快消化的%d个。</p>' % (
        6, t3(tot_close), t3(wan(T_val)), f(turn, 1), len(over30), t3(aged_t), sum(1 for a in AGE if a > 60)) + \
        u'<div class=cap>表8　%s分规格收发存（吨）</div>' % PERIOD + tbl([u'规格', u'期初', u'本月入库', u'本月出库', u'期末'], r8, tot_rows=(6,)) + \
        u'<div class=cap>表9　%s库存明细</div>' % PERIOD + tbl([u'规格', u'结存（吨）', u'货值（万元）', u'成本单价（元/吨）', u'最早入库', u'库龄（天）', u'状态'], r9, tot_rows=(6,)) + \
        u'<div class=note>注：库龄＝截至日减最早入库层日期；30天及以内为正常，31至60天为关注，超过60天为需加快消化。</div>'
    P.append(p5)
    # --- 第 6 页：七、八、表10、资金占用
    p6 = u'<h2>七、主要工作</h2><p>（一）严格执行先款后货，未收款不放货。</p><p>（二）出库数量一律以闻喜库现场所填数量为准。</p><p>（三）每日对账，当日出入库与单据逐笔核对。</p><p>（四）跟进建龙调价，按指导价减103元/吨核定采购价。</p>' + \
        u'<h2>八、存在的问题</h2>' + aibox(u''.join(u'<p>（%s）%s</p>' % (u'一二三四五'[i], s2[i]) for i in range(5)))
    r10 = [(u'09月11日', u'样张客户04', SP[4], u'36.020', u'3,038.00', u'3,056.40', u'−662.78'), (u'09月19日', u'样张客户05', SP[3], u'35.480', u'2,931.00', u'2,958.46', u'−974.20'),
           (u'09月26日', u'样张客户02', SP[2], u'36.150', u'3,070.00', u'3,059.84', u'+367.48')]
    r10 = [(u'09月11日', u'样张客户04', SP[4], u'36.020', u'2,998.00', u'3,014.75', u'−603.30'), (u'09月19日', u'样张客户05', SP[3], u'35.480', u'2,931.00', u'2,958.46', u'−974.20'), (u'09月26日', u'样张客户02', SP[2], u'36.150', u'3,043.00', u'3,059.84', u'−608.77')]
    loss = D('603.30') + D('974.20') + D('608.77')
    p6 += u'<div class=cap>表10　%s逐单亏损清单</div>' % PERIOD + tbl([u'日期', u'客户', u'规格', u'数量（吨）', u'售价（元/吨）', u'成本（元/吨）', u'亏损（元）'], r10) + \
        u'<div class=cap>表11　资金占用</div><table class=n2><tr><th>已用额度（万元）</th><th>额度（万元）</th><th>占用率（%%）</th></tr><tr><td class=v>%s</td><td class=v>%s</td><td class=v>%s</td></tr></table>' % (u'1,326.400', u'3,000.000', u'44.2')
    # 修正第(五)条与表10 一致
    p6 = p6.replace(u'合计亏损1,236.50元', u'合计亏损%s元' % f(loss, 2))
    P.append(p6)
    # --- 第 7 页：九、落款
    p7 = u'<h2>九、下步工作安排</h2>' + aibox(u''.join(u'<p>（%s）%s</p>' % (u'一二三四五'[i], s3[i]) for i in range(5))) + \
        u'<div class=sign>山晋国贸　闻喜厂边库<br>2026年10月29日</div>' + \
        u'<div class=ver>模板 v1　计算 v1　%s</div>' % (u'快照 revision 3' if sealed else u'未封存，现算')
    P.append(p7)
    return P

def pagehtml(sealed, P, only=None, single=False):
    n = len(P); out = []
    for i, c in enumerate(P):
        if only and (i + 1) not in only: continue
        out.append(u'<div class="pg%s" id="p%d">%s%s%s</div>' % (u' single' if single else u'', i + 1, hdr(sealed, None), c, ftr(sealed, i + 1, n)))
    return u''.join(out)
def write(name, body, w, h, scale=2, extra_css=u''):
    html = u'<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>%s</title><style>%s%s</style></head><body>%s</body></html>' % (name, CSS, extra_css, body)
    hp = os.path.join(OUT, name + u'.html'); io.open(hp, 'w', encoding='utf-8').write(html)
    subprocess.run([CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=%d' % scale, '--window-size=%d,%d' % (w, h), '--screenshot=' + os.path.join(OUT, name + u'.png'), 'file://' + hp], capture_output=True, timeout=120)
    return hp

if __name__ == '__main__':
    mode = sys.argv[1] if len(sys.argv) > 1 else 'all'
    Ps = pages(True); Pu = pages(False)
    if mode == 'check':
        body = pagehtml(True, Ps) + pagehtml(False, Pu)
        body += u'<script>document.title=[...document.querySelectorAll(".pg")].map(function(p){var m=0;[...p.children].forEach(function(c){if(!c.classList.contains("hd")&&!c.classList.contains("ft")){var r=c.getBoundingClientRect().bottom-p.getBoundingClientRect().top;if(r>m)m=r}});return Math.round(m)}).join(",")</script>'
        hp = write(u'_check', u'<div class=row>%s</div>' % body, 100, 100, 1)
        r = subprocess.run([CH, '--headless=new', '--disable-gpu', '--virtual-time-budget=2000', '--dump-dom', 'file://' + hp], capture_output=True, timeout=60)
        import re
        print(re.findall(r'<title>([^<]*)</title>', r.stdout.decode('utf-8'))); sys.exit()
    N = len(Ps)
    # 161-02 每页单张 + 总览
    for i in range(N):
        write(u'161-02-样张假数-第%d页' % (i + 1), pagehtml(True, Ps, only=[i + 1], single=True), 794, 1123)
    write(u'161-02-样张假数-总览', u'<div class=row>%s</div>' % pagehtml(True, Ps), 80 + 834 * N, 1203, 1)
    write(u'161-02u-样张假数-数据未封存-第1页与末页', u'<div class=row>%s</div>' % pagehtml(False, Pu, only=[1, N]), 80 + 834 * 2, 1203, 1)
