# -*- coding: utf-8 -*-
# 问162 预览：智能体模板（计划偏离检查 / 报告核数 / 对账单逐行对）。预览阶段，未落地，全部为样张假数。
# 底色、状态栏、右上胶囊、青瓷染色玻璃、半屏中性玻璃沿用 问161 预览 _src/gen161_phone.py（已核实机）。
# 1rpx = 1px（750 画布）。字号只用 24／28／32／40 四种。
import io, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, '..'))
sys.path.insert(0, '/Users/machao/Desktop/小程序-新主体/docs/设计/问161-运营报告一键导出-20261029/预览/_src')
import gen161_phone as G
G.OUT = OUT

CSS2 = u'''
.ph .tt{position:absolute;left:0;right:0;top:100px;height:72px;line-height:72px;text-align:center;font-size:32px;font-weight:600}
.pg2{position:absolute;left:32px;right:32px;top:184px;bottom:0}
.hd{display:flex;align-items:center;justify-content:space-between;height:88px}
.hd .a{font-size:32px;font-weight:600}
.cname{font-size:32px;font-weight:600;line-height:48px}
.cmeta{font-size:24px;color:#5F6368;line-height:32px;margin-top:8px}
.chip.bad{color:#8A4B3C;background:linear-gradient(158deg,rgba(196,98,78,.28),rgba(196,98,78,.12) 55%,rgba(255,255,255,.40))}
.chip.mute{color:#5F6368}
.chip.sm{height:40px;line-height:40px;padding:0 16px;border-radius:20px}
.sc{display:inline-block;height:40px;line-height:40px;padding:0 16px;margin:0 8px 8px 0;border-radius:20px;font-size:24px;color:#2E6E70;background:rgba(66,146,150,.12);box-shadow:inset 0 0 0 1px rgba(66,146,150,.28);white-space:nowrap}
.panel{border-radius:32px;padding:8px 32px;margin-top:16px}
.cr{padding:24px 0;border-top:1px solid rgba(60,66,72,.12)}
.cr:first-child{border-top:0}
.cr .ch{display:flex;align-items:center;gap:16px;min-height:48px}
.cr .cn{font-size:32px;font-weight:600;flex:1}
.cr.sm{display:flex;align-items:center;gap:16px;min-height:88px;padding:0}
.cr.sm .cn{font-size:28px;font-weight:400}
.cr .src{margin-top:16px}
.cr .nums{margin-top:16px}
.nums .nv.num{font-size:32px}
.nums .nv.dev{color:#8A4B3C}
.nums .nc.w2{flex:2}
.nums .nc.right,.rt .rv{text-align:right}
.bar{position:absolute;left:0;right:0;bottom:0;padding:24px 32px 0;display:flex;gap:16px;
 background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(250,250,248,.80));-webkit-backdrop-filter:blur(30px) saturate(1.6);backdrop-filter:blur(30px) saturate(1.6);
 box-shadow:0 -1px 0 rgba(255,255,255,.9) inset,0 -12px 36px rgba(40,44,52,.10);height:188px}
.lite .bar{background:#FAFAF8;-webkit-backdrop-filter:none;backdrop-filter:none}
.bar .b{flex:1;height:96px;border-radius:48px;display:flex;align-items:center;justify-content:center;font-size:32px;font-weight:600;margin:0}
.bar .b.g{color:#43464A;background:rgba(255,255,255,.72);box-shadow:inset 0 2px 0 #fff,0 0 0 1px rgba(120,108,92,.16)}
.lite .bar .b.g{background:#fff}
.bar .b2{flex:2}
.sec{display:flex;align-items:center;justify-content:space-between;height:88px;margin-top:8px}
.sec .a{font-size:32px;font-weight:600}
/* 问AI页：不加头像，用户消息靠右中性玻璃，回答不套卡 */
.um2{margin:0 0 24px auto;max-width:560px;padding:24px 32px;border-radius:32px;font-size:28px;line-height:42px;background:rgba(255,255,255,.62);box-shadow:inset 0 2px 0 #fff,0 0 0 1px rgba(120,108,92,.14)}
.lite .um2{background:#fff}
.fchip{display:flex;align-items:center;gap:16px;height:88px;padding:0 24px;margin-bottom:16px;border-radius:32px;font-size:24px;background:rgba(255,255,255,.7);box-shadow:inset 0 2px 0 #fff,0 0 0 1px rgba(120,108,92,.14)}
.fchip b{font-size:28px;font-weight:600;flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.concl{font-size:32px;font-weight:600;line-height:48px;margin-bottom:24px}
.ibar{position:absolute;left:32px;right:32px;bottom:68px;height:96px;border-radius:48px;display:flex;align-items:center;padding:0 24px 0 40px;font-size:28px;color:#80848A;
 background:linear-gradient(180deg,rgba(255,255,255,.88),rgba(255,255,255,.64));box-shadow:inset 0 2px 0 #fff,0 0 0 1px rgba(120,108,92,.14),0 12px 32px rgba(60,66,90,.12)}
.ibar .p{flex:1}.ibar .go{width:72px;height:72px;border-radius:36px;background:linear-gradient(180deg,#7A8693,#5C6672);display:flex;align-items:center;justify-content:center;color:#fff;font-size:28px}
.lite .ibar{background:#fff}
.lk{height:88px;display:flex;align-items:center;font-size:28px;font-weight:600;color:var(--cel)}
/* 核对表：项目｜报告写的｜系统算的｜差｜出处 */
.tb{margin-top:16px;padding:8px 24px;border-radius:32px}
.tr{display:flex;align-items:center;min-height:88px;border-top:1px solid rgba(60,66,72,.12);font-size:24px;font-variant-numeric:tabular-nums}
.tr.h{border-top:0;color:#5F6368;min-height:72px}
.cr .nums .nc,.rowk .nums .nc{padding:8px 0 8px 16px;white-space:nowrap}.cr .nums .nc:first-child,.rowk .nums .nc:first-child{padding-left:8px}
.tr .c1{width:184px;line-height:32px;padding:8px 0}
.tr .c2,.tr .c3{width:128px;text-align:right;font-size:24px}
.tr .c4{width:104px;text-align:right;font-size:24px}
.tr .c5{flex:1;text-align:right;white-space:nowrap;padding-left:16px}
.tr.h .c2,.tr.h .c3,.tr.h .c4{font-size:24px}
.tr .dev{color:#8A4B3C;font-weight:600}
.tr .na{color:#8C9096}
.tr .sc{margin:0;height:40px}
.tr .sc.dim{color:#5F6368;background:rgba(118,112,104,.12);box-shadow:inset 0 0 0 1px rgba(120,108,92,.16)}
/* 半屏内字段数格 */
.kv2{display:flex;flex-wrap:wrap;margin-top:8px}
.kv2 .f{width:50%;padding:16px 16px 16px 0}
.kv2 .f:nth-child(even){padding-left:24px;padding-right:0;border-left:1px solid rgba(60,66,72,.12)}
.kv2 .f .nv{font-size:28px;line-height:42px;margin-top:4px;white-space:normal}
.sh .rowk{padding:24px 0;border-top:1px solid rgba(60,66,72,.12)}
.sh .btn{margin-top:16px}
.ghostp{position:absolute;left:32px;right:32px;top:184px}
.frow{height:96px;border-radius:32px;margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;padding:0 32px;font-size:28px}
/* 对账差异表 */
.dh{display:flex;gap:16px;font-size:24px;color:#5F6368;height:88px;align-items:flex-end;padding:0 0 8px}
.dh .x1{flex:1}
.dh .y{width:116px;text-align:right;line-height:32px}.dh .y:last-child,.dr .l3 .y:last-child{width:128px}
.dr{padding:16px 0;border-top:1px solid rgba(60,66,72,.12)}
.dr:first-child{border-top:0}
.dr .l1{display:flex;align-items:center;gap:16px;min-height:48px}
.dr .l1 b{font-size:28px;font-weight:600;flex:1;font-variant-numeric:tabular-nums}
.dr .l2{font-size:24px;color:#5F6368;line-height:32px;margin-top:4px}
.dr .l3{display:flex;gap:16px;margin-top:8px;font-size:28px;font-variant-numeric:tabular-nums}
.dr .l3 .x1{flex:1;font-size:24px;color:#5F6368}
.dr .l3 .y{width:116px;text-align:right}
.dr .y.dev{color:#8A4B3C;font-weight:600}
.dr .y.na{color:#8C9096}
.grp{font-size:24px;font-weight:600;color:#43464A;height:56px;display:flex;align-items:center;margin-top:8px}
.kind2{border-radius:32px;padding:24px 32px;margin-top:16px}
.kind2 .kt{font-size:32px;font-weight:600;line-height:48px}
.mapr{display:flex;flex-wrap:wrap;margin-top:16px}
.btn.kp{margin-top:24px}
'''
G.CSS += CSS2

