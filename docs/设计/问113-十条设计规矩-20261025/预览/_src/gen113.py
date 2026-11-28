# -*- coding: utf-8 -*-
"""问113-P 十条设计规矩总预览生成器：P1 sand|sage、P2 celadon 12 阶＋Alpha、P3 审批页改前|改后。
只出图，不碰小程序代码。渲染流程照 问106 gen106.py（headless Chrome，dsf=2）。
示例数全部为编的示意（单号、客户、吨、单价、毛利），量级合理；毛利由吨×单价−FIFO 批次成本程序算出。
Radix 色值来自 _src/radix-*.css（@radix-ui/colors@3.0.0，仅当数据读取，不执行）。
"""
import io, os, re, sys, json, hashlib, subprocess, base64, math
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cel

CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
SRC = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(SRC, '..'))
MP = os.path.abspath(os.path.join(OUT, '..', '..', '..', '..', 'miniprogram'))
MINUS = '−'


def fm(x, n=2):
    s = ('{:,.%df}' % n).format(abs(x))
    return (MINUS + s) if x < 0 else s


def R(css):
    def f(m):
        v = float(m.group(1)) / 2.0
        return ('%g' % v) + 'px'
    return re.sub(r'(-?\d*\.?\d+)rpx', f, css)


# ---------------- Radix 取色 ----------------
def hex_rgba(h):
    h = h.lstrip('#')
    r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    a = int(h[6:8], 16) / 255.0 if len(h) == 8 else 1.0
    return r, g, b, a


def rgba_css(t):
    r, g, b, a = t
    return 'rgb(%d %d %d)' % (r, g, b) if a >= 0.9995 else 'rgba(%d,%d,%d,%s)' % (r, g, b, ('%.3f' % a).rstrip('0').rstrip('.'))


def load(name):
    solid, alpha = {}, {}
    for suffix, dst in (('', solid), ('-alpha', alpha)):
        txt = io.open(os.path.join(SRC, 'radix-%s%s.css' % (name, suffix)), encoding='utf-8').read()
        blk = txt.split('}')[0]
        for m in re.finditer(r'--%s-(a?)(\d+):\s*(#[0-9a-fA-F]+);' % name, blk):
            dst[int(m.group(2))] = m.group(3)
    return solid, alpha


def to_hex6(h):
    return '#' + h.lstrip('#')[:6].upper()


def over_white(c, a):
    return tuple(round(c[i] * a + 255 * (1 - a)) for i in range(3))


def cel_alpha(sol, teal_a):
    """青瓷 Alpha 阶：alpha 通道取 teal 官方 Alpha 的 alpha（不够时抬到不裁切为止），
    基色按通道对白底反解，使「Alpha 叠白」还原实色阶；返回 {k:(r,g,b,a)} 与最大还原误差。"""
    out, err = {}, {}
    for k in range(1, 13):
        S = cel.hex2rgb(sol[k])
        a = hex_rgba(teal_a[k])[3]
        a = max(a, 1 - min(S) / 255.0 + 1e-6)
        a = min(a, 1.0)
        base = []
        for ch in S:
            c = (ch - 255 * (1 - a)) / a
            base.append(max(0, min(255, round(c))))
        out[k] = (base[0], base[1], base[2], round(a, 3))
        back = over_white(base, a)
        err[k] = max(abs(back[i] - S[i]) for i in range(3))
    return out, err


SOL = {}
ALP = {}
for nm in ('sand', 'sage', 'teal', 'red', 'amber'):
    SOL[nm], ALP[nm] = load(nm)
CEL, CEL_HUE = cel.build()
CELA, CELA_ERR = cel_alpha(CEL, ALP['teal'])
SOL['celadon'] = CEL
ALP['celadon'] = {k: '#%02x%02x%02x%02x' % (CELA[k][0], CELA[k][1], CELA[k][2], round(CELA[k][3] * 255)) for k in CELA}


def tokens(neu):
    """neu: 'sand' 或 'sage'。输出 :root 变量。"""
    L = []
    for k in range(1, 13):
        L.append('--n%d:%s;' % (k, to_hex6(SOL[neu][k])))
        L.append('--na%d:%s;' % (k, rgba_css(hex_rgba(ALP[neu][k]))))
        L.append('--c%d:%s;' % (k, CEL[k]))
        L.append('--ca%d:%s;' % (k, rgba_css(CELA[k])))
    for nm, p in (('red', 'r'), ('amber', 'y')):
        for k in (1, 2, 3, 4, 5, 9, 11, 12):
            L.append('--%s%d:%s;' % (p, k, to_hex6(SOL[nm][k])))
        for k in (3, 4, 5, 6):
            L.append('--%sa%d:%s;' % (p, k, rgba_css(hex_rgba(ALP[nm][k]))))
    L.append('--sh-ring:0 0 0 0.5px var(--na5);')
    L.append('--sh-glass:inset 0 1px 0 rgba(255,255,255,.9),0 0 0 0.5px var(--na5),0 8px 24px -8px var(--na4);')
    L.append('--sh-sheet:inset 0 1px 0 rgba(255,255,255,.9),0 0 0 0.5px var(--na5),0 -8px 32px -8px var(--na5);')
    L.append('--sh-float:inset 0 1px 0 rgba(255,255,255,.85),0 0 0 0.5px var(--na6),0 12px 32px -8px var(--na6);')
    L.append('--dur:250ms;--ease:ease-out;')
    return ':root{' + ''.join(L) + '}'


def b64(name):
    return 'data:image/png;base64,' + base64.b64encode(open(os.path.join(MP, 'images', 'tab', name + '.png'), 'rb').read()).decode()


ICONS = {k: b64(k) for k in ('approve-d', 'approve-m', 'board-m', 'list-m', 'mine-m')}

# ---------------- 示例数据（编的示意，数由程序算）----------------
SPECS = [  # 规格, 吨, 销售单价, FIFO批次[(吨,进价)]
    ('Φ16×12米', 7.800, 3400.00, [(7.800, 3458.00)]),
    ('Φ22×12米', 8.205, 3395.00, [(5.100, 3462.00), (3.105, 3470.00)]),
    ('Φ28×12米', 7.600, 3392.00, [(7.600, 3465.00)]),
    ('Φ32×12米', 7.600, 3398.00, [(6.000, 3468.00), (1.600, 3472.00)]),
]
TONS = round(sum(s[1] for s in SPECS), 3)
AMT = round(sum(round(s[1] * s[2], 2) for s in SPECS), 2)
COST = round(sum(round(a[0] * a[1], 2) for s in SPECS for a in s[3]), 2)
GROSS = round(AMT - COST, 2)
RATE = GROSS / AMT * 100
assert abs(TONS - 31.205) < 1e-9, TONS


# ---------------- 通用外壳 ----------------
def sbar(dark=False):
    return ('<div class="sbar"><span class="st">9:41</span><span class="si">'
            '<svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5" width="3" height="7" rx="1"/><rect x="10" y="2" width="3" height="10" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>'
            '<svg width="26" height="12" viewBox="0 0 26 12"><rect x="0.5" y="0.5" width="22" height="11" rx="3.5" fill="none" stroke="currentColor" stroke-opacity=".5"/><rect x="2" y="2" width="16" height="8" rx="2"/></svg></span></div>')


