# -*- coding: utf-8 -*-
# 问133／问134／问138 预览出图。只新增本目录文件，不碰 miniprogram／cloudfunctions。
import sys, os, re, io, random, subprocess
sys.path.insert(0, '/Users/machao/Desktop/小程序-新主体/docs/设计/编号预览-20261015/G/_src')
import glib
from glib import ph, fr, row, cells, C, g, CH, W, H
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, '..'))
src16 = io.open('/Users/machao/Desktop/小程序-新主体/docs/设计/编号预览-20261016-下一版/_src/gen_n16.py', encoding='utf-8').read()
SHEETCSS = src16.split("CSS=CSS+'''", 1)[1].split("'''", 1)[0]
CSS = glib.CSS + SHEETCSS + '''
html.shot *{animation-play-state:paused!important}
.no{position:absolute;right:-6px;top:-6px;width:16px;height:16px;border-radius:50%;background:#3E6FD8;color:#fff;font-style:normal;font-size:10px;line-height:16px;text-align:center;font-weight:600;box-shadow:0 0 0 2px rgba(255,255,255,.8);z-index:5}
.no.l{right:auto;left:6px;top:6px}
.rel{position:relative}
.ph{height:720px}
.ph.cut{height:400px;border-radius:26px}
.dev.cutd{border-radius:34px;padding:6px;width:391px}
.ae{display:flex;align-items:center;margin:8px 12px 0;padding:10px 14px;border-radius:18px;font-size:14px;font-weight:600;
 background:linear-gradient(180deg,rgba(255,255,255,.60),rgba(255,255,255,.30));border:1px solid rgba(255,255,255,.72);box-shadow:inset 0 1px 0 #fff,0 10px 28px rgba(60,66,72,.10)}
.ae .hd2{width:26px;height:26px;border-radius:50%;margin-right:10px;background:radial-gradient(circle at 50% 40%,#fff,rgba(62,111,216,.28));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(120,108,92,.2)}
.ae .ar{margin-left:auto;color:#C4BDB2}
.ae small{font-weight:400;color:#80848A;margin-left:8px;font-size:11px}
.impg{margin:10px 12px 0;border-radius:16px;overflow:hidden;background:linear-gradient(180deg,rgba(255,255,255,.55),rgba(255,255,255,.30));
 box-shadow:inset 0 .5px 0 rgba(255,255,255,.9),0 0 0 .5px rgba(120,108,92,.14)}
.imp{display:flex;align-items:center;padding:16px 16px;position:relative}
.imp+.imp{border-top:.5px solid rgba(60,66,72,.14)}
.imp .ic{width:38px;height:38px;border-radius:12px;margin-right:12px;flex:none;box-shadow:inset 0 1px 0 rgba(255,255,255,.6)}
.imp .tn{font-size:16px;font-weight:600;color:#2A251C}.imp .ar{margin-left:auto;color:#C4BDB2;font-size:16px}
.ic.a{background:linear-gradient(#C9D8CC,#A9C2B0)}.ic.b{background:linear-gradient(#D6D2C4,#BFB9A4)}.ic.c{background:linear-gradient(#C6D1DE,#A9BACB)}
/* 建龙结算合计卡 */
.pre{margin:10px 12px 0;padding:18px 20px;border-radius:22px;position:relative;
 background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.34));backdrop-filter:blur(24px) saturate(1.7);
 box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(255,255,255,.6),0 0 0 .5px rgba(120,108,92,.16),0 10px 30px -8px rgba(60,50,40,.16)}
.pretop{display:flex;align-items:flex-start}.prek{font-size:12px;font-weight:600;color:#766F65}
.prev{font-size:28px;font-weight:600;color:#2A251C;letter-spacing:-1px;margin-top:4px;line-height:1.05}
.prer{margin-left:auto;font-size:12px;color:#766F65;padding-top:2px}
.psp{display:flex;align-items:center;margin-top:16px;padding-top:12px;border-top:.5px solid #EBE6DD}
.psp>div.c{flex:1;position:relative}.psp .bar2{width:1px;height:30px;background:#EBE6DD;margin:0 14px;flex:none}
.pik{font-size:12px;font-weight:600;color:#766F65}.piv{font-size:16px;font-weight:600;color:#2A251C;margin-top:4px;white-space:nowrap}
.piv.est{color:#96601F}.piv.ok{color:#436E4D}
.psp.ft{margin-top:12px}
.warn2{margin-top:10px;font-size:12px;color:#3D3A35;text-align:center;padding:8px 12px;border-radius:8px;background:rgba(118,112,104,.08);position:relative;overflow:hidden}
.warn2:before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:#B24A38}
.tp{color:#80848A;margin-left:3px;font-weight:400}
/* 半屏表 */
.sh .cells{margin:2px 0 4px}.sh .ce .n{font-size:16px}
.sh .ce .l{font-size:11px}
.t2 span{white-space:nowrap}.t2 span.q1{width:78px}.t2 span.q2{width:40px}.t2 span.q3{width:52px}.t2 span.q4{width:50px;text-align:right}.t2 span.q5{width:42px;text-align:right}.t2 span.q6{flex:1;text-align:right}
.t2 span.q3x{width:76px}.tr .gr0{color:#80848A}.st1{color:#96601F}.st2{color:#436E4D}
.tr.hl{background:rgba(176,136,58,.12);margin:0 -18px;padding:0 18px}
.sh .ft{padding:8px 18px 20px}
/* AI 提醒条（照 remind-strip：标题＋数格＋出处＋按钮） */
.rsc{margin:8px 12px 0;padding:10px 14px 10px;border-radius:16px;position:relative;
 background:linear-gradient(180deg,rgba(176,136,58,.24),rgba(176,136,58,.10));border:1px solid rgba(255,255,255,.6);backdrop-filter:blur(24px);
 box-shadow:inset 0 1px 0 rgba(255,255,255,.8),0 8px 22px rgba(122,101,64,.12);color:#5E4B26}
.rsc .t{display:flex;align-items:center;font-size:13px;font-weight:600;margin-bottom:2px}
.rsc .t i{width:8px;height:8px;border-radius:50%;background:#B0883A;box-shadow:0 0 8px rgba(176,136,58,.6);margin-right:6px}
.rsc .t em{margin-left:auto;font-style:normal;font-size:10px;font-weight:600;color:#4A5A6E;background:rgba(90,110,140,.16);border-radius:999px;padding:1px 7px}
.rsc .cells{margin:4px 0 2px}.rsc .ce{border-color:rgba(94,75,38,.16)}.rsc .ce .l{color:#7A6540}.rsc .ce .n{color:#5E4B26;font-size:17px}
.rsc .f{display:flex;align-items:center;margin-top:4px}.rsc .f .src{margin-left:0}
.rsc .b{margin-left:auto;font-size:12px;font-weight:600;color:#5E4B26;padding:6px 14px;border-radius:999px;background:rgba(255,255,255,.55);box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(122,101,64,.25)}
.rsc.rd{background:linear-gradient(180deg,rgba(176,84,76,.24),rgba(176,84,76,.10));color:#6E2C27}
.rsc.rd .t i{background:#A8483F;box-shadow:0 0 8px rgba(168,72,63,.6)}.rsc.rd .ce .n{color:#6E2C27}.rsc.rd .ce .l{color:#7C4A45}.rsc.rd .ce{border-color:rgba(110,44,39,.16)}.rsc.rd .b{color:#6E2C27}
.tc2{margin:8px 12px 0;padding:10px 14px;border-radius:18px;background:linear-gradient(180deg,rgba(255,255,255,.60),rgba(255,255,255,.30));border:1px solid rgba(255,255,255,.72);box-shadow:inset 0 1px 0 #fff,0 10px 28px rgba(60,66,72,.10)}
.tc2 .tt{font-size:13px;font-weight:600;color:#43464A}
.rowc{display:flex;gap:28px;align-items:flex-start;margin-bottom:26px}
.lab{font-size:13px;font-weight:600;color:#25272A;margin:10px 0 8px}
.ph.cut .tc2,.ph.cut .ae{margin-top:6px}
'''
SHOT = '<script>if(location.hash=="#shot")document.documentElement.classList.add("shot")</script>'
def page(title, meta, body):
    return '<!doctype html><meta charset=utf-8><title>%s</title><style>%s</style>%s<h1>%s</h1><div class=meta>%s</div>%s' % (title, CSS, SHOT, title, meta, body)
