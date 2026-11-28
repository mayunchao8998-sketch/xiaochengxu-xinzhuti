# -*- coding: utf-8 -*-
# 问094 经营报告半屏详情预览生成器：HTML -> PNG（无头 Chrome）。只出预览，不碰小程序代码。
import io, os, sys, subprocess, tempfile, shutil, time, hashlib, json
from concurrent.futures import ThreadPoolExecutor

OUT = '/Users/machao/Desktop/小程序-新主体/docs/设计/问094-经营报告半屏详情-20261024'
CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
# 无界面浏览器不进 Dock，不会让图标一直跳；找不到时回退到完整 Chrome
HS = os.path.expanduser('~/.cache/chrome-headless-shell/x/chrome-headless-shell-mac-arm64/chrome-headless-shell')
BROWSER = [HS] if os.path.exists(HS) else [CH, '--headless=new']
M = '−'

# ---------------- 格式 ----------------
def n2(x):
    return (M if x < 0 else '') + '{:,.2f}'.format(abs(x))
def t3(x):
    return (M if x < 0 else '') + '{:,.3f}'.format(abs(x))
def w3(x):
    return (M if x < 0 else '') + '{:,.3f}'.format(abs(x) / 10000.0)
def p2(x):
    return (M if x < 0 else '') + '{:.2f}'.format(abs(x))
def sg(s, x):
    return ('+' if x > 0 else (M if x < 0 else '')) + s.lstrip(M)
def cls_of(x):
    return 'up' if x > 0 else ('dn' if x < 0 else '')

# ---------------- 模拟数据（自洽，全由吨、单价推出） ----------------
SN = ['螺纹 Φ25', '螺纹 Φ20', '高线 Φ8', '盘螺 Φ10', '其他 3 个规格']
SFULL = ['螺纹钢 HRB400E Φ25', '螺纹钢 HRB400E Φ20', '高线 Φ8', '盘螺 Φ10', '其他 3 个规格']
CUR = [(312.480, 4150, 3962, 9), (186.250, 4180, 3991, 12), (142.730, 4010, 3935, 15), (96.400, 4065, 4012, 21), (64.140, 4090, 4021, 11)]
PREV = [(280.000, 4120, 3950, 10), (175.500, 4150, 3980, 13), (150.200, 4000, 3930, 14), (78.800, 4060, 4010, 22), (51.000, 4080, 4020, 12)]
RATE_DAY = 0.45

def agg(ds):
    rows = []
    for (t, s, c, d) in ds:
        sale = round(t * s, 2); cost = round(t * c, 2)
        rows.append(dict(t=t, s=s, c=c, d=d, sale=sale, cost=cost, gross=round(sale - cost, 2), fund=round(t * d * RATE_DAY, 2)))
    return rows
def tot(rows, k):
    return round(sum(r[k] for r in rows), 2)

A = agg(CUR); B = agg(PREV)
T_t = round(sum(r['t'] for r in A), 3); P_t = round(sum(r['t'] for r in B), 3)
G = tot(A, 'gross'); GP = tot(B, 'gross'); SALE = tot(A, 'sale'); SALEP = tot(B, 'sale')
FUND = tot(A, 'fund'); AFTER = round(G - FUND, 2)
RATE = G / SALE * 100; RATEP = GP / SALEP * 100
PEND = 12.600; EST = 138.000
assert abs(T_t - 802.0) < 1e-6 and abs(P_t - 735.5) < 1e-6

# 量价成本拆分（逐规格，合计恒等于毛利差）
FX = []
for a, b in zip(A, B):
    vol = round((a['t'] - b['t']) * (b['s'] - b['c']), 2)
    prc = round(a['t'] * (a['s'] - b['s']), 2)
    cst = round(-a['t'] * (a['c'] - b['c']), 2)
    FX.append((vol, prc, cst))
FXV = round(sum(x[0] for x in FX), 2); FXP = round(sum(x[1] for x in FX), 2); FXC = round(sum(x[2] for x in FX), 2)
assert abs((FXV + FXP + FXC) - (G - GP)) < 0.02, (FXV + FXP + FXC, G - GP)

