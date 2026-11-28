# -*- coding: utf-8 -*-
# 2026-10-04 夜 V2 丙「动效十处」全局段生成器（设计 a23b3d6 docs/设计/动效光效-20261004/盘点表.md、_src/effects.py；用户 10-04 12:30「预览动效通过」）。
# 写进 app.wxss 的「V2 动效」段（紧接 V2 全局段之后），只做全局能做的四处：
#   01 主按钮按下：扫光 + .965→1.012→1；02 次要胶囊、点进详情的玻璃行：.95→1.025→1 + 一团高光；
#   04 列表卡入场：逐张错 70ms 淡入上浮 18px（36rpx），同屏最多 6 档；08 待办卡栈（pages/add .s-card，竖排钱包卡栈；add-tool 由 pgmod 照抄同一标记 v7）入场：先收进第一张身后，依次弹开回原位。
# 其余各处在组件 / 页自己的 wxss：07 components/sheet，09 components/usercard、pages/unitstock/detail，10 custom-tab-bar，06 pages/detail。
# 选择器按页根标记类（v1～v33，lab/v2skin.py）双写加权；customer、pg-spot（首屏快照冻结）和不带标记的页（stock、wxtask、millstock…）一律不进。
# 「按下」触发：小程序没有「松手后再放完一段动画」的纯样式写法。缩放用过渡：:active 时瞬时缩到 .965，松手后用过冲曲线 792ms 回到 1（峰值 ≈1.012）。
#   扫光（E11b 改，定稿 01 触发＝按下）：:active 上直接挂 fxsweep 900ms 动画（-140%→300%），按下即起；静止位在右侧外，无松手过渡。
# 全部动画包在 @media (prefers-reduced-motion:no-preference)；.lite 用变量 --fx（none）关掉位移/缩放、--af（none）关掉光层。
#   python3 lab/v2fx.py          写
#   python3 lab/v2fx.py --check  只比对，不一致退出 1
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import v2skin as V

MARK = ('/* ==V2 动效 begin（lab/v2fx.py 生成，别手改）== */', '/* ==V2 动效 end== */')
E = 'cubic-bezier(.2,.8,.2,1)'
S = 'cubic-bezier(.34,1.45,.5,1)'
# 02 点进详情的玻璃行（页内本来就有 :active 缩放的点按行；位置相对的才加高光层，否则只做缩放）
ROWS = {'pages/list': ['.bl-row'], 'pages/mine': ['.tgi', '.mrow'], 'pages/myplan': ['.mp-card'], 'pages/unitstock': ['.card']}
# 04 入场卡
CARDS = ['.card']
CARDS_EXTRA = {'pages/myplan': ['.mp-card']}
# 08
WALLET = ('pages/add', '.s-card')   # 10-05 改：设计 e8 是竖排卡栈，原来挂在 mine 横排 .wcard 上不对


def keys_with(d):
    return [k for k in sorted(d, key=V._ord) if k not in V.FROZEN_UNMARKED and k not in V.GEN and V.wxml_of(k)]


def sels(d):
    out = []
    for k in keys_with(d):
        wx = V.wxml_of(k)
        for s in d[k]:
            if V.has_cls(wx, s):
                out.append(V.pref(k, s))
    return out


def own_css(k):
    p = os.path.join(V.ROOT, V.ALIAS.get(k, k) + '/index.wxss')   # 问1009 壳化：审批页样式真本在组件里
    return open(p, encoding='utf8').read() if os.path.exists(p) else ''


def relative(k, s):
    last = s.split('.')[-1]
    return bool(re.search(r'\.' + re.escape(last) + r'\s*\{[^}]*position:\s*relative', own_css(k)))


def card_pages():
    out = []
    for k in V._all_keys():
        if k in V.GEN:
            continue
        wx = V.wxml_of(k)
        for s in CARDS + CARDS_EXTRA.get(k, []):
            if re.search(r'class="(?:[^"]*\s)?' + re.escape(s[1:]) + r'(?:\s[^"]*)?"', wx):
                out.append((k, s))
    return out


