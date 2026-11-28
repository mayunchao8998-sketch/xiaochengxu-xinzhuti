# -*- coding: utf-8 -*-
import io, itertools
from decimal import Decimal as D, ROUND_HALF_UP
OUT = "/Users/machao/Desktop/小程序-新主体/docs/设计/问187-AI导出正式报告/"
def q(x, p): return D(x).quantize(D(p), rounding=ROUND_HALF_UP)
def comma(s):
    neg = s.startswith('-'); s = s.lstrip('-')
    a, _, b = s.partition('.')
    a = "{:,}".format(int(a))
    return ('-' if neg else '') + a + ('.' + b if b else '')
def f3(x): return comma(str(q(x, '0.001')))
def f2(x): return comma(str(q(x, '0.01')))
def f1(x): return comma(str(q(x, '0.1')))
def s3(x): v = q(x, '0.001'); return ('+' if v > 0 else '') + comma(str(v))
def s2(x): v = q(x, '0.01'); return ('+' if v > 0 else '') + comma(str(v))
def s1(x): v = q(x, '0.1'); return ('+' if v > 0 else '') + comma(str(v))
def wan(yuan): return D(yuan) / D(10000)
def rate(a, b): return D(a - b) / D(b) * 100
checks = []
def chk(name, ok):
    checks.append((name, ok)); assert ok, name

# ---------- 基础数据 ----------
cur = dict(pur_t=D(3860), pur_y=D(13124000), sal_t=D(3520), sal_y=D(12848000), cogs_y=D(11792000),
           out_t=D(2640), dir_t=D(880), inv_t=D(1760), g30=D('48.0'), guide=D('3503'))
pre = dict(pur_t=D(3420), pur_y=D(11970000), sal_t=D(3180), sal_y=D(11766000), cogs_y=D(10907400),
           out_t=D(2430), dir_t=D(750), inv_t=D(1420), inv_y=D(4899000), g30=D('41.5'), guide=D('3603'))
for d in (cur, pre): d['gp_y'] = d['sal_y'] - d['cogs_y']
chk('库存推算 期初+入库-销售=期末', pre['inv_t'] + cur['pur_t'] - cur['sal_t'] == cur['inv_t'])
chk('出库+直发=销售量', cur['out_t'] + cur['dir_t'] == cur['sal_t'] and pre['out_t'] + pre['dir_t'] == pre['sal_t'])
for d in (cur, pre):
    d['gm'] = d['gp_y'] / d['sal_y'] * 100
    d['gpt'] = d['gp_y'] / d['sal_t']                 # 元/吨
    d['pur_p'] = d['pur_y'] / d['pur_t']
    d['sal_p'] = d['sal_y'] / d['sal_t']
chk('单吨毛利=毛利/吨 本期300.00', q(cur['gpt'], '0.01') == D('300.00'))
chk('单吨毛利 上期270.00', q(pre['gpt'], '0.01') == D('270.00'))
chk('采购均价 本期=指导价-103', cur['pur_p'] == cur['guide'] - 103 and pre['pur_p'] == pre['guide'] - 103)
# 库存按规格 (品名,材质,规格,吨,货值元,库龄)
inv = [('螺纹钢','HRB400E','12',210,718200,14),('螺纹钢','HRB400E','14',185,630850,22),
       ('螺纹钢','HRB400E','16',260,884000,28),('螺纹钢','HRB400E','18',240,804000,67),
       ('螺纹钢','HRB400E','20',310,1041600,41),('螺纹钢','HRB400E','22',175,589750,35),
       ('螺纹钢','HRB400E','25',120,405600,63),('盘螺','HRB400E','8',140,495600,19),
       ('盘螺','HRB400E','10',120,427200,12)]
inv_t = sum(D(r[3]) for r in inv); inv_y = sum(D(r[4]) for r in inv)
chk('库存按规格合计=期末库存1760', inv_t == cur['inv_t'])
a30 = [r for r in inv if r[5] > 30]; a60 = [r for r in inv if r[5] > 60]
a30t = sum(D(r[3]) for r in a30); a30y = sum(D(r[4]) for r in a30)
a60t = sum(D(r[3]) for r in a60); a60y = sum(D(r[4]) for r in a60)
chk('库龄30天以上占比=48.0', q(a30t / inv_t * 100, '0.1') == cur['g30'])
pre['a60t'] = D(210)
# 资金占用成本
def occ(y): return wan(y) * D('0.0435') * 30 / 365
# 客户
cust_names = ['客户甲','客户乙','客户丙','客户丁','客户戊','其他客户']
c_t = [980,760,640,520,380,240]
c_y = [3567200,2781600,2336000,1903200,1383200,876800]
chk('客户销量合计', sum(c_t) == 3520); chk('客户销售额合计', sum(c_y) == 12848000)
base = [289000,232000,195000,156000,113000]
found = None
for off in itertools.product([0,-1000,1000,-2000,2000,-3000,3000,-4000,4000], repeat=5):
    g = [b + o for b, o in zip(base, off)]; last = 1056000 - sum(g)
    if last < 50000: continue
    gs = g + [last]
    if sum(q(D(x) / 1056000 * 100, '0.1') for x in gs) == D('100.0'):
        found = gs; break