# 在库
INV_T = [436.200, 288.700, 241.350, 168.900, 101.330]; INV_C = [3958, 3985, 3930, 4008, 4015]
INV_P = [418.680, 284.450, 233.800, 166.800, 94.470]; INV_PC = [3955, 3984, 3932, 4005, 4012]
INV_TOT = round(sum(INV_T), 3); INV_PTOT = round(sum(INV_P), 3)
assert abs(INV_TOT - 1236.480) < 1e-6 and abs(INV_PTOT - 1198.200) < 1e-6
INV_V = [round(t * c, 2) for t, c in zip(INV_T, INV_C)]; INV_VT = round(sum(INV_V), 2)
INV_VP = round(sum(t * c for t, c in zip(INV_P, INV_PC)), 2)
PENDING_APPROVAL = 24.500

# 客户
CUS = [('太原兴业', '张建国', 238.400, 4132, 150), ('临汾远通', '李志强', 196.300, 4108, 145), ('晋中鑫达', '张建国', 171.250, 4101, 140), ('长治盛和', '王海涛', 118.700, 4122, 135)]
cus_sale = [round(t * p, 2) for (_, _, t, p, _) in CUS]
cus_gross = [round(t * m, 2) for (_, _, t, _, m) in CUS]
REST_T = round(T_t - sum(c[2] for c in CUS), 3)
REST_SALE = round(SALE - sum(cus_sale), 2); REST_GROSS = round(G - sum(cus_gross), 2)

# 亏损单
LOSS = [('CK-2610-0176', '长治盛和', '盘螺 Φ10', 24.600, -3812.40, '待确认'), ('CK-2610-0191', '其余客户', '高线 Φ8', 18.200, -1455.60, '待确认'), ('CK-2610-0158', '临汾远通', '盘螺 Φ10', 9.800, -294.00, '已确认')]
LOSS_TOT = round(sum(x[4] for x in LOSS), 2); LOSS_PEND = round(sum(x[4] for x in LOSS if x[5] == '待确认'), 2)

# ---------------- 数据装配的小件 ----------------
def C(label, val, cls=''):
    return dict(l=label, v=val, c=cls)

def TB(cols, rows, total=None, hl=None):
    return dict(k='table', cols=cols, rows=rows, total=total, hl=hl)

def SEC(t):
    return dict(k='sec', t=t)

def CELLS(*cs):
    return dict(k='cells', cs=list(cs))

def X(cls, t):
    return (cls, t)

def AIB(tag, q, cells, opts, src, tpl=None, mode='', dual=False, why=''):
    return dict(tag=tag, q=q, cells=cells, opts=opts, src=src, tpl=tpl or q, mode=mode, dual=dual)

GO = 'go'; ASK = 'ask'

