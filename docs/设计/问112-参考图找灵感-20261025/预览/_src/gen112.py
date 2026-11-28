# -*- coding: utf-8 -*-
"""问112 预览 P1～P7 生成器（只出图，不碰小程序代码）。
写法约定：CSS 里「NNr」＝NN rpx，生成时换成 px（375 宽屏，1rpx＝0.5px）。
示例数说明：吨 3 位、元 2 位千分位；客户名取自 问106 截图真数（山西翔恒商贸有限公司、晋中保供项目部），
  其余客户、单号、人名、时间、各数格数字都是示例数（编的，量级合理，落地以服务端为准）。
改前栏：照当前 wxml/wxss 还原（底色取全局 .bglow 实机渐变），改前里的中点、1rpx 线、小字都是实机原样，不进自检。
改后栏：Radix sand 灰阶、青瓷只做染色玻璃、0.5px 线、字号 24/28/32/40 四档＋56 展示数字、同心圆角、无中点。
"""
import io, os, re, subprocess, tempfile
from PIL import Image, ImageChops

CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
SRC = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(SRC, '..'))
BG = (0xDA, 0xD9, 0xD6)           # 桌面底：sand6
ICONS = os.path.relpath(os.path.abspath(os.path.join(OUT, '..', '..', '..', '..', 'miniprogram', 'images', 'tab')), OUT)

_RE = re.compile(r'(?<![\w#.])(-?\d+(?:\.\d+)?)r(?![\w])')


def U(css):
    return _RE.sub(lambda m: ('%g' % (float(m.group(1)) / 2.0)) + 'px', css)


# ───────── 线稿图标（单色 1.5 线宽，改后用） ─────────
SV = {
    'approve': 'M9 4h6v3H9z M7 5.5H6a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6.5a1 1 0 0 0-1-1h-1 M9 14l2 2 4-4',
    'board': 'M5 20V11 M12 20V4 M19 20v-6',
    'list': 'M9 6h11 M9 12h11 M9 18h11 M4.5 6h.01 M4.5 12h.01 M4.5 18h.01',
    'mine': 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4.5 21c0-4 3.4-6 7.5-6s7.5 2 7.5 6',
    'plan': 'M5 6h14v14H5z M5 10.5h14 M9 3.5v4 M15 3.5v4',
    'inout': 'M7 8h12 M15 4l4 4-4 4 M17 16H5 M9 12l-4 4 4 4',
    'plus': 'M12 5v14 M5 12h14',
    'truck': 'M3 7h11v9H3z M14 10h4l3 3v3h-7 M7 19a1.5 1.5 0 1 0 0-.01 M17 19a1.5 1.5 0 1 0 0-.01',
    'box': 'M4 8l8-4 8 4v8l-8 4-8-4z M4 8l8 4 8-4 M12 12v8',
    'ai': 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z M19 17v4 M17 19h4',
    'bell': 'M6 17v-6a6 6 0 0 1 12 0v6l1.5 2h-15z M10 21h4',
    'undo': 'M9 7L4 12l5 5 M4 12h10a6 6 0 0 1 0 12h-2',
    'chev': 'M6 9l6 6 6-6',
    'doc': 'M7 3h7l5 5v13H7z M14 3v5h5 M10 13h6 M10 17h6',
}


def svg(name, size=24, color='currentColor', sw=1.5):
    d = ''.join('<path d="%s"/>' % p for p in SV[name].split(' M') for p in [p if p.startswith('M') else 'M' + p])
    return ('<svg width="%g" height="%g" viewBox="0 0 24 24" fill="none" stroke="%s" stroke-width="%g" '
            'stroke-linecap="round" stroke-linejoin="round">%s</svg>') % (size, size, color, sw, d)


