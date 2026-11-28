# -*- coding: utf-8 -*-
"""问113-P5（批 D）圆角 6 档、同心嵌套、左色条改圆点：改前｜改后。"""
import io, os, sys, hashlib
import gen113 as g
import gen113b as b

R = g.R

LAD = [  # 档, 值, 用在
    ('卡', 44, '玻璃卡、半屏上沿'), ('面板', 32, '卡内面板、气泡'), ('输入框', 24, '输入、搜索条'),
    ('图标底', 16, '图标方块、行内着色条'), ('小标签', 8, '角标、徽章小方块'), ('胶囊', 999, '按钮、芯片、分段')]

CSS = '''
.PB,.PA{background:#F6F5F2;color:#1F1E1D}
.PB .page,.PA .page{padding:8rpx 32rpx 0}
.pn{position:relative;background:linear-gradient(180deg,rgba(255,255,255,.80),rgba(255,255,255,.58));box-shadow:inset 0 2rpx 0 #fff,0 0 0 .5px rgba(60,50,40,.10),0 12rpx 32rpx rgba(40,30,20,.08)}
.ttl{font-size:32rpx;font-weight:600;margin:24rpx 0 16rpx}
.ttl.f{margin-top:8rpx}
/* ---- 会话页 ---- */
.um{margin:16rpx 0 0 auto;width:fit-content;max-width:78%;padding:24rpx 32rpx;font-size:28rpx;line-height:44rpx;background:rgba(255,255,255,.72)}
.ab{margin-top:24rpx;padding:24rpx 32rpx}
.ab .tx{font-size:28rpx;line-height:44rpx}
.dp{margin-top:16rpx;padding:16rpx;display:flex;gap:8rpx}
.dp .c{flex:1;padding:8rpx 16rpx;background:rgba(255,255,255,.7)}
.dp .k{font-size:24rpx;color:#6B655C}
.dp .v{font-size:40rpx;font-weight:600;margin-top:4rpx}
.chips{display:flex;gap:16rpx;margin-top:16rpx}
.chip{height:56rpx;padding:0 24rpx;display:flex;align-items:center;font-size:24rpx;background:rgba(66,146,150,.16);color:#1F5A5C;box-shadow:inset 0 0 0 .5px rgba(66,146,150,.4)}
.ico{width:56rpx;height:56rpx;display:flex;align-items:center;justify-content:center;background:rgba(66,146,150,.18)}
.ico i{display:block;width:24rpx;height:24rpx;border:3rpx solid #1F5A5C;border-radius:50%}
.inp{margin-top:16rpx;height:88rpx;padding:0 24rpx;display:flex;align-items:center;gap:16rpx;font-size:28rpx;color:#6B655C;background:rgba(255,255,255,.7);box-shadow:inset 0 0 0 .5px rgba(60,50,40,.18)}
.dotc{display:inline-block;width:16rpx;height:16rpx;border-radius:50%;background:rgba(66,146,150,.85);box-shadow:0 0 0 4rpx rgba(66,146,150,.22);flex:none}
.dotr{display:inline-block;width:16rpx;height:16rpx;border-radius:50%;background:#B05848;box-shadow:0 0 0 4rpx rgba(176,88,72,.20);flex:none}
.rowl{display:flex;align-items:center;gap:16rpx}
/* ---- 请求页本次改动 ---- */
.sum{padding:24rpx 32rpx 8rpx}
.df{display:flex;align-items:center;padding:16rpx 0;font-size:24rpx}
.df+.df{box-shadow:0 -.5px 0 rgba(60,50,40,.14)}
.dl{width:140rpx;color:#6B655C;flex:none;font-size:24rpx}
.dv{flex:1;font-size:28rpx;font-weight:600}
.tag{height:40rpx;padding:0 12rpx;display:inline-flex;align-items:center;font-size:24rpx;background:rgba(70,76,82,.10);margin-left:16rpx}
.btnrow{display:flex;gap:16rpx;margin:24rpx 0 32rpx}
.btn{flex:1;height:88rpx;display:flex;align-items:center;justify-content:center;font-size:28rpx;font-weight:600}
.btn.p{background:linear-gradient(180deg,rgba(92,170,172,.55),rgba(66,146,150,.35));color:#164547;box-shadow:inset 0 2rpx 0 rgba(255,255,255,.7),inset 0 0 0 .5px rgba(66,146,150,.5)}
.btn.s{background:rgba(255,255,255,.7);box-shadow:inset 0 0 0 .5px rgba(60,50,40,.2)}
'''