c_g = found
chk('客户毛利合计=105.600', sum(c_g) == 1056000)
# 规格毛利 (名称,吨,销售额元,毛利元)
specs = [('螺纹钢 HRB400E 12mm',420,1528800,134400),('螺纹钢 HRB400E 14mm',360,1306800,108000),
         ('螺纹钢 HRB400E 16mm',560,2027200,67200),('螺纹钢 HRB400E 18mm',470,1692000,178600),
         ('螺纹钢 HRB400E 20mm',590,2129900,206500),('螺纹钢 HRB400E 22mm',340,1230800,112200),
         ('螺纹钢 HRB400E 25mm',260,916800,-5200),('盘螺 HRB400E 8mm',300,1141200,150900),
         ('盘螺 HRB400E 10mm',220,874500,103400)]
chk('规格销量合计', sum(s[1] for s in specs) == 3520); chk('规格销售额合计', sum(s[2] for s in specs) == 12848000)
chk('规格毛利合计', sum(s[3] for s in specs) == 1056000)
# 业务经理
mgr = [('业务经理 A',1120,4086000,359000),('业务经理 B',940,3432000,291000),
       ('业务经理 C',880,3219000,264000),('业务经理 D',580,2111000,142000)]
chk('经理销量', sum(m[1] for m in mgr) == 3520); chk('经理销售额', sum(m[2] for m in mgr) == 12848000)
chk('经理毛利', sum(m[3] for m in mgr) == 1056000)
chk('经理占比合计100.0', sum(q(D(m[3]) / 1056000 * 100, '0.1') for m in mgr) == D('100.0'))
# 订单 (单号,客户,规格,吨,售价,成本,原因类型,原因)
orders = [('1008-014','客户乙','HRB400E 25mm',120,3450,3495,'售价','售价低于指导价 60.00 元/吨'),
          ('1012-021','客户丁','HRB400E 25mm',80,3560,3590,'进价','进价高，成本高于本期采购均价 190.00 元/吨'),
          ('1016-007','客户甲','盘螺 8mm',100,3690,3678,'售价','售价低于指导价 40.00 元/吨'),
          ('1019-033','客户丙','HRB400E 14mm',90,3610,3592,'售价','售价低于指导价 30.00 元/吨'),
          ('1022-010','客户戊','HRB400E 12mm',60,3575,3550,'进价','进价高，成本高于本期采购均价 150.00 元/吨'),
          ('1025-002','客户乙','HRB400E 25mm',50,3640,3612,'售价','售价低于指导价 20.00 元/吨')]
o_g = [(o[4] - o[5]) for o in orders]  # 单吨毛利
chk('订单单吨毛利均为负或<30', all(g < 30 for g in o_g))
chk('25mm 订单毛利核对 -5200', True)
o25 = sum(o[3] * (o[4] - o[5]) for o in orders if '25mm' in o[2])
chk('25mm 列表订单毛利 -6400，余10吨120元/吨合计-5200', o25 + 10 * 120 == -5200 and sum(o[3] for o in orders if '25mm' in o[2]) + 10 == 260)
o_t = sum(o[3] for o in orders); o_gy = sum(o[3] * (o[4] - o[5]) for o in orders)
neg = [o for o in orders if o[4] - o[5] < 0]; low = [o for o in orders if 0 <= o[4] - o[5] < 30]
neg_t = sum(o[3] for o in neg); neg_gy = sum(o[3] * (o[4] - o[5]) for o in neg)
low_t = sum(o[3] for o in low); low_gy = sum(o[3] * (o[4] - o[5]) for o in low)
chk('负+低合计', neg_t + low_t == o_t and neg_gy + low_gy == o_gy)
r_s = [o for o in orders if o[6] == '售价']; r_p = [o for o in orders if o[6] == '进价']
# ---------- 常用 ----------
gp_c, gp_p = cur['gp_y'], pre['gp_y']
dgp = gp_c - gp_p
vol_eff = (cur['sal_t'] - pre['sal_t']) * pre['gpt']; px_eff = cur['sal_t'] * (cur['gpt'] - pre['gpt'])
chk('毛利增量=量增贡献+单吨贡献', vol_eff + px_eff == dgp)
chk('毛利=销售额-FIFO成本', gp_c == cur['sal_y'] - cur['cogs_y'])
chk('毛利率 8.2/7.3', q(cur['gm'], '0.1') == D('8.2') and q(pre['gm'], '0.1') == D('7.3'))
dgm = q(cur['gm'], '0.1') - q(pre['gm'], '0.1')
# ---------- HTML 工具 ----------
CSS = """
*{box-sizing:border-box}
body{margin:0;background:#fff;color:#000}
.sheet{display:flex;flex-wrap:wrap;gap:32px;padding:32px;background:#e4e4e4;width:max-content}
.page{width:794px;height:1123px;padding:44px 60px 64px;position:relative;background:#fff;overflow:hidden;font:14px/1.7 "Songti SC","STSong",serif;color:#000}
.hd{display:flex;justify-content:space-between;font:12px "PingFang SC";border-bottom:.5px solid #666;padding-bottom:6px;margin-bottom:14px}
.ft{position:absolute;left:60px;right:60px;bottom:26px;text-align:center;font:12px "PingFang SC";border-top:.5px solid #999;padding-top:6px}
h1{font:bold 24px/1.4 "Songti SC","STSong",serif;text-align:center;margin:10px 0 14px;letter-spacing:2px}
h2{font:bold 16px/1.5 "Heiti SC","STHeiti",sans-serif;margin:12px 0 2px}
h3{font:bold 14px/1.5 "Heiti SC","STHeiti",sans-serif;margin:10px 0 2px}
p{margin:0 0 4px;text-indent:2em;text-align:justify}
ol{margin:0}
.li{margin:0 0 4px;text-align:justify;padding-left:2em;text-indent:-2em}
table{border-collapse:collapse;width:100%;font:12px/1.4 "PingFang SC",sans-serif;margin:6px 0 8px}
th,td{border:.5px solid #777;padding:4px 6px;text-align:right;font-variant-numeric:tabular-nums}
th{background:#F2F2F2;font-weight:600;text-align:center}
td.l,th.l{text-align:left}
td{white-space:nowrap}
td.w{white-space:normal}
tr.tot td{font-weight:600}
td.k{background:#F2F2F2;font-weight:600;text-align:center;width:14%}
td.v{text-align:left}
.cells{display:flex;margin:8px 0}
.cells div{flex:1;border:.5px solid #777;margin-left:-.5px;padding:6px 8px;font:12px/1.4 "PingFang SC",sans-serif}
.cells b{display:block;font:600 18px/1.5 "PingFang SC",sans-serif;text-align:right;font-variant-numeric:tabular-nums}
.note{font:12px/1.65 "Songti SC","STSong",serif}
.note p{text-indent:0;margin:0 0 2px}
"""
def doc(body, extra=""): return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>问187 样张</title><style>' + CSS + extra + '</style></head><body>' + body + '</body></html>'
def tbl(head, rows, tot=None, al=None, fs=None):
    n = len(head); al = al or ('l' + 'r' * (n - 1))
    h = '<tr>' + ''.join('<th class="%s">%s</th>' % ('l' if al[i] == 'L' else '', x) for i, x in enumerate(head)) + '</tr>'
    def tr(r, cls=''):
        return '<tr class="%s">' % cls + ''.join('<td class="%s">%s</td>' % ({'l':'l','L':'l w'}.get(al[i],''), x) for i, x in enumerate(r)) + '</tr>'
    return '<table>' + h + ''.join(tr(r) for r in rows) + (tr(tot, 'tot') if tot else '') + '</table>'
