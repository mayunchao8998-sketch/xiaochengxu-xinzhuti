# -*- coding: utf-8 -*-
import io, os, subprocess
OUT = os.path.abspath('..')
CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
CSS = u'''
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,"PingFang SC","Helvetica Neue",sans-serif;background:#fff;color:#25272A;-webkit-font-smoothing:antialiased}
.sheet{padding:48px 48px 48px;display:flex;gap:72px;background:#fff;width:max-content}
.col .no{font-size:28px;font-weight:600;color:#25272A;height:56px;line-height:56px;letter-spacing:1px}
.ph{position:relative;width:750px;height:1624px;overflow:hidden;border-radius:72px;
 background:
  radial-gradient(70% 30% at 100% 52%,rgba(236,206,186,.62),rgba(236,206,186,0) 70%),
  radial-gradient(80% 26% at 0% 3%,rgba(196,208,230,.72),rgba(196,208,230,0) 70%),
  radial-gradient(60% 24% at 100% 3%,rgba(226,230,238,.9),rgba(226,230,238,0) 70%),
  radial-gradient(70% 22% at 0% 96%,rgba(205,224,214,.55),rgba(205,224,214,0) 70%),
  linear-gradient(180deg,#E3E6EC 0%,#E9E7E6 36%,#E8E2DC 60%,#E4E3E3 100%);
 box-shadow:0 0 0 2px rgba(40,44,52,.14)}
.ph.lite{background:#EEEDEB}
.sb{position:absolute;left:0;right:0;top:0;height:100px;padding:52px 64px 0 86px;display:flex;justify-content:space-between;font-size:30px;font-weight:600}
.sb .r{display:flex;align-items:center;gap:14px}
.sig{display:flex;align-items:flex-end;gap:4px;height:22px}.sig i{width:6px;background:#25272A;border-radius:2px}
.bat{width:58px;height:30px;border-radius:10px;background:#25272A;color:#fff;font-size:22px;text-align:center;line-height:30px}
.nav{position:absolute;left:0;right:0;top:100px;height:72px}
.nav .bk{position:absolute;left:36px;top:18px;width:20px;height:36px}
.orb{position:absolute;left:118px;top:8px;width:56px;height:56px;border-radius:50%;background:radial-gradient(circle at 30% 26%,#fff 0 6%,rgba(255,255,255,0) 34%),conic-gradient(from 20deg,#AFC0E6,#E6D3B4,#B7D6C4,#CDBDE8,#F0C9CF,#AFC0E6);box-shadow:inset -4px -6px 12px rgba(70,74,110,.26),inset 3px 4px 8px rgba(255,255,255,.85),0 4px 16px rgba(110,120,170,.34)}
.seg{position:absolute;left:190px;top:0;width:350px;height:72px;border-radius:36px;display:flex;align-items:center;padding:0 6px;font-size:28px;color:#4A4F55}
.seg span{flex:1;text-align:center}
.seg b{flex:none;width:112px;height:60px;line-height:60px;border-radius:30px;text-align:center;color:#1F5A5C;font-weight:600}
.cap{position:absolute;right:12px;top:4px;width:146px;height:64px;border-radius:32px;background:rgba(255,255,255,.88);display:flex;align-items:center;justify-content:space-around;font-size:30px;font-weight:700}
.tools{position:absolute;left:32px;right:32px;top:190px;height:72px;display:flex;justify-content:space-between;align-items:center}
.glassp{background:linear-gradient(180deg,rgba(255,255,255,.82),rgba(255,255,255,.52));box-shadow:inset 0 0 0 2px rgba(255,255,255,.7),0 0 0 1px rgba(60,50,40,.08),0 6px 18px rgba(60,50,40,.08);-webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px)}
.teal{color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.34),rgba(66,146,150,.17) 52%,rgba(255,255,255,.40));box-shadow:inset 0 2px 0 rgba(255,255,255,.7),inset 0 0 0 2px rgba(255,255,255,.32),0 6px 18px rgba(66,146,150,.14);-webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px)}
.tb{height:72px;border-radius:36px;padding:0 28px;display:flex;align-items:center;justify-content:center;font-size:28px;color:#3C4046}
.tb.c{width:72px;padding:0}
.lite .glassp,.lite .teal{-webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:inset 0 0 0 2px rgba(60,50,40,.10)}
.lite .glassp{background:#FAFAF8}.lite .teal{background:#D3E5E3}
/* 消息流 */
.flow{position:absolute;left:32px;right:32px;top:296px}
.u{margin-left:auto;width:max-content;max-width:520px;height:88px;padding:0 40px;border-radius:44px 44px 12px 44px;display:flex;align-items:center;font-size:32px;margin-bottom:32px}
.usedr{display:flex;align-items:center;height:88px;font-size:28px;font-weight:600;color:#1F5A5C;margin-bottom:0}
.usedr i{display:block;width:14px;height:14px;border-right:3px solid #1F5A5C;border-bottom:3px solid #1F5A5C;transform:rotate(45deg);margin:-6px 0 0 16px}
.usedc{display:inline-flex;align-items:center;height:88px;padding:0 32px;border-radius:44px;font-size:28px;font-weight:600;margin-bottom:24px}
.usedc i{display:block;width:14px;height:14px;border-right:3px solid #1F5A5C;border-bottom:3px solid #1F5A5C;transform:rotate(45deg);margin:-6px 0 0 16px}
/* 无卡文字回答 */
.cl{font-size:34px;font-weight:600;line-height:1.5;color:#25272A;margin-bottom:16px;word-break:break-all}
.bp{font-size:30px;line-height:1.6;color:#25272A;margin-bottom:24px;word-break:break-all}
.bp b{font-weight:600}
.lk{font-size:28px;font-weight:600;color:#3E6FD8;margin-bottom:24px;height:48px;line-height:48px}
/* 玻璃卡（问111 材质，无品牌色底） */
.gl{position:relative;border-radius:32px;isolation:isolate;overflow:hidden;
 background:linear-gradient(180deg,rgba(255,255,255,.62) 0%,rgba(255,255,255,.44) 38%,rgba(255,255,255,.52) 100%);
 -webkit-backdrop-filter:blur(30px) saturate(1.9) brightness(1.04);backdrop-filter:blur(30px) saturate(1.9) brightness(1.04);
 box-shadow:0 -1px 0 rgba(255,255,255,.95) inset,0 1px 0 rgba(255,255,255,.55) inset,0 0 0 1px rgba(255,255,255,.38) inset,0 12px 32px rgba(40,44,52,.10)}
.gl::before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:0;padding:1.5px;background:linear-gradient(160deg,rgba(255,255,255,.95),rgba(255,255,255,.15) 30%,rgba(255,255,255,0) 55%,rgba(255,255,255,.5));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}
.gl::after{content:"";position:absolute;left:-10%;right:-10%;top:-40px;height:120px;pointer-events:none;z-index:0;background:radial-gradient(60% 100% at 30% 0%,rgba(255,255,255,.7),rgba(255,255,255,0) 70%)}
.gl>*{position:relative;z-index:1}
.lite .gl{background:rgba(252,251,249,.98);-webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:0 8px 24px rgba(40,44,52,.10)}
.lite .gl::before,.lite .gl::after{display:none}
/* 数格：标签在上、数字在下、列对齐 */
.nums{display:flex;margin-bottom:24px}
.nums .nc{flex:1;padding:24px 16px 24px 32px;border-left:1px solid rgba(60,66,72,.12)}
.nums .nc:first-child{border-left:0}
.nk{font-size:24px;color:#5F6368;line-height:32px}
.nv{font-size:40px;font-weight:600;line-height:56px;margin-top:8px;font-variant-numeric:tabular-nums;color:#25272A;white-space:nowrap}
.gl.pad{padding:0}
/* 动作行 */
.acts{display:flex;align-items:center;gap:8px;margin-top:8px;height:72px}
.pl{height:64px;padding:0 16px;border-radius:32px;font-size:24px;display:flex;align-items:center;white-space:nowrap;color:#4A4F55}
.pl.pg{width:72px;height:72px;padding:0;justify-content:center;border-radius:50%}
.gap{flex:1}
.mode{display:flex;align-items:center;gap:16px;margin-top:16px;height:72px}
.mt{font-size:28px;font-weight:600;color:#1F5A5C;height:64px;display:flex;align-items:center}
.ms{height:64px;padding:0 24px 0 20px;border-radius:32px;display:flex;align-items:center;gap:8px;font-size:26px;color:#1F5A5C;box-shadow:inset 0 0 0 1px rgba(31,90,92,.30)}
.lite .ms{box-shadow:inset 0 0 0 1px rgba(31,90,92,.38)}
/* 改前老样式 */
.old_cb{width:max-content;max-width:86%;padding:16px 32px;border-radius:32px 32px 32px 8px;font-size:32px;font-weight:600;line-height:1.45;background:linear-gradient(180deg,rgba(255,255,255,.86),rgba(255,255,255,.62));box-shadow:inset 0 2px 0 #fff,0 12px 30px rgba(60,66,72,.1);margin-bottom:16px}
.old_oc{padding:24px 32px;border-radius:32px;font-size:28px;line-height:1.7;background:linear-gradient(180deg,rgba(255,255,255,.82),rgba(255,255,255,.6));box-shadow:inset 0 2px 0 #fff,0 12px 30px rgba(60,66,72,.1);margin-bottom:24px}
.old_oc p+p{margin-top:0}
.oldacts{display:flex;gap:16px;margin-top:8px}
.oldacts .pl{padding:0 24px;height:64px}
.oldthumb{display:flex;justify-content:flex-end;gap:16px;margin-top:16px}
.oldmode{display:flex;gap:16px;margin-top:24px}
.oldmode .mt2{height:88px;padding:0 32px;border-radius:44px;font-size:28px;font-weight:600;display:flex;align-items:center}
.oldmode .ms2{height:88px;padding:0 32px 0 24px;border-radius:44px;font-size:28px;display:flex;align-items:center;gap:8px;color:#1F5A5C;box-shadow:inset 0 0 0 2px rgba(31,90,92,.26);background:linear-gradient(180deg,rgba(255,255,255,.82),rgba(255,255,255,.5))}
/* 底部 */
.inp{position:absolute;left:32px;right:32px;top:1208px;height:140px;border-radius:44px;display:flex;align-items:center;padding:0 26px}
.inp .pb{width:88px;height:88px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex:none}
.inp .ph2{flex:1;padding-left:28px;font-size:32px;color:#8A8F95}
.inp .snd{background:linear-gradient(180deg,#9A9690,#807C76);box-shadow:inset 0 2px 0 rgba(255,255,255,.4)}
.lite .inp{background:#FAFAF8}
.qk{position:absolute;left:32px;right:32px;top:1372px;display:flex}
.qk div{flex:1;text-align:center;font-size:26px;color:#4A4F55}
.qk .qi{width:88px;height:88px;border-radius:28px;margin:0 auto 12px;display:flex;align-items:center;justify-content:center;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(255,255,255,.55));box-shadow:inset 0 2px 0 #fff,0 6px 18px rgba(60,50,40,.10)}
.lite .qk .qi{background:#FAFAF8;box-shadow:inset 0 0 0 1px rgba(60,50,40,.08)}
.foot{position:absolute;left:0;right:0;top:1546px;text-align:center;font-size:24px;color:#8A8F95}
svg{display:block}
'''
def ico(d, c='#3C4046', w=48, sw=2.2):
    return u'<svg width="%d" height="%d" viewBox="0 0 24 24" fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round" stroke-linejoin="round">%s</svg>' % (w, w, c, sw, d)
