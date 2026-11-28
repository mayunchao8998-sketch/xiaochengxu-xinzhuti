# -*- coding: utf-8 -*-
# 看板四幕里体积大的三张图（平遥底景、平遥城楼、乔家大院）做成 webp 文件，传云存储，运行时用 image 组件取（不进主包）。
# 平遥两张从设计生成器的 SVG 用本机 Chrome 无头渲染成透明底 PNG 再转 webp；乔家用设计已出的 webp。
# 产物：docs/设计/首屏山西古建-20261004/上云素材/（pj-ink.webp、pj-b.webp、qj.webp）。重复运行幂等。
import os, sys, re, subprocess, urllib.parse as U, shutil
from PIL import Image
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = os.path.join(root, 'docs/设计/首屏山西古建-20261004/_src')
sys.path.insert(0, src); os.chdir(src)
import gen, pj_town
gen.px = lambda c: c
out = os.path.join(root, 'docs/设计/首屏山西古建-20261004/上云素材'); os.makedirs(out, exist_ok=True)
SCALE = int(os.environ.get('B4SCALE', '2'))
def svg_of(cls, css):
    m = re.search(r'\.%s\{[^}]*?background-image:url\("data:image/svg\+xml,([^"]*)"\)' % re.escape(cls), css)
    return U.unquote(m.group(1))
def render(svg, w, h, name):
    tmp = os.path.join(out, '_t.html'); png = os.path.join(out, '_t.png')
    svg = re.sub(r'<svg ', '<svg width="%d" height="%d" preserveAspectRatio="none" ' % (w, h), svg, 1)
    open(tmp, 'w', encoding='utf-8').write('<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:transparent}</style>' + svg)
    subprocess.run([gen.CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--default-background-color=00000000',
                    '--force-device-scale-factor=%d' % SCALE, '--window-size=%d,%d' % (w, h), '--screenshot=' + png, 'file://' + tmp], capture_output=True, timeout=120)
    im = Image.open(png).convert('RGBA'); im.save(os.path.join(out, name), 'WEBP', quality=int(os.environ.get('B4Q', '80')), method=6)
    os.remove(tmp); os.remove(png)
    print(name, im.size, os.path.getsize(os.path.join(out, name)))
new = gen.new_css('live')
render(svg_of('sjh-pj', new), 580, 493, 'pj-b.webp')
render(pj_town.ink_svg(), 750, 920, 'pj-ink.webp')
shutil.copy(os.path.join(root, 'docs/设计/首屏山西古建-20261004/乔家大院原图/乔家大院-首屏.webp'), os.path.join(out, 'qj.webp'))
print('qj.webp', os.path.getsize(os.path.join(out, 'qj.webp')))
