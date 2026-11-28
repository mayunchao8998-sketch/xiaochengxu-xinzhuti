# -*- coding: utf-8 -*-
# 2026-10-10 Pe2 路：P019 胶囊按钮材质（危险红玻璃、禁用灰玻璃、按下深一层）与 P090② 主按钮扫光压回弹，从「有 v 编号的少数页」扩到全站。
# 为什么单独一个生成器：lab/v2skin.py / v2fx.py 的表已落后于 app.wxss（10-05 以后的红玻璃、灰玻璃是手写进 app.wxss 的），重跑会丢手写段；
#   本脚本只在 app.wxss 末尾写一段「V2 按钮扩展」，材质数值全部从 app.wxss 现有的主胶囊、次胶囊、红玻璃、灰玻璃规则里原样取，不另起一套。
# 页根标记：已有 v 编号的页沿用（读 app.wxss 头注释的对照表）；原先没有标记的页用 vb1～vb9（本脚本表里写死，wxml 根上挂上）。
#   python3 lab/v2btnx.py          写
#   python3 lab/v2btnx.py --check  只比对，不一致退出 1
import os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', 'miniprogram')
B = ('/* ==V2 按钮扩展 begin（lab/v2btnx.py 生成，别手改）== */', '/* ==V2 按钮扩展 end== */')
E = 'cubic-bezier(.2,.8,.2,1)'
# 问1044：主钮统一中性玻璃（g1/g2 见 app.wxss page 变量），字色深灰
CYV = '--pbg:var(--g1);--psh:var(--g2);--ts:none;color:var(--cel-ink);'

# 新标记页（原来根上没有 v 编号，吃不到全站胶囊材质与按下动效）
NEW = {
    'pages/approve': 'vb1', 'pages/aistats': 'vb2',
    'pages/opsfix/plan': 'vb3', 'pages/opsfix/merge': 'vb4', 'pages/opsfix/phone': 'vb5', 'pages/opsfix/transfer': 'vb6',
}
# 页 → {P: 主按钮（绿玻璃＋扫光压回弹）, S: 次按钮（白玻璃）, D: 危险动作（红玻璃）, O: 禁用态（灰玻璃）}
T = {
    'pages/approve': {'P': ['.acts>.pass', '.rs-foot>.pass', '.rs-ok'], 'D': ['.acts>.deny:not(.c1go)', '.rs-ok.red'], 'O': ['.rs-ok.off', '.pass.off']},
    'pages/aistats': {'P': ['.qbtn.main', '.aubtn'], 'S': ['.qbtn.ghost'], 'O': ['.aubtn.off']},
    'pages/opsfix/plan': {'P': ['.btn'], 'O': ['.btn.off']},
    'pages/opsfix/merge': {'P': ['.btn'], 'D': ['.btn.danger'], 'O': ['.btn.off']},
    'pages/opsfix/phone': {'P': ['.btn'], 'O': ['.btn.off']},
    'pages/opsfix/transfer': {'P': ['.btn'], 'D': ['.btn.danger'], 'O': ['.btn.off']},
    'pages/detail': {'P': ['.actconfirm-btn.primary'], 'S': ['.actconfirm-btn.cancel'],
                     'D': ['.actconfirm-btn.danger', '.btn.ghost.red-text', '.fixsub.rej'], 'O': ['.abtn.off', '.fixsub.off']},
    'pages/register': {'D': ['.go.dgr'], 'O': ['.submit.off', '.go.off']},
    'pages/binder': {'D': ['.save.dg'], 'O': ['.save.off']},
    'pages/climit': {'O': ['.save.off']},
    'pages/sfc': {'O': ['.save.off']},
    'pages/plan': {'O': ['.pbtn.off']},
    'pages/planexport': {'O': ['.pbtn.off']},
    'pages/planapprove': {'D': ['.pbtn.rej'], 'O': ['.pbtn.off']},
    'pages/add-tool/sheets/arrival-sheet': {'O': ['.dbtn.off']},
    'pages/add-tool/sheets/inbound-hold-sheet': {'O': ['.ihok.off', '.ihno.off']},
    'pages/add-tool/sheets/saleinvoice-sheet': {'O': ['.fb.off']},
    'pages/saleinvoice': {'O': ['.fb.off']},
    'pages/request': {'O': ['.save.off']},
    'pages/reqverify': {'O': ['.b.off']},
    'pages/aiask': {'O': ['.dtsub.off']},
    'pages/mine': {'O': ['.fixsub.off']},
}


