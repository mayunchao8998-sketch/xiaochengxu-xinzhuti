# -*- coding: utf-8 -*-
# 问094-9 第二版：页面构件（半屏三段式、主页 11 块、截图）。只出预览。
import io, os, sys, re, time, tempfile, shutil, subprocess, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from data2 import *
import gen
from gen import BROWSER, esc, render_item, TB, CELLS, C, shoot
OUT2 = '/Users/machao/Desktop/小程序-新主体/docs/设计/问094-经营报告半屏详情-20261024/v2'

CSS2 = gen.CSS + u"""
/* ---- v2 ---- */
.sheet{padding:0 16px 0}
.sh2{display:flex;align-items:baseline;justify-content:space-between;height:32px;padding-top:4px}
.sh2 h1{font-size:17px;font-weight:600;color:#2A2F34}
.sh2 .per{font-size:11px;color:#5F6368;white-space:nowrap}
.sc{position:relative}
.sheet.exp{height:437px;display:flex;flex-direction:column}
.sheet.exp .sc{flex:1;overflow:hidden}
.sheet.exp .bbar{flex:none}
.sc .cells{padding:2px 0 6px}
.fm{padding:6px 0 8px;border-top:1px solid rgba(60,66,72,.10)}
.fm .fl{display:flex;align-items:center;justify-content:space-between;min-height:20px;font-size:12px;line-height:18px}
.fm .fl b{font-weight:600;color:#43464A;margin-right:8px}
.fm .fl em{font-style:normal;color:#5F6368;flex:1}
.fm .fl a{color:#2F5E60;font-weight:600;white-space:nowrap}
.fm .fv{font-size:14px;line-height:22px;font-weight:600;color:#25272A;white-space:nowrap;overflow:hidden}
.fm .fv2{font-size:13px;line-height:20px;color:#25272A;white-space:nowrap}
.why{margin:0;padding:6px 0 6px;border-top:1px solid rgba(60,66,72,.10);background:none}
.why .wh{display:flex;align-items:center;gap:8px;height:22px}
.why .wh b{font-size:12px;font-weight:600;color:#43464A}
.why .wh .st{font-size:11px;color:#5F6368}
.why .wh a{margin-left:auto;font-size:12px;font-weight:600;color:#2F5E60;white-space:nowrap}
.why .q{font-size:14px;line-height:20px;color:#25272A;margin:2px 0 0}
.why .cells{padding:2px 0 0}.why .cell b{font-size:16px;line-height:22px}
.why .qc{margin-top:2px;padding-top:2px;border-top:1px dashed rgba(60,66,72,.14)}
.why .qc .cells{padding:0}.why .qc .cell{padding-top:0;padding-bottom:0}
.why .qc .cell i{font-size:10.5px;line-height:14px}
.why .qc .cell b{font-size:13px;line-height:18px}
.fold{display:flex;align-items:center;justify-content:space-between;height:44px;font-size:13px;font-weight:600;color:#2F5E60;border-top:1px solid rgba(60,66,72,.10)}
.fold span{font-weight:400;color:#5F6368;font-size:11px}
.bbar{margin:0;padding:6px 0 24px;display:flex}
.bbar .opt{flex:1;justify-content:center}
.sc .tbl{padding-bottom:6px}
.sc .sec{height:22px;line-height:22px;margin:4px 0 0}
/* 主页 */
.under .ub{height:auto!important;padding:10px 14px}
.ub .hd{display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:600;margin-bottom:2px;height:24px}
.ub .hd i{font-style:normal;color:#5F6368;font-weight:400}
.ur .ch,.hd .ch{color:#8A8F95;margin-left:6px;font-weight:400}
.ur>b{display:flex;align-items:center}
.ub .ur{height:44px}
.ub .ur .l{display:flex;flex-direction:column}
.ub .ur .l small{font-size:11px;color:#5F6368}
.k4 .kc{position:relative;height:96px}
.kc .ch{position:absolute;right:12px;top:12px;color:#8A8F95;font-size:14px}
.kc u{display:block;margin-top:2px}.kc u.dn{color:#9A4E3E}
.ub .t3{display:flex;padding:4px 0}
.ub .t3 .cell{padding-top:0}
.act{display:inline-flex;align-items:center;height:32px;padding:0 12px;border-radius:16px;font-size:12px;font-weight:600;color:#2F5E60;background:linear-gradient(180deg,rgba(255,255,255,.8),rgba(255,255,255,.4));border:1px solid rgba(255,255,255,.8);box-shadow:inset 0 1px 0 #fff;margin-left:8px;white-space:nowrap}
.con2 b{display:block;font-size:15px;line-height:22px}.con2 span{font-size:12px;color:#5F6368}
.full .phone{height:auto;min-height:874px;overflow:visible;padding-bottom:40px}
.full .under{position:relative;left:auto;right:auto;top:auto;margin:0 16px;padding-top:148px}
.full .scrim,.full .sheet{display:none}
.full .under{transform:none!important}
.full .nav{position:absolute;top:0}
.full .seg{top:96px}
.k4{margin-bottom:8px}
.sechead{font-size:11px;color:#5F6368;margin:2px 0 -2px 4px;height:16px}
.ub .tbl .tr{min-height:36px}
.sheet.cer,.sheet{background:linear-gradient(180deg,rgba(255,255,255,.52),rgba(255,255,255,.36))}
.grab{background:rgba(60,60,60,.28)}.sheet .home{background:rgba(32,32,32,.55)}
.sc .tr.hl{background:rgba(60,66,72,.05)}
.lite .sheet,.lite .sheet.cer{background:rgba(247,247,247,.98)}
.lite .why{background:none}
.lite .act{background:rgba(255,255,255,.85)}
"""

