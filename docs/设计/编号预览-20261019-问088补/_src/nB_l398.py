# -*- coding: utf-8 -*-
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nB_ai import *
DR = '三级螺纹 32 还剩几吨，另外盘螺 8 的待出明细'
def pop():
    return '<div style="position:absolute;left:32px;bottom:150px;padding:6px;border-radius:16px;background:rgba(255,255,255,.82);box-shadow:0 8px 24px rgba(40,50,60,.18),inset 0 0 0 1px rgba(255,255,255,.9);display:flex;gap:4px">%s%s</div>' % (pc('暂存', 'cel'), pc('全选'))
def stash(n):
    return '<div style="display:flex;justify-content:flex-end;margin:12px 16px 0">%s</div>' % pc('暂存 %d' % n)
def srow(t, tm):
    return '<div class="opr"><span style="flex:1;min-width:0">%s<br><span style="font-size:12px;color:#8A8F96">%s</span></span><span style="display:flex;gap:8px">%s%s</span></div>' % (t, tm, pc('恢复', 'cel'), pc('删除'))
SHT = SH('暂存的输入', srow(DR, '今天 11:42') + srow('盘螺 8 还剩几吨', '今天 10:16'))
rows = [
 [fr('L398 改前　长按输入框：只有系统的选字菜单', conv() + IBX(text=DR, multi=True)),
  fr('L398-1 改后　长按输入框：弹出「暂存」', conv() + IBX(text=DR, multi=True), False, pop())],
 [fr('L398-2 点暂存：输入框清空，右上出「暂存 2」（此前已有 1 条）', conv() + stash(2) + IBX()),
  fr('L398-3 点「暂存 2」：半屏列出暂存，可恢复或删除', conv() + stash(2) + IBX(), False, SHT)],
 [fr('L398-1 .lite　长按', conv() + IBX(text=DR, multi=True), True, pop()),
  fr('L398-3 .lite　暂存列表', conv() + stash(2) + IBX(), True, SHT)],
]
bld('L398-输入长按暂存', 'L398 输入框长按暂存，稍后恢复', '问 AI 页输入栏。暂存只存在本机，与 L354 的清空入口同一份。第三排为 .lite 降级。', rows)
