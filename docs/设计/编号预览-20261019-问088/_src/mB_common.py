# -*- coding: utf-8 -*-
from lcommon import *

CSSB = '''
.vp,.vs{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:36px;padding:0 20px;border-radius:18px;font-size:13px;font-weight:600;white-space:nowrap;flex-shrink:0}
.vp:after,.vs:after{content:'';position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}
.vp{color:#1F5A5C;background:linear-gradient(180deg,rgba(255,255,255,.55),rgba(255,255,255,0) 48%) 1px 1px/calc(100% - 2px) 100% no-repeat,linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 2px 0 rgba(255,255,255,.7),inset 4px 0 4px -3px rgba(255,255,255,.9),inset -4px 0 4px -3px rgba(255,255,255,.9),inset 0 0 0 1px rgba(66,146,150,.42),0 6px 14px rgba(48,120,124,.20)}
.vs{color:#3E5A4A;background:linear-gradient(180deg,rgba(255,255,255,.8),rgba(255,255,255,0) 50%) 1px 1px/calc(100% - 2px) 100% no-repeat,linear-gradient(180deg,rgba(252,252,250,.96),rgba(244,244,241,.96));box-shadow:inset 0 2px 0 rgba(255,255,255,.95),inset 4px 0 4px -3px rgba(255,255,255,.95),inset -4px 0 4px -3px rgba(255,255,255,.95),inset 0 -1px 0 rgba(60,76,68,.18),0 6px 14px rgba(30,36,40,.10)}
.vp.sm,.vs.sm{height:32px;padding:0 14px;font-size:12px;border-radius:16px}
.vp.blk,.vs.blk{width:100%;height:44px;border-radius:22px;font-size:15px}
.vd{color:#fff;background:linear-gradient(180deg,rgba(255,255,255,.4),rgba(255,255,255,0) 48%) 1px 1px/calc(100% - 2px) 100% no-repeat,linear-gradient(180deg,rgba(150,72,58,.92),rgba(120,50,40,.92));box-shadow:inset 0 2px 0 rgba(255,255,255,.45),inset 0 0 0 1px rgba(255,255,255,.2),0 6px 14px rgba(60,30,26,.22)}
.lite .vp{background:#CDE5E4;box-shadow:inset 0 0 0 1px rgba(66,146,150,.42)}
.lite .vs{background:#F6F6F4;box-shadow:inset 0 0 0 1px #D2D4D2}
.lite .vd{background:#7C4338;box-shadow:none}
.cz{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 10px;border-radius:11px;font-size:11px;font-weight:600;color:#1F5A5C;white-space:nowrap;background:linear-gradient(158deg,rgba(92,170,172,.30),rgba(66,146,150,.15) 52%,rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.38)}
.cw2{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 10px;border-radius:11px;font-size:11px;font-weight:600;color:#7A5A10;white-space:nowrap;background:linear-gradient(158deg,rgba(224,180,80,.34),rgba(224,180,80,.16) 52%,rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(176,136,58,.40)}
.cg{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 10px;border-radius:11px;font-size:11px;color:#5F6368;white-space:nowrap;background:rgba(255,255,255,.62);box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.12)}
.lite .cz{background:#E1F0EF;box-shadow:inset 0 0 0 1px rgba(24,88,92,.32)}.lite .cw2{background:#F6EBCB;box-shadow:inset 0 0 0 1px rgba(176,136,58,.4)}.lite .cg{background:#F0F0EE;box-shadow:none}
.pgm{margin:12px 16px 0;padding:4px 16px}
.sr{display:flex;align-items:center;gap:12px;min-height:56px;border-top:.5px solid rgba(60,66,72,.12);font-size:14px;color:#25272A}.sr:first-child{border:0}
.sr .a{flex:1;min-width:0}.sr .a small{display:block;font-size:11px;color:#5F6368;margin-top:2px}.sr .z{color:#5F6368;font-size:13px;white-space:nowrap}
.swc{position:relative;width:48px;height:28px;border-radius:14px;flex-shrink:0;background:linear-gradient(180deg,rgba(255,255,255,.4),rgba(255,255,255,0) 50%),linear-gradient(158deg,rgba(92,170,172,.55),rgba(66,146,150,.38));box-shadow:inset 0 0 0 1px rgba(66,146,150,.5),inset 0 2px 0 rgba(255,255,255,.5)}
.swc:before{content:'';position:absolute;right:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.25)}
.swc.off{background:rgba(120,126,132,.22);box-shadow:inset 0 0 0 1px rgba(60,66,72,.16)}.swc.off:before{right:auto;left:3px}
.swc:after{content:'';position:absolute;left:50%;top:50%;width:48px;height:44px;transform:translate(-50%,-50%)}
.lite .swc{background:#9CCBCB}.lite .swc.off{background:#DADBDA}
.mi{display:flex;align-items:center;gap:8px;min-height:56px;padding:6px 0;border-top:.5px solid rgba(60,66,72,.12);font-size:14px;color:#25272A}.mi:first-child{border:0}
.mi .a{flex:1;min-width:0;line-height:1.4}.mi .a .tm{font-size:11px;color:#5F6368;margin-top:2px}
.mi .xx{position:relative;width:32px;height:32px;display:flex;align-items:center;justify-content:center;color:#6B6F74;font-size:17px;flex-shrink:0}
.mi .xx:after{content:'';position:absolute;left:50%;top:50%;width:44px;height:44px;transform:translate(-50%,-50%)}
.sgc{display:flex;gap:8px;margin:12px 16px 0;flex-wrap:wrap}
.sgc span{position:relative;display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 16px;border-radius:18px;font-size:13px;color:#4A4F55;white-space:nowrap;background:linear-gradient(180deg,rgba(255,255,255,.82),rgba(255,255,255,.52));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),0 0 0 .5px rgba(60,50,40,.10)}
.sgc span:after{content:'';position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}
.sgc span.on{color:#1F5A5C;font-weight:600;background:linear-gradient(158deg,rgba(92,170,172,.30) 0%,rgba(66,146,150,.15) 52%,rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.40),0 4px 10px rgba(48,120,124,.16)}
.sgc span b{font-weight:700}
.lite .sgc span{background:#FAFAF8;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}.lite .sgc span.on{background:#E1F0EF;box-shadow:inset 0 0 0 1px rgba(24,88,92,.32)}
.tbh{display:flex;font-size:11px;color:#5F6368;padding:10px 0 6px}.tbh .c1,.tbr .c1{flex:1;min-width:0}.tbh .cn,.tbr .cn{width:56px;text-align:right;flex-shrink:0}
.tbr{display:flex;align-items:center;min-height:48px;font-size:14px;border-top:.5px solid rgba(60,66,72,.12)}.tbr .cn{font-weight:600;font-variant-numeric:tabular-nums}
.gl2{font-size:13px;color:#5F6368;font-weight:600;padding:16px 16px 0}
.bar2{position:absolute;left:16px;right:16px;bottom:34px;display:flex;gap:12px}.bar2>*{flex:1}
.sheetB{position:absolute;left:0;right:0;bottom:0;padding:10px 16px 34px;border-radius:26px 26px 0 0;background:linear-gradient(180deg,rgba(255,255,255,.90),rgba(246,246,244,.84));box-shadow:inset 0 1px 0 #fff;backdrop-filter:blur(28px);z-index:6}
.lite .sheetB{background:#FDFBF7!important;box-shadow:none;backdrop-filter:none;border-top:.5px solid #D9D5CC}
.sheetB .grab{width:36px;height:4px;border-radius:2px;background:rgba(60,66,72,.25);margin:0 auto 12px}.sheetB .sht{font-size:16px;font-weight:700;margin-bottom:12px}
.prop{margin:12px 16px 0 56px;padding:12px 16px;display:flex;align-items:center;gap:12px;border-radius:20px}
.prop .tx2{flex:1;min-width:0;font-size:13px;line-height:1.4;color:#25272A}.prop .tx2 b{display:block;font-size:11px;color:#1F5A5C;margin-bottom:2px}
.chk2{display:inline-flex;width:14px;height:14px}
.ctr{text-align:center;margin:16px 0 0}.ctr span{display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:999px;font-size:11px;color:#5F6368;background:rgba(255,255,255,.6)}
.lite .ctr span{background:#F0F0EE}
.cp3{width:100%;font-size:12px;color:#5F6368}
.rowq{display:flex;gap:8px;margin:12px 16px 0 56px;flex-wrap:wrap}
'''
gen.CSS += CSSB

