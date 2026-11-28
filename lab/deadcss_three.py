# -*- coding: utf-8 -*-
# 2026-10-04 夜 §八-16（审核定：先清客户现货、docchain、nodecard 三处没人用的样式，不拆分包）
# 判死口径（比 deadcss_page.py 更保守，按「全仓」）：
#   语料＝miniprogram 全部 wxml/js/wxs/json ＋ cloudfunctions 全部 js（去 node_modules）＋ lab/d*.js（演练钉住的类算在用）。
#   类名以完整词（前后不是字母数字 - _）出现在语料任一处 → 在用；
#   语料里出现的动态拼接前缀（class="前缀{{"、'前缀' +、"前缀" +、`前缀${`）是类名开头 → 在用；
#   类名在 - / _ 处截出的任一前缀后面紧跟引号、{{、${ → 在用（同 deadcss.py 的 risky）。
#   一条选择器里只要有一个类死了，这条选择器就匹配不到任何节点 → 死；规则的选择器全死才删整条，部分死只删死的那几项。
#   @keyframes：删完后本文件和语料、app.wxss 里都不再引用的才删。
# customer 与 pg-spot 两份 wxss 逐字一致（preflight【四十四】），这里对 customer 算一遍、两份写同样结果（pg-spot 头上 @import 行保留）。
#   python3 lab/deadcss_three.py           只列
#   python3 lab/deadcss_three.py --apply   写
import os, re, sys, json
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
MP = os.path.join(R, 'miniprogram')
TARGETS = ['pages/customer/index.wxss', 'pages/detail/docchain/index.wxss', 'components/nodecard/index.wxss']
MIRROR = {'pages/customer/index.wxss': 'components/pg-spot/index.wxss'}


def rd(p):
    return open(p, encoding='utf-8', errors='ignore').read()


def _walk(base, exts):
    t = []
    for r, ds, fs in os.walk(base):
        if 'node_modules' in r:
            continue
        for f in fs:
            if f.endswith(exts):
                t.append(rd(os.path.join(r, f)))
    return t


# 全仓公共部分：utils（页面 js 要用的函数可能回类名）、云函数（服务端回来的值可能当类名）
COMMON = '\n'.join(_walk(os.path.join(MP, 'utils'), ('.js',)) + _walk(os.path.join(R, 'cloudfunctions'), ('.js',)))
LABS = [rd(os.path.join(R, 'lab', f)) for f in sorted(os.listdir(os.path.join(R, 'lab'))) if re.match(r'd.*\.js$', f)]
# 全仓（只用来列命中位置，给审查看「别处出现的同名类不在本作用域」）
ALL = None


def scope_txt(t):
    """该 wxss 能作用到的节点＝本目录 wxml（组件默认样式隔离，三份都没开 apply-shared / addGlobalClass）；
    类名可能来自本目录 js / wxs / json，及 COMMON。customer 另并 pg-spot 目录（两份同一份样式）。"""
    dirs = [os.path.dirname(os.path.join(MP, t))]
    if t in MIRROR:
        dirs.append(os.path.dirname(os.path.join(MP, MIRROR[t])))
    loc = '\n'.join(sum((_walk(d, ('.wxml', '.js', '.wxs', '.json')) for d in dirs), []))
    # 演练：只有点名了本目录的演练才算钉住（别页同名类的演练不算）
    keys = [os.path.relpath(d, MP) for d in dirs]
    lab = '\n'.join(x for x in LABS if any(k in x for k in keys))
    return loc, loc + '\n' + COMMON + '\n' + lab


def make_live(t):
    loc, txt = scope_txt(t)
    pfx = set(re.findall(r'([\w-]+)\{\{', loc)) | set(re.findall(r"'([\w-]+)'\s*\+", txt)) | set(re.findall(r'"([\w-]+)"\s*\+', txt)) | set(re.findall(r'`([\w-]+)\$\{', txt))
    memo = {}

    def live(c):
        if c in memo:
            return memo[c]
        v = bool(re.search(r'(?<![\w-])' + re.escape(c) + r'(?![\w-])', txt)) or any(c.startswith(p) for p in pfx)
        if not v:
            for m in re.finditer(r'[-_]', c):
                q = c[:m.start() + 1]
                if re.search(re.escape(q) + r'(?:[\'"`]|\{\{|\$\{)', txt):
                    v = True
                    break
        memo[c] = v
        return v
    return live, txt


live = None
TXT = ''


