# -*- coding: utf-8 -*-
# 问149 第五轮：页边 48rpx 照图四；黄圈元素改为 DOM 重排（CSS 取自 pages/aiask/index.wxss 的现状规则，rpx 在 750 画布上 1rpx=1px）。
# 顶部（状态栏、页签、头像球、右上胶囊、时钟/幽灵/详略简洁）与吉祥物沿用现状截图像素。
import io, os, re, sys, base64, subprocess
import numpy as np
from PIL import Image
import gen149b as GB
from gen149b import *
import gen149 as G9

DOCS = OUT

SKIN = u'''
:root{--ink:#25272A;--ink2:#6B6F75;--gray:#9AA0A6;--kink:#2F5E5C}
.ph{--kbp:linear-gradient(180deg,rgba(226,240,238,.95),rgba(200,222,220,.85));--kshp:inset 0 3px 0 rgba(255,255,255,.55),inset 0 -2px 0 rgba(10,26,18,.14),0 12px 28px rgba(30,36,40,.12);--kbd:blur(12px)}
.ph *{box-sizing:border-box}
.ph{font-family:-apple-system,"PingFang SC","Helvetica Neue",sans-serif;color:var(--ink)}
.abs{position:absolute;left:var(--m);right:var(--m)}
.gcard{display:flex;align-items:center;padding:32px;border-radius:44px;background:linear-gradient(135deg,rgba(255,255,255,.76),rgba(255,255,255,.44));box-shadow:inset 0 0 0 1px rgba(255,255,255,.9),0 16px 48px -16px rgba(60,50,40,.12);backdrop-filter:blur(24px)}
.gorb{width:112px;height:112px;flex-shrink:0;margin-right:24px}
.gtx{min-width:0;flex:1}
.gh2{font-size:40px;font-weight:600;line-height:1.35}
.gsb{margin-top:8px;font-size:28px;color:var(--ink2);line-height:1.35}
.ents{display:flex;gap:24px;margin-top:24px}
.ent{flex:1 1 auto;min-width:0;height:112px;display:flex;align-items:center;padding:0 32px;border-radius:999px;background:rgba(255,255,255,.72);box-shadow:inset 0 0 0 1px rgba(255,255,255,.9)}
.eic{width:48px;height:48px;flex-shrink:0;margin-right:16px;border-radius:50%;background:rgba(236,246,246,.66);box-shadow:0 4px 12px rgba(60,66,72,.1);display:flex;align-items:center;justify-content:center}
.elb{flex:1 0 auto;font-size:28px;font-weight:600;white-space:nowrap}
.ear{width:16px;height:16px;flex-shrink:0;border-top:3px solid var(--gray);border-right:3px solid var(--gray);transform:rotate(45deg)}
.sech2{font-size:28px;font-weight:600;line-height:40px}
.rmh{display:flex;align-items:center;justify-content:space-between;padding:0 8px;height:40px;font-size:28px;color:var(--ink2)}
.rmhn{font-variant-numeric:tabular-nums;padding:8px 24px;border-radius:999px;color:var(--ink);background:linear-gradient(180deg,rgba(255,255,255,.8),rgba(255,255,255,.5));box-shadow:inset 0 2px 0 #FDFBF7,0 0 0 1px rgba(120,108,92,.16);line-height:32px}
.rmmore{padding:8px;font-size:28px;color:var(--ink2)}
.q{position:relative;border-radius:44px;overflow:hidden;--tc:168,128,66;--td:122,92,42;background:radial-gradient(120% 90% at 0% 0%,rgba(255,255,255,.6),rgba(255,255,255,0) 55%),radial-gradient(90% 120% at 100% 100%,rgba(var(--tc),.36),rgba(var(--tc),0) 72%),linear-gradient(160deg,rgba(var(--tc),.26),rgba(var(--tc),.09) 58%,rgba(255,255,255,.30));border:2px solid rgba(255,255,255,.75);backdrop-filter:blur(24px) saturate(1.25);box-shadow:inset 0 2px 0 #fff,inset 0 -36px 56px -36px rgba(var(--tc),.32),0 20px 52px rgba(var(--tc),.18)}
.q.mist{--tc:96,128,172;--td:62,92,138}.q.rose{--tc:176,108,116;--td:138,74,84}
.q+.q{margin-top:16px}
.q .xb{position:absolute;right:22px;top:18px;width:48px;height:48px;border-radius:50%;z-index:3;background:linear-gradient(180deg,rgba(255,255,255,.82),rgba(255,255,255,.46));border:1px solid rgba(255,255,255,.85);box-shadow:inset 0 2px 0 #FDFBF7,0 4px 12px rgba(60,66,72,.16)}
.q .xb:before,.q .xb:after{content:'';position:absolute;left:50%;top:50%;width:20px;height:3px;margin:-1.5px 0 0 -10px;border-radius:8px;background:#5F6368;transform:rotate(45deg)}
.q .xb:after{transform:rotate(-45deg)}
.q .qkk{display:flex;align-items:center;padding:16px 88px 0 32px;font-size:24px;font-weight:600;color:rgb(var(--td))}
.q .qkkb{width:16px;height:16px;border-radius:50%;margin-right:16px;background:radial-gradient(circle at 35% 30%,#FDFBF7,rgba(var(--tc),.9));box-shadow:0 0 0 6px rgba(var(--tc),.18)}
.q .qkks{margin-left:16px;font-weight:500;color:#6B6F74;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.q .qh{padding:8px 88px 0 32px;font-size:28px;font-weight:700;line-height:40px;letter-spacing:-.4px}
.q .qn{display:flex;flex-wrap:wrap;row-gap:16px;align-items:flex-end;padding:0 24px 0 32px}
.q .qb{display:flex;flex-direction:column;min-width:0}
.q .ql{font-size:24px;color:#6B6F74;line-height:28px}
.q .qv{display:flex;align-items:baseline}
.q .qnum{font-size:48px;line-height:58px;font-weight:700;letter-spacing:-2px;font-variant-numeric:tabular-nums;color:#25272A;white-space:nowrap}
.q .qu{font-size:24px;font-weight:600;margin-left:8px;color:#5F6368}
.q .bt2{margin-left:auto;height:60px;line-height:60px;padding:0 24px;border-radius:999px;font-size:24px;font-weight:700;color:var(--kink);white-space:nowrap;background:var(--kbp);box-shadow:var(--kshp);backdrop-filter:var(--kbd)}
.q .qc{display:flex;margin:8px 32px 0;padding:8px 0 16px;border-top:2px solid rgba(var(--td),.16)}
.q .qce{flex:1;min-width:0;display:flex;flex-direction:column;padding-left:24px;border-left:2px solid rgba(var(--td),.2)}
.q .qce:first-child{padding-left:0;border-left:0}
.q .qcn{font-size:28px;font-weight:600;color:#43464A;font-variant-numeric:tabular-nums}
/* 我的数 */
.bgr{display:flex;align-items:center;justify-content:space-between;height:56px}
.bgl{font-size:28px;color:var(--ink2)}
.bgn{font-size:88px;line-height:112px;font-weight:700;letter-spacing:-2px;font-variant-numeric:tabular-nums}
.wgs{display:flex;gap:24px}
.wg{flex:1 1 0;min-width:0;padding:32px;border-radius:44px;background:rgba(255,255,255,.76);box-shadow:inset 0 0 0 1px rgba(255,255,255,.9)}
.wgk{display:block;font-size:24px;color:var(--ink2)}
.wgg{display:flex;margin-top:8px;gap:24px}
.wgc{flex:1;min-width:0}
.wgn{display:block;margin-top:8px;font-size:40px;font-weight:700;font-variant-numeric:tabular-nums}
.wgt{display:block;margin-top:8px;font-size:28px;font-weight:600;line-height:1.35}
/* 问AI 空态 */
.chips{display:grid;grid-template-columns:1fr 1fr;gap:16px 16px}
.chip{height:84px;border-radius:999px;display:flex;align-items:center;padding:0 24px;font-size:24px;color:#3A3D42;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(250,248,244,.78));box-shadow:inset 0 2px 0 #fff,0 12px 28px rgba(60,66,72,.1);white-space:nowrap}
.chip svg{margin-right:16px;flex-shrink:0}
.bar2{position:absolute;left:var(--m);right:var(--m);height:140px;border-radius:44px;display:flex;align-items:center;padding:0 26px;background:rgba(232,233,238,.78);box-shadow:inset 0 2px 0 rgba(255,255,255,.7)}
.bar2 .pb{width:88px;height:88px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:linear-gradient(180deg,#fff,#F3F2EF);box-shadow:0 6px 16px rgba(60,66,72,.12)}
.bar2 .ph2{flex:1;padding-left:28px;font-size:32px;color:#8A8F95}
.bar2 .snd{background:#8C8C8A;box-shadow:none}
.bar2 .off{font-size:24px;color:#7A7F85;margin-right:16px}
.dock3{position:absolute;left:var(--m);right:var(--m);display:flex;justify-content:space-between;height:88px;align-items:center;font-size:28px;color:#4A4F55}
.dock3 div{display:flex;align-items:center;gap:8px}
'''

