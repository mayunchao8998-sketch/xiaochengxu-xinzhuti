# -*- coding: utf-8 -*-
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nB_ai import *
DR = '三级螺纹 32 还剩几吨'
USED = '今天的次数用完了，明天 0 点自动恢复。'
rows = [
 [fr('L339 改前　次数用完：输入框锁住，刚打的问题没了', conv() + tip(USED, True) + IBX(dis=True, send='dim')),
  fr('L339-1 改后　次数用完：锁住，但草稿原样留在框里', conv() + tip(USED, True) + IBX(text=DR, dis=True, send='dim'))],
 [fr('L339-2 次数重置后：草稿还在，发送钮亮起，一点就发', conv() + IBX(text=DR)),
  fr('L339-3 点发送：草稿作为本轮提问发出', conv() + UM(DR) + WAIT('正在查库存') + IBX(send='stop'))],
 [fr('L339-1 .lite　锁住且留草稿', conv() + tip(USED, True) + IBX(text=DR, dis=True, send='dim'), True),
  fr('L339-2 .lite　重置后', conv() + IBX(text=DR), True)],
]
bld('L339-额度用完留草稿', 'L339 次数用完不丢输入草稿，重置后一键发', '问 AI 页。草稿只在本页内存里留着，次数提示沿用现有文案。第三排为 .lite 降级。', rows)