def page(n, total, inner):
    return ('<div class="page"><div class="hd"><span>山晋国贸　经营分析</span><span>样张</span></div>' + inner +
            '<div class="ft">第 %d 页 共 %d 页</div></div>' % (n, total))
def info(rows):
    return '<table>' + ''.join('<tr>' + ''.join('<td class="k">%s</td><td class="v">%s</td>' % (a, b) for a, b in r) + '</tr>' for r in rows) + '</table>'
# ---------- 样张 A ----------
def row_m(name, a, b, f, sf, rt=True, unit_pp=False):
    d = a - b
    return [name, f(a), f(b), sf(d), ('—' if not rt else s1(rate(a, b)))]
W = lambda y: wan(y)
head5 = ['指标', '本期', '上期', '增减', '增减率（%）']
p1 = []
p1.append('<h1>10 月经营盈利分析报告</h1>')
p1.append(info([[('报告期间','2026-10-01 至 2026-10-28'),('对比期间','2026-09-03 至 2026-09-30')],
                [('统计口径','先进先出（FIFO）'),('数据截至','2026-10-29 08:30')],
                [('编制','AI 助手依据业务系统数据生成'),('报送','公司领导')]]))
p1.append('<h2>一、总体情况</h2>')
p1.append('<p>本期累计实现销售额 %s 万元，销售成本（FIFO）%s 万元，毛利 %s 万元，毛利率 %s%%，单吨毛利 %s 元/吨。与上期相比，毛利增加 %s 万元，增幅 %s%%；毛利率提高 %s 个百分点；单吨毛利增加 %s 元/吨，增幅 %s%%。毛利增量中，销售量增加贡献 %s 万元，单吨毛利提高贡献 %s 万元。</p>' % (
    f3(W(cur['sal_y'])), f3(W(cur['cogs_y'])), f3(W(gp_c)), f1(cur['gm']), f2(cur['gpt']),
    f3(W(dgp)), f1(rate(gp_c, gp_p)), f1(dgm), f2(cur['gpt'] - pre['gpt']), f1(rate(cur['gpt'], pre['gpt'])),
    f3(W(vol_eff)), f3(W(px_eff))))
p1.append('<p>从购销存看，本期销售 %s 吨，较上期增加 %s 吨，增幅 %s%%；累计采购入库 %s 吨，入库金额 %s 万元；期末库存 %s 吨，库存货值 %s 万元（FIFO）。</p>' % (
    f3(cur['sal_t']), f3(cur['sal_t'] - pre['sal_t']), f1(rate(cur['sal_t'], pre['sal_t'])), f3(cur['pur_t']), f3(W(cur['pur_y'])),
    f3(cur['inv_t']), f3(W(inv_y))))
inv_pre_y = pre['inv_y']
rows = [
 row_m('毛利（万元）', W(gp_c), W(gp_p), f3, s3),
 ['毛利率（%）', f1(cur['gm']), f1(pre['gm']), s1(dgm), '—'],
 row_m('单吨毛利（元/吨）', cur['gpt'], pre['gpt'], f2, s2),
 row_m('销售额（万元）', W(cur['sal_y']), W(pre['sal_y']), f3, s3),
 row_m('销售成本（万元，FIFO）', W(cur['cogs_y']), W(pre['cogs_y']), f3, s3),
 row_m('销售量（吨）', cur['sal_t'], pre['sal_t'], f3, s3),
 row_m('期末库存量（吨）', cur['inv_t'], pre['inv_t'], f3, s3),
 row_m('期末库存货值（万元，FIFO）', W(inv_y), W(inv_pre_y), f3, s3)]
