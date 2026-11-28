# -*- coding: utf-8 -*-
# 问090 价格走势预判重做：出 090-1 / 090-2 / 090-3a / 090-3b 的 改前｜改后 预览（html -> png）
# 数据：回测脚本同源（厂边库导出，只读）；库存吨、FIFO 成本、够卖周数为示意数（图外标注）。
import io, os, sys, json, subprocess, math
OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BT = '/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/bt-090/'
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
UD = '/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/bt-090/ud'
R = json.load(io.open(BT + '结果.json', encoding='utf-8'))
CUR, REC = R['cur'], R['recent20_A']

# ---------- 真数据：近 20 期挂牌价、网价（非镜像发布日） ----------
def real_series(cat, dia, n=21):
    import openpyxl
    f = '/Users/machao/Desktop/厂边库/03-导出对账表/2026-10/闻喜库-指导价-20261018.xlsx'
    ws = openpyxl.load_workbook(f, data_only=True).active
    out, gap = [], None
    for r in ws.iter_rows(min_row=5, values_only=True):
        if not r[0] or r[9] == '周末镜像' or r[1] != cat or int(r[3]) != dia or not r[5]: continue
        if r[4]: gap = r[4] - r[5]
        out.append((r[0], float(r[5]), float(r[5]) + (gap if gap is not None else 375)))
    return out[-n:]

def m2(x, sign=False):
    s = '{:,.2f}'.format(abs(x)); neg = x < 0
    return ('−' if neg else ('+' if sign and x > 0 else '')) + s
def m3(x, sign=False):
    s = '{:,.3f}'.format(abs(x)); neg = x < 0
    return ('−' if neg else ('+' if sign and x > 0 else '')) + s
def trend_of(key):
    v = CUR[key]['series']
    d = [v[i] - v[i - 1] for i in range(1, len(v))][-10:]
    dr = sum(d) / len(d)
    return '偏涨' if dr > 5 else ('偏跌' if dr < -5 else '震荡')

# ---------- 三组（真价；在库吨/FIFO成本/周出为示意） ----------
G = [
    dict(name='高线／盘螺', n=7, rep='高线Φ8', repk='高线8', cat='高线', dia=8, tons=56.000, wk=35.000, fifo=3176.00, act='补货',
         hit=min(REC[k][0] for k in ['高线6', '高线8', '高线10', '盘螺6', '盘螺8', '盘螺10', '盘螺12'])),
    dict(name='螺纹钢 12～14', n=2, rep='螺纹钢Φ12', repk='螺纹钢12', cat='螺纹钢', dia=12, tons=210.000, wk=17.500, fifo=3118.00, act='控量',
         hit=min(REC[k][0] for k in ['螺纹钢12', '螺纹钢14'])),
    dict(name='螺纹钢 16～32', n=7, rep='螺纹钢Φ25', repk='螺纹钢25', cat='螺纹钢', dia=25, tons=320.000, wk=40.000, fifo=3058.00, act='观望',
         hit=min(REC['螺纹钢%d' % d][0] for d in [16, 18, 20, 22, 25, 28, 32])),
]
for g in G:
    c = CUR[g['repk']]
    g['last'] = c['last']; g['low'], g['high'] = c['A']
    g['weeks'] = g['tons'] / g['wk']
    g['dlo'] = g['tons'] * (g['low'] - g['last']) / 10000.0
    g['dhi'] = g['tons'] * (g['high'] - g['last']) / 10000.0
    g['chg5'], g['chg20'] = c['chg5'], c['chg20']
    g['ser'] = real_series(g['cat'], g['dia'])
    g['max20'] = max(x[1] for x in g['ser'][-20:]); g['min20'] = min(x[1] for x in g['ser'][-20:])
    g['gap'] = g['ser'][-1][2] - g['ser'][-1][1]
    g['gap20'] = g['gap'] - (g['ser'][0][2] - g['ser'][0][1])
    g['asof'] = c['date']