def eyesvg():
    return u'<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#3C4046" stroke-width="1.6" stroke-linecap="round"><path d="M2.5 12C5 7.5 8.5 5.5 12 5.5s7 2 9.5 6.5c-2.5 4.5-6 6.5-9.5 6.5S5 16.5 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>'

PICO = u'<div style="width:100%;height:100%;border-radius:50%;background:radial-gradient(circle at 30% 26%,#fff 0 6%,rgba(255,255,255,0) 34%),conic-gradient(from 20deg,#AFC0E6,#E6D3B4,#B7D6C4,#CDBDE8,#F0C9CF,#AFC0E6);box-shadow:inset -4px -6px 12px rgba(70,74,110,.26),inset 3px 4px 8px rgba(255,255,255,.85),0 4px 16px rgba(110,120,170,.34)"></div>'
CHK = u'<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#3E9484" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>'
BOX = u'<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#3F7FBF" stroke-width="2" stroke-linejoin="round"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/></svg>'

def card(tone, tag, src, title, lab, num, unit, btn, cells):
    cs = u''.join(u'<div class=qce><span class=ql>%s</span><span class=qcn>%s</span></div>' % c for c in cells)
    return (u'<div class="q %s"><div class=xb></div><div class=qkk><span class=qkkb></span><span>%s</span><span class=qkks>出处 %s</span></div>'
            u'<div class=qh>%s</div><div class=qn><div class=qb><span class=ql>%s</span><div class=qv><span class=qnum>%s</span><span class=qu>%s</span></div></div><div class=bt2>%s</div></div>'
            u'<div class=qc>%s</div></div>') % (tone, tag, src, title, lab, num, unit, btn, cs)