def shot(name, title, meta, body, w, h):
    p = os.path.join(OUT, name + '.html')
    io.open(p, 'w', encoding='utf-8').write(page(title, meta, body))
    png = os.path.join(OUT, name + '.png')
    if os.path.exists(png): os.remove(png)
    subprocess.run(['perl', '-e', 'alarm 120; exec @ARGV', CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2',
                    '--window-size=%d,%d' % (w, h), '--screenshot=' + png, 'file://' + p + '#shot'], capture_output=True)
    assert os.path.getsize(png) > 10000, png
def no(n, l=False): return '<i class="no%s">%s</i>' % (' l' if l else '', n)

# ───────── 结算页公共块 ─────────
def aentry(): return '<div class=ae><div class=hd2></div>山晋智能体建议<small>3 条待看</small><span class=ar>›</span></div>'
def imp(label, ico, n=None):
    return '<div class="imp rel"><div class="ic %s"></div><div class=tn>%s</div><div class=ar>›</div>%s</div>' % (ico, label, no(n, True) if n else '')
def fmt2(x): return '{:,.2f}'.format(x)
def fmt0(x): return '{:,.0f}'.format(x)
def fmt3(x): return '{:.3f}'.format(x)

# ───────── 模拟数据（自洽：卡上的数全部由明细算出） ─────────
random.seed(1025)
SPECS = [('螺纹钢 HRB400E 25', 3910), ('螺纹钢 HRB400E 20', 3940), ('螺纹钢 HRB400E 18', 3960), ('盘螺 HRB400 8', 4080)]
LINES = []  # dict(code,date,plate,spec,w,p,settled)
plates = ['晋A·K', '晋A·M', '晋A·Q', '晋A·R', '晋D·F', '晋D·H']
n = 0
for d in range(1, 25):
    for k in range(random.choice([2, 3, 3])):
        n += 1
        sp, base = random.choice(SPECS)
        w = round(random.uniform(26, 34.5), 3)
        settled = d <= 21
        p = base + (random.choice([0, 0, 10, -10, 20]) if settled else 0)
        LINES.append(dict(code='RK-10%02d-%d' % (d, k + 1), date='10-%02d' % d, plate='%s%05d' % (random.choice(plates), random.randint(10000, 99999)),
                          spec=sp, w=w, p=p, settled=settled, amt=round(w * p, 2)))