# ───────── 样式 ─────────
CSS = U(r'''
*{box-sizing:border-box;margin:0;padding:0}
body{background:#dad9d6;font-family:-apple-system,"PingFang SC","Helvetica Neue",sans-serif;color:#21201c;-webkit-font-smoothing:antialiased;padding:24px 28px}
.hdr{font-size:15px;font-weight:700}
.sub{font-size:12px;color:#4a4a45;margin:4px 0 16px}
.pair{display:flex;gap:32px;align-items:flex-start}
.fcap{font-size:12px;font-weight:600;color:#21201c;margin-bottom:8px}
.side{width:240px;font-size:12px;line-height:19px;color:#3b3a36}
.side b{display:block;font-size:12px;margin:10px 0 2px;color:#21201c}
.ph{width:375px;height:812px;position:relative;overflow:hidden;border-radius:44px;box-shadow:0 0 0 .5px rgba(33,32,28,.28)}
.ph.short{height:600px}
.ph.crop{height:520px}
/* 改前：照实机 .bglow */
.ph.b,.ph.a{background:
 radial-gradient(78% 46% at 14% 18%, rgba(150,170,202,.30) 0%, rgba(150,170,202,0) 58%),
 radial-gradient(72% 46% at 90% 40%, rgba(212,162,120,.26) 0%, rgba(212,162,120,0) 58%),
 radial-gradient(64% 42% at 46% 88%, rgba(90,130,170,.18) 0%, rgba(90,130,170,0) 55%),
 linear-gradient(120deg, rgba(255,255,255,.5) 0%, rgba(255,255,255,0) 44%),
 linear-gradient(165deg, #F2F0EC 0%, #EAE7E2 58%, #E3DFD8 100%);
 --ink:#25272A;--ink2:#43464A;--ink3:#5F6368;--ink4:#80848A;--gray:#5F6368;--gray2:#80848A;--line:rgba(60,66,72,.12);--chip:rgba(70,76,82,.10);--warn:#7A6540}
/* 改后：sand1 底，雾面只铺顶区 */
.mist{display:none}
.sys{position:absolute;left:0;right:0;top:0;height:44px;display:flex;justify-content:space-between;align-items:flex-end;padding:0 26px 6px;font-size:15px;font-weight:600;z-index:5;color:#21201c}
.sys i{display:inline-block;width:22px;height:11px;border-radius:3px;box-shadow:0 0 0 1px #21201c;vertical-align:middle}
.pg{position:absolute;left:0;right:0;top:88px;padding:0 32r;z-index:2}
.nav{position:absolute;left:0;right:0;top:44px;height:44px;display:flex;align-items:center;justify-content:flex-end;padding:0 32r;z-index:3}
.navt{position:absolute;left:0;right:0;top:44px;height:44px;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:600;z-index:3}
.capph{width:87px;height:32px;border-radius:999px;margin-right:-9px;background:rgba(255,255,255,.55);box-shadow:0 0 0 .5px rgba(33,32,28,.2);display:flex;align-items:center;justify-content:space-around;padding:0 14px}
.capph u{display:block;width:5px;height:5px;border-radius:50%;background:#21201c;text-decoration:none}
.capph u+u{width:14px;height:14px;background:none;box-shadow:0 0 0 1.5px #21201c}
.capph s{display:block;width:.5px;height:18px;background:rgba(33,32,28,.25)}

/* ═══ 改后：共用 ═══ */
.a .avb{width:88r;height:88r;border-radius:999r;display:flex;align-items:center;justify-content:center;font-size:28r;font-weight:500;color:#21201c;
 background:linear-gradient(180deg,rgba(255,255,255,.82),rgba(255,255,255,.54));-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);
 box-shadow:inset 0 .5px 0 #fff,0 0 0 .5px rgba(141,141,134,.45),0 2px 8px rgba(33,32,28,.06)}
.a .gr{font-size:40r;line-height:56r;font-weight:500;color:#21201c}
.a .ng{display:flex;margin-top:48r}
.a .nc{flex:1;min-width:0;display:flex;flex-direction:column;align-items:flex-start}
.a .nm{height:96r;font-size:24r;line-height:32r;color:#63635e}
.a .nm span{display:block;white-space:nowrap}
.a .tt{margin-top:48r;font-size:24r;line-height:32r;font-weight:500;color:#63635e}
.a .tt+.ng{margin-top:24r}
.a .chv{display:flex;align-items:center;color:#63635e}
.a .rd{flex:none;width:12r;height:12r;border-radius:50%;margin:16r 16r 0 0}
.a .rd.dg{background:#436E4D;box-shadow:0 0 8r rgba(67,110,77,.45)}
.a .rd.dr{background:#B24A38;box-shadow:0 0 8r rgba(178,74,56,.45)}
.a .rd+.lx{margin-left:0}
.a .nl{margin-top:16r;font-size:24r;line-height:32r;color:#63635e;white-space:nowrap}
.a .nv{margin-top:8r;font-size:56r;line-height:72r;font-weight:500;color:#21201c;font-variant-numeric:tabular-nums;white-space:nowrap}
.a .nv.wn{color:#ce2c31}
.a .sg5{margin-top:48r;height:88r;padding:8r;border-radius:999r;display:flex;background:rgba(70,76,82,.10);-webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.7)}
.a .sg5 div{flex:1;display:flex;align-items:center;justify-content:center;border-radius:999r;font-size:28r;color:#63635e}
.a .sg5 div.on{font-weight:500;color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.26) 0%,rgba(66,146,150,.12) 52%,rgba(255,255,255,.55) 100%);box-shadow:inset 0 .5px 0 rgba(255,255,255,.95),inset 0 0 0 .5px rgba(66,146,150,.42),0 2px 6px rgba(48,120,124,.14)}
.a .sg5 b{margin-left:8r;font-size:24r;font-weight:500}
.a .sh{margin-top:80r;display:flex;gap:16r;font-size:24r;line-height:32r;font-weight:500;color:#63635e}
.a .lr{display:flex;margin-top:48r}
.a .sh+.lr{margin-top:32r}
.a .li{flex:none;width:72r;height:72r;border-radius:16r;display:flex;align-items:center;justify-content:center;font-size:28r;font-weight:500;color:#63635e;position:relative;
 background:linear-gradient(180deg,#f9f9f8,#f1f0ef);box-shadow:inset 0 0 0 .5px #dad9d6}
.a .li .un{position:absolute;top:-4r;right:-4r;width:16r;height:16r;border-radius:50%;background:rgba(229,72,77,.92);box-shadow:0 0 0 .5px #fff}
.a .lx{margin-left:16r;flex:1;min-width:0}
.a .l1{display:flex;align-items:baseline;justify-content:space-between}
.a .lt{font-size:32r;line-height:44r;font-weight:500;color:#21201c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1}
.a .lm{flex:none;margin-left:16r;font-size:32r;line-height:44r;font-weight:500;color:#21201c;font-variant-numeric:tabular-nums;white-space:nowrap}
.a .lm i,.a .lq{font-style:normal;font-size:24r;font-weight:400;color:#63635e}
.a .lm i{margin-left:8r}
.a .l2{margin-top:8r;font-size:28r;line-height:40r;color:#63635e;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.a .l2 .p2{margin-left:16r}
.a .l2.fx{display:flex}
.a .l2.fx .l2t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.a .l2.fx .p2{flex:none}
.a .l2 .bad{color:#ce2c31}
.a .l2 .st{color:#1F5A5C;font-weight:500}
.a .fb{display:none}
.a .pg{bottom:0;-webkit-mask-image:linear-gradient(180deg,#000 calc(100% - 176px),transparent calc(100% - 112px));mask-image:linear-gradient(180deg,#000 calc(100% - 176px),transparent calc(100% - 112px))}
.a .act{position:absolute;right:40r;width:116r;height:116r;border-radius:50%;z-index:9;display:flex;align-items:center;justify-content:center;flex-direction:column;
 font-size:24r;line-height:28r;font-weight:500;color:#1F5A5C;
 background:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.16) 52%,rgba(255,255,255,.55) 100%);-webkit-backdrop-filter:blur(16px) saturate(1.5);backdrop-filter:blur(16px) saturate(1.5);
 box-shadow:inset 0 .5px 0 rgba(255,255,255,.95),inset 0 0 0 .5px rgba(66,146,150,.42),0 8px 22px -8px rgba(48,120,124,.4)}
.a.lite .bent,.a.lite .aie,.a.lite .pnl,.a.lite .cd{-webkit-backdrop-filter:none;backdrop-filter:none}
.a .bent{position:absolute;left:32r;right:32r;bottom:calc(180r + 34px);z-index:15;height:96r;display:flex;align-items:center;justify-content:center;border-radius:999r;font-size:28r;font-weight:500;color:#21201c;
 background:linear-gradient(180deg,rgba(253,251,247,.82),rgba(250,248,243,.76));-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);
 box-shadow:inset 0 0 0 .5px rgba(255,255,255,.55),inset 2px 2.5px 1px -1px #fff,0 0 0 .5px rgba(60,50,40,.12),0 8px 22px -4px rgba(40,30,20,.16)}
.a .ntag{flex:none;margin-left:16r;padding:0 16r;height:40r;border-radius:8r;display:flex;align-items:center;font-size:24r;color:#5F6368;background:rgba(70,76,82,.10)}
.a .cd .c1{align-items:center}
/* 半透明面板（P5 卡内变体、P3 卡片）：中性玻璃 */
.a .pnl{border-radius:32r;padding:32r;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.40));-webkit-backdrop-filter:blur(30px) saturate(1.5);backdrop-filter:blur(30px) saturate(1.5);
 box-shadow:inset 0 2r 0 rgba(255,255,255,1),0 12r 36r rgba(60,66,72,.08)}
.a .pnl .sg5{margin-top:32r;height:80r;border-radius:16r;padding:8r}
.a .pnl .sg5 div{border-radius:8r}
.a .pnl .ng{margin-top:32r}
.a .rowx{display:flex;align-items:center;margin-top:32r;min-height:88r}
.a .rowx .ra{flex:1;min-width:0}
.a .rowx .rb{font-size:28r;line-height:40r;font-weight:500;color:#21201c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.a .rowx .rs{font-size:24r;line-height:32r;color:#63635e}
.a .tag{flex:none;margin-left:16r;height:48r;padding:0 16r;border-radius:999r;display:flex;align-items:center;font-size:24r;font-weight:500;color:#1F5A5C;
 background:linear-gradient(158deg,rgba(92,170,172,.26) 0%,rgba(66,146,150,.12) 52%,rgba(255,255,255,.42) 100%);box-shadow:inset 0 .5px 0 rgba(255,255,255,.9),inset 0 0 0 .5px rgba(66,146,150,.42)}
.a.lite .tag{background:#eaf2f2;box-shadow:inset 0 0 0 .5px rgba(66,146,150,.5)}
.a .cd{margin-top:32r;border-radius:40r;padding:32r 40r;background:linear-gradient(180deg,rgba(255,255,255,.86),rgba(255,255,255,.78));box-shadow:inset 0 2r 0 rgba(255,255,255,1),inset 0 0 0 2r rgba(255,255,255,.78),0 0 0 .5px rgba(120,108,92,.16),0 2r 4r rgba(60,50,40,.04),0 20r 60r -12r rgba(60,50,40,.10)}
.a .cd .c1{display:flex;align-items:baseline}
.a .cd .cn{flex:1;font-size:32r;line-height:44r;font-weight:500;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.a .cd .ct{flex:none;margin-left:16r;font-size:24r;color:#63635e}
.a .cd .c2{margin-top:8r;font-size:28r;line-height:40r;color:#63635e}
.a .cd .cg{display:flex;margin-top:24r}
.a .cd .cg .nc{flex:1}
.a .cd .nl{margin-top:0}
.a .cd .nv{font-size:32r;line-height:44r;margin-top:4r}
.a .cd .ca{display:flex;align-items:center;justify-content:space-between;margin-top:24r}
.a .cd .cgo{font-size:28r;color:#63635e;min-height:88r;display:flex;align-items:center}
.a .cd .cbtn{height:88r;padding:0 48r;border-radius:999r;display:flex;align-items:center;font-size:28r;font-weight:500;color:#1F5A5C;
 background:linear-gradient(158deg,rgba(92,170,172,.3) 0%,rgba(66,146,150,.14) 52%,rgba(255,255,255,.5) 100%);box-shadow:inset 0 .5px 0 rgba(255,255,255,.95),inset 0 0 0 .5px rgba(66,146,150,.42)}
.a .aie{margin-top:32r;height:96r;border-radius:32r;display:flex;align-items:center;padding:0 24r;font-size:28r;color:#25272A;background:linear-gradient(180deg,rgba(255,255,255,.5),rgba(255,255,255,.3));box-shadow:inset 0 2r 0 #fff,0 12r 36r rgba(60,66,72,.08)}
.a .aie .ai{width:48r;height:48r;border-radius:50%;margin-right:16r;background:radial-gradient(circle at 30% 30%,#E6EEFF,#C9D8F8 70%)}
.a .aie .ar{margin-left:auto;color:#8d8d86;font-size:28r}
/* 冻结定稿卡（C1 审批卡）：照实机，不改，不进自检 */
.frz{margin-top:32r}
.frz .band{padding:40r 40r 32r;border-radius:44r 44r 0 0;color:#FBFBF9;background:linear-gradient(180deg,rgba(92,100,107,.78),rgba(92,100,107,.58))}
.frz .code{font-size:22r;color:rgba(255,255,255,.72)}
.frz .cust{font-size:40r;font-weight:700;margin-top:8r}
.frz .kv{display:flex;margin-top:24r}
.frz .kv>div{flex:1}
.frz .kv .l{font-size:20r;color:rgba(255,255,255,.7)}
.frz .kv .n{font-size:40r;font-weight:700;margin-top:8r}

/* ═══ 改前：照实机 ═══ */
.b .seg5{position:absolute;left:0;right:0;top:88px;padding:16r 32r;z-index:4}
.b .seg5 .in{display:flex;padding:8r;border-radius:999r;background:var(--chip);-webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.5)}
.b .sg{flex:1;display:flex;align-items:center;justify-content:center;height:72r;border-radius:999r;font-size:26r;color:var(--ink3);position:relative}
.b .sg.on{color:var(--ink);font-weight:600;background:linear-gradient(180deg,rgba(255,255,255,.72),rgba(255,255,255,.52));box-shadow:inset 0 .5px 0 rgba(255,255,255,.9),0 4r 12r rgba(0,0,0,.08)}
.b .sn{margin-left:8r;padding:0 8r;border-radius:999r;font-size:20r;background:var(--chip);color:var(--ink2)}
.b .bpg{position:absolute;left:0;right:0;padding:0 32r;z-index:2}
.b .tc{position:relative;margin-bottom:32r;padding:24r 32r;border-radius:32r;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.40));-webkit-backdrop-filter:blur(30px) saturate(1.5);backdrop-filter:blur(30px) saturate(1.5);box-shadow:inset 0 2r 0 rgba(255,255,255,1),0 12r 36r rgba(60,66,72,.08)}
.b .tct{font-size:26r;color:#5F6368}
.b .tcg{display:flex;margin:16r 0 8r}
.b .tcc{flex:1;min-width:0;text-align:center;padding:16r 0;border-right:.5px solid rgba(60,66,72,.12)}
.b .tcc:last-child{border-right:0}
.b .tcl{font-size:22r;color:#5F6368;white-space:nowrap;padding:0 8r}
.b .tcn{margin-top:8r;font-size:44r;font-weight:600;color:#7A6540;font-variant-numeric:tabular-nums}
.b .tcr{display:flex;align-items:center;min-height:100r;padding:0 8r}
.b .tcra{flex:1;min-width:0}
.b .tcrb{font-size:26r;font-weight:600;color:#25272A}
.b .tcrs{margin-top:4r;font-size:22r;color:#5F6368}
.b .tcp{flex:none;margin-left:16r;padding:6r 18r;border-radius:999r;font-size:22r;color:#7A6540;background:rgba(122,101,64,.16)}
.b .tcs{display:flex;margin:0 0 8r;padding:6r;border-radius:24r;background:rgba(70,76,82,.10)}
.b .tcsi{flex:1;text-align:center;font-size:26r;padding:14r 0;border-radius:20r;color:#43464A}
.b .tcsi.on{background:rgba(255,255,255,.92);font-weight:600;color:#25272A;box-shadow:inset 0 2r 0 #fff,0 4r 12r rgba(60,66,72,.10)}
.b .abn-g{margin:0 0 16r;padding:24r 32r;border-radius:40r;background:linear-gradient(180deg,rgba(255,255,255,.72),rgba(255,255,255,.44));box-shadow:0 16r 48r rgba(60,66,90,.1);-webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px);display:flex}
.b .nmc{flex:1;min-width:0;display:flex;flex-direction:column;align-items:flex-start;padding:0 24r}
.b .nmc:first-child{padding-left:0}
.b .nmc+.nmc{border-left:.5px solid rgba(90,78,62,.12)}
.b .nmk{font-size:22r;color:#5F6368}
.b .nmv{margin-top:8r;font-size:28r;font-weight:600;color:#25272A}
.b .nmv.ve{color:#8F4F43}
.b .abn-lb{display:flex;align-items:center;min-height:88r;padding:0 8r;font-size:26r;font-weight:600;color:#25272A;justify-content:space-between}
.b .card{position:relative;border-radius:40r;padding:40r;margin-bottom:32r;background:linear-gradient(180deg,rgba(255,255,255,.86),rgba(255,255,255,.78));box-shadow:inset 0 2r 0 rgba(255,255,255,1),inset 0 0 0 2r rgba(255,255,255,.78),0 0 0 .5px rgba(120,108,92,.16),0 2r 4r rgba(60,50,40,.04),0 20r 60r -12r rgba(60,50,40,.10)}
.b .card.cd2{padding:32r 40r}
.b .sec{font-size:26r;font-weight:500;color:var(--gray)}
.b .prow{display:flex;align-items:flex-start;justify-content:space-between;padding:24r 0;border-bottom:.5px solid var(--line)}
.b .prow:last-of-type{border-bottom:none}
.b .pl{flex:1;min-width:0}
.b .pname{font-size:30r;font-weight:600;color:#2A251C}
.b .pmeta{font-size:24r;color:#80848A;margin-top:8r}
.b .pr{text-align:right;flex:none;padding-left:24r}
.b .pw{font-size:30r;font-weight:600;color:#2A251C;white-space:nowrap}
.b .pu{font-size:24r;color:#80848A;font-weight:400;margin-left:8r}
.b .dot{display:inline-block;width:12r;height:12r;border-radius:50%;margin-right:16r;vertical-align:2r}
.b .dot.dg{background:#436E4D;box-shadow:0 0 8r rgba(67,110,77,.45)}
.b .dot.dr{background:#B24A38;box-shadow:0 0 8r rgba(178,74,56,.45)}
.b .frz2{margin-bottom:32r;border-radius:44r 44r 0 0;padding:40r 40r 32r;color:#FBFBF9;background:linear-gradient(180deg,rgba(92,100,107,.78),rgba(92,100,107,.58))}
.b .frz2 .code{font-size:22r;color:rgba(255,255,255,.72)}
.b .frz2 .cust{font-size:40r;font-weight:700;margin-top:8r}
.b .frz2 .kv{display:flex;margin-top:24r}.b .frz2 .kv>div{flex:1}
.b .frz2 .l{font-size:20r;color:rgba(255,255,255,.7)}.b .frz2 .n{font-size:40r;font-weight:700;margin-top:8r}
/* 改前 通知页 */
.b .glass{border-radius:36r;margin-top:16r;background:linear-gradient(180deg,rgba(255,255,255,.60),rgba(255,255,255,.30));border:1px solid rgba(255,255,255,.72);-webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px);box-shadow:inset 0 2r 0 #fff,0 20r 56r rgba(60,66,72,.13)}
.b .sum{display:flex;padding:16r 32r 8r}
.b .ce{flex:1;text-align:center;padding:16r 0;border-right:.5px solid rgba(60,66,72,.12)}
.b .ce:last-child{border-right:0}
.b .ce .l{font-size:22r;color:#5F6368}
.b .ce .n{font-size:40r;font-weight:600;margin-top:8r;color:#25272A}
.b .nseg{display:flex;margin-top:24r;padding:8r;border-radius:24r;background:rgba(70,76,82,.10)}
.b .nseg div{flex:1;text-align:center;font-size:26r;padding:16r 0;border-radius:20r;color:#43464A}
.b .nseg div.on{background:rgba(255,255,255,.92);font-weight:600;color:#25272A;box-shadow:inset 0 2r 0 #fff,0 4r 12r rgba(60,66,72,.10)}
.b .lst{margin-top:24r;padding:8r 24r}
.b .nr{display:flex;align-items:center;padding:24r 8r;border-bottom:.5px solid rgba(60,66,72,.12);min-height:88r}
.b .nr:last-child{border-bottom:0}
.b .dt{width:16r;height:16r;border-radius:8r;margin:0 24r 0 8r;flex:none}
.b .dt.u{background:#8F4F43}
.b .nr .a2{flex:1;min-width:0}
.b .nr .t1{font-size:28r}
.b .nr.un .t1{font-weight:600}
.b .nr.rd .t1{color:#43464A}
.b .nr .t2{font-size:24r;color:#5F6368;margin-top:8r;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.b .nr .sgx{margin-left:16r;flex:none;display:flex;flex-direction:column;align-items:flex-end}
.b .pill{display:inline-flex;align-items:center;padding:8r 16r;border-radius:999r;font-size:22r;color:#7A6540;background:rgba(122,101,64,.16)}
.b .pill.u{color:#5F6368;background:rgba(95,99,104,.14)}
.b .nr .tm{font-size:22r;color:#5F6368;margin-top:8r}
/* 改前 计划页 */
.b .aie{margin-top:16r;height:96r;border-radius:32r;display:flex;align-items:center;padding:0 24r;font-size:28r;color:#25272A;background:linear-gradient(180deg,rgba(255,255,255,.5),rgba(255,255,255,.3));box-shadow:inset 0 2r 0 #fff,0 12r 36r rgba(60,66,72,.08)}
.b .aie .ai{width:48r;height:48r;border-radius:50%;margin-right:16r;background:radial-gradient(circle at 30% 30%,#E6EEFF,#C9D8F8 70%)}
.b .aie .ar{margin-left:auto;color:#80848A}
.b .sec-hd{font-size:24r;color:#80848A;padding:0 8r 16r;display:flex;align-items:baseline}
.b .live-n{display:inline-block;min-width:28r;height:28r;line-height:28r;text-align:center;font-size:22r;color:#fff;background:rgba(70,76,82,.78);border-radius:14r;padding:0 8r;margin-left:8r}
.b .ctop{display:flex;align-items:flex-start;gap:16r}
.b .cname{font-size:30r;font-weight:600;color:#25272A;flex:1;min-width:0}
.b .ctag{font-size:22r;color:#5F6368;background:var(--chip);border-radius:999r;padding:8r 16r}
.b .ctime{font-size:22r;color:#5F6368;flex:none}
.b .pool{display:flex;align-items:baseline;margin-top:16r;font-size:24r;color:#5F6368}
.b .pool .pc{flex:1}
.b .pool .pst{margin-left:24r}
.b .pool .pv{font-weight:600;color:#25272A;margin-left:8r;font-size:28r}
.b .c1act{display:flex;align-items:center;justify-content:space-between;padding-top:16r}
.b .c1go{font-size:28r;color:#43464A;padding:16r 0}
.b .btn-claim{width:240r;text-align:center;padding:24r 0;border-radius:44r;font-size:30r;font-weight:600;color:#F5F1EA;background:linear-gradient(180deg,#5A7064,#46594E)}
.b .bentry{position:absolute;left:32r;right:32r;bottom:calc(180r + 34px);z-index:15;text-align:center;font-size:30r;font-weight:500;color:#25272A;padding:24r 0;border-radius:999r;
 background:linear-gradient(180deg,rgba(253,251,247,.82),rgba(250,248,243,.76));-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);
 box-shadow:inset 0 0 0 .5px rgba(255,255,255,.55),inset 2px 2.5px 1px -1px #fff,0 0 0 .5px rgba(60,50,40,.12),0 8px 22px -4px rgba(40,30,20,.16)}
/* 改前 底栏（K 系列实机） */
.bar{position:absolute;left:40r;right:40r;bottom:calc(40r + 34px);height:116r;border-radius:58r;display:flex;z-index:20;
 background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.50));-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);
 box-shadow:inset 0 0 0 .5px rgba(255,255,255,.55),inset 2px 2.5px 1px -1px #fff,inset -1.5px -2.5px 1px -1px rgba(255,255,255,.85),inset 0 0 16px 2px rgba(255,255,255,.30),0 0 0 .5px rgba(60,50,40,.12),0 8px 22px -4px rgba(40,30,20,.16)}
.bar.withai{left:172r}
.pillg{position:absolute;top:8r;bottom:8r;border-radius:50r;overflow:hidden;background:linear-gradient(180deg,rgba(214,206,232,.82),rgba(196,186,222,.7));
 box-shadow:inset 0 1.5px 0 rgba(255,255,255,.9),inset 0 -1px 0 rgba(73,54,107,.25),inset 0 0 0 1px rgba(255,255,255,.55),0 3px 7px rgba(73,54,107,.2)}
.pillg:before{content:'';position:absolute;left:0;right:0;top:0;height:52%;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,0))}
.bar .it{flex:1;position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center}
.icw{position:relative;width:46r;height:46r}
.icw img{width:46r;height:46r;display:block}
.it .tx{font-size:22r;line-height:1.15;color:#766F65;margin-top:6r}
.it .tx.on{font-weight:600;color:#49366B}
.bdot{position:absolute;top:-8r;right:-14r;min-width:16r;height:28r;padding:0 8r;border-radius:14r;font-size:22r;line-height:28r;text-align:center;color:#fff;font-weight:600;
 background:linear-gradient(180deg,rgba(204,128,114,.95),rgba(165,88,74,.88));box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 0 0 1px rgba(255,253,250,.9),0 2px 6px rgba(176,88,72,.35)}
.aib{position:absolute;left:40r;bottom:calc(40r + 34px);width:116r;height:116r;border-radius:50%;z-index:20;
 background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.50));-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);
 box-shadow:inset 0 0 0 .5px rgba(255,255,255,.55),inset 2px 2.5px 1px -1px #fff,0 0 0 .5px rgba(60,50,40,.12),0 8px 22px -4px rgba(40,30,20,.16)}
.aib .well{position:absolute;top:6r;right:6r;bottom:6r;left:6r;border-radius:50%;background:radial-gradient(circle at 30% 30%,#E6EEFF,#C9D8F8 70%)}
.aib .tag2{position:absolute;left:50%;bottom:6r;transform:translateX(-50%);padding:2r 12r;border-radius:16r;background:#fff;font-size:22r;font-weight:700;color:#3E6FD8;white-space:nowrap}
/* 说明区 */
.note{margin-top:12px;font-size:12px;line-height:19px;color:#3b3a36}
.note b{color:#21201c}
.w{position:relative;padding:84px 190px 40px 0}
.w .ann{position:absolute;font-size:12px;line-height:16px;color:#21201c;white-space:nowrap}
.w .bk{position:absolute;width:6px;border:.5px solid #21201c;border-left:0}
.w .vg{position:absolute;width:0;border-left:.5px dashed #21201c}
.w .tk{position:absolute;height:0;border-top:.5px solid #21201c}
.sp{width:300px;font-size:12px;line-height:19px;color:#3b3a36}
.sp h3{font-size:13px;margin:14px 0 4px;color:#21201c}
.sp .sz{display:flex;align-items:baseline;gap:10px;margin:2px 0;color:#21201c}
.sp .sz i{font-style:normal;font-size:12px;color:#63635e;min-width:84px}
''')