CHK2 = '<svg width=13 height=13 viewBox="0 0 24 24" fill=none stroke="#1F5A5C" stroke-width=2.8 stroke-linecap=round stroke-linejoin=round><path d="M5 12l5 5 9-10"/></svg>'
LOCK = '<svg width=13 height=13 viewBox="0 0 24 24" fill=none stroke="#5F6368" stroke-width=2.2 stroke-linecap=round stroke-linejoin=round><rect x=5 y=11 width=14 height=9 rx=2 /><path d="M8 11V8a4 4 0 018 0v3"/></svg>'
def HD(t, right=''):
    return '<div class=hd3><span class=bk>‹</span><b>%s</b>%s</div>' % (t, ('<span style="margin-left:auto">%s</span>' % right) if right else '')
def SW(on=True): return '<span class="swc%s"></span>' % ('' if on else ' off')
def SR(a, right='', sub=''): return '<div class=sr><div class=a>%s%s</div>%s</div>' % (a, ('<small>%s</small>' % sub) if sub else '', right)
def PG(*rows, st=''): return '<div class="g pgm" style="%s">%s</div>' % (st, ''.join(rows))
def MI(txt, tag='', tm='', x=True):
    t = '<span class=cg style="margin-right:6px">%s</span>' % tag if tag else ''
    return '<div class=mi><div class=a>%s%s%s</div>%s</div>' % (t, txt, ('<div class=tm>%s</div>' % tm) if tm else '', '<span class=xx>✕</span>' if x else '')
