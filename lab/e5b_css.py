#!/usr/bin/env python3
# E5b：wxss -> 网页 css。python3 lab/e5b_css.py <wxss相对 miniprogram 的路径> [组件名]
# 给组件名时：选择器末段挂 [data-c="名"]（样式隔离），:host -> [data-host="名"]。@import 内联。
import re, sys, os, importlib.util
here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('render_geo', os.path.join(here, 'audit', 'render_geo.py'))
rg = importlib.util.module_from_spec(spec); spec.loader.exec_module(rg)
ROOT = os.path.join(here, '..', 'miniprogram')

def inline(path, depth=0):
    s = open(path, encoding='utf-8').read()
    def rep(m):
        t = m.group(1)
        p = os.path.normpath(os.path.join(ROOT, t.lstrip('/')) if t.startswith('/') else os.path.join(os.path.dirname(path), t))
        if os.path.exists(p) and depth < 3: return inline(p, depth + 1)
        return ''
    return re.sub(r'@import\s+["\']([^"\']+)["\'];?', rep, s)

def scope_sel(sel, name):
    out = []
    for part in sel.split(','):
        p = part.strip()
        if not p: continue
        if p.startswith(':host'):
            out.append(p.replace(':host', '[data-host="%s"]' % name, 1)); continue
        # 末段复合选择器：在第一个伪类/伪元素前插入属性
        m = re.search(r'([^\s>+~]*)$', p)
        last = m.group(1); head = p[:len(p) - len(last)]
        i = len(last)
        depth = 0
        for k, ch in enumerate(last):
            if ch == '[': depth += 1
            elif ch == ']': depth -= 1
            elif ch == ':' and depth == 0: i = k; break
        out.append(head + last[:i] + '[data-c="%s"]' % name + last[i:])
    return ','.join(out)

def scope_css(css, name):
    res = []; i = 0; n = len(css)
    while i < n:
        j = css.find('{', i)
        if j < 0: res.append(css[i:]); break
        sel = css[i:j]
        # 找匹配的 }
        d = 1; k = j + 1
        while k < n and d:
            if css[k] == '{': d += 1
            elif css[k] == '}': d -= 1
            k += 1
        body = css[j + 1:k - 1]
        s = sel.strip()
        if s.startswith('@media') or s.startswith('@supports'):
            res.append(s + '{' + scope_css(body, name) + '}')
        elif s.startswith('@'):
            res.append(s + '{' + body + '}')
        else:
            res.append(scope_sel(s, name) + '{' + body + '}')
        i = k
    return '\n'.join(res)

if __name__ == '__main__':
    f = sys.argv[1]; name = sys.argv[2] if len(sys.argv) > 2 else None
    p = os.path.join(ROOT, f)
    if not os.path.exists(p): print(''); sys.exit(0)
    c = rg.css(inline(p))
    if name: c = scope_css(c, name)
    sys.stdout.write(c)
