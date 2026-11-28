# -*- coding: utf-8 -*-
import sys, os
LHERE = os.path.dirname(os.path.abspath(__file__))
ESRC = os.path.abspath(os.path.join(LHERE, '..', '..', '编号预览-20261015', 'E', '_src'))
sys.path.insert(0, ESRC)
from common import *   # P / FR / TOP / IB / UM / A / SHEET / ic / orb / gen 等，沿用 E 组
OUT = os.path.abspath(os.path.join(LHERE, '..'))

# K 系列青瓷染色玻璃（token 照 app.wxss 的 --kgp/--kgs/--kink，px 版）；.lite 降级＝实色浅染、无模糊
CSSL = '''
.ar2{display:flex;flex-wrap:wrap;gap:8px;margin:8px 16px 0 56px;align-items:center}
.ar2 .pl2{display:flex;align-items:center;height:32px;padding:0 12px;border-radius:16px;font-size:12px;color:#4A4F55;white-space:nowrap;position:relative;background:linear-gradient(180deg,rgba(255,255,255,.82),rgba(255,255,255,.52));box-shadow:inset 0 0 0 1px rgba(255,255,255,.7),0 0 0 .5px rgba(60,50,40,.08)}
.ar2 .pl2:after{content:'';position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}
.ar2 .icg{display:flex;gap:8px;margin-left:auto;align-items:center}
.ar2 .th{width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;position:relative;background:linear-gradient(180deg,rgba(255,255,255,.82),rgba(255,255,255,.52));box-shadow:inset 0 0 0 1px rgba(255,255,255,.7),0 0 0 .5px rgba(60,50,40,.08)}
.ar2 .th:after{content:'';position:absolute;left:50%;top:50%;width:44px;height:44px;transform:translate(-50%,-50%)}
.ar2 .th.on{background:linear-gradient(180deg,rgba(255,236,232,.95),rgba(246,214,208,.8))}
.ar2 .noted0{margin-left:auto;width:80px;text-align:center;font-size:12px;color:#8A8F96;line-height:36px}
.kst{margin-left:auto;display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 14px 0 10px;border-radius:16px;font-size:12px;font-weight:600;color:#1F5A5C;white-space:nowrap;background:linear-gradient(158deg,rgba(92,170,172,.30) 0%,rgba(66,146,150,.15) 52%,rgba(255,255,255,.42) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.40),0 4px 10px rgba(48,120,124,.18);backdrop-filter:blur(14px) saturate(1.2)}
.fx{margin-left:auto;display:inline-flex;align-items:center;height:20px;padding:0 8px;border-radius:10px;font-size:11px;font-weight:600;color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.26),rgba(255,255,255,.42));box-shadow:inset 0 0 0 1px rgba(66,146,150,.36)}
.scrim3{position:absolute;inset:0;background:rgba(37,39,60,.34)}
.dr{position:absolute;left:0;right:0;bottom:0;padding:10px 16px 34px;border-radius:26px 26px 0 0;background:linear-gradient(180deg,rgba(255,255,255,.88),rgba(246,246,244,.80));box-shadow:inset 0 1px 0 #fff;backdrop-filter:blur(28px);z-index:6}
.dr .grab{width:36px;height:4px;border-radius:2px;background:rgba(60,66,72,.25);margin:0 auto 12px}
.dr .sht{font-size:16px;font-weight:700;margin-bottom:8px}
.dr .rs{display:flex;flex-wrap:wrap;gap:8px}
.dr .r{display:flex;align-items:center;height:44px;padding:0 16px;border-radius:22px;font-size:13px;color:#3E5A4A;background:linear-gradient(180deg,rgba(252,252,250,.92),rgba(244,244,241,.80));box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 0 0 .5px rgba(60,50,40,.10)}
.dr .r.on{color:#1F5A5C;font-weight:600;background:linear-gradient(158deg,rgba(92,170,172,.26) 0%,rgba(66,146,150,.12) 52%,rgba(255,255,255,.42) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.42),0 4px 10px rgba(48,120,124,.16)}
.dr .fd{display:flex;align-items:center;height:56px;margin-top:16px;padding:0 16px;border-radius:16px;background:rgba(255,255,255,.62);box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.10);font-size:14px}
.dr .fd .lb{flex:1;color:#43464A}.dr .fd .vv{font-size:18px;font-weight:700;color:#25272A;display:flex;align-items:center}
.dr .fd .vv i{display:inline-block;width:1.5px;height:20px;background:#1F5A5C;margin-left:2px}
.dr .sb2{margin-top:16px;height:46px;border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600;color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 -1px 0 rgba(31,90,92,.2),inset 0 0 0 1px rgba(66,146,150,.42),0 8px 18px rgba(48,120,124,.22)}
.dr .sb2.dim{opacity:.4}
.lite .dr{background:#FDFBF7!important;box-shadow:none;backdrop-filter:none;border-top:.5px solid #D9D5CC}
.lite .dr .r{background:#EFEFEC;box-shadow:none}.lite .dr .r.on{background:#E1F0EF;box-shadow:inset 0 0 0 1px rgba(24,88,92,.32)}
.lite .dr .fd{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.16)}
.lite .dr .sb2{background:#CDE5E4;box-shadow:inset 0 0 0 1px rgba(66,146,150,.42)}
.lite .kst{background:#CDE5E4;box-shadow:inset 0 0 0 1px rgba(66,146,150,.42);backdrop-filter:none}
.lite .fx{background:#E1F0EF;box-shadow:inset 0 0 0 1px rgba(24,88,92,.32)}
.lite .ar2 .pl2,.lite .ar2 .th{background:#FAFAF8;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}
.lite .ar2 .th.on{background:#F6E4E0}
.lite .scrim3{background:rgba(37,39,60,.40)}
.cw .cp b{color:#1F5A5C}
'''
gen.CSS += CSSL

