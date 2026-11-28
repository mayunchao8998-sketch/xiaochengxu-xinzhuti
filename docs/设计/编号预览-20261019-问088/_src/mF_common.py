# -*- coding: utf-8 -*-
# 代号 E 的公共小函数：在 lcommon 之上加输入栏、等待态、队列条、分支切换、历史行、半屏等
from lcommon import *
import mshot
shot = mshot.shot

CSSE = '''
.ib3{bottom:56px!important;min-height:56px;height:auto!important;align-items:flex-end!important;padding:6px 6px!important;gap:6px}
.ib3 .tx3{flex:1;min-height:44px;display:flex;align-items:center;font-size:15px;line-height:22px;color:#25272A;padding:0 4px}
.ib3 .tx3.phx{color:#80848A}
.ib3 .tx3.multi{align-items:flex-start;padding-top:11px;padding-bottom:11px}
.ib3 .snap{flex-shrink:0}
.ib3 .snap{width:44px;height:44px;border-radius:50%;background:linear-gradient(160deg,#fff,#E8ECF6);display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(80,90,140,.2)}
.sd3{width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0;position:relative;background:linear-gradient(180deg,#7A8693,#5C6672);box-shadow:inset 0 1px 0 rgba(255,255,255,.3),0 4px 10px rgba(60,66,90,.2)}
.sd3.dim{opacity:.4}
.sd3 .sq{width:14px;height:14px;border-radius:3px;background:#fff}
.lite .sd3{background:#5C6672;box-shadow:none}
.dis3{opacity:.55}
.foot3{position:absolute;left:0;right:0;bottom:36px;text-align:center;font-size:11px;color:#9A9EA3}
/* 胶囊：照 V2-17 四层（上高光、侧亮边、多层阴影、底色），热区 44 */
.pc{position:relative;display:inline-flex;align-items:center;justify-content:center;height:32px;padding:0 14px;border-radius:16px;font-size:13px;color:#3E5A4A;white-space:nowrap;flex-shrink:0;background:linear-gradient(180deg,rgba(255,255,255,.86),rgba(255,255,255,.56));box-shadow:inset 0 2px 0 rgba(255,255,255,.95),inset 0 -1px 0 rgba(60,76,68,.16),inset 0 0 0 1px rgba(255,255,255,.7),0 6px 14px rgba(30,36,40,.10),0 1px 3px rgba(30,36,40,.08)}
.pc:after{content:'';position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}
.pc.cel{color:#1F5A5C;font-weight:600;background:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 2px 0 rgba(255,255,255,.6),inset 0 -1px 0 rgba(31,90,92,.2),inset 0 0 0 1px rgba(66,146,150,.42),0 6px 14px rgba(48,120,124,.2)}
.pc.dim{opacity:.45}
.pc svg{margin-right:4px}
.lite .pc{background:#FAFAF8;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}
.lite .pc.cel{background:#CDE5E4;border:0;box-shadow:inset 0 0 0 1px rgba(66,146,150,.42)}
.tg{display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:50%;flex-shrink:0;position:relative;background:linear-gradient(180deg,rgba(255,255,255,.86),rgba(255,255,255,.56));box-shadow:inset 0 2px 0 rgba(255,255,255,.95),inset 0 -1px 0 rgba(60,76,68,.16),inset 0 0 0 1px rgba(255,255,255,.7),0 6px 14px rgba(30,36,40,.10)}
.tg.cel{background:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 2px 0 rgba(255,255,255,.6),inset 0 -1px 0 rgba(31,90,92,.2),inset 0 0 0 1px rgba(66,146,150,.42),0 6px 14px rgba(48,120,124,.2)}
.lite .tg{background:#FAFAF8;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}.lite .tg.cel{background:#CDE5E4;border:0;box-shadow:inset 0 0 0 1px rgba(66,146,150,.42)}
/* 青瓷染色玻璃块（非实心、不透明度不超 .45） */
.cg{border-radius:20px;background:linear-gradient(158deg,rgba(92,170,172,.26) 0%,rgba(66,146,150,.13) 52%,rgba(255,255,255,.46) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.34),0 8px 18px rgba(48,120,124,.14);backdrop-filter:blur(14px) saturate(1.2)}
.lite .cg{background:#E1F0EF;box-shadow:inset 0 0 0 1px rgba(24,88,92,.3);backdrop-filter:none}
.gl{border-radius:20px;background:linear-gradient(180deg,rgba(255,255,255,.78),rgba(255,255,255,.5));box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(255,255,255,.7),0 8px 22px rgba(60,66,90,.12);backdrop-filter:blur(20px) saturate(1.4)}
.lite .gl{background:#FAFAF8;box-shadow:none;border:.5px solid rgba(60,66,72,.22);backdrop-filter:none}
/* 数格：标签在上、数字在下、列对齐 */
.gr3{display:flex}.gr3>div{flex:1;min-width:0;text-align:center;padding:8px 0}.gr3>div+div{border-left:.5px solid rgba(60,66,72,.16)}
.gr3 .k{font-size:11px;color:#5F6368;white-space:nowrap}.gr3 .v{font-size:20px;font-weight:700;margin-top:4px;color:#25272A;white-space:nowrap;font-variant-numeric:tabular-nums}
.gr3 .v.sm{font-size:16px;margin-top:6px}
/* 等待态 */
.wt{display:flex;align-items:center;gap:12px;margin:16px 16px 0 56px}
.wt .dts{display:flex;gap:6px}.wt .dts i{width:8px;height:8px;border-radius:50%;background:rgba(66,146,150,.75)}.wt .dts i:nth-child(2){opacity:.6}.wt .dts i:nth-child(3){opacity:.3}
.wt .tx{font-size:14px;color:#43464A}.wt .pc{margin-left:auto}
/* 一般对话行 */
.sec3{font-size:12px;color:#5F6368;font-weight:600;margin:16px 16px 8px}
.hr3{display:flex;align-items:center;gap:12px;min-height:68px;padding:12px 16px;position:relative}
.hr3+.hr3:before{content:'';position:absolute;left:68px;right:0;top:0;height:.5px;background:rgba(60,50,40,.12)}
.hr3 .hi3{width:40px;height:40px;border-radius:50%;background:#FDFBF7;box-shadow:0 2px 6px rgba(40,30,20,.1);display:flex;align-items:center;justify-content:center;flex-shrink:0}
.hr3 .tt3{font-size:15px;font-weight:600;color:#23272B;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.hr3 .tm3{font-size:12px;color:#8A8F96;margin-top:2px}
.hr3 .mn{min-width:0;flex:1}
.hg3{margin:0 16px;overflow:hidden}
.hd3x{display:flex;align-items:center;height:44px;padding:0 16px 0 4px}.hd3x b{font-size:17px}.hd3x .bk{width:44px;height:44px;display:flex;align-items:center;justify-content:center}
.sdl{margin-left:auto;display:flex;height:100%;align-self:stretch}
.sdl div{width:88px;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:600;color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.34),rgba(66,146,150,.17) 52%,rgba(255,255,255,.4))}
.sdl div.rd{color:#7A2F28;background:linear-gradient(158deg,rgba(214,112,98,.36),rgba(196,84,72,.2) 52%,rgba(255,255,255,.4))}
.lite .sdl div{background:#CDE5E4}.lite .sdl div.rd{background:#F3D9D4}
/* 分支切换：‹ 当前 共 › */
.brn{display:inline-flex;align-items:center;gap:0;height:44px;margin:4px 16px 0 auto}
.brn .ar3{width:32px;height:44px;display:flex;align-items:center;justify-content:center;color:#43464A;font-size:18px}
.brn .ar3.off{opacity:.3}
.brn .g2{display:flex;border-radius:12px;background:rgba(255,255,255,.6);box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.1)}
.brn .g2>div{padding:3px 12px;text-align:center}.brn .g2>div+div{border-left:.5px solid rgba(60,66,72,.16)}
.brn .k{font-size:10px;color:#5F6368}.brn .v{font-size:15px;font-weight:700;margin-top:0}
.lite .brn .g2{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}
/* 上拉层 */
.shd{position:absolute;left:0;right:0;bottom:0;padding:10px 16px 34px;border-radius:26px 26px 0 0;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(246,246,244,.82));box-shadow:inset 0 1px 0 #fff;backdrop-filter:blur(28px);z-index:6}
.lite .shd{background:#FDFBF7!important;box-shadow:none;backdrop-filter:none;border-top:.5px solid #D9D5CC}
.shd .grab{width:36px;height:4px;border-radius:2px;background:rgba(60,66,72,.25);margin:0 auto 12px}
.shd .sht{font-size:16px;font-weight:700;margin-bottom:8px}
.opr{display:flex;align-items:center;gap:12px;min-height:56px;padding:0 16px;border-radius:16px;margin-top:8px;font-size:16px;font-weight:600;background:rgba(255,255,255,.62);box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.1)}
.opr.on{color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.26) 0%,rgba(66,146,150,.12) 52%,rgba(255,255,255,.42) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.42)}
.opr .rt{margin-left:auto;display:flex;gap:0}
.opr .rt>div{width:96px;text-align:center}.opr .rt .k{font-size:11px;font-weight:400;color:#5F6368}.opr .rt .v{font-size:16px;font-weight:700;margin-top:2px}
.lite .opr{background:#EFEFEC;box-shadow:none}.lite .opr.on{background:#E1F0EF;box-shadow:inset 0 0 0 1px rgba(24,88,92,.32)}
.opr.cn{font-weight:600;justify-content:center}
.sc3{position:absolute;inset:0;background:rgba(37,39,60,.34);z-index:5}
.dv3{display:flex;align-items:center;gap:12px;margin:20px 16px 0}.dv3 i{flex:1;height:1px;background:rgba(66,146,150,.4)}
.dv3 span{display:flex;align-items:center;height:32px;padding:0 14px;border-radius:16px;font-size:12px;font-weight:600;color:#1F5A5C;position:relative;background:linear-gradient(158deg,rgba(92,170,172,.30) 0%,rgba(66,146,150,.15) 52%,rgba(255,255,255,.42) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.40)}
.dv3 span:after{content:'';position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}
.lite .dv3 span{background:#CDE5E4}
.kb{position:absolute;left:0;right:0;bottom:0;height:300px;background:linear-gradient(180deg,#D5D8DD,#CBCED4);padding:10px 4px 0;z-index:7}
.kb .row{display:flex;gap:5px;justify-content:center;margin-bottom:10px}.kb .row i{width:32px;height:44px;border-radius:6px;background:#fff;box-shadow:0 1px 0 rgba(0,0,0,.3)}
.kb .row i.w{width:44px;background:#AEB3BB}.kb .row i.sp{width:176px}
.kb .home{position:absolute;bottom:8px;left:120px;width:134px;height:5px;border-radius:3px;background:rgba(37,39,42,.85)}
.lite .kb{background:#D5D8DD}
.bub3{margin:12px 16px 0 auto;width:fit-content;max-width:72%}
.ub2{padding:12px 16px;border-radius:20px 20px 6px 20px;background:linear-gradient(160deg,#7D8795,#5C6572);color:#fff;font-size:14px;box-shadow:0 4px 12px rgba(60,66,90,.2)}
.lite .ub2{background:#5C6572;box-shadow:none}
.chip3{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 10px 0 4px;border-radius:16px;font-size:12px;font-weight:600;color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.30),rgba(66,146,150,.15) 52%,rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.4);position:relative}
.chip3 .th3{width:24px;height:24px;border-radius:8px;background:linear-gradient(135deg,#B9C3D6,#8E9BB4);flex-shrink:0}
.chip3 .th3.b{background:linear-gradient(135deg,#D8CDB6,#B3A483)}
.chip3 .x3{margin-left:2px;color:#5F7F80;font-size:14px}
.chip3:after{content:'';position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}
.lite .chip3{background:#CDE5E4;box-shadow:none}
.thp{width:44px;height:44px;border-radius:12px;background:linear-gradient(135deg,#B9C3D6,#8E9BB4);box-shadow:inset 0 0 0 1px rgba(255,255,255,.5),0 3px 8px rgba(60,66,90,.18);flex-shrink:0}
.thp.b{background:linear-gradient(135deg,#D8CDB6,#B3A483)}
.edt{margin:12px 16px 0 auto;width:calc(100% - 64px);padding:12px 16px;border-radius:20px;background:rgba(255,255,255,.82);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1.5px rgba(66,146,150,.5),0 8px 22px rgba(60,66,90,.12);font-size:14.5px;color:#25272A}
.lite .edt{background:#fff;box-shadow:inset 0 0 0 1.5px rgba(24,88,92,.4)}
.edt .bt{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}
.rem{margin:8px 16px 0 56px;padding:12px 16px}
.rem .hd{display:flex;align-items:center;gap:8px;font-size:12px;color:#1F5A5C;font-weight:600;margin-bottom:4px}
.rem .bt{display:flex;gap:8px;justify-content:flex-end;margin-top:8px}
.qb{position:absolute;left:16px;right:16px;bottom:124px;padding:8px 8px 8px 16px;z-index:3}
.qb .hd{display:flex;align-items:center;justify-content:space-between;min-height:44px}
.qb .it{display:flex;align-items:center;gap:8px;min-height:44px;border-top:.5px solid rgba(60,66,72,.12);font-size:14px}.qb .it span.t{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.qb .st{font-size:12px;color:#5F6368;white-space:nowrap}
.qb .gr3{width:96px}.qb .gr3>div{padding:2px 0}
.qb .hd .gr3 .v{font-size:18px;margin-top:0}
.lbl3{position:absolute;left:16px;top:60px;font-size:13px;font-weight:600}
.tag3{display:inline-flex;align-items:center;height:20px;padding:0 8px;border-radius:10px;font-size:11px;font-weight:600;color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.26),rgba(255,255,255,.42));box-shadow:inset 0 0 0 1px rgba(66,146,150,.36)}
.lite .tag3{background:#E1F0EF}
.old3{opacity:.7}
.fold3{display:flex;align-items:center;gap:12px;min-height:68px;padding:12px 16px}
.cnt3{margin-left:auto;display:flex;border-radius:12px;background:rgba(255,255,255,.6);box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.1)}
.cnt3>div{padding:3px 12px;text-align:center}.cnt3 .k{font-size:10px;color:#5F6368}.cnt3 .v{font-size:15px;font-weight:700}
.sub3{padding-left:28px}
.sub3 .hi3{width:32px;height:32px}
.gl.lg{padding:0}
'''
gen.CSS += CSSE