def chip(kind, t, sm=False):
    return u'<span class="chip %s%s">%s</span>' % (kind, ' sm' if sm else '', t)
def src(*items):
    return u'<div class=src>%s</div>' % u''.join(u'<span class=sc>%s</span>' % i for i in items)
def nums(cells, cls=''):
    # cells: (标签, 数值, 状态 '' | 'dev' | 'warn')
    out = u''
    for c in cells:
        t = c[2] if len(c) > 2 else ''
        out += u'<div class=nc><div class=nk>%s</div><div class="nv num %s">%s</div></div>' % (c[0], t, c[1])
    return u'<div class=nums>%s</div>' % out
def sumnums(cells):
    out = u''
    for c in cells:
        t = c[2] if len(c) > 2 else ''
        out += u'<div class=nc><div class=nk>%s</div><div class="nv %s">%s</div></div>' % (c[0], t, c[1])
    return u'<div class=nums style="margin-top:8px">%s</div>' % out
def title(t):
    return u'<div class=tt>%s</div>' % t

def page(inner, lite=False, ttl=None):
    return G.phone((title(ttl) if ttl else u'') + inner, lite)
def sheet_over(inner):
    return u'<div class=scrim></div><div class=sh><div class=grab></div>%s<div class=safe></div></div>' % inner
