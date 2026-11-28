# -*- coding: utf-8 -*-
from mE_common import *
gen.CSS += '''
.qb .hd{padding:0}
.qb .st{align-self:center;line-height:20px;margin:0 4px 0 0;position:static;top:auto}
.qb .hd .gr3>div{padding:0!important}.qb .hd .gr3 .k,.qb .hd .gr3 .v{margin-left:0;padding-left:0;text-align:left}
.qb .it .pc{position:relative;flex-shrink:0}.qb .it .pc:after{content:'';position:absolute;left:-8px;right:-8px;top:-7px;bottom:-7px}
'''
def QB(items, busy=None, n=None):
    n = len(items) if n is None else n
    rows = ''
    for i, t in enumerate(items):
        if busy == i: rows += '<div class=it><span class=t>%s</span><span class=st>发送中</span>%s</div>' % (t, pc('取回', 'dim'))
        else: rows += '<div class=it><span class=t>%s</span>%s</div>' % (t, pc('取回'))
    return '<div class="qb gl"><div class=hd>%s</div>%s</div>' % (GRID([('排队（条）', str(n))]), rows)
Q1 = '三级螺纹 25 还剩几吨'
def pg(kind):
    b = TOP() + UM(Q1)
    if kind == 'old': return b + WAIT('正在查库存…') + IBX(send='stop', dis=True)
    if kind == 'q2': return b + WAIT('正在查库存…') + QB(['再看三级螺纹 32', '盘螺 8 呢']) + IBX(send='stop')
    if kind == 'sending':
        b = TOP() + UM(Q1) + A('三级螺纹 25 现在这样：', cells3('86.400', '28.000', '58.400'), SCOPE) + UM('再看三级螺纹 32') + WAIT('正在查库存…')
        return b + QB(['再看三级螺纹 32', '盘螺 8 呢'], busy=0) + IBX(send='stop')
    if kind == 'back':
        return b + WAIT('正在查库存…') + QB(['盘螺 8 呢']) + IBX('再看三级螺纹 32', send='stop')
r1 = [FR('改前　回答中输入栏锁住', pg('old')), FR('改后　回答中可继续输，输入栏上方显示排队数', pg('q2'))]
r2 = [FR('改后　轮到第 1 条：发送中，取回置灰防重复提交', pg('sending')), FR('改后　点取回：文字回到输入框，排队数减一', pg('back'))]
r3 = [FR('改后 .lite　排队条', pg('q2'), True), FR('改后 .lite　发送中', pg('sending'), True)]
build('L377-回答中排队', 'L377 回答中继续输入，新问题排队', '业务经理、物采的问 AI 页。三态：排队中、发送中、已取回。第三排 .lite 降级。', [r1, r2, r3])
