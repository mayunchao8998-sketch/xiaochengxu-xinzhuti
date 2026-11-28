# -*- coding: utf-8 -*-
from mG_common import *
gen.CSS += '''
.dupx{margin-top:12px;padding:12px;border-radius:16px;background:linear-gradient(158deg,rgba(224,203,144,.42) 0%,rgba(214,184,110,.20) 52%,rgba(255,255,255,.42) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.75),inset 0 0 0 1px rgba(168,141,78,.42)}
.dupx .t1{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:700;color:#6A4F1A}.dupx .t1 span{margin-left:auto}
.lite .dupx{background:#F7EFD6;box-shadow:inset 0 0 0 1px rgba(168,141,78,.5)}
.frm{margin:12px 16px 0;padding:4px 16px}
.frm .li0{display:flex;align-items:center;justify-content:space-between;min-height:56px;border-top:.5px solid rgba(60,66,72,.12);font-size:14px}
.frm .li0:first-child{border-top:0}.frm .li0 span{color:#5F6368;font-size:13px}.frm .li0 b{font-weight:600}
.pg2{padding-bottom:140px}
'''
# ---------- L407 开票申请草稿 ----------
def pick(new):
    rows = [('导入开票文件', '›'), ('拍照识别 / 相册', '›')]
    h = ''.join('<div class=lnk style="border-top:.5px solid rgba(60,66,72,.12)"><b>%s</b><span>%s</span></div>' % r for r in rows)
    if new: h = '<div class=lnk><b>起草开票申请</b><span class=cer>AI 草稿</span></div>' + h
    else: h = h.replace(' style="border-top:.5px solid rgba(60,66,72,.12)"', '', 1)
    return HD('销项开票') + '<div class="g" style="margin:12px 16px 0;padding:0">%s</div>' % h

gen.CSS += '''
.fs{display:flex;align-items:center;gap:4px;margin-top:16px}.fs>div{flex:1;display:flex;align-items:center;justify-content:center;gap:4px;height:36px;border-radius:18px;font-size:13px;color:#6B6F74}
.fs>.d{color:#43464A}.fs>.n{font-weight:600;color:#2E4A44;background:linear-gradient(180deg,rgba(168,200,190,.42),rgba(168,200,190,.22));box-shadow:inset 0 1px 0 rgba(255,255,255,.8),0 0 0 .5px rgba(90,130,120,.25)}
.lite .fs>.n{background:#E6EFEC;box-shadow:none}
'''
FLATSTEPS = '<div class=fs><div class=d>✓ 开票申请</div><div class=n>开票</div><div>寄出</div></div>'
def draft(sel, done=False):
    items = [('CK-1012-02', '三级螺纹 25', '20.000', '80,000.00'), ('CK-1012-04', '三级螺纹 25', '16.000', '64,000.00'), ('CK-1012-06', '盘螺 8', '8.000', '33,600.00')]
    if done:
        return HD('开票申请') + '<div class="g" style="margin:12px 16px 0;padding:16px"><div style="display:flex;align-items:center;gap:8px"><b style="font-size:16px;flex:1">KP-1019-01</b><span class=cer>已提交</span></div>' + CE(('已选（张）', '2'), ('合计（吨）', '36.000'), ('金额（元）', '144,000.00'), big=18) + FLATSTEPS + '</div>'
    rows = ''.join('<div class=pkx><span class="cb%s">%s</span><div class=m><b>%s</b><span>%s</span></div><div class=q><span>数量（吨）</span><b>%s</b></div><div class=q style="min-width:88px"><span>金额（元）</span><b>%s</b></div></div>' % (' on' if i in sel else '', '✓' if i in sel else '', a, b, c, d) for i, (a, b, c, d) in enumerate(items))
    tot = CE(('已选（张）', '2'), ('合计（吨）', '36.000'), ('金额（元）', '144,000.00'), big=16, sty='margin:0 0 12px')
    bar = FB(tot + '<div class=cbtn>提交开票申请</div>')
    return HD('开票申请草稿') + '<div class=sec0 style="display:flex;align-items:center">某某钢构　已结算出库单<span class=cer style="margin-left:auto">AI 草稿</span></div><div class="g" style="margin:8px 16px 0;padding:4px 16px">%s</div>' % rows + bar
a = [FR('L407　开票页　改前', pick(False)), FR('L407-1　改后：多一行「起草开票申请」', pick(True))]
b = [FR('L407-2　草稿：已结算出库单预勾，金额由程序按单价算，AI 只填行', draft([0, 1])), FR('L407-3　人确认提交后才进开票流程', draft([0, 1], True))]
c = [FR('L407-1　.lite 降级', pick(True), True), FR('L407-2　草稿　.lite 降级', draft([0, 1]), True)]
three('L407-开票申请草稿', 'L407 对已结算出库单批量起草开票申请草稿，人确认后才进开票流程', '左改前、右改后；第二排为草稿与提交后；第三排为 .lite 降级。只做开票，不涉及应收；金额走权威计算。', [a, b, c], 2)

# ---------- L409 合同偏离 ----------
def detail(new):
    top = '<div class="g" style="margin:12px 16px 0;padding:16px"><div style="display:flex;align-items:center;gap:8px"><b style="font-size:18px;flex:1">JH-1012-03</b><span class=blu>待审批</span></div><div style="font-size:13px;color:#5F6368;margin-top:8px">某某钢构　三级螺纹 25</div>%s</div>' % CE(('数量（吨）', '40.000'), ('金额（万元）', '16.000'), ('提货日期', '10-20'), big=20)
    lst = '<div class="g frm"><div class=li0><span>客户</span><b>某某钢构</b></div><div class=li0><span>提货方式</span><b>自提</b></div>%s</div>' % ('<div class=li0><span>合同附件</span><b style="color:#1F5A5C">购销合同.pdf　›</b></div>' if new else '')
    return HD('计划详情') + top + lst