PLUS = ico('<path d="M12 5v14M5 12h14"/>', '#3C4046', 44, 1.8)
BACK = u'<svg width="20" height="36" viewBox="0 0 20 36" fill="none" stroke="#25272A" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4L4 18l12 14"/></svg>'
UP = ico('<path d="M7 11v9H4v-9zM7 11l4-8c2 0 2 2 2 3v4h6l-1.5 9H7"/>', '#4A4F55', 36, 1.8)
DOWN = ico('<path d="M7 13V4H4v9zM7 13l4 8c2 0 2-2 2-3v-4h6l-1.5-9H7"/>', '#4A4F55', 36, 1.8)
SWAP = ico('<path d="M4 8h15l-3-3M20 16H5l3 3"/>', '#1F5A5C', 32, 2)
UNDO = ico('<path d="M9 7L5 11l4 4"/><path d="M5 11h9a5 5 0 010 10h-3"/>', '#4A4F55', 40, 2)
UPA = ico('<path d="M5 15l7-7 7 7"/>', '#fff', 48, 2.6)
def phone(inner, lite=False):
    sig = '<div class=sig>' + ''.join('<i style="height:%dpx"></i>' % h for h in (8, 12, 17, 22)) + '</div>'
    top = u'''<div class=sb><span>09:15</span><div class=r>%s<span style="font-size:26px">&#9679;</span><div class=bat>99</div></div></div>
<div class=nav><div class=bk>%s</div><div class=orb></div>
<div class="seg glassp"><span>今天先办</span><span>我的数</span><b class=teal>问 AI</b></div>
<div class=cap><span>&middot;&middot;&middot;</span><span>&#9678;</span></div></div>
<div class=tools><div class="tb c glassp">%s</div><div class="tb teal" style="font-weight:500">记忆 开</div><div class="tb c glassp">%s</div><div class="tb glassp">详略 简洁</div><div class="tb glassp">新对话</div></div>''' % (
        sig, BACK,
        ico('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', '#3C4046', 40, 1.8),
        ico('<path d="M6 20V10a6 6 0 0112 0v10l-3-2-3 2-3-2z"/><circle cx="10" cy="11" r=".8"/><circle cx="14" cy="11" r=".8"/>', '#3C4046', 40, 1.8))
    qi = [(ico('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>', '#3E9484', 44, 1.8), u'今日库存'),
          (ico('<rect x="5" y="4" width="14" height="16" rx="3"/><path d="M9 9h6M9 13h6"/>', '#3F7FBF', 44, 1.8), u'本周经营'),
          (ico('<rect x="5" y="4" width="14" height="16" rx="3"/><path d="M9 9h6M9 13h6"/>', '#3F7FBF', 44, 1.8), u'本月经营'),
          (ico('<path d="M7 3h7l4 4v14H7z"/>', '#6B63C9', 44, 1.8), u'我的计划')]
    bottom = u'''<div class="inp glassp"><div class="pb glassp">%s</div><div class=ph2>发消息问我…</div><div class="pb glassp" style="margin-right:20px">%s</div><div class="pb snd">%s</div></div>
<div class=qk>%s</div><div class=foot>内容由AI生成</div>''' % (PLUS, UNDO, UPA, ''.join(u'<div><div class=qi>%s</div>%s</div>' % (i, t) for i, t in qi))
    return u'<div class="ph%s">%s<div class=flow>%s</div>%s</div>' % (' lite' if lite else '', top, inner, bottom)
