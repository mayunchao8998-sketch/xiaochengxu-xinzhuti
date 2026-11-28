# -*- coding: utf-8 -*-
"""问111-R-C：问108 P1～P6 加总览按新方向重出。左栏＝gen108 原 CSS 渲出的「改前」，右栏＝新方向重皮肤。"""
import io, os, re, sys, json, copy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib111r_c as L
from PIL import Image
D108 = os.path.join(L.ROOT, 'docs', '设计', '问108-领导板块经营视角审视-20261025', '预览')
sys.path.insert(0, os.path.join(D108, '_src'))
import gen108 as G

OUT = L.OUTDIR
ORIG_CSS = G.CSS
orig_sb, orig_tab = G.sb, G.tabbar
G.build()
OLD = copy.deepcopy(G.NOTES)          # 左栏手机 html（原 CSS）
NEWCSS = L.build_css(G.CSS) + '.rbar{bottom:24px}.ph{width:375px}.pair{gap:28px}.col{display:flex;flex-direction:column;gap:14px}.grid3{display:grid;grid-template-columns:repeat(3,375px);gap:20px 22px;align-items:start}.notes{font-size:14px;line-height:22px;color:var(--n11);margin:6px 0 16px;max-width:1500px}.notes b{margin-right:6px;color:var(--n12)}.t4{grid-template-columns:minmax(0,1fr) 76px 104px}.ngr.l2 .nv{font-size:16px}.gs .geq.gq1 .n,.gs .geq.gq2 .n{font-size:12px;letter-spacing:-.3px}.gs .geq.gq1 .op,.gs .geq.gq2 .op{font-size:12px}.gsrc>div{font-size:12px}.gsrc.h>div{font-size:12px}.nv.s{letter-spacing:-.6px}'
G.sb = lambda title='': L.rsbar(title).replace('<div class=nav>%s</div><div class=cap2></div>' % title, '<div class=nav>%s</div><div class=cap2></div>' % title)
TBN = {'审批': 0, '看板': 1, '流水': 2, '我的': 3}
G.tabbar = lambda on: L.rtabbar(TBN[on], 3)
G.CSS = NEWCSS
G.NOTES.clear()
G.build()
NEW = copy.deepcopy(G.NOTES)


def fixgrid(h):
    def f(m):
        t = m.group(0)
        for a, b in (('104px', '92px'), ('46px', '56px'), ('50px', '56px'), ('58px', '66px'), ('56px', '66px')):
            t = t.replace(a, b)
        return t
    return re.sub(r'grid-template-columns:[^"]*', f, h)


def render_old(key, left, rgrid):
    """左栏：原 CSS 渲一份 PNG。"""
    body = '<div class=col>' + ''.join('<div>%s</div>' % p for p in left) + '</div>'
    html = '<!doctype html><meta charset=utf-8><style>%s</style><body style="padding:0;margin:0">%s</body>' % (ORIG_CSS, body)
    p = os.path.join(OUT, '_src', 'oldc_%s.html' % key.split('-')[0]); io.open(p, 'w', encoding='utf-8').write(html)
    png = p.replace('.html', '.png')
    L.shot(p, png, 400)
    return png


def main():
    chk = {}
    for key in sorted(NEW, key=lambda k: int(k.split('-')[0][1:])):
        title, left, right, notes, rgrid, w = NEW[key]
        oldpng = render_old(key, OLD[key][1], rgrid)
        iw = Image.open(oldpng).size[0] // 2
        cols = 'grid3' if rgrid else 'col'
        nt = '<div class=notes>' + ''.join('<b>%s</b>%s　' % (a, b) for a, b in notes).replace('·', '') + '</div>'
        body = ('<div class=colp><div><div class=cap>改前（现有页面还原）</div><img src="%s" width=%d></div>'
                '<div class=new data-id="%s"><div class=cap>新方向</div><div class="%s">%s</div></div></div>'
                % (os.path.relpath(oldpng, OUT), iw, key, cols, ''.join('<div>%s</div>' % fixgrid(L.rcss(p)) for p in right)))
        href = os.path.relpath(L.SHARED_CSS, OUT)
        # G.CSS 已含共用 GLASS，仍不重复引用 link
        html = '<!doctype html><meta charset=utf-8><style>%s</style><body><div class=hdr>问111-R-%s　%s</div>%s%s%s</body>' % (NEWCSS, key.split('-')[0], title, nt, body, L.MEASURE_JS)
        name = '问111-R-' + key
        p = os.path.join(OUT, name + '.html')
        io.open(p, 'w', encoding='utf-8').write(html)
        wid = iw + 28 + (375 * 3 + 44 if rgrid else 375) + 60
        wid = max(wid, 1000) if not rgrid else wid
        wid = 375 * (4 if key.startswith('P2') else 1) + 420 + (1450 if rgrid else 0) if False else wid
        if key.startswith('P2'): wid = iw + 28 + 375 * 3 + 80
        if key.startswith('P6'): wid = iw + 28 + 375 * 3 + 120
        L.shot(p, os.path.join(OUT, name + '.png'), wid)
        m = L.measure(p, wid)
        chk[name] = m
        print(name, [f.get('ovl') for f in m['frames'] if f.get('ovl')], [i for i,f in enumerate(m['frames']) if any(f['bad'].values())], [f['bad'] for f in m['frames'] if any(f['bad'].values())][:2], m['dotAll'])
    io.open(os.path.join(OUT, '_src', 'chk_c.json'), 'w', encoding='utf-8').write(json.dumps(chk, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
