# -*- coding: utf-8 -*-
# 问161 预览 161-01：周报页「导出运营报告」入口与选周期半屏（预览阶段，未落地）。
# 底色、状态栏、右上胶囊沿用问149 _src/base.py（已核实机）；经营报告页结构取自 pages/report/index.wxml 首屏（本周/上周/本月/自选分段、印记胶囊、结论、2x2 大数）。
# 1rpx = 1px（750 画布）。
import io, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, '..'))
CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

CSS = u'''
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,"PingFang SC","Helvetica Neue",sans-serif;background:#fff;color:#25272A;-webkit-font-smoothing:antialiased}
:root{--ink:#25272A;--ink2:#43464A;--gray:#5F6368;--cel:#1F5A5C}
.sheetw{padding:48px;display:flex;gap:72px;background:#fff;width:max-content}
.col .no{font-size:28px;font-weight:600;height:56px;line-height:56px;letter-spacing:1px}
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
.cap{position:absolute;right:12px;top:4px;width:146px;height:64px;border-radius:32px;background:rgba(255,255,255,.88);display:flex;align-items:center;justify-content:space-around;font-size:30px;font-weight:700}
svg{display:block}
/* 经营报告页（取自 pages/report/index.wxss） */
.pg{position:absolute;left:32px;right:32px;top:184px}
.trow{display:flex;align-items:center;justify-content:space-between;height:88px;padding:0 8px;margin-bottom:16px}
.ttl{font-size:56px;font-weight:600;letter-spacing:-1px;line-height:72px}
.glassp{background:linear-gradient(180deg,rgba(255,255,255,.82),rgba(255,255,255,.52));box-shadow:inset 0 0 0 2px rgba(255,255,255,.7),0 0 0 1px rgba(60,50,40,.08),0 6px 18px rgba(60,50,40,.08);-webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px)}
/* 青瓷染色液态玻璃（K 系列主：照 app.wxss --kbp/--kshp，rpx 即 px） */
.kp{color:var(--cel);font-weight:600;
 background:linear-gradient(105deg,transparent 38%,rgba(255,255,255,.66) 50%,transparent 62%) 150% 0/250% 100% no-repeat,
  linear-gradient(180deg,rgba(255,255,255,.34),rgba(255,255,255,0) 54%) 2px 2px/calc(100% - 4px) 100% no-repeat,
  radial-gradient(120% 90% at 16% 0%,rgba(255,255,255,.42),rgba(255,255,255,0) 62%),
  linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);
 box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 -2px 0 rgba(31,90,92,.20),inset 0 0 0 2px rgba(66,146,150,.42),0 12px 28px rgba(48,120,124,.22),0 2px 4px rgba(30,36,40,.08);
 -webkit-backdrop-filter:blur(14px) saturate(1.2);backdrop-filter:blur(14px) saturate(1.2)}
.kf{color:var(--cel);font-weight:600;
 background:radial-gradient(120% 90% at 16% 0%,rgba(255,255,255,.42),rgba(255,255,255,0) 62%),linear-gradient(158deg,rgba(92,170,172,.26) 0%,rgba(66,146,150,.12) 52%,rgba(255,255,255,.42) 100%);
 box-shadow:inset 0 3px 0 rgba(255,255,255,.7),inset 0 0 0 2px rgba(66,146,150,.30),0 6px 18px rgba(48,120,124,.12);
 -webkit-backdrop-filter:blur(14px) saturate(1.2);backdrop-filter:blur(14px) saturate(1.2)}
.lite .kp{background:#CDE5E4;box-shadow:inset 0 0 0 2px rgba(66,146,150,.42);-webkit-backdrop-filter:none;backdrop-filter:none}
.lite .kf{background:#E1F0EF;box-shadow:inset 0 0 0 2px rgba(66,146,150,.32);-webkit-backdrop-filter:none;backdrop-filter:none}
.lite .glassp{background:#FAFAF8;box-shadow:inset 0 0 0 2px rgba(60,50,40,.10);-webkit-backdrop-filter:none;backdrop-filter:none}
.exp{height:88px;padding:0 32px 0 24px;border-radius:44px;display:flex;align-items:center;gap:12px;font-size:28px;white-space:nowrap}
.seg{display:flex;border-radius:44px;padding:8px;margin:0 0 32px;background:rgba(118,112,104,.12)}
.seg .s{flex:1;text-align:center;font-size:28px;font-weight:600;color:var(--gray);padding:16px 0;border-radius:32px}
.seg .s.on{color:#2A251C;background:#fff;box-shadow:0 0 0 1px rgba(120,108,92,.16),0 6px 20px rgba(60,50,40,.12)}
.stamps{display:flex;margin:0 0 24px}
.stp{font-size:24px;color:var(--ink2);padding:8px 24px;margin-right:16px;border-radius:32px;background:rgba(255,255,255,.62);box-shadow:inset 0 2px 0 rgba(255,255,255,.7),0 0 0 1px rgba(120,108,92,.16)}
.stp.warn{color:#7A6540;font-weight:600;background:linear-gradient(158deg,rgba(196,142,58,.30),rgba(196,142,58,.14) 55%,rgba(255,255,255,.40))}
.stp.cel{color:var(--cel);font-weight:600;background:linear-gradient(158deg,rgba(92,170,172,.34),rgba(66,146,150,.17) 55%,rgba(255,255,255,.40))}
.card{border-radius:32px;background:linear-gradient(180deg,rgba(255,255,255,.72),rgba(255,255,255,.54) 55%,rgba(255,255,255,.46));box-shadow:inset 0 2px 0 rgba(255,255,255,.7),inset 0 0 0 2px rgba(255,255,255,.45),0 0 0 1px rgba(120,108,92,.16),0 -18px 48px rgba(40,44,52,.10)}
.con{padding:32px;margin-bottom:24px;font-size:32px;font-weight:600;line-height:1.5}
.con b{color:#3E5A4A}
.grid{display:flex;flex-wrap:wrap;justify-content:space-between}
.kc{width:calc(50% - 10px);padding:32px 32px 24px;margin-bottom:24px}
.kl{font-size:24px;color:var(--gray)}
.kv{font-size:56px;font-weight:600;letter-spacing:-1px;margin-top:8px;line-height:1.15;white-space:nowrap}
.ku{font-size:24px;font-weight:400;color:var(--gray);margin-left:8px}
.kd{margin-top:16px;font-size:24px;font-weight:600;color:var(--gray)}
.kd i{display:block;font-style:normal;font-weight:400;margin-bottom:8px}
/* 半屏：中性玻璃，不加底色（问110） */
.scrim{position:absolute;inset:0;background:rgba(30,34,38,.30);z-index:5}
.sh{position:absolute;left:0;right:0;bottom:0;z-index:6;border-radius:44px 44px 0 0;padding:16px 32px 0;
 background:linear-gradient(180deg,rgba(255,255,255,.80) 0%,rgba(255,255,255,.66) 38%,rgba(250,250,248,.74) 100%);
 -webkit-backdrop-filter:blur(30px) saturate(1.9) brightness(1.04);backdrop-filter:blur(30px) saturate(1.9) brightness(1.04);
 box-shadow:0 -1px 0 rgba(255,255,255,.95) inset,0 1px 0 rgba(255,255,255,.55) inset,0 0 0 1px rgba(255,255,255,.38) inset,0 -18px 48px rgba(40,44,52,.16)}
.lite .sh{background:#FAFAF8;-webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:0 0 0 1px rgba(60,50,40,.10)}
.grab{width:72px;height:8px;border-radius:4px;background:rgba(60,66,72,.22);margin:0 auto 16px}
.sht{display:flex;align-items:center;justify-content:space-between;height:88px;padding:0 8px;font-size:32px;font-weight:600}
.shx{width:88px;height:88px;display:flex;align-items:center;justify-content:center;margin-right:-24px}
.opt{display:flex;align-items:center;height:128px;padding:0 32px;border-radius:44px;margin-bottom:8px}
.opt .t{flex:1;min-width:0}
.opt .a{font-size:32px;font-weight:600;line-height:48px}
.opt .b{font-size:28px;color:var(--gray);line-height:40px;font-variant-numeric:tabular-nums}
.opt.plain{background:none}
.opt.dis .a,.opt.dis .b{color:#8C9096}
.chip{height:48px;padding:0 24px;border-radius:24px;font-size:24px;line-height:48px;font-weight:600;white-space:nowrap;color:var(--ink2);background:rgba(255,255,255,.62);box-shadow:inset 0 2px 0 rgba(255,255,255,.7),0 0 0 1px rgba(120,108,92,.16)}
.chip.warn{color:#7A6540;background:linear-gradient(158deg,rgba(196,142,58,.30),rgba(196,142,58,.14) 55%,rgba(255,255,255,.40))}
.chip.cel{color:var(--cel);background:linear-gradient(158deg,rgba(92,170,172,.34),rgba(66,146,150,.17) 55%,rgba(255,255,255,.40))}
.tick{width:48px;height:48px;border-radius:50%;margin-left:16px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.7);box-shadow:inset 0 2px 0 #fff,0 0 0 1px rgba(66,146,150,.42)}
/* 数格：标签上、数字下、列对齐、单位进标签 */
.nums{display:flex;margin:24px 0 0}
.nums .nc{flex:1;padding:8px 16px 8px 32px;border-left:1px solid rgba(60,66,72,.12)}
.nums .nc:first-child{border-left:0;padding-left:8px}
.nk{font-size:24px;color:var(--gray);line-height:32px}
.nv{font-size:40px;font-weight:600;line-height:56px;margin-top:8px;font-variant-numeric:tabular-nums;white-space:nowrap}
.nv.warn{color:#7A6540}
.pick{display:flex;gap:16px;margin:8px 0 0}
.pick .dbx{flex:1;height:112px;border-radius:32px;padding:16px 24px}
.dbx .nk{line-height:32px}
.dbx .nv{font-size:32px;line-height:48px;margin-top:0}
.btn{height:96px;border-radius:48px;display:flex;align-items:center;justify-content:center;gap:12px;font-size:32px;margin:24px 0 0}
.btn.off{color:#8C9096;font-weight:600;background:rgba(118,112,104,.14);box-shadow:inset 0 0 0 1px rgba(120,108,92,.16);-webkit-backdrop-filter:none;backdrop-filter:none}
.safe{height:68px}
'''