CHK_JS = '''<script>
window.addEventListener('load',function(){
 var out={fonts:{},minFont:999,badBorder:0,leftBar:0,midDot:0,tealSolid:0,n:0};
 document.querySelectorAll('.ph.a').forEach(function(ph){
  var t=(ph.innerText||'');if(t.indexOf('\\u00b7')>=0)out.midDot++;
  ph.querySelectorAll('*').forEach(function(e){
   if(e.closest('.sys')||e.closest('.capph')||e.closest('.frz')||e.closest('.bar')||e.closest('.aib'))return;
   var cs=getComputedStyle(e);
   var own=false;for(var i=0;i<e.childNodes.length;i++){var c=e.childNodes[i];if(c.nodeType==3&&c.textContent.trim())own=true}
   if(own){var f=Math.round(parseFloat(cs.fontSize)*2);out.fonts[f]=(out.fonts[f]||0)+1;if(f<out.minFont)out.minFont=f;}
   ['Top','Right','Bottom','Left'].forEach(function(s){var w=parseFloat(cs['border'+s+'Width']);if(w>0&&Math.abs(w-0.5)>0.01)out.badBorder++;});
   var bl=parseFloat(cs.borderLeftWidth),br=parseFloat(cs.borderRightWidth),bt=parseFloat(cs.borderTopWidth),bb=parseFloat(cs.borderBottomWidth);
   if(bl>0&&br==0&&bt==0&&bb==0)out.leftBar++;
   var m=cs.backgroundColor.match(/rgba?\\(([^)]+)\\)/);
   if(m){var p=m[1].split(',').map(parseFloat);var a=p.length>3?p[3]:1;if(a>=0.99&&p[1]>p[0]+30&&p[2]>p[0]+30)out.tealSolid++;}
   out.n++;
  });
 });
 document.body.setAttribute('data-chk',JSON.stringify(out));
});
</script>'''


