# -*- coding: utf-8 -*-
# 2026-10-04 夜 V2 全站皮肤（17 胶囊材质 · 15 圆点徽章动效）机械写入器
# 只写皮肤：10-04 夜改为「全局只写一份」app.wxss 末尾的标记段，各页不再各存一份；
# 选择器按页挂标记类 v-<页名>（页根 / sheet 根上），所以不会漏到别的页；.lite 降级走 CSS 变量，一条规则搞定。
# 冻结面（stock / wxtask / millstock）不在名单里；pgmod 生成物（pg-* 与 add-tool / pickup-tool）不在这里写，改完源页后跑 `python3 lab/pgmod.py` 同步。
#   python3 lab/v2skin.py          写入 styles/v2.wxss、给页根挂标记类、清掉各页旧段
#   python3 lab/v2skin.py --check  只核（标记段与生成结果一致）
import os, re, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'miniprogram')
B17 = ('/* ==V2-17 胶囊材质 begin（lab/v2skin.py 生成，别手改）== */', '/* ==V2-17 end== */')
BG = ('/* ==V2 全局 begin（lab/v2skin.py 生成，别手改）== */', '/* ==V2 全局 end== */')
B15 = ('/* ==V2-15 圆点徽章 begin（lab/v2skin.py 生成，别手改）== */', '/* ==V2-15 end== */')

# ---------- 17：胶囊（卡内变体：无 backdrop-filter，底 alpha .99） ----------
PRIMARY = {   # 文件 → 主按钮（绿）选择器
    'pages/add-tool/sheets/arrival-sheet': ['.dbtn.in'],
    'pages/add-tool/sheets/inbound-hold-sheet': ['.ihok'],
    'pages/add-tool/sheets/invoice-sheet': ['.apply'],
    'pages/add-tool/sheets/saleinvoice-sheet': ['.fb', '.dbtn'],
    'pages/add-tool/sheets/settle-sheet': ['.gbtn', '.apply'],
    'components/verify-sheet': ['.vfsub'],
    'pages/add': ['.save'],
    'pages/aiask': ['.dtsub'],
    'pages/binder': ['.save:not(.wht)'],
    'pages/browse': ['.cta'],
    'pages/climit': ['.save'],
    'pages/detail': ['.abtn:not(.sub)', '.fixsub:not(.ghost)'],
    'pages/import': ['.pd', '.submit', '.dbtn:not(.ghost)'],
    'pages/invoice': ['.apply'],
    'pages/list': ['.dbtn.out', '.dbtn.in'],
    'pages/mine': ['.fixsub'],
    'pages/outimport': ['.submit', '.fb'],
    'pages/plan': ['.pbtn.main', '.pldb.main'],
    'pages/planapprove': ['.c1pass'],
    'pages/planexport': ['.pbtn.main'],
    'pages/prices': ['.submit'],
    'pages/register': ['.submit', '.go:not(.ghost)'],
    'pages/report': ['.copy', '.wgo'],   # 问029：压库处置半屏「去处理」
    'pages/request': ['.save', '.rqdb'],
    'pages/reqverify': ['.b.ok'],
    'pages/saleinvoice': ['.fb', '.dbtn'],
    'pages/salesplan': ['.btn-claim'],
    'pages/settle': ['.gbtn', '.apply'],
    'pages/sfc': ['.save'],
}
SECONDARY = {   # 次要（线条）胶囊
    'pages/add-tool/sheets/inbound-hold-sheet': ['.ihno'],
    'pages/binder': ['.save.wht'],   # 2026-10-05 修件：次级键退出主胶囊组（导出/换一个/回去改/处置）
    'pages/detail': ['.fixsub.ghost'],
    'pages/import': ['.dbtn.ghost'],
    'pages/plan': ['.pbtn', '.pldb.sub'],
    'pages/planexport': ['.pbtn'],
    'pages/list': ['.sbtn', '.dbtn.xls', '.dbtn.rc'],
    'pages/register': ['.go.ghost'],
    'pages/reqverify': ['.b'],
    'pages/salesplan': ['.btn-reject'],
    'pages/report': ['.wask'],   # 问029：压库处置半屏「问 AI」
}
GEN_OLD = ('pages/add-tool', 'pages/pickup-tool', 'components/pg-plan', 'components/pg-approve', 'pages/add-tool/pg-settle',
       'components/pg-myplan', 'pages/pickup-tool/pg-salesplan')   # pgmod 生成，不在此写


