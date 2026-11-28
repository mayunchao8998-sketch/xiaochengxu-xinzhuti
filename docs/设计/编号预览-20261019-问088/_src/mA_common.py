# -*- coding: utf-8 -*-
# 代号 A 公共小函数：基于 lcommon（沿用 E 组 / AI 页重做 p16 的手机框、气泡、数格）
from lcommon import *
import io, subprocess

CSSA = '''
.tk{display:inline-flex;align-items:center;height:24px;padding:0 10px;border-radius:12px;font-size:12px;font-weight:600;white-space:nowrap;color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.42) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.40),0 3px 8px rgba(48,120,124,.14)}
.tk.am{color:#7A5A1E;background:linear-gradient(158deg,rgba(214,172,92,.34) 0%,rgba(200,156,76,.17) 52%,rgba(255,255,255,.42) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(176,136,58,.42),0 3px 8px rgba(176,136,58,.14)}
.tk.gy{color:#4A5057;background:linear-gradient(158deg,rgba(120,128,136,.26) 0%,rgba(120,128,136,.13) 52%,rgba(255,255,255,.42) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(100,108,116,.32)}
.tk.rd{color:#8A3F37;background:linear-gradient(158deg,rgba(196,110,98,.30) 0%,rgba(196,110,98,.15) 52%,rgba(255,255,255,.42) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(165,72,60,.38)}
.lite .tk{background:#E1F0EF;box-shadow:inset 0 0 0 1px rgba(24,88,92,.32)}.lite .tk.am{background:#F5EBD2;box-shadow:inset 0 0 0 1px rgba(150,112,40,.4)}.lite .tk.gy{background:#ECEDEE;box-shadow:inset 0 0 0 1px rgba(100,108,116,.3)}.lite .tk.rd{background:#F6E4E0;box-shadow:inset 0 0 0 1px rgba(165,72,60,.36)}
.pr{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.pp{position:relative;display:inline-flex;align-items:center;height:36px;padding:0 16px;border-radius:18px;font-size:13px;color:#3E5A4A;white-space:nowrap;background:linear-gradient(180deg,rgba(255,255,255,.88),rgba(255,255,255,.56));box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(255,255,255,.6),0 3px 10px rgba(60,66,90,.10)}
.pp:after{content:'';position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}
.pp.k{color:#1F5A5C;font-weight:600;background:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.42) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.42),0 4px 10px rgba(48,120,124,.16)}
.lite .pp{background:#FAFAF8;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}.lite .pp.k{background:#CDE5E4;border:0;box-shadow:inset 0 0 0 1px rgba(66,146,150,.42)}
.cells2 .v{font-size:18px;white-space:nowrap}.cells2 .k{font-size:11px}
.cells2 .tk,.cells2 .src{margin-top:6px}
.cells2>div{min-width:0}
.cells2.c2 .v{font-size:20px}
.cells3 .v{font-size:20px;white-space:nowrap}
.sl{font-size:12px;font-weight:700;color:#1F5A5C;margin:12px 0 4px;display:flex;align-items:center;gap:6px}.sl:first-child{margin-top:0}
.sl i{width:4px;height:12px;border-radius:2px;background:rgba(66,146,150,.6)}
.hl{font-size:15px;font-weight:700;line-height:1.5;margin-bottom:4px}
.tx2{font-size:14px;line-height:1.6;color:#25272A}
.tx2 s{text-decoration:none}
.mk{display:inline-flex;align-items:center;height:20px;padding:0 8px;margin:0 2px;border-radius:10px;font-size:11px;font-weight:600;color:#8A3F37;vertical-align:1px;background:linear-gradient(158deg,rgba(196,110,98,.26),rgba(255,255,255,.42));box-shadow:inset 0 0 0 1px rgba(165,72,60,.36)}
.lite .mk{background:#F6E4E0;box-shadow:inset 0 0 0 1px rgba(165,72,60,.36)}
.cs{display:inline-flex;align-items:center;height:20px;padding:0 6px;margin-left:4px;border-radius:10px;font-size:10px;font-weight:500;color:#3F5F94;background:rgba(92,120,168,.14);white-space:nowrap;vertical-align:1px}
.cells2 .cs{display:flex;margin:6px auto 0;width:fit-content;vertical-align:0}
.kvr{display:flex;align-items:center;min-height:36px;font-size:13px;border-top:.5px solid rgba(60,66,72,.12)}.kvr:first-child{border:0}
.kvr .a{width:84px;flex-shrink:0;font-size:12px;color:#5F6368}.kvr .b{flex:1;font-size:14px;font-weight:600;color:#25272A}.kvr .b.no{color:#8A8F96;font-weight:500}
.sheetb{position:absolute;left:0;right:0;bottom:0;padding:10px 16px 34px;border-radius:26px 26px 0 0;background:linear-gradient(180deg,rgba(255,255,255,.90),rgba(246,246,244,.82));box-shadow:inset 0 1px 0 #fff;backdrop-filter:blur(28px);z-index:6}
.lite .sheetb{background:#FDFBF7!important;box-shadow:none;backdrop-filter:none;border-top:.5px solid #D9D5CC}
.sheetb .grab{width:36px;height:4px;border-radius:2px;background:rgba(60,66,72,.25);margin:0 auto 12px}
.sheetb .sht{font-size:16px;font-weight:700;margin-bottom:8px;display:flex;align-items:center;gap:8px}
.sheetb .sht .x{margin-left:auto;font-weight:400;color:#80848A;font-size:18px;width:44px;height:44px;display:flex;align-items:center;justify-content:center;margin-right:-12px}
.btn2{display:flex;gap:12px;margin-top:16px}
.btn2 .bb{flex:1;height:46px;border-radius:23px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600;color:#3E5A4A;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(255,255,255,.6));box-shadow:inset 0 1px 0 #fff,0 3px 10px rgba(60,66,90,.10)}
.btn2 .bb.k{color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 -1px 0 rgba(31,90,92,.2),inset 0 0 0 1px rgba(66,146,150,.42),0 8px 18px rgba(48,120,124,.22)}
.lite .btn2 .bb{background:#FAFAF8;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}.lite .btn2 .bb.k{background:#CDE5E4;border:0;box-shadow:inset 0 0 0 1px rgba(66,146,150,.42)}
.bar2{position:absolute;left:16px;right:16px;bottom:34px;display:flex;gap:12px;z-index:5}
.bar2 .bb{flex:1;height:46px;border-radius:23px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600;color:#3E5A4A;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(255,255,255,.6));box-shadow:inset 0 1px 0 #fff,0 3px 10px rgba(60,66,90,.10)}
.bar2 .bb.k{color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 -1px 0 rgba(31,90,92,.2),inset 0 0 0 1px rgba(66,146,150,.42),0 8px 18px rgba(48,120,124,.22)}
.lite .bar2 .bb{background:#FAFAF8;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}.lite .bar2 .bb.k{background:#CDE5E4;border:0;box-shadow:inset 0 0 0 1px rgba(66,146,150,.42)}
.hd2{display:flex;align-items:center;gap:8px;margin:12px 16px 0;font-size:17px;font-weight:700}
.hd2 .tk{margin-left:auto}
.pg{margin:8px 16px 0;padding:16px}
.pg .gl{font-size:12px;color:#5F6368;margin:0 0 8px}
.tbl2{width:100%;border-collapse:collapse;font-size:12px}.tbl2 th{font-weight:500;color:#5F6368;text-align:left;padding:6px 4px;font-size:11px}.tbl2 td{padding:8px 4px;border-top:.5px solid rgba(60,66,72,.12);font-variant-numeric:tabular-nums}
.tbl2 .n{text-align:right}.tbl2 th.n{text-align:right}
.xl{width:391px;background:#fff;border-radius:12px;box-shadow:0 8px 30px rgba(60,66,72,.14);overflow:hidden;font-size:11px}
.xl .xt{display:flex;height:32px;align-items:center;padding:0 12px;background:#F3F3F1;font-size:11px;color:#43464A;border-bottom:.5px solid #D9D9D6;gap:8px}
.xl .xt b{font-weight:600}
.xl table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
.xl th{background:#F7F7F5;font-weight:600;color:#3A3E44;padding:7px 8px;border:.5px solid #DADAD6;text-align:left;font-size:11px;white-space:nowrap}
.xl td{padding:7px 8px;border:.5px solid #E4E4E0;font-size:11.5px;white-space:nowrap;color:#25272A}
.xl td.n,.xl th.n{text-align:right}
.xl th.nw,.xl td.nw{background:rgba(92,170,172,.16);color:#1F5A5C}
.xl tr.ft td{background:#F7F7F5;color:#43464A;font-weight:600}
.xl .tabs{display:flex;height:28px;align-items:flex-end;padding:0 8px;background:#F3F3F1;border-top:.5px solid #D9D9D6;gap:4px}
.xl .tabs span{padding:4px 12px;font-size:11px;color:#5F6368;border-radius:6px 6px 0 0}.xl .tabs span.on{background:#fff;color:#1F5A5C;font-weight:600}.xl .tabs span.nw{background:rgba(92,170,172,.22);color:#1F5A5C;font-weight:600}
'''
gen.CSS += CSSA

