# -*- coding: utf-8 -*-
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nB_ai import *
Q2 = Q
def sent(wait, stop=True):
    return HD() + UM(Q2) + wait + IBX(send='stop')
def w2(t, retry=False):
    return '<div class=wt><span class=dts><i></i><i></i><i></i></span><span class=tx>%s</span>%s%s</div>' % (t, pc('停止'), pc('重试', 'cel') if retry else '')
rows = [
 [fr('L337 改前　等了 20 秒仍是「正在整理结果」', sent(w2('正在整理结果'))), fr('L337-1 改后　20 秒无数据：「仍在等待回复」＋停止＋重试', sent(w2('仍在等待回复', True)))],
 [fr('L337-2 点重试：回到等待，计时重来', sent(w2('正在整理结果'))), fr('L337-3 40 秒仍无数据：保持同一行，不再换文案', sent(w2('仍在等待回复', True)))],
 [fr('L337-1 .lite　20 秒态', sent(w2('正在整理结果')), True), fr('L337-1 .lite　改后', sent(w2('仍在等待回复', True)), True)],
]
bld('L337-二十秒等待态', 'L337 20 秒无数据换成「仍在等待回复」，加停止与重试', '问 AI 页发送后的等待行。第三排为 .lite 降级。', rows)