PILLFIX = """
.pp,.vp,.vs,.sm,.hp,.sgc span,.mi .xx,.cpl,.cwh,.cdg.sm,.cfil span,.cfu .sg,.ar3 .pl3,.kb,.kb.s,.gb,.gb.s,.ibar .tg,.pc,.dv3 span,.chip3,.bdg,.cbtn.sm,.wbtn.sm,.cm.sm,.cs.sm,.ar2 .pl2,.sdl div,.sg3 div,.tabs2 div,.sg,.cx,.ctx,.pv,.vpg2,.sgx div,.fs>div,.exp{min-height:44px !important;height:44px !important;border-radius:22px !important;box-sizing:border-box}
.src{min-height:44px !important;height:44px !important;border-radius:22px !important;padding:0 16px !important;min-width:72px !important;justify-content:center}
.seg{height:52px !important;border-radius:26px !important}
.seg div{min-height:44px !important;border-radius:22px !important}
.lr .stp i,.stp i{width:44px !important;height:44px !important;border-radius:22px !important}
.cd .stp i{width:auto !important;height:4px !important;border-radius:2px !important}
.hp span{height:44px !important;border-radius:22px !important}
.ar2 .th{width:44px !important;height:44px !important}
.sdl div{min-width:64px !important}
"""
gen.CSS += PILLFIX
HITFIX = """
.swc::after{content:'';position:absolute;left:-2px;right:-2px;top:-8px;bottom:-8px}
.rad{position:relative}.rad::before{content:'';position:absolute;left:-11px;right:-11px;top:-11px;bottom:-11px}
.go2{position:relative}.go2::before{content:'';position:absolute;left:-2px;right:-2px;top:-2px;bottom:-2px}
"""
gen.CSS += HITFIX

THUP = 'M7 11v9H4v-9zM7 11l4-7c1.5 0 2.5 1 2.2 2.5L12.7 10H19a1.5 1.5 0 011.5 1.8l-1.3 6.2A2 2 0 0117.3 20H7'
def thumb(down=False, on=False):
    col = '#8A4A42' if on else '#6B6F74'
    g = '<g transform="rotate(180 12 12)"><path d="%s"/></g>' % THUP if down else '<path d="%s"/>' % THUP
    return '<span class="th%s"><svg width=18 height=18 viewBox="0 0 24 24" fill=none stroke="%s" stroke-width=1.8 stroke-linecap=round stroke-linejoin=round>%s</svg></span>' % (' on' if on else '', col, g)
PILLS = '<span class=pl2>重新回答</span><span class=pl2>改了再问</span><span class=pl2>复制</span><span class=pl2>去原页</span>'
CHK = '<svg width=14 height=14 viewBox="0 0 24 24" fill=none stroke="#1F5A5C" stroke-width=2.6 stroke-linecap=round stroke-linejoin=round><path d="M5 12l5 5 9-10"/></svg>'
def acts(state):
    """state: plain 两个拇指；down 点踩亮；old 改前已记下灰字；new 改后状态胶囊"""
    if state == 'plain': tail = '<div class=icg>%s%s</div>' % (thumb(), thumb(True))
    elif state == 'down': tail = '<div class=icg>%s%s</div>' % (thumb(), thumb(True, True))
    elif state == 'old': tail = '<span class=noted0>已记下</span>'
    else: tail = '<span class=kst>%s已进评测</span>' % CHK
    return '<div class=ar2>%s%s</div>' % (PILLS, tail)
def cells3(zai, dai, ke):
    return '<div class=cells2><div><div class=k>在库（吨）</div><div class=v>%s</div></div><div><div class=k>待出（吨）</div><div class=v>%s</div></div><div><div class=k>可用（吨）</div><div class=v>%s</div></div></div>' % (zai, dai, ke)
SCOPE = '查了：库存、待出库'
Q = '三级螺纹 25 还剩几吨'
def drawer(picks, fix=None):
    rs = ''.join('<div class="r%s">%s</div>' % (' on' if i in picks else '', t) for i, t in enumerate(['数不对', '不是我问的', '漏了东西', '太慢']))
    fd = ''
    if fix: fd = '<div class=fd><span class=lb>正确值（吨）</span><span class=vv>%s<i></i></span></div>' % fix
    return '<div class=scrim3></div><div class=dr><div class=grab></div><div class=sht>哪里不对</div><div class=rs>%s</div>%s<div class=sb2>提交</div></div>' % (rs, fd)
def cap(tag, t, new=False): return ('<b>%s</b> %s' if new else '%s %s') % (tag, t)
