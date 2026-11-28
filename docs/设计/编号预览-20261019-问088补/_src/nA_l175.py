# -*- coding: utf-8 -*-
from nA_hist import *
NORM = [('三级螺纹 25 还剩几吨', '今天 09:41', 'box'), ('盘螺 8 本月出库汇总', '昨天 17:05', 'chart'), ('三级螺纹 32 这周能提多少', '10-17 15:20', 'plan')]
CONS = [('某某钢构 寄存的三级螺纹 25', '今天 10:05', 'box'), ('寄存货 本月出入汇总', '10-16 11:30', 'list')]
def page(res, sg, kw, empty=False):
    b = THEAD('历史记录') + SEGB(['对话', '寄存货', '已归档'], sg) + '<div class=sbx>%s%s<i class=cur></i></div>' % (svg('M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4', '#5F6368', 18, 2), kw)
    if empty: return b + '<div class=nm3>没有找到相关对话</div>'
    return b + '<div class=sec3>找到</div>' + LIST(rowsof(res))
def old(): return THEAD('历史记录') + '<div class=sec3>今天</div>' + LIST(rowsof(ITEMS[:2])) + '<div class=sec3>昨天</div>' + LIST(rowsof(ITEMS[2:]))
rows = [
 [fr('L175 改前　历史记录页没有搜索，只能一条条翻', old()), fr('L175-1 改后　顶部多搜索框和「对话｜寄存货｜已归档」页签', THEAD('历史记录') + SEGB(['对话', '寄存货', '已归档'], 0) + '<div class=sbx>%s<span style="color:#9AA0A6">搜索历史对话</span></div><div class=sec3>今天</div>' % svg('M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4', '#5F6368', 18, 2) + LIST(rowsof(NORM[:2])) + '<div class=sec3>昨天</div>' + LIST(rowsof(NORM[2:])))],
 [fr('L175-2 改后　在「对话」页签搜「螺纹」：只在非寄存货的对话里找', page([NORM[0], NORM[2]], 0, '螺纹')), fr('L175-3 改后　切到「寄存货」搜「螺纹」：只在寄存货分区里找', page([CONS[0]], 1, '螺纹'))],
 [fr('L175-4 改后　寄存货分区搜「盘螺」：分区里没有，不拿别区的凑', page([], 1, '盘螺', True)), fr('L175-2 .lite　搜索结果', page([NORM[0], NORM[2]], 0, '螺纹'), True)],
]
bld('L175-历史搜索按分区隔离', 'L175 历史会话搜索按分区隔离：寄存货只搜寄存货，其余只搜非寄存货', '业务经理、库管的历史记录页。落点：aiask/hist。第三排右为 .lite 降级。', rows)
