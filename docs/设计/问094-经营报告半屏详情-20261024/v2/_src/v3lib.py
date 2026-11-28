# -*- coding: utf-8 -*-
# 问111-B：问094 经营报告 v2 半屏重做（共用玻璃材质 + 讲解版式）。只出预览，不碰小程序代码。
# 材质一律引用 问111/_共用/glass_sheet.css（.gs / .gs-pane / .gs.lite），本文件不另写、不改该材质。
import io, os, sys, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sheets2 import *

GLASS_REL = '../../../../问111-半屏液态玻璃与讲解版式-20261025/_共用/glass_sheet.css'
GLASS_ABS = '/Users/machao/Desktop/小程序-新主体/docs/设计/问111-半屏液态玻璃与讲解版式-20261025/_共用/glass_sheet.css'
H3 = os.path.join(OUT2, '_src', 'html')
POS = '#2D7478'; NEG = '#A4553F'
SEGC = ['#3C8788', '#6BB0AF', '#9CCBCA', '#C3DDDC', '#DADFDF']

CSS3 = CSS2 + u"""
/* ---- 问111-B：半屏版式（材质见共用 glass_sheet.css）---- */
.scrim{background:rgba(20,22,26,.18)}
.shw{position:absolute;left:0;right:0;bottom:0;z-index:8}
.gs{padding:0 16px 0;font-variant-numeric:tabular-nums}
.gs.exp{height:560px;display:flex;flex-direction:column}
.gs .grab{width:36px;height:5px;border-radius:3px;background:rgba(60,66,72,.28);margin:8px auto 0}
.gs .sh3{display:flex;align-items:baseline;justify-content:space-between;height:36px;padding-top:6px}
.gs .sh3 h1{font-size:17px;font-weight:600;color:#2A2F34}
.gs .sh3 .per{font-size:11px;color:#5F6368;white-space:nowrap}
.gs .sc3{position:relative}
.gs.exp .sc3{flex:1;overflow:hidden}
.gs .up{color:%(POS)s}.gs .dn{color:%(NEG)s}
.gs .ng{display:flex;padding:10px 12px 10px;margin-bottom:8px}
.gs .ng .nc{padding-left:12px;border-left:1px solid rgba(60,66,72,.12);min-width:0}
.gs .ng .nc:first-child{padding-left:0;border-left:0}
.gs .ng i{display:block;font-style:normal;font-size:11px;line-height:16px;color:#5F6368;white-space:nowrap}
.gs .ng b{display:block;font-size:18px;line-height:28px;font-weight:600;color:#25272A;white-space:nowrap}
.gs .ng .nc.df b{font-size:21px;line-height:28px}
.gs .ng.two .nc b{font-size:16px}
.gs .ng.sm .nc b{font-size:15px}
.gs .ng.sm .nc.df b{font-size:16px}
.gs .eg{display:flex;align-items:flex-end;column-gap:6px;white-space:nowrap}
.gs .bh{display:flex;align-items:center;justify-content:space-between;height:28px;padding:0 2px}
.gs .bh b{font-size:12px;font-weight:600;color:#43464A}
.gs .hit{padding:8px 6px;margin:-8px -6px;display:inline-flex;align-items:center}
.gs .chip3{display:inline-flex;align-items:center;height:28px;padding:0 12px;border-radius:14px;font-size:12px;font-weight:600;color:#2F5E60;background:rgba(255,255,255,.55);box-shadow:0 1px 0 rgba(255,255,255,.9) inset,0 0 0 1px rgba(255,255,255,.6) inset;white-space:nowrap}
.gs .eq{padding:10px 12px;margin-bottom:8px;display:flex;flex-wrap:wrap;align-items:flex-end;column-gap:6px;row-gap:6px}
.gs .eq+.eq{margin-top:-4px}
.gs .eb{min-width:0;text-align:left}
.gs .eb i{display:block;font-style:normal;font-size:10px;line-height:14px;color:#5F6368;white-space:nowrap}
.gs .eb b{display:block;font-size:14px;line-height:20px;font-weight:600;color:#25272A;white-space:nowrap}
.gs .eo{font-size:14px;line-height:20px;color:#5F6368;padding-bottom:0;white-space:nowrap}
.gs .eo.eqs{color:#25272A;font-weight:600}
.gs .ah3{display:flex;align-items:center;gap:8px;height:28px;padding:0 2px}
.gs .ah3 b{font-size:12px;font-weight:600;color:#43464A}
.gs .ah3 .st{font-size:11px;color:#5F6368}
.gs .ah3 .lk{margin-left:auto;font-size:12px;font-weight:600;color:#2F5E60;white-space:nowrap}
.gs .ah3 .lk.off{opacity:.42}
.gs .aiq{font-size:14px;line-height:20px;color:#25272A;margin:2px 2px 8px;min-height:20px}
.gs .aiq b{font-weight:600}
.gs .gfx{padding:10px 12px;margin-bottom:8px}
.gs .dr{display:flex;align-items:center;height:26px}
.gs .dr .dl{flex:none;font-size:11px;color:#43464A;white-space:nowrap}
.gs .dr .dp{position:relative;flex:1;height:26px}
.gs .dr .dp i.axl{position:absolute;top:0;bottom:0;width:1px;background:rgba(60,66,72,.30)}
.gs .dr .dp i.br{position:absolute;top:7px;height:12px;border-radius:6px}
.gs .dr .dp i.br.p{background:linear-gradient(90deg,#8CC3C2,#3C8788)}
.gs .dr .dp i.br.n{background:linear-gradient(270deg,#D08A72,%(NEG)s)}
.gs .dr .dp b{position:absolute;top:0;line-height:26px;font-size:12px;font-weight:600;white-space:nowrap}
.gs .dr .dp b em{font-style:normal;font-weight:400;font-size:10px;color:#5F6368;margin-left:2px}
.gs .dr.tot{margin-top:4px;border-top:1px solid rgba(60,66,72,.14);padding-top:4px;height:30px}
.gs .dr.tot .dl{font-weight:600;color:#25272A}
.gs .stk{display:flex;gap:2px;height:14px;border-radius:7px;overflow:hidden;margin:6px 0 8px}
.gs .stk i{display:block;height:14px}
.gs .lg{display:flex;gap:8px}
.gs .lg div{flex:1;min-width:0}
.gs .lg span{display:flex;align-items:center;font-size:10.5px;color:#43464A;white-space:nowrap;line-height:16px}
.gs .lg span i{display:inline-block;width:8px;height:8px;border-radius:4px;margin-right:4px;flex:none}
.gs .lg b{display:block;font-size:13px;line-height:18px;font-weight:600;color:#25272A;padding-left:12px}
.gs .pg{display:flex;align-items:center;height:26px}
.gs .pg .dl{flex:none;font-size:11px;color:#43464A;white-space:nowrap}
.gs .pg .tk{position:relative;flex:1;height:10px;border-radius:5px;background:rgba(60,66,72,.10)}
.gs .pg .tk i.fl{position:absolute;left:0;top:0;bottom:0;border-radius:5px;background:linear-gradient(90deg,#8CC3C2,#3C8788)}
.gs .pg .tk i.mk{position:absolute;top:-5px;bottom:-5px;width:2px;background:rgba(60,66,72,.45)}
.gs .pg b{flex:none;width:76px;text-align:right;font-size:12px;font-weight:600;color:#25272A;white-space:nowrap}
.gs .mkc{font-size:10px;color:#5F6368;position:relative;height:14px}
.gs .mkc span{position:absolute;transform:translateX(-50%%);white-space:nowrap}
.gs .mc{position:relative;display:flex;align-items:flex-end;gap:8px;height:72px;padding-top:14px}
.gs .mc div{flex:1;position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%%;font-size:9px;color:#5F6368}
.gs .mc em{display:block;width:100%%;border-radius:5px 5px 2px 2px;background:linear-gradient(180deg,#9CCBCA,#6BB0AF)}
.gs .mc div.on em{background:linear-gradient(180deg,#5BA7A6,#3C8788)}
.gs .mc div b{position:absolute;top:-14px;font-size:10px;color:#2D7478;white-space:nowrap}
.gs .mc .avg{position:absolute;left:0;right:0;border-top:1px dashed rgba(60,66,72,.45);flex:none;height:0}
.gs .mc .avg span{position:absolute;right:0;top:-14px;font-size:9px;color:#5F6368;background:none}
.gs .fold3{display:flex;align-items:center;justify-content:space-between;height:44px;font-size:13px;font-weight:600;color:#2F5E60;border-top:1px solid rgba(60,66,72,.10)}
.gs .bb3{padding:6px 0 24px;display:flex;flex:none}
.gs .btn3{flex:1;height:44px;border-radius:22px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600;color:#2F5E60;background:linear-gradient(158deg,rgba(92,170,172,.38),rgba(66,146,150,.20) 52%%,rgba(255,255,255,.40));box-shadow:0 1px 0 rgba(255,255,255,.95) inset,0 0 0 1px rgba(255,255,255,.7) inset}
.gs .home3{position:absolute!important;left:50%%;bottom:8px;width:134px;height:5px;margin-left:-67px;border-radius:3px;background:rgba(30,32,36,.55)}
.gs .sc3 .tbl{padding-bottom:6px}.gs .sc3 .sec{height:22px;line-height:22px;margin:4px 0 0;font-size:13px;font-weight:600;color:#43464A}
.gs .sc3 .tr.hl{background:rgba(60,66,72,.05)}
.gs .sc3 .bars em{background:linear-gradient(180deg,#9CCBCA,#6BB0AF);border:0}
.gs .sc3 .bars div.on em{background:linear-gradient(180deg,#5BA7A6,#3C8788)}
.gs.lite .btn3,.gs.lite .chip3{background:#EEF1F0;box-shadow:none}
.gs.lite .gfx,.gs.lite .eq,.gs.lite .ng{background:#F4F3F0}
""" % dict(POS=POS, NEG=NEG)

