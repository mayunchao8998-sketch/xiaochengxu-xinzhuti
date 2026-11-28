# -*- coding: utf-8 -*-
from mF_common import *
def fr(lab, body, lite=False, ex=''): return FR(lab, body, lite, ex)
def rows_today(swipe=None, who=None):
    """历史行：swipe=None 无滑出；给 HTML 则第一行滑出操作"""
    items = [('三级螺纹 25', '今天 09:41', 'box'), ('某某钢构 这周能提哪些货', '今天 08:20', 'plan'), ('盘螺 8 本月出库汇总', '昨天 17:05', 'chart'), ('某某建工 还有几单没开票', '昨天 10:12', 'yen')]
    out = []
    for i, (q, t, c) in enumerate(items):
        ex = ''
        if i == 0 and swipe: ex = swipe
        out.append(HROW(q, t + ('　来自 ' + who if who else ''), c, ex))
    return out
def hist(swipe=None, tabs=None, who=None, title='历史记录'):
    b = THEAD(title)
    if tabs is not None:
        b += '<div class=seg>%s</div>' % ''.join('<div class="%s">%s</div>' % ('on' if i == tabs else '', t) for i, t in enumerate(['我的对话', '共享给我的']))
    b += '<div class=sec3>今天</div>' + LIST(rows_today(swipe, who)[:2]) + '<div class=sec3>昨天</div>' + LIST(rows_today(None, who)[2:])
    return b
gen.CSS += '''
.sdl{margin-left:auto;display:flex;gap:8px;height:auto;align-self:center;align-items:center;flex-shrink:0}
.sdl div{position:relative;width:auto;height:36px;min-width:56px;padding:0 12px;border-radius:18px;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:600;white-space:nowrap;color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.30),rgba(66,146,150,.15) 52%,rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.38),0 2px 8px rgba(60,66,90,.08)}
.sdl div.rd{color:#7A2F28;background:linear-gradient(158deg,rgba(214,112,98,.28),rgba(196,84,72,.15) 52%,rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(196,84,72,.34),0 2px 8px rgba(60,66,90,.08)}
.sdl div:after{content:'';position:absolute;left:-4px;right:-4px;top:-4px;bottom:-4px}
.lite .sdl div{background:#DCEDEC;box-shadow:inset 0 0 0 1px rgba(24,88,92,.32)}.lite .sdl div.rd{background:#F6E0DC;box-shadow:inset 0 0 0 1px rgba(160,70,60,.3)}
'''
DEL = '<div class="sdl"><div class=rd>删除</div></div>'
EXP = '<div class="sdl"><div>导出</div><div class=rd>删除</div></div>'
SHR = '<div class="sdl"><div>分享</div><div class=rd>删除</div></div>'
EXSH = '<div class="sdl"><div>导出</div><div>分享</div><div class=rd>删除</div></div>'
def sw(x): return x

# ---- L387 导出整段对话 ----
def sheet387():
    g = GRID([('消息（条）', '12'), ('字数（字）', '860')])
    o = '<div class=opr>%s复制文本</div><div class=opr>%s存为文本文件</div>' % (svg(IC['doc'][0], '#5C78A8', 20), svg(IC['dl'][0], '#5C78A8', 20))
    return SH('导出整段对话', g + o)
def b387(sw_=None, toast=False):
    return hist(sw_) + ('<div class=toastx>已复制到剪贴板</div>' if toast else '')
rows = [
 [fr('L387 改前　左滑只有「删除」', b387(DEL)), fr('L387-1 改后　左滑多一格「导出」', b387(EXP))],
 [fr('L387-2 点「导出」：整段对话，复制或存文件', b387(EXP), False, sheet387()), fr('L387-3 点「复制文本」后：提示已复制', b387(None, True))],
 [fr('L387-1 .lite　滑出「导出」', b387(EXP), True), fr('L387-2 .lite　导出半屏', b387(EXP), True, sheet387())],
]
build('L387-历史会话导出', 'L387 历史会话支持「导出整段对话」为文本', '业务经理、领导的历史记录页（客户岗仍按留痕处理）。第三排为 .lite 降级。', rows)

# ---- L388 分享给同事、共享给我的 ----
def sheet388(sel=0, perm=0):
    ppl = [('FAKE_马总', '公司领导'), ('FAKE_周经理', '业务经理')]
    rs = ''.join('<div class="opr%s"><span class="rad%s"></span>%s<span class=tg2>%s</span></div>' % (' on' if i == sel else '', ' on' if i == sel else '', n, r) for i, (n, r) in enumerate(ppl))
    pm = '<div class=seg style="margin:12px 0 0">%s</div>' % ''.join('<div class="%s">%s</div>' % ('on' if i == perm else '', t) for i, t in enumerate(['仅看', '可编辑']))
    return SH('分享给同事', rs + pm + '<div class=sb2 style="margin-top:16px;height:46px;border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600;color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 0 0 1px rgba(66,146,150,.42),0 8px 18px rgba(48,120,124,.22)">分享</div>')
def shared_rows():
    tag = lambda t: '<span class=tag3 style="margin-left:auto">%s</span>' % t
    its = [('盘螺 8 本月出库汇总', '今天 10:30　来自 FAKE_周经理', 'chart', '可编辑'), ('某某建工 还有几单没开票', '昨天 16:48　来自 FAKE_周经理', 'yen', '仅看')]
    return [HROW(q, t, c, tag(p)) for q, t, c, p in its]
def shared_page():
    return THEAD('历史记录') + '<div class=seg><div>我的对话</div><div class=on>共享给我的</div></div><div class=sec3>共享给我的</div>' + LIST(shared_rows())
def empty_shared():
    return THEAD('历史记录') + '<div class=seg><div>我的对话</div><div class=on>共享给我的</div></div><div style="text-align:center;margin-top:120px;font-size:15px;color:#5F6368">暂无共享给我的对话</div>'
rows = [
 [fr('L388 改前　历史记录没有页签，左滑只有删除', hist(DEL)), fr('L388-1 改后　顶部多「我的对话｜共享给我的」页签，左滑多「分享」', hist(SHR, 0))],
 [fr('L388-2 点「分享」：选同事、仅看或可编辑两档', hist(SHR, 0), False, sheet388(0, 0)), fr('L388-3 选「可编辑」后', hist(SHR, 0), False, sheet388(0, 1))],
 [fr('L388-4 「共享给我的」页签：来源与权限', shared_page()), fr('L388-5 页签下暂无共享', empty_shared())],
 [fr('L388-1 .lite　页签', hist(SHR, 0), True), fr('L388-2 .lite　分享半屏', hist(SHR, 0), True, sheet388(0, 1))],
]
build('L388-分享给同事与共享给我的', 'L388 站内分享给同事：仅看／可编辑，被分享的在「共享给我的」页签', '业务经理分享给领导（微信外发不开）。第四排为 .lite 降级。', rows)
