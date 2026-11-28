# -*- coding: utf-8 -*-
from lcommon import *
import io

CSSD = '''
.dcr{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:12px 16px 0 56px}
.kb{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:40px;padding:0 20px;border-radius:20px;font-size:14px;font-weight:600;color:#1F5A5C;white-space:nowrap;overflow:hidden;isolation:isolate;
 background:linear-gradient(180deg,rgba(255,255,255,.34),rgba(255,255,255,0) 54%) 1px 1px/calc(100% - 2px) 100% no-repeat,linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);
 box-shadow:inset 0 2px 0 rgba(255,255,255,.62),inset 5px 0 5px -4px rgba(255,255,255,.9),inset -5px 0 5px -4px rgba(255,255,255,.9),inset 0 -1px 0 rgba(31,90,92,.2),inset 0 0 0 1px rgba(66,146,150,.42),0 8px 18px rgba(48,120,124,.22);backdrop-filter:blur(14px) saturate(1.2)}
.kb:after{content:'';position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}
.kb.s{height:36px;padding:0 16px;border-radius:18px;font-size:13px}
.kb.f{flex:1}
.kb.off{opacity:.4}
.gb{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:40px;padding:0 20px;border-radius:20px;font-size:14px;font-weight:600;color:#3E4348;white-space:nowrap;
 background:linear-gradient(180deg,rgba(255,255,255,.88),rgba(255,255,255,.58));box-shadow:inset 0 2px 0 rgba(255,255,255,.8),inset 0 0 0 1px rgba(255,255,255,.6),0 4px 12px rgba(60,66,90,.12)}
.gb:after{content:'';position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}
.gb.s{height:36px;padding:0 16px;border-radius:18px;font-size:13px}.gb.f{flex:1}
.lite .kb{background:#CDE5E4;box-shadow:inset 0 0 0 1px rgba(66,146,150,.42);backdrop-filter:none}
.lite .gb{background:#FAFAF8;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}
.dst{display:flex;align-items:center;gap:8px;margin:8px 16px 0 56px;font-size:12px;color:#8A4A42}.dst i{width:6px;height:6px;border-radius:50%;background:#A5483C;flex-shrink:0}
.dst.ok{color:#1F5A5C}.dst.ok i{background:#4F8F90}
.sendd{width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(235,238,240,.7));box-shadow:inset 0 1px 0 #fff,0 2px 8px rgba(60,66,90,.14);flex-shrink:0}
.sendd.on{background:linear-gradient(158deg,rgba(92,170,172,.34),rgba(66,146,150,.17) 52%,rgba(255,255,255,.4));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.42)}
.lite .sendd.on{background:#CDE5E4}
.ibar .tg{display:flex;align-items:center;gap:4px;height:36px;padding:0 12px;margin-left:4px;border-radius:18px;font-size:13px;font-weight:600;color:#43464A;background:rgba(255,255,255,.7);box-shadow:inset 0 0 0 1px rgba(255,255,255,.7);position:relative;flex-shrink:0}
.ibar .tg:after{content:'';position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}
.ibar .tg.on{color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.34),rgba(66,146,150,.17) 52%,rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.42)}
.lite .ibar .tg{background:#F4F4F1;box-shadow:none;border:.5px solid rgba(60,66,72,.2)}.lite .ibar .tg.on{background:#CDE5E4}
.abv{position:absolute;left:16px;bottom:196px;z-index:2}
.sw2{width:48px;height:28px;border-radius:14px;background:rgba(70,76,82,.22);position:relative;flex-shrink:0;margin-left:auto}
.sw2:before{content:'';position:absolute;left:4px;top:4px;width:20px;height:20px;border-radius:50%;background:#FBFAF7;box-shadow:0 2px 5px rgba(0,0,0,.22)}
.sw2:after{content:'';position:absolute;left:-8px;right:-8px;top:-8px;bottom:-8px}
.sw2.on{background:linear-gradient(158deg,rgba(92,170,172,.34),rgba(66,146,150,.17) 52%,rgba(255,255,255,.4));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.45)}
.sw2.on:before{left:auto;right:4px}
.lite .sw2.on{background:#CDE5E4;box-shadow:inset 0 0 0 1px rgba(66,146,150,.5)}
.lst{margin:8px 16px 0;padding:4px 16px;border-radius:24px}
.lr{display:flex;align-items:center;min-height:56px;font-size:15px;font-weight:600;color:#25272A;border-top:.5px solid rgba(60,66,72,.12)}.lr:first-child{border:0}
.lr .u{font-weight:400;font-size:13px;color:#5F6368;margin-left:8px}
.lr.dim{opacity:.45}
.ngc{display:flex;margin:0}.ngc>div{flex:1;text-align:center;padding:8px 0}.ngc>div+div{border-left:.5px solid rgba(60,66,72,.14)}
.ngc .k{font-size:11px;color:#5F6368;white-space:nowrap}.ngc .v{font-size:18px;font-weight:700;margin-top:4px;color:#25272A;white-space:nowrap}
.ngc .v.neg{color:#8A3A32}.ngc .v.chg{color:#1F5A5C}
.ngc .d{font-size:11px;font-weight:600;margin-top:4px;color:#1F5A5C;white-space:nowrap}
.nav{display:flex;align-items:center;height:44px;padding:0 16px 0 4px}.nav b{font-size:17px}.nav .bk{width:44px;height:44px;display:flex;align-items:center;justify-content:center;font-size:22px;color:#43464A}
.lk0{display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;background:rgba(70,76,82,.12);margin:0 auto 4px}
.lkc{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:8px 0}
.lkc .rn{font-size:12px;font-weight:600;color:#5F6368}
.bbar{position:absolute;left:16px;right:16px;bottom:34px;display:flex;gap:12px;align-items:center;padding:8px;border-radius:32px;z-index:5}
.chk2{width:24px;height:24px;border-radius:50%;border:1.5px solid rgba(92,100,107,.5);display:flex;align-items:center;justify-content:center;flex-shrink:0;background:rgba(255,255,255,.6);position:relative;font-size:12px;font-weight:700;color:#1F5A5C}
.chk2:after{content:'';position:absolute;left:-10px;right:-10px;top:-10px;bottom:-10px}
.chk2.on{border-color:rgba(66,146,150,.7);background:linear-gradient(158deg,rgba(92,170,172,.34),rgba(66,146,150,.17) 52%,rgba(255,255,255,.4))}
.lite .chk2.on{background:#CDE5E4}
.bub2{margin:12px 16px 0 auto;width:fit-content;max-width:78%;padding:12px 16px;border-radius:20px;font-size:14px;background:rgba(255,255,255,.66);box-shadow:inset 0 1px 0 #fff,0 2px 8px rgba(60,66,90,.07);color:#25272A;line-height:1.5}
.lite .bub2{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.16)}
.tabs2{display:flex;margin:12px 16px 0;padding:4px;border-radius:999px;background:rgba(255,255,255,.45);box-shadow:inset 0 1px 0 rgba(255,255,255,.8)}
.tabs2 div{flex:1;height:36px;border-radius:18px;display:flex;align-items:center;justify-content:center;font-size:14px;color:#5F6368;position:relative}.tabs2 div:after{content:'';position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}
.tabs2 div.on{color:#1F5A5C;font-weight:700;background:linear-gradient(158deg,rgba(92,170,172,.34),rgba(66,146,150,.17) 52%,rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.42)}
.lite .tabs2{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.16)}.lite .tabs2 div.on{background:#CDE5E4}
.dr .big0{font-size:15px;line-height:1.5;color:#25272A;margin-top:4px}
.dr .mt{margin-top:16px}
.dr .btns{display:flex;gap:12px;margin-top:16px}
.dr .btns .kb,.dr .btns .gb{flex:1;height:46px;border-radius:23px;font-size:15px}
.glow0{box-shadow:0 0 0 1.5px rgba(66,146,150,.7),0 0 16px 2px rgba(92,170,172,.4)!important}
.sub0{font-size:12px;color:#5F6368;margin-top:4px}
'''
gen.CSS += CSSD

