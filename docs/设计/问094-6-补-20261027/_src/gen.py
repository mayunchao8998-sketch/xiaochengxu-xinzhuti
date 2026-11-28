# -*- coding: utf-8 -*-
# 问094-6-补：03 比较期芯片带天数、07 空期四格统一「本期无出库」。底色、字号、玻璃取自 pages/report/index.wxss 与 app.wxss 现状。
import io, os, re, subprocess
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.dirname(HERE)
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
FONT = '/System/Library/Fonts/Hiragino Sans GB.ttc'
def px(css): return re.sub(r'(-?[\d.]+)rpx', lambda m: '%.2fpx' % (float(m.group(1)) * 0.52), css)
CSS = px('''
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:390px;height:760px;font-family:-apple-system,"PingFang SC","Hiragino Sans GB",sans-serif;font-variant-numeric:tabular-nums;color:#1F1E1D;
 background:linear-gradient(165deg,#F2F0EC 0%,#EAE7E2 58%,#E3DFD8 100%);-webkit-font-smoothing:antialiased;overflow:hidden}
.bar{height:44px;padding:14px 20px 0;font-size:14px;font-weight:600;display:flex;justify-content:space-between}
.nav{height:44px;text-align:center;line-height:44px;font-size:17px;font-weight:600}
.page{padding:8rpx 32rpx 0}
.seg{display:flex;border-radius:44rpx;padding:8rpx;margin:0 0 32rpx;background:rgba(118,112,104,.12)}
.s{flex:1;text-align:center;font-size:28rpx;font-weight:500;color:#766F65;padding:16rpx 0;border-radius:32rpx}
.s.on{color:#2A251C;font-weight:600;background:#fff;box-shadow:0 6rpx 20rpx rgba(60,50,40,.12),0 0 0 1rpx rgba(60,50,40,.04)}
.stamps{display:flex;flex-wrap:wrap;margin:0 0 24rpx}
.stp{font-size:24rpx;color:#3D3A35;padding:8rpx 24rpx;margin:0 16rpx 16rpx 0;border-radius:32rpx;background:rgba(255,255,255,.62);box-shadow:inset 0 1rpx 0 rgba(255,255,255,.9),0 0 0 1rpx rgba(120,108,92,.16)}
.stp.warn{color:#96601F;font-weight:500;background:linear-gradient(158deg,rgba(196,142,58,.30) 0%,rgba(196,142,58,.14) 55%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 1rpx 0 rgba(255,255,255,.7),inset 0 0 0 1rpx rgba(150,96,31,.30),0 2rpx 6rpx rgba(150,96,31,.18)}
.stp.cel{color:#2F5E60;font-weight:500;background:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 55%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 1rpx 0 rgba(255,255,255,.7),inset 0 0 0 1rpx rgba(66,146,150,.30),0 2rpx 6rpx rgba(66,146,150,.20)}
.grid{display:flex;flex-wrap:wrap;justify-content:space-between}
.kc{width:calc(50% - 10rpx);padding:32rpx 32rpx 24rpx;margin-bottom:24rpx;border-radius:32rpx;background:linear-gradient(180deg,rgba(255,255,255,.72),rgba(255,255,255,.54) 55%,rgba(255,255,255,.46));
 box-shadow:inset 0 2rpx 0 #fff,inset 0 0 0 2rpx rgba(255,255,255,.78),0 0 0 1rpx rgba(120,108,92,.16),0 20rpx 60rpx -12rpx rgba(60,50,40,.10)}
.kl{font-size:24rpx;color:#766F65}
.kv{white-space:nowrap;font-size:56rpx;font-weight:600;color:#2A251C;letter-spacing:-1rpx;margin-top:8rpx;line-height:1.15}
.ku{font-size:24rpx;font-weight:400;color:#766F65;margin-left:8rpx}
.kd{font-size:24rpx;font-weight:600;color:#766F65;margin-top:16rpx}
.kd span{display:block;white-space:nowrap}.kdl{font-weight:400;margin-bottom:8rpx}
.dn{color:#9A4E3E}.up{color:#4E6B52}
''')
def page(stamps, cards):
    st = ''.join('<span class="stp %s">%s</span>' % (c, t) for c, t in stamps)
    gr = ''.join('<div class="kc"><div class="kl">%s</div><div class="kv">%s%s</div><div class="kd %s"><span class="kdl">%s</span><span class="kdv">%s</span></div></div>' % c for c in cards)
    return '<!doctype html><meta charset="utf-8"><style>%s</style><div class="bar"><span>14:30</span><span>100%%</span></div><div class="nav">经营报告</div><div class="page"><div class="seg"><div class="s">本周</div><div class="s">上周</div><div class="s on">本月</div><div class="s">自选</div></div><div class="stamps">%s</div><div class="grid">%s</div></div>' % (CSS, st, gr)
