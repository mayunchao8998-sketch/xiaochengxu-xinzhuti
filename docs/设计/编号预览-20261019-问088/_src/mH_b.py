# -*- coding: utf-8 -*-
from mH_common import *

CSSB = '''
.hero2 .tt{font-size:16px;font-weight:700}.hero2 .bg{font-size:34px;font-weight:700;letter-spacing:.5px;margin-top:4px;color:#7A5A14}
.hero2 .bk{font-size:11px;color:#5F6368;margin-top:8px}
.er2{margin:8px 16px 0;padding:12px 16px;border-radius:20px;display:flex;align-items:center;gap:8px;font-size:14px;color:#8A3A32;background:linear-gradient(158deg,rgba(196,84,72,.20),rgba(255,255,255,.55));box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(165,72,60,.3)}
.er2 i{width:8px;height:8px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff 0,#E39A90 60%,#B25A4E 100%);flex-shrink:0}
.lite .er2{background:#FBF0EE}
.ent{display:flex;align-items:center;gap:8px;height:48px;margin-top:8px;padding:0 16px;border-radius:24px;font-size:14px;font-weight:600;color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.26),rgba(255,255,255,.5));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.38)}
.ent b{margin-left:auto;font-weight:400;font-size:18px}
.ent.pl{color:#3E5A4A;background:linear-gradient(180deg,rgba(255,255,255,.85),rgba(255,255,255,.55));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.12)}
.lite .ent{background:#E1F0EF;box-shadow:inset 0 0 0 1px rgba(24,88,92,.32)}.lite .ent.pl{background:#F6F6F4;box-shadow:inset 0 0 0 1px #D2D4D2}
.ph0{display:flex;gap:8px;margin-top:8px}
.shot{width:56px;height:72px;border-radius:12px;flex-shrink:0;background:linear-gradient(160deg,rgba(255,255,255,.9),rgba(226,230,232,.8));box-shadow:inset 0 0 0 1px rgba(60,66,72,.16);position:relative;overflow:hidden}
.shot:before{content:'';position:absolute;left:8px;right:8px;top:12px;height:4px;border-radius:2px;background:rgba(60,66,72,.2);box-shadow:0 10px 0 rgba(60,66,72,.2),0 20px 0 rgba(60,66,72,.2),0 30px 0 rgba(60,66,72,.2),0 40px 0 rgba(60,66,72,.2)}
.ng2.q3{flex-wrap:wrap}.ng2.q3>div{flex:0 0 33.33%;padding:8px 0}.ng2.q3>div:nth-child(n+4){border-top:.5px solid rgba(60,66,72,.14)}.ng2.q3>div:nth-child(4){border-left:0}
.tile3{display:flex;margin-top:8px}.tile3>div{flex:1;min-width:0;text-align:left;padding:0 8px}.tile3>div+div{border-left:.5px solid rgba(60,66,72,.14)}
.tile3 .k{font-size:11px;color:#5F6368;white-space:nowrap}.tile3 .v{font-size:16px;font-weight:700;margin-top:4px;white-space:nowrap}.tile3 .ax{display:flex;justify-content:space-between;font-size:10px;color:#80848A;margin-top:2px}
'''
gen.CSS += CSSB

def market_body(src, lite=False):
    hero = GL('<div class=hero2><div class=tt>三级螺纹 25</div><div class=ng2 style="margin-top:8px;justify-content:flex-start"><div style="text-align:left;flex:0 0 auto;padding-right:24px"><div class=k>较上期（元/吨）</div><div class="v vw" style="font-size:32px">+30.00</div></div><div style="text-align:left;flex:0 0 auto;padding-left:24px"><div class=k>现价（元/吨）</div><div class=v style="font-size:32px">3,880.00</div></div></div></div>', 'hero2', 'margin-top:0')
    return NAV('行情详情') + hero + src

def l427():
    src1 = GL(LB('行情来源', '2 条') + '<div class="rw2" style="border:0"><span class=kk>站名</span><span class=vv2>某某钢铁网　gt.example.cn</span></div>' + KV('标题', '三级螺纹 25 华北报价上调') + '<div class=rw2><span class=kk>页龄</span><span class=vv2>3 天</span></div>'
              + '<div class=hr1></div>' + KV('站名', '某某建材价格网　jc.example.cn') + KV('标题', '螺纹钢周评') + '<div class=rw2><span class=kk>页龄</span><span class=vv2>%s</span></div>' % TG('页龄未知', 'wn'))
    src2 = GL(LB('行情来源', '1 条') + KV('站名', '某某建材价格网　jc.example.cn') + KV('标题', '螺纹钢周评') + '<div class=rw2><span class=kk>页龄</span><span class=vv2>%s</span></div>' % TG('页龄未知', 'wn'))
    return [[FR('改前　行情详情：只有价和涨跌，看不出价是几号、从哪来的', market_body('')),
             FR('改后　多一块行情来源：站名或网址、标题、页龄', market_body(src1))],
            [FR('改后　只拿到一条且没有页龄：写「页龄未知」，不写「最新」', market_body(src2)),
             FR('改后　行情来源　.lite 降级', market_body(src1), True)]]
