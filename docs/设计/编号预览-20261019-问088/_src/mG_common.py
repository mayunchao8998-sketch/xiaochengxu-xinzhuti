# -*- coding: utf-8 -*-
from lcommon import *
import mshot
shot = mshot.shot

CSSG = '''
.hd3{margin-top:4px}
.gpg{padding:0 16px}
.amb{display:inline-flex;align-items:center;height:24px;padding:0 10px;border-radius:12px;font-size:12px;font-weight:600;color:#6A4F1A;white-space:nowrap;background:linear-gradient(158deg,rgba(224,203,144,.55) 0%,rgba(214,184,110,.28) 52%,rgba(255,255,255,.42) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.75),inset 0 0 0 1px rgba(168,141,78,.45),0 3px 8px rgba(168,141,78,.16)}
.cer{display:inline-flex;align-items:center;height:24px;padding:0 10px;border-radius:12px;font-size:12px;font-weight:600;color:#1F5A5C;white-space:nowrap;background:linear-gradient(158deg,rgba(92,170,172,.30) 0%,rgba(66,146,150,.15) 52%,rgba(255,255,255,.42) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.40),0 3px 8px rgba(48,120,124,.14)}
.gry{display:inline-flex;align-items:center;height:24px;padding:0 10px;border-radius:12px;font-size:12px;font-weight:600;color:#4A4F55;white-space:nowrap;background:linear-gradient(180deg,rgba(255,255,255,.82),rgba(236,238,236,.6));box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(120,126,132,.28)}
.blu{display:inline-flex;align-items:center;height:24px;padding:0 10px;border-radius:12px;font-size:12px;font-weight:600;color:#3F5A86;white-space:nowrap;background:linear-gradient(158deg,rgba(120,150,200,.34) 0%,rgba(120,150,200,.16) 52%,rgba(255,255,255,.42) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(92,120,168,.38)}
.red{display:inline-flex;align-items:center;height:24px;padding:0 10px;border-radius:12px;font-size:12px;font-weight:600;color:#8A3A30;white-space:nowrap;background:linear-gradient(158deg,rgba(215,138,123,.40) 0%,rgba(215,138,123,.18) 52%,rgba(255,255,255,.42) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(165,72,60,.38)}
.lite .amb{background:#F3E8C8;box-shadow:inset 0 0 0 1px rgba(168,141,78,.5)}
.lite .cer{background:#E1F0EF;box-shadow:inset 0 0 0 1px rgba(66,146,150,.42)}
.lite .gry{background:#EFEFEC;box-shadow:inset 0 0 0 1px rgba(120,126,132,.3)}
.lite .blu{background:#E3EAF5;box-shadow:inset 0 0 0 1px rgba(92,120,168,.4)}
.lite .red{background:#F4DDD8;box-shadow:inset 0 0 0 1px rgba(165,72,60,.4)}
.cbtn{display:flex;align-items:center;justify-content:center;height:44px;padding:0 20px;border-radius:22px;font-size:15px;font-weight:600;color:#1F5A5C;white-space:nowrap;text-shadow:0 1px 0 rgba(255,255,255,.6);background:radial-gradient(120% 90% at 16% 0%,rgba(255,255,255,.42),rgba(255,255,255,0) 62%),linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 8px 0 8px -6px rgba(255,255,255,.7),inset -8px 0 8px -6px rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.42),0 10px 22px rgba(48,120,124,.18),0 2px 4px rgba(30,36,40,.08)}
.wbtn{display:flex;align-items:center;justify-content:center;height:44px;padding:0 20px;border-radius:22px;font-size:15px;font-weight:600;color:#3E5A4A;white-space:nowrap;text-shadow:0 1px 0 rgba(255,255,255,.6);background:linear-gradient(180deg,rgba(255,255,255,.80),rgba(255,255,255,0) 50%) , linear-gradient(180deg,rgba(252,252,250,.99),rgba(244,244,241,.99));box-shadow:inset 0 3px 0 rgba(255,255,255,.95),inset 0 -2px 0 rgba(60,76,68,.18),inset 0 0 0 1px rgba(255,255,255,.7),0 10px 22px rgba(30,36,40,.12),0 2px 4px rgba(30,36,40,.08)}
.cbtn.sm,.wbtn.sm{height:32px;padding:0 14px;border-radius:16px;font-size:13px}
.cbtn.sm:after,.wbtn.sm:after{content:''}
.lite .cbtn{background:#CDE5E4;box-shadow:inset 0 0 0 1px rgba(66,146,150,.42);text-shadow:none}
.lite .wbtn{background:#F6F6F4;box-shadow:inset 0 0 0 1px #D2D4D2;text-shadow:none}
.brow{display:flex;gap:12px}.brow>div{flex:1}
.sumg{margin:12px 16px 0;padding:8px 0}
.sumg .cells2{margin-top:0}
.ntl{margin:12px 16px 0;padding:4px 0}
.ntr{display:flex;align-items:center;gap:12px;padding:12px 16px;min-height:64px;border-top:.5px solid rgba(60,66,72,.12)}
.ntr:first-child{border-top:0}
.ntr .dt{width:10px;height:10px;border-radius:50%;flex-shrink:0;background:radial-gradient(circle at 34% 28%,rgba(255,255,255,.95) 0 16%,rgba(255,255,255,0) 17%),radial-gradient(circle at 50% 55%,#D78A7B,#A5483C);box-shadow:0 0 0 3px rgba(255,255,255,.62),0 0 12px 2px rgba(176,88,72,.5)}
.ntr .dt.rd{background:none;box-shadow:none}
.ntr .m{flex:1;min-width:0}.ntr .m b{display:block;font-size:14px;line-height:20px;color:#25272A}.ntr .m span{display:block;font-size:12px;color:#5F6368;margin-top:2px}
.ntr .sg{display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0}
.ntr .sg i{font-style:normal;font-size:11px;color:#7B7F85}
.lite .ntr .dt{box-shadow:none}
.tcx{margin:12px 16px 0;padding:16px}
.tcx .th0{display:flex;align-items:center;gap:8px}
.tcx .th0 b{font-size:16px;flex:1}
.tcx .cells2{background:rgba(255,255,255,.5);border-radius:14px;margin-top:12px}
.tcx .stp0{display:flex;align-items:center;justify-content:space-between;margin-top:12px}
.num-am{color:#8A6A1E}
.sec0{font-size:13px;font-weight:600;color:#43464A;margin:16px 16px 0}
.tbl3{margin-top:8px}
.tbl3 .hh,.tbl3 .rr{display:flex;align-items:center;padding:8px 0}
.tbl3 .hh{font-size:11px;color:#5F6368;border-bottom:.5px solid rgba(60,66,72,.14)}
.tbl3 .rr{font-size:13px;border-bottom:.5px solid rgba(60,66,72,.1);min-height:44px}
.tbl3 .rr:last-child{border-bottom:0}
.tbl3 .c1{flex:1.6;min-width:0}.tbl3 .c2,.tbl3 .c3,.tbl3 .c4{flex:1;text-align:right}
.tbl3 .rr .c2,.tbl3 .rr .c3,.tbl3 .rr .c4{font-weight:700}
.fbar0{position:absolute;left:0;right:0;bottom:0;padding:12px 16px 34px;background:linear-gradient(180deg,rgba(255,255,255,.55),rgba(246,246,244,.9));box-shadow:inset 0 1px 0 #fff;backdrop-filter:blur(20px);z-index:4}
.lite .fbar0{background:#FDFBF7;backdrop-filter:none;border-top:.5px solid #D9D5CC}
.drw{position:absolute;left:0;right:0;bottom:0;padding:10px 16px 34px;border-radius:26px 26px 0 0;background:linear-gradient(180deg,rgba(255,255,255,.90),rgba(246,246,244,.84));box-shadow:inset 0 1px 0 #fff;backdrop-filter:blur(28px);z-index:6}
.drw .grab{width:36px;height:4px;border-radius:2px;background:rgba(60,66,72,.25);margin:0 auto 12px}
.drw .sht{font-size:16px;font-weight:700}
.drw .sub{font-size:12px;color:#5F6368;margin-top:4px}
.drw .cells2{background:rgba(255,255,255,.55);border-radius:14px;margin-top:12px}
.lite .drw{background:#FDFBF7;box-shadow:none;backdrop-filter:none;border-top:.5px solid #D9D5CC}
.lite .tcx .cells2,.lite .drw .cells2{background:#fff}
.pkx{display:flex;align-items:center;gap:12px;padding:8px 0;min-height:56px;border-top:.5px solid rgba(60,66,72,.12);font-size:13px}
.pkx:first-child{border-top:0}
.pkx .cb{width:20px;height:20px;border-radius:7px;border:1.5px solid rgba(92,100,107,.5);flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:12px;color:#fff}
.pkx .cb.on{background:linear-gradient(158deg,rgba(92,170,172,.9),rgba(66,146,150,.9));border-color:rgba(66,146,150,.9)}
.pkx .m{flex:1;min-width:0}.pkx .m b{display:block;font-size:13px}.pkx .m span{display:block;font-size:11px;color:#5F6368;margin-top:2px}
.pkx .q{text-align:right;flex-shrink:0}.pkx .q span{display:block;font-size:11px;color:#5F6368}.pkx .q b{font-size:13px}
.cmp{display:flex;gap:8px;margin-top:8px}.cmp>div{flex:1;min-width:0;padding:12px;border-radius:14px;background:rgba(255,255,255,.55);box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,66,72,.1)}
.cmp .ch{font-size:11px;font-weight:600;color:#5F6368}
.cmp .kv{margin-top:8px}.cmp .kv .k{font-size:11px;color:#5F6368}.cmp .kv .v{font-size:16px;font-weight:700;margin-top:2px}
.cmp .df{color:#8A3A30}
.lite .cmp>div{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.14)}
.lnk{display:flex;align-items:center;justify-content:space-between;min-height:56px;padding:0 16px}
.lnk b{font-size:15px}.lnk span{color:#7B7F85;font-size:18px}.lnk .cer{font-size:12px;color:#1F5A5C}
.stat{display:flex;gap:8px;align-items:center}
.who{display:flex;align-items:center;gap:12px;margin:12px 16px 0}.who b{font-size:20px;flex:1}
'''
CSSG += '''
.frm{margin:12px 16px 0;padding:4px 16px}
.frm .li0{display:flex;align-items:center;justify-content:space-between;min-height:56px;border-top:.5px solid rgba(60,66,72,.12);font-size:14px}
.frm .li0:first-child{border-top:0}.frm .li0 span{color:#5F6368;font-size:13px}.frm .li0 b{font-weight:600}
'''
gen.CSS += CSSG