def sel_dead(s):
    return any(not live(c) for c in re.findall(r'\.([A-Za-z_][\w-]*)', s))


def process(css):
    """返回 (新 css, 删掉的选择器列表)。只处理顶层普通规则（本三份没有 @media）；@keyframes 另算。"""
    out, i, n, dead = [], 0, len(css), []
    while i < n:
        if css.startswith('/*', i):
            j = css.index('*/', i) + 2
            out.append(css[i:j]); i = j; continue
        if css[i] == '@':
            # @keyframes / @import 原样拷，最后再判 keyframes
            j = css.find('{', i); k = css.find(';', i)
            if k != -1 and (j == -1 or k < j):
                out.append(css[i:k + 1]); i = k + 1; continue
            depth, j2 = 0, j
            while True:
                if css[j2] == '{': depth += 1
                elif css[j2] == '}':
                    depth -= 1
                    if depth == 0: break
                j2 += 1
            out.append(css[i:j2 + 1]); i = j2 + 1; continue
        j = css.find('{', i)
        if j == -1:
            out.append(css[i:]); break
        # 选择器前的空白/换行留着
        pre = re.match(r'\s*', css[i:j]).group(0)
        sel = css[i + len(pre):j]
        k = css.index('}', j)
        body = css[j:k + 1]
        alts = sel.split(',')
        keep = [a for a in alts if not sel_dead(a)]
        gone = [a.strip() for a in alts if sel_dead(a)]
        dead += gone
        if not keep:
            i = k + 1   # 整条删：前导空白一并去掉（下一条的前导换行接上）
            continue
        if gone:
            sel = ','.join(a.strip() for a in keep) + ' ' * (sel != sel.rstrip())
        out.append(pre + sel + body)
        i = k + 1
    new = ''.join(out)
    # 不再被引用的 @keyframes
    app = rd(os.path.join(MP, 'app.wxss'))
    for m in list(re.finditer(r'@keyframes\s+([\w-]+)\s*\{', new)):
        name = m.group(1)
        rest = new[:m.start()] + new[m.end():]
        if re.search(r'(?<![\w-])' + name + r'(?![\w-])', rest) or re.search(r'(?<![\w-])' + name + r'(?![\w-])', TXT) or name in app:
            continue
        s = m.start(); d, q = 0, m.end() - 1
        while True:
            if new[q] == '{': d += 1
            elif new[q] == '}':
                d -= 1
                if d == 0: break
            q += 1
        e = q + 1
        if new[e:e + 1] == '\n': e += 1
        new = new[:s] + new[e:]
        dead.append('@keyframes ' + name)
    return new, dead


if __name__ == '__main__':
    apply = '--apply' in sys.argv
    total = 0
    allfiles = [(os.path.relpath(os.path.join(r, f), R), rd(os.path.join(r, f))) for base in (MP, os.path.join(R, 'cloudfunctions')) for r, ds, fs in os.walk(base) if 'node_modules' not in r for f in fs if f.endswith(('.wxml', '.js', '.wxs', '.json'))]
    for t in TARGETS:
        live, TXT = make_live(t)
        p = os.path.join(MP, t)
        css = rd(p)
        new, dead = process(css)
        sz = lambda s: len(re.sub(r'\s+', ' ', re.sub(r'/\*.*?\*/', '', s, flags=re.S)).encode())
        saved = sz(css) - sz(new)
        total += saved * (2 if t in MIRROR else 1)
        print('## %s（压缩后少 %d 字节%s）' % (t, saved, '，pg-spot 同样再少一份' if t in MIRROR else ''))
        for d in dead:
            hits = []
            for c in re.findall(r'\.([A-Za-z_][\w-]*)', d):
                if not live(c):
                    h = sorted({f for f, x in allfiles if re.search(r'(?<![\w-])' + re.escape(c) + r'(?![\w-])', x)})
                    hits.append('.%s 全仓命中 %d 处%s' % (c, len(h), ('：' + '、'.join(h[:6]) + ('…' if len(h) > 6 else '')) if h else ''))
            print('  - ' + d + ('    〔' + '；'.join(hits) + '〕' if hits else ''))
        if apply:
            open(p, 'w', encoding='utf-8').write(new)
            if t in MIRROR:
                mp = os.path.join(MP, MIRROR[t])
                old = rd(mp)
                head = old[:old.index('\n') + 1]
                assert head.startswith('@import'), head
                open(mp, 'w', encoding='utf-8').write(head + new)
    print('合计约少 %d 字节（未乘 0.93）' % total)