# ---------------- 估宽、格式 ----------------
def est(s, px, bold=False):
    w = 0.0
    for ch in s:
        if ord(ch) > 0x2E80: w += px
        elif ch in ',.': w += px * .30
        elif ch.isdigit(): w += px * .60
        else: w += px * .62
    return w * (1.04 if bold else 1)

def nrm(s):
    return float(s.replace(',', '').replace('+', '').replace('−', '-').replace('%', '').replace(' ', ''))

def hl_nums(s):
    return re.sub(r'([+−]?\d[\d,]*\.?\d*%?)', r'<b>\1</b>', esc(s))

# ---------------- 组件 ----------------
def numgrid(cells, two=False):
    ws = []
    for j, c in enumerate(cells):
        df = (j == 2 and not two and len(cells) == 3)
        npx = 21 if df else (16 if two else 18)
        ws.append(max(est(c[0], 11), est(c[1], npx, True)) + 12)
    tot = sum(ws)
    sm = tot > 300 and not two
    html = ''
    for j, c in enumerate(cells):
        df = (j == 2 and not two and len(cells) == 3)
        html += '<div class="nc%s" style="flex:%.2f 1 0"><i>%s</i><b class="%s">%s</b></div>' % (' df' if df else '', ws[j], esc(c[0]), c[2] if len(c) > 2 else '', esc(c[1]))
    return '<div class="gs-pane ng%s%s">%s</div>' % (' two' if two else '', ' sm' if sm else '', html)

