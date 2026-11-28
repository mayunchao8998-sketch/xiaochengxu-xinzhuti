# -*- coding: utf-8 -*-
# H 代号公共小函数：子页导航、玻璃区块、数格、胶囊、标签、底部固定条、折线小图
from lcommon import *
import mshot
shot = mshot.shot

CSSH = '''
.nv{height:44px;display:flex;align-items:center;padding:0 16px;gap:8px;font-size:17px;font-weight:700;color:#25272A}
.nv i{font-style:normal;font-size:22px;font-weight:400;color:#43464A;width:24px}
.gl{margin:8px 16px 0;padding:16px;border-radius:20px}
.gl.t0{margin-top:0}
.lb2{font-size:13px;font-weight:600;color:#43464A;display:flex;align-items:center;gap:8px;margin:16px 16px 0}
.lb2 .nn{margin-left:auto;font-size:13px;font-weight:600;color:#25272A}
.gl .lb2{margin:0 0 8px}
.ng2{display:flex;margin-top:8px}.ng2>div{flex:1;text-align:center;padding:4px 0;min-width:0}.ng2>div+div{border-left:.5px solid rgba(60,66,72,.14)}
.ng2 .k{font-size:11px;color:#5F6368;white-space:nowrap}.ng2 .v{font-size:20px;font-weight:700;margin-top:4px;color:#25272A;white-space:nowrap}
.ng2.q2{flex-wrap:wrap}.ng2.q2>div{flex:0 0 50%;padding:8px 0}.ng2.q2>div:nth-child(n+3){border-top:.5px solid rgba(60,66,72,.14)}.ng2.q2>div:nth-child(3){border-left:0}
.ng2.sz .v{font-size:18px}.ng2.sx .v{font-size:16px}.ng2 .v.vw{color:#7A5A14}.ng2 .v.ve{color:#8A3A32}.ng2 .v.vc{color:#1F5A5C}
.rw2{display:flex;align-items:center;min-height:48px;gap:8px;border-top:.5px solid rgba(60,66,72,.12);font-size:14px;color:#25272A}
.rw2:first-of-type{border-top:0}
.rw2 .a{flex:1;min-width:0}.rw2 .a b{display:block;font-size:14px;font-weight:600}.rw2 .a s{display:block;text-decoration:none;font-size:12px;color:#5F6368;margin-top:2px}
.rw2 .r{font-size:14px;font-weight:700;white-space:nowrap}
.rw2 .kk{width:56px;font-size:12px;color:#5F6368;flex-shrink:0}.rw2 .vv2{flex:1;font-size:14px;color:#25272A;min-width:0}
.tg{display:inline-flex;align-items:center;height:24px;padding:0 10px;border-radius:12px;font-size:11px;font-weight:600;white-space:nowrap;color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.30),rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.36)}
.tg.wn{color:#7A5A14;background:linear-gradient(158deg,rgba(214,170,80,.32),rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(176,136,58,.42)}
.tg.er{color:#8A3A32;background:linear-gradient(158deg,rgba(196,84,72,.26),rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(165,72,60,.38)}
.tg.nu{color:#4A4F55;background:linear-gradient(158deg,rgba(120,126,132,.20),rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(90,98,106,.28)}
.gl.wn{background:linear-gradient(158deg,rgba(214,170,80,.20),rgba(255,255,255,.52));border-color:rgba(255,255,255,.8)}
.gl.er{background:linear-gradient(158deg,rgba(196,84,72,.16),rgba(255,255,255,.52))}
.gl.gce{background:linear-gradient(158deg,rgba(92,170,172,.20),rgba(255,255,255,.52))}
.cm,.cs{display:flex;align-items:center;justify-content:center;height:44px;padding:0 20px;border-radius:22px;font-size:15px;font-weight:600;white-space:nowrap;position:relative}
.cm{color:#1F5A5C;background:radial-gradient(120% 90% at 16% 0%,rgba(255,255,255,.42),rgba(255,255,255,0) 62%),linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 8px 0 8px -6px rgba(255,255,255,.95),inset -8px 0 8px -6px rgba(255,255,255,.95),inset 0 0 0 1px rgba(66,146,150,.42),0 8px 18px rgba(48,120,124,.22);text-shadow:0 1px 0 rgba(255,255,255,.6)}
.cs{color:#3E5A4A;background:linear-gradient(180deg,rgba(252,252,250,.99),rgba(244,244,241,.99));box-shadow:inset 0 3px 0 rgba(255,255,255,.95),inset 8px 0 8px -6px rgba(255,255,255,.95),inset -8px 0 8px -6px rgba(255,255,255,.95),inset 0 -2px 0 rgba(60,76,68,.18),0 8px 18px rgba(30,36,40,.12)}
.cm.off{opacity:.4}.cm.sm,.cs.sm{height:36px;padding:0 16px;font-size:13px;border-radius:18px}
.cm.fl,.cs.fl{flex:1}
.lite .cm{background:#CDE5E4;box-shadow:inset 0 0 0 1px rgba(66,146,150,.42);text-shadow:none}
.lite .cs{background:#F6F6F4;box-shadow:inset 0 0 0 1px #D2D4D2;text-shadow:none}
.lite .tg{background:#E1F0EF;box-shadow:inset 0 0 0 1px rgba(24,88,92,.32)}
.lite .tg.wn{background:#F4E9D2;box-shadow:inset 0 0 0 1px rgba(176,136,58,.5)}
.lite .tg.er{background:#F6E4E0;box-shadow:inset 0 0 0 1px rgba(165,72,60,.45)}
.lite .tg.nu{background:#ECECEA;box-shadow:inset 0 0 0 1px rgba(90,98,106,.3)}
.lite .gl.wn{background:#FBF6EA!important}.lite .gl.er{background:#FBF0EE!important}.lite .gl.gce{background:#EEF6F5!important}
.fbar{position:absolute;left:0;right:0;bottom:0;padding:12px 16px 34px;display:flex;gap:8px;background:linear-gradient(180deg,rgba(255,255,255,.72),rgba(255,255,255,.52));backdrop-filter:blur(24px);box-shadow:inset 0 1px 0 #fff,0 -6px 20px rgba(60,66,90,.08);z-index:4}
.lite .fbar{background:#FDFBF7!important;backdrop-filter:none;box-shadow:none;border-top:.5px solid #D9D5CC}
.sgx{display:flex;margin:0 16px;padding:4px;border-radius:16px;background:rgba(70,76,82,.10);gap:4px}
.sgx div{flex:1;height:36px;display:flex;align-items:center;justify-content:center;font-size:14px;color:#43464A;border-radius:12px}
.sgx div.on{background:linear-gradient(180deg,rgba(255,255,255,.95),rgba(255,255,255,.75));font-weight:600;color:#25272A;box-shadow:inset 0 1px 0 #fff,0 2px 6px rgba(60,66,72,.10)}
.sgx div b{margin-left:4px;font-size:12px;color:#5F6368}
.ap2 .ph1{display:flex;align-items:center;gap:8px;font-size:13px;color:#43464A}.ap2 .ph1 b{font-size:15px;color:#25272A}
.ap2 .cust{font-size:16px;font-weight:700;margin-top:8px}
.ckb{width:24px;height:24px;border-radius:8px;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(255,255,255,.6));box-shadow:inset 0 0 0 1.5px rgba(92,100,107,.45)}
.ckb.on{background:linear-gradient(158deg,rgba(92,170,172,.42),rgba(255,255,255,.5));box-shadow:inset 0 0 0 1.5px rgba(66,146,150,.6)}
.dr2{position:absolute;left:0;right:0;bottom:0;padding:10px 16px 34px;border-radius:26px 26px 0 0;background:linear-gradient(180deg,rgba(255,255,255,.90),rgba(246,246,244,.84));box-shadow:inset 0 1px 0 #fff;backdrop-filter:blur(28px);z-index:6}
.dr2 .grab{width:36px;height:4px;border-radius:2px;background:rgba(60,66,72,.25);margin:0 auto 12px}
.dr2 .sht{font-size:16px;font-weight:700;margin-bottom:8px;display:flex;align-items:center;gap:8px}
.lite .dr2{background:#FDFBF7!important;box-shadow:none;backdrop-filter:none;border-top:.5px solid #D9D5CC}
.cx{display:inline-flex;align-items:center;gap:8px;height:32px;padding:0 12px;border-radius:16px;font-size:12px;font-weight:600;color:#1F5A5C;white-space:nowrap;background:linear-gradient(158deg,rgba(92,170,172,.30),rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.40);backdrop-filter:blur(14px)}
.lite .cx{background:#E1F0EF;box-shadow:inset 0 0 0 1px rgba(24,88,92,.32);backdrop-filter:none}
.row2h{display:flex;gap:8px;align-items:center;margin:8px 16px 0}
.sw2{width:44px;height:28px;border-radius:14px;flex-shrink:0;position:relative;background:rgba(70,76,82,.18);box-shadow:inset 0 0 0 1px rgba(60,66,72,.12)}
.sw2:after{content:'';position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 2px 4px rgba(30,36,40,.25)}
.sw2.on{background:linear-gradient(158deg,rgba(92,170,172,.55),rgba(66,146,150,.35))}.sw2.on:after{left:19px}
.pv{padding:0 12px;height:32px;display:inline-flex;align-items:center;border-radius:16px;font-size:14px;font-weight:700;background:rgba(255,255,255,.8);box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.12)}
.lite .pv{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.2)}
.spk{display:block;margin-top:8px}
.ctx{display:inline-flex;align-items:center;gap:8px;height:32px;padding:0 12px;border-radius:16px;font-size:12px;font-weight:600;color:#1F5A5C}
.hr1{height:.5px;background:rgba(60,66,72,.12);margin:8px 0}
.cap1{margin-top:8px}
.ib3{position:absolute;left:16px;right:16px;bottom:34px;height:56px;border-radius:28px;display:flex;align-items:center;gap:8px;padding:0 8px 0 20px;background:linear-gradient(180deg,rgba(255,255,255,.88),rgba(255,255,255,.64));border:1px solid rgba(255,255,255,.8);box-shadow:inset 0 1px 0 #fff,0 8px 22px rgba(60,66,90,.12);font-size:15px;color:#80848A}
.ib3 .go2{margin-left:auto;width:40px;height:40px;border-radius:50%;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(235,238,238,.7));box-shadow:inset 0 1px 0 #fff,0 2px 6px rgba(60,66,90,.14);display:flex;align-items:center;justify-content:center;color:#1F5A5C;font-size:18px}
.lite .ib3{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.2);backdrop-filter:none}
.ctxrow{position:absolute;left:16px;bottom:98px;z-index:3}
'''
gen.CSS += CSSH


