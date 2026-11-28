# -*- coding: utf-8 -*-
from mD_common import *
Q1 = '三级螺纹 25 还剩几吨'
def ans(): return TOP() + UM(Q1) + A('三级螺纹 25 现在这样：', cells3('86.400', '28.000', '58.400'), SCOPE)
SHR = '<span class=pl2>分享</span>'
def f1(l): return ans() + ACTS() + INB(), ''
def f2(l): return ans() + ACTS(SHR) + INB(), ''
def snap(n, new, state):
    cols = [('消息（条）', n), ('分享后新增（条）', new, 'chg' if new else ''), ('快照时间', '10-19 14:20')]
    btns = {'a': '<div class=btns><span class="gb">撤回分享</span><span class="kb f">复制链接</span></div>',
            'b': '<div class=btns><span class="gb">撤回分享</span><span class="kb f">更新分享（新增 %d 条）</span></div>' % new,
            'c': '<div class=btns><span class="kb f">重新分享</span></div>'}[state]
    st = {'a': '已分享快照', 'b': '已分享快照', 'c': '已撤回'}[state]
    return '<div style="padding:4px 16px 0"><div style="font-size:15px;font-weight:600;margin-bottom:8px">%s</div>%s</div>%s' % (st, NG(cols), btns)
def f3(l): return ans() + ACTS(SHR) + INB() + DR('分享 AI 结论卡', snap(2, 0, 'a')), ''
def f4(l): return ans() + ACTS(SHR) + INB() + DR('分享 AI 结论卡', snap(5, 3, 'b')), ''
def f5(l): return ans() + ACTS(SHR) + INB() + DR('分享 AI 结论卡', snap(5, 3, 'c')), ''
def mk(lab, f, lite=False):
    h, e = f(lite); return FR(lab, h, lite, e)
rows = [
 [mk('改前　动作行没有分享', f1), mk('改后　动作行多一个「分享」', f2)],
 [mk('改后　刚分享　快照 2 条消息', f3), mk('改后　分享后又来 3 条　显示新增，须点更新才公开', f4)],
 [mk('改后　撤回后', f5), mk('改后 .lite 降级　新增 3 条', f4, True)],
]
SH('L359-分享快照', 'L359 分享按快照做：新增消息不自动公开，「更新分享」显示新增 N 条，可随时撤回',
   '左改前、右改后；第二排为刚分享与有新增，第三排为撤回后与 .lite 降级。落在：业务经理、领导，分享 AI 结论卡。', rows)
