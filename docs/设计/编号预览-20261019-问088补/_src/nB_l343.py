# -*- coding: utf-8 -*-
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nB_ai import *
def hl(q): return '<div class=um style="box-shadow:0 0 0 2px rgba(66,146,150,.45)">%s</div>' % q
def cv(): return TOP() + UM(Q) + A1 + hl('盘螺 8 还剩几吨') + A2 + UM('三级螺纹 32 还剩几吨')
MENU = SH('回退到这条', opr('恢复到这条') + opr('压缩此轮之前', True) + opr('压缩此轮之后') + opr('算了'))
def fld(t=None):
    return '<div class="tx3%s" style="margin:0 0 12px;border-radius:16px;background:rgba(255,255,255,.7);box-shadow:inset 0 0 0 1px rgba(255,255,255,.8);padding:12px 16px;height:auto">%s</div>' % ('' if t else ' phx', t or '重点保留什么')
def btns(on):
    return '<div style="display:flex;gap:12px">%s%s</div>' % (pc('取消'), pc('压缩', 'cel' if on else ''))
S1 = SH('压缩此轮之前', fld() + btns(False))
S2 = SH('压缩此轮之前', fld('某某钢构的提货安排，JH-1012-03') + btns(True))
DONE2 = TOP() + mark('此轮之前已压缩') + '<div style="margin:16px 16px 0">%s</div>' % GRID([('压缩前（条）', '2'), ('压缩后（条）', '1')]) + UM('盘螺 8 还剩几吨') + A2 + UM('三级螺纹 32 还剩几吨') + IBX()
rows = [
 [fr('L343 改前　点「压缩此轮之前」直接压，不能说保留什么', cv() + IBX(), False, MENU),
  fr('L343-1 改后　点后弹出半屏：一行输入「重点保留什么」，可留空', cv() + IBX(), False, S1)],
 [fr('L343-2 填了重点：压缩钮亮起', cv() + IBX(), False, S2),
  fr('L343-3 压缩完成：旧条数收成一条摘要，重点原样保留', DONE2)],
 [fr('L343-1 .lite　半屏', cv() + IBX(), True, S1),
  fr('L343-2 .lite　已填写', cv() + IBX(), True, S2)],
]
bld('L343-压缩前补重点', 'L343 压缩前可补一句重点保留什么', '问 AI 页，长按条目的回退菜单里「压缩此轮之前／之后」。留空即照旧压缩。第三排为 .lite 降级。', rows)
