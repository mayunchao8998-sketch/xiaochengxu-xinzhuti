# -*- coding: utf-8 -*-
from nA_common import *
gen.CSS += '''
.vtx{display:flex;align-items:center;gap:8px;min-height:44px;margin:8px 16px 0 56px;padding:4px 6px 4px 16px;font-size:13px;color:#1F5A5C;font-weight:600}
.vtx .pc{margin-left:auto}
.vtbl{display:flex;margin:12px 0}.vtbl>div{flex:1;text-align:center}.vtbl>div+div{border-left:.5px solid rgba(60,66,72,.16)}.vtbl .k{font-size:11px;color:#5F6368}.vtbl .v{font-size:18px;font-weight:700;margin-top:4px;font-variant-numeric:tabular-nums}.vtbl .v.on{color:#1F5A5C}
.docl{display:flex;align-items:center;gap:12px;min-height:56px;padding:0 16px;border-radius:16px;background:rgba(255,255,255,.62);box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.1);font-size:15px;font-weight:600}
.docl span{margin-left:auto}
'''
def srcc(t): return '<span class=src>%s ›</span>' % t
def card(t): return cells3('86.400', '28.000', '58.400') + '<div style="margin-top:8px">%s</div>' % srcc(t)
def chat(kind):
    b = HD() + UM(QQ)
    if kind == 'old': return b + A('三级螺纹 25 现在这样：', card('出处'), SC) + ACTS('') + IBX()
    b += A('三级螺纹 25 现在这样：', card('出处 JH-1012-03 v1'), SC)
    if kind == 'new': return b + ACTS('') + IBX()
    if kind == 'upd': return b + '<div class="vtx cg">单据已更正为 v2%s</div>' % pc('按 v2 重答', 'cel') + ACTS('') + IBX()
def sheet(kind):
    if kind == 'old':
        return SH('出处　JH-1012-03', '<div class=docl>提货计划 JH-1012-03<span>某某钢构</span></div>' + GRID([('待出（吨）', '28.000'), ('可用（吨）', '58.400')]))
    g = '<div class=vtbl><div><div class=k>引用版本</div><div class="v on">v1</div></div><div><div class=k>最新版本</div><div class=v>v2</div></div><div><div class=k>待出 v1（吨）</div><div class=v>28.000</div></div><div><div class=k>待出 v2（吨）</div><div class=v>26.000</div></div></div>'
    return SH('出处　JH-1012-03', '<div class=docl>提货计划 JH-1012-03<span>某某钢构</span></div>' + g + '<div style="display:flex;gap:8px;justify-content:flex-end">%s%s</div>' % (pc('看 v1'), pc('按 v2 重答', 'cel')))
rows = [
 [fr('L094 改前　出处胶囊只写「出处」，单据被更正后不知道答的是哪一版', chat('old')), fr('L094-1 改后　出处胶囊带单号与版本 v1', chat('new'))],
 [fr('L094-2 改后　单据更正为 v2 后：回答下出现「单据已更正为 v2」，可按 v2 重答', chat('upd')), fr('L094-3 改后　点出处：引用版本与最新版本并排', chat('new'), False, sheet('new'))],
 [fr('L094 改前　点出处：只看到当前单据', chat('old'), False, sheet('old')), fr('L094-3 .lite　出处半屏', chat('new'), True, sheet('new'))],
]
bld('L094-出处锁定单据版本', 'L094 单据更正存新版本，回答引用锁定版本号，出处胶囊指向版本', '全岗位问 AI 页。落点：aiask 回答出处胶囊与出处半屏。第三排右为 .lite 降级。', rows)
