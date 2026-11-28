# -*- coding: utf-8 -*-
from mC_common import *
CARET = '<i></i>'
ANS = A('三级螺纹 25 现在这样：', cells3('86.400', '28.000', '58.400'), SCOPE)
def pg(inner, role='业务经理', quick=True): return TOP() + inner + ibx(None, role, quick)
# ---------- L333
def seg(on, off=None):
    names = ['每次问', '本类以后不再问', '永远问']
    return '<div class=seg3>%s</div>' % ''.join('<div class="%s">%s</div>' % ('on' if i == on else ('off' if i == off else ''), (sv(P_LOCK, '#9A9EA3', 14) + '&nbsp;' if i == off else '') + n) for i, n in enumerate(names))
def conf(title, cells, segh='', ok='确认导出'):
    lab = '<div style="font-size:12px;color:#5F6368;margin:16px 0 8px">确认方式</div>' if segh else ''
    return sheet('<div class=sht2>%s</div>%s%s%s<div class=btnrow><span class=cwh>取消</span><span class=cpl>%s</span></div>' % (title, cells, lab, segh, ok))
def f333(lite):
    c1 = cellsK(('导出（行）', '12'), ('涉及客户（家）', '3'))
    base = pg(UM('导出到货表'), quick=False)
    a = FR('改前　到货表导出：只有取消、确认导出', base + conf('导出到货表', c1), lite)
    b = FR('改后-1　低风险导出：三档确认方式可选', pg(UM('导出本周对账单'), quick=False) + conf('导出对账单', cellsK(('导出（行）', '8'), ('涉及客户（家）', '2')), seg(1)), lite)
    c = FR('改后-2　到货表导出：固定「永远问」，「本类以后不再问」不可选', base + conf('导出到货表', c1, seg(2, 1)), lite)
    d = FR('改后-3　站内通知同款三档', pg(UM('通知库管明早到货'), quick=False) + conf('发站内通知', cellsK(('收件人（人）', '2'), ('字数（字）', '8')), seg(0), '确认发送'), lite)
    return [a, b], [c, d]
P_DL_RAW = '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'
P_BELL_RAW = '<path d="M6 17V11a6 6 0 0112 0v6l2 2H4zM10 21h4"/>'
P_TASK_RAW = '<path d="M5 4h14v16H5zM9 9h6M9 13h4"/>'
# ---------- L334
def ic40(path, col='#43464A', ring=False):
    r = 'box-shadow:inset 0 0 0 1px rgba(66,146,150,.45),inset 0 1px 0 #fff;background:linear-gradient(158deg,rgba(92,170,172,.26),rgba(255,255,255,.6))' if ring else 'box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.10);background:rgba(255,255,255,.7)'
    return '<span style="width:40px;height:40px;border-radius:50%%;display:inline-flex;align-items:center;justify-content:center;%s">%s</span>' % (r, sv(path, col, 18))
C06_COPY = '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>'
C06_REDO = '<path d="M20 12a8 8 0 1 1-2.5-5.8"/><path d="M20 4v5h-5"/>'
C06_UP = '<path d="M7 11v9H4v-9zM7 11l4-7c1.5 0 2.5 1 2.2 2.5L12.7 10H19a1.5 1.5 0 0 1 1.5 1.8l-1.3 6.2A2 2 0 0 1 17.3 20H7"/>'
C06_DOWN = '<g transform="rotate(180 12 12)">%s</g>' % C06_UP
def i44(inner, col='#6B6F74', ring=False):
    """图标按钮：视觉 18pt，热区 44pt；新增三枚带青瓷染色玻璃圈"""
    svg = '<svg width=18 height=18 viewBox="0 0 24 24" fill=none stroke="%s" stroke-width=1.9 stroke-linecap=round stroke-linejoin=round>%s</svg>' % (col, inner)
    if ring:
        svg = '<span style="width:36px;height:36px;border-radius:50%%;display:inline-flex;align-items:center;justify-content:center;box-shadow:inset 0 0 0 1px rgba(66,146,150,.45),inset 0 1px 0 #fff;background:linear-gradient(158deg,rgba(92,170,172,.26),rgba(255,255,255,.6))">%s</span>' % svg
    return '<span style="width:44px;height:44px;display:inline-flex;align-items:center;justify-content:center">%s</span>' % svg
def c06row():
    """已通过的 C06：复制、重答、赞、踩四图标＋去原页胶囊；热区 44pt"""
    four = [i44(C06_COPY), i44(C06_REDO), i44(C06_UP), i44(C06_DOWN)]
    go = '<span class=pl2 style="margin-left:auto">去原页 ›</span>'
    return '<div class=ar2 style="margin:0 16px 0 39px;gap:0;flex-wrap:nowrap">%s%s</div>' % (''.join(four), go)
def rowicons():
    new = [i44(P_DL_RAW, TEAL, True), i44(P_BELL_RAW, TEAL, True), i44(P_TASK_RAW, TEAL, True)]
    return c06row() + '<div style="display:flex;margin:0 16px 0 39px">%s</div>' % ''.join(new)