SNAP = '<svg width=20 height=20 viewBox="0 0 24 24" fill=none stroke="#43464A" stroke-width=1.9 stroke-linecap=round stroke-linejoin=round><path d="%s"/></svg>' % IC['scan'][0]
ARR = '<svg width=20 height=20 viewBox="0 0 24 24" fill=none stroke="#fff" stroke-width=2.4 stroke-linecap=round stroke-linejoin=round><path d="M12 19V6M6 12l6-6 6 6"/></svg>'

def svg(path, col='#3E5A4A', sz=16, w=1.9):
    return '<svg width=%d height=%d viewBox="0 0 24 24" fill=none stroke="%s" stroke-width=%s stroke-linecap=round stroke-linejoin=round><path d="%s"/></svg>' % (sz, sz, col, w, path)

def IBX(text=None, ph='发消息问我…', left=True, right='', send='arrow', multi=False, dis=False, mid=''):
    """输入栏：left 拍单据圆钮；mid 在文字右侧、发送钮左侧的额外元素；send=arrow|dim|stop"""
    l = '<span class=snap>%s</span>' % SNAP if left is True else (left or '')
    t = '<div class="tx3%s%s">%s</div>' % ('' if text else ' phx', ' multi' if multi else '', text or ph)
    if send == 'stop': sd = '<span class=sd3><i class=sq></i></span>'
    elif send == 'dim': sd = '<span class="sd3 dim">%s</span>' % ARR
    else: sd = '<span class=sd3>%s</span>' % ARR
    return '<div class="ibar ib3%s">%s%s%s%s</div><div class=foot3>内容由AI生成</div>' % (' dis3' if dis else '', l, t, mid, sd)