def ico(d, c='#25272A', w=48, sw=2.2):
    return u'<svg width="%d" height="%d" viewBox="0 0 24 24" fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round" stroke-linejoin="round">%s</svg>' % (w, w, c, sw, d)
BACK = u'<svg width="20" height="36" viewBox="0 0 20 36" fill="none" stroke="#25272A" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4L4 18l12 14"/></svg>'
DOC = ico('<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>', '#1F5A5C', 36, 1.9)
DL = ico('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>', '#1F5A5C', 40, 2.2)
DLG = ico('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>', '#8C9096', 40, 2.2)
CHK = ico('<path d="M5 12.5l4.5 4.5L19 7.5"/>', '#1F5A5C', 32, 2.6)
CLOSE = ico('<path d="M6 6l12 12M18 6L6 18"/>', '#5F6368', 36, 2.2)

def phone(inner, lite=False):
    sig = '<div class=sig>' + ''.join('<i style="height:%dpx"></i>' % h for h in (8, 12, 17, 22)) + '</div>'
    top = u'''<div class=sb><span>09:15</span><div class=r>%s<span style="font-size:26px">&#9679;</span><div class=bat>99</div></div></div>
<div class=nav><div class=bk>%s</div><div class=cap><span>&middot;&middot;&middot;</span><span>&#9678;</span></div></div>''' % (sig, BACK)
    return u'<div class="ph%s">%s%s</div>' % (' lite' if lite else '', top, inner)

