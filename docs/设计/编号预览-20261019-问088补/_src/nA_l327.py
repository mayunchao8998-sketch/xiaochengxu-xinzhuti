# -*- coding: utf-8 -*-
from nA_common import *
PLUS = '<span class=snap>%s</span>' % svg('M12 5v14M5 12h14', '#43464A', 22, 2)
CAM = 'M4 8h4l2-3h4l2 3h4v11H4zM12 11a3 3 0 100 6 3 3 0 000-6'
ALB = 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4M9 9h.1'
def base(): return HD() + UM(QQ) + A('三级螺纹 25 现在这样：', C1, SC) + ACTS('')
def sheet():
    r = lambda p, t, c: '<div class=opr>%s%s</div>' % (svg(p, c, 20, 1.9), t)
    return SH('添加', r(CAM, '拍照', '#5C78A8') + r(ALB, '相册', '#5C78A8') + r(IC['doc'][0], '会话文件', '#5C78A8'))
def att():
    return '<div style="position:absolute;left:16px;bottom:124px;display:flex;gap:8px;z-index:3"><span class=chip3><i class=th3></i>单据 1<span class=x3>×</span></span><span class=chip3><i class="th3 b"></i>进货明细.xlsx<span class=x3>×</span></span></div>'
rows = [
 [fr('L327 改前　输入栏只有拍照圆钮，相册和文件要去别的页', base() + IBX()), fr('L327-1 改后　输入栏左侧改为「＋」', base() + IBX(left=PLUS))],
 [fr('L327-2 点「＋」：半屏三入口，拍照、相册、会话文件', base() + IBX(left=PLUS), False, sheet()), fr('L327-3 选好后：附件缩略在输入栏上方，可逐个移除', base() + att() + IBX('这两份对一下<i class=cur></i>', left=PLUS))],
 [fr('L327-1 .lite　「＋」', base() + IBX(left=PLUS), True), fr('L327-2 .lite　三入口', base() + IBX(left=PLUS), True, sheet())],
]
bld('L327-输入栏加号三入口', 'L327 上传三入口（拍照、相册、会话文件）统一在输入栏「＋」', '物采、业务经理的问 AI 页（闻喜库不接 AI，不涉及）。落点：aiask 输入栏。第三排为 .lite 降级。', rows)