def page(title, meta, body, extra_js=''):
    return ('<!doctype html><meta charset=utf-8><title>%s</title><style>%s</style><body><div class=hdr>%s</div><div class=sub>%s</div>%s%s%s</body>'
            % (title, CSS, title, meta, body, CHK_JS, extra_js))


def shot(html, name):
    p = os.path.join(OUT, name + '.html')
    io.open(p, 'w', encoding='utf-8').write(html)
    png = os.path.join(OUT, name + '.png')
    for k in range(4):
        ud = tempfile.mkdtemp(prefix='w112_')
        r0 = subprocess.run(['perl', '-e', 'alarm 120; exec @ARGV', CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--user-data-dir=' + ud,
                             '--force-device-scale-factor=2', '--window-size=1700,3000', '--virtual-time-budget=2000', '--screenshot=' + png, 'file://' + p],
                            capture_output=True, timeout=150)
        if r0.returncode == 0 and os.path.exists(png):
            break
    im = Image.open(png).convert('RGB')
    box = ImageChops.difference(im, Image.new('RGB', im.size, BG)).getbbox()
    im.crop((0, 0, min(im.size[0], box[2] + 56), min(im.size[1], box[3] + 56))).save(png)
    r = subprocess.run(['perl', '-e', 'alarm 120; exec @ARGV', CH, '--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + tempfile.mkdtemp(prefix='w112_'),
                        '--virtual-time-budget=2000', '--dump-dom', '--window-size=1700,3000', 'file://' + p], capture_output=True, timeout=150)
    m = re.search(rb'data-chk="([^"]*)"', r.stdout)
    return m.group(1).decode('utf-8').replace('&quot;', '"') if m else 'n/a'