def build():
    P = sels(V.PRIMARY)
    SEC = sels(V.SECONDARY)
    RW = sels(ROWS)
    RWH = [V.pref(k, s) for k in keys_with(ROWS) for s in ROWS[k] if V.has_cls(V.wxml_of(k), s) and relative(k, s)]
    B = SEC + RW
    BH = SEC + RWH          # 次要胶囊本身 position:relative（V2-17）
    C = card_pages()
    CS = [V.pref(k, s) for k, s in C]
    W = V.pref(*WALLET)
    WC = W.replace('.s-card', '.s-stack.s-close .s-card')
    o = [MARK[0],
         '/* 01 主按钮 02 次要胶囊/玻璃行 04 列表卡入场 08 待办卡栈（设计 a23b3d6）；.lite 只改变量；全部包在 reduced-motion 里 */',
         '.lite{--fx:none;}',
         '@media (prefers-reduced-motion:no-preference){',
         # 01
         V.J(P) + '{transition:transform 440ms cubic-bezier(.2,1.8,.4,1);}',
         V.J(P, ':active') + '{transform:var(--fx,scale(.97));transition:transform 120ms cubic-bezier(.2,0,0,1);}',
         V.J(P, '::before') + "{display:var(--af,block);content:'';position:absolute;z-index:-1;top:0;bottom:0;left:0;width:55%;pointer-events:none;"
         "background:linear-gradient(100deg,rgba(255,255,255,0),rgba(255,255,255,.62),rgba(255,255,255,0));transform:translateX(300%) skewX(-18deg);}",
         V.J(P, ':active::before') + '{animation:fxsweep 900ms %s;}' % E,
         # 02
         V.J(B) + '{transition:transform 440ms cubic-bezier(.2,1.8,.4,1);}',
         V.J(SEC, ':active') + '{transform:var(--fx,scale(.97));transition:transform 120ms cubic-bezier(.2,0,0,1);}',
         V.J(RW, ':active') + '{transform:var(--fx,scale(.985));transition:transform 120ms cubic-bezier(.2,0,0,1);}',
         V.J(RWH) + '{isolation:isolate;}',
         V.J(BH, '::before') + "{display:var(--af,block);content:'';position:absolute;z-index:-1;left:0;top:0;right:0;bottom:0;border-radius:inherit;pointer-events:none;"
         "background:radial-gradient(circle at 50% 50%,rgba(255,255,255,.8),rgba(255,255,255,0) 70%);opacity:0;transition:opacity 426ms " + E + ";}",
         V.J(BH, ':active::before') + '{opacity:.8;transition:opacity 94ms %s;}' % E,
         # 04
         V.J(CS) + '{animation:var(--an,fxrise 440ms %s backwards);}' % E,
    ]
    for i in range(2, 7):
        o.append(V.J([s + ':nth-child(%d)' % i for s in CS]) + '{animation-delay:%dms;}' % ((i - 1) * 70))
    o.append(V.J([s + ':nth-child(n+7)' for s in CS]) + '{animation-delay:350ms;}')
    # 08：竖排卡栈（top:index*80rpx）先往上收进第一张身后（设计 e8：定稿 --o＝60/120px，375 宽≙750rpx 换 120/240rpx；.95/.90 只露边），依次 40ms 弹回原位
    o += [W + '{animation:var(--an,fxunstack 520ms %s backwards);}' % S,
          W + ':nth-child(1){--o:0rpx;--sc:1;}',
          W + ':nth-child(2){--o:-120rpx;--sc:.95;animation-delay:40ms;}',
          W + ':nth-child(3){--o:-240rpx;--sc:.9;animation-delay:80ms;}',
          W + ':nth-child(n+4){--o:-240rpx;--sc:.9;animation-delay:120ms;}',
          # P097 收起反向（2026-10-19）：栈收起时（.s-close，只在曾展开后才挂）卡从展开位依次收回去，与展开方向相反；留着不摘，免得摘掉后又重放展开动画
          WC + '{animation:var(--an,fxrestack 400ms %s backwards);}' % E,
          WC + ':nth-child(1){--o:0rpx;animation-delay:120ms;}',
          WC + ':nth-child(2){--o:-120rpx;animation-delay:80ms;}',
          WC + ':nth-child(3){--o:-240rpx;animation-delay:40ms;}',
          WC + ':nth-child(n+4){--o:-240rpx;animation-delay:0ms;}',
          '}',
          # .lite 由 --an:none 关（V2 全局段 .lite 已设）；reduced-motion：卡直接显示
          '@media (prefers-reduced-motion:reduce){' + V.J(CS + [W]) + '{animation:none;}}',
          '@keyframes fxrise{from{opacity:0;transform:translateY(36rpx)}to{opacity:1;transform:translateY(0)}}',
          '@keyframes fxsweep{from{transform:translateX(-140%) skewX(-18deg)}to{transform:translateX(300%) skewX(-18deg)}}',
          '@keyframes fxunstack{from{transform:translateY(var(--o)) scale(var(--sc))}to{transform:translateY(0) scale(1)}}',
          '@keyframes fxrestack{from{transform:translateY(calc(var(--o) * -1)) scale(1)}to{transform:translateY(0) scale(1)}}',
          MARK[1]]
    return '\n'.join(o) + '\n'


def apply(text, block):
    a, b = text.find(MARK[0]), text.find(MARK[1])
    if a >= 0:
        return text[:a] + block + text[b + len(MARK[1]) + 1:]
    end = V.BG[1]
    i = text.index(end) + len(end) + 1
    return text[:i] + block + text[i:]


if __name__ == '__main__':
    p = 'app.wxss'
    old = V.rd(p)
    new = apply(old, build())
    if '--check' in sys.argv:
        if new != old:
            print('V2 动效段与生成器不一致：python3 lab/v2fx.py')
            sys.exit(1)
        print('V2 动效段一致')
    else:
        V.wr(p, new)
        print('写入 app.wxss V2 动效段 %d 字节' % len(build().encode()))