def sheet_head(t):
    return u'<div class=sht><span>%s</span><div class=shx>%s</div></div>' % (t, G.CLOSE)
def bar(*btns):
    return u'<div class=bar>%s</div>' % u''.join(btns)
BTN_OK = lambda t, w=u'': u'<div class="b kp%s">%s</div>' % (w, t)
BTN_OFF = lambda t, w=u'': u'<div class="b btn off%s" style="margin:0">%s</div>' % (w, t)
BTN_G = lambda t: u'<div class="b g">%s</div>' % t

def build(name, cols):
    G.build(name, cols)

# ======================= 162-01 计划偏离检查 =======================
PH = u'<div class=cname>晋阳建工（样张）</div><div class=cmeta>TH-2026-1029-07　张三　10-29 08:40 提交</div>'
def plan_head(st=u'待审批', tone=u'warn'):
    return u'<div class=hd><div><div class=cname>晋阳建工（样张）</div><div class=cmeta>TH-2026-1029-07</div></div>%s</div>' % chip(tone, st)

def dev_price():
    return u'<div class=cr><div class=ch>%s<span class=cn>采购价口径</span></div>%s%s</div>' % (
        chip('warn', u'偏离', True),
        nums([(u'采购价（元/吨）', u'3,560.00'), (u'口径价（元/吨）', u'3,540.00'), (u'差（元/吨）', u'+20.00', 'dev')]),
        src(u'口径 P04', u'入库单 RK-2026-1018-03', u'指导价 10-28'))
def dev_pay(tag=u'偏离'):
    return u'<div class=cr><div class=ch>%s<span class=cn>先款后货</span></div>%s%s</div>' % (
        chip('warn' if tag == u'偏离' else 'mute', tag, True),
        nums([(u'应付（万元）', u'46.840'), (u'到账（万元）', u'30.000'), (u'差（万元）', u'-16.840', 'dev')]),
        src(u'口径 P01', u'预付台账 10-29 08:12'))
def dev_loss(tag=u'偏离'):
    return u'<div class=cr><div class=ch>%s<span class=cn>本单盈亏</span><span class=sc style="margin:0 0 0 auto">亏损单须领导确认</span></div>%s%s</div>' % (
        chip('warn' if tag == u'偏离' else 'mute', tag, True),
        nums([(u'售价（元/吨）', u'3,520.00'), (u'成本（元/吨）', u'3,560.00'), (u'差（元/吨）', u'-40.00', 'dev')]),
        src(u'口径 G08', u'计划单 TH-2026-1029-07'))
def ok_row(name, s, tag=u'符合'):
    return u'<div class="cr sm">%s<span class=cn>%s</span><span class=sc style="margin:0">%s</span></div>' % (chip('cel' if tag == u'符合' else 'mute', tag, True), name, s)