def SEG(items, on=0, st=''):
    return '<div class=sgc style="%s">%s</div>' % (st, ''.join('<span class="%s">%s</span>' % ('on' if i == on else '', t) for i, t in enumerate(items)))
def PAGE(inner, lite=False, extra=''): return P(inner, lite, extra)
def cap_(tag, t): return '%s　%s' % (tag, t)
def NC(*cs, st=''):
    """数格：cs=(标签,数值)；标签在上、数字在下、列对齐"""
    return '<div class=cells2 style="%s">%s</div>' % (st, ''.join('<div><div class=k>%s</div><div class=v>%s</div></div>' % c for c in cs))
def OUTB(name, title, meta, rows, n=2, rowh=None):
    gen.OUT = OUT
    w = n * 391 + (n - 1) * 28 + 80
    import subprocess
    for _i in range(4):
        try:
            SHEET(name, title, meta, rows, n, OUT, h=len(rows) * 890 + 130); break
        except subprocess.CalledProcessError:
            import os, time
            _p = os.path.join(OUT, name + '.png')
            if os.path.exists(_p) and time.time() - os.path.getmtime(_p) < 60: break
            if _i == 3: raise
    print(name, 'done')
def duo(lab_old, old, lab_new, new, lite=False, extra_old='', extra_new=''):
    return [FR(cap_('改前', lab_old), old, lite, extra_old), FR(cap_('改后', lab_new), new, lite, extra_new)]

# ---------- 记忆类公共件 ----------
GLC = '<svg width=14 height=14 viewBox="0 0 24 24" fill=none stroke="#5F6368" stroke-width=2.2 stroke-linecap=round stroke-linejoin=round><path d="M9 6l6 6-6 6"/></svg>'
def MIR(tag, txt, extra='', x=True):
    return '<div class=mi><div class=a><b style="color:#43464A">%s：</b>%s%s</div>%s</div>' % (tag, txt, extra, '<span class=xx>✕</span>' if x else '')
MEM4 = [('偏好', '三级螺纹 25 默认看可用吨数'), ('客户', '某某钢构 提货走自提'), ('提醒', '盘螺 8 低于 20.000 吨提醒我'), ('偏好', '回答先给数再给原因')]
def memold(lite=False):
    return HD('AI 记住的') + PG(*[MIR(t, x) for t, x in MEM4])
