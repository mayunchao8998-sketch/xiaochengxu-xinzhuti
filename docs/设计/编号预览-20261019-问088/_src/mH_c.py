# -*- coding: utf-8 -*-
from mH_common import *

gen.CSS += '''
.ent{display:flex;align-items:center;gap:8px;height:48px;margin-top:8px;padding:0 16px;border-radius:24px;font-size:14px;font-weight:600;color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.26),rgba(255,255,255,.5));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.38)}
.ent b{margin-left:auto;font-weight:400;font-size:18px}
.ent.pl{color:#3E5A4A;background:linear-gradient(180deg,rgba(255,255,255,.85),rgba(255,255,255,.55));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.12)}
.lite .ent{background:#E1F0EF;box-shadow:inset 0 0 0 1px rgba(24,88,92,.32)}.lite .ent.pl{background:#F6F6F4;box-shadow:inset 0 0 0 1px #D2D4D2}
.bb{max-width:82%;margin:8px 16px 0;padding:12px 16px;border-radius:20px;font-size:14px;line-height:22px;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(255,255,255,.6));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.12),0 4px 16px rgba(60,50,40,.06)}
.bb.me{margin-left:auto;background:linear-gradient(158deg,rgba(92,170,172,.30),rgba(255,255,255,.55));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.38)}
.lite .bb{background:#FBFBFA}.lite .bb.me{background:#E1F0EF}
.opts{display:flex;gap:8px;margin:8px 16px 0;flex-wrap:wrap}
.ent{margin:8px 16px 0}
.ly{padding:8px 0;border-top:.5px solid rgba(60,66,72,.14)}.ly:first-of-type{border-top:0}.ly b{font-size:14px;font-weight:600}.ly .nn{font-size:11px}
.ly .ng2{margin-top:4px}
.fold{display:flex;align-items:center;min-height:48px;margin:8px 16px 0;padding:0 16px;border-radius:24px;font-size:14px;color:#43464A;background:linear-gradient(180deg,rgba(255,255,255,.8),rgba(255,255,255,.5));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.12)}
.fold b{margin-left:auto;font-weight:400;color:#80848A}
.lite .fold{background:#F6F6F4}
'''
def pg(t, *parts): return NAV(t) + ''.join(parts)
def pair(a, b): return [a, b]

# ---------- L432 审批清单 ----------
def l432():
    base = GL(LB('JH-1012-03 某某钢构') + NG([('三级螺纹 25（吨）', '40.000'), ('售价（元/吨）', '4,000.00'), ('保本价（元/吨）', '4,010.00')], 'sz'), '', 'margin-top:0') + GL(LB('审批信息') + KV('付款方式', '先款后货') + KV('提计划人', '业务经理'))
    chk = GL(LB('审批清单核对', '4 条') + NG([('符合（条）', '2', 'vc'), ('不符（条）', '1', 've'), ('无法判断（条）', '1', 'vw')], 'sz')
             + RW('先款后货', '依据：审批清单第 1 条', TG('符合')) + RW('不低于保本价', '依据：审批清单第 3 条', TG('不符', 'er'))
             + RW('数量不超计划', '依据：审批清单第 4 条', TG('符合')) + RW('合同条款一致', '依据：审批清单第 5 条　合同未上传', TG('无法判断', 'wn')))
    bar = FB(CS('退回', 'fl'), CM('批准', 'fl'))
    def dr():
        return DR('第 3 条　不低于保本价', KV('规则原文', '成交价低于保本价的单，须领导确认') + NG([('售价（元/吨）', '4,000.00', 've'), ('保本价（元/吨）', '4,010.00'), ('差（元/吨）', '-10.00', 've')], 'sz') + '<div style="display:flex;gap:8px;margin-top:16px">%s</div>' % CM('知道了', 'fl'))
    return [[FR('改前　审批页：只有单据信息，逐项靠人对口径', pg('审批', base), False, bar), FR('改后　新增「审批清单核对」：逐条结论加依据', pg('审批', base, chk), False, bar)],
            [FR('改后　点一条看依据：规则原文和本单数据', pg('审批', base, chk), False, bar + dr()), FR('改后　审批清单核对　.lite 降级', pg('审批', base, chk), True, bar)]]
SH('L432-审批清单核对', 'L432 审批清单：AI 逐条给出符合、不符、无法判断，并写明依据哪条规则', '领导、业务经理审批页；清单在数据里，不进守则；AI 只给结论不替人批。单号、数字为假数。', l432())