def review_frame(lite=False, rows=None, summ=None, st=(u'待审批', u'warn'), sechip=None, withbar=True):
    rows = rows if rows is not None else (dev_price() + dev_loss() + ok_row(u'先款后货', u'口径 P01') + ok_row(u'库存可提', u'口径 P02') + ok_row(u'额度', u'口径 P05'))
    summ = summ or [(u'检查（项）', u'5'), (u'符合（项）', u'3'), (u'偏离（项）', u'2', 'warn'), (u'待核（项）', u'0')]
    h = u'<div class=pg2>%s<div class=sec><span class=a>口径对照</span>%s</div>%s<div class="panel glassp">%s</div></div>' % (
        plan_head(*st), sechip or u'', sumnums(summ), rows)
    return page(h + (bar(BTN_G(u'驳回'), BTN_OK(u'批准', u' b2')) if withbar else u''), lite, u'计划详情')

def pre_submit():
    # 业务经理：提计划页（后景）＋提交前半屏。无额度行（额度只给两类领导和运维）
    back = u'''<div class=ghostp>
<div class=frow glassp><span>客户</span><b>晋阳建工（样张）</b></div>
<div class="frow glassp"><span>螺纹钢 Φ25</span><b>75.000 吨</b></div>
<div class="frow glassp"><span>螺纹钢 Φ20</span><b>50.000 吨</b></div></div>'''
    row_pay = u'<div class=rowk><div class=ch style="display:flex;align-items:center;gap:16px">%s<span class=cn style="font-size:32px;font-weight:600">先款后货</span></div>%s%s</div>' % (
        chip('bad', u'拦下', True),
        nums([(u'应付（万元）', u'46.840'), (u'到账（万元）', u'30.000'), (u'差（万元）', u'-16.840', 'dev')]),
        src(u'口径 P01', u'预付台账 10-29 08:12'))
    row_price = u'<div class=rowk><div class=ch style="display:flex;align-items:center;gap:16px">%s<span class=cn style="font-size:32px;font-weight:600">采购价口径</span></div>%s%s</div>' % (
        chip('warn', u'提示', True),
        nums([(u'采购价（元/吨）', u'3,560.00'), (u'口径价（元/吨）', u'3,540.00'), (u'差（元/吨）', u'+20.00', 'dev')]),
        src(u'口径 P04', u'入库单 RK-2026-1018-03'))
    okrows = u'<div class="cr sm" style="border-top:1px solid rgba(60,66,72,.12)">%s<span class=cn>库存可提</span><span class=sc style="margin:0">口径 P02</span></div><div class="cr sm" style="border-top:1px solid rgba(60,66,72,.12)">%s<span class=cn>本单盈亏</span><span class=sc style="margin:0">亏损单须领导确认</span></div>' % (chip('cel', u'符合', True), chip('cel', u'符合', True))
    s = sheet_head(u'提交前检查') + sumnums([(u'拦下（项）', u'1', 'warn'), (u'提示（项）', u'1'), (u'符合（项）', u'2')]) + row_pay + row_price + okrows + \
        u'<div style="display:flex;gap:16px"><div class="btn" style="flex:1;margin-top:24px;color:#43464A;font-weight:600;background:rgba(255,255,255,.72);box-shadow:inset 0 2px 0 #fff,0 0 0 1px rgba(120,108,92,.16)">回去改</div><div class="btn off" style="flex:1;margin-top:24px">提交</div></div>'
    return page(u'<div class=pg2>' + back.replace(u'class=frow glassp', u'class="frow glassp"') + u'</div>' + sheet_over(s), False, u'提货计划')

