# -*- coding: utf-8 -*-
from mC_common import *
gen.CSS += '''
.cst{position:absolute;left:230px;top:46px;width:44px;height:44px;border-radius:22px;display:flex;align-items:center;justify-content:center;z-index:6;background:linear-gradient(158deg,rgba(214,170,90,.34),rgba(214,170,90,.16) 52%,rgba(255,255,255,.5));box-shadow:inset 0 1px 0 rgba(255,255,255,.8),inset 0 0 0 1px rgba(176,136,58,.34),0 4px 10px rgba(150,110,40,.16);backdrop-filter:blur(14px)}
.cst b{position:absolute;right:-2px;top:-2px;min-width:18px;height:18px;border-radius:9px;background:rgba(176,120,40,.9);color:#fff;font-size:11px;display:flex;align-items:center;justify-content:center}
.lite .cst{background:#F4E8CC;backdrop-filter:none}
.chg3{padding:8px 16px 4px;font-size:12px;color:#5F6368;display:flex;align-items:center;gap:8px}
'''
ANS1 = A('三级螺纹 25 现在这样：', cells3('86.400', '28.000', '58.400'), SCOPE)
PLAN = msg_card('提货计划 JH-1019-01', cellsK(('吨数（吨）', '20.000'), ('状态', '已提交')))
def conv(n=2): return TOP() + UM(Q) + ANS1 + (UM('帮某某钢构提 20 吨三级螺纹 25') + PLAN if n == 2 else '')
MENU = lambda top, items: '<div class=cmenu style="top:%dpx">%s</div>' % (top, ''.join('<div class="mi%s">%s%s</div>' % (' hl' if h else '', sv(p, TEAL if h else '#43464A', 18), t) for p, t, h in items))
# ---------- L345
def f345(lite):
    a = FR('改前　对话里没有回退入口', conv() + ibx(None, quick=False), lite)
    b = FR('改后-1　长按一条回答：菜单「复制」「回到这里」', conv() + ibx(None, quick=False) + MENU(332, [(P_COPY, '复制', 0), (P_UNDO, '回到这里', 1)]), lite)
    sh = sheet('<div class=sht2>回到这里</div>' + cellsK(('回退对话（条）', '2'), ('计划与单据', '不变')) + '<div class=btnrow><span class=cwh>取消</span><span class=cpl>回到这里</span></div>')
    c = FR('改后-2　确认半屏：只回退对话，计划与单据不变，没有「恢复数据」', conv() + sh, lite)
    d = FR('改后-3　回退后：对话停在这一条，已提交计划仍在「我的计划」', TOP() + UM(Q) + ANS1 + '<div style="text-align:center;margin-top:12px"><span class="ctag g">已回到这里</span></div>' + ibx(None, quick=False), lite)
    return [a, b], [c, d]
# ---------- 历史页
STARS = [False]
def hrow(q, tm, tags='', star=False, hl=False):
    st = '' if not (STARS[0] or star) else ('<span class=st>%s</span>' % sv(P_STAR, '#B07828' if star else '#9A9EA3', 20, 1.8, '#E8C27A' if star else 'none'))
    return '<div class="chr%s"><div class=tx><div class=q>%s</div><div class=tm><span>%s</span>%s</div></div>%s</div>' % (' hlr' if hl else '', q, tm, tags, st)
def hgrp(t, ic=''): return '<div class=chg3>%s%s</div>' % (ic, t)
def hist(rows, filt='', title='历史对话'):
    return TOP() + hd(title, '') + filt + ''.join(rows)
