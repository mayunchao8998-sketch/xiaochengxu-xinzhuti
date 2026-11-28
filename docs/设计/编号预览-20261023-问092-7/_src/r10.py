# -*- coding: utf-8 -*-
# 问092-7 R10：账号资料页「所属单位」整页改半屏。独立生成器（不复用问088 公共件，样式照 register/index.wxss、components/sheet 抄）
import io, os, subprocess, tempfile, shutil, hashlib
OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
UNITS = ['物资贸易总部','电商分公司','租赁分公司','贸易分公司','集采分公司','建材分公司','仓储物流分公司','国贸分公司','华东分公司','华南分公司']
SEL = '贸易分公司'

CSS = u'''
*{box-sizing:border-box;margin:0;padding:0}
body{background:#d9d6d0;font-family:-apple-system,"PingFang SC",sans-serif;color:#1F1E1D;width:%(W)dpx;padding:24px;display:flex;gap:24px}
.col{width:375px}
.cap{font-size:15px;font-weight:700;margin-bottom:12px;text-align:center}
.ph{position:relative;width:375px;height:812px;overflow:hidden;border-radius:40px;background:linear-gradient(165deg,#F2F0EC 0%%,#EAE7E2 58%%,#E3DFD8 100%%);font-variant-numeric:tabular-nums}
.nav{height:92px;padding-top:48px;text-align:center;font-size:17px;font-weight:600}
.pg{padding:0 16px}
.orb{position:relative;width:92px;height:92px;margin:8px auto 0;border-radius:50%%;display:flex;align-items:center;justify-content:center;font-size:38px;font-weight:700;color:#FDFBF7;border:1px solid rgba(255,255,255,.7);
 background:radial-gradient(70%% 60%% at 30%% 14%%,rgba(255,255,255,.62),rgba(255,255,255,0) 66%%),linear-gradient(160deg,rgba(96,110,128,.76),rgba(66,76,92,.70));
 box-shadow:inset 0 2.5px 0 rgba(255,255,255,.78),inset 0 -2px 0 rgba(8,12,16,.30),0 0 0 6px rgba(255,255,255,.32),0 14px 30px rgba(40,56,52,.28)}
.gx{position:relative;overflow:hidden;border-radius:24px;margin-top:12px;padding:12px 16px;min-height:66px;
 background:radial-gradient(90%% 70%% at 20%% 0%%,rgba(255,255,255,.62),rgba(255,255,255,0) 62%%),linear-gradient(160deg,rgba(255,255,255,.40),rgba(255,255,255,.16));
 backdrop-filter:blur(26px) saturate(1.8);border:1px solid rgba(255,255,255,.72);
 box-shadow:inset 0 1.5px 0 #FDFBF7,inset 1px 0 0 rgba(255,255,255,.6),inset 0 -1px 0 rgba(60,66,72,.10),0 12px 28px rgba(40,44,48,.09)}
.lb{font-size:11px;font-weight:600;color:#5F6368;letter-spacing:.5px;display:flex;justify-content:space-between;align-items:center}
.vl{font-size:16px;font-weight:600;margin-top:4px;color:#25272A}
.ch{font-size:20px;color:#80848A;line-height:1}
.nm .vl{font-size:24px;font-weight:700}
.sub{position:absolute;left:16px;right:16px;bottom:34px;height:48px;border-radius:24px;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:600;color:#FDFBF7;text-shadow:0 1px 3px rgba(40,28,18,.45);overflow:hidden;
 background:radial-gradient(90%% 80%% at 22%% 0%%,rgba(255,246,230,.38),rgba(255,246,230,0) 64%%),linear-gradient(160deg,rgba(132,108,86,.78),rgba(86,68,52,.72));
 backdrop-filter:blur(18px) saturate(1.8);border:1px solid rgba(255,240,215,.55);
 box-shadow:inset 0 1.5px 0 rgba(255,246,230,.75),inset 0 -1px 0 rgba(40,28,18,.25),0 10px 24px rgba(60,44,30,.22)}
.sub.off{opacity:.38}
/* 半屏 */
.mask{position:absolute;inset:0;background:rgba(36,40,44,.30);backdrop-filter:blur(8px)}
.sheet{position:absolute;left:0;right:0;bottom:0;height:560px;border-radius:22px 22px 0 0;overflow:hidden;display:flex;flex-direction:column;
 background:linear-gradient(180deg,rgba(253,251,247,.98),rgba(250,248,243,.98));box-shadow:0 -4px 20px rgba(40,30,20,.18)}
.band{position:absolute;left:0;right:0;top:0;z-index:2;padding-bottom:8px;border-radius:22px 22px 0 0;overflow:hidden;
 background:radial-gradient(120%% 90%% at 18%% 0%%,rgba(255,250,240,.34),rgba(255,250,240,0) 62%%),linear-gradient(155deg,rgba(132,108,86,.74) 0%%,rgba(96,77,60,.68) 55%%,rgba(74,59,46,.72) 100%%);
 backdrop-filter:blur(24px) saturate(1.8);border:1px solid rgba(255,240,215,.45);border-bottom-color:rgba(255,240,215,.2);
 box-shadow:inset 0 1.5px 0 rgba(255,246,230,.75),inset 0 -15px 25px -15px rgba(255,226,190,.26)}
.grab{position:relative;width:36px;height:5px;border-radius:3px;background:rgba(255,255,255,.35);margin:8px auto 0}
.hd{position:relative;display:flex;align-items:center;justify-content:space-between;padding:12px 16px 8px}
.hd b{font-size:18px;color:#F7F1E7;letter-spacing:1px}
.x{width:30px;height:30px;border-radius:50%%;background:rgba(255,255,255,.16);color:#F7F1E7;font-size:13px;font-weight:700;display:flex;align-items:center;justify-content:center}
.sc{flex:1;overflow:hidden;padding:0 16px;margin-top:-26px;transform:translateY(0)}
.sc .pad{height:96px}
.row{height:44px;display:flex;align-items:center;justify-content:space-between;font-size:16px;border-bottom:1px solid #EBE6DD}
.row.on{color:#3E5A4A;font-weight:600;border-radius:14px;border-bottom:0;padding:0 12px;margin:2px -12px;
 background:linear-gradient(180deg,rgba(150,186,166,.46),rgba(111,140,123,.22));box-shadow:inset 0 1px 0 rgba(255,255,255,.85),inset 0 0 0 1px rgba(255,255,255,.55)}
.ck{width:10px;height:18px;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg) translate(-2px,-2px)}
.act{position:absolute;left:0;right:0;bottom:0;z-index:2;height:100px;padding:0;background:linear-gradient(180deg,rgba(250,248,243,0),rgba(250,248,243,.35))}
.act .sub{position:absolute}
.page-in{background:transparent}
.lock{font-size:11px;font-weight:600;color:#5F6368}
.lite .gx{background:#F6F6F4;backdrop-filter:none;border:1px solid #D2D4D4;box-shadow:none}
.lite .orb{background:#515D6E;border:0;box-shadow:none}
.lite .mask{backdrop-filter:none;background:rgba(36,40,44,.45)}
.lite .band{background:rgba(92,74,59,.92);backdrop-filter:none;border:1px solid rgba(255,240,215,.4);box-shadow:inset 0 1px 0 rgba(255,246,230,.5)}.lite .band:before{display:none}
.lite .act{background:none}
.lite .row.on{background:#DCE7E0;box-shadow:none}
.lite .sub{background:rgba(86,68,52,.96);backdrop-filter:none;border:1px solid rgba(255,240,215,.45);box-shadow:inset 0 1px 0 rgba(255,246,230,.5);text-shadow:none}
.lite .sheet{background:#FAF8F3;box-shadow:none}
'''