def chatbase(q='三级螺纹 25 还剩几吨', ans=True):
    return TOP() + UM(q) + (A('三级螺纹 25 现在这样：', cells3('86.400', '28.000', '58.400'), SCOPE) if ans else '')
def mine_adm(new=None):
    tiles = ['我的申请', '指导价', '出库定价', '结算', '山晋智能体', '建议设置', 'AI 记住的', '提醒设置']
    if new: tiles = tiles + [new]
    t = ''
    for i, n in enumerate(tiles):
        hl = (n == new)
        t += '<div style="height:64px;display:flex;align-items:center;gap:10px;padding:0 12px;font-size:14px;border-top:.5px solid rgba(60,66,72,.12);%s"><span class=ic style="width:32px;height:32px;border-radius:10px"></span><span style="%s">%s</span></div>' % ('border-left:.5px solid rgba(60,66,72,.12)' if i % 2 else '', 'font-weight:700;color:#1F5A5C' if hl else '', n)
    if len(tiles) % 2: t += '<div style="height:64px;border-top:.5px solid rgba(60,66,72,.12);border-left:.5px solid rgba(60,66,72,.12)"></div>'
    top = '<div style="display:flex;padding:14px 16px 12px"><div class=cells2 style="width:100%;margin:0"><div><div class=k>注册申请（人）</div><div class=v>2</div></div><div><div class=k>改单申请（张）</div><div class=v>1</div></div></div></div>'
    grid = '<div style="display:grid;grid-template-columns:1fr 1fr">%s</div>' % t
    return '<div style="padding:12px 16px 0;font-size:24px;font-weight:700">我的</div><div style="font-size:12px;color:#5F6368;margin:16px 16px 8px">业务工具</div><div class=g style="margin:0 16px;overflow:hidden">%s%s</div>' % (top, grid)

CSSC = '''
.hp{position:relative;display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 10px;border-radius:16px;font-size:12px;font-weight:600;color:#3E5A4A;white-space:nowrap;background:linear-gradient(180deg,rgba(255,255,255,.8),rgba(255,255,255,0) 50%) 1px 1px/calc(100% - 2px) 100% no-repeat,linear-gradient(180deg,rgba(252,252,250,.92),rgba(244,244,241,.90));box-shadow:inset 0 2px 0 rgba(255,255,255,.95),inset 4px 0 4px -3px rgba(255,255,255,.95),inset -4px 0 4px -3px rgba(255,255,255,.95),inset 0 -1px 0 rgba(60,76,68,.16),0 4px 10px rgba(30,36,40,.08)}
.hp:after{content:'';position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}
.hp.on{color:#1F5A5C;background:linear-gradient(180deg,rgba(255,255,255,.55),rgba(255,255,255,0) 48%) 1px 1px/calc(100% - 2px) 100% no-repeat,linear-gradient(158deg,rgba(92,170,172,.34),rgba(66,146,150,.17) 52%,rgba(255,255,255,.40));box-shadow:inset 0 2px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.42),0 4px 10px rgba(48,120,124,.18)}
.hp.off{color:#6B6F74}
.lite .hp{background:#F6F6F4;box-shadow:inset 0 0 0 1px #D2D4D2}.lite .hp.on{background:#CDE5E4;box-shadow:inset 0 0 0 1px rgba(66,146,150,.42)}
.vd{position:relative;display:inline-flex;align-items:center;justify-content:center;height:36px;padding:0 20px;border-radius:18px;font-size:13px;font-weight:600;white-space:nowrap}.vd.blk{width:100%;height:44px;border-radius:22px;font-size:15px}.vd:after{content:'';position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}
.dgB{position:absolute;left:32px;right:32px;top:50%;transform:translateY(-50%);padding:20px 16px 16px;border-radius:24px;background:linear-gradient(180deg,rgba(255,255,255,.92),rgba(246,246,244,.88));box-shadow:inset 0 1px 0 #fff,0 12px 32px rgba(30,36,40,.18);backdrop-filter:blur(28px);z-index:7}
.dgB .t{font-size:16px;font-weight:700;text-align:center}.dgB .f{font-size:14px;text-align:center;margin:12px 0 16px;color:#25272A}
.dgB .bt{display:flex;gap:12px}.dgB .bt>*{flex:1}
.lite .dgB{background:#FDFBF7;backdrop-filter:none;box-shadow:0 0 0 .5px #D9D5CC}
.tpc{display:flex;align-items:center;gap:12px;min-height:56px;border-top:.5px solid rgba(60,66,72,.12);font-size:14px}.tpc:first-child{border:0}.tpc .a{flex:1}.tpc .n{width:56px;text-align:right;font-weight:600;font-variant-numeric:tabular-nums}
.ed{display:flex;align-items:center;gap:8px;height:48px;padding:0 12px;border-radius:14px;background:rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(66,146,150,.42);font-size:14px;margin:8px 0}
.ed i{display:inline-block;width:1.5px;height:18px;background:#1F5A5C}
'''
gen.CSS += CSSC
def TOPM(*pills):
    return '<div class=tp style="gap:6px">%s<div style="width:2px"></div>%s</div>' % (orb(30), ''.join(pills))