def page(cols, name):
    body = u'<div class=sheet>%s</div>' % ''.join(u'<div class=col><div class=no>%s</div>%s</div>' % (n, p) for n, p in cols)
    html = u'<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>%s</title><style>%s</style></head><body>%s</body></html>' % (name, CSS, body)
    hp = os.path.join(OUT, name + '.html')
    io.open(hp, 'w', encoding='utf-8').write(html)
    w = 96 + 750 * len(cols) + 72 * (len(cols) - 1)
    h = 48 + 56 + 1624 + 48
    subprocess.run([CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=%d,%d' % (w, h), '--screenshot=' + os.path.join(OUT, name + '.png'), 'file://' + hp], capture_output=True, timeout=90)
def user(t, lite=False): return u'<div class="u teal">%s</div>' % t
def used(n): return u'<div class=usedr>已查 %s 项<i></i></div>' % n
def acts(lite=False):
    return u'''<div class=acts><div class="pl glassp">重新回答</div><div class="pl glassp">改了再问</div><div class="pl glassp">复制</div><div class="pl glassp">去原页</div><div class=gap></div><div class="pl pg glassp">%s</div><div class="pl pg glassp">%s</div></div>''' % (UP, DOWN)
def mode():
    return u'<div class=mode><span class=mt>查数</span><div class=ms>%s换成研判</div><div class=ms>%s换成导出</div></div>' % (SWAP, SWAP)