CARDS = [card(u'mist', u'未开票', u'出库单', u'已出库未开票 59 单，6,338,143 元', u'最久', u'60', u'天', u'去开票', [(u'单数', u'59 单')]),
         card(u'mist', u'流失', u'成交记录 SJTH–202609–021', u'陕西华欣创建筑材料有限公司 45 天没下单了', u'上次下单', u'45', u'天前', u'看客户', [(u'往常每', u'3 天一单'), (u'近 90 天毛利', u'47,473')]),
         card(u'rose', u'跌价', u'在库两批', u'挂牌价已低于在库成本，这批货浮亏 633 元', u'每吨浮亏', u'10.0', u'', u'看测算', [(u'在库', u'63.3 吨'), (u'合计', u'633')])]

def today_dom(kind, m):
    """kind: cur=现状规则（页边 32、原间距）；new=图四（页边 48）。"""
    if kind == 'cur':
        g = [262 - 72 + 0, 0]
    top = 190
    if kind == 'cur':
        s = (u'<div class=abs style="top:%dpx"><div class=gcard><div class=gorb>%s</div><div class=gtx><div class=gh2>眼下 3 件要你办</div><div class=gsb>上午好，马芸超</div></div></div>' % (top, PICO)
             + u'<div class=ents><div class=ent><div class=eic>%s</div><span class=elb>待批</span><div class=ear></div></div><div class=ent><div class=eic>%s</div><span class=elb>库存</span><div class=ear></div></div></div>' % (CHK, BOX)
             + u'<div class=sech2 style="margin:48px 0 16px">为你精选</div><div class=rmh><span>今天的 3 条</span><span class=rmhn>3 / 3</span></div>'
             + u'<div style="margin-top:8px">%s</div><div class=rmmore>另 2 条在周报 ›</div></div>' % u''.join(CARDS))
    else:
        s = (u'<div class=abs style="top:%dpx"><div class=gcard><div class=gorb>%s</div><div class=gtx><div class=gh2>眼下 3 件要你办</div><div class=gsb>上午好，马芸超</div></div></div>' % (top, PICO)
             + u'<div class=ents><div class=ent><div class=eic>%s</div><span class=elb>待批</span><div class=ear></div></div><div class=ent><div class=eic>%s</div><span class=elb>库存</span><div class=ear></div></div></div>' % (CHK, BOX)
             + u'<div class=sech2 style="margin:128px 0 0">为你精选</div><div class=rmh style="margin-top:8px"><span>今天的 3 条</span><span class=rmhn>3 / 3</span></div>'
             + u'<div style="margin-top:8px">%s</div><div class=rmmore>另 2 条在周报 ›</div></div>' % u''.join(CARDS))
    return s