def EQ(*tokens, **kw):
    """tokens: ('b', 标签, 文本, 颜色类) 或 ('o', 符号)。kw: factor（右式乘数，如 万元 1e-4、百分 100）、tol、exact。"""
    return dict(tokens=list(tokens), factor=kw.get('factor', 1.0), tol=kw.get('tol', 0.005), exact=kw.get('exact', True))

def B(label, text, cls=''):
    return ('b', label, text, cls)

def O(op):
    return ('o', op)

def eq_html(e):
    parts = []; pend = ''
    for t in e['tokens']:
        if t[0] == 'b':
            h = '<div class="eb"><i>%s</i><b class="%s">%s</b></div>' % (esc(t[1]), t[3], esc(t[2]))
            parts.append(pend + h); pend = ''
        elif t[1] in ('）',):
            parts[-1] = parts[-1] + '<div class="eo">%s</div>' % esc(t[1])
        else:
            pend += '<div class="eo%s">%s</div>' % (' eqs' if t[1] == '＝' else '', esc(t[1]))
    # 符号与其后的数块同组；最前一块独立
    out = ''.join('<div class="eg">%s</div>' % p for p in parts)
    return '<div class="gs-pane eq">%s</div>' % out

def eq_eval(e):
    """按屏幕上的字符串回算：返回 (左, 右×factor)。"""
    toks = e['tokens']; i = [k for k, t in enumerate(toks) if t[0] == 'o' and t[1] == '＝'][0]
    def val(ts):
        ex = ''
        for t in ts:
            if t[0] == 'b': ex += '(%r)' % nrm(t[2])
            else: ex += {'−': '-', '×': '*', '÷': '/', '+': '+', '（': '(', '）': ')'}[t[1]]
        return eval(ex)
    return val(toks[:i]), val(toks[i + 1:]) * e['factor']

