# -*- coding: utf-8 -*-
from mG_common import *
import mG_c  # 复用样式
# ---------- L421 对账差异成对引原文 ----------
gen.CSS += '''
.cmp2{display:flex;margin-top:8px}.cmp2>div{flex:1;min-width:0;padding:0 12px}.cmp2>div:first-child{padding-left:0;border-right:.5px solid rgba(60,66,72,.16)}
.cmp2 .ch{font-size:11px;font-weight:600;color:#5F6368}.cmp2 .kv{margin-top:8px}.cmp2 .kv .k{font-size:11px;color:#5F6368}.cmp2 .kv .v{font-size:16px;font-weight:700;margin-top:2px}
.qt2{font-size:14px;line-height:1.6;padding:0}
'''
def diffans(new):
    if not new:
        card = '<div style="font-size:14px">发票比发货表多 0.120 吨，含税多 550.80 元。<span class=src>出处 ›</span></div>'
        return TOP() + UM('这张发票和发货表差在哪') + A('差在数量和金额：', card, '查了：发票、发货表')
    def box(h, ln, q, m):
        return '<div><div class=ch>%s</div><div style="font-size:11px;color:#5F6368;margin-top:2px">%s</div><div class=kv><div class=k>数量（吨）</div><div class=v>%s</div></div><div class=kv><div class=k>含税（元）</div><div class=v>%s</div></div></div>' % (h, ln, q, m)
    cmp_ = '<div class=cmp2>%s%s</div>' % (box('发票　第 2 行', 'FP-1011-08', '28.000', '128,520.00'), box('发货表　第 5 行', 'FH-1011', '27.880', '127,969.20'))
    dif = CE(('差（吨）', '0.120'), ('差（元）', '550.80'), big=18, amber=(0, 1), sty='margin-top:8px')
    return TOP() + UM('这张发票和发货表差在哪') + A('各引一行，差在这里：', cmp_ + dif + '<div style="margin-top:8px"><span class=src>出处 ›</span></div>', '查了：发票、发货表')
def orig():
    return SHT('<div class=sht>出处　原文两行</div><div class=sub>只读，不改单据</div>' .replace('<div class=sub>只读，不改单据</div>', '') + '<div class=qt2 style="margin-top:12px">发票 FP-1011-08 第 2 行：三级螺纹 25　28.000 吨　含税 128,520.00 元</div><div class=qt2 style="margin-top:12px;padding-top:12px;border-top:.5px solid rgba(60,66,72,.14)">发货表 FH-1011 第 5 行：三级螺纹 25　27.880 吨　含税 127,969.20 元</div>')
a = [FR('L421　差在哪回答　改前：一句文字', diffans(False)), FR('L421-1　改后：左发票一行、右发货表一行成对引原文，再标差', diffans(True))]
b = [FR('L421-2　点出处看原文两行', diffans(True), False, orig()), FR('L421-1　.lite 降级', diffans(True), True)]
three('L421-对账差异成对引原文', 'L421 对账差异解释成对输出：左引一行、右引一行再说差在哪', '左改前、右改后；第二排左为点出处看原文，右为 .lite 降级。落点：发票与发货表对账差异的 AI 回答。', [a, b], 2, h=2 * 890 + 130)

# ---------- L422 三方对账 ----------
def settle(mode):
    h = HD('结算对账') + '<div class="g sumg">%s</div>' % CE(('已对（单）', '31'), ('差异（单）', '0' if mode == 'rec' else '2'), ('待补（单）', '1'), ('已记（单）', '4' if mode == 'rec' else '2'))
    if mode == 'old':
        rows = '<div class=ntr><div class=m><b>JS-1011-04</b><span>盘螺 8</span></div><span class=amb>差异</span></div><div class=ntr><div class=m><b>JS-1011-06</b><span>三级螺纹 25</span></div><span class=amb>差异</span></div>'
        return h + '<div class=sec0>需处理</div><div class="g ntl">%s</div>' % rows
    rec = mode == 'rec'
    def row(no, p, r, s, am, sp):
        c = lambda v, a: '<div class="tc%s">%s</div>' % (' am' if a else '', v)
        tail = '' if not rec else '<div style="margin-top:4px"><span class=cer>已记入差异</span></div>'
        return '<div class=rr><div class=t1c>%s%s</div>%s%s%s</div>' % (no, tail, c(p, am[0]), c(r, am[1]), c(s, am[2]))
    tb = '<div class=tri><div class=hh><div class=t1c>单号</div><div class=tc>磅单<br>（吨）</div><div class=tc>入库单<br>（吨）</div><div class=tc>结算单<br>（吨）</div></div>%s%s</div>' % (row('JS-1011-04', '8.020', '8.000', '8.000', (1, 0, 0), 0), row('JS-1011-06', '25.130', '25.100', '25.000', (0, 0, 1), 0))
    body = h + '<div class=sec0>三方差异</div><div class="g" style="margin:8px 16px 0;padding:8px 16px;width:auto;box-sizing:border-box;overflow:hidden">%s</div>' % tb
    if mode == 'new': body += FB('<div class=cbtn>记入差异（2 张）</div>')
    else: body += FB('<div class=wbtn style="opacity:.6">已记入</div>')
    return body