# ───────── 片段 ─────────
def sysbar():
    return '<div class=sys><span>18:27</span><span><i></i></span></div>'


def capsule():
    return '<div class=capph><u></u><s></s><u></u></div>'


def tabbar_a(tabs, sel, badge=None, ai=False, **kw):
    """改后底栏：图标、颜色、选中药丸照改前实机；只改徽标（红色染色玻璃）和文字 24rpx。"""
    return tabbar_b(tabs, sel, badge, ai)


def tabbar_b(tabs, sel, badge=None, ai=True, mine=None):
    n = len(tabs)
    its = ''
    for i, (ic, tx) in enumerate(tabs):
        b = '<span class=bdot>%s</span>' % badge[i] if badge and i in badge else ''
        its += '<div class=it><div class=icw><img src="%s/%s-%s.png">%s</div><span class="tx %s">%s</span></div>' % (ICONS, ic, 'd' if i == sel else 'm', b, 'on' if i == sel else '', tx)
    pill = '<div class=pillg style="left:%.4f%%;width:%.4f%%;margin:0 %s"></div>' % (sel * 100.0 / n, 100.0 / n, U('0r'))
    # pillg 要四边缩 8rpx：外层容器 absolute，内部留边
    pill = '<div style="position:absolute;top:0;bottom:0;left:%.4f%%;width:%.4f%%"><div class=pillg style="left:%s;right:%s"></div></div>' % (sel * 100.0 / n, 100.0 / n, U('8r'), U('8r'))
    aib = '<div class=aib><div class=well></div><div class=tag2>问AI</div></div>' if ai else ''
    return '%s<div class="bar %s">%s%s</div>' % (aib, 'withai' if ai else '', pill, its)


def initials(chs):
    return '<div class=nm>%s</div>' % ''.join('<span>%s</span>' % c for c in chs)


def cell_a(chs, label, val, warn=False):
    return '<div class=nc>%s<div class=nl>%s</div><div class="nv %s">%s</div></div>' % (initials(chs) if chs else '', label, 'wn' if warn else '', val)


TABS_BOSS = [('approve', '审批'), ('board', '看板'), ('list', '流水'), ('mine', '我的')]
TABS_SALES = [('board', '看板'), ('plan', '计划'), ('list', '流水'), ('mine', '我的')]
TABS_SALES_B = [('board', '看板'), ('plan', '计划'), ('list', '流水'), ('mine', '我的')]
TABS_BOSS_B = TABS_BOSS

DONE = [  # 客户, 吨, 单号, 通过?, 提交时间
    ('山西翔恒商贸有限公司', 36.479, 'SJTH-202610-017', True, '10-24 14:02', '杨晓锋'),
    ('晋中保供项目部', 31.205, 'SJTH-202610-021', True, '10-24 11:36', '王建伟'),
    ('太原华鑫物资有限公司', 28.640, 'SJTH-202610-019', False, '10-23 17:20', '杨晓锋'),
    ('临汾建工集团', 40.020, 'SJTH-202610-016', True, '10-23 09:48', '赵启明'),
    ('大同晋能工贸有限公司', 24.318, 'SJTH-202610-015', True, '10-22 16:05', '王建伟'),
    ('运城宏达钢材商行', 33.760, 'SJTH-202610-014', True, '10-22 10:12', '杨晓锋'),
    ('吕梁聚丰物流有限公司', 18.905, 'SJTH-202610-013', True, '10-21 15:30', '赵启明'),
    ('忻州诚信建材', 26.480, 'SJTH-202610-012', True, '10-21 09:15', '王建伟'),
    ('阳泉鑫源商贸', 21.730, 'SJTH-202610-011', True, '10-20 14:44', '杨晓锋'),
]


def done_rows_a(n, fade_ids=False):
    h = ''
    for c, w, code, ok, t, by in DONE[:n]:
        h += ('<div class=lr><i class="rd %s"></i><div class=lx><div class=l1><span class=lt>%s</span><span class=lm>%.3f<i>吨</i></span></div>'
              '<div class="l2 fx"><span class=l2t>%s %s %s</span><span class="p2 %s">%s</span></div></div></div>') % ('dg' if ok else 'dr', c, w, code, by, t, '' if ok else 'bad', '已通过' if ok else '已驳回')
    return h


def done_rows_b(n):
    h = ''
    for c, w, code, ok, t, by in DONE[:n]:
        h += ('<div class=prow><div class=pl><div class=pname><span class="dot %s"></span>%s</div><div class=pmeta>%s · %s 提交 %s</div></div>'
              '<div class=pr><div class=pw>%.3f<span class=pu>吨</span></div></div></div>') % ('dg' if ok else 'dr', code, c, by, t, w)
    return h


# ───────── P1 领导审批页首屏 ─────────
def leader_after(rows=None, g_ids=False):
    i = (lambda k: ' id=%s' % k) if g_ids else (lambda k: '')
    done = rows is not None
    top = ('<div class=mist></div>' + sysbar() + '<div class=nav>' + capsule() + '</div>')
    pg = ('<div class=pg>'
          '<div class=gr style="margin-top:%s"%s>晚上好，杨总。</div>' % (U('48r'), i('g-gr')) +
          '<div class=tt%s>今天要处理</div>' % i('g-tt') +
          '<div class=ng%s>%s%s%s%s</div>' % (i('g-ng'), cell_a(None, '待批（张）', '3'), cell_a(None, '异常（张）', '1', True),
                                              cell_a(None, '正常（张）', '2'), cell_a(None, '撤回申请（张）', '1')))
    if not done:
        pg += ('<div class=rowx><div class=ra><div class=rb>晋中保供项目部 计划待批</div><div class=rs>杨晓锋 提交</div></div><span class=tag>待批</span></div>')
    pg += ('<div class=sg5%s><div class="%s">待我办<b>3</b></div><div class="%s">已完成<b>12</b></div></div>' % (i('g-seg'), '' if done else 'on', 'on' if done else ''))
    if done:
        pg += '<div class=sh%s><span>已完成</span><span>12</span><span class=chv>%s</span></div>%s' % (i('g-sh'), svg('chev', 14, 'currentColor', 1.5), rows)
    else:
        pg += ('<div class=sh%s><span>异常单</span><span>1 张</span></div>'
               '<div class=frz><div class=band><div class=code>SJTH-202610-021</div><div class=cust>晋中保供项目部</div>'
               '<div class=kv><div><div class=l>合计（吨）</div><div class=n>31.205</div></div><div><div class=l>金额（元）</div><div class=n>113,452.00</div></div></div></div></div>') % i('g-sh')
    pg += '</div>'
    return top, pg