def tabbar(mode):
    tabs = [('审批', 'approve-d', True), ('看板', 'board-m', False), ('流水', 'list-m', False), ('我的', 'mine-m', False)]
    h = '<div class="bar"><div class="pillw"><div class="pillg"></div></div>'
    for t, ic, on in tabs:
        dot = '<div class="dot">3</div>' if t == '审批' else ''
        h += '<div class="it"><div class="icwrap"><img src="%s">%s</div><span class="tx%s">%s</span></div>' % (ICONS[ic], dot, ' on' if on else '', t)
    return h + '</div>'


BASE_CSS = '''
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#E9E8E6}
body{font-family:-apple-system,"PingFang SC","Helvetica Neue",sans-serif;-webkit-font-smoothing:antialiased;color:#222}
.sbar{display:flex;justify-content:space-between;align-items:center;height:44px;padding:8px 28px 0;font-size:15px;font-weight:600;position:relative;z-index:3}
.sbar svg{fill:currentColor;vertical-align:middle;margin-left:6px}
.phone{position:relative;width:375px;overflow:hidden;border-radius:44px;box-shadow:0 0 0 1px rgba(0,0,0,.12),0 24px 60px -12px rgba(0,0,0,.25)}
.scr{position:relative;z-index:1}
.blob{position:absolute;border-radius:50%;pointer-events:none;z-index:0}
.fill{height:132px}
.cap{font-size:15px;font-weight:600;margin:14px 0 4px}
'''


# ---------------- 页面：改后 ----------------
def after_css():
    css = '''
.A{background:#F6F5F2;color:var(--n12);--v2-chip:rgba(70,76,82,.10)}
.A .blob.b1{left:-90px;top:40px;width:300px;height:300px;background:radial-gradient(circle,rgba(214,200,170,.35),transparent 68%)}
.A .blob.b2{right:-110px;top:520px;width:330px;height:330px;background:radial-gradient(circle,rgba(190,200,205,.35),transparent 68%)}
.A .blob.b3{left:-60px;top:980px;width:300px;height:300px;background:radial-gradient(circle,rgba(214,200,170,.28),transparent 68%)}
.A .sbar{color:var(--n12)}
.A .page{padding:0 32rpx}
.A .seg{display:flex;padding:8rpx;margin:16rpx 0 24rpx;border-radius:999rpx;background:var(--v2-chip);box-shadow:var(--sh-ring);backdrop-filter:blur(24px)}
.A .sg{flex:1;display:flex;align-items:center;justify-content:center;height:72rpx;border-radius:999rpx;font-size:28rpx;color:var(--n11);position:relative}
.A .sg.on{color:var(--n12);font-weight:600;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(255,255,255,.6));box-shadow:var(--sh-ring),inset 0 1px 0 #fff}
.A .sn{margin-left:8rpx;font-size:24rpx;color:var(--n11)}
.A .sred{position:absolute;top:12rpx;right:20rpx;width:12rpx;height:12rpx;border-radius:50%;background:var(--r9)}
.A .tc{padding:24rpx 32rpx;margin-bottom:24rpx;border-radius:32rpx;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.40));backdrop-filter:blur(30px) saturate(1.5);box-shadow:var(--sh-glass)}
.A .tct{font-size:28rpx;color:var(--n11)}
.A .tcg{display:flex;margin-top:16rpx}
.A .tcc{flex:1;padding:8rpx 0 8rpx 24rpx;border-left:0.5px solid var(--na6)}
.A .tcc:first-child{padding-left:0;border-left:0}
.A .tcl{font-size:24rpx;color:var(--n11);white-space:nowrap}
.A .tcn{margin-top:8rpx;font-size:56rpx;line-height:64rpx;font-weight:600;font-variant-numeric:tabular-nums;color:var(--n12)}
.A .card{position:relative;margin-bottom:24rpx;border-radius:44rpx;background:linear-gradient(180deg,rgba(255,255,255,.30),rgba(255,255,255,.18));box-shadow:var(--sh-glass);overflow:hidden}
.A .cb{padding:32rpx}
.A .sec{display:flex;align-items:center;font-size:28rpx;font-weight:600;color:var(--n12)}
.A .tagw{margin-left:16rpx;padding:0 16rpx;height:48rpx;display:inline-flex;align-items:center;border-radius:999rpx;font-size:24rpx;font-weight:400;color:var(--n11);background:var(--v2-chip);box-shadow:var(--sh-ring)}
.A .meta{margin-top:8rpx;font-size:24rpx;color:var(--n11)}
.A .nmg{display:grid;margin-top:16rpx}
.A .nmg.g3{grid-template-columns:1fr 1fr 1fr}
.A .nmg.g2{grid-template-columns:1fr 1fr}
.A .nmc{padding:0 24rpx;border-left:0.5px solid var(--na6)}
.A .nmc:first-child{padding-left:0;border-left:0}
.A .nmk{display:block;font-size:24rpx;color:var(--n11);white-space:nowrap}
.A .nmv{display:block;margin-top:8rpx;font-size:28rpx;font-weight:600;font-variant-numeric:tabular-nums;color:var(--n12);white-space:nowrap}
.A .nmv.neg{color:var(--r11)}
.A .nmh{display:grid;padding-top:16rpx}
.A .note{display:flex;align-items:flex-start;margin-top:16rpx;padding:16rpx 24rpx;border-radius:16rpx;background:var(--v2-chip);font-size:28rpx;color:var(--n12)}
.A .note .dt{flex:0 0 auto;width:16rpx;height:16rpx;margin:12rpx 16rpx 0 0;border-radius:50%;background:var(--n9)}
.A .warn{margin-top:16rpx;font-size:24rpx;color:var(--y11)}
.A .act{display:flex;align-items:center;gap:16rpx;padding:24rpx 0 0}
.A .go{margin-right:auto;font-size:28rpx;color:var(--n11);min-height:88rpx;display:flex;align-items:center}
.A .pbtn{height:88rpx;display:flex;align-items:center;justify-content:center;border-radius:999rpx;font-size:28rpx;font-weight:600;transition:transform var(--dur) var(--ease)}
.A .pbtn.pass{width:240rpx;color:var(--c11);background:linear-gradient(180deg,var(--ca5),var(--ca3));box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 0 0 0.5px var(--ca8)}
.A .pbtn.rej{width:200rpx;color:var(--r11);background:linear-gradient(180deg,var(--ra5),var(--ra3));box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 0 0 0.5px var(--ra6)}
.A .abn{margin-bottom:16rpx;padding:24rpx 32rpx;border-radius:32rpx;background:linear-gradient(180deg,rgba(255,255,255,.72),rgba(255,255,255,.44));box-shadow:var(--sh-glass);backdrop-filter:blur(24px)}
.A .abn .nmg{margin-top:0}
.A .nmv.ve{color:var(--r11)}
.A .lb{display:flex;align-items:center;min-height:88rpx;padding:0 8rpx;font-size:28rpx;font-weight:600;color:var(--n12)}
.A .lb span+span{margin-left:auto;font-weight:400;color:var(--n11)}
.A .band{position:relative;padding:32rpx;color:#fff;background:linear-gradient(180deg,rgba(%(bn)s,.78),rgba(%(bn)s,.58));box-shadow:inset 0 1px 0 rgba(255,255,255,.55),inset 0 -0.5px 0 rgba(255,255,255,.2)}
.A .band .code{display:flex;align-items:center;font-size:24rpx;color:rgba(255,255,255,.78)}
.A .abn-tg{margin-left:16rpx;padding:0 16rpx;height:48rpx;display:inline-flex;align-items:center;border-radius:999rpx;font-size:24rpx;font-weight:600;color:var(--r11);background:linear-gradient(158deg,var(--ra5),rgba(255,255,255,.78));box-shadow:0 0 0 0.5px var(--ra6)}
.A .band .cust{margin-top:8rpx;font-size:40rpx;font-weight:600;line-height:56rpx}
.A .band .nmg{margin-top:24rpx}
.A .band .nmc{border-left-color:rgba(255,255,255,.28)}
.A .band .nmk{color:rgba(255,255,255,.78)}
.A .band .nmv{color:#fff;font-size:40rpx;line-height:48rpx;font-weight:600}
.A .band .nmv.t{font-size:28rpx;line-height:48rpx}
.A .band .by{display:flex;justify-content:space-between;margin-top:24rpx;font-size:24rpx;color:rgba(255,255,255,.78)}
.A .gross{padding:24rpx 32rpx;display:grid;grid-template-columns:1fr 1fr 1fr;border-bottom:0.5px solid var(--na6)}
.A .gross .nmc{border-left:0}
.A .gross .nmc+.nmc{border-left:0.5px solid var(--na6)}
.A .est{display:inline-flex;align-items:center;height:48rpx;margin-top:8rpx;padding:0 16rpx;border-radius:999rpx;font-size:24rpx;color:#7A6540;background:var(--v2-chip)}
.A .spg{padding:16rpx 32rpx 0}
.A .sph{display:grid;grid-template-columns:1.3fr 1fr 1.3fr;font-size:24rpx;color:var(--n11)}
.A .spr{display:grid;grid-template-columns:1.3fr 1fr 1.3fr;padding:12rpx 0;font-size:28rpx;font-variant-numeric:tabular-nums;border-bottom:0.5px solid var(--na6)}
.A .spm{padding:12rpx 0;font-size:24rpx;color:var(--n11);min-height:56rpx}
.A .card .cf{padding:0 32rpx 32rpx}
.A .fold{display:flex;align-items:center;min-height:96rpx;margin-top:16rpx;padding:0 32rpx;border-radius:999rpx;font-size:28rpx;color:var(--n12);background:rgba(255,255,255,.6);box-shadow:var(--sh-glass);transition:opacity var(--dur) var(--ease)}
.A .fold span+span{margin-left:auto;color:var(--n11)}
.A .one{display:flex;align-items:center;justify-content:center;min-height:96rpx;margin-top:16rpx;border-radius:999rpx;font-size:28rpx;font-weight:600;color:var(--c11);background:linear-gradient(158deg,var(--ca5),var(--ca3));box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 0 0 0.5px var(--ca8)}
.A .icwrap{position:relative;width:46rpx;height:46rpx}
.A .dot{position:absolute;top:-8rpx;right:-14rpx;min-width:16rpx;height:28rpx;padding:0 8rpx;box-sizing:border-box;border-radius:14rpx;background:linear-gradient(180deg,rgba(204,128,114,.95),rgba(165,88,74,.88));color:#fff;font-size:22rpx;line-height:28rpx;text-align:center;font-weight:600;box-shadow:inset 0 2rpx 0 rgba(255,255,255,.55),inset 0 -2rpx 0 rgba(90,30,20,.25),0 0 0 2rpx rgba(255,255,255,.45)}
.A .bar{position:absolute;left:40rpx;right:40rpx;bottom:40rpx;height:116rpx;border-radius:58rpx;display:flex;z-index:20;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.50));backdrop-filter:blur(16px);box-shadow:inset 0 0 0 2rpx rgba(255,255,255,.55),inset 4rpx 5rpx 2rpx -2rpx #fff,inset -3rpx -5rpx 2rpx -2rpx rgba(255,255,255,.85),inset 0 0 32rpx 4rpx rgba(255,255,255,.30),0 0 0 1rpx rgba(60,50,40,.12),0 16rpx 44rpx -8rpx rgba(40,30,20,.16)}
.A .pillw{position:absolute;left:0;top:0;bottom:0;width:25%;padding:8rpx}
.A .pillg{height:100%;border-radius:50rpx;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(255,255,255,.6));box-shadow:inset 0 0 0 2rpx rgba(255,255,255,.7),0 4rpx 12rpx rgba(0,0,0,.08)}
.A .it{flex:1;position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center}
.A .it img{width:46rpx;height:46rpx}
.A .tx{font-size:22rpx;line-height:1.15;color:#766F65;margin-top:6rpx}
.A .tx.on{color:#1F1E1D;font-weight:600}
'''
    bn = {'sand': '99,99,94', 'sage': '104,110,107'}
    return css