# 改前（实机值）与改后（6 档）差异只在这几条
BEF = '''
.PB .um{border-radius:36rpx}
.PB .um.rl,.PB .ab.rl{border-left:6rpx solid rgba(66,146,150,.65)}
.PB .ab{border-radius:36rpx}
.PB .dp{border-radius:28rpx}
.PB .dp .c{border-radius:20rpx}
.PB .chip{border-radius:999px}
.PB .ico{border-radius:20rpx}
.PB .inp{border-radius:22rpx}
.PB .sum{border-radius:44rpx}
.PB .df.money{padding-left:16rpx;margin-left:-16rpx;border-left:4rpx solid #B05848}
.PB .df.tint{background:rgba(176,88,72,.14);border-radius:12rpx;padding-left:16rpx}
.PB .tag{border-radius:10rpx}
.PB .btn{border-radius:999px}
'''
AFT = '''
.PA .um{border-radius:32rpx}
.PA .ab{border-radius:32rpx}
.PA .dp{border-radius:16rpx}
.PA .dp .c{border-radius:8rpx}
.PA .chip{border-radius:999px}
.PA .ico{border-radius:16rpx}
.PA .inp{border-radius:24rpx}
.PA .sum{border-radius:44rpx}
.PA .df.tint{background:rgba(176,88,72,.14);border-radius:16rpx;padding-left:16rpx}
.PA .tag{border-radius:8rpx}
.PA .btn{border-radius:999px}
.PA .df.money .dv{color:#9B3F32}
'''

STAGE = '''
.phone{min-height:0!important;padding-bottom:110px}
.stage{padding:28px 36px 40px}
.row{margin-top:20px}
.col{padding:0 40px}
.capb{white-space:nowrap}
.lg{margin-top:28px;font-size:13px;color:#21201c;line-height:1.55}
.lg h3{font-size:15px;margin-bottom:8px}
.lg table{border-collapse:collapse;width:100%}
.lg td,.lg th{padding:6px 10px;text-align:left;vertical-align:top;border-bottom:0.5px solid #cfceca}
.lg th{font-size:12px;color:#63635e;font-weight:600}
.lg td.n{width:34px}
.lg td.n b{display:inline-block;width:22px;height:22px;border-radius:50%;background:#1F5A5C;color:#fff;text-align:center;line-height:22px;font-size:12px}
.lad{display:flex;gap:28px;margin-top:24px;align-items:flex-start}
.lad .it{text-align:center;font-size:12px;color:#21201c;width:118px}
.lad .sh{background:linear-gradient(180deg,#fff,#EDEBE6);box-shadow:inset 0 0 0 .5px rgba(60,50,40,.3);margin:0 auto 8px}
.cc{display:flex;gap:40px;align-items:center;margin-top:20px}
.cc .o{background:#EFEDE8;box-shadow:inset 0 0 0 .5px rgba(60,50,40,.35);display:flex;align-items:center;justify-content:center}
.cc .m{background:#E2DFD8;box-shadow:inset 0 0 0 .5px rgba(60,50,40,.35);display:flex;align-items:center;justify-content:center}
.cc .i{background:#D3CFC6;box-shadow:inset 0 0 0 .5px rgba(60,50,40,.35)}
.cc .t{font-size:12.5px;line-height:1.6;color:#21201c}
.ok{color:#2f6b4a}.bad{color:#9a3a30}
'''


