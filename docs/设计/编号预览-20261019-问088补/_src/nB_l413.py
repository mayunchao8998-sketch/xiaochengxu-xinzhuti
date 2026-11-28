# -*- coding: utf-8 -*-
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nB_pg import *
def aiplan(state):
    cells = CE(('数量（吨）', '20.000'), ('单价（元）', '4,000.00'), ('金额（万元）', '8.000'), big=18)
    tag = {'old': '', 'wait': '<span class=amb>待款到</span>', 'ok': '<span class=cer>款已到</span>'}[state]
    btn = '<div class=cbtn style="margin-top:12px%s">去提交</div>' % (';opacity:.45' if state == 'wait' else '')
    head = '<div style="display:flex;align-items:center;gap:8px"><span style="font-size:13px;color:#5F6368;flex:1">某某钢构　三级螺纹 25</span>%s</div>' % tag
    return TOP() + UM('帮某某钢构提三级螺纹 25 的计划') + A('计划草稿已备好：', head + cells + btn, '查了：计划、客户')
a = [FR('L413 改前　草稿卡不看款是否到，「去提交」始终可点', aiplan('old')), FR('L413-1 改后　款未到：草稿卡标「待款到」，「去提交」置灰，不送审', aiplan('wait'))]
b = [FR('L413-2 款到之后：标签变「款已到」，「去提交」恢复', aiplan('ok')), FR('L413-1 .lite　待款到', aiplan('wait'), True)]
bld('L413-草稿待款到不送审', 'L413 提计划草稿未到款标「待款到」，不送审', '客户帮提计划的 AI 草稿卡。先款后货，只标待款到，不放行也不记应收。第二排右为 .lite 降级。', [a, b])