def pc(t, cls='', icon=''):
    return '<span class="pc %s">%s%s</span>' % (cls, icon, t)

def GRID(items, cls=''):
    return '<div class="gr3 %s">%s</div>' % (cls, ''.join('<div><div class=k>%s</div><div class="v%s">%s</div></div>' % (k, ' sm' if (len(v) > 5 and not v.replace(',', '').replace('.', '').isdigit()) else '', v) for k, v in items))

def WAIT(t, stop=True):
    return '<div class=wt><span class=dts><i></i><i></i><i></i></span><span class=tx>%s</span>%s</div>' % (t, pc('停止') if stop else '')

def HDR(t='历史记录'):
    return '<div class=hd3x><span class=bk>%s</span><b>%s</b></div>' % (svg('M15 5l-7 7 7 7', '#43464A', 20, 2), t)

def HROW(q, tm, c='box', extra='', sub=False):
    return '<div class="hr3%s">%s<div class=mn><div class=tt3>%s</div><div class=tm3>%s</div></div>%s</div>' % (' sub3' if sub else '', '<span class=hi3>%s</span>' % svg(IC[c][0], IC[c][1], 20), q, tm, extra)

def SH(title, body, h=None):
    return '<div class=sc3></div><div class=shd><div class=grab></div><div class=sht>%s</div>%s</div>' % (title, body)

