# -*- coding: utf-8 -*-
from lcommon import *
def base(acts_state, lite):
    return TOP() + UM(Q) + A('三级螺纹 25 现在这样：', cells3('86.400', '28.000', '58.400'), SCOPE) + acts(acts_state)
def frames(lite):
    drw = drawer([0, 2])
    f1 = FR('改前　抽屉（照旧）', base('down', lite), lite, drw)
    f2 = FR('改后　抽屉（照旧，结构不加步骤）', base('down', lite), lite, drw)
    f3 = FR('改前　提交后：回答下方灰字「已记下」', base('old', lite), lite)
    f4 = FR('改后　提交后：状态胶囊「已进评测」', base('new', lite), lite)
    return [f1, f2], [f3, f4]
a, b = frames(False); c, d = frames(True)
gen.OUT = OUT
SHEET('L005-点踩原因进评测', 'L005 点踩选原因，自动变成评测题', '左改前、右改后；第三排为 .lite 降级。落在：问 AI 回答下方动作行右端（点踩抽屉结构不变，只换提交后的状态）。', [a, b, d], 2, OUT, h=3 * 890 + 130)
print('L005 done')