def rowsheet():
    c = CE(('磅单（吨）', '25.130'), ('入库单（吨）', '25.100'), ('结算单（吨）', '25.000'), big=18, amber=(2,))
    d = CE(('磅单减结算（吨）', '0.130'), ('入库减结算（吨）', '0.100'), big=18, amber=(0, 1), sty='margin-top:8px')
    return SHT('<div class=sht>JS-1011-06　三级螺纹 25</div>' + c + d + '<div class=brow style="margin-top:16px"><div class=wbtn>看磅单</div><div class=cbtn>记入差异</div></div>')
a = [FR('L422　结算对账页　改前', settle('old')), FR('L422-1　改后：多「三方差异」，磅单、入库单、结算单并排', settle('new'))]
b = [FR('L422-2　点开一行：三方数与差额，只记不改单', settle('new'), False, rowsheet()), FR('L422-3　记入后：该行标已记入差异', settle('rec'))]
c = [FR('L422-1　.lite 降级', settle('new'), True), FR('L422-2　半屏　.lite 降级', settle('new'), True, rowsheet())]
three('L422-三方对账差异', 'L422 到货与结算对账：磅单、入库单、结算单三方对出差异清单', '左改前、右改后；第二排为点开与记入后；第三排为 .lite 降级。只记不改单；落点：结算对账页。', [a, b, c], 2)

# ---------- L424 跟进话术 ----------
def cust(new):
    top = '<div class=who><b>某某钢构</b></div>'
    c = '<div class="g" style="margin:12px 16px 0;padding:8px 0">%s</div>' % CE(('近三月成交（吨）', '56.000'), ('成交（笔）', '4'), ('上次成交', '10-12'))
    rows = '<div class="g frm"><div class=li0><span>常买规格</span><b>三级螺纹 25</b></div><div class=li0><span>上次价（元/吨）</span><b>4,000.00</b></div><div class=li0><span>上次数量（吨）</span><b>20.000</b></div></div>'
    bar = FB('<div class=cbtn>生成跟进话术</div>') if new else ''
    return HD('客户详情') + top + c + rows + bar
def script(copied):
    t = '<div class=qt>周总您好，您上次 10 月 12 日拿的三级螺纹 25，按 4,000.00 元/吨拿了 20.000 吨。这周有货到，需要的话我帮您排。</div>'
    basis = CE(('成交规格', '三级螺纹 25'), ('上次价（元/吨）', '4,000.00'), ('上次时间', '10-12'), big=15, sty='margin-top:12px')
    btn = '<div class=brow style="margin-top:16px"><div class=wbtn>换一版</div><div class=%s>%s</div></div>' % ('wbtn' if copied else 'cbtn', '已复制' if copied else '复制')
    return SHT('<div style="display:flex;align-items:center"><div class=sht style="flex:1">跟进话术草稿</div><span class=cer>已自检</span></div><div style="margin-top:12px">%s</div>%s%s' % (t, basis, btn))
a = [FR('L424　客户详情　改前', cust(False)), FR('L424-1　改后：多「生成跟进话术」钮', cust(True))]
b = [FR('L424-2　话术草稿：按历史成交规格、上次价、上次时间，不带进价', cust(True), False, script(False)), FR('L424-3　站内复制后', cust(True), False, script(True))]
c = [FR('L424-1　.lite 降级', cust(True), True), FR('L424-2　草稿　.lite 降级', cust(True), True, script(False))]
three('L424-跟进话术草稿', 'L424 业务经理跟进客户：按历史成交生成话术草稿，站内复制', '左改前、右改后；第二排为草稿与复制后；第三排为 .lite 降级。微信外发不开；草稿不带进价，已过事实自检。', [a, b, c], 2)
