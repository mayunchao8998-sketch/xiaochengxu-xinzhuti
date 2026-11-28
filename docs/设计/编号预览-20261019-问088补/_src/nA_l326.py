# -*- coding: utf-8 -*-
from nA_conv import *
def pg(cur, hl=None):
    return TH() + jump(cur, 8) + conv(hl, False) + IBX()
rows = [
 [fr('L326 改前　长对话只能一直往上滑找提问', TH() + conv(None, False) + IBX()), fr('L326-1 改后　顶部多「上一条／下一条」提问跳转，带当前序号', pg(3))],
 [fr('L326-2 改后　点「‹」：跳到上一条提问，该提问描边', pg(2, 2)), fr('L326-3 改后　到第 1 条：「‹」置灰', pg(1, 1))],
 [fr('L326-1 .lite　跳转钮', pg(3), True), fr('L326-2 .lite　跳到上一条', pg(2, 2), True)],
]
bld('L326-按提问上下跳转', 'L326 会话顶部「按我的提问跳转」：上一条／下一条', '历史会话长对话。落点：aiask/hist 会话详情顶部。第三排为 .lite 降级。', rows)