def BR(cur, tot):
    a = '<span class="ar3%s">‹</span>' % (' off' if cur == 1 else '')
    b = '<span class="ar3%s">›</span>' % (' off' if cur == tot else '')
    return '<div style="display:flex">%s%s</div>' % ('', '<div class=brn>%s<div class=g2><div><div class=k>当前分支</div><div class=v>%d</div></div><div><div class=k>共</div><div class=v>%d</div></div></div>%s</div>' % (a, cur, tot, b))

def KB():
    r = lambda n, extra='': '<div class=row>%s</div>' % ''.join('<i></i>' for _ in range(n))
    return '<div class=kb>%s%s<div class=row><i class=w></i><i></i><i></i><i></i><i></i><i></i><i></i><i class=w></i></div><div class=row><i class=w></i><i class=sp></i><i class=w style="width:88px"></i></div><div class=home></div></div>' % (r(10), r(9))

def RESP(q, lite=False):  # 业务经理库存答
    return ''

def DONE(path):
    pass

def build(name, title, meta, rows, n=2):
    import subprocess
    gen.OUT = OUT
    import time
    for t in range(15):
        try:
            SHEET(name, title, meta, rows, n, OUT, h=len(rows) * 890 + 130)
            break
        except subprocess.CalledProcessError:
            if t == 14: raise
            time.sleep(8)
    print(name, 'done')