def profile(dim=False):
    return u'''<div class="nav">账号资料</div><div class="pg"><div class="orb">李</div>
<div class="gx nm" style="margin-top:20px"><div class="lb">姓名</div><div class="vl">李明远</div></div>
<div class="gx"><div class="lb">手机号</div><div class="vl">138****5276</div></div>
<div class="gx"><div class="lb">公司全称<span class="lock">不可改</span></div><div class="vl">山西建投物资贸易有限公司</div></div>
<div class="gx"><div class="lb">所属单位<span class="ch">›</span></div><div class="vl">%s</div></div>
<div class="gx"><div class="lb">岗位<span class="lock">不可改</span></div><div class="vl">业务经理</div></div></div>''' % (u'贸易分公司' if not dim else u'未选')

def before():
    # 改前：点所属单位 -> navigateTo 整页（?mode=edit&org=1），orgMode 表单
    return u'''<div class="nav">补全资料</div><div class="pg">
<div class="gx"><div class="lb">公司全称<span class="lock">不可改</span></div><div class="vl">山西建投物资贸易有限公司</div></div>
<div class="gx"><div class="lb">所属单位<span class="ch">›</span></div><div class="vl">%s</div></div></div>
<div class="sub off">提交申请</div>''' % SEL

def after(sel=True):
    rows = ''.join(u'<div class="row%s"><span>%s</span>%s</div>' % (' on' if u == SEL else '', u, '<i class="ck"></i>' if u == SEL else '') for u in UNITS)
    return profile() + u'''<div class="mask"></div><div class="sheet"><div class="band"><div class="grab"></div><div class="hd"><b>所属单位</b><div class="x">✕</div></div></div>
<div class="sc"><div class="pad"></div>%s</div><div class="act"><div class="sub">提交申请</div></div></div>''' % rows

def page(items, lite):
    cols = ''.join(u'<div class="col"><div class="cap">%s</div><div class="ph">%s</div></div>' % (c, h) for c, h in items)
    body = u'<body class="%s">%s</body>' % ('lite' if lite else '', cols)
    css = CSS % {'W': 375 * len(items) + 24 * (len(items) + 1) + 24}
    return u'<!doctype html><html><head><meta charset="utf-8"><title>R10 所属单位半屏</title><style>%s</style></head>%s</html>' % (css, body)

def shot(html, name, w, h):
    p = os.path.join(OUT, name + '.html')
    io.open(p, 'w', encoding='utf-8').write(html)
    ud = tempfile.mkdtemp(prefix='r10_')
    try:
        subprocess.run([CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--user-data-dir=' + ud,
                        '--force-device-scale-factor=2', '--window-size=%d,%d' % (w, h), '--screenshot=' + os.path.join(OUT, name + '.png'), 'file://' + p],
                       check=True, capture_output=True, timeout=120)
    finally:
        shutil.rmtree(ud, ignore_errors=True)

items = [(u'改前 · 整页', before()), (u'改后 · 半屏', after())]
W = 375 * 2 + 24 * 3 + 24
for lite in (False, True):
    shot(page(items, lite), u'R10-所属单位半屏' + (u'.lite' if lite else ''), W, 900)
md = [hashlib.md5(open(os.path.join(OUT, u'R10-所属单位半屏%s.png' % s), 'rb').read()).hexdigest() for s in (u'', u'.lite')]
print(md, md[0] != md[1])