# ---------- 公共 CSS（1 rpx = 1 px，帧宽 750） ----------
CSS = '''
*{box-sizing:border-box;margin:0;padding:0}
body{background:#fff;font-family:-apple-system,"PingFang SC","Helvetica Neue",sans-serif;color:#1F1E1D;font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased}
.wrap{padding:48px 56px 56px;display:flex;flex-direction:column;gap:32px;background:#fff}
.cols{display:flex;gap:64px;align-items:flex-start}
.col{width:750px}
.hd{font-size:30px;font-weight:700;margin-bottom:16px;color:#25272A}
.hd small{font-size:24px;font-weight:500;color:#5F6368;margin-left:12px}
.ann{width:750px;margin-top:24px;font-size:24px;line-height:1.7;color:#3D3A35}
.ann b{color:#1F1E1D}
.ann p{margin-bottom:8px}
.frame{position:relative;width:750px;overflow:hidden;border-radius:56px;background:linear-gradient(165deg,#F2F0EC 0%,#EAE7E2 58%,#E3DFD8 100%);box-shadow:0 0 0 2px rgba(60,50,40,.14),0 24px 60px -24px rgba(60,50,40,.30);color:#1F1E1D}
.frame:before{content:'';position:absolute;inset:0;pointer-events:none;background:radial-gradient(520px 420px at 14% 6%,rgba(120,184,186,.26),rgba(120,184,186,0) 70%),radial-gradient(560px 460px at 92% 38%,rgba(236,208,160,.30),rgba(236,208,160,0) 70%),radial-gradient(520px 420px at 20% 80%,rgba(190,200,222,.28),rgba(190,200,222,0) 70%)}
.frame.lite:before{display:none}
.frame>*{position:relative}
:root{--bg:#F5F3EE;--ink:#1F1E1D;--numink:#2A251C;--ink2:#3D3A35;--gray:#766F65;--gray2:#8C867C;--line:#EBE6DD}
.nav{height:104px;display:flex;align-items:flex-end;justify-content:center;padding-bottom:20px;font-size:34px;font-weight:600;position:relative}
.nav svg{position:absolute;left:32px;bottom:22px}
.pg{padding:24px 32px 40px}
/* ---- 改前：aic 磨砂内容卡（照 components/ai-card + pages/prices wxss 逐值） ---- */
.aic{border-radius:44px;padding:32px;margin-bottom:40px;background:linear-gradient(180deg,rgba(255,255,255,.72) 0%,rgba(255,255,255,.54) 55%,rgba(255,255,255,.46) 100%);backdrop-filter:blur(30px) saturate(1.5);box-shadow:inset 0 2px 0 rgba(255,255,255,1),inset 0 0 0 2px rgba(255,255,255,.78),inset 0 -20px 40px -24px rgba(255,255,255,.6),0 0 0 1px rgba(120,108,92,.16),0 2px 4px rgba(60,50,40,.04),0 20px 60px -12px rgba(60,50,40,.10)}
.aic-hd{display:flex;align-items:center;justify-content:space-between;margin-bottom:16px}
.aic-t{flex:1;font-size:30px;font-weight:600;color:var(--numink)}
.ait{display:inline-block;padding:8px 16px;border-radius:16px;background:rgba(118,112,104,.12);font-size:22px;line-height:1;color:var(--gray)}
.aic-gen{margin:-8px 0 16px;font-size:22px;color:var(--gray)}
.aic-bd{font-size:30px;line-height:1.7;color:var(--ink2)}
.aic-ft{margin-top:16px;font-size:22px;color:var(--gray)}
.aib-row{display:flex;align-items:center;padding:16px 0}
.aib-row+.aib-row{border-top:1px solid var(--line)}
.aib-spec{flex:1;font-size:30px;font-weight:600;color:var(--ink)}
.aib-range{white-space:nowrap;text-align:right;font-size:30px;font-weight:700;color:var(--numink)}
.aib-u{font-size:22px;font-weight:500;color:var(--gray);margin-left:8px}
.aib-tr{width:112px;text-align:right;font-size:26px;font-weight:600;color:var(--ink2);white-space:nowrap}
.aib-n{margin-top:8px;font-size:22px;color:var(--gray)}
.aic.lite{background:#FAF8F4;border:1px solid #D9D5CC;box-shadow:none;backdrop-filter:none}
/* ---- 页内不动的部分：扫描图片导入指导价 入口 ---- */
.g3{border-radius:36px;background:linear-gradient(180deg,rgba(255,255,255,.30) 0%,rgba(255,255,255,.18) 100%);backdrop-filter:blur(22px) saturate(1.7);box-shadow:inset 0 1px 0 rgba(255,255,255,.85),inset 0 0 0 1px rgba(255,255,255,.55),0 12px 32px rgba(0,0,0,.07)}
.lite .g3{background:#FAF8F4;border:1px solid #D9D5CC;box-shadow:none;backdrop-filter:none}
.entry{padding:0 40px;margin-bottom:40px;display:flex;align-items:center;min-height:112px}
.entry .ien{flex:1;font-size:30px;font-weight:600}
.entry .iic{width:48px;height:48px;margin-right:24px}
.entry .ar{font-size:36px;color:var(--gray2)}
/* ---- 改后：玻璃块 / 数格 / 区间条 ---- */
.gp{border-radius:44px;padding:32px;margin-bottom:40px;background:linear-gradient(180deg,rgba(255,255,255,.52) 0%,rgba(255,255,255,.30) 100%);backdrop-filter:blur(30px) saturate(1.6);box-shadow:inset 0 2px 0 rgba(255,255,255,.95),inset 0 0 0 2px rgba(255,255,255,.62),inset 0 -20px 40px -24px rgba(255,255,255,.55),0 0 0 1px rgba(120,108,92,.14),0 20px 60px -12px rgba(60,50,40,.10)}
.lite .gp{background:#FAF8F4;border:1px solid #D9D5CC;box-shadow:none;backdrop-filter:none}
.gh{display:flex;align-items:center;justify-content:space-between;min-height:56px}
.gh .t{font-size:32px;font-weight:700;color:var(--numink)}
.gh .d{font-size:22px;color:var(--gray)}
.hl{margin:16px 0 24px;font-size:36px;line-height:1.4;font-weight:700;color:var(--numink)}
.grp{border-top:1px solid var(--line);padding-top:8px}
.grp .r1{display:flex;align-items:center;min-height:96px}
.grp .nm{flex:1;display:flex;align-items:baseline;gap:16px}
.grp .nm b{font-size:30px;font-weight:600;color:var(--ink)}
.grp .nm i{font-style:normal;font-size:22px;color:var(--gray)}
.grp .chev{width:48px;height:48px;margin-left:8px}
.tag{display:inline-flex;align-items:center;gap:8px;height:56px;padding:0 24px 0 16px;border-radius:28px;font-size:26px;font-weight:600;position:relative;isolation:isolate;overflow:hidden}
.tag svg{width:32px;height:32px;flex-shrink:0}
.tag.c{color:#1f5a5c;background:radial-gradient(120% 90% at 16% 0%,rgba(255,255,255,.42),rgba(255,255,255,0) 62%),linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 -2px 0 rgba(31,90,92,.20),inset 0 0 0 2px rgba(66,146,150,.42),0 8px 20px rgba(48,120,124,.18)}
.tag.w{color:#7A5A1E;background:radial-gradient(120% 90% at 16% 0%,rgba(255,255,255,.42),rgba(255,255,255,0) 62%),linear-gradient(158deg,rgba(196,160,92,.30) 0%,rgba(196,160,92,.14) 52%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 -2px 0 rgba(122,90,30,.16),inset 0 0 0 2px rgba(168,141,78,.38),0 8px 20px rgba(150,110,40,.14)}
.tag.n{color:#4A4741;background:linear-gradient(180deg,rgba(255,255,255,.80),rgba(250,250,247,.55));box-shadow:inset 0 3px 0 rgba(255,255,255,.95),inset 0 -2px 0 rgba(60,76,68,.14),inset 0 0 0 2px rgba(255,255,255,.7),0 8px 20px rgba(30,36,40,.08)}
.lite .tag.c{background:#CDE5E4;box-shadow:inset 0 0 0 2px rgba(66,146,150,.42)}
.lite .tag.w{background:#F0E6CF;box-shadow:inset 0 0 0 2px rgba(168,141,78,.38)}
.lite .tag.n{background:#F6F6F4;box-shadow:inset 0 0 0 2px #D2D4D2}
.bar{position:relative;height:128px;margin:0 0 8px}
.bar .trk{position:absolute;left:0;right:0;top:48px;height:32px;border-radius:16px;background:rgba(118,112,104,.12);box-shadow:inset 0 2px 4px rgba(60,50,40,.14),inset 0 0 0 1px rgba(255,255,255,.5)}
.bar .seg{position:absolute;top:48px;height:32px;border-radius:16px;background:radial-gradient(120% 90% at 16% 0%,rgba(255,255,255,.42),rgba(255,255,255,0) 62%),linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 0 0 2px rgba(66,146,150,.42),0 6px 14px rgba(48,120,124,.20)}
.lite .bar .trk{background:#E8E6E0;box-shadow:none}
.lite .bar .seg{background:#CDE5E4;box-shadow:inset 0 0 0 2px rgba(66,146,150,.42)}
.bar .dot{position:absolute;top:44px;width:40px;height:40px;margin-left:-20px;border-radius:50%;background:var(--numink);box-shadow:0 0 0 6px rgba(255,255,255,.92),0 6px 14px rgba(60,50,40,.28)}
.bar .fl{position:absolute;top:32px;width:4px;height:64px;margin-left:-2px;border-radius:2px;background:#8C6A3A}
.bar .lb{position:absolute;font-size:22px;line-height:32px;white-space:nowrap;color:var(--ink2);transform:translateX(-50%)}
.bar .lb.up{top:0}.bar .lb.dn{top:96px}
.bar .lb b{font-weight:700;color:var(--numink);margin-left:8px}
.bar .lb.l{transform:none}
.cells{display:flex}
.cells .c{flex:1;min-width:0;padding:0 8px;border-left:1px solid var(--line)}
.cells .c:first-child{border-left:none;padding-left:0}
.cells .k{font-size:22px;line-height:1.4;color:var(--gray);min-height:62px}
.cells .v{font-size:32px;line-height:48px;font-weight:700;color:var(--numink);margin-top:4px;white-space:nowrap}
.cells .v.pos{color:#436E4D}.cells .v.neg{color:#B24A38}
.cells.g3c .c{flex:0 0 33.333%}
.cells+.cells{margin-top:24px}
.cells.g3c{flex-wrap:wrap}.cells.g3c .c:nth-child(4){border-left:none;padding-left:0}
.cells.g3c .c:nth-child(n+4){margin-top:24px}
.sub{height:96px;border-radius:48px;display:flex;align-items:center;justify-content:center;gap:12px;font-size:30px;font-weight:600;position:relative;isolation:isolate;overflow:hidden}
/* V2-17 胶囊四层：ksn 流光(静帧不显)／phl 上亮／pbg 青瓷染色／::after 左右边缘亮边 + kshp 阴影 */
.cap2{color:#1f5a5c;text-shadow:0 1px 0 rgba(255,255,255,.6);background:linear-gradient(105deg,transparent 38%,rgba(255,255,255,.66) 50%,transparent 62%) 150% 0/250% 100% no-repeat,linear-gradient(180deg,rgba(255,255,255,.34),rgba(255,255,255,0) 54%) 2px 2px/calc(100% - 4px) 100% no-repeat,radial-gradient(120% 90% at 16% 0%,rgba(255,255,255,.42),rgba(255,255,255,0) 62%),linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 -2px 0 rgba(31,90,92,.20),inset 0 0 0 2px rgba(66,146,150,.42),0 12px 28px rgba(48,120,124,.22),0 2px 4px rgba(30,36,40,.08)}
.cap2:after{content:'';position:absolute;z-index:-1;left:0;top:0;right:0;bottom:0;border-radius:inherit;pointer-events:none;box-shadow:inset 8px 0 8px -6px rgba(255,255,255,.95),inset -8px 0 8px -6px rgba(255,255,255,.95),inset 0 -12px 16px -12px rgba(255,255,255,.35);-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 30%,#000 70%,transparent 100%)}
.lite .cap2{background:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 0 0 2px rgba(66,146,150,.42);text-shadow:none}
.lite .cap2:after{display:none}
/* ---- 半屏 ---- */
.dim{position:absolute;inset:0;background:rgba(40,36,30,.34);z-index:2}
.sheet{position:absolute;left:0;right:0;bottom:0;z-index:3;border-radius:56px 56px 0 0;padding:16px 32px 66px;background:linear-gradient(180deg,rgba(255,255,255,.88) 0%,rgba(250,248,244,.80) 100%);backdrop-filter:blur(36px) saturate(1.6);box-shadow:inset 0 2px 0 rgba(255,255,255,1),inset 0 0 0 2px rgba(255,255,255,.7),0 -20px 60px -12px rgba(60,50,40,.22)}
.lite .sheet{background:#FAF8F4;border-top:1px solid #D9D5CC;box-shadow:none;backdrop-filter:none}
.grab{width:72px;height:8px;border-radius:4px;background:rgba(118,112,104,.34);margin:0 auto 8px}
.sh1{display:flex;align-items:center;min-height:96px}
.sh1 .t{flex:1;font-size:36px;font-weight:700;color:var(--numink)}
.sh1 .x{width:88px;height:88px;display:flex;align-items:center;justify-content:center;margin-right:-24px}
.lg{display:flex;gap:32px;align-items:center;margin:8px 0 8px;font-size:22px;color:var(--ink2)}
.lg span{display:flex;align-items:center;gap:8px}
.lg i{display:block;width:32px;height:6px;border-radius:3px}
.sheet .why{display:flex;gap:16px;align-items:flex-start;margin:32px 0 32px;padding-top:24px;border-top:1px solid var(--line)}
.sheet .why .tx{flex:1;font-size:28px;line-height:1.6;color:var(--ink)}
.mtag{display:inline-flex;align-items:center;gap:8px;height:48px;padding:0 16px 0 12px;border-radius:24px;font-size:24px;font-weight:600;color:#1f5a5c;flex-shrink:0;background:radial-gradient(120% 90% at 16% 0%,rgba(255,255,255,.42),rgba(255,255,255,0) 62%),linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 0 0 2px rgba(66,146,150,.42)}
.mtag svg{width:28px;height:28px}
.lite .mtag{background:#CDE5E4;box-shadow:inset 0 0 0 2px rgba(66,146,150,.42)}
/* ---- 数据不足 ---- */
.ins{display:flex;align-items:center;gap:16px;min-height:96px}
.ins .ic{width:56px;height:56px;border-radius:28px;display:flex;align-items:center;justify-content:center;background:linear-gradient(180deg,rgba(255,255,255,.80),rgba(250,250,247,.55));box-shadow:inset 0 3px 0 rgba(255,255,255,.95),inset 0 0 0 2px rgba(255,255,255,.7),0 6px 14px rgba(30,36,40,.08)}
.lite .ins .ic{background:#F6F6F4;box-shadow:inset 0 0 0 2px #D2D4D2}
.ins .nm{flex:1;font-size:30px;font-weight:600;color:var(--ink)}
.ins .st{font-size:28px;font-weight:600;color:#7A5A1E}
.dash{position:relative;height:32px;margin:24px 0 8px;border-radius:16px;border:2px dashed rgba(118,112,104,.42)}
'''

