# -*- coding: utf-8 -*-
from nA_common import *

def apd(lines, state='row'):
    """原回答下的追加区：lines=[(时间, 内容, 值)]"""
    hd = '<div class=hd><span class=tag3>数不对</span>我的反馈%s</div>' % (pc('补充', 'cel') if state == 'row' else '')
    ls = ''.join('<div class=ln><time>%s</time>%s<b>%s</b></div>' % l for l in lines)
    inp = ''
    if state == 'edit':
        inp = '<div class=in><div class=f>正确值 58.400 吨<i class=cur></i></div>%s</div>' % pc('追加', 'cel')
    return '<div class="apd cg">%s%s%s</div>' % (hd, ls, inp)

def chat(mode):
    b = HD() + UM(QQ) + A('三级螺纹 25 现在这样：', C1, SC)
    if mode == 'plain':
        b += acts('plain')
    elif mode == 'down':
        b += acts('down')
    elif mode == 'old':
        b += acts('old')
    else:
        b += acts('down')
    L1 = [('09:42', '正确值（吨）', '58.400')]
    if mode == 'new1': b += apd(L1)
    if mode == 'edit': b += apd(L1, 'edit')
    if mode == 'new2': b += apd(L1 + [('09:44', '待出（吨）', '28.000')])
    return b + IBX()

rows = [
 [fr('L316 改前　点踩、选原因、提交后：只剩一行「已记下」，想再补一句没有地方', chat('old')),
  fr('L316-1 改后　提交后：原回答下多一块「我的反馈」，带「补充」', chat('new1'))],
 [fr('L316-2 点「补充」：就在这块里出输入行，不弹新窗', chat('edit')),
  fr('L316-3 追加后：同一块里多一行，下面没有新开气泡', chat('new2'))],
 [fr('L316-1 .lite　我的反馈', chat('new1'), True),
  fr('L316-3 .lite　追加后', chat('new2'), True)],
]
bld('L316-点踩后原回答下追加', 'L316 点踩后的补充在原回答下继续追加，不新开一条', '全岗位的问 AI 页。落点：aiask 回答下方动作行。第三排为 .lite 降级。', rows)