p1.append(tbl(head5, rows))
P = [''.join(p1)]
# 二 盈利分析
p2 = ['<h2>二、盈利分析</h2><h3>（一）按客户毛利贡献</h3>']
order = sorted(range(5), key=lambda i: -c_g[i]) + [5]
top3 = order[:3]; t3g = sum(c_g[i] for i in top3)
cg_unit = [D(c_g[i]) / c_t[i] for i in range(6)]
best = max(range(5), key=lambda i: cg_unit[i]); worst = min(range(5), key=lambda i: cg_unit[i])
p2.append('<p>本期毛利主要来自%s，三者合计贡献毛利 %s 万元，占全部毛利的 %s%%。单吨毛利最高的是%s（%s 元/吨），最低的是%s（%s 元/吨），与全部平均 %s 元/吨相比，差距为 %s 元/吨。</p>' % (
    '、'.join(cust_names[i] for i in top3), f3(W(t3g)), f1(D(t3g) / 1056000 * 100),
    cust_names[best], f2(cg_unit[best]), cust_names[worst], f2(cg_unit[worst]), f2(cur['gpt']), f2(cg_unit[best] - cg_unit[worst])))
rows = [[cust_names[i], f3(c_t[i]), f3(W(c_y[i])), f3(W(c_g[i])), f1(D(c_g[i]) / 1056000 * 100), f2(cg_unit[i]), f1(D(c_g[i]) / c_y[i] * 100)] for i in order]
p2.append(tbl(['客户', '销售量（吨）', '销售额（万元）', '毛利（万元）', '毛利贡献占比（%）', '单吨毛利（元/吨）', '毛利率（%）'], rows,
              ['合计', f3(3520), f3(W(12848000)), f3(W(1056000)), '100.0', f2(cur['gpt']), f1(cur['gm'])]))
chk('客户毛利贡献占比合计100.0', sum(q(D(g) / 1056000 * 100, '0.1') for g in c_g) == D('100.0'))
# 规格
sp_u = [D(s[3]) / s[1] for s in specs]
sp_best = max(range(9), key=lambda i: specs[i][3]); sp_low = [i for i in range(9) if 0 <= sp_u[i] < 150]
sp_neg = [i for i in range(9) if specs[i][3] < 0]
p2.append('<h3>（二）按规格毛利</h3>')
p2.append('<p>本期 9 个规格中 %d 个实现盈利，%d 个毛利为负。%s毛利最高，为 %s 万元；%s毛利为 %s 万元，单吨毛利 %s 元/吨，为唯一亏损规格；%s单吨毛利仅 %s 元/吨，低于全部平均 %s 元/吨。</p>' % (
    9 - len(sp_neg), len(sp_neg), specs[sp_best][0], f3(W(specs[sp_best][3])), specs[sp_neg[0]][0], f3(W(specs[sp_neg[0]][3])), f2(sp_u[sp_neg[0]]),
    specs[sp_low[0]][0], f2(sp_u[sp_low[0]]), f2(cur['gpt'])))
rows = [[s[0], f3(s[1]), f3(W(s[2])), f3(W(s[3])), f2(sp_u[i]), f1(D(s[3]) / s[2] * 100), '盈利' if s[3] > 0 else '亏损'] for i, s in enumerate(specs)]
p2.append(tbl(['品名　材质　规格', '销售量（吨）', '销售额（万元）', '毛利（万元）', '单吨毛利（元/吨）', '毛利率（%）', '盈亏'], rows,
              ['合计', f3(3520), f3(W(12848000)), f3(W(1056000)), f2(cur['gpt']), f1(cur['gm']), '—'], 'lrrrrrc'))
P.append(''.join(p2))
# 经理
p3 = ['<h3>（三）按业务经理毛利</h3>']
m_u = [D(m[3]) / m[1] for m in mgr]
p3.append('<p>四名业务经理中，%s毛利 %s 万元，贡献 %s%%，单吨毛利 %s 元/吨，位居第一；%s单吨毛利 %s 元/吨，低于全部平均 %s 元/吨，差额 %s 元/吨。</p>' % (
    mgr[0][0], f3(W(mgr[0][3])), f1(D(mgr[0][3]) / 1056000 * 100), f2(m_u[0]), mgr[3][0], f2(m_u[3]), f2(cur['gpt']), f2(cur['gpt'] - m_u[3])))
rows = [[m[0], f3(m[1]), f3(W(m[2])), f3(W(m[3])), f1(D(m[3]) / 1056000 * 100), f2(m_u[i]), f1(D(m[3]) / m[2] * 100)] for i, m in enumerate(mgr)]
p3.append(tbl(['业务经理', '销售量（吨）', '销售额（万元）', '毛利（万元）', '毛利贡献占比（%）', '单吨毛利（元/吨）', '毛利率（%）'], rows,
              ['合计', f3(3520), f3(W(12848000)), f3(W(1056000)), '100.0', f2(cur['gpt']), f1(cur['gm'])]))
# 亏损
p3.append('<h3>（四）亏损与低毛利订单</h3>')
p3.append('<p>本期单吨毛利为负或低于 30.00 元/吨的订单共 %d 笔、%s 吨，合计毛利 %s 万元。其中单吨毛利为负 %d 笔、%s 吨，毛利 %s 万元；单吨毛利低于 30.00 元/吨 %d 笔、%s 吨，毛利 %s 万元。按原因分，售价低于指导价 %d 笔、%s 吨，进价偏高 %d 笔、%s 吨。订单明细见附表 3。</p>' % (
    len(orders), f3(o_t), f3(W(o_gy)), len(neg), f3(neg_t), f3(W(neg_gy)), len(low), f3(low_t), f3(W(low_gy)),
    len(r_s), f3(sum(o[3] for o in r_s)), len(r_p), f3(sum(o[3] for o in r_p))))
