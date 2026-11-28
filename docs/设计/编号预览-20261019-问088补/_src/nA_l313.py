# -*- coding: utf-8 -*-
from nA_conv import *
def menu():
    return SH('这条提问', '<div class="opr on">%s回到这里</div><div class=opr>%s复制</div>' % (svg('M9 14l-5-5 5-5M4 9h10a6 6 0 010 12h-3', '#1F5A5C', 20, 2), svg(IC['doc'][0], '#5C78A8', 20)))
def before(): return TH() + U(QQ) + A('三级螺纹 25 现在这样：', C1, SC) + U('盘螺 8 呢') + A('盘螺 8 现在这样：', C2, SC) + IBX()
def after(txt=True):
    b = TH() + U(QQ) + A('三级螺纹 25 现在这样：', C1, SC) + '<div class=dv3><i></i><span>回到这里</span><i></i></div>'
    return b + IBX('盘螺 8 呢<i class=cur></i>', send='arrow')
rows = [
 [fr('L313 改前　历史对话里长按提问没有反应，想从某条重来只能重新打字', before()), fr('L313-1 改后　长按某条提问：半屏出「回到这里」', before(), False, menu())],
 [fr('L313-2 改后　点「回到这里」：这条之后的内容收起，原提问回到输入栏', after()), fr('L313-2 .lite　回到这里', after(), True)],
]
bld('L313-回到某条提问', 'L313 回退到某条后，原提问放回输入框', '业务经理的历史会话页。落点：aiask/hist 会话详情。第二排右为 .lite 降级。', rows)