def _sgn_txt(v, f, plus=True):
    return ('+' if (v > 0 and plus) else ('−' if v < 0 else '')) + f(abs(v))

def chart_div(items, total, f, unit, labw=56, W=335):
    """以 0 为轴的发散条。items [(标签, 数值)]，total 为合计（＝差）。f：绝对值格式化。"""
    plot = W - labw
    vals = [v for _, v in items] + [total]
    P = max([v for v in vals if v > 0] or [0]); N = max([-v for v in vals if v < 0] or [0])
    R = 66
    Rl = R if N > 0 else 6; Rr = R if P > 0 else 6
    sc = (plot - Rl - Rr) / float(P + N)
    ax = Rl + N * sc
    def row(lab, v, tot=False):
        w = max(3.0, abs(v) * sc)
        cls = 'up' if v > 0 else ('dn' if v < 0 else '')
        txt = _sgn_txt(v, f)
        un = '<em>%s</em>' % esc(unit) if tot else ''
        if v >= 0:
            bar = '<i class="br p" style="left:%.1fpx;width:%.1fpx"></i>' % (ax, w)
            tail = '<b class="%s" style="left:%.1fpx">%s%s</b>' % (cls, ax + w + 5, esc(txt), un)
        else:
            bar = '<i class="br n" style="left:%.1fpx;width:%.1fpx"></i>' % (ax - w, w)
            tail = '<b class="%s" style="right:%.1fpx">%s%s</b>' % (cls, plot - (ax - w - 5), esc(txt), un)
        return '<div class="dr%s"><span class="dl" style="width:%dpx">%s</span><div class="dp"><i class="axl" style="left:%.1fpx"></i>%s%s</div></div>' % (' tot' if tot else '', labw, esc(lab), ax, bar, tail)
    h = ''.join(row(l, v) for l, v in items) + row('合计＝差', total, True)
    return h, dict(kind='div', vals=[v for _, v in items], total=total)