GEN = GEN_OLD

FROZEN_UNMARKED = {'pages/customer', 'components/pg-spot'}   # 首屏快照冻结：根上不加类，选择器用双类加权
MULTI_ROOT = {'pages/detail'}   # 2026-10-05 修件：详情 B/C/D 版各自是页根（wx:if 分支），都要挂标记类，胶囊/动效才能落到计划、结算、客户版


SHEET_DIR = 'pages/add-tool/sheets/'   # 问082：六个弹层组件挪进 add-tool 分包（跨分包异步组件），标记序号按原 components/ 位置排，不让全站 vN 重排


def _ord(k):
    return 'components/' + k[len(SHEET_DIR):] if k.startswith(SHEET_DIR) else k


def _all_keys():
    return sorted(set(list(PRIMARY) + list(SECONDARY) + list(LAMPS) + list(BADGES)) - FROZEN_UNMARKED - set(GEN), key=_ord)


def marker(key):
    # 标记类用序号（体积：全站选择器要写一百多遍）；对照表写在 app.wxss 的 V2 段头注释里
    return 'v%d' % (_all_keys().index(key) + 1)


def has_cls(wx, sel):
    return all(c in wx for c in re.findall(r'\.([A-Za-z0-9_-]+)', sel))


def pref(key, sel):
    """全局选择器：页根标记双写（权重 +2）+ 原选择器；冻结页没有标记，用原选择器双写。"""
    if key in FROZEN_UNMARKED:
        return sel + sel if sel.count('.') == 1 else sel
    m = '.' + marker(key)
    return m + m + ' ' + sel


def J(sels, suf=''):
    return ','.join(s + suf for s in sels)


# ---------- 17：胶囊 ----------
P_BASE = ("{position:relative;isolation:isolate;overflow:hidden;text-shadow:var(--ts,0 2rpx 3rpx rgba(16,30,22,.40));"
          "background:linear-gradient(180deg,rgba(255,255,255,.58),rgba(255,255,255,0) 48%) 2rpx 2rpx/calc(100% - 4rpx) 100% no-repeat,var(--pbg,linear-gradient(180deg,rgba(98,128,112,.99),rgba(48,74,60,.99)));"
          "box-shadow:var(--psh,inset 0 3rpx 0 rgba(255,255,255,.55),inset 0 -2rpx 0 rgba(10,26,18,.28),inset 0 0 0 2rpx rgba(255,255,255,.26),0 16rpx 36rpx rgba(30,36,40,.16),0 2rpx 6rpx rgba(30,36,40,.12));}")
S_BASE = ("{position:relative;isolation:isolate;overflow:hidden;text-shadow:var(--ts,0 2rpx 0 rgba(255,255,255,.6));"
          "background:linear-gradient(180deg,rgba(255,255,255,.80),rgba(255,255,255,0) 50%) 2rpx 2rpx/calc(100% - 4rpx) 100% no-repeat,var(--sbg,linear-gradient(180deg,rgba(252,252,250,.99),rgba(244,244,241,.99)));"
          "box-shadow:var(--ssh,inset 0 3rpx 0 rgba(255,255,255,.95),inset 0 -2rpx 0 rgba(60,76,68,.18),inset 0 0 0 2rpx rgba(255,255,255,.7),0 12rpx 28rpx rgba(30,36,40,.12),0 2rpx 4rpx rgba(30,36,40,.08));}")
AFT = ("{display:var(--af,block);content:'';position:absolute;z-index:-1;left:0;top:0;right:0;bottom:0;width:auto;height:auto;transform:none;border-radius:inherit;pointer-events:none;"
       "box-shadow:inset 8rpx 0 8rpx -6rpx rgba(255,255,255,.95),inset -8rpx 0 8rpx -6rpx rgba(255,255,255,.95),inset 0 -12rpx 16rpx -12rpx %s;"
       "-webkit-mask-image:linear-gradient(180deg,transparent 0,rgba(0,0,0,1) 30%%,rgba(0,0,0,1) 70%%,transparent 100%%);mask-image:linear-gradient(180deg,transparent 0,rgba(0,0,0,1) 30%%,rgba(0,0,0,1) 70%%,transparent 100%%);}")