SVG = {
 'back': '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#43464A" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
 'chev': '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="#8C867C" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
 'x': '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#43464A" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
 '补货': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M12 9v6M9 12h6"/></svg>',
 '控量': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M9 12h6"/></svg>',
 '观望': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.6"/></svg>',
 'spark': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2 5.5L19.5 10 14 12l-2 5.5L10 12 4.5 10 10 8.5z"/><path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/></svg>',
 'warn': '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#7A5A1E" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18h16M6 18l3-8 3 5 2-3 4 6"/></svg>',
 'imp': '<svg class="iic" viewBox="0 0 24 24" fill="none" stroke="#4A8FB8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 12h8"/></svg>',
}

def nav():
    return '<div class="nav">%s每日指导价</div>' % SVG['back']
def entry():
    return '<div class="g3 entry">%s<div class="ien">扫描图片导入指导价</div><span class="ar">›</span></div>' % SVG['imp']

# ---------- 改前（照现页：aiBand.rows 前 6 行） ----------
OLD6 = [('Φ12×9000', '螺纹钢12'), ('Φ14×9000', '螺纹钢14'), ('Φ16×9000', '螺纹钢16'), ('Φ18×9000', '螺纹钢18'), ('Φ20×9000', '螺纹钢20'), ('Φ25×9000', '螺纹钢25')]
def money0(n): return '{:,}'.format(int(round(n)))
def old_card(lite=False):
    rows = ''
    for nm, k in OLD6:
        lo, hi = CUR[k]['A']
        tr = trend_of(k)
        arrow = {'偏涨': '↑', '偏跌': '↓', '震荡': '↔'}[tr]
        rows += '<div class="aib-row"><span class="aib-spec">%s</span><span class="aib-range">%s–%s<span class="aib-u">元/吨</span></span><span class="aib-tr">%s %s</span></div>' % (nm, money0(lo), money0(hi), arrow, tr)
    return ('<div class="aic %s"><div class="aic-hd"><span class="aic-t">价格走势预判</span><span class="ait">AI 研判</span></div>'
            '<div class="aic-gen">10-17 06:30</div><div class="aic-bd">%s<div class="aib-n">区间约八成把握</div></div><div class="aic-ft">AI 建议，需人工确认</div></div>') % ('lite' if lite else '', rows)