# ---------------- 底层页面（被半屏盖住的实机页） ----------------
UNDER = [
    ('stamps', 40, 'stamps', None),
    ('con', 84, 'con', None),
    ('k', 192, 'k', None),
    ('lst', 108, 'rows', [('扣资金成本后收益', n2(AFTER) + ' 元'), ('待核吨', t3(PEND) + ' 吨')]),
    ('chg', 160, 'cer', ('这周变了什么', [('毛利（元）', '+' + n2(G - GP)), ('出库吨', '+' + t3(T_t - P_t)), ('库存货值（万元）', '+' + w3(INV_VT - INV_VP))])),
    ('why', 160, 'cer', ('为什么变', [('量', '+' + n2(FXV)), ('价', '+' + n2(FXP)), ('成本', n2(FXC))])),
    ('todo', 160, 'cer', ('该定的三件事', [('亏损单待确认', '2 单'), ('压库处置', t3(80.6) + ' 吨'), ('补货', t3(61.3) + ' 吨')])),
    ('spec', 280, 'rows', [(SN[i], n2(A[i]['gross']) + ' 元') for i in range(4)] + [(SN[4], n2(A[4]['gross']) + ' 元'), ('合计', n2(G) + ' 元')]),
    ('mgr', 160, 'rows', [('张建国', t3(409.650) + ' 吨'), ('李志强', t3(273.650) + ' 吨'), ('王海涛', t3(118.700) + ' 吨')]),
    ('inv', 232, 'rows', [('在库吨', t3(INV_TOT)), ('本单位出库', t3(T_t)), ('在库货值（万元）', w3(INV_VT)), ('库龄 30 天以上', t3(80.6)), ('预付额度占用', '62.1 %')]),
    ('trd', 164, 'trd', None),
    ('stuck', 196, 'rows', [('暂估没转实际价', t3(EST) + ' 吨'), ('结算没核', '3 批'), ('等审批超过 24 小时', '3 单'), ('卡在谁手里', '3 处')]),
    ('lossall', 160, 'rows', [(x[0], n2(x[4]) + ' 元') for x in LOSS]),
    ('risk', 164, 'rows', [('亏损风险概览', '3 个规格'), ('盘螺 Φ10', M + '3,040.20 元'), ('高线 Φ8', M + '1,120.50 元')]),
    ('slow', 128, 'rows', [('螺纹 Φ32', '27 天'), ('线材 Φ6.5', '19 天')]),
    ('rt', 232, 'rows', [('压价排行', '4 家'), ('客户毛利', '5 家'), ('毛利率', '3.55 %'), ('进销（吨）', t3(38.28)), ('改单作废', '4 笔')]),
]
OFFS = {}
_y = 0
for (bid, h, kind, data) in UNDER:
    OFFS[bid] = _y
    _y += h + 8

def under_html(anchor):
    bid, idx = anchor
    out = []
    for (b, h, kind, data) in UNDER:
        hl = ' hl' if b == bid else ''
        if kind == 'stamps':
            inner = '<div class="stp"><span>截至 10-24 14:30</span><span>成本 FIFO</span><span>比较期 10-12～10-18</span></div>'
        elif kind == 'con':
            inner = '<div class="con"><b>本周毛利比上周同期多 %s 元，主要是卖得多了</b><span>含暂估出库 %s 吨，待核 %s 吨未计入</span></div>' % ('{:,.0f}'.format(G - GP), t3(42.000), t3(PEND))
        elif kind == 'k':
            cells = [('毛利（元）', n2(G), '比上周同期 +%s' % n2(G - GP)), ('毛利率（%）', p2(RATE), '比上周同期 +%s' % p2(RATE - RATEP)),
                     ('出库（吨）', t3(T_t), '比上周同期 +%s' % t3(T_t - P_t)), ('销售额（万元）', w3(SALE), '比上周同期 +%s' % w3(SALE - SALEP))]
            inner = '<div class="k4">' + ''.join('<div class="kc%s"><i>%s</i><b>%s</b><u>%s</u></div>' % (' hl' if (b == bid and j == idx) else '', c[0], c[1], c[2]) for j, c in enumerate(cells)) + '</div>'
            hl = ''
        elif kind == 'trd':
            inner = '<div class="ut">8 周走势</div><div class="tb">' + ''.join('<em style="height:%dpx"></em>' % v for v in [34, 42, 33, 52, 48, 62, 54, 74]) + '</div>'
        else:
            title, rows = (data if kind == 'cer' else (None, data))
            body = ''.join('<div class="ur%s"><span>%s</span><b>%s</b></div>' % (' hl' if (b == bid and j == idx) else '', r[0], r[1]) for j, r in enumerate(rows))
            inner = ('<div class="ut">%s</div>' % title if title else '') + body
        out.append('<div class="ub %s%s" style="height:%dpx">%s</div>' % ('cer' if kind == 'cer' else '', hl, h, inner))
    y = OFFS[bid] + (0 if bid != 'k' else (0 if idx < 2 else 92))
    return ''.join(out), y