# ---------- 15：圆点 / 徽章 ----------
BEAD = {   # kind → (c1, c2, glow)
    'e': ('#D78A7B', '#A5483C', 'rgba(176,88,72,.55)'),
    'w': ('#E0CB90', '#A88D4E', 'rgba(181,155,98,.55)'),
    'i': ('#A9C6B4', '#4F7360', 'rgba(111,140,123,.45)'),
    'g': ('#B4B7BC', '#7A7E84', 'rgba(128,132,138,.25)'),
}
LAMPS = {   # 文件 → [(选择器, kind)]
    'pages/plan': [('.dot.dr', 'e'), ('.dot.da', 'w'), ('.dot.dg', 'i'), ('.dot.dv', 'g')],
    'pages/planexport': [('.dot.dr', 'e'), ('.dot.da', 'w'), ('.dot.dg', 'i'), ('.dot.dv', 'g')],
    'pages/planapprove': [('.dot.dr', 'e'), ('.dot.da', 'w'), ('.dot.dg', 'i')],
    'pages/mine': [('.u2-foot.todo .u2-dot', 'w'), ('.u2-foot.rejected .u2-dot', 'w'), ('.tgi .tdot', 'e')],
    'pages/myplan': [('.u2-dot', 'w'), ('.mp-co-dot', 'w')],
    'pages/customer': [('.cu-mine-dot', 'w'), ('.mboard-dot', 'w')],
    'components/pg-spot': [('.cu-mine-dot', 'w'), ('.mboard-dot', 'w')],
    'pages/profit': [('.edot', 'e')],
    'pages/inventory': [('.edot', 'e')],
    'pages/import': [('.edot', 'e')],
    'pages/unitstock': [('.bdot', 'e')],
    'pages/settle': [('.tidot', 'e')],
    'pages/salesplan': [('.c1dot', 'i')],
}
BADGES = {'pages/mine': ['.mbadge']}    # 页内计数胶囊；tab 栏的 .dot 徽章只在 custom-tab-bar 自己的 wxss 里（组件内关键帧）
TABBAR = 'custom-tab-bar'

KEYFRAMES = ("@keyframes v2halo{0%,100%{opacity:.35;transform:scale(.85)}50%{opacity:1;transform:scale(1.35)}}\n"
             "@keyframes v2ring{0%{opacity:.85;transform:scale(.6)}80%,100%{opacity:0;transform:scale(2.6)}}\n"
             "@keyframes v2bdb{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}")
# E11c：第二圈扩散环（03 稿 .rg.r2 错 -1.2s）。两圈都画在 ::after 的两层径向渐变上（不动 wxml）：
# 框固定为最大环（2.6 倍），圈半径＝层尺寸（background-size 按 --s 缩放），透明度＝--a；--s/--a 用 @property 注册成数才能被关键帧插值。
# 第二圈用同一组关键帧换一套变量名、animation-delay -1.2s；参数同第一圈（.6→2.6、80% 收、(.2,.8,.2,1)、2.4s）。
def _ring_layer(n):
    return ("radial-gradient(circle closest-side,transparent calc(100%% - 3rpx*var(--s%d)),rgba(var(--rc),calc(.55*var(--a%d))) calc(100%% - 3rpx*var(--s%d)),rgba(var(--rc),calc(.55*var(--a%d))) 100%%,transparent 100%%) center/calc(var(--s%d)*38.4615%%) calc(var(--s%d)*38.4615%%) no-repeat" % (n, n, n, n, n, n))
RING2 = ("{display:var(--af,block);content:'';position:absolute;left:calc(-80% - 10.4rpx);top:calc(-80% - 10.4rpx);right:calc(-80% - 10.4rpx);bottom:calc(-80% - 10.4rpx);border-radius:50%;pointer-events:none;--rc:@RC@;"
         "background:" + _ring_layer(1) + "," + _ring_layer(2) + ";}")