# ---------- 改后：090-1 ----------
def barhtml(g):
    W = 622.0
    lo_ax = g['fifo'] - 40; hi_ax = g['high'] + 50
    sc = W / (hi_ax - lo_ax)
    X = lambda p: (p - lo_ax) * sc
    xl, xh, xd, xf = X(g['low']), X(g['high']), X(g['last']), X(g['fifo'])
    h = '<div class="bar"><div class="trk"></div>'
    h += '<div class="seg" style="left:%.0fpx;width:%.0fpx"></div>' % (xl, xh - xl)
    h += '<div class="fl" style="left:%.0fpx"></div>' % xf
    h += '<div class="dot" style="left:%.0fpx"></div>' % xd
    h += '<span class="lb up l" style="left:0">%s</span>' % g['rep'].replace('Φ', ' Φ')
    h += '<span class="lb up" style="left:%.0fpx">挂牌价<b>%s</b></span>' % (min(max(xd, 150), W - 150), m2(g['last']))
    h += '<span class="lb dn" style="left:%.0fpx">成本线<b>%s</b></span>' % (max(xf, 130), m2(g['fifo']))
    h += '<span class="lb dn" style="left:%.0fpx">%s</span>' % (xl - 6, m2(g['low']))
    h += '<span class="lb dn" style="left:%.0fpx">%s</span>' % (min(xh + 6, W - 56), m2(g['high']))
    return h + '</div>'