# ---------- L433 异常单突出 ----------
def l433():
    def order(no, cust, w, tg): return RW('%s　%s' % (no, cust), '三级螺纹 25', '<div style="display:flex;gap:8px;align-items:center"><div style="text-align:right"><div style="font-size:11px;font-weight:400;color:#5F6368">吨数（吨）</div>%s</div>%s</div>' % (w, tg))
    flat = GL(''.join([order('JH-1012-03', '某某钢构', '40.000', TG('待批', 'nu')), order('JH-1012-04', '某某建设', '25.000', TG('待批', 'nu')), order('JH-1012-05', '某某钢构', '18.000', TG('待批', 'nu')), order('JH-1012-06', '某某机械', '30.000', TG('待批', 'nu')), order('JH-1012-07', '某某工程', '312.000', TG('待批', 'nu'))]), '', 'margin-top:0')
    sumng = GL(NG([('待批（张）', '8'), ('异常（张）', '3', 've'), ('正常（张）', '5')], 'sz'), '', 'margin-top:0')
    abn = GL(LB('异常单', '3 张') + order('JH-1012-03', '某某钢构', '40.000', TG('款未到', 'er')) + order('JH-1012-05', '某某钢构', '18.000', TG('低于保本', 'er')) + order('JH-1012-07', '某某工程', '312.000', TG('数量异常', 'wn')))
    fold = '<div class=fold>正常单 5 张<b>展开 ›</b></div>'
    opened = GL(LB('正常单', '5 张') + order('JH-1012-04', '某某建设', '25.000', TG('待批', 'nu')) + order('JH-1012-06', '某某机械', '30.000', TG('待批', 'nu')) + order('JH-1012-08', '某某钢构', '20.000', TG('待批', 'nu')) + order('JH-1012-09', '某某商贸', '16.000', TG('待批', 'nu')) + order('JH-1012-10', '某某建设', '10.000', TG('待批', 'nu')))
    bar = FB(CM('逐张看', 'fl'))
    return [[FR('改前　审批列表：全部待批单平铺，异常和正常混在一起', pg('待审批', GL(NG([('待批（张）', '8')]), '', 'margin-top:0'), flat)), FR('改后　异常单置顶展开，正常单折叠成一行', pg('待审批', sumng, abn, fold), False, bar)],
            [FR('改后　展开正常单：可核对折叠内容，避免漏审', pg('待审批', sumng, abn, opened), False, bar), FR('改后　异常单置顶　.lite 降级', pg('待审批', sumng, abn, fold), True, bar)]]
SH('L433-异常单突出', 'L433 审批列表默认突出异常单，正常单折叠', '款未到、低于保本、数量异常三类；折叠的正常单可展开逐张核对；不动看板首屏。单号为假数。', l433())

# ---------- L434 对账差异本机看板 ----------
def l434():
    head = GL(NG([('差异项', '—'), ('差异金额（元）', '—')], 'sz'), '', 'margin-top:0')
    drop = '<div class=ent>选择财务 Excel<b>›</b></div>'
    file = GL('<div style="display:flex;align-items:center;gap:8px"><div style="flex:1;font-size:14px;font-weight:600">财务对账_09.xlsx</div>%s</div>' % TG('仅本机处理'), '', 'margin-top:0')
    res = GL(LB('差异看板', '本机汇总') + NG([('差异项', '6'), ('差异金额（元）', '28,640.00', 've'), ('对平（项）', '112', 'vc')], 'sz')) + GL(LB('差异最大') + '<div class=ly><b>JH-1012-03 某某钢构</b>%s</div><div class=ly><b>JH-1012-05 某某钢构</b>%s</div>' % (NG([('系统（元）', '160,000.00'), ('财务（元）', '144,800.00'), ('差额（元）', '15,200.00', 've')], 'sx'), NG([('系统（元）', '72,000.00'), ('财务（元）', '69,300.00'), ('差额（元）', '2,700.00', 've')], 'sx')))
    big = GL(LB('文件超限') + NG([('文件大小（MB）', '8.2', 've'), ('上限（MB）', '5.0')], 'sz'), 'wn')
    bar0 = FB(CM('选择财务 Excel', 'fl')); bar1 = FB(CS('换一份', 'fl'), CM('带去问 AI', 'fl'))
    return [[FR('改前　对账差异页：差异只能看系统里的', pg('对账差异', head)), FR('改后　多一个入口：选择财务 Excel（只在本机处理）', pg('对账差异', head, drop), False, bar0)],
            [FR('改后　选好后现场出差异看板，汇总留在本机，不入库', pg('对账差异', file, res), False, bar1), FR('改后　文件超过上限：拒收，给出大小和上限', pg('对账差异', file, big), False, bar0)],
            [FR('改后　差异看板　.lite 降级', pg('对账差异', file, res), True, bar1), FR('改后　文件超限　.lite 降级', pg('对账差异', file, big), True, bar0)]]