def sess(mode, badges):
    dn = (lambda n: ' data-n="%d"' % n) if badges else (lambda n: '')
    rl = ' rl' if mode == 'B' else ''
    bar_dot = '<span class="dotc"></span>' if mode == 'A' else ''
    h = '<div class="phone P%s"><div class="scr">' % mode + g.sbar() + '<div class="page">'
    h += '<div class="ttl f">会话记录</div>'
    h += '<div class="um pn%s"%s><div class="rowl">%s<span>本月太原到货吨数多少</span></div></div>' % (rl, dn(1), bar_dot)
    h += '<div class="ab pn%s"%s><div class="rowl">%s<div class="tx">本月到货共 31.205 吨，已核对。</div></div>' % (rl, dn(2), bar_dot)
    h += '<div class="dp pn"%s><div class="c"%s><div class="k">到货（吨）</div><div class="v">31.205</div></div><div class="c"><div class="k">车数（辆）</div><div class="v">2</div></div></div>' % (dn(3), dn(4))
    h += '<div class="chips"><div class="chip">查看明细</div><div class="chip">导出</div><div class="ico"%s><i></i></div></div></div>' % dn(5)
    h += '<div class="inp pn"%s><span>继续提问</span></div>' % dn(6)
    h += '<div style="height:60px"></div></div></div>' + g.tabbar('x') + '</div>'
    return h


def req(mode, badges):
    dn = (lambda n: ' data-n="%d"' % n) if badges else (lambda n: '')
    h = '<div class="phone P%s"><div class="scr">' % mode + g.sbar() + '<div class="page">'
    h += '<div class="ttl f">本次改动</div>'
    h += '<div class="sum pn"%s>' % dn(7)
    h += '<div class="df"><div class="dl">吨数</div><div class="dv">12.000 → 9.000 吨</div></div>'
    h += '<div class="df"><div class="dl">提货日期</div><div class="dv">10-27 → 10-29</div></div>'
    if mode == 'B':
        h += '<div class="df money"%s><div class="dl">金额（元）</div><div class="dv">105,979.97</div></div>' % dn(8)
    else:
        h += '<div class="df money"><div class="dl">金额（元）</div><div class="dv rowl"%s><span class="dotr"></span><span>105,979.97</span></div></div>' % dn(8)
    h += '<div class="df tint"%s><div class="dl">毛利（元）</div><div class="dv">−2,120.18</div><span class="tag"%s>暂估</span></div>' % (dn(9), dn(10))
    h += '</div>'
    h += '<div class="btnrow"><div class="btn s">取消</div><div class="btn p">提交</div></div>'
    h += '<div style="height:60px"></div></div></div>' + g.tabbar('x') + '</div>'
    return h


