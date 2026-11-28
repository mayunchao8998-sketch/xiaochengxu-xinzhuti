# -*- coding: utf-8 -*-
# 问141 领导 AI 多介入预览出图。只新增本目录文件，不碰 miniprogram／cloudfunctions。
import sys, os, io, subprocess
sys.path.insert(0, '/Users/machao/Desktop/小程序-新主体/docs/设计/编号预览-20261015/G/_src')
import glib
from glib import ph, fr, row, cells, C, g, CH, W, H
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, '..'))
src16 = io.open('/Users/machao/Desktop/小程序-新主体/docs/设计/编号预览-20261016-下一版/_src/gen_n16.py', encoding='utf-8').read()
SHEETCSS = src16.split("CSS=CSS+'''", 1)[1].split("'''", 1)[0]
src138 = io.open('/Users/machao/Desktop/小程序-新主体/docs/设计/问133-134-138-20261025/_src/gen.py', encoding='utf-8').read()
CSS138 = src138.split("CSS = glib.CSS + SHEETCSS + '''", 1)[1].split("'''", 1)[0]
CSS = glib.CSS + SHEETCSS + CSS138 + '''
/* 青瓷（提示/简报，非风险）：染色液态玻璃 */
.rsc .no{left:auto;right:56px;top:-6px}
.rsc.cg{background:linear-gradient(180deg,rgba(111,140,123,.26),rgba(111,140,123,.10));color:#2F4A3C}
.rsc.cg .t i{background:#6F8C7B;box-shadow:0 0 8px rgba(111,140,123,.6)}
.rsc.cg .ce .n{color:#2F4A3C}.rsc.cg .ce .l{color:#4A6657}.rsc.cg .ce{border-color:rgba(47,74,60,.16)}.rsc.cg .b{color:#2F4A3C}
.rsc .f .src{font-size:11px}
.rsc .cells.c4 .ce .n{font-size:15px}.rsc .cells.c4 .ce .l{font-size:10px}
.ph.cut2{height:560px;border-radius:26px;overflow:hidden}
.dev.cutd .ph.cut2{height:560px}
.sgrid{display:flex;gap:10px;margin:10px 12px 0}
.sgi{flex:1;height:64px;border-radius:16px;background:linear-gradient(180deg,rgba(255,255,255,.60),rgba(255,255,255,.30));border:1px solid rgba(255,255,255,.72);box-shadow:inset 0 1px 0 #fff,0 8px 22px rgba(60,66,72,.08);display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:600;color:#43464A}
.sechd{margin:14px 16px 0;font-size:13px;font-weight:600;color:#25272A}
.brow{display:flex;align-items:center;margin:0 16px;padding:11px 0;border-top:.5px solid rgba(60,66,72,.14);font-size:13px;color:#25272A}
.brow:first-of-type{border-top:0}
.brow .bpl{flex:none;width:44px;text-align:center;font-size:11px;font-weight:600;border-radius:999px;padding:2px 0;margin-right:10px}
.bpl.a{background:rgba(176,136,58,.2);color:#5E4B26}.bpl.r{background:rgba(168,72,63,.18);color:#6E2C27}.bpl.c{background:rgba(111,140,123,.24);color:#2F4A3C}
.brow .go{margin-left:auto;color:#C4BDB2}
.sheetb{position:absolute;left:0;right:0;bottom:0;border-radius:24px 24px 0 0;padding:10px 0 18px;
 background:linear-gradient(180deg,rgba(255,255,255,.78),rgba(255,255,255,.52));backdrop-filter:blur(28px) saturate(1.6);
 box-shadow:inset 0 1px 0 #fff,0 -10px 30px rgba(60,66,72,.14)}
.sheetb .gr{width:36px;height:4px;border-radius:2px;background:rgba(60,66,72,.25);margin:0 auto 10px}
.sheetb .hd{display:flex;align-items:center;margin:0 16px 4px;font-size:15px;font-weight:600}.sheetb .hd i{margin-left:auto;font-style:normal;color:#9A9EA4}
.dim{position:absolute;inset:0;background:rgba(40,40,40,.28)}
'''
SHOT = '<script>if(location.hash=="#shot")document.documentElement.classList.add("shot")</script>'
def page(title, meta, body):
    return '<!doctype html><meta charset=utf-8><title>%s</title><style>%s</style>%s<h1>%s</h1><div class=meta>%s</div>%s' % (title, CSS, SHOT, title, meta, body)