def chart_hbar(items, f, labw=56, W=335, unit=''):
    plot = W - labw; R = 70
    M_ = max(v for _, v in items) or 1
    sc = (plot - R) / float(M_)
    h = ''
    for l, v in items:
        w = max(3.0, v * sc)
        h += '<div class="dr"><span class="dl" style="width:%dpx">%s</span><div class="dp"><i class="axl" style="left:0"></i><i class="br p" style="left:0;width:%.1fpx"></i><b style="left:%.1fpx">%s<em>%s</em></b></div></div>' % (labw, esc(l), w, w + 5, esc(f(v)), esc(unit))
    return h, dict(kind='hbar', vals=[v for _, v in items])

def chart_stack(segs, f=None):
    """构成条。segs [(名称, 数值, 显示文本)]，宽度按数值比例。"""
    tot = float(sum(v for _, v, _ in segs))
    bar = ''.join('<i style="width:%.2f%%;background:%s"></i>' % (v / tot * 100, SEGC[k % 5]) for k, (_, v, _) in enumerate(segs))
    lg = ''.join('<div><span><i style="background:%s"></i>%s</span><b>%s</b></div>' % (SEGC[k % 5], esc(n), esc(t)) for k, (n, v, t) in enumerate(segs))
    return '<div class="stk">%s</div><div class="lg">%s</div>' % (bar, lg), dict(kind='stack', vals=[v for _, v, _ in segs])

def chart_prog(rows, mark=None, mark_label='', labw=56):
    """进度轴。rows [(标签, 比例0..1, 尾文本)]；mark 为 0..1 的刻度。"""
    h = ''
    for l, r, t in rows:
        mk = '<i class="mk" style="left:%.2f%%"></i>' % (mark * 100) if mark is not None else ''
        h += '<div class="pg"><span class="dl" style="width:%dpx">%s</span><div class="tk"><i class="fl" style="width:%.2f%%"></i>%s</div><b>%s</b></div>' % (labw, esc(l), min(1.0, r) * 100, mk, esc(t))
    if mark is not None and mark_label:
        h += '<div class="mkc"><span style="left:calc(%dpx + (100%% - %dpx - 76px) * %.4f)">%s</span></div>' % (labw, labw, mark, esc(mark_label))
    return h, dict(kind='prog', vals=[r for _, r, _ in rows])

def chart_mini(vals, labels, avg, last_txt, avg_label='均值'):
    mx = float(max(vals)); H = 44
    cols = ''
    for k, (v, l) in enumerate(zip(vals, labels)):
        on = (k == len(vals) - 1)
        cols += '<div class="%s">%s<em style="height:%.1fpx"></em>%s</div>' % ('on' if on else '', '<b>%s</b>' % esc(last_txt) if on else '', v / mx * H, esc(l))
    # 均值线位置：柱区底部留 12px 给标签
    ay = 12 + avg / mx * H
    return ('<div class="mc">%s<div class="avg" style="bottom:%.1fpx"><span>%s</span></div></div>' % (cols, ay, esc(avg_label)), dict(kind='mini', vals=list(vals)))