ARROW = '<svg width=20 height=20 viewBox="0 0 24 24" fill=none stroke="#43464A" stroke-width=2.2 stroke-linecap=round stroke-linejoin=round><path d="M12 19V6M6 12l6-6 6 6"/></svg>'
STOPI = '<span style="width:14px;height:14px;border-radius:3px;background:#1F5A5C;display:block"></span>'
SNAP = '<span class=snap><svg width=20 height=20 viewBox="0 0 24 24" fill=none stroke="#43464A" stroke-width=1.9 stroke-linecap=round stroke-linejoin=round><path d="%s"/></svg></span>' % IC['scan'][0]

def yen(x, sign=False):
    s = '{:,.2f}'.format(abs(x)); neg = x < 0
    return ('−' if neg else ('+' if sign else '')) + s
def ton(x): return '{:,.3f}'.format(x)

def INB(role='业务经理', ph='发消息问我…', send='dim', left='', mid_extra='', quick=True, stop=False):
    """照实机：拍单据钮＋输入＋发送钮；下面四图标快捷钮＋AI 标识"""
    sd = '<span class="sendd">%s</span>' % STOPI if stop else '<span class="sendd%s">%s</span>' % (' on' if send == 'on' else '', ARROW)
    h = '<div class=ibar>%s%s<span class=p>%s</span>%s%s</div>' % (SNAP, left, ph, mid_extra, sd)
    if quick: h += q4(QA[role]) + '<div class=foot>内容由AI生成</div>'
    return h

def NAV(t): return '<div class=nav><span class=bk>‹</span><b>%s</b></div>' % t
def NG(cols, cls=''):
    """cols: [(标签, 值, 值类, 变化量)]"""
    return '<div class="ngc %s">%s</div>' % (cls, ''.join('<div><div class=k>%s</div><div class="v %s">%s</div>%s</div>' % (c[0], c[2] if len(c) > 2 else '', c[1], ('<div class=d>%s</div>' % c[3]) if len(c) > 3 and c[3] else '') for c in cols))
def GL(inner, style=''): return '<div class=g style="margin:12px 16px 0;padding:12px 16px;%s">%s</div>' % (style, inner)
def DR(title, inner): return '<div class=scrim3></div><div class=dr><div class=grab></div><div class=sht>%s</div>%s</div>' % (title, inner)
def BTN(t, kind='kb', s=False, f=False, off=False): return '<span class="%s%s%s%s">%s</span>' % (kind, ' s' if s else '', ' f' if f else '', ' off' if off else '', t)
def ACTS(extra='', with_thumb=False):
    base = '<span class=pl2>重新回答</span><span class=pl2>改了再问</span><span class=pl2>复制</span><span class=pl2>去原页</span>'
    return '<div class=ar2>%s%s</div>' % (base, extra)

def FRM(lab, inner, lite=False, extra=''): return FR(lab, inner, lite, extra)
def SH(name, title, meta, rows, n=2):
    nr = len(rows)
    try: SHEET(name, title, meta, rows, n, OUT, h=nr * 890 + 130)
    except Exception as e: print('chrome exit', name)
    print(name, 'ok')
