# -*- coding: utf-8 -*-
from mE_common import *
Q374 = '每周一早上 8 点提醒我查库存'
G374 = GRID([('周期', '每周一'), ('时间', '8:00'), ('事项', '查库存')])
def card(state='set'):
    if state == 'set':
        return G374 + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px">%s%s</div>' % (pc('编辑'), pc('取消提醒'))
    return '<div class=old3>%s</div><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px">%s</div>' % (G374, pc('重新设置', 'cel'))
SC = '设了：提醒'
def page(kind):
    b = TOP() + UM(Q374)
    if kind == 'old': b += A('好的，提醒已建好。', '', SC)
    elif kind == 'set': b += A('提醒已设好：', card('set'), SC + '<span class=fx>已设</span>')
    else: b += A('提醒已取消：', card('off'), SC + '<span class=fx style="color:#6B6F74;background:rgba(120,126,134,.16);box-shadow:none">已取消</span>')
    return b + IBX()
def edit_sheet():
    days = ''.join('<div class="r%s">周%s</div>' % (' on' if d == '一' else '', d) for d in '一二三四五六日')
    return ('<div class=scrim3></div><div class=dr><div class=grab></div><div class=sht>编辑提醒</div><div class=rs>%s</div>'
            '<div class=fd><span class=lb>时间</span><span class=vv>8:00<i></i></span></div>'
            '<div class=fd style="margin-top:8px"><span class=lb>事项</span><span class=vv>查库存</span></div>'
            '<div class=sb2>保存</div><div class=opr style="justify-content:center;margin-top:8px;min-height:46px;color:#7A2F28">取消提醒</div></div>') % days
def fr(lab, kind, lite=False, ex=''): return FR(lab, page(kind), lite, ex)
r1 = [fr('改前　AI 建好提醒后只回一句话', 'old'), fr('改后　对话里回显已设的提醒，可编辑或取消', 'set')]
r2 = [fr('改后　点编辑：半屏改周期、时间、事项', 'set', False, edit_sheet()), fr('改后　点取消提醒后：回显改为已取消，可重新设置', 'off')]
r3 = [fr('改后 .lite　回显', 'set', True), fr('改后 .lite　编辑半屏', 'set', True, edit_sheet())]
build('L374-提醒回显', 'L374 提醒建好后在对话里回显', '业务经理、领导的问 AI 页。第一排改前｜改后；第二排编辑、取消；第三排 .lite 降级。', [r1, r2, r3])