# ---------------- 渲染 ----------------
CSS = u"""
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:391px;background:#EFEDE8;font-family:-apple-system,'PingFang SC','Helvetica Neue',sans-serif;color:#25272A;-webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums}
.hdr{height:40px;display:flex;align-items:center;padding:0 14px;font-size:12px;font-weight:600;color:#43464A;background:#E4E1DB;border-bottom:1px solid rgba(60,66,72,.12);white-space:nowrap;overflow:hidden}
.hdr b{margin-right:8px;color:#25272A}
.phone{position:relative;width:391px;height:874px;overflow:hidden;background:linear-gradient(165deg,#F2F0EC 0%,#EAE7E2 58%,#E3DFD8 100%)}
.phone::before{content:'';position:absolute;inset:-8%;background:radial-gradient(78% 46% at 14% 18%,rgba(150,170,202,.30) 0%,rgba(150,170,202,0) 58%),radial-gradient(72% 46% at 90% 40%,rgba(212,162,120,.26) 0%,rgba(212,162,120,0) 58%),radial-gradient(64% 42% at 46% 88%,rgba(90,130,170,.18) 0%,rgba(90,130,170,0) 55%),linear-gradient(120deg,rgba(255,255,255,.5) 0%,rgba(255,255,255,0) 44%)}
.nav{position:absolute;left:0;right:0;top:0;height:92px;z-index:5;padding-top:14px;background:linear-gradient(180deg,rgba(242,240,236,.86),rgba(242,240,236,.55));-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px)}
.nav .sb{display:flex;justify-content:space-between;padding:0 28px;font-size:14px;font-weight:600}
.nav .nt{text-align:center;font-size:17px;font-weight:600;margin-top:22px}
.seg{position:absolute;left:16px;right:16px;top:96px;height:40px;z-index:5;display:flex;gap:4px;padding:3px;border-radius:20px;background:linear-gradient(180deg,rgba(255,255,255,.5),rgba(255,255,255,.22));border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1px 0 rgba(255,255,255,.9);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px)}
.seg span{flex:1;display:flex;align-items:center;justify-content:center;font-size:14px;border-radius:17px;color:#5F6368}
.seg span.on{font-weight:600;color:#25272A;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(255,255,255,.55));box-shadow:inset 0 1px 0 #fff,0 2px 8px rgba(60,66,72,.12)}
.under{position:absolute;left:16px;right:16px;top:148px}
.ub{margin-bottom:8px;border-radius:18px;padding:10px 14px;background:linear-gradient(180deg,rgba(255,255,255,.72),rgba(255,255,255,.46));border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff,0 8px 24px rgba(30,36,40,.06);overflow:hidden}
.ub.cer{background:linear-gradient(158deg,rgba(92,170,172,.34),rgba(66,146,150,.17) 52%,rgba(255,255,255,.40));color:#2F5E60}
.ub.hl,.ub .hl{box-shadow:inset 0 1px 0 #fff,0 0 0 2px rgba(92,170,172,.55),0 8px 24px rgba(30,36,40,.08)}
.ub .ur.hl{box-shadow:none;background:rgba(92,170,172,.18);border-radius:8px}
.ut{font-size:13px;font-weight:600;margin-bottom:4px}
.ur{display:flex;justify-content:space-between;align-items:center;height:36px;font-size:14px;border-top:1px solid rgba(60,66,72,.08)}
.ur:first-of-type{border-top:0}.ur b{font-weight:600}
.stp{display:flex;gap:14px;font-size:12px;color:#5F6368;height:20px;align-items:center}
.con b{display:block;font-size:15px;line-height:22px}.con span{font-size:12px;color:#5F6368}
.ub:has(.k4){background:none;border:0;box-shadow:none;padding:0;overflow:visible}
.k4{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.kc{height:92px;border-radius:18px;padding:12px 14px;background:linear-gradient(180deg,rgba(255,255,255,.72),rgba(255,255,255,.46));border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff,0 8px 24px rgba(30,36,40,.06)}
.kc.hl{box-shadow:inset 0 1px 0 #fff,0 0 0 2px rgba(92,170,172,.55)}
.kc i{display:block;font-style:normal;font-size:11px;color:#5F6368}.kc b{display:block;font-size:22px;font-weight:600;margin-top:2px}.kc u{text-decoration:none;font-size:11px;color:#4E6B52}
.tb{display:flex;align-items:flex-end;gap:10px;height:80px;padding-top:6px}.tb em{flex:1;border-radius:6px 6px 2px 2px;background:linear-gradient(180deg,rgba(92,170,172,.55),rgba(92,170,172,.22))}
.scrim{position:absolute;inset:0;z-index:6;background:rgba(32,36,40,.30)}
.probe .under,.probe .nav,.probe .seg,.probe .phone::before{display:none}
.stripes{display:none;position:absolute;inset:0;z-index:1;background:repeating-linear-gradient(90deg,#E0245E 0 30px,#1F6FE0 30px 60px,#F5C400 60px 90px)}
.probe .stripes{display:block}
.sheet{position:absolute;left:0;right:0;bottom:0;z-index:8;border-radius:24px 24px 0 0;padding:0 16px 24px;
 background:linear-gradient(180deg,rgba(255,255,255,.46),rgba(255,255,255,.28));
 -webkit-backdrop-filter:blur(30px) saturate(1.6);backdrop-filter:blur(30px) saturate(1.6);
 border:1px solid rgba(255,255,255,.72);border-bottom:0;
 box-shadow:inset 0 1.5px 0 rgba(255,255,255,.95),inset 0 -1px 0 rgba(60,66,72,.08),0 -12px 40px rgba(30,36,40,.16)}
.sheet.cer{background:linear-gradient(158deg,rgba(92,170,172,.30),rgba(66,146,150,.14) 52%,rgba(255,255,255,.32))}
.sheet::before{content:'';position:absolute;left:0;right:0;top:0;height:60px;border-radius:24px 24px 0 0;background:linear-gradient(180deg,rgba(255,255,255,.55),rgba(255,255,255,0));pointer-events:none}
.grab{width:36px;height:5px;border-radius:3px;background:rgba(60,66,72,.28);margin:8px auto 0}
.sh{display:flex;align-items:center;justify-content:space-between;height:44px;position:relative}
.sh h1{font-size:17px;font-weight:600;color:#2A2F34}
.chip{display:inline-flex;align-items:center;height:28px;padding:0 12px;border-radius:14px;font-size:12px;font-weight:600;color:#2F5E60;background:linear-gradient(180deg,rgba(255,255,255,.7),rgba(255,255,255,.3));border:1px solid rgba(255,255,255,.8);box-shadow:inset 0 1px 0 #fff}
.cells{display:flex;padding:6px 0 8px}
.cell{flex:1;padding:2px 0 2px 12px;border-left:1px solid rgba(60,66,72,.14);min-width:0}.cell:first-child{border-left:0;padding-left:0}
.cell i{display:block;font-style:normal;font-size:11px;color:#5F6368;line-height:16px;white-space:nowrap}
.cell b{display:block;font-size:18px;font-weight:600;line-height:26px;white-space:nowrap}
.up{color:#4E6B52}.dn{color:#9A4E3E}.am{color:#96601F}
.sec{font-size:13px;font-weight:600;color:#43464A;margin:6px 0 2px;height:24px;line-height:24px}
.tbl{width:100%}
.tr{display:flex;align-items:center;min-height:34px;border-top:1px solid rgba(60,66,72,.10);font-size:13px}
.tr.th{min-height:26px;border-top:0;font-size:11px;color:#5F6368}
.tr.tt{font-weight:600;border-top:1px solid rgba(60,66,72,.22)}
.tr.hl{background:linear-gradient(90deg,rgba(92,170,172,.16),rgba(92,170,172,0));border-radius:6px}
.tr>div{padding-right:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tr>div.r{text-align:right}.tr>div:last-child{padding-right:0}
.bars{display:flex;align-items:flex-end;gap:8px;height:84px;padding:4px 0 2px}
.bars div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;font-size:10px;color:#5F6368}
.bars em{display:block;width:100%;border-radius:6px 6px 2px 2px;background:linear-gradient(180deg,rgba(92,170,172,.50),rgba(92,170,172,.20));border:1px solid rgba(255,255,255,.6);border-bottom:0}
.bars div.on em{background:linear-gradient(180deg,rgba(66,146,150,.85),rgba(66,146,150,.45))}
.segs{display:flex;gap:6px;margin:4px 0 4px}.segs span{height:30px;padding:0 12px;border-radius:15px;display:flex;align-items:center;font-size:12px;color:#43464A;background:linear-gradient(180deg,rgba(255,255,255,.5),rgba(255,255,255,.2));border:1px solid rgba(255,255,255,.7)}.segs span.on{font-weight:600;color:#2F5E60;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(255,255,255,.5))}
.btn{height:44px;border-radius:22px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600;color:#2F5E60;margin-top:8px;background:linear-gradient(158deg,rgba(92,170,172,.38),rgba(66,146,150,.20) 52%,rgba(255,255,255,.40));border:1px solid rgba(255,255,255,.75);box-shadow:inset 0 1px 0 #fff}
.ai{margin:10px -16px 0;padding:10px 16px 12px;border-top:1px solid rgba(255,255,255,.7);background:linear-gradient(158deg,rgba(92,170,172,.22),rgba(66,146,150,.10) 52%,rgba(255,255,255,.18));box-shadow:inset 0 1px 0 rgba(60,66,72,.06)}
.ai .ah{display:flex;align-items:center;gap:8px;height:28px}
.spark{display:inline-flex;align-items:center;justify-content:center;width:44px;height:22px;border-radius:11px;font-size:11px;font-weight:700;color:#2F5E60;letter-spacing:.5px;background:linear-gradient(180deg,rgba(255,255,255,.85),rgba(255,255,255,.4));border:1px solid rgba(255,255,255,.85);box-shadow:inset 0 1px 0 #fff,0 0 10px rgba(92,170,172,.45)}
.spark::before{content:'';width:8px;height:8px;margin-right:4px;background:#42929A;clip-path:polygon(50% 0,62% 38%,100% 50%,62% 62%,50% 100%,38% 62%,0 50%,38% 38%)}
.ai .at{font-size:13px;font-weight:600;color:#2F5E60}
.ai .st{margin-left:auto;font-size:11px;color:#5F6368}
.ai .q{font-size:14px;line-height:20px;color:#25272A;margin:2px 0 2px}
.ai .cells{padding:4px 0 6px}.ai .cell b{font-size:16px;line-height:22px}
.ai .src{font-size:11px;color:#5F6368;line-height:16px}
.opts{display:flex;gap:8px;margin-top:8px;flex-wrap:nowrap}
.opt{height:44px;padding:0 14px;border-radius:22px;display:flex;align-items:center;font-size:13px;font-weight:600;color:#2F5E60;white-space:nowrap;background:linear-gradient(158deg,rgba(92,170,172,.34),rgba(66,146,150,.16) 52%,rgba(255,255,255,.40));border:1px solid rgba(255,255,255,.75);box-shadow:inset 0 1px 0 #fff}
.opt.ask{color:#25272A;background:linear-gradient(180deg,rgba(255,255,255,.78),rgba(255,255,255,.40))}
.opt.off{opacity:.42}
.chips{display:flex;gap:8px;margin-bottom:4px}.chip.c2{color:#5F6368}
.bbar{display:flex;gap:8px;margin:10px 0 0;padding-bottom:12px}.bbar .opt{flex:1;justify-content:center}
.home{position:absolute;left:50%;bottom:8px;width:134px;height:5px;margin-left:-67px;border-radius:3px;background:rgba(30,32,36,.55)}
.skel{height:12px;border-radius:6px;background:linear-gradient(90deg,rgba(255,255,255,.55),rgba(255,255,255,.2));margin:8px 0}
/* lite 降级帧：不支持 backdrop-filter，半透明底色 */
.lite *{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
.lite .sheet{background:rgba(245,243,239,.98);box-shadow:0 -10px 30px rgba(30,36,40,.18);border-top:1px solid rgba(255,255,255,.9)}
.lite .sheet.cer{background:rgba(228,238,237,.98)}
.lite .sheet::before{display:none}
.lite .ai{background:rgba(214,230,229,.55)}
.lite .nav{background:rgba(242,240,236,.96)}
.lite .seg,.lite .ub,.lite .kc{background:rgba(250,249,246,.92)}.lite .ub.cer{background:rgba(214,230,229,.92)}
.lite .opt{background:rgba(255,255,255,.85)}.lite .opt.ask{background:rgba(255,255,255,.92)}
.lite .chip,.lite .spark,.lite .segs span,.lite .btn{background:rgba(255,255,255,.85)}
"""