def cellhtml(cs):
    return '<div class="cells">' + ''.join('<div class="cell"><i>%s</i><b class="%s">%s</b></div>' % (esc(c[0]), c[2] if len(c) > 2 else '', esc(c[1])) for c in cs) + '</div>'

QUOTA = [('今日已用（次）', '20'), ('今日上限（次）', '20'), ('恢复时刻', '明早 0:00')]

def ds_cls(x):
    return 'up' if x > 0 else ('dn' if x < 0 else '')

def sheet_html(S, state='ok', expanded=False, per=None, cmpper=None):
    """S: 一个半屏的定义。state: ok / fail / quota"""
    ptxt = '%s 比 %s' % (per, cmpper)
    cells = cellhtml(S['cells'])
    fm = '<div class="fm"><div class="fl"><b>怎么来的</b><em>%s</em><a>单据 ›</a></div>' % esc(S['fm'][0]) + ''.join('<div class="%s"%s>%s</div>' % ('fv' if i == 0 else 'fv2', (' style="font-size:%spx"' % (14 if len(x) <= 30 else 13 if len(x) <= 38 else 12 if len(x) <= 50 else 11)) if i == 0 else '', esc(x)) for i, x in enumerate(S['fm'][1])) + '</div>'
    wc = cellhtml(S['why_cells'])
    if state == 'ok':
        head = '<div class="wh"><span class="spark">AI</span><b>为什么</b><a>问 AI ›</a></div>'
        q = S['ai']; extra = ''
    elif state == 'fail':
        head = '<div class="wh"><b>为什么</b><span class="st">AI 暂不可用，下为程序句</span><a>重试 ›</a></div>'
        q = S['prog']; extra = ''
    else:
        head = '<div class="wh"><b>为什么</b><span class="st">今日额度用尽，下为程序句</span><a style="opacity:.42">问 AI ›</a></div>'
        q = S['prog']; extra = '<div class="qc">' + cellhtml([QUOTA[0], QUOTA[1], QUOTA[2]]) + '</div>'
    why = '<div class="why">%s<div class="q">%s</div>%s%s</div>' % (head, esc(q), wc, extra)
    fold_label = S['fold'][0]
    fold = '<div class="fold">%s<span>点开在半屏内滚动</span></div>' % esc(fold_label + ' ›') if False else '<div class="fold"><span style="color:#2F5E60;font-weight:600;font-size:13px">%s</span><span>%s</span></div>' % (esc(S['fold'][0] + (' ⌄' if expanded else ' ›')), '')
    tbl = ''
    if expanded:
        tbl = ''.join(render_item(it) for it in S['fold'][1])
    bar = '<div class="bbar"><span class="opt">%s</span></div>' % esc(S['main'])
    exp = ' exp' if expanded else ''
    return ('<div class="sheet cer%s" id="sheet"><div class="grab"></div><div class="sh2"><h1>%s</h1><span class="per">%s</span></div>'
            '<div class="sc" id="sc">%s%s%s%s%s</div>%s<div class="home"></div></div>') % (exp, esc(S['title']), esc(ptxt), cells, fm, why, fold, tbl, bar)