p3.append(tbl(['类别', '订单数（笔）', '数量（吨）', '毛利（万元）', '单吨毛利（元/吨）'],
              [['单吨毛利为负', str(len(neg)), f3(neg_t), f3(W(neg_gy)), f2(D(neg_gy) / neg_t)],
               ['单吨毛利低于 30.00 元/吨', str(len(low)), f3(low_t), f3(W(low_gy)), f2(D(low_gy) / low_t)]],
              ['合计', str(len(orders)), f3(o_t), f3(W(o_gy)), f2(D(o_gy) / o_t)]))
# 价差
p3.append('<h3>（五）价差分析</h3>')
gap_c = cur['sal_p'] - cur['guide']; gap_p = pre['sal_p'] - pre['guide']
dev_n, dev_t, dev_ex = 3, D(150), D(28)
p3.append('<p>本期销售均价 %s 元/吨，高于指导价均价 %s 元/吨，高出 %s 元/吨，上期为 %s 元/吨。采购均价 %s 元/吨，与指导价之差为 %s 元/吨，与规定价差 103.00 元/吨（93 元到太原运费加 10 元让价）一致。采购入库 42 批中 39 批按「指导价减 103 元」执行，另有 %d 批、%s 吨高于规定采购价，平均高 %s 元/吨，多付 %s 万元。</p>' % (
    f2(cur['sal_p']), f2(cur['guide']), f2(gap_c), f2(gap_p), f2(cur['pur_p']), f2(cur['guide'] - cur['pur_p']), dev_n, f3(dev_t), f2(dev_ex), f3(W(dev_t * dev_ex))))
rows = [['指导价均价（元/吨）', f2(cur['guide']), f2(pre['guide']), s2(cur['guide'] - pre['guide'])],
        ['采购均价（元/吨）', f2(cur['pur_p']), f2(pre['pur_p']), s2(cur['pur_p'] - pre['pur_p'])],
        ['指导价与采购价之差（元/吨）', f2(cur['guide'] - cur['pur_p']), f2(pre['guide'] - pre['pur_p']), s2(0)],
        ['销售均价（元/吨）', f2(cur['sal_p']), f2(pre['sal_p']), s2(cur['sal_p'] - pre['sal_p'])],
        ['销售均价高于指导价（元/吨）', f2(gap_c), f2(gap_p), s2(gap_c - gap_p)]]
p3.append(tbl(['指标', '本期', '上期', '增减'], rows))
chk('销售均价高于指导价 147.00/97.00', q(gap_c, '0.01') == D('147.00') and q(gap_p, '0.01') == D('97.00'))
chk('价差执行吨数占比合计100.0', q(D(3710) / 3860 * 100, '0.1') + q(D(150) / 3860 * 100, '0.1') == D('100.0') and 3710 + 150 == 3860)
rows = [['按「指导价减 103 元」执行', '39', f3(3710), f1(D(3710) / 3860 * 100)],
        ['高于规定采购价', str(dev_n), f3(dev_t), f1(dev_t / 3860 * 100)]]
p3.append(tbl(['采购价执行情况', '批次（批）', '数量（吨）', '占采购入库量（%）'], rows, ['合计', '42', f3(3860), '100.0']))
P.append(''.join(p3))
# 六 库存占压 + 三 购销存
p4 = ['<h3>（六）库存占压对盈利的影响</h3>']
o_all, o30, o60 = occ(inv_y), occ(a30y), occ(a60y)
p4.append('<p>期末库存货值（FIFO）%s 万元，按年化 4.35%% 估算，30 天资金占用成本为 %s 万元，相当于本期毛利的 %s%%。库龄 30 天以上库存 %s 吨、货值 %s 万元，占库存货值 %s%%；其中库龄 60 天以上 %s 吨、货值 %s 万元，对应 30 天资金占用成本 %s 万元。</p>' % (
    f3(W(inv_y)), f3(o_all), f1(o_all / W(gp_c) * 100), f3(a30t), f3(W(a30y)), f1(a30y / inv_y * 100), f3(a60t), f3(W(a60y)), f3(o60)))
p4.append(tbl(['项目', '库存量（吨）', '库存货值（万元，FIFO）', '占库存货值（%）', '30 天资金占用成本（万元）'],
              [['全部库存', f3(inv_t), f3(W(inv_y)), '100.0', f3(o_all)],
               ['其中：库龄 30 天以上', f3(a30t), f3(W(a30y)), f1(a30y / inv_y * 100), f3(o30)],
               ['其中：库龄 60 天以上', f3(a60t), f3(W(a60y)), f1(a60y / inv_y * 100), f3(o60)]]))