def phone_leader_before(mode='top'):
    seg = ('<div class=seg5><div class=in><div class="sg on">待我办<span class=sn>3</span></div><div class=sg>已完成<span class=sn>12</span></div></div></div>')
    if mode == 'top':
        tc = ('<div class=tc><div class=tct>今天要处理</div><div class=tcg>'
              '<div class=tcc><div class=tcl>待批（张）</div><div class=tcn>3</div></div>'
              '<div class=tcc><div class=tcl>异常（张）</div><div class=tcn>1</div></div>'
              '<div class=tcc><div class=tcl>撤回申请（张）</div><div class=tcn>1</div></div></div>'
              '<div class=tcr><div class=tcra><div class=tcrb>晋中保供项目部 计划待批</div><div class=tcrs>杨晓锋 提交</div></div><span class=tcp>待批</span></div></div>')
        body = (tc + '<div class=abn-g><div class=nmc><span class=nmk>待批（张）</span><span class=nmv>3</span></div><div class=nmc><span class=nmk>异常（张）</span><span class="nmv ve">1</span></div><div class=nmc><span class=nmk>正常（张）</span><span class=nmv>2</span></div></div>'
                '<div class=abn-lb><span>异常单</span><span>1 张</span></div>'
                '<div class=frz2><div class=code>SJTH-202610-021</div><div class=cust>晋中保供项目部</div><div class=kv><div><div class=l>合计（吨）</div><div class=n>31.205</div></div><div><div class=l>金额（元）</div><div class=n>113,452.00</div></div></div></div>')
        return '<div class="ph b">%s%s<div class=bpg style="top:%s">%s</div>%s</div>' % (sysbar(), seg, U('(148px'.replace('(', '').replace('px', 'r') if False else '0r'), body, tabbar_b(TABS_BOSS_B, 0, {0: '3'}, ai=False)) if False else \
            '<div class="ph b">%s%s<div class=bpg style="top:148px">%s</div>%s</div>' % (sysbar(), seg, body, tabbar_b(TABS_BOSS_B, 0, {0: '3'}, ai=False))
    # done：滚到列表
    body = '<div class=card><div class=sec>已完成 12 ﹀</div>%s</div>' % done_rows_b(8)
    return '<div class="ph b">%s%s<div class=bpg style="top:148px">%s</div>%s</div>' % (sysbar(), seg.replace('sg on">待我办', 'sg">待我办').replace('<div class=sg>已完成', '<div class="sg on">已完成'), body, tabbar_b(TABS_BOSS_B, 0, {0: '3'}, ai=False))


def build_P1():
    b = phone_leader_before('top')
    top, pg = leader_after(rows=None)
    a = '<div class="ph a">%s%s<div class=fb></div>%s</div>' % (top, pg, tabbar_a(TABS_BOSS, 0, {0: '3'}))
    side = ('<div class=side><b>改动点</b>问112-01、02、11：问候句只说人；三个数落在数格，标签在上、数字在下、列首对齐。'
            '<b>提交人</b>数格只留四格，标签在上、数字在下；提交人见待批行。'
            '<b>顶区</b>无头像圆钮，右上留给微信胶囊；背景与改前同一份。'
            '<b>分段</b>待我办／已完成放到数格下方，功能不动。'
            '<b>冻结</b>待办卡为 C1 定稿卡，照原样只露封面带。</div>')
    body = '<div class=pair><div><div class=fcap>改前（实机还原）</div>%s</div><div><div class=fcap>改后</div>%s</div>%s</div>' % (b, a, side)
    return page('问112-P1 领导审批页首屏', '依据：问112-01／02／11 与问112-R1；改前｜改后；示例数', body)


# ───────── P7 红圈总图 ─────────
P7_JS = '''<script>
window.addEventListener('load',function(){
 var w=document.querySelector('.w'),wr=w.getBoundingClientRect(),ph=document.querySelector('.w .ph').getBoundingClientRect();
 function R(id){return document.getElementById(id).getBoundingClientRect()}
 function el(c,x,y,wd,h,t){var d=document.createElement('div');d.className=c;d.style.left=x+'px';d.style.top=y+'px';if(wd!=null)d.style.width=wd+'px';if(h!=null)d.style.height=h+'px';if(t)d.textContent=t;w.appendChild(d);return d}
 var bx=ph.right-wr.left+12;
 function gap(a,b,txt,k){var ya=(k&&k[0]==='b'?R(a).bottom:R(a).bottom),yb=R(b).top;
  var y1=ya-wr.top,y2=yb-wr.top;el('bk',bx,y1,6,y2-y1);var l=el('ann',bx+12,(y1+y2)/2-8,null,null,txt+' '+Math.round((yb-ya)*2)+'rpx');}
 gap('g-nav','g-gr','导航行到问候');
 gap('g-gr','g-tt','问候到小标题');
 gap('g-ng','g-seg','数格到分段');
 gap('g-seg','g-sh','分段到分区标题');
 gap('g-sh','g-r1','分区标题到首行');
 gap('g-r1','g-r2','行与行');
 var ax=R('g-gr').left-wr.left, bxx=R('g-lx').left-wr.left, cx=R('g-lm').right-wr.left;
 [[ax,'A 页边线 32rpx'],[bxx,'B 文字线 60rpx'],[cx,'C 右边线 32rpx']].forEach(function(p,i){
  el('vg',p[0],[38,16,38][i],0,[46,68,46][i]);el('vg',p[0],ph.bottom-wr.top+4,0,28);
  var t=el('ann',p[0]-(i==2?90:0)+(i==1?6:0),[18,-2,18][i],null,null,p[1]);
 });
});
</script>'''


def build_P7():
    rows = done_rows_a(6)
    rows = rows.replace('<div class=lr><div class=li>', '<div class=lr id=g-r1><div class=li>', 1)
    rows = rows.replace('<div class=lr><div class=li>', '<div class=lr id=g-r2><div class=li>', 1)
    rows = rows.replace('<div class=lx>', '<div class=lx id=g-lx>', 1).replace('<span class=lm>', '<span class=lm id=g-lm>', 1)
    top, pg = leader_after(rows=rows, g_ids=True)
    top = top.replace('<div class=nav>', '<div class=nav id=g-nav>', 1)
    ph = '<div class="ph a">%s%s<div class=fb></div>%s</div>' % (top, pg, tabbar_a(TABS_BOSS, 0, {0: '3'}))
    sp = ('<div class=sp><h3>红圈三处合成一屏</h3>'
          'R1 顶区：问候、数格。R2 列表竖带：无卡无线，靠对齐分隔。R3 底栏：悬浮胶囊（与改前同一份），内容从底下渐隐。'
          '<h3>三条对齐线</h3>'
          'A 页边线 32rpx：问候、数格首列、分段、分区标题、行首圆点同一条。<br>B 文字线 60rpx：行标题与摘要同一条。<br>C 右边线 32rpx：吨数右对齐。'
          '<h3>字号层级（4＋1 档，字重两级，色阶两级）</h3>'
          '<div class=sz><i>56rpx 展示数字</i><span style="font-size:28px;font-weight:500">3.250</span></div>'
          '<div class=sz><i>40rpx 问候</i><span style="font-size:20px;font-weight:500">晚上好，杨总。</span></div>'
          '<div class=sz><i>32rpx 行标题</i><span style="font-size:16px;font-weight:500">山西翔恒商贸有限公司</span></div>'
          '<div class=sz><i>28rpx 摘要、按钮</i><span style="font-size:14px;color:#63635e">SJTH-202610-017</span></div>'
          '<div class=sz><i>24rpx 标签、时间、底栏</i><span style="font-size:12px;color:#63635e">待批（张）</span></div>'
          '<h3>留白节奏</h3>左侧括号标出各段间距：问候到小标题 48rpx，分段到分区标题 80rpx，分区标题到首行 32rpx，行距 48rpx。松、松、紧，全部是 8 的倍数。'
          '<h3>问113 同帧体现</h3>线全是 0.5px；灰阶取 Radix sand；青瓷只在选中分段与选中药丸里做染色玻璃；底栏、徽标、背景色照改前；'
          '圆角同心（底栏 58 内药丸 50）；无中点符号。'
          '<h3>取舍</h3>本图取「已完成」分段为样：待我办里是 C1 定稿卡，不改成裸行。推荐行本图省略，见 P1。</div>')
    body = '<div class=pair><div class=w>%s</div>%s</div>' % (ph, sp)
    return page('问112-P7 红圈重点总图', '领导审批页（已完成分段）为样；R1 顶区＋R2 列表竖带＋R3 底栏同屏；标注全部在屏幕外；示例数', body, P7_JS)