def HD(t, right=''):
    return '<div class=hd3><div class=bk>‹</div><b>%s</b>%s</div>' % (t, right)
def CE(*pairs, big=None, amber=(), sty=''):
    """数格：pairs=(标签,数字)；amber=数字用琥珀色的下标"""
    h = ''
    for i, (k, v) in enumerate(pairs):
        st = ' style="font-size:%dpx"' % big if big else ''
        cl = ' num-am' if i in amber else ''
        h += '<div><div class=k>%s</div><div class="v%s"%s>%s</div></div>' % (k, cl, st, v)
    return '<div class=cells2%s>%s</div>' % (' style="%s"' % sty if sty else '', h)
def NT(title, sub, at, pill=None, unread=False, kind='amb'):
    p = '<span class=%s>%s</span>' % (kind, pill) if pill else ''
    return '<div class=ntr><span class="dt%s"></span><div class=m><b>%s</b><span>%s</span></div><div class=sg>%s<i>%s</i></div></div>' % ('' if unread else ' rd', title, sub, p, at)
def NTL(rows): return '<div class="g ntl">%s</div>' % ''.join(rows)
def SUMG(un, td): return '<div class="g sumg">%s</div>' % CE(('未读（条）', un), ('待办（条）', td), ('已办（条）', '9'))
def SEG(on):
    return '<div style="margin:12px 16px 0"><div class=sg3 style="width:fit-content">%s</div></div>' % ''.join('<div class="%s">%s</div>' % ('on' if t == on else '', t) for t in ['全部', '待办', '已办'])
def SHT(inner, lite=False):
    return '<div class=scrim3></div><div class=drw><div class=grab></div>%s</div>' % inner
def FB(inner): return '<div class=fbar0>%s</div>' % inner
def three(name, title, meta, rows, n, h=None):
    gen.OUT = OUT
    import subprocess
    for _ in range(8):
        try:
            SHEET(name, title, meta, rows, n, OUT, h=h or (len(rows) * 890 + 130)); return
        except subprocess.CalledProcessError:
            import time
            fp = os.path.join(OUT, name + '.png')
            if os.path.exists(fp) and time.time() - os.path.getmtime(fp) < 40: return   # Chrome 退出码 2 但图已写出
            continue
    raise RuntimeError('chrome 连续失败 ' + name)

# 小胶囊热区外扩到 44pt（不可见，只改点击范围）
gen.CSS += '''
.pc{position:relative}.pc:after{content:'';position:absolute;left:-8px;right:-8px;top:-7px;bottom:-7px}
'''
