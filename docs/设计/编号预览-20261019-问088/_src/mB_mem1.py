# -*- coding: utf-8 -*-
from mB_common import *

# ================= L179 记忆提议保存 =================
def prop(state='ask'):
    if state == 'ask':
        return ('<div class="g prop" style="flex-direction:column;align-items:stretch;gap:12px"><div class=tx2><b>记住这条</b>三级螺纹 25 默认看可用吨数</div>'
                '<div style="display:flex;gap:12px;justify-content:flex-end"><span class="vs sm">不用</span><span class="vp sm">保存</span></div></div>')
    return '<div class=rowq><span class=cz>%s已记住 1 条</span></div>' % CHK2
def base_saved(lite):
    return chatbase() + acts('plain') + prop('saved')
def L179(lite):
    base = chatbase() + acts('plain')
    r1 = duo('回答后没有记忆提议', base, '回答后多一条记忆提议', base + prop('ask'), lite)
    r2 = [FR(cap_('改前', 'AI 记住的：现状'), memold(), lite),
          FR(cap_('改后', '保存后：AI 记住的多一行'),
             HD('AI 记住的') + PG(MIR('偏好', '三级螺纹 25 默认看可用吨数', '<span class=cz style="margin-left:8px">刚记住</span>'), *[MIR(t, x) for t, x in MEM4[1:]]), lite)]
    return r1, r2
a1, a2 = L179(False); b1, b2 = L179(True)
# lite 行只放新增元素的两格
OUTB('L179-记忆提议保存', 'L179 记忆提议保存：AI 只提议，用户点保存才写', '左改前、右改后；第三排 .lite 降级。落在：问 AI 回答下方一条提议；保存后进「AI 记住的」。', [a1, a2, [FR(cap_('改后', '保存后：回答下提议变成已记住'), base_saved(False), False), b1[1]]], 2)

# ================= L182 已确认事实卡 =================
def fact(lite=False, top=False):
    cs = '<div class=cells2 style="margin-top:8px">%s</div>' % ''.join('<div><div class=k>%s</div><div class=v style="font-size:15px;white-space:nowrap">%s</div></div>' % c for c in [('规格', '三级螺纹 25'), ('客户', '某某钢构'), ('提货日期', '10-21')])
    return '<div class="g" style="margin:8px 16px 0;padding:12px 16px"><div style="display:flex;align-items:center"><span style="font-size:13px;font-weight:700">已确认</span><span class=cz style="margin-left:auto">%s3 项</span></div>%s</div>' % (CHK2, cs)
def convo():
    return (UM('某某钢构 想提三级螺纹 25') + A('收到，三级螺纹 25 可用：', cells3('86.400', '28.000', '58.400'), SCOPE) + UM('提货日期定 10-21，走自提'))
def L182(lite):
    old1 = TOP() + convo()
    new1 = TOP() + fact(lite) + convo()
    # 压缩态
    old2 = TOP() + '<div style="height:12px"></div>' + UM('好，那就这样') + A('三级螺纹 25 可用 58.400 吨，按这个提计划？', '', SCOPE)
    new2 = TOP() + '<div class=ctr><span>已压缩 12 轮</span></div>' + fact(lite) + UM('好，那就这样') + A('某某钢构 三级螺纹 25 在 10-21 自提，按这个提计划？', '<div class=rowq style="margin:8px 0 0"><span class=cz>出处 2 条</span></div>', SCOPE)
    return [FR(cap_('改前', '对话进行中：没有事实卡'), old1, lite), FR(cap_('改后', '用户点选确认过的规格、客户、日期收成一张小卡'), new1, lite)], \
           [FR(cap_('改前', '长对话压缩后：早先确认的内容丢了'), old2, lite), FR(cap_('改后', '压缩后卡片原样保留，旧工具输出只留结论和出处'), new2, lite)]
a1, a2 = L182(False); b1, b2 = L182(True)
OUTB('L182-已确认事实卡', 'L182 已确认事实卡：压缩先保召回', '左改前、右改后；第三排 .lite 降级。落在：问 AI 会话顶部一张小卡（只收点选确认过的）；压缩后卡里字段原样保留。', [a1, a2, [b1[1], b2[1]]], 2)

# ================= L188 单位寄存货记忆分区 =================
def part(on, lite=False, which=1):
    items = {0: [MIR(t, x) for t, x in MEM4[:3]], 1: [MIR('偏好', '寄存货按单位分开报吨数'), MIR('客户', '某某钢构 寄存在内部单位 A')]}[which]
    swr = SR('使用账户记忆', SW(on))
    body = HD('AI 记住的') + SEG(['主流程', '单位寄存货'], which) + PG(swr, st='margin-top:12px')
    lst = PG(*items, st='margin-top:12px;%s' % ('opacity:.45' if (which == 1 and not on) else ''))
    return body + lst
def L188(lite):
    return [FR(cap_('改前', 'AI 记住的：一张清单'), memold(), lite), FR(cap_('改后', '单位寄存货分区：自己的记忆，开关打开'), part(True, lite), lite)], \
           [FR(cap_('改后', '单位寄存货分区：关掉「使用账户记忆」'), part(False, lite), lite), FR(cap_('改后', '主流程分区：不读寄存货的记忆'), part(True, lite, 0), lite)]
a1, a2 = L188(False); b1, b2 = L188(True)
OUTB('L188-寄存货记忆分区', 'L188 单位寄存货的记忆与主流程互不读取', '左改前、右改后；第三排 .lite 降级。落在：AI 记住的页按分区分段，单位寄存货分区可单独关「使用账户记忆」。', [a1, a2, [b1[0], b1[1]]], 2)