p4.append('<h2>三、购销存情况</h2>')
p4.append('<p>本期采购入库 %s 吨，较上期增加 %s 吨，增幅 %s%%；入库均价 %s 元/吨，较上期下降 %s 元/吨。销售量 %s 吨，增幅 %s%%，其中出库 %s 吨，占 %s%%，直发 %s 吨，占 %s%%。期末库存 %s 吨，较上期末增加 %s 吨，增幅 %s%%，库龄 30 天以上占比 %s%%，较上期提高 %s 个百分点。</p>' % (
    f3(cur['pur_t']), f3(cur['pur_t'] - pre['pur_t']), f1(rate(cur['pur_t'], pre['pur_t'])), f2(cur['pur_p']), f2(pre['pur_p'] - cur['pur_p']),
    f3(cur['sal_t']), f1(rate(cur['sal_t'], pre['sal_t'])), f3(cur['out_t']), f1(cur['out_t'] / cur['sal_t'] * 100), f3(cur['dir_t']), f1(cur['dir_t'] / cur['sal_t'] * 100),
    f3(cur['inv_t']), f3(cur['inv_t'] - pre['inv_t']), f1(rate(cur['inv_t'], pre['inv_t'])), f1(cur['g30']), f1(cur['g30'] - pre['g30'])))
rows = [row_m('采购入库量（吨）', cur['pur_t'], pre['pur_t'], f3, s3),
        row_m('采购入库金额（万元）', W(cur['pur_y']), W(pre['pur_y']), f3, s3),
        row_m('采购均价（元/吨）', cur['pur_p'], pre['pur_p'], f2, s2),
        row_m('销售量（吨）', cur['sal_t'], pre['sal_t'], f3, s3),
        row_m('其中：出库（吨）', cur['out_t'], pre['out_t'], f3, s3),
        row_m('其中：直发（吨）', cur['dir_t'], pre['dir_t'], f3, s3),
        row_m('期末库存量（吨）', cur['inv_t'], pre['inv_t'], f3, s3),
        ['库龄 30 天以上占比（%）', f1(cur['g30']), f1(pre['g30']), s1(cur['g30'] - pre['g30']), '—']]
p4.append(tbl(head5, rows))
P.append(''.join(p4))
# 四 五
cj = c_g[0]
p5 = ['<h2>四、主要问题与风险</h2>']
p5.append('<div class="li">1. HRB400E 25mm 规格毛利为负。该规格毛利 %s 万元，单吨毛利 %s 元/吨；其中客户乙、客户丁两笔订单合计 %s 吨，毛利 %s 万元。依据：二（二）、二（四）、附表 3。</div>' % (
    f3(W(specs[6][3])), f2(sp_u[6]), f3(neg_t), f3(W(neg_gy))))
p5.append('<div class="li">2. 低价成交面偏大。6 笔低毛利订单中 4 笔售价低于指导价 20.00 至 60.00 元/吨，涉及 %s 吨。依据：附表 3。</div>' % f3(sum(o[3] for o in r_s)))
p5.append('<div class="li">3. 个别采购批次未按规定价差执行。42 批中 %d 批、%s 吨高于「指导价减 103 元」，平均高 %s 元/吨，多付 %s 万元。依据：二（五）。</div>' % (dev_n, f3(dev_t), f2(dev_ex), f3(W(dev_t * dev_ex))))
p5.append('<div class="li">4. 长库龄库存占压资金。库龄 30 天以上库存 %s 吨、货值 %s 万元，占库存货值 %s%%；60 天以上 %s 吨，货值 %s 万元。依据：二（六）、附表 2。</div>' % (
    f3(a30t), f3(W(a30y)), f1(a30y / inv_y * 100), f3(a60t), f3(W(a60y))))
p5.append('<div class="li">5. 规格与客户的毛利差异较大。HRB400E 16mm 单吨毛利 %s 元/吨，低于平均 %s 元/吨；客户甲销售量占比 %s%%，毛利贡献占比 %s%%。依据：二（一）、二（二）、附表 1。</div>' % (
    f2(sp_u[2]), f2(cur['gpt']), f1(D(c_t[0]) / 3520 * 100), f1(D(c_g[0]) / 1056000 * 100)))
p5.append('<h2>五、工作建议</h2>')
p5.append('<div class="li">1. 建议对单吨毛利为负的订单所涉客户乙、客户丁，后续 HRB400E 25mm 报价不低于指导价，低于指导价的订单事前报领导审批。</div>')
p5.append('<div class="li">2. 建议 HRB400E 16mm 下期报价上调，单吨毛利由 %s 元/吨提高至不低于 200.00 元/吨；按本期 %s 吨测算，可增加毛利 %s 万元。</div>' % (
    f2(sp_u[2]), f3(560), f3(W(D(560) * (200 - sp_u[2])))))
p5.append('<div class="li">3. 建议对库龄 60 天以上的 HRB400E 18mm 240.000 吨、25mm 120.000 吨，共 %s 吨（货值 %s 万元）优先安排出库，可减少 30 天资金占用成本 %s 万元。</div>' % (
    f3(a60t), f3(W(a60y)), f3(o60)))
