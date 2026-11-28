# -*- coding: utf-8 -*-
# 补预览 2026-10-24：L342／L320／L363／089-5-07。「现在」格＝真 wxml/wxss 展开（render_now.js 出，复制进 real/），「改后」格＝在真渲染上注入新结构。
import io, os, re, shutil, subprocess, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.dirname(HERE); REAL = os.path.join(HERE, 'real')
SRC = '/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/real'
CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
def rd(n): return io.open(os.path.join(SRC, n), encoding='utf-8').read()
def wr(n, s): io.open(os.path.join(REAL, n), 'w', encoding='utf-8').write(s)
def cut_div(h, start_marker):
    i = h.find(start_marker); assert i >= 0, start_marker
    d = 0; j = i
    for m in re.finditer(r'<div\b|</div>', h[i:]):
        d += 1 if m.group() == '<div' else -1
        if d == 0: j = i + m.end(); break
    return h[:i] + h[j:], h[i:j]
def inject_css(h, css): return h.replace('</style>', css + '\n</style>', 1)
# 锁形：与盈亏页（d3362）同一套笔画，尺寸 8 的倍数
LOCK = '''.x88lc{display:flex;flex-direction:column;align-items:center;min-height:88px;margin-top:8px}
.x88li{flex-shrink:0;width:32px;height:32px;margin-bottom:8px;border-radius:50%;background:rgba(120,126,134,.18);position:relative}
.x88li::after{content:'';position:absolute;left:10px;top:14px;width:12px;height:10px;border-radius:2px;background:#5F6368}
.x88li::before{content:'';position:absolute;left:11px;top:6px;width:6px;height:8px;border:2px solid #5F6368;border-bottom:0;border-radius:6px 6px 0 0}
.x88lt{font-size:24px;color:#5F6368;line-height:32px}
.x88hr{display:flex;align-items:center;gap:16px}.x88hr .x88li{margin:0}.x88hr .x88lt{font-size:24px}'''
LK = lambda who: '<div class="x88lc"><div class="x88li"></div>%s</div>' % ''.join('<span class="x88lt">%s</span>' % w for w in who)

# ---------- L342 ----------
h = rd('ask-answer.html'); wr('L342-now.html', h)
css = '''.x342{display:flex;align-items:center;gap:16px;margin-top:16px;flex-wrap:wrap;background:none!important;box-shadow:none!important;border:0!important;padding:0!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;min-height:0!important;height:auto!important}
.x342 .x342tag{display:inline-flex;align-items:center;height:88px;padding:0 32px;border-radius:44px;font-size:26px;font-weight:600;color:#1f5a5c;background:linear-gradient(158deg,rgba(92,170,172,.34),rgba(66,146,150,.17) 52%,rgba(255,255,255,.40));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(255,255,255,.32);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
.x342 .x342sw{display:inline-flex;align-items:center;gap:8px;height:88px;padding:0 32px 0 24px;border-radius:44px;font-size:26px;color:#1f5a5c;background:linear-gradient(180deg,rgba(255,255,255,.82),rgba(255,255,255,.5));box-shadow:inset 0 0 0 2px rgba(255,255,255,.7),0 0 0 1px rgba(31,90,92,.26);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
.x342 .x342sw i{display:inline-block;width:24px;height:24px;position:relative}
.x342 .x342sw i::before,.x342 .x342sw i::after{content:'';position:absolute;left:2px;width:20px;height:2px;background:#1f5a5c;border-radius:1px}
.x342 .x342sw i::before{top:7px;box-shadow:0 0 0 0 #000}.x342 .x342sw i::after{top:16px}
.x342 .x342sw i b{position:absolute;width:7px;height:7px;border:solid #1f5a5c;border-width:2px 2px 0 0;right:1px;top:3.5px;transform:rotate(45deg)}
.x342 .x342sw i u{position:absolute;width:7px;height:7px;border:solid #1f5a5c;border-width:0 0 2px 2px;left:1px;top:12.5px;transform:rotate(45deg)}'''
row = '<div class="x342"><div class="x342tag">查数</div><div class="x342sw"><i><b></b><u></u></i>换成研判</div><div class="x342sw"><i><b></b><u></u></i>换成导出</div></div>'
mk = '<div class="ic i-down" data-wx="view"></div></div></div>'
assert mk in h
h2 = inject_css(h.replace(mk, mk + row, 1), css); wr('L342-after.html', h2)

# ---------- L320 ----------
h = rd('today-wnote.html')
base, wn = cut_div(h, '<div class="wnote"'); wr('L320-now.html', base)
wn2 = (wn.replace('三级螺纹 25 在库只剩 86.4 吨，低于你设的 100 吨', '本小时提醒已达上限，稍后继续')
         .replace('>在库（吨）<', '>本小时已发（条）<').replace('>86.4<', '>60<').replace('>你设的（吨）<', '>本小时上限（条）<').replace('>100<', '>60<'))
