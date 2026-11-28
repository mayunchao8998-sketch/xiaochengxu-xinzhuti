# -*- coding: utf-8 -*-
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nB_ai import *
RAIL = 'border-left:3px solid rgba(66,146,150,.65);margin:0 0 0 8px;padding:0 0 0 4px'
def rnd(inner, on=True):
    return '<div style="%s;border-radius:4px">%s</div>' % (RAIL if on else '', inner)
def cv(hl=0):
    # hl 1：本轮（问句＋答）青瓷竖线；2：追问胶囊发的问，不成轮
    first = rnd(UM(Q) + A1, hl == 1)
    return TOP() + first + UM('盘螺 8 还剩几吨') + A2
M_ROUND = SH('回退到这一轮', opr('恢复到这一轮开头', True, '同一轮') + opr('压缩此轮之前') + opr('压缩此轮之后') + opr('算了'))
M_NONE = SH('这条不是一轮的开头', opr('复制', True))
def ck(): return '<span class=pl2>检查点</span>'
rows = [
 [fr('L386 改前　长按答案或问句，菜单都写「回退到这条」，分不清回到哪', cv() + IBX(), False, SH('回退到这条', opr('恢复到这条', True) + opr('压缩此轮之前') + opr('压缩此轮之后') + opr('算了'))),
  fr('L386-1 改后　长按某一轮：整轮青瓷竖线圈起，菜单标「同一轮」', cv(1) + IBX(), False, M_ROUND)],
 [fr('L386-2 点追问胶囊发出的问句（没有「以此提问开始」）：不是检查点，长按菜单只留「复制」', TOP() + UM(Q) + A1 + UM('待出库明细') + A('三级螺纹 25 待出 28.000 吨，其中 JH-1012-03 为 20.000 吨。', '', SCOPE) + IBX(), False, M_NONE),
  fr('L386-3 点「恢复到这一轮开头」：本轮之后收起', TOP() + rnd(UM(Q) + A1) + mark('已恢复到这一轮') + '<div style="margin:16px 16px 0">%s</div>' % GRID([('移除后续（条）', '2')]) + IBX())],
 [fr('L386-1 .lite　菜单', cv(1) + IBX(), True, M_ROUND),
  fr('L386-2 .lite　非检查点', TOP() + UM(Q) + A1 + UM('待出库明细') + A('三级螺纹 25 待出 28.000 吨，其中 JH-1012-03 为 20.000 吨。', '', SCOPE) + IBX(), True, M_NONE)],
]
bld('L386-检查点只认一轮开头', 'L386 只有「以此提问开始一轮」才算检查点', '问 AI 页长按菜单，沿用 L383 的回退菜单。第三排为 .lite 降级。', rows)