def tk(t, c=''): return '<span class="tk %s">%s</span>' % (c, t)
def pp(t, k=False): return '<span class="pp%s">%s</span>' % (' k' if k else '', t)
def prow(*items):
    """items: 文案 或 (文案,True) 表示青瓷"""
    return '<div class=pr>%s</div>' % ''.join(pp(*([i] if isinstance(i, str) else list(i))) for i in items)
def cells(items, cls=''):
    """items: (标签, 数字, 附加html) ；标签在上、数字在下"""
    return '<div class="cells2 %s">%s</div>' % (cls, ''.join('<div><div class=k>%s</div><div class=v>%s</div>%s</div>' % (i[0], i[1], i[2] if len(i) > 2 else '') for i in items))
def AN(body, scope=None, cls=''):
    sc = '<div class=scope><i></i>%s</div>' % scope if scope else ''
    return '<div class=hi style="align-items:flex-start;gap:8px">%s<div style="flex:1;min-width:0"><div class="g %s" style="padding:16px;border-radius:20px 20px 20px 6px">%s%s</div></div></div>' % (orb(32), cls, sc, body)
def TX(t): return '<div class=tx2>%s</div>' % t
def SL(t): return '<div class=sl><i></i>%s</div>' % t
def kv(rows):
    return ''.join('<div class=kvr><span class=a>%s</span><span class="b%s">%s</span></div>' % (a, ' no' if b == '未提及' else '', b) for a, b in rows)