RING2_AN = "v2ringa 2.4s cubic-bezier(.2,.8,.2,1) infinite,v2ringb 2.4s cubic-bezier(.2,.8,.2,1) -1.2s infinite"
KEYFRAMES_APP = KEYFRAMES + "\n@property --s1{syntax:'<number>';inherits:false;initial-value:.6}\n@property --a1{syntax:'<number>';inherits:false;initial-value:0}\n@property --s2{syntax:'<number>';inherits:false;initial-value:.6}\n@property --a2{syntax:'<number>';inherits:false;initial-value:0}\n@keyframes v2ringa{0%{--s1:.6;--a1:.85}80%,100%{--s1:2.6;--a1:0}}\n@keyframes v2ringb{0%{--s2:.6;--a2:.85}80%,100%{--s2:2.6;--a2:0}}\n@keyframes v2ringf{0%{opacity:.85;transform:scale(.9)}70%,100%{opacity:0;transform:scale(2.3)}}"   # 冻结点用的旧环


def tab_css():
    s = '.vt .dot'
    return '\n'.join([
        B15[0],
        s + "{isolation:isolate;background:var(--bbg,linear-gradient(180deg,rgba(204,128,114,.95),rgba(165,88,74,.88)));color:rgba(255,255,255,1);font-weight:600;"
        "box-shadow:var(--bsh,inset 0 2rpx 0 rgba(255,255,255,.55),inset 0 -2rpx 0 rgba(90,30,20,.25),0 0 0 2rpx rgba(255,255,255,.45));}",
        s + "::before{display:var(--af,block);content:'';position:absolute;z-index:-1;left:50%;top:50%;width:88rpx;height:60rpx;margin:-30rpx 0 0 -44rpx;border-radius:50%;pointer-events:none;"
        "background:radial-gradient(closest-side,rgba(176,88,72,.6),rgba(176,88,72,0));opacity:.25;}",
        "@media (prefers-reduced-motion:no-preference){\n" + s + "::before{animation:var(--an,v2halo 2.4s ease-in-out infinite);}\n" + s + "{animation:var(--an,v2bdb 2.4s ease-in-out infinite);}\n}",
        '.lite{--bbg:#A5483C;--bsh:none;--af:none;--an:none;}',
        KEYFRAMES, B15[1]]) + '\n'


def strip(text, mark):
    return re.sub(r'\n?' + re.escape(mark[0]) + r'.*?' + re.escape(mark[1]) + r'\n?', '\n', text, flags=re.S)


def rd(p):
    with open(os.path.join(ROOT, p), encoding='utf8') as f:
        return f.read()


def wr(p, t):
    with open(os.path.join(ROOT, p), 'w', encoding='utf8') as f:
        f.write(t)


ALIAS = {'pages/planapprove': 'components/pg-approve'}   # 问1009 壳化：审批页签页只是壳，模板真本在组件里


def wxml_of(key):
    key = ALIAS.get(key, key)
    p = key + '/index.wxml'
    return rd(p) if os.path.exists(os.path.join(ROOT, p)) else ''