def shot(name, title, meta, body, w, h):
    p = os.path.join(OUT, name + '.html')
    io.open(p, 'w', encoding='utf-8').write(page(title, meta, body))
    png = os.path.join(OUT, name + '.png')
    if os.path.exists(png): os.remove(png)
    subprocess.run(['perl', '-e', 'alarm 25; exec @ARGV', CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2',
                    '--window-size=%d,%d' % (w, h), '--screenshot=' + png, 'file://' + p + '#shot'], capture_output=True)
    assert os.path.getsize(png) > 10000, png
def no(n, l=False): return '<i class="no%s">%s</i>' % (' l' if l else '', n)
def aentry(n='3 条待看'): return '<div class=ae><div class=hd2></div>山晋智能体建议<small>%s</small><span class=ar>›</span></div>' % n
def cut(title, inner, h=470, back=False):
    return '<div class="dev cutd"><div class="ph cut2" style="height:%dpx"><div class=head>%s<b>%s</b></div>%s</div></div>' % (h, '<span class=bk>‹</span>' if back else '', title, inner)
def today(cs, t='今天要处理'): return '<div class=tc2><div class=tt>%s</div>%s</div>' % (t, cells(*cs, cls='c%d' % len(cs)))
def strip(title, cs, src, btn, tone='', n=None):
    return '<div class="rsc %s"><div class=t><i></i>%s<em>AI</em></div>%s<div class=f><span class=src>%s</span><span class=b>%s</span></div>%s</div>' % (tone, title, cells(*cs, cls='c%d' % len(cs)), src, btn, no(n) if n else '')
def apcard(cust, t, amt, extra=''):
    return '<div class="g" style="margin:10px 12px 0"><div style="font-size:15px;font-weight:600">%s</div>%s%s</div>' % (cust, cells(C('合计（吨）', t), C('金额（元）', amt), C('付款', '先款后货'), cls='c3'), extra)
def pair(num, who, page_, trigger, now_html, new_html, title, h=470, back=False):
    return ('<div class=lab>%s　%s　（%s）</div>' % (num, who, page_) +
            row(fr('现在', cut(title, now_html, h, back)), fr('改后　触发：' + trigger, cut(title, new_html, h, back))))
def one(name, ttl, meta, *pairs, rows=1, h=470):
    body = ''.join(pairs)
    shot(name, ttl, meta, body, W(2), 130 + rows * (h + 100))

# ───── 141-01 审批页：亏损和卖低了汇总 ─────
tdy = lambda: today([C('待批（张）', '5'), C('异常（张）', '2', 'neg'), C('正常（张）', '3')])
ap_now = aentry() + tdy() + apcard('太原鑫达商贸', '58.320', '229,060.00') + apcard('阳泉宏远物流', '36.000', '141,840.00')
ap_new = aentry() + tdy() + strip('5 张待批里有 2 张亏损、1 张卖低了', [C('亏损（张）', '2', 'neg'), C('卖低了（张）', '1'), C('最低每吨毛利（元）', '-86.00', 'neg')],
                                   '出处 › 待审批计划 JH-202610-031 起', '先看亏损单', 'rd', 1) + apcard('太原鑫达商贸', '58.320', '229,060.00') + apcard('阳泉宏远物流', '36.000', '141,840.00')
