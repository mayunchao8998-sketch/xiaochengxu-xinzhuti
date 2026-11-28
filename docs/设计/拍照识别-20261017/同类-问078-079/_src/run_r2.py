# -*- coding: utf-8 -*-
# 退改轮：①失败块不折行（小图只写「失败」）②合成 问078-079-同类-2，青瓷加深 ③320pt 压测
import sys, io, re, os, json, subprocess, hashlib; sys.path.insert(0, '.')
from build import *
from run23 import AMBER, CSS_PAY, CSS_PLAN
import html as H
DEEP = 'radial-gradient(120%% 90%% at 16%% 0%%,rgba(255,255,255,.30),rgba(255,255,255,0) 60%%),linear-gradient(158deg,rgba(92,170,172,.45) 0%%,rgba(66,146,150,.32) 52%%,rgba(92,170,172,.22) 100%%)' % ()
DEEP = DEEP.replace('%%', '%')
GL = 'inset 0 0 0 2px rgba(31,90,92,.22),inset 0 2px 0 rgba(255,255,255,.55)'
CSS_P2 = ('<style>.pp-ithumb{background:%s!important;box-shadow:%s!important}'
  '.pp-bad.pp-ithumb{background:%s!important;color:#7A5A1E!important;white-space:nowrap;font-size:22px;box-shadow:inset 0 0 0 2px rgba(122,90,30,.22),inset 0 2px 0 rgba(255,255,255,.55)!important}</style>') % (DEEP, GL, AMBER)
SEL2 = "document.querySelector('.pp-inbox').closest('.card')"
def fail_short(s):
    return re.sub(r'(pp-ithumb pp-bad[^>]*>)加载失败', r'\1失败', s)
def build2():
    b = put_photo(io.open(SP + 'main_plan.html', encoding='utf-8').read(), 'class="pp-inbox"')
    a = put_photo(io.open(SP + 'int_plan.html', encoding='utf-8').read(), 'class="pp-inbox"')
    a = fail_short(a) + CSS_P2
    b += '<style>.pp-ithumb[data-wx="image"]{background:#EDE8E0}</style>'; io.open(SP + 'c2_b.html', 'w', encoding='utf-8').write(b); io.open(SP + 'c2_a.html', 'w', encoding='utf-8').write(a)
    print(shot(SP + 'c2_b.html', SEL2, SP + 'c2_b.png', pad=8), shot(SP + 'c2_a.html', SEL2, SP + 'c2_a.png', pad=8))
    print(hashlib.md5(open(SP + 'c2_b.png','rb').read()).hexdigest(), hashlib.md5(open(SP + 'c2_a.png','rb').read()).hexdigest())
# 320pt 压测：布局按 750 排、设备像素比 640/750，等价 320pt@2x（rpx 等比缩放）；B 组把失败字强制放大到 12px 等效（系统字号下限）
PROBE = '''<script>window.addEventListener("load",function(){setTimeout(function(){var o=[];document.querySelectorAll(%s).forEach(function(e){var r=document.createRange();r.selectNodeContents(e);var t={};Array.prototype.forEach.call(r.getClientRects(),function(q){t[Math.round(q.top)]=1});var b=e.getBoundingClientRect();o.push({t:(e.textContent||'').trim(),lines:Object.keys(t).length,w:Math.round(b.width),sw:e.scrollWidth,cw:e.clientWidth,fs:getComputedStyle(e).fontSize})});var d=document.createElement("div");d.id="__p";d.style.display="none";d.textContent=JSON.stringify(o);document.body.appendChild(d)},150)})</script>'''
def stress(tag, src, fsel, csel, extra, minpx):
    s = io.open(SP + src, encoding='utf-8').read() + extra
    if minpx: s += '<style>%s{font-size:%.1fpx!important}</style>' % (fsel, minpx * 750 / 320)
    s += '<style>*{animation:none!important;transition:none!important}[data-wx="image"]:not(.pp-ithumb){background:transparent!important}</style>'
    fn = SP + 's_%s.html' % tag
    io.open(fn, 'w', encoding='utf-8').write(s + PROBE % json.dumps(fsel) + RECT % csel)
    r = subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--user-data-dir=' + UD, '--hide-scrollbars', '--force-device-scale-factor=0.8533',
        '--window-size=750,2400', '--virtual-time-budget=2500', '--dump-dom', 'file://' + fn], capture_output=True, text=True, timeout=120)
    p = json.loads(H.unescape(re.search(r'<div id="__p"[^>]*>(.*?)</div>', r.stdout, re.S).group(1)))
    x, y, ww, hh, sh = json.loads(H.unescape(re.search(r'<div id="__r"[^>]*>(.*?)</div>', r.stdout, re.S).group(1)))
    full = SP + 's_%s.png' % tag
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--user-data-dir=' + UD, '--hide-scrollbars', '--force-device-scale-factor=0.8533',
        '--window-size=750,%d' % (int(sh) + 40), '--virtual-time-budget=2500', '--screenshot=' + full, 'file://' + fn], capture_output=True, timeout=120)
    im = Image.open(full).convert('RGB'); k = 640 / 750.0
    crop = im.crop((0, int(max(0, y - 8) * k), im.width, int((y + hh + 8) * k)))
    return crop, p
def run_stress():
    a2 = io.open(SP + 'c2_a.html', encoding='utf-8').read(); a3 = io.open(SP + 'c3_a.html', encoding='utf-8').read(); a5 = io.open(SP + 'c5_a.html', encoding='utf-8').read()
    cases = [('图2 待确认银行流水', 'c2_a.html', '.pp-ithumb.pp-bad', "document.querySelector('.pp-inbox').closest('.card')"),
             ('图3 客户银行流水', 'c3_a.html', '.pp-badover', "document.querySelector('.pp-thumbs')"),
             ('图5 车辆照片与轨迹', 'c5_a.html', '.trkimg.phbad', "document.querySelector('.trkw')")]
    out = []
    for i, (nm, src, fsel, csel) in enumerate(cases):
        for v, mp in (('A', 0), ('B', 12)):
            crop, p = stress('%d%s' % (i, v), src, fsel, csel, '', mp)
            out.append((nm, v, crop, p)); print(nm, v, crop.size, p)
    return out
if __name__ == '__main__':
    if sys.argv[1] == 'patch': pass
    elif sys.argv[1] == 'build': build2()
    else:
        import pickle; res = run_stress(); pickle.dump([(a, b, c.tobytes(), c.size, d) for a, b, c, d in res], open(SP + 'stress.pkl', 'wb'))
# 补丁：图3、图5 的失败字由「图片加载失败」缩为「加载失败」（字号 12px 下限时也不折行）；只改改后页
def patch():
    S3 = "document.querySelector('.pp-wrap')"
    S5 = "{getBoundingClientRect:function(){var a=document.querySelector('.psub').getBoundingClientRect(),b=document.querySelector('.trkw').getBoundingClientRect();return {left:0,top:a.top,width:750,height:b.bottom-a.top}}}"
    for n, sel in ((3, S3), (5, S5)):
        f = SP + 'c%d_a.html' % n; s = io.open(f, encoding='utf-8').read(); s = s.replace('图片加载失败', '加载失败')
        if n == 3 and 'tw:has(.pp-badover){background:none' not in s: s += '<style>.pp-tw:has(.pp-badover){background:none;box-shadow:none}</style>'
        io.open(f, 'w', encoding='utf-8').write(s)
        print(n, shot(f, sel, SP + 'c%d_a.png' % n, pad=8))
if __name__ == '__main__' and sys.argv[1] == 'patch': patch()