def esc(s):
    return str(s).replace('&', '&amp;').replace('<', '&lt;')

def render_cells(cs):
    return '<div class="cells">' + ''.join('<div class="cell"><i>%s</i><b class="%s">%s</b></div>' % (esc(c['l']), c['c'], esc(c['v'])) for c in cs) + '</div>'

def render_item(it):
    k = it['k']
    if k == 'cells':
        return render_cells(it['cs'])
    if k == 'sec':
        return '<div class="sec">%s</div>' % esc(it['t'])
    if k == 'table':
        cols = it['cols']
        def row(vals, extra=''):
            cells = []
            for (col, v) in zip(cols, vals):
                cls = 'r' if col[1] == 'r' else ''
                if isinstance(v, tuple):
                    inner = '<span class="%s">%s</span>' % (v[0], esc(v[1]))
                else:
                    inner = esc(v)
                cells.append('<div class="%s" style="flex:%s">%s</div>' % (cls, col[2], inner))
            return '<div class="tr %s">%s</div>' % (extra, ''.join(cells))
        h = row([c[0] for c in cols], 'th')
        body = ''.join(row(r, 'hl' if it['hl'] == i else '') for i, r in enumerate(it['rows']))
        tt = row(it['total'], 'tt') if it['total'] else ''
        return '<div class="tbl">' + h + body + tt + '</div>'
    if k == 'bars':
        return '<div class="bars">' + ''.join('<div class="%s"><em style="height:%dpx"></em>%s</div>' % ('on' if i == it['on'] else '', v, esc(l)) for i, (v, l) in enumerate(zip(it['vals'], it['labels']))) + '</div>'
    if k == 'segs':
        return '<div class="segs">' + ''.join('<span class="%s">%s</span>' % ('on' if i == it['on'] else '', esc(s)) for i, s in enumerate(it['items'])) + '</div>'
    if k == 'btn':
        return '<div class="btn">%s</div>' % esc(it['t'])
    raise ValueError(k)

