# -*- coding: utf-8 -*-
# 同类-问078/079：改前（主仓真渲染）｜改后（已落地的取集成克隆真渲染；未落地的在同一份真渲染上注入拟改 CSS），截卡片区拼两栏
import io, os, re, sys, json, base64, subprocess, hashlib
from PIL import Image, ImageDraw
sys.path.insert(0, '/Users/machao/Desktop/小程序-新主体/docs/设计/拍照识别-20261017/_src')
import html as H
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
SP = '/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/t78/'
UD = '/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/p078/ud2'
OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='
# 示意照片：纸面单据放在深色台面上（仅作「有图」示意，真机为用户拍的照片）
def paper(portrait=False):
    w, h = (164, 232) if portrait else (200, 200)
    im = Image.new('RGB', (w, h), (118, 112, 100)); d = ImageDraw.Draw(im)
    d.rectangle([w*.16, h*.1, w*.84, h*.92], fill=(246, 242, 232))
    for i in range(7): d.rectangle([w*.24, h*(.18+i*.1), w*(.5+(i%3)*.12), h*(.18+i*.1)+4], fill=(70,76,82))
    b = io.BytesIO(); im.save(b, 'PNG'); return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()
def put_photo(s, marker, n=1, portrait=False):
    i = s.index(marker); ph = paper(portrait)
    for _ in range(n):
        j = s.index('src="' + GIF + '"', i)
        s = s[:j] + 'src="' + ph + '"' + s[j + len('src="' + GIF + '"'):]
        i = j + 10
    return s
RECT = '''<script>window.addEventListener("load",function(){setTimeout(function(){var e=%s;var r=e.getBoundingClientRect();var d=document.createElement("div");d.id="__r";d.style.display="none";d.textContent=JSON.stringify([r.left,r.top+window.scrollY,r.width,r.height,document.documentElement.scrollHeight]);document.body.appendChild(d)},100)})</script>'''
def shot(htmlpath, sel, png, w=750, pad=0):
    s = io.open(htmlpath, encoding='utf-8').read() + '<style>*{animation:none!important;transition:none!important}[data-wx="image"]:not(.pp-ithumb){background:transparent!important}</style>'
    tmp = htmlpath[:-5] + '.r.html'
    io.open(tmp, 'w', encoding='utf-8').write(s + RECT % sel)
    r = subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--user-data-dir=' + UD, '--hide-scrollbars', '--force-device-scale-factor=1',
        '--window-size=%d,2400' % w, '--virtual-time-budget=2500', '--dump-dom', 'file://' + tmp], capture_output=True, text=True, timeout=120)
    m = re.search(r'<div id="__r"[^>]*>(.*?)</div>', r.stdout, re.S)
    x, y, ww, hh, sh = json.loads(H.unescape(m.group(1)))
    io.open(tmp, 'w', encoding='utf-8').write(s)
    full = htmlpath[:-5] + '.full.png'
    H2 = int(sh) + 40
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--user-data-dir=' + UD, '--hide-scrollbars', '--force-device-scale-factor=1',
        '--window-size=%d,%d' % (w, H2), '--virtual-time-budget=2500', '--screenshot=' + full, 'file://' + tmp], capture_output=True, timeout=120)
    os.remove(tmp)
    im = Image.open(full).convert('RGB')
    box = (0, max(0, int(y - pad)), w, min(im.height, int(y + hh + pad)))
    im.crop(box).save(png)
    return box