# 两行缺指导价（未结算里）
NOPRICE = [LINES[-1], LINES[-4]]
for l in NOPRICE: l['noprice'] = True; l['amt'] = 0.0
EST = [l for l in LINES if not l['settled']]; DONE = [l for l in LINES if l['settled']]
est_amt = sum(l['amt'] for l in EST); done_amt = sum(l['amt'] for l in DONE); tot_amt = est_amt + done_amt
est_w = sum(l['w'] for l in EST); done_w = sum(l['w'] for l in DONE)
cars = len(LINES)
CARD = dict(est=est_amt, done=done_amt, total=tot_amt, cars=cars, w=est_w + done_w)
print('DATA est=%s done=%s total=%s cars=%d est_w=%s done_w=%s noprice=%d' % (fmt2(est_amt), fmt2(done_amt), fmt2(tot_amt), cars, fmt3(est_w), fmt3(done_w), len(NOPRICE)))

def precard(tap=False):
    def mk(x, n_): return (no(n_) if tap else '')
    tp = ' <span class=tp>›</span>' if tap else ''
    return ('<div class=pre><div class=pretop><div class="rel"><div class=prek>建龙结算合计</div><div class=prev>¥%s%s</div>%s</div><div class=prer>按日期查看 ∨</div></div>' % (fmt0(CARD['total']), tp, mk(0, 1)) +
            '<div class=psp><div class="c rel"><div class=pik>未结算（预估）</div><div class="piv est">¥%s%s</div>%s</div><div class=bar2></div><div class="c rel"><div class=pik>已正式结算</div><div class="piv ok">¥%s%s</div>%s</div></div>' % (fmt0(CARD['est']), tp, mk(0, 2), fmt0(CARD['done']), tp, mk(0, 3)) +
            '<div class="psp ft"><div class="c rel"><div class=pik>车数</div><div class=piv>%d%s</div>%s</div><div class=bar2></div><div class="c rel"><div class=pik>吨数</div><div class=piv>%s%s</div>%s</div></div>' % (CARD['cars'], tp, mk(0, 4), fmt3(CARD['w']), tp, mk(0, 5)) +
            '<div class="warn2 rel">%d 行缺少指导价，金额偏低%s%s</div></div>' % (len(NOPRICE), tp, mk(0, 6)))