wn2 = re.sub(r'<div class="wb2"[^>]*>去看库存</div>', '', wn2)
MASCOT = 'file://' + os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(OUT))), 'miniprogram/pages/aiask/img/ai-mascot.png')
wn2 = re.sub(r'(<img class="wnm"[^>]*?src=")[^"]*(")', lambda m: m.group(1) + MASCOT + m.group(2), wn2, count=1)
wr('L320-after.html', inject_css(h.replace(wn, wn2, 1), '.wnm{background:transparent!important;object-fit:contain!important}'))
# 现在格只去掉站内提醒，其余同帧；改后格＝同帧加这一条
# ---------- L363 ----------
h = rd('mine-sales.html'); wr('L363a-now.html', h)
ha = inject_css(h, LOCK)
card = '<div class="sc" data-wx="view" style="margin-top:16px;position:relative;background:linear-gradient(180deg,rgba(150,200,196,.62),rgba(190,222,218,.5))"><div class="sch" data-wx="view"><span class="sct" data-wx="text">预付额度</span><div class="x88hr"><div class="x88li"></div><span class="x88lt">领导</span><span class="x88lt">运维</span></div></div></div>'
ha = ha.replace('</div></div></div><div class="say"', '</div></div>' + card + '</div><div class="say"', 1)
assert '预付额度' in ha
wr('L363a-after.html', ha)
h = rd('ask-answer.html')
wr('L363b-now.html', h.replace('>可用<', '>可用现金（万元）<').replace('58.400', '—'))
hb = inject_css(h, LOCK + '\n.gc .gv.lkv{display:flex;align-items:center;justify-content:center;padding:0}.gc .gv.lkv .x88li{margin:0}.gc .gs.lkn{display:flex;justify-content:center;gap:8px}.gc .gs.lkn span{font-size:22px;line-height:30px;color:#5F6368}')
gcs = re.findall(r'<div class="gc" data-wx="view">.*?</div></div>', hb)
third = gcs[2]
newc = '<div class="gc" data-wx="view"><div class="gk" data-wx="view">可用现金（万元）</div><div class="gv lkv" data-wx="view"><div class="x88li"></div></div><div class="gs lkn" data-wx="view"><span>领导</span><span>运维</span></div></div>'
wr('L363b-after.html', hb.replace(third, newc, 1))
# ---------- 089-5-07 ----------
h = rd('aiqc-adopt.html'); wr('Y089-now.html', h)
n = rd('aiqc-none.html')
seg4 = '<div class="seg g3 g4" data-wx="view"><div class="s" data-wx="view">预演</div><div class="s" data-wx="view">分诊</div><div class="s" data-wx="view">采纳</div><div class="s on" data-wx="view">缺口</div></div>'
n = re.sub(r'<div class="seg g3" data-wx="view">.*?</div></div>', seg4, n, count=1, flags=re.S)
rows = [('盘螺昨天发了多少车', '业务经理', '5', '10-23'), ('哪个客户本月退货最多', '业务经理', '3', '10-22'), ('进项票逾期几张', '物采', '2', '10-21'), ('本周盘点差异', '库管', '2', '10-20'), ('客户满意度', '业务经理', '1', '10-19')]
lr = ''.join('<div class="lrow gap%s" data-wx="view"><span class="lk gq">%s</span><span class="gr">%s</span><span class="ln gn">%s</span><span class="ln gd">%s</span></div>' % (' sel' if i == 0 else '', a, b, c, d) for i, (a, b, c, d) in enumerate(rows))
body = '''<div class="chips" data-wx="view"><div class="chip on" data-wx="view">缺口</div><div class="chip" data-wx="view">草稿</div></div>
<div class="g3 resbox" data-wx="view"><div class="nq" data-wx="view"><div class="nc" data-wx="view"><div class="nl">缺口（条）</div><div class="nv">12</div></div><div class="nc" data-wx="view"><div class="nl">近 7 日新增（条）</div><div class="nv">4</div></div><div class="nc" data-wx="view"><div class="nl">已起草（条）</div><div class="nv">3</div></div></div></div>
<div class="g3 listbox" data-wx="view"><div class="lrow lhead gap" data-wx="view"><span class="lk gq">问句</span><span class="gr">岗位</span><span class="ln gn">次数</span><span class="ln gd">末次</span></div>%s</div>
<div class="g3 resbox" data-wx="view"><div class="nq" data-wx="view"><div class="nc dw" data-wx="view"><div class="nl">草稿名</div><div class="nv sm">盘螺发车数</div></div><div class="nc dw" data-wx="view"><div class="nl">最接近的指标</div><div class="nv sm">待出库车数</div></div></div></div>''' % lr
gcss = '''.seg.g4 .s{font-size:28px}
.gap .gq{flex:1 1 0;min-width:0;font-size:28px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gap .gr{width:136px;text-align:right;font-size:24px;color:#3F6B62}
.gap .gn{width:96px}.gap .gd{width:120px;font-size:26px;font-weight:500;color:#5F6368}
.lhead.gap .gq,.lhead.gap .gr{font-size:21px;font-weight:500;color:#5F6368}.lhead.gap .gr{color:#5F6368}
.lrow.gap.sel{background:rgba(120,170,160,.2);border-radius:24px;margin:0 -16px;padding:0 16px}
.nv.sm{font-size:32px}.nc.dw{flex:1 1 0}'''
fb = n.find('<div data-host="components_fade_blur"')
n = n[:fb] + body + n[fb:]
wr('Y089-after.html', inject_css(n, gcss))

