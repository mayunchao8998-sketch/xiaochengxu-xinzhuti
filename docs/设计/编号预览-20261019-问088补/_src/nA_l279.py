# -*- coding: utf-8 -*-
from nA_common import *
gen.CSS += '''
.vtx{display:flex;align-items:center;gap:8px;min-height:44px;margin:8px 16px 0 56px;padding:4px 6px 4px 16px;font-size:13px;color:#1F5A5C;font-weight:600}
.vtx .pc{margin-left:auto}
'''
def chat(): return HD() + UM('某某钢构 下周三要 40 吨三级螺纹 25，起草计划，提前一天提醒我') + A('已起草：', cells3('40.000', '58.400', '18.400').replace('在库（吨）', '提货（吨）').replace('待出（吨）', '可用（吨）').replace('可用（吨）</div><div class=v>18.400', '提货后余（吨）</div><div class=v>18.400'), '查了：库存、待出库')
def ask(title, body, btn):
    return SH(title, body + '<div style="display:flex;gap:8px;margin-top:16px">%s%s</div>' % (pc('取消'), pc(btn, 'cel')))
LOW = GRID([('提醒时间', '周二 09:00')], '')
HIGH = GRID([('提货（吨）', '40.000'), ('客户', '某某钢构')])
rows = [
 [fr('L279 改前　设置提醒这种小动作也弹确认', chat() + IBX(), False, ask('设置提醒', LOW, '确认')), fr('L279 改前　每一步都要点确认，连着点三次', chat() + IBX(), False, ask('下发提货计划', HIGH, '确认'))],
 [fr('L279-1 改后　低风险（设置提醒）：不弹窗，回答下留一条「已记录」，可撤销', chat() + '<div class="vtx cg">已记录　设置提醒　周二 09:00%s</div>' % pc('撤销') + IBX()), fr('L279-2 改后　高风险（下发提货计划）：照样要确认', chat() + IBX(), False, ask('下发提货计划', HIGH, '确认下发'))],
 [fr('L279-1 .lite　已记录', chat() + '<div class="vtx cg">已记录　设置提醒　周二 09:00%s</div>' % pc('撤销') + IBX(), True), fr('L279-2 .lite　确认下发', chat() + IBX(), True, ask('下发提货计划', HIGH, '确认下发'))],
]
bld('L279-低风险静默记录', 'L279 审批疲劳：低风险动作静默记录，只有高风险才确认', '业务经理问 AI，提计划草稿、提醒等确认环节。落点：aiask 回答下方与确认半屏。第三排为 .lite 降级。', rows)