def band_rgb(neu):
    r, g, b, _ = hex_rgba(SOL[neu][11])
    return '%d,%d,%d' % (r, g, b)


def page_after(neu='sand', badges=True):
    dn = (lambda n: ' data-n="%d"' % n) if badges else (lambda n: '')
    css = after_css().replace('%(bn)s', '92,100,107')
    h = '<div class="phone A"><div class="blob b1"></div><div class="blob b2"></div><div class="blob b3"></div>'
    h += '<div class="scr">' + sbar()
    h += '<div class="page">'
    h += '<div class="seg"><div class="sg on">待我办<span class="sn">3</span></div><div class="sg">已完成<span class="sn">12</span></div></div>'
    h += ('<div class="tc"><div class="tct">今天要处理</div><div class="tcg">'
          '<div class="tcc"><div class="tcl">待批（张）</div><div class="tcn"%s>3</div></div>'
          '<div class="tcc"><div class="tcl">撤回（件）</div><div class="tcn">1</div></div>'
          '<div class="tcc"><div class="tcl">超 3 天（张）</div><div class="tcn">1</div></div></div></div>') % dn(8)
    # 撤回卡
    h += ('<div class="card"%s><div class="cb"><div class="sec">PL-202610-0409<span class="tagw">撤回申请</span></div>'
          '<div class="meta"%s>赵国强（业务经理）提交于 10-25 08:40</div>'
          '<div class="nmh" style="grid-template-columns:1.2fr 1fr 1fr;font-size:12px"><span class="nmk">项目</span><span class="nmk">原值</span><span class="nmk">改为</span></div>'
          '<div class="nmh" style="grid-template-columns:1.2fr 1fr 1fr;padding-top:4px;font-size:14px;font-variant-numeric:tabular-nums"><span>吨数（吨）</span><span>12.000</span><span>9.000</span></div>'
          '<div class="nmh" style="grid-template-columns:1.2fr 1fr 1fr;padding-top:6px;font-size:14px;font-variant-numeric:tabular-nums"><span>提货日期</span><span>10-27</span><span>10-29</span></div>'
          '<div class="note"%s><i class="dt"></i><span>客户车辆未到位，晚两天提货</span></div>'
          '<div class="warn"%s>已出提货申请单，批准撤回后提货申请单同时作废</div>'
          '<div class="act"><div class="go">查看 ›</div><div class="pbtn pass">同意撤回</div></div></div></div>') % (dn(5), dn(1), dn(10), dn(2))
    # 数格 + 异常单
    h += ('<div class="abn"><div class="nmg g3"><div class="nmc"><span class="nmk">待批（张）</span><span class="nmv">3</span></div>'
          '<div class="nmc"><span class="nmk">异常（张）</span><span class="nmv ve">1</span></div>'
          '<div class="nmc"><span class="nmk">正常（张）</span><span class="nmv">2</span></div></div></div>')
    h += '<div class="lb"><span>异常单</span><span>1 张</span></div>'
    # 异常卡
    h += '<div class="card"%s>' % dn(5)
    h += ('<div class="band"%s><div class="code">PL-202610-0417<span class="abn-tg">低于保本</span></div>'
          '<div class="cust">山西翔恒商贸有限公司</div>'
          '<div class="nmg g3"%s><div class="nmc"><span class="nmk">合计（吨）</span><span class="nmv">%s</span></div>'
          '<div class="nmc" style="grid-column:span 1"><span class="nmk">金额（元）</span><span class="nmv">%s</span></div>'
          '<div class="nmc"><span class="nmk">付款</span><span class="nmv t">先款后货</span></div></div>'
          '<div class="by"%s><span>刘建国 提交于 10-25 09:12</span><span>业务经理 杨晓锋</span></div></div>') % (dn(4), dn(8), fm(TONS, 3), fm(AMT, 2), dn(1))
    # 判断依据前置：毛利
    h += ('<div class="gross"%s><div class="nmc"><span class="nmk">毛利（元）</span><span class="nmv neg">%s</span></div>'
          '<div class="nmc"><span class="nmk">毛利率（%%）</span><span class="nmv neg">%s</span></div>'
          '<div class="nmc"><span class="nmk">口径</span><span class="est">暂估</span></div></div>') % (dn(9), fm(GROSS, 2), fm(RATE, 2))
    h += '<div class="spg"><div class="sph"><span>规格</span><span>计划（吨）</span><span>单价（元/吨）</span></div>'
    for s in SPECS[:2]:
        h += '<div class="spr"><span>%s</span><span>%s</span><span>%s</span></div>' % (s[0], fm(s[1], 3), fm(s[2], 2))
    h += '<div class="spm">另 2 个规格 ›</div></div>'
    h += ('<div class="cf"><div class="act"%s><div class="go"%s>查看 ›</div><div class="pbtn rej">驳回</div><div class="pbtn pass">通过</div></div></div>') % (dn(4), dn(3))
    h += '</div>'
    h += '<div class="fold"%s><span>正常单 2 张</span><span>展开 ›</span></div>' % dn(7)
    h += '<div class="one">逐张看</div>'
    h += '<div class="fill"></div></div></div>'
    h += tabbar('after') + '</div>'
    return css, h