def shoot(html, name):
    hp = os.path.join(HERE, name + '.html'); io.open(hp, 'w', encoding='utf-8').write(html)
    out = os.path.join(HERE, name + '.png')
    subprocess.run(['perl', '-e', 'alarm 60; exec @ARGV', CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2', '--window-size=390,760', '--screenshot=' + out, 'file://' + hp], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
    return out
def comp(old, new, name):
    a, b = Image.open(old).convert('RGB'), Image.open(new).convert('RGB'); w, h = a.size; gap = 24; top = 56
    cv = Image.new('RGB', (w * 2 + gap * 3, h + top + gap), (236, 233, 227)); d = ImageDraw.Draw(cv); ft = ImageFont.truetype(FONT, 28)
    d.text((gap, 12), '改前', font=ft, fill=(90, 94, 98)); d.text((gap * 2 + w, 12), '改后', font=ft, fill=(45, 120, 116))
    cv.paste(a, (gap, top)); cv.paste(b, (gap * 2 + w, top)); cv.save(os.path.join(OUT, name + '.png'))
CW = '比上月同期'
# 03：月末本月 31 天比上月 30 天（服务端 periods：月中两边等天数，只有月末才不等）
cards3 = [('毛利（元，未扣资金）', '4,820.00', '', 'up', CW, '−9,628.40'), ('毛利率', '6.2', '<span class="ku">%</span>', 'dn', CW, '−1.3 个百分点'), ('出库吨', '78.300', '<span class="ku">吨</span>', 'dn', CW, '−652.400 吨'), ('销售额', '77.742', '<span class="ku">万</span>', 'dn', CW, '−592.115 万')]
cards3 = [(l, v, u, c, a, b) for (l, v, u, c, a, b) in [(x[0], x[1], x[2], 'dn', x[4], x[5]) for x in cards3]]
def fix(cs): return [(l, v, u, c, a, b) for (l, v, u, c, a, b) in cs]
# 模板顺序：label, val, unit, cls, cmpL, cmpV
before3 = [('stp', '截至 10-03 18:00（北京时间）')]
after3 = [('', '截至 10-31 18:00（北京时间）'), ('cel', '本期 10-01～10-31　31 天'), ('warn', '比较期 09-01～09-30　30 天')]
def tmpl(cs): return [(c[0], c[1], c[2], c[3], c[4], c[5]) for c in cs]
cards3 = [('毛利（元，未扣资金）', '4,820.00', '', 'dn', CW, '−9,628.40'), ('毛利率', '6.2', '<span class="ku">%</span>', 'dn', CW, '−1.3 个百分点'), ('出库吨', '78.300', '<span class="ku">吨</span>', 'dn', CW, '−652.400 吨'), ('销售额', '77.742', '<span class="ku">万</span>', 'dn', CW, '−592.115 万')]
o = shoot(page([('', '截至 10-31 18:00（北京时间）')], cards3), 'p03-old'); n = shoot(page(after3, cards3), 'p03-new'); comp(o, n, '问094-6-03-比较期芯片带天数')
# 07：空期无出库
CW2 = '比上月同期'
cards7o = [('毛利（元，未扣资金）', '0.00', '', 'dn', CW2, '−96,284.00'), ('毛利率', '—', '', '', CW2, '—'), ('出库吨', '0.000', '<span class="ku">吨</span>', 'dn', CW2, '−730.700 吨'), ('销售额', '0.000', '<span class="ku">万</span>', 'dn', CW2, '−670.857 万')]
cards7n = [('毛利（元，未扣资金）', '0.00', '', '', '', '本期无出库'), ('毛利率', '—', '', '', '', '本期无出库'), ('出库吨', '0.000', '<span class="ku">吨</span>', '', '', '本期无出库'), ('销售额', '0.000', '<span class="ku">万</span>', '', '', '本期无出库')]
st7 = [('', '截至 10-03 18:00（北京时间）')]
o = shoot(page(st7, cards7o), 'p07-old'); n = shoot(page(st7, cards7n), 'p07-new'); comp(o, n, '问094-6-07-空期四格本期无出库')
for f in os.listdir(HERE):
    if f.startswith('p0') and f.endswith('.png'): os.rename(os.path.join(HERE, f), os.path.join(HERE, f))