def NAV(t, back=True):
    return '<div class=nv><i>%s</i>%s</div>' % ('‹' if back else '', t)


def GL(inner, cls='', style=''):
    return '<div class="g gl %s" style="%s">%s</div>' % (cls, style, inner)


def LB(t, n=''):
    return '<div class=lb2>%s%s</div>' % (t, ('<span class=nn>%s</span>' % n) if n else '')


def NG(cols, cls=''):
    """cols: [(标签, 数字, 色类)]；标签在上、数字在下、列对齐"""
    h = ''.join('<div><div class=k>%s</div><div class="v %s">%s</div></div>' % (c[0], c[2] if len(c) > 2 else '', c[1]) for c in cols)
    return '<div class="ng2 %s">%s</div>' % (cls, h)


def TG(t, k=''):
    return '<span class="tg %s">%s</span>' % (k, t)


def CM(t, cls=''): return '<div class="cm %s">%s</div>' % (cls, t)
def CS(t, cls=''): return '<div class="cs %s">%s</div>' % (cls, t)
def FB(*btns): return '<div class=fbar>%s</div>' % ''.join(btns)
def SG(items, on):
    return '<div class=sgx>%s</div>' % ''.join('<div class="%s">%s</div>' % ('on' if i == on else '', t) for i, t in enumerate(items))