def reportpage(sel='lastWeek', lite=False):
    # 经营报告页首屏（现状结构）：分段、印记、结论、2x2 大数；右上新增「导出运营报告」
    seg = ''.join(u'<div class="s%s">%s</div>' % (' on' if k == sel else '', n) for k, n in (('week', u'本周'), ('lastWeek', u'上周'), ('month', u'本月'), ('custom', u'自选')))
    cards = [(u'毛利', u'3.842', u'万元', u'较前一周', u'+0.416 万元'), (u'销量', u'815.000', u'吨', u'较前一周', u'+62.500 吨'),
             (u'销售额', u'271.906', u'万元', u'较前一周', u'+20.318 万元'), (u'吨钢毛利', u'47.14', u'元/吨', u'较前一周', u'+1.80 元/吨')]
    grid = ''.join(u'<div class="kc card"><div class=kl>%s</div><div class=kv>%s<span class=ku>%s</span></div><div class=kd><i>%s</i>%s</div></div>' % (a, b, c, d, e) for a, b, c, d, e in cards)
    return u'''<div class=pg>
<div class=trow><div class=ttl>经营报告</div><div class="exp kp" id="entry">%s导出运营报告</div></div>
<div class=seg>%s</div>
<div class=stamps><span class=stp>数据截至 10-26</span><span class="stp cel">较 10-13～10-19</span></div>
<div class="card con">本期毛利比前一周多 <b>0.416 万元</b>，主要因为销量增加。</div>
<div class=grid>%s</div></div>''' % (DOC, seg, grid)