def group_new(g, idx):
    cls = {'补货': 'c', '控量': 'w', '观望': 'n'}[g['act']]
    h = '<div class="grp"><div class="r1"><div class="nm"><b>%s</b><i>%d 个规格</i></div><span class="tag %s">%s%s</span>%s</div>' % (g['name'], g['n'], cls, SVG[g['act']], g['act'], SVG['chev'])
    h += barhtml(g)
    h += ('<div class="cells">'
          '<div class="c"><div class="k">够卖<br>（周）</div><div class="v">%s</div></div>'
          '<div class="c"><div class="k">货值下沿<br>（万元）</div><div class="v neg">%s</div></div>'
          '<div class="c"><div class="k">货值上沿<br>（万元）</div><div class="v pos">%s</div></div>'
          '<div class="c"><div class="k">近 20 期命中<br>（次）</div><div class="v">%d</div></div></div></div>') % (
          '{:.1f}'.format(g['weeks']), m3(g['dlo'], True), m3(g['dhi'], True), g['hit'])
    return h

def new_card(lite=False, only=None, headline=None):
    gs = [g for i, g in enumerate(G) if (only is None or i in only)]
    h = '<div class="gp"><div class="gh"><span class="t">价格走势预判</span><span class="d">10-17 06:30</span></div>'
    h += '<div class="hl">%s</div>' % (headline or '先补高线／盘螺，螺纹钢 12～14 控量')
    h += ''.join(group_new(g, i) for i, g in enumerate(gs))
    return h + '</div>'

