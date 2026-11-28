# -*- coding: utf-8 -*-
from mB_common import *

# ===== L189 记忆只收亲口 =====
YOU = '<span class=cz style="margin-right:6px">你说的</span>'
def memnew(on=True):
    items = ''.join('<div class=mi><div class=a><b style="color:#43464A">%s：</b>%s<div class=tm style="margin-top:4px">%s</div></div><span class=xx>✕</span></div>' % (t, x, YOU.replace(' style="margin-right:6px"','')) for t, x in MEM4[:3])
    return HD('AI 记住的') + PG(SR('AI 记忆', SW(on)), st='margin-top:12px') + PG(items, st='margin-top:12px;%s' % ('' if on else 'opacity:.45'))
def chat189():
    return (TOP() + UM('记住：回答先给数再给原因') + A('好的。', '', '已写入记忆') + CH(CHK2 + '已记住 1 条')
            + UM('忘掉 盘螺 8 的提醒') + A('好的。', '', '已写入记忆') + CH(CHK2 + '已忘掉 1 条'))
def ops189(lite):
    rows = ''.join(SR(r, SW(False)) for r in ['业务经理', '物采', '库管', '领导'])
    return HD('AI 记忆开关') + PG(rows, st='margin-top:12px')
def L189(lite):
    return [FR(cap_('改前', 'AI 记住的：没有总开关'), memold(), lite), FR(cap_('改后', '开关打开：每条标「你说的」'), memnew(True), lite)], \
           [FR(cap_('改后', '开关默认关：记忆不读不写'), memnew(False), lite), FR(cap_('改后', '聊天里说「记住」「忘掉」立刻生效'), chat189(), lite)], \
           [FR(cap_('改前', '运维「我的」：没有记忆开关入口'), mine_adm(), lite), FR(cap_('改后', '运维「我的」多一个入口'), mine_adm('AI 记忆开关'), lite)], \
           [FR(cap_('改后', '运维进入：按岗位开，默认关'), ops189(lite), lite)]
a = L189(False); b = L189(True)
OUTB('L189-记忆只收亲口', 'L189 记忆只收用户亲口说的话', '左改前、右改后。落在：AI 记住的页（总开关、「你说的」标）；聊天里说记住、忘掉；运维开关页（我的 → 业务工具新入口，位置为暂定）。', [a[0], a[1], a[2], [a[3][0], FR(cap_('改后 .lite', '运维开关页降级'), ops189(True), True)]], 2)

# ===== L190 个人记忆文件式小条 =====
def memtm(lite=False):
    tms = ['更新 10-18', '更新 10-16', '更新 10-12', '更新 10-09']
    items = ''.join('<div class=mi><div class=a><b style="color:#43464A">%s：</b>%s<div class=tm>%s</div></div><span class=xx>✕</span></div>' % (t, x, tm) for (t, x), tm in zip(MEM4, tms))
    return HD('AI 记住的') + PG(items, st='margin-top:12px')
def mem_old_big():
    return HD('AI 记住的') + PG('<div class=mi><div class=a style="line-height:1.6">三级螺纹 25 默认看可用吨数；某某钢构 提货走自提；盘螺 8 低于 20.000 吨提醒我；回答先给数再给原因</div></div>', st='margin-top:12px')
def mem_edit(lite):
    items = '<div class=mi><div class=a><b style="color:#43464A">偏好：</b>三级螺纹 25 默认看可用吨数<div class=tm>更新 10-19</div></div><span class=cz>刚更新</span></div>' + ''.join('<div class=mi><div class=a><b style="color:#43464A">%s：</b>%s<div class=tm>%s</div></div><span class=xx>✕</span></div>' % (t, x, tm) for (t, x), tm in zip(MEM4[1:], ['更新 10-16', '更新 10-12', '更新 10-09']))
    return HD('AI 记住的') + PG(items, st='margin-top:12px')
def L190(lite):
    return [FR(cap_('改前', '一整段文字，无法单独看和删'), mem_old_big(), lite), FR(cap_('改后', '每条一个小条，带更新日期'), memtm(), lite)], \
           [FR(cap_('改前', 'AI 记住的：现状'), memold(), lite), FR(cap_('改后', '改一条只动这一条，更新日期刷新'), mem_edit(lite), lite)]
a1, a2 = L190(False); b1, b2 = L190(True)
OUTB('L190-记忆小条', 'L190 个人记忆做成小条：每条独立、带更新日期', '左改前、右改后；第三排 .lite 降级。落在：AI 记住的页。', [a1, a2, b1], 2)

# ===== L194 保留期与条数上限 =====
def ret(lite=False, exp=False, empty=False):
    cs = NC(('已存（条）', '12'), ('上限（条）', '50'), ('将过期（条）', '2'))
    page = HD('AI 记住的') + PG(SR('保留期', ''), st='margin-top:12px;padding-bottom:0') + SEG(['30 天', '60 天', '90 天'], 1, 'margin:0 16px 0;padding:8px 0 0') 
    return page