QUOTA = [C('今日已用（次）', '20'), C('今日上限（次）', '20'), C('恢复时刻', '明早 0:00')]

def render_ai(ai, state):
    if not ai:
        return ''
    h = '<div class="ah"><span class="spark">AI</span><span class="at">%s</span>%s</div>'
    if state == 'ok':
        opts = ''.join('<span class="opt">%s</span>' % esc(o[0]) for o in ai['opts'] if o[1] == GO)
        return '<div class="ai">' + (h % (esc(ai['tag']), '')) + '<div class="q">%s</div>' % esc(ai['q']).replace('\n', '<br>') + render_cells(ai['cells']) + ('<div class="opts">%s</div>' % opts if opts else '') + '</div>'
    if state == 'fail':
        opts = ''.join('<span class="opt %s">%s</span>' % ('ask' if o[1] == ASK else '', esc(o[0])) for o in ai['opts'] if o[1] == GO)
        return '<div class="ai">' + (h % (esc(ai['tag']), '<span class="st">暂不可用</span>')) + '<div class="q">这一块暂时读不出来，上面的数不受影响</div><div class="opts">%s<span class="opt ask">重试</span></div>' % opts + '</div>'
    if state == 'quota':
        opts = ''.join('<span class="opt">%s</span>' % esc(o[0]) for o in ai['opts'] if o[1] == GO)
        return '<div class="ai">' + (h % (esc(ai['tag']), '<span class="st">模板生成</span>')) + '<div class="q">%s</div>' % esc(ai['tpl']) + render_cells(ai['cells']) + render_cells(QUOTA) + '<div class="opts">%s</div>' % opts + '</div>'
    if state == 'load':
        return '<div class="ai">' + (h % (esc(ai['tag']), '<span class="st">生成中</span>')) + '<div class="skel" style="width:92%"></div><div class="skel" style="width:70%"></div></div>'