def HP(t, cls=''): return '<span class="hp %s">%s</span>' % (cls, t)
def DG(title, fact, left, right, danger=False):
    return '<div class=scrim3></div><div class=dgB><div class=t>%s</div><div class=f>%s</div><div class=bt><span class="vs blk">%s</span><span class="%s blk">%s</span></div></div>' % (title, fact, left, 'vd' if danger else 'vp', right)
def CH(t, cls='cz', sty=''): return '<div class=rowq style="margin:8px 16px 0 56px;%s"><span class=%s>%s</span></div>' % (sty, cls, t)

CSSD = '''
.bar4{height:4px;border-radius:2px;background:rgba(60,66,72,.12);margin-top:8px;overflow:hidden}.bar4 i{display:block;height:100%;border-radius:2px;background:linear-gradient(90deg,rgba(92,170,172,.7),rgba(66,146,150,.5))}.bar4 i.w{background:linear-gradient(90deg,rgba(224,180,80,.8),rgba(200,150,60,.6))}
.qr{padding:12px 0;border-top:.5px solid rgba(60,66,72,.12)}.qr:first-child{border:0}.qr .t{display:flex;align-items:center;gap:8px;font-size:14px;margin-bottom:8px}.qr .t .sp{flex:1}
.tl{display:flex;align-items:center;gap:12px;min-height:48px;border-top:.5px solid rgba(60,66,72,.12);font-size:14px}.tl:first-child{border:0}.tl .a{flex:1}
.tl .n{width:24px;height:24px;border-radius:12px;background:rgba(66,146,150,.16);color:#1F5A5C;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center}
.tb4{display:flex;align-items:center;min-height:48px;font-size:14px;border-top:.5px solid rgba(60,66,72,.12)}.tb4 .c1{flex:1;min-width:0}.tb4 .cm{width:52px;text-align:right;font-weight:600;font-variant-numeric:tabular-nums}.tb4.h{font-size:11px;color:#5F6368;min-height:32px;border:0}.tb4.h .cm{font-weight:400}
.wr{padding:12px 0;border-top:.5px solid rgba(60,66,72,.12)}.wr:first-child{border:0}.wr .q{font-size:14px;display:flex;gap:8px}.wr .q span:first-child{flex:1}.wr .q span:last-child{color:#5F6368;font-size:12px}.wr .tg{display:flex;gap:8px;margin-top:8px}
.chl{display:flex;flex-wrap:wrap;gap:8px}
.gcap{font-size:11px;color:#5F6368;margin:8px 0 6px}
'''
gen.CSS += CSSD
def PL(*t): return '<div class=ar2 style="padding-left:56px">%s</div>' % ''.join('<span class=pl2>%s</span>' % x for x in t)
def QSEG(on): return SEG(['预演', '分诊', '采纳'], on, 'margin:12px 16px 0')
def GP(inner, st=''): return '<div class=g style="margin:12px 16px 0;padding:4px 16px;%s">%s</div>' % (st, inner)