one('141-01-审批页亏损与卖低了', '141-01　审批页顶：亏损单、卖低了汇总', '公司领导与贸易分公司领导；左现在、右改后；示意数，取数字段见 00-方案.md 141-01',
    pair('141-01', '公司领导、贸易分公司领导', '审批页 待我办', '待批计划里有 G10 亏损或 G11 卖低了', ap_now, ap_new, '审批'))

# ───── 141-02 审批页：客户预付额度快用满 ─────
ap2_new = aentry() + tdy() + strip('太原鑫达商贸 预付额度快用满了', [C('额度（万元）', '30.000'), C('已用（万元）', '26.400'), C('剩余（万元）', '3.600', 'neg'), C('已用（%）', '88', 'neg')],
                                   '出处 › 额度台账 今日', '看额度', '', 2) + apcard('太原鑫达商贸', '58.320', '229,060.00')
one('141-02-审批页客户额度快用满', '141-02　审批页顶：客户预付额度快用满', '额度只给公司领导与贸易分公司领导（运维同）；先款后货，只讲预付，不讲欠款',
    pair('141-02', '公司领导、贸易分公司领导', '审批页 待我办', '客户预付额度已用 ≥ 85%（G25 门槛，可调）', aentry() + tdy() + apcard('太原鑫达商贸', '58.320', '229,060.00'), ap2_new, '审批'))

# ───── 141-03 看板首屏以下：毛利率下滑 ─────
sg = '<div class=sechd>入口</div><div class=sgrid><div class=sgi>库存</div><div class=sgi>价格</div><div class=sgi>周报</div></div>'
st_now = '<div class=sechd>首屏以下</div>' + sg
st_new = '<div class=sechd>首屏以下</div>' + strip('毛利率比上周降了 1.8 个点', [C('价差（点）', '-1.2', 'neg'), C('销量（点）', '-0.3'), C('结构（点）', '-0.1'), C('压库利息（点）', '-0.2')],
                                              '出处 › 周报 本周对上周', '看拆项', 'rd', 3) + sg
one('141-03-看板首屏以下毛利率下滑', '141-03　看板首屏以下：毛利率下滑', '首屏（在库合计、本月利润、额度环、入口格）一字不动，只在首屏以下加；09-18 撤过看板「今日要点」卡，是否放回待用户定',
    '<div class=lab>141-03　公司领导、贸易分公司领导　（看板 首屏以下）</div>' + row(fr('现在', cut('山晋国贸', st_now)), fr('改后　触发：本周毛利率比上周降 ≥ 1.0 个点（G27 门槛，可调）', cut('山晋国贸', st_new))))

# ───── 141-04～06 库存页 ─────
inv_head = '<div class=g style="margin:10px 12px 0"><div style="font-size:12px;color:#5F6368">在库合计</div><div style="font-size:30px;font-weight:600;letter-spacing:-1px">236.800<small style="font-size:13px;font-weight:400;margin-left:3px">吨</small></div></div>'
inv_tail = '<div class=sechd>库龄分档</div>' + cells(C('30 天内（吨）', '118.400'), C('30 至 60 天（吨）', '70.800'), C('60 天以上（吨）', '47.600', 'am'), cls='c3')
inv_now = inv_head + inv_tail
a4 = strip('螺纹 25 压库 74 天', [C('库龄（天）', '74', 'neg'), C('在库货值（万元）', '18.724'), C('资金成本（元）', '1,482.12', 'neg')], '出处 › 在库 FIFO 剩余层', '看这批', 'rd', 4)
a5 = strip('螺纹 18 已 23 天没出货', [C('没出货（天）', '23', 'am'), C('在库（吨）', '36.400'), C('占资金（万元）', '14.353'), C('门槛（天）', '20')], '出处 › 出库单 最近一笔 10-02', '看测算', '', 5)
a6 = strip('螺纹 25 挂牌低于在库成本', [C('挂牌（元/吨）', '3,880.00'), C('成本（元/吨）', '3,931.00'), C('每吨浮亏（元）', '51.00', 'neg'), C('合计浮亏（元）', '2,427.60', 'neg')], '出处 › 在库 3 批 FIFO 加权', '看测算', 'rd', 6)
def invpair(num, trig, a): return ('<div class=lab>%s　公司领导、贸易分公司领导　（库存页 紧贴在库合计）</div>' % num + row(fr('现在', cut('库存', inv_now, back=True)), fr('改后　触发：' + trig, cut('库存', inv_head + a + inv_tail, back=True))))
one('141-04-库存页库龄压货', '141-04　库存页：库龄压货', '库存页现有 N23 三类卡（额度、超卖、核对）不含库龄；本点补库龄，金额只给两类领导', invpair('141-04', '最老一批在库超过 60 天（J05，AGED_DAYS）', a4))
one('141-05-库存页滞销规格', '141-05　库存页：某规格滞销', '', invpair('141-05', '某规格连续 ≥ 20 天没出货（G17 门槛，可调）', a5))
one('141-06-库存页挂牌低于在库成本', '141-06　库存页：挂牌低于在库成本（跌价风险、FIFO 货值异常）', '', invpair('141-06', '挂牌价 < 在库 FIFO 加权成本（G15）', a6))