# ---------------- 页面：改前（照实机当前 wxss，不自配）----------------
def before_css():
    return '''
.B{background:#F6F5F2;color:#1F1E1D;--gray:#766F65;--gray2:#8C867C;--numink:#2A251C;--ink2:#3D3A35;--line:#EBE6DD;--in:#436E4D;--red:#B24A38;--warnfg:#96601F;--v2-ink:#25272A;--v2-ink2:#43464A;--v2-ink3:#5F6368;--v2-chip:rgba(70,76,82,.10);--v2-line:rgba(60,66,72,.12);--v2-warn:#7A6540;--v2-out:#8F4F43}
.B .blob.b1{left:-90px;top:40px;width:300px;height:300px;background:radial-gradient(circle,rgba(214,200,170,.35),transparent 68%)}
.B .blob.b2{right:-110px;top:520px;width:330px;height:330px;background:radial-gradient(circle,rgba(190,200,205,.35),transparent 68%)}
.B .blob.b3{left:-60px;top:980px;width:300px;height:300px;background:radial-gradient(circle,rgba(214,200,170,.28),transparent 68%)}
.B .sbar{color:#1F1E1D}
.B .page{padding:0 32rpx}
.B .seg5{display:flex;padding:8rpx;margin:16rpx 0 24rpx;border-radius:999rpx;background:var(--v2-chip);backdrop-filter:blur(24px);box-shadow:inset 0 0 0 1rpx rgba(255,255,255,.5)}
.B .sg{flex:1;display:flex;align-items:center;justify-content:center;height:72rpx;border-radius:999rpx;font-size:26rpx;color:var(--v2-ink3);position:relative}
.B .sg.on{color:var(--v2-ink);font-weight:600;background:linear-gradient(180deg,rgba(255,255,255,.72),rgba(255,255,255,.52));box-shadow:inset 0 1rpx 0 rgba(255,255,255,.9),0 4rpx 12rpx rgba(0,0,0,.08)}
.B .sn{margin-left:8rpx;padding:0 8rpx;border-radius:999rpx;font-size:20rpx;background:var(--v2-chip);color:var(--v2-ink2)}
.B .sred{position:absolute;top:10rpx;right:14rpx;width:12rpx;height:12rpx;border-radius:50%;background:#B0584A}
.B .tc{position:relative;margin-bottom:32rpx;padding:24rpx 32rpx;border-radius:32rpx;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.40));backdrop-filter:blur(30px) saturate(1.5);box-shadow:inset 0 2rpx 0 rgba(255,255,255,1),0 12rpx 36rpx rgba(60,66,72,.08)}
.B .tct{font-size:26rpx;color:#5F6368}
.B .tcg{display:flex;margin:16rpx 0 8rpx}
.B .tcc{flex:1;text-align:center;padding:16rpx 0;border-right:1rpx solid rgba(60,66,72,.12)}
.B .tcc:last-child{border-right:0}
.B .tcl{font-size:22rpx;color:#5F6368;white-space:nowrap}
.B .tcn{margin-top:8rpx;font-size:44rpx;font-weight:600;color:#7A6540;font-variant-numeric:tabular-nums}
.B .card{position:relative;margin-bottom:24rpx;border-radius:36rpx;padding:32rpx 32rpx 24rpx;background:linear-gradient(180deg,rgba(255,255,255,.30),rgba(255,255,255,.18));box-shadow:inset 0 1rpx 0 rgba(255,255,255,.85),inset 1rpx 0 0 rgba(255,255,255,.45),0 0 0 1rpx rgba(255,255,255,.45),0 12rpx 32rpx rgba(0,0,0,.07);overflow:hidden}
.B .card.apc{border-radius:44rpx;padding:0}
.B .card.apc>*:not(.band){margin-left:40rpx;margin-right:40rpx}
.B .sec{font-size:26rpx;font-weight:500;color:var(--v2-ink3)}
.B .tagw{margin-left:16rpx;padding:8rpx 16rpx;border-radius:12rpx;font-size:22rpx;font-weight:400;color:#5A6679;background:var(--v2-chip)}
.B .pmeta{margin-top:8rpx;font-size:24rpx;color:var(--v2-ink3)}
.B .pby{color:var(--numink);font-weight:600}
.B .wdrow{display:flex;padding:16rpx 0;border-bottom:1rpx solid var(--line)}
.B .wdk{width:150rpx;flex-shrink:0;font-size:24rpx;color:var(--gray)}
.B .wdv{flex:1;font-size:26rpx;color:var(--ink2)}
.B .wdreason{position:relative;overflow:hidden;margin-top:16rpx;padding:16rpx 24rpx;border-radius:12rpx;background:var(--v2-chip);font-size:24rpx;line-height:1.6;color:var(--ink2)}
.B .wdreason::before{content:'';position:absolute;left:0;top:0;bottom:0;width:6rpx;background:var(--gray2);border-radius:12rpx 0 0 12rpx}
.B .wdwarn{margin-top:16rpx;font-size:22rpx;color:var(--v2-warn);line-height:1.6}
.B .c1act{display:flex;align-items:center;justify-content:space-between;padding-top:24rpx;gap:16rpx}
.B .c1go{font-size:28rpx;color:var(--v2-ink2);padding:16rpx 0;margin-right:auto;white-space:nowrap}
.B .pbtn{text-align:center;font-size:30rpx;font-weight:500;padding:24rpx 0;border-radius:44rpx;background:var(--v2-chip);box-shadow:inset 0 0 0 1rpx rgba(255,255,255,.7);color:var(--v2-ink)}
.B .pbtn.c1pass{width:240rpx;color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.34),rgba(66,146,150,.17) 52%%,rgba(255,255,255,.40));box-shadow:inset 0 0 0 2rpx rgba(66,146,150,.36);font-weight:600}
.B .pbtn.rej{width:200rpx;flex-shrink:0;color:#F5F1EA;background:linear-gradient(180deg,rgba(150,72,58,.99),rgba(108,42,32,.99));box-shadow:inset 0 3rpx 0 rgba(255,255,255,.50),inset 0 -2rpx 0 rgba(48,14,10,.34),0 16rpx 36rpx rgba(60,30,26,.18)}
.B .abn-g{display:flex;margin:0 0 16rpx;padding:24rpx 32rpx;border-radius:40rpx;background:linear-gradient(180deg,rgba(255,255,255,.72),rgba(255,255,255,.44));box-shadow:0 16rpx 48rpx rgba(60,66,90,.1);backdrop-filter:blur(24px)}
.B .nmc{flex:1;display:flex;flex-direction:column;align-items:flex-start;padding:0 24rpx}
.B .nmc:first-child{padding-left:0}
.B .nmc+.nmc{border-left:1rpx solid rgba(90,78,62,.12)}
.B .nmk{font-size:22rpx;color:var(--gray);white-space:nowrap}
.B .nmv{margin-top:8rpx;font-size:28rpx;font-weight:600;color:#1F1E1D;font-variant-numeric:tabular-nums;white-space:nowrap}
.B .nmv.ve{color:#8A3A32}
.B .abn-lb{display:flex;align-items:center;min-height:88rpx;padding:0 8rpx;font-size:26rpx;font-weight:600;color:#1F1E1D}
.B .abn-lb span+span{margin-left:auto}
.B .band{position:relative;padding:40rpx 40rpx 32rpx;border-radius:44rpx 44rpx 0 0;color:#FBFBF9;background:linear-gradient(180deg,rgba(92,100,107,.78),rgba(92,100,107,.58));box-shadow:inset 0 1rpx 0 rgba(255,255,255,.55),inset 1rpx 0 0 rgba(255,255,255,.3),0 0 0 1rpx rgba(60,66,72,.16)}
.B .ap-code{font-size:22rpx;color:rgba(255,255,255,.72);letter-spacing:1rpx}
.B .abn-tg{margin-left:16rpx;padding:0 16rpx;border-radius:24rpx;font-size:22rpx;line-height:48rpx;font-weight:600;color:#8A3A32;background:linear-gradient(158deg,rgba(196,84,72,.26),rgba(255,255,255,.72));box-shadow:inset 0 0 0 2rpx rgba(165,72,60,.38)}
.B .ap-cust{margin-top:8rpx;font-size:40rpx;font-weight:700}
.B .ap-kv{display:flex;margin-top:24rpx}
.B .ap-k{flex:1;min-width:0;padding-right:24rpx}
.B .ap-k:nth-child(2){flex:1.6}
.B .ap-k:nth-child(3){flex:0 0 auto;padding-right:0}
.B .ap-l{font-size:20rpx;color:rgba(255,255,255,.7)}
.B .ap-n{font-size:40rpx;font-weight:700;font-variant-numeric:tabular-nums;margin-top:8rpx;white-space:nowrap}
.B .ap-v{font-size:28rpx;font-weight:600;margin-top:16rpx}
.B .ap-by{font-size:22rpx;color:rgba(255,255,255,.62);margin-top:24rpx}
.B .ap-sp{margin-top:24rpx}
.B .ap-spr{display:flex;justify-content:space-between;align-items:baseline;padding:16rpx 0;border-bottom:1rpx solid var(--v2-line);font-size:28rpx;color:var(--v2-ink);column-gap:24rpx}
.B .ap-spw{font-size:22rpx;color:var(--v2-ink3);margin-left:16rpx}
.B .ap-spp{font-weight:600;font-variant-numeric:tabular-nums}
.B .ap-spu{font-size:20rpx;font-weight:400;color:var(--v2-ink3);margin-left:8rpx}
.B .ap-spm{font-size:22rpx;color:var(--v2-ink3);padding-top:8rpx}
.B .c1sum{display:flex;justify-content:space-between;align-items:baseline;padding:8rpx 0 24rpx;border-bottom:1rpx solid var(--v2-line)}
.B .c1g-row{display:flex;align-items:baseline;gap:16rpx;color:var(--v2-out);width:100%}
.B .c1g-label{font-size:24rpx;font-weight:500}
.B .c1g-num{font-size:32rpx;font-weight:700;font-variant-numeric:tabular-nums}
.B .c1g-unit{font-size:20rpx;font-weight:400;margin-left:8rpx}
.B .c1g-est{margin-left:16rpx;padding:8rpx 16rpx;border-radius:999rpx;font-size:22rpx;color:var(--v2-warn);background:var(--v2-chip)}
.B .c1g-rate{margin-left:auto;font-size:24rpx;font-variant-numeric:tabular-nums}
.B .card.apc>.c1act{padding-bottom:40rpx}
.B .abn-fold,.B .abn-one{display:flex;align-items:center;min-height:96rpx;margin-top:16rpx;padding:0 32rpx;border-radius:48rpx;font-size:28rpx;color:#1F1E1D;background:rgba(255,255,255,.6);box-shadow:inset 0 0 0 1rpx rgba(60,50,40,.12)}
.B .abn-fold span+span{margin-left:auto;color:var(--gray)}
.B .abn-one{justify-content:center;font-weight:600;color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.3),rgba(255,255,255,.52));box-shadow:inset 0 0 0 2rpx rgba(66,146,150,.36)}
.B .icwrap{position:relative;width:46rpx;height:46rpx}
.B .dot{position:absolute;top:-8rpx;right:-14rpx;min-width:16rpx;height:28rpx;padding:0 8rpx;box-sizing:border-box;border-radius:14rpx;background:linear-gradient(180deg,rgba(204,128,114,.95),rgba(165,88,74,.88));color:#fff;font-size:22rpx;line-height:28rpx;text-align:center;font-weight:600;box-shadow:inset 0 2rpx 0 rgba(255,255,255,.55),inset 0 -2rpx 0 rgba(90,30,20,.25),0 0 0 2rpx rgba(255,255,255,.45)}
.B .bar{position:absolute;left:40rpx;right:40rpx;bottom:40rpx;height:116rpx;border-radius:58rpx;display:flex;z-index:20;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.50));backdrop-filter:blur(16px);box-shadow:inset 0 0 0 2rpx rgba(255,255,255,.55),inset 4rpx 5rpx 2rpx -2rpx #fff,inset -3rpx -5rpx 2rpx -2rpx rgba(255,255,255,.85),inset 0 0 32rpx 4rpx rgba(255,255,255,.30),0 0 0 1rpx rgba(60,50,40,.12),0 16rpx 44rpx -8rpx rgba(40,30,20,.16)}
.B .pillw{position:absolute;left:0;top:0;bottom:0;width:25%;padding:8rpx}
.B .pillg{height:100%;border-radius:50rpx;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(255,255,255,.6));box-shadow:inset 0 0 0 2rpx rgba(255,255,255,.7),0 4rpx 12rpx rgba(0,0,0,.08)}
.B .it{flex:1;position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center}
.B .it img{width:46rpx;height:46rpx}
.B .tx{font-size:22rpx;line-height:1.15;color:#766F65;margin-top:6rpx}
.B .tx.on{color:#1F1E1D;font-weight:600}
'''.replace('52%%', '52%')