def sheetb(title, body, btns='', x=True):
    return '<div class=scrim3></div><div class=sheetb><div class=grab></div><div class=sht>%s%s</div>%s%s</div>' % (title, '<span class=x>×</span>' if x else '', body, btns)
def btns(*items):
    return '<div class=btn2>%s</div>' % ''.join('<div class="bb%s">%s</div>' % (' k' if k else '', t) for t, k in items)
def barb(*items):
    return '<div class=bar2>%s</div>' % ''.join('<div class="bb%s">%s</div>' % (' k' if k else '', t) for t, k in items)

def pair(lab_b, lab_a, body_b, body_a, lite=False, extra_b='', extra_a=''):
    return [FR(lab_b, body_b, lite, extra_b), FR(lab_a, body_a, lite, extra_a)]
def mk(name, title, meta, rows, n=2, h=None, w=None):
    """rows: 每行是 n 个 cell 的 list；输出 OUT/name.html/png"""
    gen.OUT = OUT
    hh = h or (len(rows) * 890 + 130)
    ww = w or (n * 391 + (n - 1) * 28 + 80)
    html = page(title, meta, ''.join(G(*r) for r in rows))
    for _i in range(5):
        try:
            shot(html, name, ww, hh); break
        except subprocess.CalledProcessError:
            import time, os
            pth = os.path.join(OUT, name + '.png')
            if os.path.exists(pth) and time.time() - os.path.getmtime(pth) < 90: break
            if _i == 4: raise
    print(name, 'done')
def cap(b, t): return '<b>%s</b>　%s' % (b, t)