# ───── 141-07 指导价页：价差偏离 103 ─────
pr_body = '<div class=g style="margin:10px 12px 0"><div style="font-size:15px;font-weight:600">本期指导价</div>' + cells(C('建龙价（元/吨）', '3,923.00'), C('价差（元/吨）', '118'), C('采购价（元/吨）', '3,805.00'), cls='c3') + '</div>'
pr_new = strip('本期价差 118，不是 103', [C('本期价差（元/吨）', '118'), C('标准价差（元/吨）', '103'), C('偏离（元/吨）', '15', 'neg')], '出处 › 指导价表 本期', '看指导价', '', 7)
one('141-07-指导价页价差偏离', '141-07　指导价页：价差偏离 103', '价差 103 ＝ 93 运费 + 10 让价；只提示偏离，不自动改价，不拦',
    '<div class=lab>141-07　公司领导（有调加价权限者）　（指导价页）</div>' + row(fr('现在', cut('指导价', pr_body, back=True)), fr('改后　触发：本期价差与 103 不一致', cut('指导价', pr_new + pr_body, back=True))))

# ───── 141-08 每日开工简报 ─────
bf_rows = ''.join('<div class=brow><span class="bpl %s">%s</span><span>%s</span><span class=go>›</span></div>' % (c, t, s) for c, t, s in [
    ('r', '审批', '2 张亏损单待批，先看 JH-202610-031'), ('a', '资金', '太原鑫达商贸 预付额度已用 88%'), ('r', '库存', '螺纹 25 压库 74 天'),
    ('a', '经营', '毛利率比上周降 1.8 个点'), ('c', '库存', '螺纹 18 已 23 天没出货')])
bf_sheet = ('<div class=sheetb style="height:430px"><div class=gr></div><div class=hd>今天先办<i>✕</i></div>' +
            cells(C('待批（张）', '5'), C('异常（张）', '2', 'neg'), C('额度快满（家）', '1', 'am'), C('压库（个）', '1', 'neg'), cls='c4') + '<div style="margin-top:6px">' + bf_rows + '</div></div>')
bf_now = aentry('3 条待看') + tdy() + apcard('太原鑫达商贸', '58.320', '229,060.00')
one('141-08-每日开工简报', '141-08　每日开工一屏简报', '点审批页顶「山晋智能体建议」弹半屏；一天首次打开自动弹一次，关掉当天不再弹；数同 141-01 至 141-07',
    '<div class=lab>141-08　公司领导、贸易分公司领导　（审批页，领导第一个页签）</div>' + row(fr('现在　入口只有一行，点进去是问 AI 首屏', cut('审批', bf_now, 560)), fr('改后　触发：当天首次打开，7 至 22 点', cut('审批', bf_now + bf_sheet, 560))), h=560)
print('OK')