# ───────── 问133 ─────────
def p133(after):
    rows = (imp('导入建龙发货表', 'b', 1) + imp('发票对账', 'c')) if after else (imp('入库', 'a', 1) + imp('导入建龙发货表', 'b', 2) + imp('发票对账', 'c'))
    return ph('建龙结算', aentry() + '<div class=impg>' + rows + '</div>' + precard(False), back=False)
b133 = row(fr('问133 · 现在　① 入库 → 入库页 → 导入页（3 跳）　② 导入建龙发货表 → 导入页（2 跳）　两行终点同为导入页', p133(False)),
           fr('问133 · 改后　① 导入建龙发货表（直达导入页，一个入口）', p133(True)))
shot('Q133-入库与导入合并', '问133　结算页「入库」「导入建龙发货表」合成一个入口', '物采视角；左现在、右改后；图上数字对应 00-方案.md 问133 段', b133, W(2), H(1))

# ───────── 问134 半屏 ─────────
def th(cols): return '<div class="th t2">' + ''.join('<span class="%s">%s</span>' % (c, t) for c, t in cols) + '</div>'
def tr(vals, cls='', hl=False):
    return '<div class="tr t2%s">' % (' hl' if hl else '') + ''.join('<span class="%s">%s</span>' % (c, t) for c, t in vals) + '</div>'
def bgpage(): return ph('建龙结算', aentry() + '<div class=impg>' + imp('导入建龙发货表', 'b') + imp('发票对账', 'c') + '</div>' + precard(True), back=False)
def with_sheet(inner_sheet, no_label=''):
    s = bgpage().replace('</div></div></div>', '</div></div></div>', 1)
    # 把半屏塞进 .ph 末尾
    idx = s.rfind('</div></div>')
    return s[:idx] + inner_sheet + s[idx:]
def sheet(title, body, foot='', h=520):
    return '<div class=mk2></div><div class=sh style="height:%dpx"><div class=gr></div><div class=hd><b>%s</b><i>✕</i></div><div class=bd>%s</div>%s</div>' % (h, title, body, ('<div class=ft>%s</div>' % foot) if foot else '')
def short(sp): return sp.replace('螺纹钢 HRB400E ', '螺纹 ').replace('盘螺 HRB400 ', '盘螺 ')
def days_rows():
    from collections import OrderedDict
    D = OrderedDict()
    for l in reversed(LINES):
        d = D.setdefault(l['date'], dict(c=0, w=0.0, a=0.0, done=True, np=0))
        d['c'] += 1; d['w'] += l['w']; d['a'] += l['amt']; d['done'] = d['done'] and l['settled']; d['np'] += 1 if l.get('noprice') else 0
    return D
S = {}
D = days_rows()
S[1] = sheet('结算合计 · 按日期', cells(C('合计（元）', fmt2(tot_amt)), C('未结算（元）', fmt2(est_amt), 'am'), C('已正式结算（元）', fmt2(done_amt), 'pos'), cls='c3') +
             th([('q1', '日期'), ('q2', '车'), ('q3', '吨'), ('q6', '金额（元）')]) + ''.join(
                 tr([('q1', k), ('q2', str(v['c'])), ('q3', fmt3(v['w'])), ('q6', fmt2(v['a']) + ' <span class="%s">%s</span>' % ('st2' if v['done'] else 'st1', '已结算' if v['done'] else '预结算'))]) for k, v in list(D.items())[:7]), h=540)
def doc_rows(L, price_label):
    return th([('q1', '单号'), ('q2', '日期'), ('q3', '规格'), ('q4', '吨'), ('q5', price_label), ('q6', '金额')]) + ''.join(
        tr([('q1', l['code']), ('q2', l['date']), ('q3', short(l['spec'])), ('q4', fmt3(l['w'])), ('q5', '缺价' if l.get('noprice') else str(l['p'])), ('q6', fmt2(l['amt']))], hl=bool(l.get('noprice'))) for l in L)