def contract(done, lite=False):
    if not done:
        return HD('合同附件') + '<div class="g" style="margin:12px 16px 0;padding:16px"><div style="display:flex;align-items:center;gap:8px"><b style="font-size:15px;flex:1">购销合同.pdf</b><span class=cer>对照中</span></div>' + CE(('偏离项（项）', '—'), ('一致项（项）', '—'), big=20) + '</div>'
    items = [('付款条款', '先款后货', '货到 30 日付款'), ('违约责任', '逾期按日计违约金', '未约定'), ('验收期限', '到货 3 日内书面异议', '到货 7 日内书面异议')]
    h = HD('合同附件') + '<div class="g" style="margin:12px 16px 0;padding:16px"><div style="display:flex;align-items:center;gap:8px"><b style="font-size:15px;flex:1">购销合同.pdf</b><span class=cer>对照模板</span></div>' + CE(('偏离项（项）', '3'), ('一致项（项）', '9'), big=20, amber=(0,)) + '</div>'
    for t, m, c in items:
        h += '<div style="margin:16px 16px 0"><div style="display:flex;align-items:center"><b style="font-size:14px;flex:1">%s</b><span class=amb>偏离</span></div><div class=cmp><div><div class=ch>模板</div><div style="font-size:13px;margin-top:4px">%s</div></div><div><div class=ch>合同</div><div class=df style="font-size:13px;margin-top:4px;font-weight:600">%s</div></div></div></div>' % (t, m, c)
    return h
a = [FR('L409　计划详情　改前', detail(False)), FR('L409-1　改后：多一行「合同附件」入口', detail(True))]
b = [FR('L409-2　合同页：对照中', contract(False)), FR('L409-3　对照完成：偏离项逐条并排标出，只标不改合同', contract(True))]
c = [FR('L409-1　.lite 降级', detail(True), True), FR('L409-3　.lite 降级', contract(True), True)]
three('L409-合同偏离项标注', 'L409 合同对照公司模板标出偏离项（付款条款是否先款后货、违约、验收）', '左改前、右改后；第二排为合同页对照中与对照完成；第三排为 .lite 降级。合同附件页现仓库无此页，落点为计划详情的新入口。', [a, b, c], 2)

# ---------- L410 疑似重复 ----------
def planform():
    seg = '<div style="margin:12px 16px 0"><div class=sg3 style="width:fit-content"><div class=on>单车</div><div>多车</div></div></div>'
    f = '<div class="g frm"><div class=li0><span>客户</span><b>某某钢构</b></div><div class=li0><span>规格</span><b>三级螺纹 25</b></div><div class=li0><span>数量（吨）</span><b>40.000</b></div><div class=li0><span>单价（元/吨）</span><b>4,000.00</b></div></div>'
    bar = FB('<div style="display:flex;align-items:center;gap:12px"><div style="flex:1"><div style="font-size:11px;color:#5F6368">合计（万元）</div><div style="font-size:20px;font-weight:700">16.000</div></div><div class=cbtn style="min-width:140px">提交计划</div></div>')
    return HD('提计划') + seg + f + bar
def dupsheet():
    c = '<div class=cmp><div><div class=ch>本次</div><div class=kv><div class=k>数量（吨）</div><div class=v>40.000</div></div><div class=kv><div class=k>提交时间</div><div class=v>10:42</div></div></div><div><div class=ch>JH-1012-03</div><div class=kv><div class=k>数量（吨）</div><div class=v>40.000</div></div><div class=kv><div class=k>提交时间</div><div class=v>10:15</div></div></div></div>'
    return SHT('<div class=sht>疑似与 JH-1012-03 重复</div><div class=sub>某某钢构　三级螺纹 25</div>' + c + '<div class=brow style="margin-top:16px"><div class=wbtn>去看 JH-1012-03</div><div class=cbtn>不是重复，继续提交</div></div>')
def aiplan(new):
    cells = CE(('数量（吨）', '40.000'), ('单价（元/吨）', '4,000.00'), ('提货日期', '10-20'), big=18)
    dup = '<div class=dupx><div class=t1>疑似与 JH-1012-03 重复<span class=wbtn style="height:44px;padding:0 16px;font-size:13px;border-radius:22px">忽略</span></div></div>' if new else ''
    card = '<div style="font-size:13px;color:#5F6368">某某钢构　三级螺纹 25</div>' + cells + dup + '<div class=cbtn style="margin-top:12px">去提交</div>'
    return TOP() + UM('帮某某钢构提三级螺纹 25 的计划') + A('计划草稿已备好：', card, '查了：计划、客户')
a = [FR('L410　提计划页　改前：直接提交', planform()), FR('L410-1　改后：同客户同规格相近数量再提，点提交先出疑似重复', planform(), False, dupsheet())]
b = [FR('L410　客户帮提计划　改前', aiplan(False)), FR('L410-2　改后：草稿里标疑似重复，可一键忽略', aiplan(True))]
c = [FR('L410-1　.lite 降级', planform(), True, dupsheet()), FR('L410-2　.lite 降级', aiplan(True), True)]
three('L410-疑似重复计划', 'L410 同客户同规格相近数量短时间再提计划，提示疑似重复，由人决定', '左改前、右改后；第三排为 .lite 降级。落点：提计划页与客户帮提计划。与工程层提交三态防重互补。', [a, b, c], 2)