def mine_dom(kind):
    if kind == 'cur':
        return (u'<div class=abs style="top:206px"><div class=bgr><span class=bgl>额度（万元）</span>%s</div><div class=bgn>795.000</div></div>' % eyesvg()
                + u'<div class=abs style="top:384px"><div class=wgs style="margin-top:480px"><div class=wg><span class=wgk>盯任务｜本周</span><div class=wgg><div class=wgc><span class=wgk>成功（条）</span><span class=wgn>0</span></div><div class=wgc><span class=wgk>失败（条）</span><span class=wgn>0</span></div></div></div>'
                  u'<div class=wg><span class=wgk>AI 提醒</span><span class=wgt>已出库未开票 59 单，6,338,143 元</span></div></div></div>')
    return (u'<div class=abs style="top:206px"><div class=bgr><span class=bgl>额度（万元）</span>%s</div><div class=bgn>795.000</div></div>' % eyesvg()
            + u'<div class=abs style="top:392px">'
            + G9.row(G9.IC_LIST, u'智能体失败任务（条）', u'', u'0', one=True)
            + G9.row(G9.IC_ORB, u'AI 运行状态', u'', u'', chev=True, one=True)
            + u'<div class=wgs style="margin-top:128px"><div class=wg><span class=wgk>盯任务｜本周</span><div class=wgg><div class=wgc><span class=wgk>成功（条）</span><span class=wgn>0</span></div><div class=wgc><span class=wgk>失败（条）</span><span class=wgn>0</span></div></div></div>'
              u'<div class=wg><span class=wgk>AI 提醒</span><span class=wgt>已出库未开票 59 单，6,338,143 元</span></div></div></div>')

def chip(ic, t): return u'<div class=chip>%s%s</div>' % (ic, t)
IC1 = ico(u'<path d="M3 12h4l2-6 4 12 2-6h6"/>', u'#B4574F', 36, 1.8)
IC2 = ico(u'<path d="M9 7h10M9 12h10M9 17h10"/><circle cx="5" cy="7" r=".8"/><circle cx="5" cy="12" r=".8"/><circle cx="5" cy="17" r=".8"/>', u'#B4574F', 36, 1.8)
IC3 = ico(u'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 015 .5c0 1.6-2.5 2-2.5 3.5M12 17v.2"/>', u'#B7803A', 36, 1.8)

def ask_dom(kind, down, undo=True):
    chips = u'<div class="abs chips" style="top:648px">%s%s%s%s</div>' % (chip(IC1, u'AI 运行状态'), chip(IC2, u'智能体任务失败几条'), chip(IC3, u'今天问 AI 用量'), chip(IC3, u'《价差口径》怎么算'))
    if not down and not undo:
        tail = u'<div class="pb snd">%s</div>' % UPA
    elif down:
        tail = u'<div class=off style="font-weight:600">● 暂不可用</div><div class="pb snd">%s</div>' % UPA
    else:
        tail = u'<div class=pb style="margin-right:16px;opacity:.55;width:88px">%s</div><div class="pb snd">%s</div>' % (UNDO, UPA)
    bar = u'<div class=bar2 style="top:1206px"><div class=pb>%s</div><div class=ph2>发消息问我…</div>%s</div>' % (PLUS, tail)
    dk = u'<div class=qk style="left:var(--m);right:var(--m)">%s</div>' % u''.join(u'<div><div class=qi>%s</div>%s</div>' % x for x in GB.DOCK)
    return chips + bar + dk


