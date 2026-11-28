# -*- coding: utf-8 -*-
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nB_pg import *
def detail(new):
    ex = '<div class=li0><span>客户话术</span><b style="color:#1F5A5C">AI 起草　›</b></div>' if new else ''
    return HD('计划详情') + plan_top() + frm(ex)
def sc(state):
    h = HD('话术草稿') + '<div class="g" style="margin:12px 16px 0;padding:16px"><div style="font-size:13px;color:#5F6368">某某钢构　三级螺纹 25</div>'
    if state == 'ing':
        h += '<div style="margin-top:12px;display:flex;align-items:center;gap:8px"><span class=cer>检索中</span></div>' + CE(('历史沟通（次）', '—'), ('历史成交（次）', '—'), big=20) + '</div>'
        return h
    h += '<div style="margin-top:12px"><span class=cer>已查：历史沟通、历史成交</span></div>' + CE(('历史沟通（次）', '14'), ('历史成交（次）', '6'), ('累计成交（吨）', '186.000'), big=18) + '</div>'
    h += '<div class="g" style="margin:12px 16px 0;padding:16px;font-size:14px;line-height:22px;color:#25272A">某某钢构您好，三级螺纹 25 这批 20.000 吨 10 月 20 日可以提货，在库可用 58.400 吨，按您上次的自提方式安排。</div>'
    h += '<div style="display:flex;gap:12px;margin:16px 16px 0"><div class=cbtn style="flex:1">复制话术</div><div class=wbtn style="flex:1">重写</div></div>'
    return h
a = [FR('L401 改前　计划详情没有话术入口', detail(False)), FR('L401-1 改后　多一行「客户话术　AI 起草」', detail(True))]
b = [FR('L401-2 起草前先检索历史沟通与成交', sc('ing')), FR('L401-3 检索完：草稿引用历史成交与自提习惯，只复制不自动发', sc('done'))]
c = [FR('L401-1 .lite　入口', detail(True), True), FR('L401-3 .lite　话术草稿', sc('done'), True)]
bld('L401-客户话术起草', 'L401 起草客户话术前先检索历史沟通与成交', '内部岗位使用。落点：计划详情新入口（现仓库没有客户详情页，同 L419 的落点）。话术里不含采购价。第三排为 .lite 降级。', [a, b, c])
