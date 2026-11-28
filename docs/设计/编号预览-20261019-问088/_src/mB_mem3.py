# -*- coding: utf-8 -*-
from mB_common import *

gen.CSS += '''
.vd{color:#8A3F37!important;background:linear-gradient(180deg,rgba(255,255,255,.55),rgba(255,255,255,0) 48%) 1px 1px/calc(100% - 2px) 100% no-repeat,linear-gradient(158deg,rgba(196,110,98,.34) 0%,rgba(196,110,98,.17) 52%,rgba(255,255,255,.40) 100%)!important;box-shadow:inset 0 2px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(165,72,60,.42),0 4px 10px rgba(150,70,60,.16)!important}
.lite .vd{background:#F6E4E0!important;box-shadow:inset 0 0 0 1px rgba(165,72,60,.40)!important}
'''
# ===== L196 暂停与重置 =====
def pg196(state, lite=False):
    """state: normal / sheet / paused / confirm / empty"""
    more = ''
    sw = SR('记忆', ('<span class=hp style="margin-right:12px">管理</span>' if state in ('normal', 'sheet', 'confirm') else '') + SW(state not in ('paused', 'empty')))
    items = PG(*[MIR(t, x) for t, x in MEM4], st='margin-top:12px;%s' % ('opacity:.45' if state == 'paused' else ''))
    head = HD('AI 记住的', more if state in ('normal', 'sheet', 'confirm') else '')
    if state == 'empty':
        return HD('AI 记住的', '') + PG(sw) + PG('<div style="text-align:center;padding:32px 0;font-size:14px;color:#25272A">没有记住的内容</div>', st='margin-top:12px')
    body = head + PG(sw, st='margin-top:12px') + items
    if state == 'paused': body += CH('已暂停', 'cw2', 'margin-left:16px')
    if state in ('sheet',):
        body += '<div class=scrim3></div><div class=sheetB><div class=grab></div><div class=sht>管理记忆</div><div style="display:flex;flex-direction:column;gap:12px"><span class="vs blk">暂停记忆</span><span class="vd blk">重置记忆</span></div></div>'
    if state == 'confirm':
        body += DG('确认重置记忆', '永久删除 4 条记忆', '取消', '重置', True)
    return body
def L196(lite):
    return [FR(cap_('改前', 'AI 记住的：只能逐条删'), memold(), lite), FR(cap_('改后', '记忆开关旁多「管理」'), pg196('normal'), lite)], \
           [FR(cap_('改后', '点管理：暂停、重置两档'), pg196('sheet'), lite), FR(cap_('改后', '暂停：记忆保留，不再使用'), pg196('paused'), lite)], \
           [FR(cap_('改后', '点重置：二次确认'), pg196('confirm'), lite), FR(cap_('改后', '重置后：记忆清空'), pg196('empty'), lite)]
a = L196(False); b = L196(True)
OUTB('L196-记忆暂停与重置', 'L196 记忆「暂停」与「重置」两档', '左改前、右改后；末排 .lite 降级。落在：我的 → AI 记住的记忆开关旁「管理」。', list(a) + [[FR(cap_('改后 .lite', '管理面板降级'), pg196('sheet'), True), FR(cap_('改后 .lite', '二次确认降级'), pg196('confirm'), True)]], 2)

# ===== L191 本次不用记忆 =====
def top191(state):
    p = [HP('历史'), HP('无痕')]
    if state == 'none': return TOPM(*p)
    if state == 'on': return TOPM(HP('记忆 开', 'on'), *p)
    if state == 'off': return TOPM(HP('本次不记忆', 'off'), *p)
    if state == 'lock': return TOPM(HP(LOCK + '本次不记忆', 'off'), *p)
def chat0(state):
    return top191(state)
def L191(lite):
    e = IB()
    r1 = [FR(cap_('改前', '新对话：第一条消息前'), chat0('none') + e, lite), FR(cap_('改后', '头部多「记忆」开关，默认开'), chat0('on') + e, lite)]
    r2 = [FR(cap_('改后', '点一下：本次不记忆'), chat0('off') + e, lite), FR(cap_('改后', '发出第一条后：锁定'), top191('lock') + UM('三级螺纹 25 还剩几吨') + A('三级螺纹 25 现在这样：', cells3('86.400', '28.000', '58.400'), SCOPE) + IB(), lite)]
    def hl(q, tm, chip=''):
        return '<div class=mi><div class=a>%s<div class=tm>%s</div></div>%s</div>' % (q, tm, chip)
    old = HD('历史会话') + PG(hl('三级螺纹 25 还剩几吨', '10-19 09:41'), hl('某某钢构 提货安排', '10-18 16:20'), st='margin-top:12px')
    new = HD('历史会话') + PG(hl('三级螺纹 25 还剩几吨', '10-19 09:41', '<span class=cg>未用记忆</span>'), hl('某某钢构 提货安排', '10-18 16:20'), st='margin-top:12px')
    r3 = [FR(cap_('改前', '历史会话列表'), old, lite), FR(cap_('改后', '该会话仍在历史里，标出未用记忆'), new, lite)]
    return r1, r2, r3
a = L191(False); b = L191(True)
OUTB('L191-本次不用记忆', 'L191 新对话可关「本次不用记忆」，发出后锁定', '左改前、右改后；末排 .lite 降级。落在：问 AI 页头部、历史会话。', list(a) + [b[1]], 2)

# ===== L192 引用过往对话 =====
def chat192(chip):
    return TOP() + UM('某某钢构 上次提的是什么规格') + A('上次提的是三级螺纹 25，提货走自提。', '', '查了：对话记录') + chip + acts('plain')
def orig192(lite):
    return HD('10-12 的对话') + UM('某某钢构 想提三级螺纹 25') + A('收到，三级螺纹 25 可用：', cells3('86.400', '28.000', '58.400'), SCOPE) + UM('提货日期定 10-21，走自提')
def L192(lite):
    return [FR(cap_('改前', '回答没有来源'), TOP() + UM('某某钢构 上次提的是什么规格') + A('上次提的是三级螺纹 25，提货走自提。', '', '查了：对话记录') + acts('plain'), lite), FR(cap_('改后', '回答下留一条引用'), chat192(CH('引用了 10-12 的对话 ' + GLC)), lite)], \
           [FR(cap_('改后', '点开：回到原会话'), orig192(lite), lite), FR(cap_('改后', '原会话已不可见'), chat192(CH('10-12 的对话已不可见', 'cg')), lite)]
a1, a2 = L192(False); b1, b2 = L192(True)
OUTB('L192-引用过往对话', 'L192 引用过往对话时留来源，点开回原会话', '左改前、右改后；末排 .lite 降级。落在：问 AI 回答下方、历史会话。', [a1, a2, [b1[1], b2[1]]], 2)