def after_approve():
    rows = (u'<div class=cr><div class=ch>%s<span class=cn>采购价口径</span></div>%s%s</div>' % (
        chip('mute', u'已记入', True),
        nums([(u'采购价（元/吨）', u'3,560.00'), (u'口径价（元/吨）', u'3,540.00'), (u'差（元/吨）', u'+20.00', 'dev')]),
        src(u'口径 P04', u'入库单 RK-2026-1018-03', u'记入 10-29 09:12')) +
        u'<div class=cr><div class=ch>%s<span class=cn>本单盈亏</span><span class=sc style="margin:0 0 0 auto">亏损单须领导确认</span></div>%s%s</div>' % (
        chip('mute', u'已记入', True),
        nums([(u'售价（元/吨）', u'3,520.00'), (u'成本（元/吨）', u'3,560.00'), (u'差（元/吨）', u'-40.00', 'dev')]),
        src(u'口径 G08', u'计划单 TH-2026-1029-07', u'记入 10-29 09:12')) +
        ok_row(u'先款后货', u'口径 P01') + ok_row(u'库存可提', u'口径 P02') + ok_row(u'额度', u'口径 P05'))
    summ = [(u'检查（项）', u'5'), (u'符合（项）', u'3'), (u'记入（项）', u'2', 'warn'), (u'待核（项）', u'0')]
    return review_frame(rows=rows, summ=summ, st=(u'已批准', u'cel'), withbar=False)

def unavailable():
    rows = (u'<div class=cr><div class=ch>%s<span class=cn>采购价口径</span></div>%s%s</div>' % (
        chip('mute', u'待核', True),
        nums([(u'采购价（元/吨）', u'—'), (u'口径价（元/吨）', u'3,540.00'), (u'差（元/吨）', u'—')]),
        src(u'口径 P04', u'入库单 未取到')) +
        u'<div class=cr><div class=ch>%s<span class=cn>本单盈亏</span><span class=sc style="margin:0 0 0 auto">亏损单须领导确认</span></div>%s%s</div>' % (
        chip('mute', u'待核', True),
        nums([(u'售价（元/吨）', u'3,520.00'), (u'成本（元/吨）', u'—'), (u'差（元/吨）', u'—')]),
        src(u'口径 G08', u'入库单 未取到')) +
        ok_row(u'先款后货', u'口径 P01') + ok_row(u'库存可提', u'口径 P02') + ok_row(u'额度', u'口径 P05'))
    summ = [(u'检查（项）', u'5'), (u'符合（项）', u'3'), (u'偏离（项）', u'0'), (u'待核（项）', u'2', 'warn')]
    return review_frame(rows=rows, summ=summ)

def all_ok():
    rows = ok_row(u'采购价口径', u'口径 P04') + ok_row(u'先款后货', u'口径 P01') + ok_row(u'库存可提', u'口径 P02') + ok_row(u'额度', u'口径 P05') + ok_row(u'本单盈亏', u'亏损单须领导确认')
    return review_frame(rows=rows, summ=[(u'检查（项）', u'5'), (u'符合（项）', u'5'), (u'偏离（项）', u'0'), (u'待核（项）', u'0')])

# ======================= 162-02 报告核数 =======================
FN = u'闻喜厂边库10月份运营情况报告.docx'
def user_file():
    return u'<div class=um2>核一下这份报告里的数</div>'
def file_chip():
    return u'<div class=fchip>%s<b>%s</b><span class="chip sm cel" style="height:40px;line-height:40px">样张</span></div>' % (G.DOC, FN)
def ask_page(inner, lite=False):
    return page(u'<div class=pg2 style="bottom:260px;overflow:hidden">%s</div><div class=ibar><span class=p>问点什么</span><span class=go>&#8593;</span></div>' % inner, lite, u'问AI')

def row2(name, w, s, diff, ref, tone=''):
    d = u'<span class="%s">%s</span>' % ('dev' if tone == 'dev' else ('na' if tone == 'na' else ''), diff)
    wv = u'<span class=na>无权核</span>' if tone == 'perm' else s
    if tone == 'perm': d = u'<span class=na>—</span>'
    sc = u'<span class="sc dim">%s</span>' % ref if tone in ('na', 'perm') else u'<span class=sc>%s</span>' % ref
    return u'<div class=tr><div class=c1>%s</div><div class=c2>%s</div><div class=c3>%s</div><div class=c4>%s</div><div class=c5>%s</div></div>' % (name, w, wv if tone != 'na' else u'<span class=na>—</span>', d, sc)
THEAD = u'<div class="tr h"><div class=c1>项目</div><div class=c2>报告写的</div><div class=c3>系统算的</div><div class=c4>差</div><div class=c5>出处</div></div>'
def table(rows):
    return u'<div class="tb glassp">%s%s</div>' % (THEAD, u''.join(rows))