ESTV = sorted(EST, key=lambda l: l['date'])
S[2] = sheet('未结算（预估）· 按单据', cells(C('金额（元）', fmt2(est_amt), 'am'), C('车数', str(len(EST))), C('吨数', fmt3(est_w)), cls='c3') + doc_rows(ESTV[:8], '指导价'), h=560)
DONEV = sorted(DONE, key=lambda l: l['date'], reverse=True)
S[3] = sheet('已正式结算 · 按单据', cells(C('金额（元）', fmt2(done_amt), 'pos'), C('车数', str(len(DONE))), C('吨数', fmt3(done_w)), cls='c3') + doc_rows(DONEV[:8], '结算价'), h=560)
S[4] = sheet('车数 · 按车', cells(C('车数', str(cars)), C('未结算（车）', str(len(EST)), 'am'), C('已结算（车）', str(len(DONE)), 'pos'), cls='c3') +
             th([('q1', '车牌'), ('q3x', '单号'), ('q2', '日期'), ('q4', '吨'), ('q6', '状态')]) + ''.join(
                 tr([('q1', l['plate']), ('q3x', l['code']), ('q2', l['date']), ('q4', fmt3(l['w'])), ('q6', '<span class="%s">%s</span>' % ('st2' if l['settled'] else 'st1', '已结算' if l['settled'] else '预结算'))]) for l in sorted(LINES, key=lambda l: l['date'], reverse=True)[:9]), h=560)
sp_rows = []
for sp, _ in SPECS:
    e = sum(l['w'] for l in EST if l['spec'] == sp); dn = sum(l['w'] for l in DONE if l['spec'] == sp)
    sp_rows.append((sp, e, dn))
S[5] = sheet('吨数 · 按规格', cells(C('合计（吨）', fmt3(est_w + done_w)), C('未结算（吨）', fmt3(est_w), 'am'), C('已结算（吨）', fmt3(done_w), 'pos'), cls='c3') +
             th([('q1', '规格'), ('q6', '未结算（吨）')]).replace('<span class="q6">未结算（吨）</span>', '<span class="q4" style="width:80px">未结算（吨）</span><span class="q4" style="width:80px">已结算（吨）</span><span class="q6">合计（吨）</span>') +
             ''.join('<div class="tr t2"><span style="width:96px;font-weight:600">%s</span><span class="q4" style="width:68px">%s</span><span class="q4" style="width:80px">%s</span><span class="q6">%s</span></div>' % (short(sp), fmt3(e), fmt3(dn), fmt3(e + dn)) for sp, e, dn in sp_rows), h=440)
S[6] = sheet('缺指导价 · 按单据', cells(C('缺价行', str(len(NOPRICE))), C('涉及吨数', fmt3(sum(l['w'] for l in NOPRICE))), C('最早日期', min(l['date'] for l in NOPRICE)), cls='c3') +
             th([('q1', '单号'), ('q2', '日期'), ('q3', '规格'), ('q4', '吨'), ('q6', '')]) + ''.join(
                 tr([('q1', l['code']), ('q2', l['date']), ('q3', short(l['spec'])), ('q4', fmt3(l['w'])), ('q6', '去补价 ›')]) for l in NOPRICE), '<span class=pl>去维护指导价</span>', h=430)
NOW134 = ph('建龙结算', aentry() + '<div class=impg>' + imp('入库', 'a') + imp('导入建龙发货表', 'b') + imp('发票对账', 'c') + '</div>' + precard(True).replace(' <span class=tp>›</span>',''), back=False)
cap = ['点这个数', '', '', '', '', '', '']
caps = {1: '① 点「建龙结算合计」的数', 2: '② 点「未结算（预估）」的数', 3: '③ 点「已正式结算」的数', 4: '④ 点「车数」', 5: '⑤ 点「吨数」', 6: '⑥ 点「N 行缺少指导价」'}
fr134 = [fr('问134 · 现在　卡上 6 处数字（①～⑥）都不能点，没有半屏', NOW134)] + [fr('问134 · 改后 ' + caps[i], with_sheet(S[i])) for i in range(1, 7)]
b134 = row(*fr134[:4]) + row(*fr134[4:])
shot('Q134-结算合计数字点开半屏', '问134　建龙结算合计卡：每个数点开都有半屏明细', '半屏沿用 N16-v2 样式；吨 3 位、元 2 位加千分位；合计与卡上数一致（卡上取整元显示，半屏 2 位）', b134, W(4), H(2))