# ───────── P2 通知页 ─────────
NOTI = [  # 图标, 标题, 摘要, 状态(待响应), 时间, 未读
    ('doc', '计划待你批', '晋中保供项目部 提交 SJ-202610-021', '待响应', '18:02', True),
    ('truck', '提货单已出库', '晋MF4286 实发 36.479 吨', '', '16:40', True),
    ('box', '到货待核实', 'R-202610-004 到货 62.150 吨', '待响应', '10月24日', True),
    ('ai', 'AI 建议', '山西翔恒商贸有限公司 本周成交价低于指导价', '', '10月24日', False),
    ('undo', '撤回申请已同意', 'SJ-202610-018 已作废', '', '10月23日', False),
    ('bell', '系统通知', '账号权限已更新', '', '10月22日', False),
    ('doc', '计划已通过', 'SJ-202610-016 临汾建工集团', '', '10月21日', False),
]


def build_P2():
    nb = ''
    for ic, t, s, st, tm, un in NOTI:
        right = ('<div class=sgx>%s<div class=tm>%s</div></div>' % ('<span class="pill">%s</span>' % st if st else '', tm))
        nb += '<div class="nr %s"><div class="dt %s"></div><div class=a2><div class=t1>%s</div><div class=t2>%s</div></div>%s</div>' % ('un' if un else 'rd', 'u' if un else '', t, s, right)
    b = ('<div class="ph b">%s<div class=navt>通知</div><div style="position:absolute;right:7px;top:50px;z-index:4">%s</div><div class=bpg style="top:96px">'
         '<div class="glass sum"><div class=ce><div class=l>未读</div><div class=n>3</div></div><div class=ce><div class=l>待办</div><div class=n>2</div></div></div>'
         '<div class=nseg><div class=on>全部</div><div>未读</div></div><div class="glass lst">%s</div></div></div>') % (sysbar(), capsule(), nb)
    ra = ''
    first = True
    for idx, (ic, t, s, st, tm, un) in enumerate(NOTI):
        if idx == 0:
            ra += '<div class=sh><span>今天</span><span>2</span></div>'
        if idx == 2:
            ra += '<div class=sh><span>更早</span><span>5</span></div>'
        stx = ('<span class="p2 st">%s</span>' % st) if st else ''
        ra += ('<div class=lr><div class=li>%s%s</div><div class=lx><div class=l1><span class=lt>%s</span><span class=lq>%s</span></div>'
               '<div class=l2><span>%s</span>%s</div></div></div>') % (svg(ic, 20, '#63635e'), '<span class=un></span>' if un else '', t, tm, s, stx)
    a = ('<div class="ph a">%s<div class=mist></div><div class=navt>通知</div><div style="position:absolute;right:7px;top:50px;z-index:4">%s</div><div class=pg>'
         '<div class=ng style="margin-top:%s">%s%s</div><div class=sg5><div class=on>全部</div><div>未读</div></div>%s</div><div class=fb></div></div>') % (
        sysbar(), capsule(), U('16r'), cell_a(None, '未读（条）', '3'), cell_a(None, '待办（条）', '2'), ra)
    side = ('<div class=side><b>改动点</b>问112-03a、08、09：去掉整块玻璃壳和分隔线，行直接长在雾面底上。'
            '<b>行结构</b>左 72rpx 方形线稿图标，未读红点移到图标右上；标题和短时间同一行，摘要一行截断，状态字挪到摘要末尾。'
            '<b>对齐线</b>图标列 32rpx，文字列 120rpx，时间右对齐 32rpx。'
            '<b>时间</b>今天写时分，其余写月日，不带秒。'
            '<b>分区</b>统一分区标题带计数。</div>')
    body = '<div class=pair><div><div class=fcap>改前（实机还原）</div>%s</div><div><div class=fcap>改后</div>%s</div>%s</div>' % (b, a, side)
    return page('问112-P2 通知页裸行列表', '依据：问112-03a／08／09；改前｜改后；示例数', body)


# ───────── P3 业务经理计划页 ─────────
def build_P3():
    def pa(lite=False):
        h = '<div class="ph a%s">' % (' lite' if lite else '')
        h += sysbar() + '<div class=nav>' + capsule() + '</div>'
        h += '<div class=pg><div class=gr style="margin-top:%s">下午好，王经理。</div>' % U('48r')
        h += '<div class=ng>%s%s%s</div>' % (cell_a(None, '待认领（张）', '2'), cell_a(None, '待报价（张）', '1'), cell_a(None, '待回款（笔）', '3'))
        h += '<div class=aie><div class=ai></div>山晋智能体建议<span class=ar>›</span></div>'
        h += '<div class=sh style="margin-top:%s"><span>计划池</span><span>2</span></div>' % U('48r')
        h += ('<div class=cd><div class=c1><span class=cn>山西翔恒商贸有限公司</span><span class=ntag>先款后货</span><span class=ct>18:02</span></div><div class=c2>SJ-202610-023</div>'
              '<div class=cg><div class=nc><div class=nl>吨数（吨）</div><div class=nv>36.479</div></div><div class=nc><div class=nl>明细（行）</div><div class=nv>4</div></div></div>'
              '<div class=ca><span class=cgo>看详情 ›</span><span class=cbtn>确认报领导</span></div></div>')
        h += '<div class=sh style="margin-top:%s"><span>我的计划</span><span>3</span></div>' % U('48r')
        h += ('<div class=cd><div class=c1><span class=cn>晋中保供项目部</span><span class=ntag>先款后货</span><span class=ct>10月24日</span></div><div class=c2>SJ-202610-021</div></div>')
        h += '</div><div class=bent>＋ 录入计划</div><div class=fb></div>' + tabbar_a(TABS_SALES, 1, {3: '3'}, ai=True)
        return h + '</div>'

    # 改前
    def pb():
        h = '<div class="ph b">' + sysbar() + '<div class=navt>计划</div><div style="position:absolute;right:7px;top:50px;z-index:4">%s</div>' % capsule()
        h += '<div class=bpg style="top:96px"><div class=aie><div class=ai></div>山晋智能体建议<span class=ar>›</span></div><div style="height:%s"></div>' % U('16r')
        h += ('<div class=tc><div class=tct>今天要处理</div><div class=tcg><div class=tcc><div class=tcl>待认领（张）</div><div class=tcn>2</div></div>'
              '<div class=tcc><div class=tcl>待报价（张）</div><div class=tcn>1</div></div><div class=tcc><div class=tcl>待回款（笔）</div><div class=tcn>3</div></div></div></div>')
        h += '<div class=sec-hd>计划池<span class=live-n>2</span></div>'
        h += ('<div class=card cd2><div class=ctop><span class=cname>山西翔恒商贸有限公司</span><span class=ctag>先款后货</span><span class=ctime>18:02</span></div>'
              '<div class=pool><span class=pc>SJ-202610-023</span><span class=pst>吨数<span class=pv>36.479 吨</span></span></div>'
              '<div class=c1act><span class=c1go>看详情 ›</span><span class=btn-claim>确认报领导</span></div></div>')
        h += '<div class=sec-hd style="margin-top:%s">我的计划<span class=live-n>3</span></div>' % U('16r')
        h += '<div class=card cd2><div class=ctop><span class=cname>晋中保供项目部</span><span class=ctag>先款后货</span><span class=ctime>10月24日</span></div></div>'
        h += '</div><div class=bentry>＋ 录入计划</div>' + tabbar_b(TABS_SALES_B, 1, {3: '3'}, ai=True) + '</div>'
        return h.replace('class=card cd2', 'class="card cd2"')

    side = ('<div class=side><b>改动点</b>问112-04、05、11：背景与卡片底色照改前。'
            '分区标题统一为 24rpx 中灰标题加同色计数，替掉红色计数胶囊。'
            '<b>首屏</b>问候句加数格，间距 48、80、32rpx。'
            '<b>降级帧</b>右侧第三格为减弱透明度：去掉模糊，颜色与结构不变。'
            '<b>保留项</b>智能体建议入口、先款后货标签、录入计划钮、问AI圆钮都在，位置重排。'
            '<b>前提</b>计划页现为系统导航，改后需改为自定义导航，与审批页一致。</div>')
    body = ('<div class=pair><div><div class=fcap>改前（实机还原）</div>%s</div><div><div class=fcap>改后</div>%s</div>'
            '<div><div class=fcap>改后降级帧（.lite）</div>%s</div>%s</div>') % (pb(), pa(), pa(lite=True), side)
    return page('问112-P3 业务经理计划页', '依据：问112-04／05／11；改前｜改后｜降级帧；示例数', body)


