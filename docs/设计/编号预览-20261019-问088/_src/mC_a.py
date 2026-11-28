# -*- coding: utf-8 -*-
from mC_common import *
OLDQ = '<div class=cqo>今天还能问 3 次</div>'
ANS = A('三级螺纹 25 现在这样：', cells3('86.400', '28.000', '58.400'), SCOPE)
def base(extra_top='', tail='', mid=None, role='业务经理', quick=True):
    return TOP() + extra_top + UM(Q) + ANS + ibx(mid, role, quick) + tail

def f322(lite):
    a = FR('改前　剩 3 次：顶部整句提示条', base(OLDQ), lite)
    tg = '<div class=ctg><div class=k>今日剩余（次）</div><div class=v>3</div></div>'
    b = FR('改后　回答返回剩余次数：输入区旁小标，顶部条撤掉', base(tail=tg), lite)
    return [a, b]
def f323(lite):
    a = FR('改前　只有「暂不可用」', TOP() + UM(Q) + ibx(None, quick=False).replace('发消息或按住说话…', '暂不可用'), lite)
    lim = msg_card('混元服务限流', cellsK(('本次扣减（次）', '0'), ('今日剩余（次）', '18')) + '<div style="margin-top:12px"><span class=cpl>重试</span></div>')
    b = FR('改后-1　混元限流：不扣次数，可重试', TOP() + UM(Q) + lim + ibx(None, quick=False), lite)
    return [a, b]
def used(role, used_, cap_):
    return '<div class=cam><div class=tt>今日次数已用完</div>%s</div>' % cellsK(('今日已用（次）', str(used_)), ('今日上限（次）', str(cap_)), ('恢复时刻', '明早 0:00'))
def f338(lite):
    a = FR('改前　客户：整句提示条', TOP() + UM(Q) + '<div class=cqo>今天的次数用完了，明天 0 点自动恢复。下面几个常用问题仍然可以点。</div>' + ibx(None, '客户'), lite)
    b = FR('改后　客户 3 次：数格带恢复时刻', TOP() + UM(Q) + used('客户', 3, 3) + ibx(None, '客户'), lite)
    c = FR('改后　业务经理 20 次：同款数格', TOP() + UM(Q) + used('业务经理', 20, 20) + ibx(None, '业务经理'), lite)
    return [a, b], [c]
r1 = f322(False); r1l = f322(True)
r2 = f323(False); r2l = f323(True)
r3, r3b = f338(False); l3, l3b = f338(True)
save('L322-剩余次数小标', 'L322 回答返回剩余次数，额度将尽时输入区旁出小标', '左改前、右改后；第二排为 .lite 降级。', [r1, r1l])
save('L323-限流与额度用完', 'L323 区分混元服务限流与本人额度用完', '左改前、右改后；第二排为 .lite 降级。额度用完态见 L338。', [r2, r2l])
save('L338-额度重置时刻', 'L338 额度提示带重置时刻', '第一排改前｜改后客户（3 次）；第二排业务经理（20 次）｜.lite 降级。', [r3, r3b + [l3[1]]])