def bottom_bar(state):
    off = ' off' if state == 'quota' else ''
    return '<div class="bbar"><span class="opt ask%s">问 AI ›</span><span class="opt">怎么算的 ›</span></div>' % off

def page(card, state='ok', lite=False, probe=False, period='本周', ptext='10-19～10-24', cmpt='10-12～10-17'):
    under, y = under_html(card['anchor'])
    shift = max(0, y - 4)
    body = ''.join(render_item(it) for it in card['body'])
    cer = ' cer' if card.get('cer') else ''
    cls = ('lite ' if lite else '') + ('probe' if probe else '')
    segs = ''.join('<span class="%s">%s</span>' % ('on' if s == period else '', s) for s in ['本周', '上周', '本月', '自选'])
    label = {'ok': '', 'fail': ' · 失败帧', 'quota': ' · 额度用尽帧', 'load': ' · 生成中帧'}[state] + (' · lite 降级' if lite else '')
    html = u"""<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=391"><style>%s</style></head>
<body class="%s"><div class="hdr"><b>问094-%s</b>%s%s</div>
<div class="phone"><div class="stripes"></div>
<div class="under" style="transform:translateY(-%dpx)">%s</div>
<div class="nav"><div class="sb"><span>14:30</span><span>100%%</span></div><div class="nt">经营报告</div></div>
<div class="seg">%s</div>
<div class="scrim"></div>
<div class="sheet%s" id="sheet"><div class="grab"></div>
<div class="sh"><h1>%s</h1></div><div class="chips"><span class="chip">本期 %s</span><span class="chip c2">比较期 %s</span></div>
%s%s%s<div class="home"></div></div></div>
<script>var s=document.getElementById('sheet');document.body.setAttribute('data-h',Math.round(s.getBoundingClientRect().height));</script>
</body></html>""" % (CSS, cls, card['id'], esc(card['name']), esc(label), shift, under, segs, cer, esc(card['title']), ptext, cmpt, body, render_ai(card.get('ai'), state), bottom_bar(state))
    return html