def page(inner, lite=False, h=None):
    return '<div class="frame %s"%s>%s<div class="pg">%s</div></div>' % ('lite' if lite else '', (' style="height:%dpx"' % h) if h else '', nav(), inner)

def ann(items):
    return '<div class="ann">%s</div>' % ''.join('<p>%s</p>' % i for i in items)

def doc(title_l, title_r, left, right, ann_l, ann_r, head):
    return ('<!doctype html><html><head><meta charset="utf-8"><title>%s</title><style>%s</style></head><body><div class="wrap">'
            '<div class="hd">%s</div><div class="cols"><div class="col"><div class="hd">%s</div>%s%s</div><div class="col"><div class="hd">%s</div>%s%s</div></div></div></body></html>') % (
            head, CSS, head, title_l, left, ann(ann_l), title_r, right, ann(ann_r))

# ---------- 090-2 半屏 ----------
def chart(g):
    ser = g['ser'][-20:]
    W, H = 622, 300
    ys = [s[1] for s in ser]
    lo_y, hi_y = min(ys + [g['low']]) - 10, max(ys + [g['high']]) + 10
    padl, padr = 0, 150
    nx = 19 + 5
    xs = lambda i: padl + (W - padl - padr + 150 * 0) * i / 19.0 if i <= 19 else (W - padr) + (padr) * (i - 19) / 5.0
    xs = lambda i: (W - 24 - 140) * i / 19.0 if i <= 19 else (W - 24 - 140) + 140 * (i - 19) / 5.0
    ypx = lambda v: 24 + (H - 48) * (hi_y - v) / (hi_y - lo_y)
    # 挂牌价线
    pts = ' '.join('%.1f,%.1f' % (xs(i), ypx(s[1])) for i, s in enumerate(ser))
    last = ser[-1][1]
    half5 = (g['high'] - g['low']) / 2.0
    up, dn = [], []
    for k in range(0, 6):
        hk = half5 * math.sqrt(k / 5.0)
        up.append('%.1f,%.1f' % (xs(19 + k), ypx(last + hk)))
        dn.append('%.1f,%.1f' % (xs(19 + k), ypx(last - hk)))
    fan = ' '.join(up) + ' ' + ' '.join(reversed(dn))
    # 网价线（独立子图：价差恒定时与挂牌价平行）
    ns = [s[2] for s in ser]
    nlo, nhi = min(ns) - 10, max(ns) + 10
    H2 = 0
    ny = lambda v: 8 + (H2 - 16) * (nhi - v) / (nhi - nlo)
    npts = ' '.join('%.1f,%.1f' % (xs(i), ny(s[2])) for i, s in enumerate(ser))
    gid = 'f%d' % g['dia']
    svg = ('<svg width="%d" height="%d" viewBox="0 0 %d %d">'
           '<defs><linearGradient id="%s" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#4C9EA2" stop-opacity=".40"/><stop offset="1" stop-color="#4C9EA2" stop-opacity=".12"/></linearGradient></defs>'
           '<line x1="0" x2="%d" y1="%.1f" y2="%.1f" stroke="#EBE6DD" stroke-width="2"/>'
           '<polygon points="%s" fill="url(#%s)" stroke="rgba(66,146,150,.55)" stroke-width="2"/>'
           '<polyline points="%s" fill="none" stroke="#2A251C" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>'
           '<circle cx="%.1f" cy="%.1f" r="9" fill="#2A251C" stroke="#fff" stroke-width="4"/>'
           '<text x="%d" y="%.1f" font-size="22" font-weight="700" fill="#2A251C" text-anchor="end">%s</text>'
           '<text x="%d" y="%.1f" font-size="22" font-weight="700" fill="#2A251C" text-anchor="end">%s</text>'
           '<text x="0" y="%d" font-size="22" fill="#766F65">%s</text><text x="%d" y="%d" font-size="22" fill="#766F65" text-anchor="end">%s</text>'
           '</svg>') % (W, H + 44, W, H + 44, gid, W, 24, 24,
                        fan, gid, pts, xs(19), ypx(last),
                        W, ypx(g['high']) - 8, m2(g['high']), W, ypx(g['low']) + 26, m2(g['low']),
                        H + 36, ser[0][0][5:], int(xs(19)), H + 36, ser[-1][0][5:])
    return svg