def DR(title, inner, extra_head=''):
    return '<div class=scrim3></div><div class=dr2><div class=grab></div><div class=sht>%s%s</div>%s</div>' % (title, extra_head, inner)
def RW(a, sub='', r='', cls=''):
    return '<div class="rw2 %s"><div class=a><b>%s</b>%s</div>%s</div>' % (cls, a, ('<s>%s</s>' % sub) if sub else '', ('<div class=r>%s</div>' % r) if r else '')
def KV(k, v):
    return '<div class=rw2><span class=kk>%s</span><span class=vv2>%s</span></div>' % (k, v)
def CK(on=False):
    return '<span class="ckb%s">%s</span>' % (' on' if on else '', '<svg width=14 height=14 viewBox="0 0 24 24" fill=none stroke="#1F5A5C" stroke-width=3 stroke-linecap=round stroke-linejoin=round><path d="M5 12l5 5 9-10"/></svg>' if on else '')


def SPARK(vals, w=96, h=36, col='#3F8F92'):
    mn, mx = min(vals), max(vals)
    pts = []
    for i, v in enumerate(vals):
        x = 3 + i * (w - 6) / (len(vals) - 1)
        y = h - 4 - (v - mn) / (mx - mn or 1) * (h - 10)
        pts.append((x, y))
    line = ' '.join('%.1f,%.1f' % p for p in pts)
    area = line + ' %.1f,%d 3,%d' % (pts[-1][0], h, h)
    gid = 'g%d' % abs(hash(tuple(vals)) % 9999)
    return ('<svg class=spk width=%d height=%d viewBox="0 0 %d %d"><defs><linearGradient id=%s x1=0 y1=0 x2=0 y2=1><stop offset=0 stop-color="%s" stop-opacity=".34"/><stop offset=1 stop-color="%s" stop-opacity=".02"/></linearGradient></defs>'
            '<polygon points="%s" fill="url(#%s)"/><polyline points="%s" fill=none stroke="%s" stroke-width=2 stroke-linecap=round stroke-linejoin=round/><circle cx="%.1f" cy="%.1f" r=3 fill="#fff" stroke="%s" stroke-width=2/></svg>'
            % (w, h, w, h, gid, col, col, area, gid, line, col, pts[-1][0], pts[-1][1], col))