ROWS_A = [
    row2(u'销量（吨）', u'815.000', u'815.000', u'0.000', u'周报'),
    row2(u'销售额（万元）', u'271.906', u'271.906', u'0.000', u'周报'),
    row2(u'毛利（万元）', u'3.842', u'3.842', u'0.000', u'周报'),
    row2(u'螺纹钢吨钢毛利（元/吨）', u'67.21', u'67.21', u'0.00', u'周报'),
    row2(u'盘螺吨钢毛利（元/吨）', u'64.37', u'64.37', u'0.00', u'周报'),
    row2(u'期末库存（吨）', u'1,236.500', u'1,238.200', u'-1.700', u'库存', 'dev'),
    row2(u'库存货值（万元）', u'512.640', u'514.318', u'-1.678', u'库存', 'dev'),
]
FLIP = u'''<div class=sec><span class=a>文字判断</span>%s</div><div class="panel glassp"><div class=cr><div class=ch>%s<span class=cn>盘螺与螺纹钢吨钢毛利</span></div>%s%s%s</div></div>''' % (
    chip('bad', u'写反 1 处', True), chip('bad', u'写反', True),
    nums([(u'报告写的', u'高于'), (u'系统算的', u'低于', 'dev')]),
    nums([(u'盘螺（元/吨）', u'64.37'), (u'螺纹钢（元/吨）', u'67.21'), (u'差（元/吨）', u'-2.84', 'dev')]),
    src(u'周报 FIFO', u'口径 P03', u'报告第三节（三）'))

def f02a1():
    inner = file_chip() + user_file() + u'''<div class=concl>抽出 36 个数，33 个对上，2 个有差，1 处文字判断写反。</div>
<div class="card" style="padding:24px 32px;border-radius:32px">%s<div class=nums style="margin-top:16px"><div class=nc><div class=nk>抽出（个）</div><div class=nv>36</div></div><div class=nc><div class=nk>对上（个）</div><div class=nv>33</div></div><div class=nc><div class=nk>有差（个）</div><div class=nv warn>2</div></div><div class=nc><div class=nk>写反（处）</div><div class=nv>1</div></div></div></div>
<div class=lk>看核对表 &#8250;</div>''' % chip('cel', u'核对稿', True)
    inner = inner.replace(u'<div class=nv warn>', u'<div class="nv warn">')
    return ask_page(inner)
def f02a2():
    inner = u'<div class=concl>2 个数和系统有差，1 处文字判断写反。</div>' + table(ROWS_A[3:]) + FLIP.replace(u'class=sec', u'class="sec"')
    return ask_page(inner)
def f02a3():
    inner = u'<div class=concl>2 个数和系统有差，1 处文字判断写反。</div>' + table(ROWS_A[3:])
    s = sheet_head(u'出处　盘螺吨钢毛利') + u'''<div class=kv2>
<div class=f><div class=nk>来源</div><div class=nv>周报　上周　已封存</div></div>
<div class=f><div class=nk>期间</div><div class=nv>10-20 至 10-26</div></div>
<div class=f><div class=nk>口径</div><div class=nv>FIFO　口径 P03</div></div>
<div class=f><div class=nk>快照版本</div><div class=nv>revision 3</div></div>
<div class=f><div class=nk>系统算的（元/吨）</div><div class=nv>64.37</div></div>
<div class=f><div class=nk>取数时间</div><div class=nv>10-28 02:15</div></div></div>
<div class="btn kp" style="margin-top:24px">去周报看这一项</div>'''
    return ask_page(inner) .replace(u'<div class=ibar>', sheet_over(s) + u'<div class=ibar style="display:none">', 1)
def f02b1():
    return ask_page(FLIP)
def f02b3():
    rows = [row2(u'毛利（万元）', u'3.842', u'3.842', u'0.000', u'周报'),
            row2(u'入库量（吨）', u'884.200', u'', u'', u'未取到', 'na'),
            row2(u'资金占用（万元）', u'128.600', u'', u'', u'额度', 'perm'),
            row2(u'期末库存（吨）', u'1,236.500', u'1,238.200', u'-1.700', u'库存', 'dev')]
    inner = u'<div class=concl>4 个数里 1 个有差，1 个系统取不到，1 个你看不了。</div>' + table(rows)
    return ask_page(inner)

# ======================= 162-03 对账单逐行对 =======================
def imp_page(inner, lite=False, bottom=u''):
    return page(u'<div class=pg2>%s</div>%s' % (inner, bottom), lite, u'一键导入')
