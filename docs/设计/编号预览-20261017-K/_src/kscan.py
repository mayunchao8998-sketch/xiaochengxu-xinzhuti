# -*- coding: utf-8 -*-
# 青瓷渐变与胶囊玻璃扫描（问029 追加）：
#  计数一：青瓷色 rgba 不透明度 > .45（含 background 里的实青 hex），改后须为 0
#  计数二：胶囊缺 ::after 亮边（inset 8px 0 8px -6px 白），改后须为 0（lite 降级帧按 V2-17 --af:none 不计，单列）
import io, re, os, sys, glob, json
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_tmp')
RGBA = re.compile(r'rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\.\d+|\d+(?:\.\d+)?)\s*\)')
HEXBG = re.compile(r'background(?:-color)?\s*:[^;{}]*?(#[0-9A-Fa-f]{6})\b')
def is_cyan(r, g, b): return r <= 160 and g >= r + 25 and b >= r + 25
CAPS = ['.pl', '.qp.imp', '.shcap .cap', '.excap', '.fb', '.rs .r', '.ic', '.tst.st-stuck', '.sg.on', '.tbtn', '.shb', '.fb.pri', '.rembtn']
def style_of(h):
    return ''.join(re.findall(r'<style[^>]*>(.*?)</style>', h, re.S))
def count1(css):
    n = []
    for m in RGBA.finditer(css):
        r, g, b, a = int(m.group(1)), int(m.group(2)), int(m.group(3)), float(m.group(4))
        if is_cyan(r, g, b) and a > .45: n.append(m.group(0))
    for m in HEXBG.finditer(css):
        h = m.group(1); r, g, b = int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)
        if is_cyan(r, g, b): n.append(h)
    return n
EDGE = re.compile(r'inset 8(?:px|rpx) 0 8(?:px|rpx) -6(?:px|rpx) rgba\(255,255,255,\.95\)')
def rules(css):
    return re.findall(r'([^{}]+)\{([^{}]*)\}', css)
def has_edge(css, sel):
    # 某选择器（拆开逗号）有 ::after 规则带亮边
    for s, body in rules(css):
        for x in s.split(','):
            x = x.strip()
            if x.endswith('::after') and x[:-7].strip().endswith(sel) and EDGE.search(body) and 'display:none' not in body: return True
    return False
def present(h, sel):
    body = re.sub(r'<style[^>]*>.*?</style>', '', h, flags=re.S)
    cls = [c for c in re.findall(r'\.([\w-]+)', sel)]
    for m in re.finditer(r'class="([^"]*)"', body):
        have = m.group(1).split()
        if all(c in have for c in cls): return True
    return False
if __name__ == '__main__':
    tot1 = tot2 = lite2 = 0; det1 = {}; det2 = {}
    for f in sorted(glob.glob(D + '/s*/*.html')):
        h = io.open(f, encoding='utf-8').read(); b = os.path.basename(f)
        if '__before' in b: continue
        css = style_of(h)
        if 'kslide' not in css and '--kp1' not in css and 'kfade' not in css: continue
        c1 = count1(css.split('/*K*/')[-1] if '/*K*/' in css else css[-6000:] if False else css)
        # 只数 K 覆盖层：覆盖层是最后一个 <style>
        last = re.findall(r'<style[^>]*>(.*?)</style>', h, re.S)[-1]
        c1 = count1(last)
        if c1: det1[b] = len(c1); tot1 += len(c1)
        lite = '-lite' in b or '.lite' in last
        miss = []
        if '/s3/' in f.replace(os.sep, '/'):
            for mm in re.finditer(r'data-k="1"\s+class="([^"]*)"', h):
                sel = '.' + '.'.join(mm.group(1).split())
                if not has_edge(last, sel): miss.append(sel)
        else:
            for sel in CAPS:
                if present(h, sel) and not has_edge(last, sel): miss.append(sel)
        if miss:
            if lite: lite2 += len(miss)
            else: det2[b] = miss; tot2 += len(miss)
    print('计数一 青瓷 rgba/实青 hex 不透明度>.45：%d（涉及 %d 张 html）' % (tot1, len(det1)))
    print('计数二 胶囊缺 ::after 亮边（非 lite）：%d（涉及 %d 张 html）' % (tot2, len(det2)))
    print('lite 降级帧缺亮边（按 V2-17 --af:none 不计）：%d' % lite2)
    if '-v' in sys.argv:
        print(json.dumps(det1, ensure_ascii=False)[:1500]); print(json.dumps(det2, ensure_ascii=False)[:2500])