# ───────── P4 审批页已完成裸行 ─────────
def build_P4():
    seg_b = ('<div class=seg5><div class=in><div class=sg>待我办<span class=sn>3</span></div><div class="sg on">已完成<span class=sn>12</span></div></div></div>')
    bb = '<div class=card><div class=sec>已完成 12 ﹀</div>%s</div>' % done_rows_b(9)
    b = '<div class="ph b">%s%s<div class=bpg style="top:148px">%s</div>%s</div>' % (sysbar(), seg_b, bb, tabbar_b(TABS_BOSS_B, 0, {0: '3'}, ai=False))
    a = ('<div class="ph a">%s<div class=nav style="top:44px">%s</div>'
         '<div class=pg style="top:96px"><div class=sg5 style="margin-top:0"><div>待我办<b>3</b></div><div class=on>已完成<b>12</b></div></div>'
         '<div class=sh><span>已完成</span><span>12</span><span class=chv>%s</span></div>%s</div><div class=fb></div>%s</div>') % (sysbar(), capsule(), svg('chev', 14, 'currentColor', 1.5), done_rows_a(8), tabbar_a(TABS_BOSS, 0, {0: '3'}))
    side = ('<div class=side><b>改动点</b>问112-03c、08：「已完成」分段只读列表，去掉外卡和折叠条，行直接铺在底上；保留折叠箭头与行首绿点、红点。'
            '<b>行结构</b>第一行客户名与吨数，第二行单号、提交人、提交时间与结论；通过与驳回用行首绿点、红点加结论字，驳回结论为红字。'
            '<b>对齐线</b>圆点 32rpx、文字 60rpx、吨数右对齐 32rpx；行距 48rpx。'
            '<b>呈现</b>画面为列表已滚到分段吸顶后的状态。'
            '<b>不动</b>待我办分段的 C1 审批卡为定稿卡，不改成裸行。</div>')
    body = '<div class=pair><div><div class=fcap>改前（实机还原）</div>%s</div><div><div class=fcap>改后</div>%s</div>%s</div>' % (b, a, side)
    return page('问112-P4 审批页已完成裸行', '依据：问112-03c／08；改前｜改后；示例数', body)


# ───────── P5 库管 planexport ─────────
def build_P5():
    aie_b = '<div class=aie><div class=ai></div>山晋智能体建议<span class=ar>›</span></div>'
    tcb = ('<div class=tc style="margin-top:%s"><div class=tcs><div class="tcsi on">提货</div><div class=tcsi>入库</div></div><div class=tcg>'
           '<div class=tcc><div class=tcl>待导出（张）</div><div class=tcn>3</div></div><div class=tcc><div class=tcl>待出库（车）</div><div class=tcn>2</div></div>'
           '<div class=tcc><div class=tcl>待补单据（张）</div><div class=tcn>1</div></div></div>'
           '<div class=tcr><div class=tcra><div class=tcrb>晋MF4286 待导出提货单</div><div class=tcrs>山西翔恒商贸有限公司</div></div><span class=tcp>待导出</span></div></div>') % U('16r')
    b = ('<div class="ph b">%s<div style="position:absolute;right:7px;top:50px;z-index:4">%s</div><div class=bpg style="top:96px">%s%s</div>%s</div>'
         % (sysbar(), capsule(), aie_b, tcb, tabbar_b([('board', '看板'), ('inout', '出入库'), ('list', '流水'), ('mine', '我的')], 1, None, ai=False)))
    aie_a = '<div class=aie><div class=ai></div>山晋智能体建议<span class=ar>›</span></div>'
    pnl = ('<div class=pnl style="margin-top:%s"><div class=gr>上午好，李国强。</div>'
           '<div class=sg5><div class=on>提货</div><div>入库</div></div>'
           '<div class=ng>%s%s%s</div>'
           '<div class=rowx><div class=ra><div class=rb>晋MF4286 待导出提货单</div><div class=rs>山西翔恒商贸有限公司</div></div><span class=tag>待导出</span></div></div>') % (
        U('32r'), cell_a(None, '待导出（张）', '3'), cell_a(None, '待出库（车）', '2'), cell_a(None, '待补单据（张）', '1'))
    a = ('<div class="ph a">%s<div class=nav>%s</div><div class=pg>%s%s</div><div class=fb></div>%s</div>'
         % (sysbar(), capsule(), aie_a, pnl, tabbar_a([('board', '看板'), ('inout', '出入库'), ('list', '流水'), ('mine', '我的')], 1)))
    side = ('<div class=side><b>改动点</b>问112-01 在带分段的今日卡上的样子：问候句放进卡内最上，分段在其下，再接数格与推荐行。'
            '<b>称呼</b>库管用全名，不加称谓。'
            '<b>面板</b>今日卡保留为一块中性玻璃面板（承载分段），圆角 32rpx，分段在内按同心收成 16rpx，选中块 8rpx。'
            '<b>其余</b>智能体建议入口行原样保留。数字位置与标签在上数字在下的顺序同审批页。'
            '<b>前提</b>出入库页现为系统导航，改后需改为自定义导航，与审批页一致。</div>')
    body = '<div class=pair><div><div class=fcap>改前（实机还原）</div>%s</div><div><div class=fcap>改后</div>%s</div>%s</div>' % (b, a, side)
    return page('问112-P5 库管出入库首屏问候句', '依据：问112-01 分段在卡内的变体；改前｜改后；示例数', body)


# ───────── P6 底栏徽标玻璃化＋右下主动作圆钮 ─────────
def build_P6():
    def cards(after):
        c = ''
        for n, t, code in [('山西翔恒商贸有限公司', '18:02', 'SJ-202610-023'), ('晋中保供项目部', '10月24日', 'SJ-202610-021'), ('太原华鑫物资有限公司', '10月23日', 'SJ-202610-019')]:
            if after:
                c += '<div class=cd><div class=c1><span class=cn>%s</span><span class=ntag>先款后货</span><span class=ct>%s</span></div><div class=c2>%s</div></div>' % (n, t, code)
            else:
                c += '<div class="card cd2"><div class=ctop><span class=cname>%s</span><span class=ctag>先款后货</span><span class=ctime>%s</span></div><div class=pool><span class=pc>%s</span></div></div>' % (n, t, code)
        return c

    b = ('<div class="ph b short">%s<div class=bpg style="top:44px;padding-top:16px">%s</div><div class=bentry style="bottom:calc(180r + 34px)">＋ 录入计划</div>%s</div>'
         % (sysbar(), cards(False), tabbar_b(TABS_SALES_B, 1, {3: '3'}, ai=True)))
    a = ('<div class="ph a short">' + sysbar() + '<div class=pg style="top:44px;padding-top:16px">' + cards(True) + '</div><div class=fb></div>'
         + tabbar_a(TABS_SALES, 1, {3: '3'}, ai=True)
         + '<div class=act style="bottom:calc(20px + 34px + 58px + 12px)">录入计划</div></div>')
    side = ('<div class=side><b>改动点</b>问112-07：只新增右下主动作圆钮；底栏（图标、22rpx 文字、实心红圆角标、药丸、玻璃条）与改前同一份，不改。'
            '<b>右下主动作</b>计划页底部通栏「录入计划」升级为 116rpx 圆钮，悬在底栏右上方，与左下「问AI」圆左右对称；圆钮为青瓷染色玻璃，文字「录入计划」。底栏宽度不变。'
            '<b>对齐</b>圆钮右缘与底栏右缘同线，需与底部渐进模糊遮罩上沿对齐，不盖可操作元素。'
            '<b>保留项</b>每行先款后货标签、问AI圆钮、底栏四页签与徽标都在。</div>')
    body = ('<div class=pair><div><div class=fcap>改前（实机还原）</div>%s</div><div><div class=fcap>改后（圆钮悬于底栏右上方）</div>%s</div>%s</div>') % (b, a, side)
    return page('问112-P6 右下圆钮（底栏照改前）', '依据：问112-07、R2；改前｜改后；示例数', body)


def main():
    res = {}
    for key, fn in [('问112-P7-红圈重点总图', build_P7), ('问112-P1-领导审批页首屏', build_P1), ('问112-P2-通知页裸行', build_P2),
                    ('问112-P3-业务经理计划页', build_P3), ('问112-P4-审批已完成裸行', build_P4), ('问112-P5-库管出入库问候句', build_P5),
                    ('问112-P6-底栏徽标与右下圆钮', build_P6)]:
        res[key] = shot(fn(), key)
        print(key, res[key])
    io.open(os.path.join(SRC, 'selfcheck.json'), 'w', encoding='utf-8').write(__import__('json').dumps(res, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