# ---------------- 截图 ----------------
def shoot(html_path, png_path, w=391, h=914, scale=2):
    last = None
    for i in range(6):
        ud = tempfile.mkdtemp(prefix='w094_')
        try:
            subprocess.run(BROWSER + ['--disable-gpu', '--hide-scrollbars', '--no-first-run', '--user-data-dir=' + ud,
                            '--force-device-scale-factor=%d' % scale, '--window-size=%d,%d' % (w, h), '--screenshot=' + png_path, 'file://' + html_path],
                           check=True, capture_output=True, timeout=90)
            return
        except Exception as e:
            last = e; time.sleep(1.5)
        finally:
            shutil.rmtree(ud, ignore_errors=True)
    raise last

def dump_h(html_path):
    ud = tempfile.mkdtemp(prefix='w094d_')
    try:
        r = subprocess.run(BROWSER + ['--disable-gpu', '--no-first-run', '--user-data-dir=' + ud, '--virtual-time-budget=1500', '--dump-dom', 'file://' + html_path], capture_output=True, timeout=90)
        s = r.stdout.decode('utf-8', 'ignore')
        i = s.find('data-h="')
        return int(s[i + 8:s.find('"', i + 8)])
    finally:
        shutil.rmtree(ud, ignore_errors=True)

def md5(p):
    return hashlib.md5(open(p, 'rb').read()).hexdigest()
