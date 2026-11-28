# -*- coding: utf-8 -*-
"""问111-R-B：问094 经营报告半屏（v2 的 17 题）按新方向重皮肤。左栏＝问094 v1「上一版」，右栏＝新方向。只出图。"""
import io, os, re, sys, json, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import lib111r_b as L
V2 = os.path.join(L.ROOT, 'docs', '设计', '问094-经营报告半屏详情-20261024', 'v2')
sys.path.insert(0, os.path.join(V2, '_src'))
from sheets3 import *
from home2 import home_html

import inspect, v3lib, sheets3
_EST = v3lib.est
def _est(s, px, bold=False):
    m = {11: 13, 10: 12, 15: 14, 18: 16, 21: 20, 16: 16, 14: 14, 13: 14, 12: 12}
    return _EST(s, m.get(px, px), bold) * 1.07
v3lib.est = _est
for _n, _a, _b in (('chart_div', 'R = 66', 'R = 92'), ('chart_hbar', 'R = 70', 'R = 92')):
    _src = inspect.getsource(getattr(v3lib, _n)).replace(_a, _b).replace('labw=56', 'labw=68')
    exec(_src, v3lib.__dict__)
    setattr(sheets3, _n, getattr(v3lib, _n))
    for _m in list(sys.modules.values()):
        if _m is not None and getattr(_m, _n, None) is not None and _m.__name__ in ('sheets3', 'sheets2', 'v3lib'):
            setattr(_m, _n, getattr(v3lib, _n))
globals()['chart_div'] = v3lib.chart_div; globals()['chart_hbar'] = v3lib.chart_hbar
from PIL import Image, ImageDraw, ImageFont
OUT = L.OUTDIR
OLD = os.path.join(V2, '_上一版')
HT = os.path.join(HERE, 'html_b'); os.makedirs(HT, exist_ok=True)
GLASS = io.open(L.SHARED_CSS, encoding='utf-8').read()
FR = [('正常', 'ok', False, False), ('展开', 'ok', False, True), ('lite', 'ok', True, False), ('失败', 'fail', False, False), ('额度用尽', 'quota', False, False)]
FONT = '/System/Library/Fonts/Hiragino Sans GB.ttc'
OV = '.gs .lg{gap:4px}.gs .lg span i{margin-right:3px}.gs .lg span{letter-spacing:-.3px}.kc i,.ng i{letter-spacing:-.8px;overflow:visible}.gs{border-radius:22px 22px 0 0}.gs-pane{border-radius:16px}.gs .chip3,.gs .btn3{border-radius:999px}.phone{overflow:hidden}body{background:#D6D3CD}'


def skin(html):
    m = re.search(r'<style>(.*?)</style>', html, re.S)
    css = m.group(1)
    chp = ''.join(re.sub(r'\.chip(?![\w-])', '.chp0', r) for r in re.findall(r'[^{}]*\.chip(?![\w-])[^{}]*\{[^}]*\}', css))
    css = L.TOK + L.rcss(GLASS) + L.rcss(css + chp) + L.EXTRA_B + OV
    html = html.replace('class="chip" style="margin-left:8px', 'class="chp0" style="margin-left:8px')
    html = html[:m.start()] + '<style>' + css + '</style>' + html[m.end():]
    html = re.sub(r'<link[^>]*glass_sheet\.css[^>]*>', '', html)
    html = L.rcss(html)
    html = re.sub(r'(?<![\d.])1px (solid|dashed)', r'.5px \1', html)
    html = html.replace('0 0 0 1px rgba(255,255,255,', '0 0 0 .5px rgba(255,255,255,')
    html = html.replace('fd.offsetTop-4', 'fd.offsetTop')
    html = html.replace(' · ', ' ').replace('·', '')
    html = html.replace('<body class="', '<body class="new ', 1)
    html = html.replace('</body>', L.MEASURE_JS + '</body>')
    return html


