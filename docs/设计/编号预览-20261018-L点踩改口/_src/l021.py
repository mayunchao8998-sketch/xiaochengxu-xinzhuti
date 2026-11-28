# -*- coding: utf-8 -*-
from lcommon import *
OLD = cells3('86.400', '28.000', '58.400')
NEW = cells3('84.600', '28.000', '56.600')
def one(lite, state):
    old = '<div class=old2>%s</div>' % A('三级螺纹 25 现在这样：', OLD, SCOPE + '<span class=fx>已改正</span>')
    if state == 'drawer':
        return TOP() + UM(Q) + A('三级螺纹 25 现在这样：', OLD, SCOPE) + acts('down')
    if state == 'before_done':
        return TOP() + UM(Q) + A('三级螺纹 25 现在这样：', OLD, SCOPE) + acts('old')
    return TOP() + UM(Q) + old + UM('正确值 84.600 吨') + A('按你给的 84.600 吨重算：', NEW, SCOPE) + acts('new')
def frames(lite):
    f1 = FR('改前　抽屉：只有原因', one(lite, 'drawer'), lite, drawer([0]))
    f2 = FR('改后　抽屉：多一行可选「正确值（吨）」', one(lite, 'drawer'), lite, drawer([0], '84.600'))
    f3 = FR('改前　提交后：只记下，数还是错的', one(lite, 'before_done'), lite)
    f4 = FR('改后　提交后：立刻用正确值重答，原回答标已改正', one(lite, 'after'), lite)
    return [f1, f2], [f3, f4]
a, b = frames(False); c, d = frames(True)
gen.OUT = OUT
SHEET('L021-被纠正就改口', 'L021 被纠正就改口：填正确值，AI 立刻重答', '左改前、右改后；第三排为 .lite 降级。落在：点踩抽屉多一行输入；重答出现在回答流里。', [a, b, d], 2, OUT, h=3 * 890 + 130)
print('L021 done')