def kind_card():
    return u'''<div class="fchip glassp" style="margin-top:0">%s<b>晋阳建工对账单-10月.xlsx</b>%s</div>
<div class="kind2 glassp"><div class=kt>这是一份对方对账单</div>
<div class=mapr>%s%s%s%s%s</div>
%s<div class="btn kp">开始逐行对</div></div>''' % (
        G.DOC, chip('cel', u'样张', True), u'<span class=sc>日期</span>', u'<span class=sc>车号</span>', u'<span class=sc>规格</span>', u'<span class=sc>吨位</span>', u'<span class=sc>单价</span>',
        sumnums([(u'对方行数（行）', u'42'), (u'日期起', u'10-01'), (u'日期止', u'10-28')]))

def sumpart(pricecol=True):
    return (u'<div class=sec><span class=a>晋阳建工（样张）　10-01 至 10-28</span></div>' +
            sumnums([(u'对方行数（行）', u'42'), (u'系统出库（行）', u'41'), (u'一致（行）', u'36')]) +
            sumnums([(u'对方多（行）', u'2', 'warn'), (u'对方少（行）', u'1', 'warn'), (u'吨差（行）', u'3', 'warn')]) +
            sumnums([(u'差异合计（行）', u'7'), (u'吨差合计（吨）', u'+31.860'), (u'价差（行）', u'1' if pricecol else u'—')]))

def drow(code, tag, tone, meta, a, b, d, p, dev=True):
    return u'''<div class=dr><div class=l1><b>%s</b>%s</div><div class=l2>%s</div>
<div class=l3><span class=x1></span><span class=y>%s</span><span class=y>%s</span><span class="y %s">%s</span><span class="y %s">%s</span></div></div>''' % (
        code, chip(tone, tag, True), meta, a, b, 'dev' if d not in (u'—', u'0.000') else 'na', d, 'dev' if p not in (u'—',) else 'na', p)
DH = u'<div class=dh><span class=x1></span><span class=y>对方<br>（吨）</span><span class=y>系统<br>（吨）</span><span class=y>吨差<br>（吨）</span><span class=y>价差<br>（元/吨）</span></div>'
DH_NP = DH
R_A = drow(u'无出库单', u'对方多', 'warn', u'10-12　晋A12345　螺纹钢 Φ25', u'33.260', u'—', u'+33.260', u'—')
R_B = drow(u'无出库单', u'对方多', 'warn', u'10-19　晋A67890　盘螺 Φ8', u'29.870', u'—', u'+29.870', u'—')
R_C = drow(u'CK-2026-1015-02', u'对方少', 'warn', u'10-15　晋D2K318　螺纹钢 Φ20', u'—', u'31.520', u'-31.520', u'—')
R_D = drow(u'CK-2026-1008-05', u'吨差', 'bad', u'10-08　晋A5T202　螺纹钢 Φ25', u'32.440', u'32.180', u'+0.260', u'0.00')
R_E = drow(u'CK-2026-1020-01', u'吨差', 'bad', u'10-20　晋A9Q417　螺纹钢 Φ22', u'30.750', u'30.520', u'+0.230', u'0.00')
R_F = drow(u'CK-2026-1022-03', u'吨差', 'bad', u'10-22　晋A3M806　盘螺 Φ10', u'28.100', u'28.340', u'-0.240', u'0.00')
R_G = drow(u'CK-2026-1024-04', u'价差', 'bad', u'10-24　晋A7C550　螺纹钢 Φ25', u'31.000', u'31.000', u'0.000', u'+12.80')

def f03a1():
    return imp_page(kind_card())
def f03a2():
    return imp_page(sumpart() + u'<div class="panel glassp" style="padding:16px 24px">' + DH + R_A + R_B + R_C + R_D + u'</div>')
def f03a3():
    body = u'<div class="panel glassp" style="padding:16px 24px;margin-top:0">' + DH + R_E + R_F + R_G + u'</div>'
    return imp_page(body, False, bar(BTN_G(u'记入差异'), BTN_OK(u'导出差异表', u' b2')))