def one(S, V, st, lt, ex, base, period='本周', unit=None, D=None):
    D = D or D0
    html = page3(V, S, st, lt, ex, period, unit, False, home_html(D, period, bool(unit)), '')
    html = skin(html)
    hp = os.path.join(HT, base + '.html'); io.open(hp, 'w', encoding='utf-8').write(html)
    chk = L.measure(hp, 391)
    npng = os.path.join(HT, base + '.png')
    L.run_chrome(['--force-device-scale-factor=2', '--window-size=391,914', '--screenshot=' + npng, 'file://' + hp])
    return npng, chk


def compose(base, npng, oldname):
    new = Image.open(npng).convert('RGB')
    op = os.path.join(OLD, oldname + '-上一版.png')
    gap = 24; top = 56; w = new.size[0]
    cols = [('改前（上一版）', Image.open(op).convert('RGB') if os.path.exists(op) else None), ('新方向', new)]
    cv = Image.new('RGB', (w * 2 + gap * 3, new.size[1] + top + gap), (0xD6, 0xD3, 0xCD)); d = ImageDraw.Draw(cv)
    ft = ImageFont.truetype(FONT, 28)
    for k, (t, im) in enumerate(cols):
        x = gap + k * (w + gap)
        d.text((x, 12), t, font=ft, fill=(70, 74, 78))
        if im is not None:
            if im.size[0] != w: im = im.resize((w, int(im.size[1] * w / im.size[0])))
            cv.paste(im, (x, top))
    p = os.path.join(OUT, '问111-R-B-' + base + '.png'); cv.save(p)
    return p


def main(ids, extra=False, frames=None, tag=''):
    res = {}
    p = os.path.join(HERE, 'chk_b.json')
    if os.path.exists(p): res = json.load(io.open(p, encoding='utf-8'))
    jobs = []
    for sid in ids:
        S, V = spec_for(sid)
        for t, st, lt, ex in FR:
            if frames and t not in frames: continue
            base = '%s-%s-%s' % (S['id'], S['name'], t)
            jobs.append((base, lambda S=S, V=V, st=st, lt=lt, ex=ex, base=base: one(S, V, st, lt, ex, base)))
    if extra:
        for per in ['上周', '本月', '自选']:
            S = S01(DS[per], per); V = v01(DS[per], per); b = '9-01-毛利-期间-' + per
            jobs.append((b, lambda S=S, V=V, per=per, b=b: one(S, V, 'ok', False, False, b, per, None, DS[per])))
        DD = DU['本周']
        jobs.append(('单位领导-F4-毛利半屏', lambda: one(S01(DD, '本周'), v01(DD, '本周'), 'ok', False, False, '单位领导-F4-毛利半屏', '本周', '建投物贸', DD)))
        jobs.append(('单位领导-F5-为什么半屏', lambda: one(S05(DD, '本周'), v05(DD, '本周'), 'ok', False, False, '单位领导-F5-为什么半屏', '本周', '建投物贸', DD)))
    for base, fn in jobs:
        t0 = time.time()
        npng, chk = fn()
        old = base if not base.startswith('9-01-毛利-期间') and not base.startswith('单位领导') else {'9-01-毛利-期间-上周': '9-01-毛利-正常', '9-01-毛利-期间-本月': '9-01-毛利-正常', '9-01-毛利-期间-自选': '9-01-毛利-正常', '单位领导-F4-毛利半屏': '单位领导-F4-毛利半屏', '单位领导-F5-为什么半屏': '单位领导-F5-为什么半屏'}[base]
        compose(base, npng, old)
        res[base] = chk
        f = chk['frames'][0] if chk and chk['frames'] else None
        print(base, round(time.time() - t0, 1), f and (f['bad'], f['fontsPx'], f['radii'], f['ovl'][:3]), chk and chk['dotAll'], flush=True)
    json.dump(res, io.open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    a = sys.argv[1:]
    extra = 'extra' in a; a = [x for x in a if x != 'extra']
    main(a, extra, os.environ.get('FRAMES', '').split(',') if os.environ.get('FRAMES') else None)
