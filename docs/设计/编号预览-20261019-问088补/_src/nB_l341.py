# -*- coding: utf-8 -*-
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nB_ai import *
rows = [
 [fr('L341 改前　输入框只有拍单据和发送', conv() + IBX()),
  fr('L341-1 改后　输入框空时多一枚「上一问」钮', conv() + IBX(mid=upbtn()))],
 [fr('L341-2 点一次：回填最近一问，发送钮亮起', conv() + IBX(text='盘螺 8 还剩几吨', mid=upbtn())),
  fr('L341-3 再点一次：换成更早一问', conv() + IBX(text=Q, mid=upbtn()))],
 [fr('L341-1 .lite　空输入', conv() + IBX(mid=upbtn()), True),
  fr('L341-2 .lite　回填后', conv() + IBX(text='盘螺 8 还剩几吨', mid=upbtn()), True)],
]
bld('L341-上一问回填', 'L341 输入框「上一问」钮回填最近提问', '问 AI 页输入栏，钮在文字区右侧、发送钮左侧。第三排为 .lite 降级。', rows)