R = lambda **k: [hgrp('今天'), hrow('三级螺纹 25 还剩几吨', '10:12', **k.get('r1', {})), hrow('帮某某钢构提 20 吨', '09:48', **k.get('r2', {})), hgrp('昨天'), hrow('盘螺 8 本周出库多少', '16:20', **k.get('r3', {}))]
GTAG = lambda t: '<span class="ctag g">%s</span>' % t
# ---------- L346
def f346(lite):
    a = FR('改前　历史列表：只能按时间翻', hist(R()), lite)
    b = FR('改后-1　长按一行：菜单「归到…」', hist(R(r2={'hl': True})) + MENU(300, [(P_FOLDER, '归到…', 1), (P_X, '删除', 0)]), lite)
    sh = sheet('<div class=sht2>归到…</div><div class=seg3><div class=on>客户</div><div>规格</div></div>' + ''.join('<div class=lrow><div class=a>%s</div><div class=n style="width:auto">%s</div></div>' % x for x in [('某某钢构', ''), ('某某建材', ''), ('某某机电', '')]) + '<div class=btnrow><span class=cwh>取消</span><span class=cpl>归到某某钢构</span></div>')
    c = FR('改后-2　归到客户或规格的选择半屏', hist(R(r2={'hl': True})) + sh, lite)
    flt = '<div class=cfil><span class=on>全部</span><span>某某钢构</span><span>三级螺纹 25</span></div>'
    d = FR('改后-3　归后：行带标签，顶部可按客户或规格筛', hist(R(r2={'tags': GTAG('某某钢构')}, r1={'tags': GTAG('三级螺纹 25')}), flt), lite)
    return [a, b], [c, d]
# ---------- L347
def f347(lite):
    STARS[0] = False
    a = FR('改前　历史列表：没有星标', hist(R()), lite)
    STARS[0] = True
    b = FR('改后-1　长按一行：菜单「星标」', hist(R(r1={'hl': True})) + MENU(224, [(P_STAR, '星标', 1), (P_FOLDER, '归到…', 0), (P_X, '删除', 0)]), lite)
    rows = [hgrp('星标', sv(P_STAR, '#B07828', 16, 1.8, '#E8C27A')), hrow('三级螺纹 25 还剩几吨', '10:12', star=True), hgrp('今天'), hrow('帮某某钢构提 20 吨', '09:48'), hgrp('昨天'), hrow('盘螺 8 本周出库多少', '16:20')]
    c = FR('改后-2　星标会话置顶成一组', hist(rows), lite)
    star = '<div class=cst>%s<b>3</b></div>' % sv(P_STAR, '#8A5E14', 22, 1.8, '#E8C27A')
    d = FR('改后-3　今天先办只加一个星标入口（首屏结构不变）', TOP() + hello() + ibx(None, quick=True) + star, lite)
    STARS[0] = False
    return [a, b], [c, d]
# ---------- L352
MEM = [('常用客户', '某某钢构'), ('常看规格', '三级螺纹 25'), ('习惯', '先看可用再提计划')]
def mem(rows=MEM):
    if not rows: return TOP() + hd('AI 记住的', '') + '<div style="text-align:center;margin-top:120px;font-size:14px;color:#5F6368">没有记住的内容</div>'
    rr = ''.join('<div class=fr><span style="flex:1;font-size:14px"><span style="color:#5F6368">%s：</span>%s</span><span class=st style="width:44px;height:44px;margin-right:-12px;display:flex;align-items:center;justify-content:center">%s</span></div>' % (t, x, sv(P_X, '#80848A', 16, 2)) for t, x in rows)
    return TOP() + hd('AI 记住的', '') + '<div class=cglass>%s</div>' % rr
ARM = '<div class=cbar><span class="cdg arm">再点一次<span class=cprog><i style="width:66%"></i></span></span></div>'
IDLE = lambda t: '<div class=cbar><span class=cwh>%s</span></div>' % t
def f352(lite):
    a = FR('改前　记忆页：只能逐行 ✕，没有清空', mem(), lite)
    b = FR('改后-1　底部「清空记忆」，点一次', mem() + IDLE('清空记忆'), lite)
    c = FR('改后-2　点一次后 3 秒内变「再点一次」，不弹对话框', mem() + ARM, lite)
    d = FR('改后-3　再点一次：清空，页面回到空状态', mem([]), lite)
    e = FR('改后-4　历史页「清空历史」同样 3 秒再点一次', hist(R()) + ARM, lite)
    return [a, b], [c, d], [e]
