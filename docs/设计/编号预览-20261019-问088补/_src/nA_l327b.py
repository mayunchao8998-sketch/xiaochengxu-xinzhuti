# -*- coding: utf-8 -*-
from nA_common import *
def base(): return HD() + UM(QQ) + A('三级螺纹 25 现在这样：', C1, SC) + ACTS('')
rows = [
 [fr('L327-2 终态　输入栏空：左「＋」、文字区、上一问、麦克风、发送', base() + IBX()),
  fr('L327-2 终态　有字：发送钮亮起', base() + IBX('盘螺 8 还剩几吨<i class=cur></i>'))],
 [fr('L327-2 终态 .lite　输入栏空', base() + IBX(), True),
  fr('L327-2 终态 .lite　有字', base() + IBX('盘螺 8 还剩几吨<i class=cur></i>'), True)],
]
bld('L327-2-输入栏终态', 'L327-2 输入栏终态：「＋」、上一问、麦克风、发送', '问 AI 页输入栏合成终态，其余各图的输入栏照此。第二排为 .lite 降级。', rows)