def ret_page(lite, sel=1, expiring=True):
    seg = SEG(['30 天', '60 天', '90 天'], sel, 'margin:8px 0 12px')
    box = '<div class=g style="margin:12px 16px 0;padding:12px 16px"><div style="font-size:13px;font-weight:700;margin-bottom:8px">保留期</div>%s%s</div>' % (seg, NC(('已存（条）', '4'), ('上限（条）', '50'), ('将过期（条）', '2' if expiring else '0')))
    items = ''.join('<div class=mi><div class=a><b style="color:#43464A">%s：</b>%s<div class=tm>%s</div></div>%s<span class=xx>✕</span></div>' % (t, x, tm, ('<span class=cw2>将过期</span>' if w else '')) for (t, x), tm, w in zip(MEM4, ['最近使用 10-18', '最近使用 10-16', '最近使用 08-26', '最近使用 08-24'], [0, 0, expiring, expiring]))
    return HD('AI 记住的') + box + PG(items, st='margin-top:12px')
def L194(lite):
    return [FR(cap_('改前', 'AI 记住的：没有保留期，条数不限'), memold(), lite), FR(cap_('改后', '保留期 60 天；将过期的条目标出'), ret_page(lite), lite)], \
           [FR(cap_('改后', '保留期改为 90 天：将过期清零'), ret_page(lite, 2, False), lite), FR(cap_('改后', '超期未用的条目自动清除后'), HD('AI 记住的') + '<div class=g style="margin:12px 16px 0;padding:12px 16px"><div style="font-size:13px;font-weight:700;margin-bottom:8px">保留期</div>%s%s</div>' % (SEG(['30 天', '60 天', '90 天'], 1, 'margin:8px 0 12px'), NC(('已存（条）', '2'), ('上限（条）', '50'), ('已清（条）', '2'))) + PG(*['<div class=mi><div class=a><b style="color:#43464A">%s：</b>%s<div class=tm>最近使用 %s</div></div><span class=xx>✕</span></div>' % (t, x, d) for (t, x), d in zip(MEM4[:2], ['10-18', '10-16'])], st='margin-top:12px'), lite)]
a1, a2 = L194(False); b1, b2 = L194(True)
OUTB('L194-记忆保留期', 'L194 记忆限条数并设保留期，超期未用自动清', '左改前、右改后；第三排 .lite 降级。落在：AI 记住的页顶部保留期。', [a1, a2, b1], 2)

# ===== L195 按主题分组 =====
def topics(lite):
    rows = ''.join('<div class=tpc><div class=a>%s</div><div class=n>%s</div><span>%s</span></div>' % (n, c, GLC) for n, c in [('偏好', '2'), ('客户', '1'), ('提醒', '1')])
    return HD('AI 记住的') + '<div style="display:flex;padding:12px 16px 0"><div class=g style="flex:1;padding:12px 16px">%s</div></div>' % NC(('主题（个）', '3'), ('共（条）', '4')) + PG('<div class=tpc style="color:#5F6368;font-size:11px;min-height:32px"><div class=a>主题</div><div class=n style="font-weight:400">条数（条）</div><span style="width:14px"></span></div>' + rows, st='margin-top:12px')
def topic_detail(lite, edit=False):
    if edit:
        body = '<div class=ed>三级螺纹 25 默认看可用吨数<i></i></div><div style="display:flex;gap:12px;justify-content:flex-end;margin-top:8px"><span class="vs sm">取消</span><span class="vp sm">保存</span></div>'
        items = PG('<div class=mi style="display:block;padding:8px 0">%s</div>' % body, MIR('偏好', '回答先给数再给原因'), st='margin-top:12px')
    else:
        items = PG(*['<div class=mi><div class=a>%s<div class=tm>更新 %s</div></div><span class=xx style="width:44px;color:#1F5A5C;font-size:13px">改</span><span class=xx>✕</span></div>' % (x, d) for x, d in [('三级螺纹 25 默认看可用吨数', '10-18'), ('回答先给数再给原因', '10-09')]], st='margin-top:12px')
    return HD('偏好') + items
def L195(lite):
    return [FR(cap_('改前', 'AI 记住的：一张平铺清单'), memold(), lite), FR(cap_('改后', '按主题分组：主题和条数'), topics(lite), lite)], \
           [FR(cap_('改后', '点进「偏好」：可读、可改、可删'), topic_detail(lite), lite), FR(cap_('改后', '点「改」：就地编辑一条'), topic_detail(lite, True), lite)]
a1, a2 = L195(False); b1, b2 = L195(True)
OUTB('L195-记忆按主题分组', 'L195 记忆页按主题分组，点进去可读、可改、可删', '左改前、右改后；第三排 .lite 降级。落在：我的 → AI 记住的。', [a1, a2, [b1[1], b2[1]]], 2)