def f334(lite):
    a = FR('改前　回答下：重新回答、改了再问、复制、去原页与拇指', pg(UM(Q) + ANS + acts('plain')), lite)
    b = FR('改后-1　并入同一行的小图标：导出、设提醒、交任务中心', pg(UM(Q) + ANS + rowicons()), lite)
    rem = sheet('<div class=sht2>设提醒</div>' + ''.join('<div class=lrow><div class=a>%s</div><div class=n style="width:auto">%s</div></div>' % x for x in [('明早 8:30', ''), ('今天 17:00', ''), ('自选时间', '')]) + '<div class=btnrow><span class=cwh>取消</span><span class=cpl>确定</span></div>')
    c = FR('改后-2　设提醒半屏', pg(UM(Q) + ANS + rowicons()) + rem, lite)
    done = '<div class=cglass style="margin-left:52px;padding:12px 16px"><div class=hr0>%s</div></div>' % (cellsK(('任务号', 'RW-1019-02'), ('状态', '待办')))
    d = FR('改后-3　交任务中心后：回显任务号，可跳转', pg(UM(Q) + ANS + rowicons() + done + '<div style="margin:8px 16px 0 52px"><span class=cwh>去任务中心</span></div>'), lite)
    return [a, b], [c, d]
# ---------- L340
SG = '<div class=cfu><span class=sg>%s%s</span></div>'
def f340(lite):
    a = FR('改前　回答完只有动作行', pg(UM(Q) + ANS + acts('plain')), lite)
    b = FR('改后　C06 动作行下 1 个「下一问」，点击即发', pg(UM(Q) + ANS + c06row() + SG % (sv(P_SPARK, TEAL, 14), '再看三级螺纹 32')), lite)
    c = FR('改后　客户岗：只出「帮提计划」类', pg(UM(Q) + ANS + c06row() + SG % (sv(P_PLAN, TEAL, 14), '帮我提个计划'), '客户'), lite)
    return [a, b], [c]
# ---------- L336
def draft(extra=''):
    return msg_card('某某钢构　三级螺纹 25　提货草稿', cellsK(('吨数（吨）', '20.000'), ('车数（车）', '1')) + '<div class=crow style="margin-top:16px"><span class=cwh>改</span><span class=cpl>提交</span></div>' + extra)
SIDE = '<div style="margin-top:12px"><span class=cwh>%s旁问</span></div>' % sv(P_CHAT, '#3E5A4A', 16)
def f336(lite):
    a = FR('改前　草稿气泡：提交、改', pg(UM('帮某某钢构提 20 吨三级螺纹 25') + draft()), lite)
    b = FR('改后-1　草稿旁多一个「旁问」入口', pg(UM('帮某某钢构提 20 吨三级螺纹 25') + draft(SIDE)), lite)
    side = sheet('<div class=sht2>旁问<span class="ctag g">草稿未动</span></div><div style="font-size:14px;margin:8px 0">三级螺纹 25 还有多少可用</div>' + cellsK(('在库（吨）', '86.400'), ('待出（吨）', '28.000'), ('可用（吨）', '58.400')) + '<div style="margin-top:16px;height:48px;border-radius:24px;background:rgba(70,76,82,.07);display:flex;align-items:center;padding:0 16px;font-size:14px;color:#80848A">继续旁问…</div>')
    c = FR('改后-2　旁问半屏：答案不进草稿上下文，草稿不变', pg(UM('帮某某钢构提 20 吨三级螺纹 25') + draft(SIDE)) + side, lite)
    return [a, b], [c]
for name, ttl, meta, fn in [('L333-三档确认', 'L333 高风险动作三档确认（每次问、本类以后不再问、永远问）', '第一排改前｜改后-1；第二排改后-2｜改后-3；第三排 .lite 降级（改后-2｜改后-3）。', f333),
                            ('L334-回答动作流转', 'L334 回答下动作可流转：导出、设提醒、交任务中心', '第一排改前｜改后-1；第二排改后-2｜改后-3；第三排 .lite 降级（改后-1｜改后-2）。', f334)]:
    r = list(fn(False)); rl = list(fn(True))
    save(name, ttl, meta, r + [[rl[1][0], rl[1][1]] if name.startswith('L333') else [rl[0][1], rl[1][0]]])
r = list(f340(False)); rl = list(f340(True))
save('L340-下一问', 'L340 回答完给 1 个「下一问」预测，点击即发', '第一排改前｜改后；第二排客户岗｜.lite 降级。', [r[0], r[1] + [rl[0][1]]])
r = list(f336(False)); rl = list(f336(True))
save('L336-旁问', 'L336 草稿流程里「旁问」：答案不进任务上下文，不改草稿', '第一排改前｜改后-1；第二排改后-2｜.lite 降级。', [r[0], r[1] + [rl[1][0]]])
