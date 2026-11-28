# -*- coding: utf-8 -*-
# 问161 预览 161-03：公司版与单位领导版差异对照（A4 横版，两栏）。预览阶段，未落地。
import io, os, subprocess
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.abspath(os.path.join(HERE, '..'))
CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
KEEP, CUT, PROG, CHG = 'k', 'c', 'p', 'g'
R = [
 (u'对象', u'boss（无单位范围）、admin 运维', u'boss（有单位范围）：分公司、科室领导', CHG),
 (u'可导周期', u'上周　上月　本月至今　自选（≤31 天）', u'上周　本月至今；不出自选；上月待月封存落地后给', CHG),
 (u'页眉页脚', u'已封存带 revision；未封存每页带「数据未封存」', u'同左', KEEP),
 (u'标题与落款', u'闻喜厂边库（全公司）', u'本单位名称', CHG),
 (u'一　总体情况', u'AI 段①（混元，数槽锁死，同数缓存）', u'程序句，不调模型', PROG),
 (u'表1　主要经营指标', u'15 项＋较上月四项＋待核吨＋库龄超 30 天', u'销售类 8 项＋较上月＋全公司在库吨一格；入库、期初期末、库存货值、周转删', CHG),
 (u'二　入库情况　表2', u'入库文字＋入库明细（含采购单价）', u'整节删，节号顺延', CUT),
 (u'三　销售　表3　表4　表5', u'全公司', u'只含本单位客户与出库', CHG),
 (u'四　分周进出　表6', u'入库、出库两组列（月、自选出）', u'只留出库车数、出库量、销售额', CHG),
 (u'五　价格情况　表7', u'指导价、采购价、我方均售价', u'整节删', CUT),
 (u'六　库存　表8　表9', u'分规格收发存＋库存明细（库龄、状态、货值）', u'整节删，只在表1 留「全公司在库吨」一格', CUT),
 (u'七　主要工作', u'固定条文', u'同左', KEEP),
 (u'八　存在的问题', u'AI 段②，候选项：亏损单、跌价、库龄、未开票、缺口', u'程序句，候选项只取本单位', PROG),
 (u'表10　逐单亏损清单', u'有', u'删', CUT),
 (u'表11　资金占用', u'仅 boss 全公司与 admin', u'删', CUT),
 (u'九　下步工作安排', u'AI 段③，与问题一一对应', u'程序句，与问题一一对应', PROG),
 (u'AI 额度与留痕', u'导出不耗额度；AI 三段缓存；留痕记 aiUsed', u'不调模型，aiUsed＝false', PROG),
]
CSS = u'''
*{box-sizing:border-box;margin:0;padding:0}
body{background:#fff;font-family:-apple-system,"PingFang SC","Helvetica Neue",sans-serif;color:#25272A;-webkit-font-smoothing:antialiased}
.pg{width:1123px;height:900px;padding:40px 48px;position:relative}
.no{font-size:20px;font-weight:600;height:32px;letter-spacing:1px}
.g{display:grid;grid-template-columns:200px 1fr 1fr;margin-top:8px}
.h{font-size:16px;font-weight:600;height:40px;line-height:40px;padding:0 16px;color:#1F5A5C}
.h.a{background:linear-gradient(158deg,rgba(92,170,172,.34),rgba(66,146,150,.17) 55%,rgba(255,255,255,.40));border-radius:20px 0 0 0}
.h.b{background:linear-gradient(158deg,rgba(92,170,172,.22),rgba(66,146,150,.11) 55%,rgba(255,255,255,.48));border-radius:0 20px 0 0}
.k{font-size:14px;font-weight:600;padding:0 16px;display:flex;align-items:center;min-height:38px;border-bottom:.5px solid rgba(60,66,72,.16)}
.c{font-size:13px;line-height:1.4;padding:4px 16px;display:flex;align-items:center;min-height:38px;border-bottom:.5px solid rgba(60,66,72,.16);border-left:.5px solid rgba(60,66,72,.16)}
.c.c0{color:#80848A;text-decoration:line-through;background:repeating-linear-gradient(135deg,rgba(60,66,72,.05) 0 6px,rgba(60,66,72,0) 6px 12px)}
.c.p{background:rgba(92,170,172,.12)}
.c.g{background:rgba(196,142,58,.10)}
.lg{display:flex;gap:24px;font-size:12px;margin-top:10px;color:#43464A}
.lg i{display:inline-block;width:14px;height:14px;border-radius:4px;margin-right:6px;vertical-align:-2px;box-shadow:inset 0 0 0 .5px rgba(60,66,72,.3)}
'''
rows = []
for a, b, c, t in R:
    cb = {'k': u'', 'c': u' c0', 'p': u' p', 'g': u' g'}[t]
    rows.append(u'<div class=k>%s</div><div class=c>%s</div><div class="c%s">%s</div>' % (a, b, cb, c))
body = u'<div class=pg><div class=no>161-03　公司版与单位领导版差异对照</div><div class=g><div class=h></div><div class="h a">公司版</div><div class="h b">单位领导版</div>%s</div><div class=lg><span><i style="background:rgba(92,170,172,.3)"></i>程序句替代 AI</span><span><i style="background:rgba(196,142,58,.25)"></i>范围收窄</span><span><i style="background:repeating-linear-gradient(135deg,#ccc 0 3px,#fff 3px 6px)"></i>整节或整表删除</span></div></div>' % u''.join(rows)
name = u'161-03-公司版与单位领导版差异对照'
html = u'<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>%s</title><style>%s</style></head><body>%s</body></html>' % (name, CSS, body)
hp = os.path.join(OUT, name + u'.html'); io.open(hp, 'w', encoding='utf-8').write(html)
subprocess.run([CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2', '--window-size=1123,900', '--screenshot=' + os.path.join(OUT, name + u'.png'), 'file://' + hp], capture_output=True, timeout=90)
