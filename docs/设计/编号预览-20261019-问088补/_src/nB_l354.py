# -*- coding: utf-8 -*-
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nB_ai import *
_src = io_text = open(OLD + '/mF_mine.py', encoding='utf-8').read().split('def sheet396')[0]
exec(compile(_src, 'mF_mine_head', 'exec'))
def fr(lab, body, lite=False, ex=''): return FR(lab, body, lite, ex)
def broom(): return svg('M14 4l6 6M12 8l4 4-8 8H4v-4zM8 16l2 2', '#43464A', 18, 1.9)
def mine2(new=True):
    s = mine()
    row = '<div class="setr gl">清理本机缓存<span>›</span></div>'
    return s + row if new else s
def sheet(done=False):
    c = GRID([('对话草稿（条）', '0' if done else '1'), ('暂存输入（条）', '0' if done else '2')])
    body = '<div class="cg big" style="margin:0 0 12px">%s</div><div style="display:flex;gap:12px">%s%s</div>' % (c, pc('取消'), pc('清空', 'cel'))
    return SH('清理本机缓存', body)
TST = '<div class=toastx>已清空</div>'
rows = [
 [fr('L354 改前　我的页：没有清理本机缓存的入口', mine2(False)), fr('L354-1 改后　设置下方多一行「清理本机缓存」', mine2(True))],
 [fr('L354-2 点开：本机草稿与暂存各几条，一键清空', mine2(True), False, sheet()), fr('L354-3 点清空：半屏收起，提示「已清空」', mine2(True) + TST)],
 [fr('L354-2 .lite　半屏', mine2(True), True, sheet()), fr('L354-3 .lite　清空后', mine2(True) + TST, True)],
]
bld('L354-清理本机缓存', 'L354 本机只存草稿，我的页可一键清空', '落点：我的页（pages/mine）。清空只动本机的问 AI 草稿与暂存（L339、L355、L398），不碰服务端记录。第三排为 .lite 降级。', rows)