def page_before(badges=True):
    dn = (lambda n: ' data-n="%d"' % n) if badges else (lambda n: '')
    h = '<div class="phone B"><div class="blob b1"></div><div class="blob b2"></div><div class="blob b3"></div>'
    h += '<div class="scr">' + sbar() + '<div class="page">'
    h += '<div class="seg5"><div class="sg on">待我办<span class="sn">3</span></div><div class="sg">已完成<span class="sn">12</span></div></div>'
    h += ('<div class="tc"><div class="tct">今天要处理</div><div class="tcg">'
          '<div class="tcc"><div class="tcl">待批（张）</div><div class="tcn"%s>3</div></div>'
          '<div class="tcc"><div class="tcl">撤回（件）</div><div class="tcn">1</div></div>'
          '<div class="tcc"><div class="tcl">超 3 天（张）</div><div class="tcn">1</div></div></div></div>') % dn(8)
    h += ('<div class="card"%s><div class="sec">PL-202610-0409<span class="tagw">撤回申请</span></div>'
          '<div class="pmeta"%s><span class="pby">赵国强</span>（业务经理） 提交 · 10-25 08:40</div>'
          '<div class="wdrow"><span class="wdk">吨数</span><span class="wdv">12.000 吨 → 9.000 吨</span></div>'
          '<div class="wdrow"><span class="wdk">提货日期</span><span class="wdv">10-27 → 10-29</span></div>'
          '<div class="wdreason"%s>客户车辆未到位，晚两天提货</div>'
          '<div class="wdwarn"%s>已出提货申请单，批准撤回后提货申请单同时作废</div>'
          '<div class="c1act"><div class="c1go">看详情 ›</div><div class="pbtn c1pass">同意撤回</div></div></div>') % (dn(5), dn(1), dn(10), dn(2))
    h += ('<div class="abn-g"><div class="nmc"><span class="nmk">待批（张）</span><span class="nmv">3</span></div>'
          '<div class="nmc"><span class="nmk">异常（张）</span><span class="nmv ve">1</span></div>'
          '<div class="nmc"><span class="nmk">正常（张）</span><span class="nmv">2</span></div></div>')
    h += '<div class="abn-lb"><span>异常单</span><span>1 张</span></div>'
    h += '<div class="card apc"%s>' % dn(5)
    h += ('<div class="band"%s><div class="ap-code">PL-202610-0417<span class="abn-tg">低于保本</span></div>'
          '<div class="ap-cust">山西翔恒商贸有限公司</div>'
          '<div class="ap-kv"%s><div class="ap-k"><div class="ap-l">合计（吨）</div><div class="ap-n">%s</div></div>'
          '<div class="ap-k"><div class="ap-l">金额（元）</div><div class="ap-n">%s</div></div>'
          '<div class="ap-k"><div class="ap-l">付款</div><div class="ap-v">先款后货</div></div></div>'
          '<div class="ap-by"%s>刘建国 提交 · 10-25 09:12 · 业务经理 杨晓锋</div></div>') % (dn(4), dn(8), fm(TONS, 3), fm(AMT, 2), dn(1))
    h += '<div class="ap-sp" style="margin-top:0">'
    for s in SPECS[:2]:
        h += '<div class="ap-spr"><span>%s<span class="ap-spw">%s 吨</span></span><span class="ap-spp">%s<span class="ap-spu">元/吨</span></span></div>' % (s[0], fm(s[1], 3), fm(s[2], 2))
    h += '<div class="ap-spm">另 2 个规格 ›</div></div>'
    h += ('<div class="c1sum"%s><div class="c1g-row"><span class="c1g-label">毛利</span><span class="c1g-num">%s<span class="c1g-unit">元</span></span>'
          '<span class="c1g-est">暂估</span><span class="c1g-rate">%s%%</span></div></div>') % (dn(9), fm(GROSS, 2), fm(RATE, 2))
    h += ('<div class="c1act"%s><div class="c1go"%s>看详情 ›</div><div class="pbtn rej">驳回</div><div class="pbtn c1pass">通过</div></div></div>') % (dn(4), dn(3))
    h += '<div class="abn-fold"%s><span>正常单 2 张</span><span>展开 ›</span></div>' % dn(7)
    h += '<div class="abn-one">逐张看</div>'
    h += '<div class="fill"></div></div></div>'
    h += tabbar('before') + '</div>'
    return h