def build():
    P, S = [], []
    L = {k: [] for k in BEAD}
    BD = []
    keys = sorted(set(list(PRIMARY) + list(SECONDARY) + list(LAMPS) + list(BADGES)))
    skipped = []
    for key in keys:
        wx = wxml_of(key)
        if not wx:
            continue
        for s in PRIMARY.get(key, []):
            P.append(pref(key, s)) if has_cls(wx, s) else skipped.append((key, s))
        for s in SECONDARY.get(key, []):
            S.append(pref(key, s)) if has_cls(wx, s) else skipped.append((key, s))
        for s, k in LAMPS.get(key, []):
            if all(c in wx or c in ('dr', 'da', 'dg', 'dv') for c in re.findall(r'\.([A-Za-z0-9_-]+)', s)):
                L[k].append(pref(key, s))
        for s in BADGES.get(key, []):
            if has_cls(wx, s):
                BD.append(pref(key, s))
    # pickup-tool / add-tool / pg-* 是 pgmod 拷贝，根上的标记类随源页走，不用另列
    o = ['/* V2-17 胶囊 / V2-15 圆点徽章：全站唯一一份（lab/v2skin.py 生成，别手改）。.lite 降级只改变量。页根标记类：' + ' '.join('%s=%s%s' % (marker(k), '@' if k.startswith(SHEET_DIR) else '', k) for k in _all_keys()) + ' */']
    o.append('.lite{--ts:none;--pbg:#46594E;--psh:none;--sbg:#F6F6F4;--ssh:inset 0 0 0 2rpx #D2D4D2;--af:none;--lsh:none;--an:none;--bE:#A5483C;--bW:#A88D4E;--bI:#4F7360;--bG:#7A7E84;--bbg:#A5483C;--bsh:none;}')
    if P:
        o.append(J(P) + P_BASE)
        o.append(J(P, '::after') + AFT % 'rgba(255,255,255,.35)')
    if S:
        o.append(J(S) + S_BASE)
        o.append(J(S, '::after') + AFT % 'rgba(60,76,68,.18)')
    nm = {'e': 'E', 'w': 'W', 'i': 'I', 'g': 'G'}
    for k, sels in L.items():
        if not sels:
            continue
        c1, c2, g = BEAD[k]
        o.append(J(sels) + "{position:relative;background:var(--b%s,radial-gradient(circle at 34%% 28%%,rgba(255,255,255,.95) 0 16%%,rgba(255,255,255,0) 17%%),radial-gradient(circle at 50%% 55%%,%s,%s));"
                 "box-shadow:var(--lsh,inset 0 -2rpx 2rpx rgba(0,0,0,.20),inset 0 0 0 1rpx rgba(255,255,255,.55),0 0 0 3rpx rgba(255,255,255,.62),0 0 16rpx 2rpx %s);}" % (nm[k], c1, c2, g))
        if k in ('e', 'w'):
            dur = '2.4s'   # E11b：03 稿（10-04）两类一律 2.4s，取晚于 15 图（10-03）的定稿
            o.append(J(sels, '::before') + "{display:var(--af,block);content:'';position:absolute;left:50%%;top:50%%;width:68rpx;height:68rpx;margin:-34rpx 0 0 -34rpx;border-radius:50%%;pointer-events:none;"
                     "background:radial-gradient(circle,%s 0,rgba(255,255,255,0) 66%%);opacity:.45;transform:scale(.85);}" % g)
            fz = [x for x in sels if re.search(r'mboard-dot|cu-mine-dot', x)]   # 客户现货页冻结：保持旧 3.2s、(.4,0,.2,1)、旧环关键帧 v2ringf
            fr = [x for x in sels if x not in fz]
            if fz:
                o.append(J(fz, '::after') + "{display:var(--af,block);content:'';position:absolute;left:-4rpx;top:-4rpx;right:-4rpx;bottom:-4rpx;border-radius:50%%;pointer-events:none;border:3rpx solid %s;opacity:0;transform:scale(.9);}" % g)
            if fr:
                o.append(J(fr, '::after') + RING2.replace('@RC@', re.match(r'rgba\((\d+,\d+,\d+),', g).group(1)))
            blk = "@media (prefers-reduced-motion:no-preference){\n"
            if fr:
                blk += J(fr, '::before') + "{animation:var(--an,v2halo %s ease-in-out infinite);}\n" % dur + J(fr, '::after') + "{animation:var(--an,%s);}\n" % RING2_AN
            if fz:
                blk += J(fz, '::before') + "{animation:var(--an,v2halo 3.2s cubic-bezier(.4,0,.2,1) infinite);}\n" + J(fz, '::after') + "{animation:var(--an,v2ringf 3.2s cubic-bezier(.4,0,.2,1) infinite);}\n"
            o.append(blk + "}")
    if any('mboard-dot' in x for ks in L.values() for x in ks):
        o.append('.mboard-dot.mboard-dot{animation:none;}')   # 看板条原有的跳动换成上面的灯珠光环
    if BD:
        o.append(J(BD) + "{position:relative;isolation:isolate;background:var(--bbg,linear-gradient(180deg,rgba(204,128,114,.95),rgba(165,88,74,.88)));color:rgba(255,255,255,1);font-weight:600;"
                 "box-shadow:var(--bsh,inset 0 2rpx 0 rgba(255,255,255,.55),inset 0 -2rpx 0 rgba(90,30,20,.25),0 0 0 2rpx rgba(255,255,255,.45));}")
        o.append(J(BD, '::before') + "{display:var(--af,block);content:'';position:absolute;z-index:-1;left:50%;top:50%;width:88rpx;height:60rpx;margin:-30rpx 0 0 -44rpx;border-radius:50%;pointer-events:none;"
                 "background:radial-gradient(closest-side,rgba(176,88,72,.6),rgba(176,88,72,0));opacity:.25;}")
        o.append("@media (prefers-reduced-motion:no-preference){\n" + J(BD, '::before') + "{animation:var(--an,v2halo 2.4s ease-in-out infinite);}\n" + J(BD) + "{animation:var(--an,v2bdb 2.4s ease-in-out infinite);}\n}")
    o.append(KEYFRAMES_APP)
    return '\n'.join(o) + '\n', skipped