SH('L434-对账Excel本机差异看板', 'L434 拖入财务 Excel，AI 现场做差异看板，只处理本机汇总，不入库', '领导、业务经理、运维的对账差异页；文件内容只当资料；有大小上限。数据为假数。', l434(), h=3 * 890 + 130)

# ---------- L435 FIFO 怎么算的 ----------
def l435():
    prof = GL(LB('毛利（FIFO）') + '<div class=ng2><div style="text-align:left"><div class=k>本月毛利（万元）</div><div class=v style="font-size:32px">58.000</div></div></div>' + '<div class=hr1></div>' + NG([('出库（吨）', '1,480.000'), ('库存货值（万元）', '910.000')], 'sz') + '<div style="margin-top:8px;display:flex;justify-content:flex-end">%s</div>' % '<span class=tg style="height:44px;padding:0 16px;border-radius:22px;font-size:13px">怎么算的 ›</span>', '', 'margin-top:0')
    def layer(no, d, rem, px, cost): return '<div class=ly><b>%s%s</b>%s</div>' % (no, ('　入库 ' + d) if d else '', NG([('剩余（吨）', rem), ('入库价（元/吨）', px), ('成本（万元）', cost)], 'sz'))
    ly = (layer('JH-0915-02', '09-15', '120.000', '3,760.00', '45.120') + layer('JH-0922-01', '09-22', '260.000', '3,790.00', '98.540') + layer('JH-0930-04', '09-30', '180.000', '3,842.49', '69.165'))
    ly += layer('更早 N 层合计', '', '1,835.000', '3,799.32', '697.175')
    tot = '<div class=hr1></div>' + NG([('库存合计（吨）', '2,395.000'), ('货值合计（万元）', '910.000', 'vw')], 'sz')
    drw = DR('库存货值　怎么算的　FIFO', ly + tot + '<div style="display:flex;gap:8px;margin-top:16px">%s</div>' % CM('完成', 'fl'))
    gm = '<div class=ly><b>三级螺纹 25　出库 40.000 吨</b>%s</div>' % NG([('售价（元/吨）', '4,000.00'), ('成本（万元）', '15.085'), ('毛利（万元）', '0.915', 'vc')], 'sz')
    drw2 = DR('毛利　怎么算的　FIFO', gm + '<div class=ly><b>先出 JH-0828-01 用尽　再出 JH-0904-02</b>%s</div>' % NG([('先出（吨）', '25.000'), ('再出（吨）', '15.000'), ('再出批次余（吨）', '260.000')], 'sz') + '<div style="display:flex;gap:8px;margin-top:16px">%s</div>' % CM('完成', 'fl'))
    return [[FR('改前　毛利页：只有结果数字', pg('毛利', GL(LB('毛利（FIFO）') + '<div class=ng2><div style="text-align:left"><div class=k>本月毛利（万元）</div><div class=v style="font-size:32px">58.000</div></div></div>' + '<div class=hr1></div>' + NG([('出库（吨）', '1,480.000'), ('库存货值（万元）', '910.000')], 'sz'), '', 'margin-top:0'))),
             FR('改后　数字旁多一个「怎么算的」入口', pg('毛利', prof))],
            [FR('改后　库存货值展开：FIFO 逐层剩余吨数和成本', pg('毛利', prof), False, drw), FR('改后　毛利展开：先出哪批、各出多少吨', pg('毛利', prof), False, drw2)],
            [FR('改后　库存货值展开　.lite 降级', pg('毛利', prof), True, drw), FR('改后　毛利展开　.lite 降级', pg('毛利', prof), True, drw2)]]
SH('L435-FIFO怎么算的', 'L435 报表数字可展开「怎么算的」：FIFO 逐层剩余吨数和成本', '从毛利页、库存货值页进入，不改看板首屏；吨、万元 3 位小数。批次、数字为假数。', l435(), h=3 * 890 + 130)