SH('L427-外部行情三要素', 'L427 外部行情只显示三要素：站名或网址、标题、页龄', '物采、公司领导看价格行情；没有页龄一律写页龄未知，不写最新。网址为占位。', l427())

def l430():
    ok = '<div class=er2><i></i>这一条行情没取到</div>'
    fail = '<div class=er2><i></i>这个网页抓不到</div>' + GL('<div class=rw2 style="border:0;min-height:56px"><div class=a><b>某某建材价格网</b><s>jc.example.cn</s></div>%s</div>' % TG('页面动态加载', 'nu') + '<div style="display:flex;gap:8px;margin-top:8px">%s%s</div>' % (CS('不用了', 'fl'), CM('拍行情截图', 'fl')))
    shotres = (GL(LB('识别出的行情', '截图') + '<div class=ph0><span class=shot></span><div style="flex:1">%s</div></div>' % NG([('三级螺纹 25（元/吨）', '3,850.00'), ('盘螺 8（元/吨）', '3,920.00')], 'sz')
                  + '<div class=hr1></div>' + KV('拍摄', '10-19 09:41') + KV('来源', '某某建材价格网')))
    def pg(inner, bar=''): return NAV('行情详情') + inner
    a = [FR('改前　抓不到时：只提示没取到，没有下一步', pg(ok)),
         FR('改后　明说抓不到，给「拍行情截图」入口', pg(fail))]
    b = [FR('改后　拍完截图：走看图识别，列出识别出的价，由人确认', pg(shotres), False, FB(CS('重拍', 'fl'), CM('采用这 2 条', 'fl'))),
         FR('改后　抓不到提示　.lite 降级', pg(fail), True)]
    return [a, b]
SH('L430-抓不到就拍截图', 'L430 抓不到的动态网页：明说抓不到，引导拍行情截图走看图识别', '物采行情；入口复用价格类单据识别；不推测、不用空白页猜价。', l430())

# ---------------- L428 月度趋势小图 ----------------
def l428():
    months = ['04', '05', '06', '07', '08', '09']
    s1 = [1210, 1330, 1280, 1410, 1360, 1480]; s2 = [38, 44, 31, 52, 47, 58]; s3 = [820, 900, 870, 780, 840, 910]
    def tile(k, v, vals):
        return '<div><div class=k>%s</div><div class=v>%s</div>%s<div class=ax><span>04</span><span>09</span></div></div>' % (k, v, SPARK(vals, 88, 36))
    chart = GL(LB('近 6 个月') + '<div class=tile3>%s%s%s</div>' % (tile('出库（吨）', '1,480.000', s1), tile('毛利（万元）', '58.000', s2), tile('库存货值（万元）', '910.000', s3)))
    head = GL('<div style="display:flex;align-items:center;gap:8px"><span style="font-size:20px;color:#43464A">‹</span><b style="flex:1;text-align:center;font-size:16px">2026 年 9 月</b><span style="font-size:20px;color:#B0B4B8">›</span>%s</div>' % '<span class=cx>试结</span>' + NG([('差异项', '4'), ('差异金额（元）', '12,345.00'), ('迟到发票（张）', '2')], 'sz'), '', 'margin-top:0')
    tail = GL(LB('试结表（元）') + RW('收入', '业务发生日 09-30', '1,286,400.00') + RW('成本', '业务发生日 09-30', '1,102,350.00') + RW('当日毛利（FIFO）', '业务发生日 09-30', '184,050.00'))
    def pg(c): return NAV('月末试结') + head + c + tail
    def drawer():
        big = SPARK(s2, 311, 72)
        inner = big + NG([(m + ' 月（万元）', '%.3f' % v) for m, v in zip(months, s2)], 'sz q3') + '<div style="display:flex;gap:8px;margin-top:16px">%s</div>' % CM('完成', 'fl')
        return DR('毛利　FIFO', inner)
    a = [FR('改前　月末试结：差异、试结表，没有趋势', pg('')), FR('改后　新增「近 6 个月」三个小图（毛利、货值按 FIFO）', pg(chart))]
    b = [FR('改后　点毛利小图：展开 6 个月数格', pg(chart), False, drawer()), FR('改后　近 6 个月小图　.lite 降级', pg(chart), True)]
    return [a, b]
SH('L428-月度趋势小图', 'L428 月度趋势小图：只放最关键的三个趋势', '落在月末试结页；周报高度版（问029）同款小图组件。月份、数值为假数。', l428())

