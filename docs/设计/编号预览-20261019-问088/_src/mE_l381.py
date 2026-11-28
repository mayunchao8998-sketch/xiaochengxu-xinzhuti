# -*- coding: utf-8 -*-
from mE_common import *
Q25 = '三级螺纹 25 还剩几吨'
Q32 = '三级螺纹 32 还剩几吨'
A32 = A('三级螺纹 32 现在这样：', cells3('41.200', '12.500', '28.700'), SCOPE)
def edt(q):
    return '<div class=gl style="margin:16px 16px 0 56px;padding:12px 16px"><div style="font-size:15px;line-height:24px;color:#25272A;min-height:48px">%s<i style="display:inline-block;width:1.5px;height:18px;background:#1F5A5C;vertical-align:middle;margin-left:2px"></i></div><div style="display:flex;justify-content:flex-end;gap:12px;margin-top:8px">%s%s</div></div>' % (q, pc('取消'), pc('重问', 'cel'))
def brw(c, t): return '<div style="display:flex;justify-content:flex-end;margin:8px 16px 0">%s</div>' % BR(c, t)
H = HDR('历史记录')
old = H + UM(Q25) + ANS + IBX()
edit = H + edt(Q32) + ANS + IBX()
b2 = H + UM(Q32) + brw(2, 2) + A32 + IBX()
b1 = H + UM(Q25) + brw(1, 2) + ANS + IBX()
r1 = [FR('改前　历史会话里自己的问题点不动', old), FR('改后　点自己的问题进编辑态：取消／重问', edit)]
r2 = [FR('改后　重问后：生成新分支 2，原回答保留', b2), FR('改后　切回分支 1：原回答还在', b1)]
r3 = [FR('改后 .lite　编辑态', edit, True), FR('改后 .lite　重问后', b2, True)]
build('L381-改问生成分支', 'L381 改问不覆盖，生成新分支', '历史会话内。分支切换用数格（当前分支、共）。第三排 .lite 降级。', [r1, r2, r3])
