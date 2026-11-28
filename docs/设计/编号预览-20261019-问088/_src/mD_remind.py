# -*- coding: utf-8 -*-
from mD_common import *
gen.CSS += '''
.stp{margin-left:auto;display:flex;align-items:center;gap:8px;font-size:15px}
.stp i{width:32px;height:32px;border-radius:16px;background:rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(60,66,72,.14);display:flex;align-items:center;justify-content:center;font-style:normal;position:relative}
.stp i:after{content:'';position:absolute;left:-6px;right:-6px;top:-6px;bottom:-6px}
.pk2 .o{display:flex;align-items:center;justify-content:space-between;height:48px;font-size:16px;color:#25272A;border-top:.5px solid rgba(60,66,72,.12)}
.pk2 .o:first-child{border:0}.pk2 .o.on{color:#1F5A5C;font-weight:700}
.rg{padding:8px 16px 4px;border-top:.5px solid rgba(60,66,72,.12)}
.rg .t{font-size:15px;font-weight:600;margin-bottom:8px;display:flex;align-items:center}
'''
def sw(on): return '<span class="sw2%s"></span>' % (' on' if on else '')
def stp(n): return '<span class=stp><i>－</i><b>%d</b><span style="font-size:13px">条</span><i>＋</i></span>' % n
def base(cls=''): return '<div class="lr %s" style="gap:12px"><span>定时提醒</span>%s</div><div class="lr %s" style="gap:12px"><span>每天最多</span>%s</div><div class="%s" style="padding:8px 0 12px">%s</div>' % (cls, sw(1), cls, stp(2), cls, NG([('不打扰开始', '22:00'), ('次日结束', '07:00')]))
def pause(on): return '<div class=lr style="gap:12px"><span>暂停所有 AI 主动提醒</span>%s</div>' % sw(on)
def pg(top='', cls='', extra=''): return NAV('提醒设置') + '<div class="g lst">%s%s</div>' % (top, base(cls)) + extra
def mk(lab, f, lite=False):
    h, e = f(lite); return FR(lab, h, lite, e)
# L364
def a1(l): return pg(), ''
def a2(l): return pg(pause(0)), ''
def a3(l): return pg(pause(1), 'dim'), ''
def a4(l): return TOP() + UM('三级螺纹 25 还剩几吨') + INB(send='on'), ''
def a5(l): return pg(pause(0)), ''
r1 = [[mk('改前　提醒页没有总开关', a1), mk('改后　顶部多总开关，默认关', a2)],
      [mk('改后　打开总开关　其余行变暗', a3), mk('改后　用户下次发消息', a4)],
      [mk('改后　恢复后　总开关自动回到关', a5), mk('改后 .lite 降级　总开关打开', a3, True)]]
SH('L364-暂停所有提醒', 'L364 提醒页总开关「暂停所有 AI 主动提醒」，用户下次主动发消息才恢复',
   '左改前、右改后；第二排为打开后与发消息，第三排为恢复后与 .lite。落在：全岗位，提醒页（我的 → 提醒设置）。', r1)
# L372
def PERS(on=True, n='12:00', m='14:00'):
    if not on: return '<div class=rg><div class=t><span>个人静音时段</span><span class="kb s" style="margin-left:auto">添加</span></div></div>'
    return '<div class=rg><div class=t><span>个人静音时段</span><span class="gb s" style="margin-left:auto">删除</span></div>%s</div>' % NG([('开始', n), ('结束', m)])
def b1(l): return pg(), ''
def b2(l): return pg(extra=''), ''
def b3(l): return NAV('提醒设置') + '<div class="g lst">%s%s</div>' % (base(), PERS(False)), ''
def b4(l):
    opts = ''.join('<div class="o%s"><span>%s</span>%s</div>' % (' on' if t == '12:00' else '', t, '<span>✓</span>' if t == '12:00' else '') for t in ['11:00', '12:00', '13:00', '14:00'])
    return NAV('提醒设置') + '<div class="g lst">%s%s</div>' % (base(), PERS()) + DR('个人静音开始', '<div class="pk2" style="padding:0 16px">%s</div><div class=btns><span class="kb f">完成</span></div>' % opts), ''
def b5(l): return NAV('提醒设置') + '<div class="g lst">%s%s</div>' % (base(), PERS()), ''
r2 = [[mk('改前　只有全局不打扰时段', b1), mk('改后　多一行「个人静音时段」', b3)],
      [mk('改后　选个人静音开始', b4), mk('改后　已添加　开始 12:00 结束 14:00', b5)],
      [mk('改后 .lite 降级　已添加', b5, True), mk('改后 .lite 降级　选择半屏', b4, True)]]
SH('L372-个人静音时段', 'L372 提醒页允许个人再加静音时段，只能比全局规则更严',
   '左改前、右改后；第二排为选择与已添加，第三排为 .lite。落在：全岗位，提醒页。', r2)
