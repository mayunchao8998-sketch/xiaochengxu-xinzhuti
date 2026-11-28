# -*- coding: utf-8 -*-
from nA_common import *
gen.CSS += '''
.sbx{display:flex;align-items:center;gap:8px;height:44px;margin:12px 16px 0;padding:0 16px;border-radius:22px;background:rgba(255,255,255,.6);box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.1);font-size:15px;color:#25272A}
.sbx.ph{color:#80848A}
.lite .sbx{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}
.dgx{position:absolute;left:32px;right:32px;top:300px;padding:24px 16px 16px;border-radius:24px;background:linear-gradient(180deg,rgba(255,255,255,.94),rgba(246,246,248,.9));box-shadow:0 18px 44px rgba(37,39,60,.3);text-align:center;z-index:6}
.dgx b{font-size:17px}.dgx .bs{display:flex;gap:12px;margin-top:16px}.dgx .bs div{flex:1;height:44px;border-radius:22px;display:flex;align-items:center;justify-content:center;background:rgba(70,76,82,.1);font-size:15px}.dgx .bs .x{background:rgba(196,84,72,.2);color:#7A2F28;font-weight:600}
.lite .dgx{background:#FDFBF7}
.sdl{margin-left:auto;display:flex;gap:8px;height:auto;align-self:center;align-items:center;flex-shrink:0}
.sdl div{position:relative;width:auto;height:36px;min-width:56px;padding:0 12px;border-radius:18px;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:600;white-space:nowrap;color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.30),rgba(66,146,150,.15) 52%,rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.38),0 2px 8px rgba(60,66,90,.08)}
.sdl div.rd{color:#7A2F28;background:linear-gradient(158deg,rgba(214,112,98,.28),rgba(196,84,72,.15) 52%,rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(196,84,72,.34),0 2px 8px rgba(60,66,90,.08)}
.sdl div:after{content:'';position:absolute;left:-4px;right:-4px;top:-4px;bottom:-4px}
.lite .sdl div{background:#DCEDEC;box-shadow:inset 0 0 0 1px rgba(24,88,92,.32)}.lite .sdl div.rd{background:#F6E0DC;box-shadow:inset 0 0 0 1px rgba(160,70,60,.3)}
.nm3{text-align:center;margin-top:120px;font-size:15px;color:#5F6368}
'''
ITEMS = [('三级螺纹 25', '今天 09:41', 'box'), ('某某钢构 这周能提哪些货', '今天 08:20', 'plan'), ('盘螺 8 本月出库汇总', '昨天 17:05', 'chart'), ('某某建工 还有几单没开票', '昨天 10:12', 'yen')]
def rowsof(items, first=''):
    return [HROW(q, t, c, first if i == 0 else '') for i, (q, t, c) in enumerate(items)]
def SEGB(a, i): return '<div class=seg>%s</div>' % ''.join('<div class="%s">%s</div>' % ('on' if k == i else '', t) for k, t in enumerate(a))
def hpage(first='', segs=None, i=0, items=None, title='历史记录', search=None, toast=''):
    items = items or ITEMS
    b = THEAD(title)
    if segs: b += SEGB(segs, i)
    if search is not None: b += '<div class="sbx%s">%s%s</div>' % (' ph' if not search else '', svg('M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4', '#5F6368', 18, 2), search or '搜索历史对话')
    b += '<div class=sec3>今天</div>' + LIST(rowsof(items[:2], first)) + '<div class=sec3>昨天</div>' + LIST(rowsof(items[2:]))
    return b + toast
def dlg(t, a, b='删除'):
    return '<div class=sc3></div><div class=dgx><b>%s</b><div class=bs><div>取消</div><div class=x>%s</div></div></div>' % (t, b)
DEL = '<div class="sdl"><div class=rd>删除</div></div>'
ARC = '<div class="sdl"><div>归档</div></div>'