ANS = A('三级螺纹 25 现在这样：', cells3('86.400', '28.000', '58.400'), SCOPE)

# ================= 代号 F 追加 =================
CSSF = '''
.seg{display:flex;height:44px;padding:4px;border-radius:22px;margin:12px 16px 0;background:rgba(255,255,255,.5);box-shadow:inset 0 1px 0 rgba(255,255,255,.8),0 0 0 .5px rgba(60,50,40,.08)}
.seg div{flex:1;display:flex;align-items:center;justify-content:center;border-radius:18px;font-size:14px;color:#5F6368;white-space:nowrap}
.seg div.on{color:#1F5A5C;font-weight:600;background:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 2px 0 rgba(255,255,255,.6),inset 0 0 0 1px rgba(66,146,150,.42),0 4px 10px rgba(48,120,124,.16)}
.lite .seg{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}.lite .seg div.on{background:#CDE5E4;box-shadow:inset 0 0 0 1px rgba(66,146,150,.42)}
.vpg2{display:inline-flex;align-items:center;height:36px;border-radius:18px;margin-right:4px;position:relative;background:linear-gradient(158deg,rgba(92,170,172,.34),rgba(66,146,150,.17) 52%,rgba(255,255,255,.40));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.42)}
.vpg2 b{width:44px;height:44px;margin:-4px 0;display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:400;color:#1F5A5C}.vpg2 b.off{opacity:.32}
.vpg2 span{font-size:12px;color:#1F5A5C;font-variant-numeric:tabular-nums}
.lite .vpg2{background:#D7E8E6;box-shadow:none}
.rad{width:22px;height:22px;border-radius:50%;flex-shrink:0;box-shadow:inset 0 0 0 1.5px rgba(60,66,72,.3);background:rgba(255,255,255,.6)}
.rad.on{background:linear-gradient(158deg,rgba(92,170,172,.5),rgba(66,146,150,.3));box-shadow:inset 0 0 0 1.5px rgba(66,146,150,.7);position:relative}
.rad.on:after{content:'';position:absolute;left:7px;top:7px;width:8px;height:8px;border-radius:50%;background:#1F5A5C}
.opr.dm{opacity:.45}
.opr .tg2{margin-left:auto;font-size:11px;font-weight:600;color:#5F6368;padding:0 8px;height:20px;display:flex;align-items:center;border-radius:10px;background:rgba(120,126,134,.14)}
.swc{width:48px;height:28px;border-radius:14px;position:relative;margin-left:auto;flex-shrink:0;background:linear-gradient(158deg,rgba(92,170,172,.5),rgba(66,146,150,.3));box-shadow:inset 0 0 0 1px rgba(66,146,150,.5)}
.swc:before{content:'';position:absolute;right:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.25)}
.swc.off{background:rgba(70,76,82,.2);box-shadow:none}.swc.off:before{right:auto;left:3px}
.lite .swc{background:#CDE5E4}.lite .swc.off{background:#D8D8D4}
.rec{position:absolute;left:16px;right:16px;bottom:128px;padding:16px;z-index:4}
.rec .wv{display:flex;align-items:center;justify-content:center;gap:4px;height:44px}.rec .wv i{width:4px;border-radius:2px;background:rgba(66,146,150,.7)}
.rec .rw{display:flex;align-items:center;justify-content:space-between;margin-top:8px}
.rec .rl{font-size:13px;color:#1F5A5C;font-weight:600}.rec .rt2{font-size:20px;font-weight:700;font-variant-numeric:tabular-nums}
.rec .bt{display:flex;gap:12px;margin-top:12px}.rec .bt .pc{flex:1;height:44px;border-radius:22px;font-size:15px}
.cur{display:inline-block;width:1.5px;height:18px;background:#1F5A5C;margin-left:1px;vertical-align:-3px}
.stl3{display:flex;align-items:center;gap:12px;min-height:56px;padding:6px 16px}
.stl3+.stl3{border-top:.5px solid rgba(60,66,72,.12)}
.stl3 .nm{flex:1;min-width:0;font-size:15px;font-weight:600;color:#23272B;white-space:nowrap}
.stl3 .nm small{display:block;font-size:11px;font-weight:400;color:#8A8F96;margin-top:2px}
.stl3 .c3{display:flex}.stl3 .c3>div{width:76px;text-align:center}.stl3 .c3 .k{font-size:11px;color:#5F6368;white-space:nowrap}.stl3 .c3 .v{font-size:14px;font-weight:700;margin-top:2px;white-space:nowrap;font-variant-numeric:tabular-nums}
.stl3.sb{padding-left:36px}
.shd .sum{margin-bottom:4px}
.jc{width:22px;height:22px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#8A8F96;box-shadow:inset 0 0 0 1.5px rgba(60,66,72,.28);background:rgba(255,255,255,.5)}
.jc.done{background:linear-gradient(158deg,rgba(92,170,172,.5),rgba(66,146,150,.3));box-shadow:inset 0 0 0 1.5px rgba(66,146,150,.6)}
.jc.now{color:#1F5A5C;box-shadow:inset 0 0 0 2px rgba(66,146,150,.8);background:rgba(255,255,255,.7)}
.lite .jc.done{background:#CDE5E4}
.fl3{display:flex;align-items:center;gap:12px;min-height:44px}.fl3 .t{flex:1;font-size:14px;color:#25272A}.fl3 .t.dn{color:#5F6368}.fl3 .t.nx{color:#8A8F96}
.fld{display:flex;align-items:center;gap:12px;height:44px;margin-top:8px;font-size:13px;font-weight:600;color:#1F5A5C}
.fld .n{margin-left:auto;font-variant-numeric:tabular-nums}
.bdg{display:inline-flex;align-items:center;gap:4px;height:32px;padding:0 12px;border-radius:16px;font-size:12px;font-weight:600;color:#1F5A5C;position:relative;background:linear-gradient(158deg,rgba(92,170,172,.30),rgba(66,146,150,.15) 52%,rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.40)}
.bdg:after{content:'';position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}
.lite .bdg{background:#CDE5E4;box-shadow:none}
.hatch{background:repeating-linear-gradient(135deg,rgba(60,66,72,.05) 0 6px,transparent 6px 12px)}
'''
gen.CSS += CSSF
MIC = 'M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM6 11a6 6 0 0012 0M12 17v4'
CHEV = svg('M9 5l7 7-7 7', '#8A8F96', 16, 2)