# ---------------- L429 导入体检 ----------------
def l429():
    pick = GL('<div style="display:flex;align-items:center;gap:8px"><div style="flex:1;font-size:14px;font-weight:600">发货表_1012.xlsx</div>%s</div>' % CS('重新选择', 'sm'), '', 'margin-top:0')
    chk = GL(LB('导入前体检', '共 128 行') + NG([('重复行（行）', '3', 'vw'), ('缺字段行（行）', '2', 've'), ('异常值（行）', '1', 'vw'), ('单位混用（行）', '4', 'vw')], 'sx'), 'wn')
    ok = GL(LB('导入前体检', '共 128 行') + NG([('重复行（行）', '0'), ('缺字段行（行）', '0'), ('异常值（行）', '0'), ('单位混用（行）', '0')], 'sx') + '<div style="margin-top:8px">%s</div>' % TG('体检通过'), 'ce')
    def pg(c): return NAV('导入') + pick + c
    old_bar = FB(CM('开始导入', 'fl'))
    bar = FB(CS('看明细', 'fl'), CM('剔除 10 行后导入', 'fl'))
    def det():
        rows = (RW('第 12 行', 'JH-1012-03 与第 7 行相同', TG('重复', 'wn')) + RW('第 31 行', '缺「规格」', TG('缺字段', 'er')) + RW('第 45 行', '吨数 860.000', TG('异常值', 'wn')) + RW('第 52 行', '数量单位为「千克」', TG('单位混用', 'wn')))
        return DR('体检明细', rows + '<div style="display:flex;gap:8px;margin-top:16px">%s%s</div>' % (CS('返回', 'fl'), CM('剔除这 10 行', 'fl')))
    return [[FR('改前　选好文件直接导入', pg(''), False, old_bar), FR('改后　选好文件先体检：重复、缺字段、异常值、单位混用各几行', pg(chk), False, bar)],
            [FR('改后　点「看明细」：逐行列出问题和原因', pg(chk), False, bar + det()), FR('改后　体检通过：全 0，直接导入', pg(ok), False, FB(CM('开始导入', 'fl')))],
            [FR('改后　体检结果　.lite 降级', pg(chk), True, bar), FR('改后　体检明细　.lite 降级', pg(chk), True, bar + det())]]
SH('L429-导入体检', 'L429 导入表先体检：重复行、缺字段行、异常值、单位混用', '落在导入页（发货表、对账发票）；阈值待业务定。', l429(), h=3 * 890 + 130)

# ---------------- L431 批量起草提计划 ----------------
def l431():
    sec = lambda extra: GL(LB('录入需用计划') + '<div class=ph0>%s%s</div><div class="ent pl">问 AI 整理成草稿<b>›</b></div>%s' % (CM('单车', 'fl'), CS('多车', 'fl'), extra), '', 'margin-top:0')
    imp = '<div class="ent">导入客户需求表<b>›</b></div>'
    drafts = [('某某钢构', '三级螺纹 25、盘螺 8', '30.000', ('已核对', '')), ('某某建设', '三级螺纹 25', '40.000', ('已核对', '')), ('某某商贸', '盘螺 8', '12.000', ('待核对', 'wn')), ('某某机械', '三级螺纹 25', '25.000', ('缺付款方式', 'er')), ('某某工程', '三级螺纹 25', '18.000', ('待核对', 'wn'))]
    def lst():
        rows = ''.join('<div class=rw2 style="min-height:56px">%s<div class=a><b>%s</b><s>%s</s></div><div class=r style="text-align:right"><div style="font-size:11px;font-weight:400;color:#5F6368">合计（吨）</div>%s</div><div style="width:80px;display:flex;justify-content:flex-end">%s</div></div>' % (CK(t[0] == '已核对'), n, s, w, TG(t[0], t[1])) for n, s, w, t in drafts)
        return NAV('客户需求表草稿') + GL(NG([('草稿（张）', '5'), ('已核对（张）', '2', 'vc'), ('待核对（张）', '2', 'vw'), ('缺项（张）', '1', 've')]), '', 'margin-top:0') + GL(rows)
    bar = FB(CS('逐张核对', 'fl'), CM('提交已核对 2 张', 'fl'))
    def one():
        inner = (KV('客户', '某某商贸') + KV('规格', '盘螺 8') + KV('吨数', '12.000 吨') + KV('付款', '先款后货') + KV('提货日', '10-22') + KV('来源', '需求表第 4 行'))
        return DR('核对第 3 张　某某商贸', inner + '<div style="display:flex;gap:8px;margin-top:16px">%s%s%s</div>' % (CS('上一张', 'fl'), CS('改', 'fl'), CM('核对无误', 'fl')), '')
    return [[FR('改前　提计划页：单车、多车、问 AI 整理成草稿', NAV('提计划') + sec('')), FR('改后　多一个入口「导入客户需求表」', NAV('提计划') + sec(imp))],
            [FR('改后　导入后生成草稿：分已核对、待核对、缺项', lst(), False, bar), FR('改后　逐张核对：确认「核对无误」才计入', lst(), False, bar + one())],
            [FR('改后　草稿列表　.lite 降级', lst(), True, bar), FR('改后　逐张核对　.lite 降级', lst(), True, bar + one())]]
SH('L431-批量起草提计划', 'L431 导入客户需求表批量起草提计划，逐张核对再提交', '业务经理；提交按钮只提交已核对的草稿，缺项草稿不能提交，没有「全选提交」。', l431(), h=3 * 890 + 130)