def ladder():
    h = '<div class="lad">'
    for nm, v, use in LAD:
        w = 96 if v != 999 else 96
        hh = 64
        rad = '%dpx' % (v // 2) if v != 999 else '999px'
        if v == 44: w, hh = 104, 72
        h += '<div class="it"><div class="sh" style="width:%dpx;height:%dpx;border-radius:%s"></div><b>%s　%s</b><br>%s</div>' % (
            w, hh, rad, nm, '999rpx' if v == 999 else '%drpx' % v, use)
    return h + '</div>'


def concentric():
    # 外 44，内距 16，中 32（期望 28，差 4 在容差内），中距 16，内 16（精确）
    s = 0.5
    return ('<div class="cc"><div class="o" style="width:%gpx;height:%gpx;border-radius:%gpx"><div class="m" style="width:%gpx;height:%gpx;border-radius:%gpx;padding:%gpx"><div class="i" style="width:100%%;height:100%%;border-radius:%gpx"></div></div></div>'
            '<div class="t"><b>同心公式</b>　外 ＝ 内 ＋ 间距，内圆角最小取 8rpx<br>'
            '外 44rpx → 间距 16rpx → 中 32rpx（算得 28，取档 32，差 4rpx 在容差内）<br>'
            '中 32rpx → 间距 16rpx → 内 16rpx（精确）<br>'
            '胶囊套胶囊：外 999rpx 内 999rpx，间距 8rpx，不改</div></div>') % (
        260 * 1, 260 * 1, 44 * s * 2, 190, 190, 32 * s * 2, 16 * s * 2, 16 * s * 2)


def build_p5():
    css = R(CSS + BEF + AFT) + b.P4_STYLE.replace('.PU', '.PA').replace('.PB .tabw{display:none}', '') + g.BASE_CSS * 0 + STAGE
    cols = ''
    cols += '<div class="col">%s<div class="capb">会话页　改前（实机）</div></div>' % sess('B', True)
    cols += '<div class="col">%s<div class="capb">会话页　改后（6 档＋圆点）</div></div>' % sess('A', True)
    cols += '<div class="col">%s<div class="capb">请求页　改前（实机）</div></div>' % req('B', True)
    cols += '<div class="col">%s<div class="capb">请求页　改后（6 档＋圆点）</div></div>' % req('A', True)
    rows = [
        (1, '会话页　我的问句 .um', '圆角 36rpx；整轮被选中时左侧 6rpx 青瓷竖线', '圆角 32rpx（面板档）；竖线改为行首 16rpx 青瓷圆点，染色玻璃色 rgba(66,146,150,.85)'),
        (2, '会话页　回答块 .ab', '圆角 36rpx；左侧 6rpx 青瓷竖线（同 .rl）', '圆角 32rpx；行首 16rpx 青瓷圆点，竖线去掉'),
        (3, '会话页　数格面板', '圆角 28rpx；内距 16rpx', '圆角 16rpx；与外层 32 差 16rpx，同心'),
        (4, '会话页　数格单元', '圆角 20rpx', '圆角 8rpx（小标签档）；外 16 减内距 8 得 8，精确'),
        (5, '会话页　图标底', '圆角 20rpx', '圆角 16rpx（图标档）'),
        (6, '会话页　输入条', '圆角 22rpx', '圆角 24rpx（输入档）'),
        (7, '请求页　本次改动汇总卡', '圆角 44rpx', '不变（卡档）'),
        (8, '请求页　金额行 .df.money', '左侧 4rpx 红线，缩进 16rpx', '去红线；行首 16rpx 红点＋金额数字红字（红色阶沿用现 --red，Radix 换色走批 F）；审批页、详情页的同类行已是红染色底，不再有线'),
        (9, '请求页　毛利行（审批页、详情页同款红染色底）', '圆角 12rpx', '圆角 16rpx（图标档，取最近一档；拿不准项 3）'),
        (10, '请求页　暂估小标签', '圆角 10rpx', '圆角 8rpx（小标签档）'),
    ]
    leg = '<div class="lg"><h3>每处的数值（屏外标注；圆标对应屏上编号）</h3><table><tr><th></th><th>位置</th><th>改前（实机）</th><th>改后</th></tr>'
    for n, w, x, y in rows:
        leg += '<tr><td class="n"><b>%d</b></td><td>%s</td><td>%s</td><td>%s</td></tr>' % (n, w, x, y)
    leg += '</table></div>'
    leg += '<div class="lg"><h3>六档圆角（屏外）</h3>' + ladder() + '</div>'
    leg += '<div class="lg"><h3>嵌套同心圆角（屏外）</h3>' + concentric() + '</div>'
    leg += ('<div class="lg"><h3>不在本图、仍须处理的圆角（屏外）</h3>'
            '现有 85 种圆角收敛到 6 档，常见的并档：20、22 并 24 或 16（按用途），28、36、40 并 32 或 44（按外壳或面板），10、12 并 8 或 16，14 并 16，46、48 并 44。'
            '玻璃卡 44rpx（V2 定稿）、底栏 58 与药丸 50 的已同心关系不改；闻喜库、看板首屏、客户现货首屏不动。数值为示意，落地时逐处按用途定档。</div>')
    html = ('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>问113-P5 圆角六档与左色条</title><style>%s%s%s%s</style></head><body><div class="stage">'
            '<div class="h1">问113-P5（批 D）　圆角收敛到 6 档、嵌套同心、左色条改圆点　改前｜改后</div>'
            '<div class="sub">页面、卡片、底栏底色与材质照实机原样；只改圆角值和左色条。示例数据为编的示意。每处数值见下表，不进手机屏。</div>'
            '<div class="row" style="display:flex">%s</div>%s</div>%s</body></html>') % (g.TOK_SAND, g.BASE_CSS, g.STAGE_CSS, css, cols, leg, g.BADGE_JS)
    return html


if __name__ == '__main__':
    p = g.shot(build_p5(), '问113-P5-圆角六档与左色条', 2300, 1800)
    g.autocrop(p)
    print(p, hashlib.md5(open(p, 'rb').read()).hexdigest())