# ---------------- 渲染 ----------------
def shot(html, name, w, h):
    p = os.path.join(OUT, name + '.html')
    io.open(p, 'w', encoding='utf-8').write(html)
    png = os.path.join(OUT, name + '.png')
    if os.path.exists(png):
        os.remove(png)
    subprocess.run(['perl', '-e', 'alarm 120; exec @ARGV', CH, '--headless=new', '--disable-gpu', '--hide-scrollbars',
                    '--force-device-scale-factor=2', '--window-size=%d,%d' % (w, h), '--screenshot=' + png, '--virtual-time-budget=3000',
                    'file://' + p], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return png


def autocrop(png, pad=0):
    """窗口比内容高时，按右下角底色裁掉多余空白。"""
    im = Image.open(png).convert('RGB')
    bg = im.getpixel((im.width - 1, im.height - 1))
    w, h = im.size
    y = h - 1
    px = im.load()
    while y > 0 and all(px[x, y] == bg for x in range(0, w, 7)):
        y -= 1
    im.crop((0, 0, w, min(h, y + 1 + pad * 2))).save(png)


BADGE_JS = '''
<script>
(function(){
  var cs=document.querySelectorAll('.col');
  cs.forEach(function(col){
    var ph=col.querySelector('.phone'); if(!ph) return;
    var side=col.getAttribute('data-side')||'right';
    var pr=ph.getBoundingClientRect(), cr=col.getBoundingClientRect();
    var els=[].slice.call(ph.querySelectorAll('[data-n]'));
    var items=els.map(function(e){var r=e.getBoundingClientRect();return {n:e.getAttribute('data-n'),y:r.top+r.height/2-cr.top,x0:r.left-cr.left,x1:r.right-cr.left}});
    items.sort(function(a,b){return a.y-b.y});
    var last=-99;
    items.forEach(function(it){
      var y=Math.max(it.y,last+30); last=y;
      var b=document.createElement('div'); b.className='badge'; b.textContent=it.n;
      var bx=side==='right'?(pr.right-cr.left+20):(pr.left-cr.left-44);
      b.style.left=bx+'px'; b.style.top=(y-12)+'px'; col.appendChild(b);
      var ln=document.createElement('div'); ln.className='bl';
      var x1=side==='right'?(pr.right-cr.left+4):(pr.left-cr.left-4);
      var xa=side==='right'?(pr.right-cr.left+20):(pr.left-cr.left-20);
      ln.style.left=Math.min(x1,xa)+'px'; ln.style.width=Math.abs(x1-xa)+'px'; ln.style.top=(y)+'px';
      col.appendChild(ln);
    });
  });
})();
</script>
'''
STAGE_CSS = '''
body{padding:0}
.stage{padding:32px 40px 40px}
.h1{font-size:22px;font-weight:700;color:#21201c}
.sub{font-size:14px;color:#63635e;margin-top:6px;line-height:1.6}
.row{display:flex;align-items:flex-start;gap:0;margin-top:24px}
.col{position:relative;padding:0 52px}
.badge{position:absolute;width:24px;height:24px;border-radius:50%;background:#1F5A5C;color:#fff;font-size:12px;font-weight:700;line-height:24px;text-align:center;z-index:50}
.bl{position:absolute;height:0;border-top:0.5px solid #1F5A5C;z-index:49}
.leg{width:420px;margin-left:20px;font-size:13px;color:#21201c;line-height:1.55}
.leg h3{font-size:15px;margin-bottom:8px}
.leg table{border-collapse:collapse;width:100%}
.leg td,.leg th{padding:7px 8px;text-align:left;vertical-align:top;border-bottom:0.5px solid #cfceca}
.leg th{font-size:12px;color:#63635e;font-weight:600}
.leg td.n{width:30px}
.leg td.n b{display:inline-block;width:22px;height:22px;border-radius:50%;background:#1F5A5C;color:#fff;text-align:center;line-height:22px;font-size:12px}
.capb{font-size:14px;font-weight:600;color:#21201c;text-align:center;margin-top:14px}
.caps{font-size:12px;color:#63635e;text-align:center;margin-top:2px}
'''

RULES = [
    (1, '不用中点「·」', '撤回卡「提交 · 时间」、封面带「提交 · 时间 · 业务经理」共 3 处「·」', '改成「提交于 10-25 08:40」；业务经理另放右侧，不串'),
    (2, '不加冗余解释', '本屏已无教人怎么填的灰字；仅剩撤回卡的后果警示', '后果警示按 1.16 原样保留，不新增、不删减；本条在本屏无新落点'),
    (3, '文案贴人群、不造词', '「看详情 ›」', '本屏只落一处：「查看 ›」；整张对照表待审核裁，不扩范围'),
    (4, '全部换 Radix 色并按规范', '封面带 #5C646B 自配灰、琥珀 #7A6540 等散色；驳回键近不透明深红渐变', '页面、卡片、封面带底色一律保持改前实机原色；文字与线用 sand 阶；通过取青瓷 Alpha 阶；驳回取 red Alpha 阶玻璃，字 red-11'),
    (5, '嵌套同心圆角', '卡 36/44、内块 12、数格卡 40，没有对应关系', '六档 44/32/999/16/24/8：卡 44、内块 16、今日卡和数格卡 32、药丸 999；内=外−边距'),
    (6, '线条 0.5px', '多处 1rpx 实线（折线、数格竖线、分隔线）', '分隔线与竖线统一 0.5px，取 sand Alpha 阶；无实心粗线'),
    (7, '少动画；要加 250ms ease-out', '静态图无落点', '「展开 ›」折叠行、药丸按压：新增一律 250ms ease-out；已定稿动效不动'),
    (8, '字号 ≤4 种，最小 12px', '20/22/24/26/28/30/32/40/44rpx 共 9 档，最小 20rpx（10px）', '24/28/32/40 四档＋56 展示数字；最小 24rpx（12px）；底栏完全照改前实机（22rpx 字、徽标、药丸），不改'),
    (9, '少让用户做判断', '毛利排在规格行之后，要往下找', '毛利、毛利率前置到封面带下方；驳回键仍留卡上（E5d P001 定稿），不挪'),
    (10, '少圆角阴影；左色条改圆点', '撤回原因左 6rpx 色条；每层各写一套阴影', '色条改 8px 圆点；阴影收成 --sh-glass 材质变量，装饰阴影清零；底栏不动'),
]


def build_p3():
    css, aft = page_after('sand')
    bef = page_before()
    leg = '<div class="leg"><h3>十条规矩在图上的落点（编号对应两边屏外圆标）</h3><table><tr><th></th><th>规矩 / 改前</th><th>改后落点</th></tr>'
    for n, nm, bf, af in RULES:
        leg += '<tr><td class="n"><b>%d</b></td><td><b style="background:none;color:#21201c;width:auto">%s</b><br><span style="color:#63635e">%s</span></td><td>%s</td></tr>' % (n, nm, bf, af)
    leg += '</table></div>'
    html = ('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>问113-P3 审批页改前改后</title><style>%s%s%s%s%s%s</style></head><body><div class="stage">'
            '<div class="h1">问113-P3　审批页　改前｜改后（十条全落）</div>'
            '<div class="sub">改前照实机当前样式；改后同一屏、同一批数据。圆标编号＝规矩编号，只在屏外。示例数为编的示意，毛利由吨×单价−FIFO 批次成本算出。</div>'
            '<div class="row"><div class="col" data-side="left">%s<div class="capb">改前（实机当前）</div></div>'
            '<div class="col" data-side="right">%s<div class="capb">改后（十条全落）</div></div>%s</div></div>%s</body></html>') % (
        TOK_SAND, BASE_CSS, STAGE_CSS, R(before_css()), R(css), '', bef, aft, leg, BADGE_JS)
    return html


TOK_SAND = tokens('sand')
TOK_SAGE = tokens('sage')


def build_p1():
    css, a1 = page_after('sand', badges=False)
    css2, a2 = page_after('sage', badges=False)
    a2 = a2.replace('class="phone A"', 'class="phone A sg2"')
    # sage 版：用 .SG 作用域覆盖 --n*
    sage_vars = ''.join('--n%d:%s;--na%d:%s;' % (k, to_hex6(SOL['sage'][k]), k, rgba_css(hex_rgba(ALP['sage'][k]))) for k in range(1, 13))
    sage_vars += '--sh-ring:0 0 0 0.5px var(--na5);'
    sw = lambda nm, neu: ('<div class="sw">' + ''.join('<i style="background:%s" title="%s-%d"></i>' % (to_hex6(SOL[neu][k]), nm, k) for k in range(1, 13)) + '</div>' +
                          '<div class="swl">' + ''.join('<em>%s</em>' % to_hex6(SOL[neu][k])[1:] for k in range(1, 13)) + '</div>')
    note = ('<div class="leg"><h3>推荐 sand（暖灰）</h3><table>'
            '<tr><td>现状</td><td>全站底色与文字是暖灰（#F6F5F2、#766F65、#2A251C），青瓷是偏蓝的冷绿</td></tr>'
            '<tr><td>sand</td><td>色相偏黄，与现有暖灰相连，换阶不产生冷暖断层；青瓷贴在 sand 上对比更清楚</td></tr>'
            '<tr><td>sage</td><td>色相偏绿，与青瓷同族，青瓷玻璃与灰底的差别变小，选中态与按钮发闷</td></tr>'
            '<tr><td>建议</td><td>采用 sand；sage 只留作对照，不进落地</td></tr></table></div>')
    p1css = ('.sg2{%s}' % sage_vars) + '''
.sw{display:flex;margin-top:18px;border-radius:8px;overflow:hidden;box-shadow:0 0 0 0.5px rgba(0,0,0,.15)}
.sw i{flex:1;height:26px;display:block}
.swl{display:flex;margin-top:4px}
.swl em{flex:1;font-style:normal;font-size:12px;color:#63635e;text-align:center;letter-spacing:-.3px}
'''
    html = ('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>问113-P1 sand对sage</title><style>%s%s%s%s%s</style></head><body><div class="stage">'
            '<div class="h1">问113-P1　中性灰　sand ｜ sage　（审批页首屏，同一屏）</div>'
            '<div class="sub">两屏的页面、卡片、底栏、封面带底色都是改前实机原色；sand 与 sage 只差文字与细线所用的中性灰阶，完整十二阶见屏外色条。</div>'
            '<div class="row"><div class="col">%s%s<div class="capb">sand（暖灰）　推荐</div></div>'
            '<div class="col">%s%s<div class="capb">sage（偏绿灰）　对照</div></div>%s</div></div></body></html>') % (
        TOK_SAND, BASE_CSS, STAGE_CSS, R(css), R(p1css), a1, sw('sand', 'sand'), a2, sw('sage', 'sage'), note)
    return html


USE = {
    1: 'K 页底（几乎不用，底色仍是中性）',
    2: '降级帧次档底（.lite --kbc）',
    3: '降级帧雾档（--kbf）；A3 作玻璃淡染',
    4: '降级帧选中（--kbs）；A4 作按钮下层染色',
    5: '降级帧主档（--kbp）；A5 作药丸染色层',
    6: '青瓷细线；A6 作 0.5px 描边',
    7: '芯片描边',
    8: '玻璃染色层（现值 rgba(92,170,172)）；A8 作染色玻璃主色',
    9: '实色按钮（本项目极少用实色，按规矩不做实心块）；现值 #429296',
    10: '按下态',
    11: '青瓷文字、图标（现值 #1F5A5C，218 处）',
    12: '高对比标题',
}


def build_p2():
    rows = ''
    for k in range(1, 13):
        anc = k in (8, 9, 11)
        tl = to_hex6(SOL['teal'][k])
        ca = CELA[k]
        ta = hex_rgba(ALP['teal'][k])
        rows += ('<tr%s><td class="k">%d</td>'
                 '<td class="sw"><i style="background:%s"></i></td><td class="hx">%s%s</td>'
                 '<td class="sw chk"><i style="background:%s"></i></td><td class="hx">#%02X%02X%02X%02X<br><span>叠白误差 %d</span></td>'
                 '<td class="sw"><i style="background:%s"></i></td><td class="hx">%s</td>'
                 '<td class="sw chk"><i style="background:%s"></i></td><td class="hx">%s</td>'
                 '<td class="us">%s</td></tr>') % (
            ' class="anc"' if anc else '', k,
            CEL[k], CEL[k], '<br><span>锚点（现值）</span>' if anc else '',
            rgba_css(ca), ca[0], ca[1], ca[2], round(ca[3] * 255), CELA_ERR[k],
            tl, tl,
            rgba_css(ta), ALP['teal'][k].upper().replace('#', '#'),
            USE[k])
    # 染色玻璃示例：用 A3 A5 A8 染在 sand 底上
    demo = ''
    for k, nm in ((3, '淡染 A3'), (5, '药丸 A5'), (8, '主色 A8')):
        demo += ('<div class="gl" style="background:linear-gradient(158deg,var(--ca%d),rgba(255,255,255,.55));box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 0 0 0.5px var(--ca%d)"><b>%s</b><span style="color:var(--c11)">青瓷 11 阶字</span></div>' % (k, min(k + 3, 12), nm))
    css = '''
body{padding:36px 44px;background:var(--n2)}
.h1{font-size:22px;font-weight:700;color:var(--n12)}
.sub{font-size:14px;color:var(--n11);margin:6px 0 18px;line-height:1.6}
table.p{border-collapse:collapse;background:#fff;border-radius:16px;overflow:hidden;box-shadow:var(--sh-glass)}
table.p th{font-size:12px;color:var(--n11);font-weight:600;padding:10px 10px;text-align:left;background:var(--n3)}
table.p td{padding:8px 10px;border-top:0.5px solid var(--na6);vertical-align:middle;font-size:13px;color:var(--n12)}
td.k{font-weight:700;width:30px;text-align:center}
td.sw{width:92px}
td.sw i{display:block;height:36px;border-radius:8px;box-shadow:0 0 0 0.5px var(--na6)}
td.chk i{background-image:linear-gradient(45deg,#ddd 25%%,transparent 25%%,transparent 75%%,#ddd 75%%),linear-gradient(45deg,#ddd 25%%,transparent 25%%,transparent 75%%,#ddd 75%%);background-size:10px 10px;background-position:0 0,5px 5px;background-color:#fff}
td.hx{font-family:ui-monospace,Menlo,monospace;font-size:12px;width:128px;line-height:1.35}
td.hx span{font-family:-apple-system,"PingFang SC",sans-serif;font-size:12px;color:var(--n11)}
td.us{width:360px;font-size:13px;line-height:1.5}
tr.anc td{background:rgba(92,170,172,.08)}
.demo{display:flex;gap:16px;margin-top:22px;padding:22px;border-radius:24px;background:var(--n2);position:relative;overflow:hidden}
.demo:before{content:"";position:absolute;left:-40px;top:-40px;width:260px;height:200px;background:radial-gradient(circle,var(--ca6),transparent 68%%)}
.gl{position:relative;flex:1;height:96px;border-radius:24px;display:flex;flex-direction:column;justify-content:center;padding:0 22px;gap:6px}
.gl b{font-size:16px;color:var(--n12)}
.gl span{font-size:13px}
.note{font-size:12px;color:var(--n11);margin-top:14px;line-height:1.7}
''' .replace('%%', '%')
    html = ('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>问113-P2 celadon12阶色板</title><style>%s%s</style></head><body>'
            '<div class="h1">问113-P2　青瓷 celadon 自定义十二阶＋Alpha 阶　并排 Radix teal</div>'
            '<div class="sub">B 方案：现值 #5CAAAC 定第 8 阶、#429296 定第 9 阶、#1F5A5C 定第 11 阶（带底色行）；其余阶按 teal 明度曲线、青瓷色相与饱和补齐。Alpha 阶透明度取 teal 官方 Alpha，基色对白底反解，叠白还原实色阶。</div>'
            '<table class="p"><tr><th>阶</th><th colspan="2">celadon 实色</th><th colspan="2">celadon Alpha</th><th colspan="2">teal 实色（对照）</th><th colspan="2">teal Alpha（对照）</th><th>用途（方案 4.2）</th></tr>%s</table>'
            '<div class="demo">%s</div>'
            '<div class="note">染色玻璃只用 Alpha 阶 A3～A8，实色阶只给文字和细线；第 8～11 阶比 teal 更深更灰（青瓷现值本来更沉），与 teal 的明度差在这几阶超过 3。</div>'
            '</body></html>') % (TOK_SAND, css, rows, demo)
    return html


def main():
    out = {}
    h1 = build_p1(); p = shot(h1, '问113-P1-sand对sage', 1480, 1700); autocrop(p); out['P1'] = p
    h2 = build_p2(); p = shot(h2, '问113-P2-celadon12阶色板', 1180, 1500); autocrop(p); out['P2'] = p
    h3 = build_p3(); p = shot(h3, '问113-P3-审批页改前改后', 1760, 2400); autocrop(p); out['P3'] = p
    json.dump({'CEL': CEL, 'CELA': {k: list(v) for k, v in CELA.items()}, 'CELA_ERR': CELA_ERR, 'hue': CEL_HUE}, io.open(os.path.join(SRC, 'celadon.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    for k, v in out.items():
        print(k, v, hashlib.md5(open(v, 'rb').read()).hexdigest())


if __name__ == '__main__':
    main()