def page_html(S, state='ok', lite=False, expanded=False, period='本周', unit=None, probe=False, home=None, label=''):
    pt, ct, _ = PER[period]
    under = home if home is not None else ''
    tabs = ['上周', '本周', '本月'] if unit else ['本周', '上周', '本月', '自选']
    segs = ''.join('<span class="%s">%s</span>' % ('on' if s == period else '', s) for s in tabs)
    nt = '经营报告' + ('<span class="chip" style="margin-left:8px;height:22px;vertical-align:2px">%s</span>' % unit if unit else '')
    cls = ('lite ' if lite else '') + ('probe' if probe else '')
    lab = {'ok': '', 'fail': ' · 失败帧', 'quota': ' · 额度用尽帧'}[state] + (' · lite 降级' if lite else '') + (' · 明细展开' if expanded else '') + label
    js = ("<script>(function(){var el=document.querySelector('[data-a~=\"%s\"]');var u=document.querySelector('.under');var ph=document.querySelector('.phone');"
          "if(el){var r=el.getBoundingClientRect().top-ph.getBoundingClientRect().top;var base=u.getBoundingClientRect().top-ph.getBoundingClientRect().top;"
          "var sh=Math.max(0,r-base-4);u.style.transform='translateY(-'+sh+'px)';}"
          "var s=document.getElementById('sheet');document.body.setAttribute('data-h',Math.round(s.getBoundingClientRect().height));"
          "var sc=document.getElementById('sc');if(sc&&s.className.indexOf('exp')>=0){var fd=sc.querySelector('.fold');sc.scrollTop=fd?fd.offsetTop-4:0;}})();</script>") % (S['id'],)
    return u"""<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=391"><style>%s</style></head>
<body class="%s"><div class="hdr"><b>问094-%s</b>%s%s</div>
<div class="phone"><div class="stripes"></div>
<div class="under">%s</div>
<div class="nav"><div class="sb"><span>14:30</span><span>100%%</span></div><div class="nt">%s</div></div>
<div class="seg">%s</div>
<div class="scrim"></div>
%s</div>%s</body></html>""" % (CSS2, cls, S['id'], esc(S['name']), esc(lab), under, nt, segs, sheet_html(S, state, expanded, pt, ct), js)

# ---------------- 截图（可指定窗口高度） ----------------
def shoot2(html_path, png_path, w=391, h=914):
    gen.shoot(html_path, png_path, w, h)

def dump_attr(html_path, attr='data-h'):
    ud = tempfile.mkdtemp(prefix='w094e_')
    try:
        r = subprocess.run(BROWSER + ['--disable-gpu', '--no-first-run', '--user-data-dir=' + ud, '--virtual-time-budget=1500', '--dump-dom', 'file://' + html_path], capture_output=True, timeout=90)
        s = r.stdout.decode('utf-8', 'ignore')
        i = s.find(attr + '="')
        return int(s[i + len(attr) + 2:s.find('"', i + len(attr) + 2)])
    finally:
        shutil.rmtree(ud, ignore_errors=True)