def main():
    B_today = save(inpaint(T, 180, 1624), u'today2.png')
    B_mine = save(inpaint(M, 182, 1624), u'mine2.png')
    B_ask = save(inpaint(A, 620, 1512), u'ask2.png')
    GB.ANS_CSS = GB.ANS_CSS + u'.inp2{left:var(--m,32px)!important;right:var(--m,32px)!important}'
    import gen149 as GG
    GG.CSS = GG.CSS + SKIN; GB.CSS = GG.CSS
    def ph(bg, inner, m, lite=False):
        return u'<div class="ph%s" style="--m:%dpx;background:#E8E6E4">%s%s</div>' % (u' lite' if lite else u'', m, bgimg(bg), inner)
    CUR = lambda n: u'<div class=cur style="position:relative">%s</div>' % bgimg(os.path.join(REF, n))
    CURN = u'<div class=cur style="position:relative">%s</div>' % bgimg(GB.b_ask_cur)
    HT = 1800
    at = np.array(Image.open(B_today).convert('RGB')); ext = np.repeat(at[-1:], int(HT / S) + 4 - at.shape[0], axis=0)
    B_tall = os.path.join(TMP, u'today_tall.png'); Image.fromarray(np.concatenate([at, ext])).save(B_tall)
    def pht(inner, lite=False):
        return u'<div class="ph%s" style="--m:48px;height:%dpx;background:#E8E6E4"><img src="data:image/png;base64,%s" style="position:absolute;left:0;top:0;width:750px;height:%dpx">%s</div>' % (u' lite' if lite else u'', HT, base64.b64encode(open(B_tall, 'rb').read()).decode('ascii'), int((at.shape[0] + ext.shape[0]) * S + .5), inner)
    TD = pht(today_dom('new', 48)); MN = ph(B_mine, mine_dom('new'), 48)
    def page2(cols, name, per_row=None, tall_rows=()):
        per_row = per_row or len(cols)
        body = u'<div class=sheet style="flex-wrap:wrap;width:%dpx">%s</div>' % (96 + 822 * per_row - 72, u''.join(u'<div class=col><div class=no>%s</div>%s</div>' % (n, pp) for n, pp in cols))
        html = u'<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>%s</title><style>%s%s</style></head><body>%s</body></html>' % (name, GB.CSS, GB.ANS_CSS, body)
        hp = os.path.join(OUT, name + u'.html'); io.open(hp, 'w', encoding='utf-8').write(html)
        rows = (len(cols) + per_row - 1) // per_row
        w = 96 + 822 * per_row - 72; h = 48 + rows * (56 + 1624 + 48) + 24 * (rows - 1) + (HT - 1624) * len(tall_rows)
        subprocess.run(['perl', '-e', 'alarm 150; exec @ARGV', CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=%d,%d' % (w, h), '--screenshot=' + os.path.join(OUT, name + u'.png'), 'file://' + hp], capture_output=True, timeout=180)
    page2([(u'问149-1 今天先办 现状', CUR(u'现状-今天先办.png')), (u'问149-1 今天先办 新稿（页边 48，整页长图）', TD)], u'问149-1-今天先办-改前改后', None, (0,))
    page2([(u'问149-2 我的数 现状', CUR(u'现状-我的数.png')), (u'问149-2 我的数 新稿（页边 48）', MN)], u'问149-2-我的数-改前改后')
    page2([(u'问149-3 问AI空态 现状', CURN), (u'问149-3 问AI空态 新稿（页边 48）', ph(B_ask, ask_dom('new', False), 48))], u'问149-3-问AI空态-改前改后')
    def ans(inner_body, m):
        inner = (GB.ans_tools() + u'<div class=flow style="top:196px"><div style="padding-top:88px">%s</div></div>' % inner_body
                 + u'<div class="inp2 glassp"><div class="pb glassp">%s</div><div class=t>发消息问我…</div><div class="pb glassp" style="margin-right:16px;opacity:.55">%s</div><div class="pb snd">%s</div></div>' % (PLUS, UNDO, UPA)
                 + GB.dock() + u'<div class=foot2>内容由AI生成</div>')
        return ph(GB.b_ans, inner, m)
    cols = []
    for k, t in (('plain', u'4a 普通文字回答'), ('nums', u'4b 数格回答')):
        cols.append((u'问149-%s 现状样式（页边 32）' % t, ans(u'' + GB.old_answer(k), 32).replace(u'class=flow', u'class="flow oldcol"')))
        p = G9.answer(k); a = p.index(u'<div style="padding-top:88px">') + len(u'<div style="padding-top:88px">'); e = p.index(u'</div><div class=tools>')
        cols.append((u'问149-%s 新稿（页边 48）' % t, ans(p[a:e][:-6], 48)))
    p = G9.answer('draft'); a = p.index(u'<div style="padding-top:88px">') + len(u'<div style="padding-top:88px">'); e = p.index(u'</div><div class=tools>')
    cols.append((u'问149-4c 草稿回答 新稿（页边 48）', ans(p[a:e][:-6], 48)))
    page2(cols, u'问149-4-问AI回答-普通与数格', 3)
    page2([(u'问149-5a 暂不可用 现状', CUR(u'现状-问AI.png')), (u'问149-5a 暂不可用 新稿（页边 48）', ph(B_ask, ask_dom('new', True), 48)),
           (u'问149-5b 降级今天先办 现状', CUR(u'现状-今天先办.png')), (u'问149-5b 降级今天先办 新稿（页边 48，整页长图）', pht(today_dom('new', 48), True)),
           (u'问149-5c 降级我的数 现状', CUR(u'现状-我的数.png')), (u'问149-5c 降级我的数 新稿（页边 48）', ph(B_mine, mine_dom('new'), 48, True)),
           (u'问149-5d 降级问AI空态 现状', CURN), (u'问149-5d 降级问AI空态 新稿（页边 48）', ph(B_ask, ask_dom('new', False, False), 48, True))], u'问149-5-暂不可用与降级帧', 4, (0,))

if __name__ == '__main__':
    main()