def rd(p):
    with open(os.path.join(ROOT, p), encoding='utf8') as f:
        return f.read()


ALIAS = {'pages/planapprove': 'components/pg-approve'}   # 问1009 壳化：审批页签页只是壳，模板真本在组件里


def wxml_of(key):
    key = ALIAS.get(key, key)
    for p in (key + '.wxml', key + '/index.wxml'):
        if os.path.exists(os.path.join(ROOT, p)):
            return rd(p)
    return ''


def has_cls(wx, sel):
    return all(c in wx for c in re.findall(r'\.([A-Za-z0-9_-]+)', sel))


def strip_block(t):
    return re.sub(r'\n?' + re.escape(B[0]) + r'.*?' + re.escape(B[1]) + r'\n?', '\n', t, flags=re.S)


def line_with(t, head, must=''):
    for ln in t.split('\n'):
        if ln.startswith(head) and must in ln:
            return ln
    raise SystemExit('app.wxss 里找不到取样行：' + head)


def body(ln):
    return ln[ln.index('{') + 1: ln.rindex('}')]


def sels_of(ln):
    return ln[:ln.index('{')].split(',')


def J(sels, suf=''):
    return ','.join(s + suf for s in sels)


def build(app):
    app = strip_block(app)
    hdr = line_with(app, '/* V2-17 胶囊 / V2-15 圆点徽章')
    mk = dict((k, v) for v, k in re.findall(r'\b(v\d+)=@?([A-Za-z/_-]+)', hdr))
    mk.update(NEW)
    pl = line_with(app, '.v1.v1 .dbtn.in,', 'text-shadow:var(--ts,0 2rpx 3rpx')
    pa = line_with(app, '.v1.v1 .dbtn.in::after,')
    sl = line_with(app, '.v2.v2 .ihno,', 'text-shadow:var(--ts,0 2rpx 0')
    sa = line_with(app, '.v2.v2 .ihno::after,')
    dg = body(line_with(app, '.v12.v12 .fixsub.rej,.v21.v21 .pbtn.rej{'))
    dgl = body(line_with(app, '.lite.lite.v12.v12 .fixsub.rej,'))
    dga = body(line_with(app, '.v12.v12 .fixsub.rej:active,'))
    dgal = body(line_with(app, '.lite.lite.v12.v12 .fixsub.rej:active,'))
    pa_ = body(line_with(app, '.v12.v12 .fixsub:not(.ghost):active,'))
    pal = body(line_with(app, '.lite.lite.v12.v12 .fixsub:not(.ghost):active,'))
    off = body(line_with(app, '.v12.v12 .fixsub.off,'))
    offl = body(line_with(app, '.lite.lite.v12.v12 .fixsub.off,'))
    exist_p = [s for s in sels_of(pl)]
    # 已有手写「按下深一层」的主钮不再重复：.fixsub:not(.ghost)、.c1pass
    skip = ('.v12.v12 .fixsub:not(.ghost)', '.v21.v21 .c1pass')
    gen_p = [s for s in exist_p if s not in skip]
    NP, NS, D, O = [], [], [], []
    miss = []
    for key, d in T.items():
        wx = wxml_of(key)
        if not wx:
            miss.append(key); continue
        m = '.' + mk[key]
        pre = m + m + ' '
        for k, out in (('P', NP), ('S', NS), ('D', D), ('O', O)):
            for s in d.get(k, []):
                if has_cls(wx, s):
                    out.append(pre + s)
                else:
                    miss.append((key, s))
    if miss:
        print('跳过（wxml 里没有这个 class）', miss)
    def lite(sels):
        return ['.lite.lite' + s for s in sels]
    o = [B[0],
         '/* P019 危险=红玻璃、禁用=灰玻璃、按下=深一层；P090② 主按钮扫光压回弹。材质数值取自上面主胶囊／次胶囊／红玻璃／灰玻璃规则，.lite 与减弱动态降级照旧 */']
    base = NP + D + O
    o.append(J(base) + '{' + body(pl) + '}')
    o.append(J(base, '::after') + '{' + body(pa) + '}')
    # 问062/063 站：主胶囊底统一标准青瓷（深色字、轻字影）；危险／禁用在其后的规则里照旧覆盖
    o.append(J(base) + '{' + CYV + '}')
    if NS:
        o.append(J(NS) + '{' + body(sl) + '}')
        o.append(J(NS, '::after') + '{' + body(sa) + '}')
    # 按下深一层：全部主钮（含新挂的）
    allp = [s for s in gen_p] + NP
    o.append(J(allp, ':active') + '{' + pa_ + '}')
    o.append(J(lite(allp), ':active') + '{' + pal + '}')
    # 危险
    o.append(J(D) + '{' + dg + '}')
    o.append(J(lite(D)) + '{' + dgl + '}')
    o.append(J(D, ':active') + '{' + dga + '}')
    o.append(J(lite(D), ':active') + '{' + dgal + '}')
    # 禁用（不降透明度；盖过页内 .off{opacity}）
    o.append(J(O) + '{' + off + 'opacity:1;}')
    o.append(J(lite(O)) + '{' + offl + '}')
    o.append(J(O, ':active') + '{' + off + '}')
    o.append(J(lite(O), ':active') + '{' + offl + '}')
    # 动效：新挂的主钮与危险钮扫光＋压回弹（同 v2fx 01），次钮高光（同 02）；禁用态不动
    fx = NP + D
    o += ['@media (prefers-reduced-motion:no-preference){',
          J(fx) + '{transition:transform 440ms cubic-bezier(.2,1.8,.4,1);}',
          J(fx, ':active') + '{transform:var(--fx,scale(.97));transition:transform 120ms cubic-bezier(.2,0,0,1);}',
          J(fx, '::before') + "{display:var(--af,block);content:'';position:absolute;z-index:-1;top:0;bottom:0;left:0;width:55%;pointer-events:none;"
          "background:linear-gradient(100deg,rgba(255,255,255,0),rgba(255,255,255,.62),rgba(255,255,255,0));transform:translateX(300%) skewX(-18deg);transition:transform 900ms " + E + ";}",
          J(fx, ':active::before') + '{transform:translateX(-140%) skewX(-18deg);transition:none;}']
    if NS:
        o += [J(NS) + '{transition:transform 440ms cubic-bezier(.2,1.8,.4,1);}',
              J(NS, ':active') + '{transform:var(--fx,scale(.97));transition:transform 120ms cubic-bezier(.2,0,0,1);}',
              J(NS, '::before') + "{display:var(--af,block);content:'';position:absolute;z-index:-1;left:0;top:0;right:0;bottom:0;border-radius:inherit;pointer-events:none;"
              "background:radial-gradient(circle at 50% 50%,rgba(255,255,255,.8),rgba(255,255,255,0) 70%);opacity:0;transition:opacity 426ms " + E + ";}",
              J(NS, ':active::before') + '{opacity:.8;transition:opacity 94ms %s;}' % E]
    o += [J(O, ':active') + '{transform:none;}',
          J(O, ':active::before') + '{transform:translateX(300%) skewX(-18deg);opacity:0;}',
          '}', B[1]]
    return '\n'.join(o) + '\n'


def main():
    p = os.path.join(ROOT, 'app.wxss')
    old = rd('app.wxss')
    # 2026-10-16：段在文件里原地替换（段后面还有别的路加的规则，如 E04 导出胶囊——不能再把段挪到文件末尾）；没有段才追加到末尾
    m = re.search(re.escape(B[0]) + r'.*?' + re.escape(B[1]), old, flags=re.S)
    if m:
        new = old[:m.start()] + build(old).rstrip('\n') + old[m.end():]
    else:
        new = strip_block(old).rstrip('\n') + '\n\n' + build(old)
    if '--check' in sys.argv:
        if new != old:
            print('V2 按钮扩展段与生成器不一致：python3 lab/v2btnx.py'); sys.exit(1)
        print('V2 按钮扩展段一致'); return
    with open(p, 'w', encoding='utf8') as f:
        f.write(new)
    print('写入 app.wxss V2 按钮扩展段', len(build(old).encode()), 'B')


if __name__ == '__main__':
    main()