def HD(chip=''):
    hist = '<span class=tg>%s</span>' % svg(IC['clock'][0], '#43464A', 20, 1.9)
    return '<div class=tp style="margin-top:44px">%s<div style="flex:1"></div>%s%s%s</div>' % (hist, chip, pc('无痕'), pc('新对话', 'cel'))

def ACTS(extra='', pager='', thumbs='plain'):
    tail = '<div class=icg>%s%s</div>' % (thumb(), thumb(True))
    return '<div class=ar2>%s%s%s%s</div>' % (pager, PILLS, extra, tail)

def PAGER(cur, tot):
    return '<span class=vpg2><b class="%s">‹</b><span>%d/%d</span><b class="%s">›</b></span>' % ('off' if cur == 1 else '', cur, tot, 'off' if cur == tot else '')

def mic(on=False):
    return '<span class="tg%s">%s</span>' % (' cel' if on else '', svg(MIC, '#1F5A5C' if on else '#43464A', 20, 1.9))

def THEAD(t, right=''):
    return '<div class=hd3x><span class=bk>%s</span><b>%s</b>%s</div>' % (svg('M15 5l-7 7 7 7', '#43464A', 20, 2), t, right)

def LIST(rows, cls='gl'):
    return '<div class="hg3 %s">%s</div>' % (cls, ''.join(rows))

# 小胶囊热区外扩到 44pt（不可见，只改点击范围）
gen.CSS += '''
.pc{position:relative}.pc:after{content:'';position:absolute;left:-8px;right:-8px;top:-7px;bottom:-7px}
'''