# ---------------- 半屏 ----------------
def sheet3(V, S, state='ok', expanded=False, per=None, cmpper=None, lite=False):
    ptxt = '%s 比 %s' % (per, cmpper)
    ng = numgrid(S['cells'])
    docs = '<a class="hit"><span class="chip3">单据 ›</span></a>'
    eqs = ''.join(eq_html(e) for e in V['eq'])
    fm = '<div class="bh"><b>怎么来的</b>%s</div>%s' % (docs, eqs)
    if state == 'ok':
        head = '<div class="ah3"><span class="spark">AI</span><b>为什么</b><a class="lk hit">问 AI ›</a></div>'; q = V['ai']
    elif state == 'fail':
        head = '<div class="ah3"><b>为什么</b><span class="st">AI 暂不可用</span><a class="lk hit">重试 ›</a></div>'; q = V['prog']
    else:
        head = '<div class="ah3"><b>为什么</b><span class="st">今日额度用尽</span><a class="lk off hit">问 AI ›</a></div>'; q = V['prog']
    gfx = V['chart_html']
    if state == 'quota':
        qh, _ = chart_prog([('今日已用', 1.0, '20 / 20 次')], None, '')
        gfx += '<div style="border-top:1px solid rgba(60,66,72,.12);margin-top:4px;padding-top:2px">%s</div><div class="mkc" style="height:16px"><span style="left:0;transform:none">恢复时刻 明早 0:00</span></div>' % qh
    gfx = '<div class="gs-pane gfx">%s</div>' % gfx
    aiq = '<div class="aiq"%s>%s</div>' % (' style="font-size:13px"' if len(q) > 24 else '', hl_nums(q))
    g2 = numgrid(V['grid2'], True) if V.get('grid2') else ''
    fold_label = S['fold'][0] + (' ⌄' if expanded else ' ›')
    fold = '<div class="fold3"><span>%s</span></div>' % esc(fold_label)
    tbl = ''.join(render_item(it) for it in S['fold'][1]) if expanded else ''
    exp = ' exp' if expanded else ''
    return ('<div class="shw"><div class="gs%s%s" id="sheet"><div class="grab"></div><div class="sh3"><h1>%s</h1><span class="per">%s</span></div>'
            '<div class="sc3" id="sc">%s%s%s%s%s%s%s</div><div class="bb3"><span class="btn3">%s</span></div><div class="home3"></div></div></div>') % (
        ' lite' if lite else '', exp, esc(S['title']), esc(ptxt), ng, fm, head, aiq, gfx, g2, fold + tbl, esc(S['main']))

def page3(V, S, state='ok', lite=False, expanded=False, period='本周', unit=None, probe=False, home=None, label=''):
    pt, ct, _ = PER[period]
    under = home if home is not None else ''
    tabs = ['上周', '本周', '本月'] if unit else ['本周', '上周', '本月', '自选']
    segs = ''.join('<span class="%s">%s</span>' % ('on' if s == period else '', s) for s in tabs)
    nt = '经营报告' + ('<span class="chip" style="margin-left:8px;height:22px;vertical-align:2px">%s</span>' % unit if unit else '')
    cls = ('lite ' if lite else '') + ('probe' if probe else '')
    lab = {'ok': '', 'fail': ' 失败帧', 'quota': ' 额度用尽帧'}[state] + (' lite 降级' if lite else '') + (' 明细展开' if expanded else '') + label
    js = ("<script>(function(){var el=document.querySelector('[data-a~=\"%s\"]');var u=document.querySelector('.under');var ph=document.querySelector('.phone');"
          "if(el){var r=el.getBoundingClientRect().top-ph.getBoundingClientRect().top;var base=u.getBoundingClientRect().top-ph.getBoundingClientRect().top;"
          "var sh=Math.max(0,r-base-4);u.style.transform='translateY(-'+sh+'px)';}"
          "var s=document.getElementById('sheet');document.body.setAttribute('data-h',Math.round(s.getBoundingClientRect().height));"
          "var sc=document.getElementById('sc');if(sc&&s.className.indexOf('exp')>=0){var fd=sc.querySelector('.fold3');sc.scrollTop=fd?fd.offsetTop-4:0;}})();</script>") % (S['id'],)
    return u"""<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=391"><link rel="stylesheet" href="%s"><style>%s</style></head>
<body class="%s"><div class="hdr"><b>问094-%s</b>%s%s</div>
<div class="phone"><div class="stripes"></div>
<div class="under">%s</div>
<div class="nav"><div class="sb"><span>14:30</span><span>100%%</span></div><div class="nt">%s</div></div>
<div class="seg">%s</div>
<div class="scrim"></div>
%s</div>%s</body></html>""" % (GLASS_REL, CSS3, cls, S['id'], esc(S['name']), esc(lab), under, nt, segs, sheet3(V, S, state, expanded, pt, ct, lite), js)