def f03b1():
    inner = sumpart() + u'<div class="panel glassp" style="padding:16px 24px">' + DH + R_D + u'</div>'
    s = sheet_head(u'CK-2026-1008-05') + u'''<div class=kv2>
<div class=f><div class=nk>车号</div><div class=nv>晋A5T202</div></div>
<div class=f><div class=nk>出库日</div><div class=nv>10-08</div></div>
<div class=f><div class=nk>对方行（吨）</div><div class=nv>32.440</div></div>
<div class=f><div class=nk>对方表行号</div><div class=nv>第 17 行</div></div>
<div class=f><div class=nk>闻喜库填（吨）</div><div class=nv>32.180</div></div>
<div class=f><div class=nk>吨差（吨）</div><div class=nv style="color:#8A4B3C">+0.260</div></div></div>''' + src(u'出库单 CK-2026-1008-05', u'闻喜库凭证 10-08', u'对方表 第 17 行') + \
        u'<div class="btn kp" style="margin-top:16px">记入差异</div>'
    return G.phone(u'<div class=tt>一键导入</div><div class=pg2>%s</div>%s' % (inner, sheet_over(s)))
def f03b2():
    return imp_page(sumpart() + u'<div class="panel glassp" style="padding:16px 24px">' + DH + R_A + R_B + R_C + R_D + u'</div>', True)
def f03b3():
    nop = (u'<div class=sec><span class=a>晋阳建工（样张）　10-01 至 10-28</span>%s</div>' % chip('mute', u'单价列未认出', True) +
           sumnums([(u'对方行数（行）', u'42'), (u'系统出库（行）', u'41'), (u'一致（行）', u'37')]) +
           sumnums([(u'对方多（行）', u'2', 'warn'), (u'对方少（行）', u'1', 'warn'), (u'吨差（行）', u'3', 'warn')]) +
           sumnums([(u'差异合计（行）', u'6'), (u'吨差合计（吨）', u'+31.860'), (u'价差（行）', u'—')]))
    d = lambda c, t, tone, m, a, b, df: drow(c, t, tone, m, a, b, df, u'—')
    rows = d(u'无出库单', u'对方多', 'warn', u'10-12　晋A12345　螺纹钢 Φ25', u'33.260', u'—', u'+33.260') + d(u'CK-2026-1008-05', u'吨差', 'bad', u'10-08　晋A5T202　螺纹钢 Φ25', u'32.440', u'32.180', u'+0.260')
    return imp_page(nop + u'<div class="panel glassp" style="padding:16px 24px">' + DH_NP + rows + u'</div>')

if __name__ == '__main__':
    build(u'162-01a-计划偏离检查-样张', [
        (u'162-01a-1　审批详情　领导视角（待审批）', review_frame()),
        (u'162-01a-2　提交前半屏　业务经理视角（无额度行）', pre_submit()),
        (u'162-01a-3　已批准　偏离只记不拦', after_approve()),
    ])
    build(u'162-01b-计划偏离检查-降级与读不到-样张', [
        (u'162-01b-1　降级帧（.lite）', review_frame(lite=True)),
        (u'162-01b-2　读不到　待核不编', unavailable()),
        (u'162-01b-3　全部符合', all_ok()),
    ])
    build(u'162-02a-报告核数-样张', [
        (u'162-02a-1　问AI页　交文件发问', f02a1()),
        (u'162-02a-2　核对表', f02a2()),
        (u'162-02a-3　点出处　半屏', f02a3()),
    ])
    build(u'162-02b-报告核数-文字判断与取不到-样张', [
        (u'162-02b-1　文字判断写反', f02b1()),
        (u'162-02b-2　降级帧（.lite）　核对表', ask_page(u'<div class=concl>2 个数和系统有差，1 处文字判断写反。</div>' + table(ROWS_A[3:]), True)),
        (u'162-02b-3　取不到与无权核（业务经理视角）', f02b3()),
    ])
    build(u'162-03a-对账单逐行对-样张', [
        (u'162-03a-1　导入页　认出对方对账单', f03a1()),
        (u'162-03a-2　差异汇总与前四行', f03a2()),
        (u'162-03a-3　后三行与底部条', f03a3()),
    ])
    build(u'162-03b-对账单逐行对-单行详情与降级-样张', [
        (u'162-03b-1　点一行　半屏', f03b1()),
        (u'162-03b-2　降级帧（.lite）', f03b2()),
        (u'162-03b-3　单价列未认出　价差写「—」', f03b3()),
    ])
