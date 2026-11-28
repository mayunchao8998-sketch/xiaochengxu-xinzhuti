#!/usr/bin/env python3
# 问018：对照拼图脚本。「改前」半边（样稿）取自旧拼图原样不动，「改后」半边用 lab/render_aipage.js 的新渲染重拼；压测图为 320pt｜430pt 两栏。
# 用法：python3 lab/compose_aipage_pairs.py <渲染目录> <对照图目录>   （改前改后需对照图目录里已有旧拼图，右半起点见 PAIRS）
import sys
from PIL import Image
R, D = sys.argv[1], sys.argv[2]
# 名称: (改后起点x, 画布高, [帧...])；帧宽 750，高超画布按比例缩，件间距 40
PAIRS = {'P81-今天先办-改前改后': (1688, 2400, ['today']), 'P82-我的数-改前改后': (1954, 2400, ['mine']),
         'P83-问AI-改前改后': (1164, 2400, ['ask']), 'P88-lite降级-改前改后': (2611, 2000, ['today-lite', 'mine-lite', 'ask-lite'])}
STRESS = {'P81-今天先办-压测': 'today', 'P82-我的数-压测': 'mine', 'P83-问AI-压测': 'ask'}
def fit(im, H):
    if im.height <= H: return im
    return im.resize((round(im.width * H / im.height), H), Image.LANCZOS)
for name, (x0, H, frames) in PAIRS.items():
    old = Image.open(f'{D}/{name}.png').convert('RGB')
    bg = old.getpixel((x0 - 6, 6))
    pieces = [fit(Image.open(f'{R}/{k}.png').convert('RGB'), H) for k in frames]
    W = x0 + sum(p.width for p in pieces) + 40 * len(pieces)
    out = Image.new('RGB', (W, H), bg)
    out.paste(old.crop((0, 0, x0, min(H, old.height))), (0, 0))
    x = x0
    for p in pieces:
        out.paste(p, (x, 0)); x += p.width + 40
    out.save(f'{D}/{name}.png'); print(name, out.size)
for name, k in STRESS.items():
    old = Image.open(f'{D}/{name}.png').convert('RGB')
    bg = old.getpixel((660, 6))
    a, b = Image.open(f'{R}/stress-{k}-320pt.png').convert('RGB'), Image.open(f'{R}/stress-{k}-430pt.png').convert('RGB')
    out = Image.new('RGB', (a.width + 40 + b.width, max(a.height, b.height)), bg)
    out.paste(a, (0, 0)); out.paste(b, (a.width + 40, 0))
    out.save(f'{D}/{name}.png'); print(name, out.size)