def sheet_html(g, lite=False):
    cell = lambda k, v: '<div class="c"><div class="k">%s</div><div class="v">%s</div></div>' % (k, v)
    cells = ('<div class="cells g3c">' + cell('近 5 期变动<br>（元/吨）', m2(g['chg5'], True)) + cell('近 20 期变动<br>（元/吨）', m2(g['chg20'], True)) +
             cell('近 20 期最高<br>（元/吨）', m2(g['max20'])) + cell('近 20 期最低<br>（元/吨）', m2(g['min20'])) +
             cell('在库<br>（吨）', m3(g['tons'])) + cell('够卖<br>（周）', '{:.1f}'.format(g['weeks'])) + '</div>')
    why = '近 5 期、近 20 期挂牌价都涨 %s 元/吨；在库 %s 吨只够卖 %s 周，先补货。' % (
        m2(g['chg5']).replace('+', ''), m3(g['tons']), '{:.1f}'.format(g['weeks']))
    return ('<div class="dim"></div><div class="sheet"><div class="grab"></div>'
            '<div class="sh1"><span class="t">%s</span><span class="tag c" style="margin-right:16px">%s补货</span><span class="x">%s</span></div>'
            '<div class="lg"><span><i style="background:#2A251C"></i>挂牌价</span><span><i style="background:rgba(66,146,150,.45)"></i>往后 5 期区间</span></div>'
            '%s<div style="height:24px"></div>%s'
            '<div class="why"><span class="mtag">%s混元</span><div class="tx">%s</div></div>'
            '<div class="sub cap2">%s问 AI</div></div>') % (g['rep'].replace('Φ', ' Φ') + ' mm', SVG['补货'].replace('<svg ', '<svg style="width:32px;height:32px" '), SVG['x'], chart(g), cells,
                                                         SVG['spark'], why, SVG['spark'].replace('<svg ', '<svg style="width:36px;height:36px" '))

# ---------- 数据不足 ----------
def insufficient_card(lite=False):
    h = '<div class="gp"><div class="gh"><span class="t">价格走势预判</span><span class="d">10-17 06:30</span></div>'
    h += '<div class="hl">先补高线／盘螺，螺纹钢 12～14 控量</div>'
    h += group_new(G[0], 0)
    h += ('<div class="grp"><div class="ins"><span class="ic">%s</span><span class="nm">盘螺 14 mm</span><span class="st">数据不足</span></div>'
          '<div class="dash"></div>'
          '<div class="cells"><div class="c"><div class="k">已有发布日<br>（期）</div><div class="v">1</div></div>'
          '<div class="c"><div class="k">出区间至少<br>（期）</div><div class="v">3</div></div>'
          '<div class="c"></div><div class="c"></div></div></div>') % SVG['warn']
    return h + '</div>'

def render(htmlpath, png):
    tmp = htmlpath
    r = subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--user-data-dir=' + UD, '--hide-scrollbars', '--force-device-scale-factor=1',
                        '--window-size=1700,5000', '--virtual-time-budget=1500', '--dump-dom', 'file://' + tmp], capture_output=True, text=True, timeout=180)
    import re
    m = re.search(r'data-h="(\d+)"', r.stdout)
    H = int(m.group(1)) if m else 3000
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--user-data-dir=' + UD, '--hide-scrollbars', '--force-device-scale-factor=1',
                    '--window-size=1700,%d' % (H + 8), '--virtual-time-budget=1500', '--screenshot=' + png, 'file://' + tmp], capture_output=True, timeout=180)
    from PIL import Image, ImageChops
    im = Image.open(png).convert('RGB'); bg = Image.new('RGB', im.size, (255, 255, 255))
    bb = ImageChops.difference(im, bg).getbbox()
    if bb: im.crop((0, 0, im.width, min(im.height, bb[3] + 56))).save(png)
    return r.stdout

HSCRIPT = '<script>window.addEventListener("load",function(){document.body.setAttribute("data-h",document.querySelector(".wrap").getBoundingClientRect().height)})</script>'

