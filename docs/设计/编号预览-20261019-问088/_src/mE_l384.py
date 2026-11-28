# -*- coding: utf-8 -*-
from mE_common import *
A1 = A('三级螺纹 25 现在这样：', cells3('86.400', '28.000', '58.400'), SCOPE)
A3s = A('三级螺纹 32 可用 28.700 吨', '', SCOPE)
A3 = A('三级螺纹 32 现在这样：', cells3('41.200', '12.500', '28.700'), SCOPE)
def div(): return '<div style="display:flex;align-items:center;gap:12px;margin:16px 16px 0"><i style="flex:1;height:1px;background:rgba(66,146,150,.35)"></i>%s<i style="flex:1;height:1px;background:rgba(66,146,150,.35)"></i></div>' % pc('已压缩 1 条', 'cel')
old = TOP() + UM('盘螺 8 还剩几吨') + A('盘螺 8 可用 26.600 吨', '', SCOPE) + UM('三级螺纹 25 还剩几吨') + A1 + UM('三级螺纹 32 还剩几吨') + A3s + IBX()
new = TOP() + div() + UM('三级螺纹 25 还剩几吨') + A1 + UM('三级螺纹 32 还剩几吨') + A3s + IBX()
def row(q, t): return '<div style="padding:8px 0;border-top:1px solid rgba(0,0,0,.06)"><div style="font-size:14px;color:#25272A;line-height:24px;min-height:44px;display:flex;align-items:center;justify-content:space-between"><span>%s</span><span style="font-size:12px;color:#8A8E93">%s</span></div></div>' % (q, t)
BODY = '<div style="padding:0 16px">%s<div style="margin-top:8px"></div>%s</div>' % (GRID([('被压缩（条）', '1'), ('时间', '09:12')]), row('盘螺 8 还剩几吨', '09:12'))
SHT = SH('已压缩的内容', BODY)
r1 = [FR('改前　长对话，早先的内容占满首屏', old), FR('改后　早先内容收成「已压缩」分隔线，保留最近几条', new)]
r2 = [FR('改后　点分隔线：半屏看被压缩的原问题', new, False, SHT), FR('改后 .lite　半屏', new, True, SHT)]
build('L384-已压缩分隔线', 'L384 压缩后留分隔线，点开看底稿', '分隔线上的数字写在胶囊里，半屏用数格。第二排右为 .lite 降级。', [r1, r2])