# ---------- L353
def imp(over=None):
    t = '<div class=dth><span class=a>磅单号</span><span class=a>规格</span><span class=n>重量（吨）</span></div>'
    rows = [('BD-1012-01', '三级螺纹 25', '20.000'), ('BD-1012-02', '三级螺纹 32', '12.500'), ('BD-1012-03', '盘螺 8', '6.000'), ('BD-1012-04', '三级螺纹 25', '18.000')]
    t += ''.join('<div class=dr3><span class=a>%s</span><span class=a>%s</span><span class=n>%s</span></div>' % r for r in rows)
    return TOP() + hd('导入发货表', '') + '<div class=dtot style="margin-top:8px">%s</div>' % cellsK(('可入库（车）', '12'), ('件数（件）', '96'), ('重量（吨）', '158.300')) + '<div style="height:8px"></div>' + t
def f353(lite):
    a = FR('改前　导入预览：直接「确认导入」，已有行被静默处理', imp() + '<div class=cbar><span class=cpl>确认导入</span></div>', lite)
    rows = ''.join('<div class=lrow><div class=a>%s</div><div class=n>%s</div><div class=n>%s</div></div>' % r for r in [('BD-1012-01', '20.000', '21.500'), ('BD-1012-02', '12.500', '12.000'), ('BD-1012-04', '18.000', '18.500'), ('BD-1012-05', '9.000', '9.500')])
    hdr = '<div class=lrow style="min-height:32px;font-size:12px;color:#5F6368"><div class=a>磅单号</div><div class=n>原（吨）</div><div class=n>新（吨）</div></div>'
    sh = sheet('<div class=sht2>将覆盖 4 行</div>' + cellsK(('覆盖（行）', '4'), ('新增（行）', '8'), ('跳过（行）', '3')) + '<div style="height:8px"></div>' + hdr + rows + '<div class=btnrow><span class=cwh>取消</span><span class=cpl>确认覆盖 4 行</span></div>')
    b = FR('改后-1　确认前提示将覆盖 N 行，列出原值与新值', imp() + sh, lite)
    c = FR('改后-2　完成态：覆盖与新增行数回报', TOP() + hd('导入发货表', '') + '<div class=dtot style="margin-top:16px">%s</div>' % cellsK(('已覆盖（行）', '4'), ('已新增（行）', '8'), ('已跳过（行）', '3')) + '<div class=cbar><span class=cpl>完成</span></div>', lite)
    return [a, b], [c]
def go(name, ttl, meta, fn, pick):
    r = list(fn(False)); rl = list(fn(True)); r = [list(x) for x in r]; rl = [list(x) for x in rl]
    save(name, ttl, meta, r + [pick(rl)])
go('L345-回退只回退对话', 'L345 回退只回退对话，不撤销已提交的计划与单据', '第一排改前｜改后-1；第二排改后-2｜改后-3；第三排 .lite 降级（改后-1｜改后-2）。', f345, lambda rl: [rl[0][1], rl[1][0]])
go('L346-归到客户或规格', 'L346 普通会话归到某客户或某规格', '第一排改前｜改后-1；第二排改后-2｜改后-3；第三排 .lite 降级（改后-2｜改后-3）。', f346, lambda rl: [rl[1][0], rl[1][1]])
go('L347-星标会话', 'L347 会话星标置顶，今天先办可直达', '第一排改前｜改后-1；第二排改后-2｜改后-3；第三排 .lite 降级（改后-1｜改后-3）。', f347, lambda rl: [rl[0][1], rl[1][1]])
r = [list(x) for x in f352(False)]; rl = [list(x) for x in f352(True)]
save('L352-三秒再点一次', 'L352 破坏性操作「3 秒内再点一次」，不弹对话框', '第一排改前｜改后-1；第二排改后-2｜改后-3；第三排改后-4｜.lite 降级（改后-2）。', r[:2] + [r[2] + [rl[1][0]]])
r = [list(x) for x in f353(False)]; rl = [list(x) for x in f353(True)]
save('L353-覆盖提示', 'L353 覆盖已有行前提示「将覆盖 N 行」', '第一排改前｜改后-1；第二排改后-2｜.lite 降级（改后-1）。', [r[0], r[1] + [rl[0][1]]])