def write(name, html, check=True):
    p = os.path.join(OUT, name + '.html')
    io.open(p, 'w', encoding='utf-8').write(html.replace('</body>', HSCRIPT + '</body>'))
    png = os.path.join(OUT, name + '.png')
    render(p, png)
    return p, png

def main():
    g1 = G[0]
    # 090-1
    left = page(old_card() + entry())
    right = page(new_card() + entry())
    h1 = doc('改前（现页面还原）', '改后', left, right,
             ['<b>改前</b>：六个规格各占一行，区间雷同、趋势全是「↔ 震荡」；标「AI 研判」但没有结论、没有动作，库存和成本都没用上。',
              '<b>下方「扫描图片导入指导价」原样不动。</b>'],
             ['<b>改后</b>：结论先行一句→三组规格（同走势合并）各有一条区间条（带当前挂牌价点、我方 FIFO 成本线）→数格（够卖周数、在库货值随区间下沿／上沿的变化、近 20 期区间命中）。',
              '方向不下判断：回测显示方向规则前后段反转，不能标涨跌，所以卡面只有区间、动作和货值变动。',
              '库存吨、FIFO 成本、周出货量为<b>示意数</b>；挂牌价、区间、近 20 期命中为真数（回测同源）。「补货／控量／观望」阈值（够卖周数 &lt;2／&gt;10）待定。',
              '借鉴：Apple 股市的区间条（低—高横条＋当前价点）；同花顺的「先给结论、再给数格」；彭博的成本线叠在区间上。'],
             '问090-1 卡首屏 改前｜改后')
    write('090-1-卡首屏', h1)
    # 090-2
    left2 = page(old_card() + entry())
    fr = page(new_card() + entry(), h=1900)
    # 半屏叠在页面上：把 sheet 放进 frame
    fr = fr.replace('</div></div>' + '', '</div></div>', 1)
    sheet_frame = '<div class="frame" style="height:1900px">%s<div class="pg">%s</div>%s</div>' % (nav(), new_card(only=[0]) , sheet_html(g1))
    h2 = doc('改前（现页面还原）', '改后：点开「高线／盘螺」一行的半屏', '<div class="frame" style="height:1900px">' + nav() + '<div class="pg">' + old_card() + entry() + '</div></div>', sheet_frame,
             ['<b>改前</b>：行不能点，看不到走势、依据和对库存的影响。'],
             ['<b>改后</b>：近 20 期挂牌价线＋往后 5 期扇形区间；六格依据数（近 5 期、近 20 期变动，近 20 期最高、最低，在库吨，够卖周数）；一句由混元写、只引用这些数的理由；「问 AI」青瓷胶囊（V2-17 四层）。',
              '网价−挂牌价在全部历史里恒为 375，没有信息，故图和数格里都不放。',
              '在库吨、够卖周数为<b>示意数</b>；图中价格、近 5／20 期变动为真数。理由句里每个数都出现在页面上。',
              '借鉴：Apple 股市的折线＋预测扇形；同花顺的依据数格；彭博的一句话结论条。'],
             '问090-2 点开某规格半屏 改前｜改后')
    write('090-2-半屏', h2)
    # 090-3a 数据不足
    left3 = '<div class="frame" style="height:1300px">' + nav() + '<div class="pg">' + entry() + '</div></div>'
    right3 = '<div class="frame" style="height:1300px">' + nav() + '<div class="pg">' + insufficient_card() + entry() + '</div></div>'
    h3 = doc('改前：数据不足时整张卡不出现', '改后：数据不足', left3, right3,
             ['<b>改前</b>：不足 3 期的规格被批量任务静默丢掉；全不足则整张卡消失，没有任何提示。'],
             ['<b>改后</b>：不足 3 期不出区间，该行直接写「数据不足」，用数格给已有期数和所需期数，不写灰字解释。示例用真数据：盘螺 14 mm 在导出里只有 1 个发布日。'],
             '问090-3a 数据不足 改前｜改后')
    write('090-3a-数据不足', h3)
    # 090-3b lite
    leftl = '<div class="frame lite">' + nav() + '<div class="pg">' + old_card(lite=True) + entry() + '</div></div>'
    rightl = '<div class="frame lite">' + nav() + '<div class="pg">' + new_card(lite=True) + entry() + '</div></div>'
    h4 = doc('改前 .lite 降级帧', '改后 .lite 降级帧', leftl, rightl,
             ['<b>改前</b>：降级为 #FAF8F4 底＋1px 线，其余同改前。'],
             ['<b>改后</b>：无模糊无亮边无阴影；玻璃块改 #FAF8F4＋1px 线，青瓷改实色浅染 #CDE5E4＋青色细线，区间条、胶囊、小标沿用 .lite 变量，信息一字不少。'],
             '问090-3b .lite 降级帧 改前｜改后')
    write('090-3b-lite降级', h4)

main()
