# -*- coding: utf-8 -*-
from nA_common import *
gen.CSS += '''
.wr{margin:8px 16px 0;padding:8px 16px}
.wr .r{display:flex;align-items:center;gap:12px;min-height:64px;padding:8px 0}
.wr .r+.r{border-top:.5px solid rgba(60,66,72,.12)}
.wr .nm{flex:1;min-width:0;font-size:15px;font-weight:600}
.wr .sbt{font-size:12px;color:#5F6368;margin-top:2px}
.wr .g2x{display:flex;gap:24px;margin-top:4px}
.wr .g2x .k{font-size:11px;color:#5F6368}.wr .g2x .v{font-size:16px;font-weight:700;margin-top:2px;font-variant-numeric:tabular-nums}
.swx{width:52px;height:32px;border-radius:16px;flex-shrink:0;position:relative;background:linear-gradient(158deg,rgba(92,170,172,.5),rgba(66,146,150,.32));box-shadow:inset 0 1px 0 rgba(255,255,255,.6),inset 0 0 0 1px rgba(66,146,150,.5)}
.swx:before{content:'';position:absolute;right:3px;top:3px;width:26px;height:26px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(40,44,48,.25)}
.swx.off{background:rgba(60,66,72,.14);box-shadow:inset 0 0 0 1px rgba(60,66,72,.12)}.swx.off:before{right:auto;left:3px}
.lite .swx{background:#CDE5E4;box-shadow:inset 0 0 0 1px rgba(66,146,150,.6)}.lite .swx.off{background:#E6E7E8}
.add3{margin:16px 16px 0;display:flex;justify-content:center}
.ntc{margin:8px 16px 0;padding:12px 16px}
.ntc .t{font-size:15px;font-weight:600}.ntc .s{font-size:12px;color:#5F6368;margin-top:2px}
.ntc .g2x{display:flex;gap:32px;margin-top:12px}.ntc .g2x .k{font-size:11px;color:#5F6368}.ntc .g2x .v{font-size:20px;font-weight:700;margin-top:4px;font-variant-numeric:tabular-nums}
.ntc .bt{display:flex;gap:8px;margin-top:12px;justify-content:flex-end}
.tg3{display:inline-block;font-size:11px;font-weight:600;padding:4px 8px;border-radius:10px;background:rgba(60,66,72,.1);color:#5F6368}
'''
def row(n, th, left=None, sw=True, old=False, tag=None, btn=None):
    if old:
        mid = '<div class=nm>%s<div class=sbt>这个规格低于 %s 吨告诉我</div></div>' % (n, th)
    else:
        mid = '<div class=nm>%s<div class=g2x><div><div class=k>低于（吨）</div><div class=v>%s</div></div><div><div class=k>剩余（小时）</div><div class=v>%s</div></div></div></div>' % (n, th, left)
    if tag: mid = '<div class=nm>%s<div style="margin-top:4px"><span class=tg3>已结束</span></div></div>' % n
    end = pc(btn, 'cel') if btn else '<span class="swx%s"></span>' % ('' if sw else ' off')
    return '<div class=r>%s%s</div>' % (mid, end)
def page(rs, ex=''):
    return THEAD('个人偏好') + '<div class="wr cg">%s</div><div class=add3>%s</div>' % (''.join(rs), pc('新增规格提醒', 'cel'))
def note(h, extra=''):
    return THEAD('通知') + '<div class="ntc cg"><div class=t>盯库存 盘螺 8 快到期</div><div class=g2x><div><div class=k>剩余（小时）</div><div class=v>%s</div></div><div><div class=k>低于（吨）</div><div class=v>10.000</div></div></div><div class=bt>%s%s</div></div>' % (h, pc('不续'), pc('续盯', 'cel')) + extra
TOAST = '<div class=toastx style="bottom:120px">已续盯</div>'
OLD = page([row('三级螺纹 25', '40.000', old=True), row('盘螺 8', '10.000', old=True)])
NEW = page([row('三级螺纹 25', '40.000', 46), row('盘螺 8', '10.000', 2)])
NEW2 = page([row('三级螺纹 25', '40.000', 46), row('盘螺 8', '10.000', 48)])
END = page([row('三级螺纹 25', '40.000', 46), row('盘螺 8', '10.000', tag=1, btn='重新盯')])
rows = [
 [fr('L330 改前　库存提醒一直盯着，没有时限', OLD), fr('L330-1 改后　每条多「剩余（小时）」，到期自动结束', NEW)],
 [fr('L330-2 到期前 2 小时　站内通知给「续盯」', note('2')), fr('L330-3 点「续盯」：剩余回到 48，提示已续盯', NEW2, False, TOAST)],
 [fr('L330-4 到期未续：标「已结束」，可「重新盯」', END), fr('L330-2 .lite　到期前通知', note('2'), True)],
]
bld('L330-盯库存自动结束可续盯', 'L330 盯库存默认 48 小时自动结束，到期前通知可续盯', '库存提醒的使用岗位。落点：aitrade 设置页的库存提醒行、站内通知。第三排右为 .lite 降级。', rows)