# ---------- 组装各张预览 ----------
CSS = '''*{box-sizing:border-box;margin:0;padding:0}
body{background:#d9d6d0;font-family:-apple-system,"PingFang SC",sans-serif;color:#1F1E1D;padding:24px;width:%dpx}
.hd{display:flex;align-items:baseline;gap:12px;margin:0 0 8px 4px}.hd b{font-size:22px}.hd span{font-size:14px;color:#5F6368}
.ref{font-size:13px;line-height:1.6;color:#3A3D41;margin:0 0 16px 4px;max-width:%dpx}
.row{display:flex;gap:24px;margin-bottom:24px}
.col{width:375px}.cap{font-size:15px;font-weight:700;margin-bottom:12px;text-align:center}
.ph{position:relative;width:375px;height:%dpx;overflow:hidden;border-radius:40px;background:#EDEAE4;box-shadow:0 8px 28px rgba(40,44,48,.16)}
.ph iframe{position:absolute;left:0;top:0;width:750px;height:%dpx;border:0;transform:scale(.5);transform-origin:0 0}
.sub{font-size:14px;font-weight:700;margin:8px 0 8px 4px}'''
def phone(f, cap, H=812):
    return '<div class="col"><div class="cap">%s</div><div class="ph" style="height:%dpx"><iframe src="_src/real/%s" scrolling="no" style="height:%dpx"></iframe></div></div>' % (cap, H, f, H * 2)
def sheet(name, no, title, ref, pairs, H=812):
    rows = ''.join('<div class="row">%s%s</div>' % (phone(a, u'现在', H), phone(b, u'改后', H)) + '' for a, b in pairs)
    W = 375 * 2 + 24 * 3
    html = u'<!doctype html><html><head><meta charset="utf-8"><title>%s %s</title><style>%s</style></head><body><div class="hd"><b>%s</b><span>%s</span></div><div class="ref">%s</div>%s</body></html>' % (no, title, CSS % (W + 48, W, H, H * 2), no, title, ref, rows)
    p = os.path.join(OUT, name + '.html'); io.open(p, 'w', encoding='utf-8').write(html)
    ud = tempfile.mkdtemp(prefix='bp_')
    try:
        hh = 130 + len(pairs) * (H + 56 + 24) + 40
        subprocess.run([CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--user-data-dir=' + ud, '--allow-file-access-from-files', '--force-device-scale-factor=2', '--virtual-time-budget=4000', '--window-size=%d,%d' % (W + 48, hh), '--screenshot=' + os.path.join(OUT, name + '.png'), 'file://' + p], check=True, capture_output=True, timeout=120)
    finally: shutil.rmtree(ud, ignore_errors=True)
sheet(u'L342-换成补救入口', 'L342', u'问 AI 页：路由判错时，回答处给「换成研判」「换成导出」', u'参照：Google Gemini 回答底部的「修改回答」条、Perplexity 答后换模式重答。新结构：回答下多一行「当前路由标＋两个换成胶囊」，路由已自动，仍不让用户先选模式；青瓷染色玻璃，热区 88。', [('L342-now.html', 'L342-after.html')])
sheet(u'L320-每小时满额站内提示', 'L320', u'自动动作每小时满额：站内只提示一次', u'参照：Apple 通知摘要（达量后折叠成一条，不逐条打扰）。新结构：问 AI 页顶部「AI 提醒」条里一条事实通知，数格列出本小时已发与上限，一个「知道了」；外发通知不开，本小时只出一次。', [('L320-now.html', 'L320-after.html')])
sheet(u'L363-锁形占位', 'L363', u'看不到的数据块：锁形加岗位名，不留空', u'参照：iOS 锁定态（锁形占位）与盈亏页 d3362 已落地的做法。左图页：问 AI「我的数」（业务经理）；右图页：问 AI 回答数格。只锁业务经理本来看不到的块：预付额度、可用现金（AI 路由岗位表 cloudfunctions/ai/assistant.js:34 只有 boss、admin，即领导、运维）。库存货值业务经理能看（metrics.js:194-195），不画锁。客户现货首屏、pages/stock 冻结不出图。', [('L363a-now.html', 'L363a-after.html'), ('L363b-now.html', 'L363b-after.html')])
sheet(u'089-5-07-缺口记录运维页', '089-5-07', u'运维：AI 质检页加「缺口」页签，看 AI 答不上来的经营数', u'参照：Datadog／Sentry 的问题列表（按次数排序、选中一行看详情）。新结构：AI 质检（我的页运维入口下已有二级页）分段由 3 个变 4 个，缺口页＝数格＋四列对齐表＋选中行的草稿名与最接近指标；只读，不动 ROLE_TABS。', [('Y089-now.html', 'Y089-after.html')])
