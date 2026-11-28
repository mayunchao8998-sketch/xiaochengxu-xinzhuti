# -*- coding: utf-8 -*-
"""问111-R-A：问106 全部帧按新方向重出（右栏新方向，左栏改前＝问106 现图裁手机区）。
重皮肤：复用 gen106 的数据、版式和断言，覆盖 CSS／状态栏／底栏。只出图。"""
import io, os, re, sys, json, hashlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib111r_a as L
D106 = os.path.join(L.ROOT, 'docs', '设计', '问106-领导流水页-20261025', '预览')
sys.path.insert(0, os.path.join(D106, '_src'))
import gen106 as G

OUT = L.OUTDIR
G.CSS = L.build_css(G.CSS)
G.sbar = lambda: L.rsbar('流水')
TB = re.compile(r'<div class=tb>.*?</div>')


def skin(h):
    return TB.sub(lambda m: L.rtabbar(2, 3), L.rcss(h))


def page(title, body, w):
    href = os.path.relpath(L.SHARED_CSS, OUT)
    return '<!doctype html><meta charset=utf-8><link rel=stylesheet href="%s"><style>%s</style><body><div class=hdr>%s</div>%s%s</body>' % (href, G.CSS, title, body, L.MEASURE_JS)


def notes(items, thumb):
    t = ('<div class=thumb><div class=cap>降级帧（减弱透明度）</div><div class=tz>%s</div></div>' % skin(thumb)) if thumb else ''
    s = ''.join('<b>%s</b>%s' % (a, b) for a, b in items).replace('·', '')
    return '<div class=side>' + s + t + '</div>'


def main():
    sc = G.selfcheck()
    F, new14 = G.build()
    sc += '；' + G.check_sheets() + '；' + G.check_layers()
    G.LITE_FLAG[0] = True
    del G.SHEETS[:]
    Fl, _ = G.build()
    G.LITE_FLAG[0] = False
    lite_of = {f[0]: f[3] for f in Fl}
    chk = {'_验算': sc, '_验算式': verify_lines()}
    frames = [(f[0], f[1], f[2], f[3], f[4], f[5]) for f in F]
    frames.append(('P14-改前改后并排', '改前改后（右为新方向）', '', new14, [], 0))
    for key, title, desc, html, nts, kind in frames:
        name = '问111-R-' + key
        old_png = os.path.join(D106, '问106-' + key + '.png')
        oldimg = None
        if key == 'P14-改前改后并排':
            from PIL import Image
            im = Image.open(old_png).convert('RGB')
            im = im.crop((0, 130, im.size[0] // 2 + 10, im.size[1]))
            oldimg = os.path.join(OUT, '_src', 'old_' + key + '.png'); im.save(oldimg)
        elif kind == 'long' or True:
            oldimg = os.path.join(OUT, '_src', 'old_' + key + '.png')
            L.crop_old_phone(old_png, oldimg)
        rel = os.path.relpath(oldimg, OUT)
        thumb = lite_of.get(key) if (kind != 'long' and key not in ('P13b-lite-半屏',)) else None
        left = '<div><div class=cap>改前（上一版）</div><img src="%s" width=%d></div>' % (rel, __import__('PIL.Image', fromlist=['x']).open(oldimg).size[0] // 2)
        right = '<div class=new data-id="%s"><div class=cap>新方向</div><div class=one><div>%s</div>%s</div></div>' % (key, skin(html), notes(nts, thumb))
        body = '<div class=colp>%s%s</div>' % (left, right)
        html_p = os.path.join(OUT, name + '.html')
        io.open(html_p, 'w', encoding='utf-8').write(page('问111-R-%s　%s' % (key.split('-')[0], title), body, 1200))
        L.shot(html_p, os.path.join(OUT, name + '.png'), 1240)
        m = L.measure(html_p, 1240)
        chk[name] = m
        print(name, json.dumps(m['frames'][0]['bad'], ensure_ascii=False) if m else None)
    io.open(os.path.join(OUT, '_src', 'chk_a.json'), 'w', encoding='utf-8').write(json.dumps(chk, ensure_ascii=False, indent=1))


def verify_lines():
    c = G.calc()
    out = []
    out.append('销售 %s − 成本 %s ＝ 毛利 %s（万元）' % (G.wan(c['sale']), G.wan(c['cost']), G.wan(c['gross'])))
    out.append('规格吨数合计 %s ＝ 36.479' % G.fm(sum(r['tons'] for r in c['rows']), 3))
    T = G.ledger_totals()
    out.append('台账：期末吨 %s，货值 %s 万元，均价 %s 元' % (G.fm(T[0], 3), G.wan(T[1]), G.fm(T[1] / T[0])))
    return out


if __name__ == '__main__':
    main()