OPTS = {
 'lastWeek': (u'上周', u'10-20 ～ 10-26', u'已封存', 'cel', 7, u'10-20', u'10-26'),
 'lastMonth': (u'上月', u'09-01 ～ 09-30', u'已封存', 'cel', 30, u'09-01', u'09-30'),
 'month': (u'本月至今', u'10-01 ～ 10-29', u'未封存', 'warn', 29, u'10-01', u'10-29'),
 'custom': (u'自选', None, None, None, None, None, None),
}

def sheet(sel, keys, cstart=None, cend=None, days=None, lite=False):
    rows = []
    for k in keys:
        n, rng, st, tone, d, s, e = OPTS[k]
        on = (k == sel)
        if k == 'custom':
            rng = (u'%s ～ %s' % (cstart, cend)) if cstart else u'起止日期'
            st = None
        chip = u'<span class="chip %s">%s</span>' % (tone, st) if st else u''
        rows.append(u'<div class="opt %s">%s<div class=t><div class=a>%s</div><div class=b>%s</div></div>%s%s</div>' % (
            'kf' if on else 'plain', u'', n, rng, chip, u'<div class=tick>%s</div>' % CHK if on else u''))
    if sel == 'custom':
        over = days is not None and days > 31
        nums = u'''<div class=pick><div class="dbx glassp"><div class=nk>起</div><div class=nv>%s</div></div><div class="dbx glassp"><div class=nk>止</div><div class=nv>%s</div></div><div class="dbx glassp"><div class=nk>天数（天）</div><div class="nv%s">%s</div></div></div>''' % (cstart, cend, ' warn' if over else '', days)
        off = over
    else:
        n, rng, st, tone, d, s, e = OPTS[sel]
        nums = u'''<div class=nums><div class=nc><div class=nk>起</div><div class=nv>%s</div></div><div class=nc><div class=nk>止</div><div class=nv>%s</div></div><div class=nc><div class=nk>天数（天）</div><div class=nv>%s</div></div></div>''' % (s, e, d)
        off = False
    btn = u'<div class="btn off">%s生成并打开 Word</div>' % DLG if off else u'<div class="btn kp">%s生成并打开 Word</div>' % DL
    return u'''<div class=scrim></div><div class=sh><div class=grab></div>
<div class=sht><span>导出运营报告</span><div class=shx>%s</div></div>%s%s%s<div class=safe></div></div>''' % (CLOSE, u''.join(rows), nums, btn)

def frame(sel_seg, sh=None, lite=False):
    return phone(reportpage(sel_seg, lite) + (sh or u''), lite)

def build(name, cols, pngmark=u''):
    body = u'<div class=sheetw>%s</div>' % u''.join(u'<div class=col><div class=no>%s</div>%s</div>' % (n, p) for n, p in cols)
    html = u'<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>%s</title><style>%s</style></head><body>%s</body></html>' % (name, CSS, body)
    hp = os.path.join(OUT, name + u'.html')
    io.open(hp, 'w', encoding='utf-8').write(html)
    w = 96 + 750 * len(cols) + 72 * (len(cols) - 1)
    h = 48 + 56 + 1624 + 48
    subprocess.run([CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=%d,%d' % (w, h), '--screenshot=' + os.path.join(OUT, name + u'.png'), 'file://' + hp], capture_output=True, timeout=90)

if __name__ == '__main__':
    full = ['lastWeek', 'lastMonth', 'month', 'custom']
    build(u'161-01a-周报页入口与选周期半屏', [
        (u'161-01a-1　周报页入口（右上「导出运营报告」）', frame('lastWeek')),
        (u'161-01a-2　半屏　上周（已封存）', frame('lastWeek', sheet('lastWeek', full))),
        (u'161-01a-3　半屏　本月至今（未封存）', frame('lastWeek', sheet('month', full))),
    ])
    build(u'161-01b-自选超限与降级帧与单位领导版', [
        (u'161-01b-1　半屏　自选 32 天（超 31 天，按钮不可点）', frame('lastWeek', sheet('custom', full, u'09-27', u'10-28', 32))),
        (u'161-01b-2　降级帧（.lite）　上周', frame('lastWeek', sheet('lastWeek', full), lite=True)),
        (u'161-01b-3　单位领导版　无上月、无自选', frame('lastWeek', sheet('lastWeek', ['lastWeek', 'month']))),
    ])
