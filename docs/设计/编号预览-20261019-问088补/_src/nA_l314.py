# -*- coding: utf-8 -*-
from nA_hist import *
def arch_empty(): return THEAD('历史记录') + SEGB(['对话', '寄存货', '已归档'], 2) + '<div class=nm3>没有已归档的对话</div>'
def archived(first=''):
    its = [('盘螺 8 本月出库汇总', '归档于 10-17', 'chart'), ('某某建工 还有几单没开票', '归档于 10-12', 'yen')]
    return THEAD('历史记录') + SEGB(['对话', '寄存货', '已归档'], 2) + '<div class=sec3>已归档</div>' + LIST(rowsof(its, first))
rows = [
 [fr('L314 改前　左滑只有「删除」，一划就能删', hpage(DEL)), fr('L314 改前　点「删除」：直接问删不删', hpage(DEL), False, dlg('删除这条对话', '', '删除'))],
 [fr('L314-1 改后　左滑出「归档」，不再直接出现「删除」', hpage(ARC, ['对话', '寄存货', '已归档'], 0)), fr('L314-2 改后　点「归档」：对话移走，提示已归档', hpage('', ['对话', '寄存货', '已归档'], 0, ITEMS[1:]) + '<div class=toastx>已归档 1 条</div>')],
 [fr('L314-3 改后　「已归档」页签：这里左滑才有「删除」', archived(DEL)), fr('L314-4 改后　在已归档里点「删除」：二次确认', archived(DEL), False, dlg('删除这条对话', '', '删除'))],
 [fr('L314-1 .lite　左滑「归档」', hpage(ARC, ['对话', '寄存货', '已归档'], 0), True), fr('L314-3 .lite　已归档里的「删除」', archived(DEL), True)],
]
bld('L314-先归档再删除', 'L314 删除历史会话要先「归档」，归档后才能删除', '全岗位的历史记录页。落点：aiask/hist。第四排为 .lite 降级。', rows)
