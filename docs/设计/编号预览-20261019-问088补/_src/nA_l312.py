# -*- coding: utf-8 -*-
from nA_common import *
gen.CSS += '''
.rcv{position:absolute;left:16px;right:16px;bottom:124px;display:flex;align-items:center;gap:8px;min-height:56px;padding:6px 6px 6px 16px;z-index:3}
.rcv .t{flex:1;min-width:0}.rcv .t .k{font-size:11px;color:#1F5A5C;font-weight:600}.rcv .t .v{font-size:14px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#25272A}
.rcv .x{width:44px;height:44px;display:flex;align-items:center;justify-content:center;color:#5F7F80;font-size:18px}
'''
DRAFT = '盘螺 8 本月出库汇总，再按客户拆开'
def base(): return HD() + UM(QQ) + A('三级螺纹 25 现在这样：', C1, SC) + ACTS('')
def page(kind):
    b = base()
    if kind == 'typing': return b + IBX(DRAFT + '<i class=cur></i>', send='arrow')
    if kind == 'empty': return b + IBX()
    if kind == 'rcv': return b + '<div class="rcv cg"><div class=t><div class=k>草稿</div><div class=v>%s</div></div>%s<span class=x>×</span></div>' % (DRAFT, pc('找回', 'cel')) + IBX()
    if kind == 'back': return b + IBX(DRAFT + '<i class=cur></i>', send='arrow')
    if kind == 'gone': return b + IBX()
rows = [
 [fr('L312 改前　输入到一半', page('typing')), fr('L312 改前　清空或误退后重进：输入栏是空的，写的内容没了', page('empty'))],
 [fr('L312-1 改后　重进问 AI 页：输入栏上方出现「草稿」条，带「找回」', page('rcv')), fr('L312-2 改后　点「找回」：原文回到输入栏', page('back'))],
 [fr('L312-1 .lite　草稿条', page('rcv'), True), fr('L312-3 改后　点「×」：草稿条收起，不再出现', page('gone'))],
]
bld('L312-输入草稿找回', 'L312 清空输入框或误退页面，草稿自动保存，可「找回」', '全岗位问 AI 页。落点：aiask 输入栏上方。第三排左为 .lite 降级。', rows)