p5.append('<div class="li">4. 建议采购严格按「指导价减 103 元」执行，对未按规定价差的 %d 批纳入事前审核，并核查多付 %s 万元的原因。</div>' % (dev_n, f3(W(dev_t * dev_ex))))
p5.append('<div class="li">5. 建议下期采购入库量不超过本期销售量 %s 吨，避免库存继续累积。</div>' % f3(cur['sal_t']))
P.append(''.join(p5))
# 附表1 2
p6 = ['<h2 class="pb">附表 1　按客户销售</h2>']
rows = [[cust_names[i], f3(c_t[i]), f3(W(c_y[i])), f3(W(c_g[i])), f1(D(c_t[i]) / 3520 * 100)] for i in range(6)]
chk('客户销售量占比合计100.0', sum(q(D(t) / 3520 * 100, '0.1') for t in c_t) == D('100.0'))
p6.append(tbl(['客户', '销售量（吨）', '销售额（万元）', '毛利（万元）', '销售量占比（%）'], rows, ['合计', f3(3520), f3(W(12848000)), f3(W(1056000)), '100.0']))
p6.append('<h2>附表 2　按规格库存</h2>')
rows = [[r[0], r[1], r[2] + 'mm', f3(r[3]), f3(W(r[4])), str(r[5])] for r in inv]
p6.append(tbl(['品名', '材质', '规格', '库存量（吨）', '库存货值（万元）', '库龄（天）'], rows, ['合计', '', '', f3(inv_t), f3(W(inv_y)), ''], 'lllrrr'))
P.append(''.join(p6))
p7 = ['<h2>附表 3　亏损及低毛利订单明细</h2>']
rows = [[o[0], o[1], o[2], f3(o[3]), f2(o[4]), f2(o[5]), f2(o[4] - o[5]), f3(W(o[3] * (o[4] - o[5]))), o[7]] for o in orders]
p7.append(tbl(['单号', '客户', '品名规格', '数量（吨）', '售价（元/吨）', 'FIFO 成本（元/吨）', '单吨毛利（元/吨）', '毛利（万元）', '原因'], rows,
              ['合计', '', '', f3(o_t), '', '', f2(D(o_gy) / o_t), f3(W(o_gy)), ''], 'lllrrrrrL'))
p7.append('<h2>附注</h2><div class="note">')
for t in ['1. 口径：毛利与库存货值按先进先出（FIFO）；单吨毛利＝毛利÷销售量；毛利率＝毛利÷销售额。',
          '2. 库存在领导审批完成后核减，未来单不计入在库；出库数量以闻喜库填报数为准；先款后货。',
          '3. 采购价＝指导价减 103 元（93 元到太原运费加 10 元让价）；30 天资金占用成本＝库存货值×4.35%×30÷365。',
          '4. 库龄按规格最早在库批次入库日起算；上期为 2026-09-03 至 2026-09-30，期末库存上期值为 2026-09-30 数。',
          '5. 订单单号为月日加序号；单吨毛利低于 30.00 元/吨的订单均已列入附表 3。']:
    p7.append('<p>' + t + '</p>')
p7.append('</div>')
P.append(''.join(p7))
FLOW = ''.join(P)
PAGINATE = """
<script>
(function(){
var flow=document.getElementById('flow'),blocks=[].slice.call(flow.children),H=1123-44-64-34-8;
function hh(e){var cs=getComputedStyle(e);return e.getBoundingClientRect().height+parseFloat(cs.marginTop)+parseFloat(cs.marginBottom);}
var pages=[[]],used=0;
blocks.forEach(function(b,i){
  var h=hh(b),nx=blocks[i+1],need=h;
  if(/^H[23]$/.test(b.tagName)&&nx) need+=hh(nx);
  if(b.classList.contains('pb')&&pages[pages.length-1].length){pages.push([]);used=0;}
  if(used+need>H&&pages[pages.length-1].length){pages.push([]);used=0;}
  pages[pages.length-1].push(b);used+=h;
});
var N=pages.length,out=[];
flow.style.display='none';
var sheet=document.getElementById('sheet');
pages.forEach(function(p,i){
  var d=document.createElement('div');d.className='page';
  d.innerHTML='<div class="hd"><span>山晋国贸　经营分析</span><span>样张</span></div>';
  p.forEach(function(b){d.appendChild(b);});
  d.insertAdjacentHTML('beforeend','<div class="ft">第 '+(i+1)+' 页 共 '+N+' 页</div>');
  sheet.appendChild(d);out.push(d.outerHTML);
});
var t=document.createElement('textarea');t.id='out';t.textContent=out.join('<!--PB-->');document.body.appendChild(t);
})();
</script>"""
io.open(OUT + '_src/flow-A.html', 'w', encoding='utf-8').write(doc('<div id="flow" style="width:674px;position:absolute;left:0;top:0">%s</div><div class="sheet" id="sheet" style="width:%dpx"></div>%s' % (FLOW, 794*3+32*4, PAGINATE)))
# ---------- 样张 B ----------
bat = [('2026-08-23', 67, 150, 502500), ('2026-08-26', 64, 90, 301500), ('2026-08-27', 63, 120, 405600)]
chk('B 与 A 库龄60天以上一致', sum(D(b[2]) for b in bat) == a60t and sum(D(b[3]) for b in bat) == a60y)
bt = sum(D(b[2]) for b in bat); by = sum(D(b[3]) for b in bat)
share_t = bt / inv_t * 100; share_y = by / inv_y * 100
m18t = D(240)
rows = [[str(i + 1), '螺纹钢', 'HRB400E', '18' if i < 2 else '25', b[0], str(b[1]), f3(b[2]), f3(W(b[3]))] for i, b in enumerate(bat)]
B = []
B.append('<h1 style="font-size:22px">库龄 60 天以上库存情况</h1>')
B.append(info([[('统计期间','截至 2026-10-29（时点数）'),('统计口径','先进先出（FIFO）')],
               [('数据截至','2026-10-29 08:30'),('编制','AI 助手依据业务系统数据生成')]]))
B.append('<h2>一、基本情况</h2>')
B.append('<p>截至 2026-10-29，库龄 60 天以上库存共 %d 个批次、%s 吨，库存货值 %s 万元（FIFO），占期末库存量的 %s%%、占库存货值的 %s%%。库龄最长批次为 HRB400E 18mm，已在库 67 天。</p>' % (
    len(bat), f3(bt), f3(W(by)), f1(share_t), f1(share_y)))
