# -*- coding: utf-8 -*-
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nB_ai import *
NQ = '三级螺纹 32 还剩几吨'
def sent(w, m=''):
    return TOP() + UM(Q) + A1 + UM('盘螺 8 还剩几吨') + A2 + m + UM(NQ) + w + IBX(send='stop')
rows = [
 [fr('L344 改前　上文太长自动压缩时，界面只显示「正在查库存」', sent(WAIT('正在查库存'))),
  fr('L344-1 改后　自动压缩中：「正在整理上文」', sent(WAIT('正在整理上文')))],
 [fr('L344-2 整理完：青瓷分隔线「上文已整理」，接着查库存', sent(WAIT('正在查库存'), mark('上文已整理'))),
  fr('L344-3 查完：回答出在分隔线下方', TOP() + A2 + mark('上文已整理') + UM(NQ) + A('三级螺纹 32 现在这样：', cells3('41.200', '12.500', '28.700'), SCOPE) + acts('plain') + IBX())],
 [fr('L344-1 .lite　整理上文', sent(WAIT('正在整理上文')), True),
  fr('L344-2 .lite　分隔线', sent(WAIT('正在查库存'), mark('上文已整理')), True)],
]
bld('L344-自动压缩提示', 'L344 自动压缩时显示「正在整理上文」', '问 AI 页等待行。分隔线出现在被压缩的上文与本次提问之间。第三排为 .lite 降级。', rows)
