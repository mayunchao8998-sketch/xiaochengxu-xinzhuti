# -*- coding: utf-8 -*-
# 2026-10-04 夜 主包瘦身：去掉「本页 wxml / js / json 里一次也没出现」的样式选择器（纯死样式，不改任何在用的规则）。
# 保守：类名只要在本目录任一 wxml / js / wxs / json 里以子串出现，或者以 wxml 里 class="…前缀{{" / js 里 '前缀' + 拼接 的前缀开头，就算在用。
# 冻结面（stock / wxtask / millstock）和 pgmod 生成物（pg-* / add-tool / pickup-tool）不在这里改；改完源页后跑 `python3 lab/pgmod.py`。
#   python3 lab/deadcss_page.py          写
#   python3 lab/deadcss_page.py --list   只列
import os, re, sys, glob, subprocess
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'miniprogram')
os.chdir(ROOT)
SKIP = ('pages/add/', 'pages/customer/', 'pages/detail/docchain/', 'components/nodecard/', 'components/ai-card/', 'pages/stock/', 'pages/wxtask/', 'pages/millstock/', 'components/pg-', 'pages/add-tool/', 'pages/pickup-tool/', 'app.wxss')
CLS = re.compile(r'\.([A-Za-z_][\w-]*)')


LABJS = ''
for _f in glob.glob(os.path.join(ROOT, '..', 'lab', 'd*.js')):
    LABJS += open(_f, encoding='utf8', errors='ignore').read()
B = [re.compile(r'\n?' + re.escape(a) + r'.*?' + re.escape(b) + r'\n?', re.S) for a, b in [('/* ==V2-17 胶囊材质 begin（lab/v2skin.py 生成，别手改）== */', '/* ==V2-17 end== */'), ('/* ==V2-15 圆点徽章 begin（lab/v2skin.py 生成，别手改）== */', '/* ==V2-15 end== */')]]


def orig(p):
    # 从提交的版本出发（去掉 V2 生成段），可重复跑；演练里点名钉住的类（lab/d*.js 里出现）算在用
    t = subprocess.run(['git', 'show', 'HEAD:miniprogram/' + p], capture_output=True, text=True, cwd=ROOT).stdout
    for r in B:
        t = r.sub('\n', t)
    return t


def blob(d):
    t = ''
    for f in glob.glob(d + '/*'):
        if f.endswith(('.wxml', '.js', '.wxs', '.json')):
            t += open(f, encoding='utf8', errors='ignore').read()
    return t


def prefixes(t):
    ps = set(re.findall(r'([\w-]+)\{\{', t)) | set(re.findall(r"'([\w-]+)'\s*\+", t)) | set(re.findall(r'"([\w-]+)"\s*\+', t)) | set(re.findall(r'`([\w-]*)\$\{', t))
    return {p for p in ps if p}


def live(sel, used, ps):
    for c in CLS.findall(sel):
        if c in ('lite', 'v2', 'page'):
            continue
        if c in used or any(c.startswith(p) for p in ps) or re.search(r'\.' + re.escape(c) + r'(?![\w-])', LABJS):
            continue
        return False
    return True


def prune(css, used, ps):
    dead = []

    def fn(m):
        if m.group(3) is None:
            return m.group(0)
        sels = [x.strip() for x in m.group(3).split(',')]
        keep = [x for x in sels if live(x, used, ps)]
        if len(keep) == len(sels):
            return m.group(0)          # 一个字符都不动
        dead.extend(x for x in sels if x not in keep)
        if not keep:
            return ''
        return m.group(3)[:len(m.group(3)) - len(m.group(3).lstrip())] + ','.join(keep) + m.group(3)[len(m.group(3).rstrip()):] + '{' + m.group(4) + '}'
    res = re.sub(r'(/\*.*?\*/)|(@[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\})|([^{}@/]+)\{([^{}]*)\}', fn, css, flags=re.S)
    return res, dead


def main():
    lst = '--list' in sys.argv
    tot = 0
    for p in sorted(glob.glob('**/*.wxss', recursive=True)):
        if 'node_modules' in p or p.startswith(SKIP):
            continue
        t = orig(p) or open(p, encoding='utf8').read()
        u = blob(os.path.dirname(p)); ps = prefixes(u)
        new, dead = prune(t, u, ps)
        if dead:
            n = len(t.encode()) - len(new.encode()); tot += n
            print(p, len(dead), '条选择器', n, 'B')
            if lst:
                print('   ', dead[:40])
            else:
                open(p, 'w', encoding='utf8').write(new)
    print('合计', tot, 'B')


if __name__ == '__main__':
    main()