# ---------- L436 制度偏离扫描 ----------
def l436():
    base = GL(LB('巡检') + NG([('待处理（项）', '2'), ('已处理（项）', '15')], 'sz'), '', 'margin-top:0')
    scan = GL(LB('制度偏离扫描', '近 7 天') + NG([('高（项）', '1', 've'), ('中（项）', '2', 'vw'), ('低（项）', '0')], 'sz')
              + RW('先款后货：款未到先出库', 'JH-1012-03　某某钢构　10-17', TG('高', 'er')) + RW('超额度未经领导审批', 'JH-1012-05　某某钢构　10-16', TG('中', 'wn'))
              + RW('审批后改了数量', 'JH-1011-08　某某机械　10-15', TG('中', 'wn')))
    zero = GL(LB('制度偏离扫描', '近 7 天') + NG([('高（项）', '0'), ('中（项）', '0'), ('低（项）', '0')], 'sz') + '<div style="margin-top:8px">%s</div>' % TG('无偏离'))
    bar = FB(CS('标记已看', 'fl'), CM('转给运维', 'fl'))
    def dr():
        return DR('先款后货：款未到先出库', KV('制度', '先款后货') + KV('操作', '10-17 14:05 出库　某某钢构') + NG([('出库（吨）', '40.000'), ('已收款（元）', '0.00', 've'), ('货款（元）', '160,000.00')], 'sz') + '<div style="display:flex;gap:8px;margin-top:16px">%s%s</div>' % (CS('标记已看', 'fl'), CM('转给运维', 'fl')))
    return [[FR('改前　巡检页：只有系统健康项', pg('巡检', base)), FR('改后　新增「制度偏离扫描」：按高、中、低分级列偏离项，只记不改', pg('巡检', base, scan))],
            [FR('改后　点一项：看依据的制度和原始操作，只给「标记已看」「转给运维」', pg('巡检', base, scan), False, dr()), FR('改后　无偏离', pg('巡检', base, zero))],
            [FR('改后　制度偏离扫描　.lite 降级', pg('巡检', base, scan), True), FR('改后　偏离详情　.lite 降级', pg('巡检', base, scan), True, dr())]]
SH('L436-制度偏离扫描', 'L436 AI 对照制度扫描最近操作，列出偏离项，只记不改', '运维、领导巡检页；分级降低误报干扰；没有「自动纠正」按钮。单号为假数。', l436(), h=3 * 890 + 130)

# ---------- L437 访谈式建规则 ----------
def l437():
    cur = GL(LB('门槛配置') + RW('利润过低门槛', '低于此值的单提醒领导', '40.00') + RW('单笔提货量上限', '', '300.000') , '', 'margin-top:0')
    cur = GL(LB('门槛配置') + NG([('利润过低（元/吨）', '40.00'), ('单笔提货量上限（吨）', '300.000')], 'sz'), '', 'margin-top:0')
    ent = '<div class=ent>让 AI 访谈建规则<b>›</b></div>'
    chat = ('<div class=bb>利润低到多少，您想让系统提醒？</div><div class=opts>%s%s%s</div><div class="bb me">每吨低于 40 元</div><div class=bb>这条口径是指导价减 103 之后的毛利吗？</div><div class=opts>%s%s</div>' % (CS('每吨 30 元'), CS('每吨 40 元'), CS('自己填'), CS('是'), CS('不是')))
    chat2 = '<div class=bb>谁来判断是否按这条执行？</div><div class=opts>%s%s</div><div class="bb me">领导看提醒，物采不改价</div>' % (CS('领导'), CS('物采'))
    draft = GL(LB('规则草稿', '待运维审') + RW('利润过低门槛', '说这条的人：公司领导') + KV('口径', '指导价减 103 之后的毛利') + NG([('门槛（元/吨）', '40.00'), ('适用', '提计划'), ('提醒给', '领导')], 'sz')
               + '<div class=hr1></div>' + RW('单笔提货量上限', '说这条的人：物采', '') + NG([('上限（吨）', '300.000'), ('适用', '提计划'), ('提醒给', '物采')], 'sz'))
    appr = GL(LB('规则草稿', '待运维审') + NG([('门槛（元/吨）', '40.00'), ('原值（元/吨）', '30.00')], 'sz') + '<div style="margin-top:8px">%s</div>' % TG('审后生效', 'nu'))
    ok = GL(LB('规则') + NG([('门槛（元/吨）', '40.00', 'vc'), ('状态', '已生效')], 'sz'))
    return [[FR('改前　门槛配置：只能手填数值', pg('门槛配置', cur)), FR('改后　多一个入口「让 AI 访谈建规则」', pg('门槛配置', cur, ent))],
            [FR('改后　访谈：AI 逐条问口径、门槛和谁来判断', pg('访谈建规则', chat + chat2), False, FB(IB3('回答'))), FR('改后　访谈结束生成结构化规则草稿，待运维审', pg('规则草稿', draft), False, FB(CS('回访谈', 'fl'), CM('交运维审', 'fl')))],
            [FR('改后　运维审：对照原值，通过才生效，不自动生效', pg('规则草稿', appr), False, FB(CS('退回', 'fl'), CM('通过并生效', 'fl'))), FR('改后　规则草稿　.lite 降级', pg('规则草稿', draft), True, FB(CS('回访谈', 'fl'), CM('交运维审', 'fl')))]]
SH('L437-访谈式建规则', 'L437 访谈式建规则：AI 向领导和物采逐条问口径，生成规则草稿，运维审后生效', '落在运维门槛配置；草稿不自动生效。口径、数值为假数。', l437(), h=3 * 890 + 130)