# ───────── 问138 ─────────
def cut_phone(title, inner): return '<div class="dev cutd"><div class="ph cut"><div class=head><b>%s</b></div>%s</div></div>' % (title, inner)
def today(cells_): return '<div class=tc2><div class=tt>今天要处理</div>' + cells_ + '</div>'
def strip(title, cs, src, btn, red=False, n=None):
    return '<div class="rsc%s"><div class=t><i></i>%s<em>AI</em></div>%s<div class=f><span class=src>%s</span><span class=b>%s</span></div>%s</div>' % (' rd' if red else '', title, cells(*cs, cls='c%d' % len(cs)), src, btn, no(n, True) if n else '')
def pair(num, who, page, trigger, now_inner, new_strip, title='页'):
    return ('<div class=lab>%s　%s　（%s）</div>' % (num, who, page) +
            row(fr('现在', cut_phone(title, now_inner)), fr('改后　' + trigger, cut_phone(title, now_inner.replace('@@', '') + new_strip))))
N = lambda t, cs: aentry() + today(cells(*cs, cls='c3'))
rows138 = ''
rows138 += pair('A', '物采', '结算页', '最早未结算入库日距今 ≥ 3 天（门槛待定）', aentry() + today(cells(C('待办', '2'), C('待发票', '1'), C('待对账', '3'), cls='c3')),
                strip('未结算已压 %d 天' % (25 - int(ESTV[0]['date'][3:])), [C('车数', str(len(EST))), C('吨数', fmt3(est_w)), C('预估（元）', fmt0(est_amt), 'am')], '出处 › 入库单 %s 起' % ESTV[0]['code'], '看明细', n=1), '建龙结算')
rows138 += pair('B', '物采', '结算页', '未结算行里有缺指导价的', aentry() + today(cells(C('待办', '2'), C('待发票', '1'), C('待对账', '3'), cls='c3')),
                strip('%d 行缺指导价，金额按 0 计' % len(NOPRICE), [C('缺价行', str(len(NOPRICE))), C('涉及吨数', fmt3(sum(l['w'] for l in NOPRICE))), C('最早日期', min(l['date'] for l in NOPRICE))], '出处 › 指导价表', '去补价', red=True, n=2), '建龙结算')
rows138 += pair('C', '库管', '提货页', '明日已批计划吨数 > 该规格在库', aentry() + today(cells(C('待提货', '4'), C('待核实发', '2'), C('待传单', '1'), cls='c3')),
                strip('10-26 提货超出在库', [C('计划（吨）', '120.000'), C('在库（吨）', '96.500'), C('缺口（吨）', '23.500', 'neg')], '出处 › 螺纹 25 · 已批计划 3 张', '看计划', red=True, n=3), '提货')
rows138 += pair('D', '业务经理', '销售计划页', '名下已出库、超过 N 天未开销项发票', aentry() + today(cells(C('待提交', '1'), C('待确认', '3'), C('待结算', '2'), cls='c3')),
                strip('已出库未开票 4 单', [C('单数', '4'), C('吨数', '118.264'), C('最久（天）', '9')], '出处 › 出库单 CK-1016-2 起', '去开票', n=4), '销售计划')
rows138 += pair('E', '贸易分公司领导', '审批页', '本单位待审批 ≥ 2 张', aentry() + today(cells(C('待审批', '3'), C('待撤销', '0'), C('待核实', '1'), cls='c3')),
                strip('先批哪张', [C('待批（张）', '3'), C('最久等待（小时）', '26'), C('合计（吨）', '171.800')], '出处 › 本单位待审批计划', '从最久的看', n=5), '审批')
rows138 += pair('F', '公司领导', '审批页（审批卡）', '客户占用预付后可用 < 本单金额', aentry() + today(cells(C('待审批', '3'), C('待撤销', '0'), C('待核实', '1'), cls='c3')),
                strip('预付不足，先款后货', [C('本单金额（万元）', '46.512'), C('可用预付（万元）', '30.000'), C('差额（万元）', '16.512', 'neg')], '出处 › 客户预付台账', '看客户', red=True, n=6), '审批')
shot('Q138-AI主动介入新增六点', '问138　AI 主动介入：按岗位新增 6 个点', '每点左现在、右改后（取页面首屏上半截）；提醒条沿用 remind-strip 形态；数为示意，来源见 00-方案.md', rows138, W(2), 6 * 545 + 160)
print('OK')