def IB3(txt='问点什么'):
    return '<div class=ib3>%s<span class=go2>↑</span></div>' % txt


def SH(name, title, meta, rows, h=None):
    """rows: [[frame,frame],...]，每排两格；gen.OUT 指向输出目录"""
    gen.OUT = OUT
    SHEET(name, title, meta, rows, 2, OUT, h=h or (len(rows) * 890 + 130))
    print(name, 'done')

# 并发抢 Chrome 时自动重试，并用独立用户目录
import subprocess as _sp, os as _os, time as _t
_orig_run = _sp.run
def _retry_run(cmd, *a, **k):
    if isinstance(cmd, list) and 'headless=new' in ' '.join(cmd):
        cmd = cmd + ['--user-data-dir=/tmp/mH_chrome_profile']
        last = None
        for i in range(8):
            try:
                return _orig_run(cmd, *a, **k)
            except _sp.CalledProcessError as e:
                last = e; _t.sleep(2)
        raise last
    return _orig_run(cmd, *a, **k)
gen.subprocess.run = _retry_run

# 小胶囊热区外扩到 44pt（不可见，只改点击范围）
gen.CSS += '''
.pc{position:relative}.pc:after{content:'';position:absolute;left:-8px;right:-8px;top:-7px;bottom:-7px}
'''