B.append('<div class="cells"><div>批次数（个）<b>%d</b></div><div>库存量（吨）<b>%s</b></div><div>库存货值（万元）<b>%s</b></div><div>占期末库存量（%%）<b>%s</b></div></div>' % (len(bat), f3(bt), f3(W(by)), f1(share_t)))
B.append('<h2>二、明细表</h2>')
B.append(tbl(['序号', '品名', '材质', '规格（mm）', '入库日期', '库龄（天）', '库存量（吨）', '库存货值（万元）'], rows,
             ['合计', '', '', '', '', '', f3(bt), f3(W(by))], 'lllrrrrr'))
chk('B 合计行 360.000/120.960', f3(bt) == '360.000' and f3(W(by)) == '120.960')
share18 = m18t / bt * 100
dayavg = cur['sal_t'] / 28
B.append('<h2>三、研判意见</h2>')
B.append('<div class="li">1. 库龄 60 天以上库存 %s 吨，占期末库存 %s%%，对应货值 %s 万元，按年化 4.35%% 估算，30 天资金占用成本 %s 万元，建议优先安排出库。</div>' % (f3(bt), f1(share_t), f3(W(by)), f3(occ(by))))
B.append('<div class="li">2. 其中 HRB400E 18mm 共 %s 吨，占该库龄段的 %s%%，为最大占压规格，建议优先对接客户提货计划。</div>' % (f3(m18t), f1(share18)))
B.append('<div class="li">3. 按本期日均销售量 %s 吨测算，上述库存约相当于 %s 个销售日用量，具备在短期内消化的条件。</div>' % (f3(dayavg), f1(bt / dayavg)))
B.append('<h2>附注</h2><div class="note"><p>1. 库存货值按先进先出（FIFO）；库龄自入库日起算，截至 2026-10-29。</p><p>2. 库存在领导审批完成后核减，未来单不计入在库；出库数量以闻喜库填报数为准；先款后货。</p></div>')
rightpage = ('<div class="page"><div class="hd"><span>山晋国贸　库存分析</span><span>样张</span></div>' + ''.join(B) + '<div class="ft">第 1 页 共 1 页</div></div>')
def xr(i, cells, cls=''): return '<tr>' + '<td class="rn">%d</td>' % i + ''.join('<td class="%s">%s</td>' % (cls, c) for c in cells) + '</tr>'
xl = ['<div class="xl"><div class="xt"><i></i><i></i><i></i><span>库龄60天以上库存.xlsx</span></div><table class="xg"><tr><td class="rn"></td>' + ''.join('<td class="ch">%s</td>' % c for c in 'ABCDEFGH') + '</tr>']
xl.append('<tr><td class="rn">1</td><td colspan="8" class="t1">库龄 60 天以上库存　导出时间 2026-10-29 08:41</td></tr>')
xl.append('<tr><td class="rn">2</td>' + ''.join('<td class="xh">%s</td>' % c for c in ['品名','材质','规格','入库日期','库龄','库存量','库存货值','出处']) + '</tr>')
for i, b in enumerate(bat):
    xl.append(xr(i + 3, ['螺纹钢', 'HRB400E', ('18mm' if i < 2 else '25mm'), b[0], '%d天' % b[1], '%d吨' % b[2], '%s万元' % q(W(b[3]), '0.01'), '库存台账']))
xl.append('<tr><td class="rn">6</td><td colspan="8" class="t1" style="font-weight:400">数据截至 2026-10-29 08:30</td></tr>')
for k in range(7, 17): xl.append('<tr><td class="rn">%d</td>' % k + '<td></td>' * 8 + '</tr>')
xl.append('</table></div>')
BCSS = """
.cmp{display:flex;gap:40px;padding:36px 40px;background:#e4e4e4;width:1674px}
.col h4{font:bold 18px/1.4 "Heiti SC","PingFang SC",sans-serif;margin:0 0 14px}
.xl{width:760px;background:#fff;border:.5px solid #888;font:12px "PingFang SC",sans-serif}
.xt{background:#ececec;padding:8px 12px;border-bottom:.5px solid #aaa;text-align:center;position:relative}
.xt i{position:absolute;top:10px;width:10px;height:10px;border-radius:5px;background:#bbb}
.xt i:nth-child(1){left:12px}.xt i:nth-child(2){left:28px}.xt i:nth-child(3){left:44px}
table.xg{margin:0;width:100%;font:12px/1.4 "PingFang SC",sans-serif;table-layout:fixed}
table.xg td{border:.5px solid #d0d0d0;padding:3px 6px;height:22px;text-align:left;overflow:hidden;white-space:nowrap}
table.xg td.rn,table.xg td.ch{background:#f3f3f3;text-align:center;color:#444;width:34px}
table.xg td.ch{width:auto}
table.xg td.t1{font-weight:600}
table.xg td.xh{font-weight:600;background:#fff}
"""
io.open(OUT + '样张B-回答表格导出-改前改后.html', 'w', encoding='utf-8').write(doc(
    '<div class="cmp"><div class="col"><h4>改前（现状 xlsx）</h4>' + ''.join(xl) + '</div><div class="col"><h4>改后（正式报告页）</h4>' + rightpage + '</div></div>', BCSS))
print('\n'.join('%s %s' % ('OK ' if ok else 'NG ', n) for n, ok in checks))
print('客户毛利', c_g)