CLS_RE = re.compile(r'(<(?:view|sheet)\b[^>]*?class=")([^"]*\{\{lite \? \'lite\' : \'\'\}\}[^"]*")')


def mark_wxml(key, wx):
    m = marker(key)
    if key in FROZEN_UNMARKED:
        return wx
    wx = re.sub(r'(class=")v(?:-[A-Za-z0-9-]+|\d+) ', r'\1', wx)
    if ((key.startswith('components/') or key.startswith(SHEET_DIR)) and key.endswith('-sheet')) or key in MULTI_ROOT:
        return CLS_RE.sub(lambda g: g.group(1) + m + ' ' + g.group(2), wx)
    return CLS_RE.sub(lambda g: g.group(1) + m + ' ' + g.group(2), wx, count=1)


def main():
    check = '--check' in sys.argv
    bad = []
    css, skipped = build()
    for s in skipped:
        print('wxml 里没有这个 class，跳过', s)
    keys = sorted(set(list(PRIMARY) + list(SECONDARY) + list(LAMPS) + list(BADGES)))
    for key in keys:
        if key in GEN or key in FROZEN_UNMARKED:
            continue
        wxp = key + '/index.wxml'
        if os.path.exists(os.path.join(ROOT, wxp)):
            wx = rd(wxp); nw = mark_wxml(key, wx)
            if nw != wx:
                if check: bad.append(wxp)
                else: wr(wxp, nw); print('挂标记', wxp)
    # 清掉各 wxss 里的旧段（含 pgmod 拷贝）
    for dp, _, fs in os.walk(ROOT):
        for f in fs:
            if not f.endswith('.wxss'):
                continue
            p = os.path.relpath(os.path.join(dp, f), ROOT)
            cur = rd(p)
            new = strip(strip(cur, B17), B15)
            if p == TABBAR + '/index.wxss':
                new = new.rstrip('\n') + '\n\n' + tab_css()
            if new != cur:
                if check: bad.append(p)
                else: wr(p, new.rstrip('\n') + '\n'); print('写了', p)
    # tab 栏根挂 v-tab
    tp = TABBAR + '/index.wxml'
    t = rd(tp)
    if 'bar vt ' not in t:
        nt = t.replace('class="bar v-tab ', 'class="bar ', 1).replace('class="bar ', 'class="bar vt ', 1)
        if check: bad.append(tp)
        else: wr(tp, nt); print('挂标记', tp)
    # 全局一份：写进 app.wxss 末尾的标记段（开发者工具的 wcsc 单文件编译认不得 app.wxss 里 @import 别的文件，preflight 十一会红，所以不拆文件）
    ap = 'app.wxss'
    a = rd(ap)
    a0 = re.sub(r'^@import "/styles/v2\.wxss";\n', '', a)
    a0 = strip(a0, BG).rstrip('\n') + '\n'
    src14 = open(os.path.join(ROOT, '..', 'lab', 'v2src', '14-入库录入页.wxss'), encoding='utf8').read()
    na = a0 + '\n' + BG[0] + '\n' + css + src14 + BG[1] + '\n'
    if na != a:
        if check: bad.append(ap)
        else: wr(ap, na); print('写了', ap, len(css.encode('utf8')), 'B')
    if check:
        if bad:
            print('\n'.join(bad)); sys.exit(1)
        print('ok')


if __name__ == '__main__':
    main()
