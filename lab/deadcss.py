# -*- coding: utf-8 -*-
# 死样式扫描：wxss 里的 class 选择器，类名在 miniprogram 全部 wxml/js/wxs 里一次也没出现、且不是动态拼接前缀 → 死样式。
# 用法：python3 lab/deadcss.py            只列
#       python3 lab/deadcss.py --apply    删掉（BOARD4 块不动）
import re, os, sys
root = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'miniprogram')
# 闻喜库相关页（用户 10-04：闻喜库任何改动先停）不扫不删
SKIP = ('pages/wxtask/', 'pages/millstock/')
def rd(p): return open(p, encoding='utf-8', errors='ignore').read()
def corpus():
    t = ''
    for r, d, f in os.walk(root):
        for x in f:
            if x.endswith(('.wxml', '.js', '.wxs')): t += rd(os.path.join(r, x)) + '\n'
    return t
def risky(c, txt):
    # 动态拼接：任一以 - 或 _ 结尾的前缀后面紧跟引号、{{、${
    for m in re.finditer(r'[-_]', c):
        p = c[:m.start() + 1]
        if re.search(re.escape(p) + r'(?:[\'"`]|\{\{|\$\{)', txt): return True
    # 问589 d720：「}}-{{」「}}-x」式拼接（如 {{a ? 'jc' : 'bb'}}-{{b ? 'g' : 'c'}} 拼出 jc-c），前缀后面不跟引号，上一条认不出
    return any(r.fullmatch(c) for r in glued(txt))
_GLUED = {}
_Q = r"""\s*(?:'([\w-]*)'|"([\w-]*)")\s*"""
def _lits(body):
    # 只认「条件 ? '串' : '串'」（可嵌套在冒号后）这类全字面分支，返回分支串；有变量分支就返回 None
    out = []
    while True:
        m = re.fullmatch(r'[^?]*\?' + _Q + r':(.*)', body, re.S)
        if not m: break
        out.append(m.group(1) if m.group(1) is not None else m.group(2)); body = m.group(3)
    m = re.fullmatch(_Q, body)
    if not (out and m): return None
    return out + [m.group(1) if m.group(1) is not None else m.group(2)]
def glued(txt):
    # 「花括号后紧跟 - 或 _」拼出的类名片段（如 {{a ? 'jc' : 'bb'}}-{{b ? 'g' : 'c'}}）展开成正则：全字面分支取这几个串，否则 [\w-]+；
    # 字面部分照抄，且必须带字母，免得 {{x}}-{{y}} 这种全变量片段把所有带横杠的类都认成在用
    k = id(txt)
    if k in _GLUED: return _GLUED[k]
    out = []
    for tok in re.findall(r'(?:[\w-]|\{\{.*?\}\})+', txt):
        if not re.search(r'\}\}[-_]', tok): continue
        rx = ''; fixed = ''; last = 0
        for m in re.finditer(r'\{\{(.*?)\}\}', tok):
            seg = tok[last:m.start()]; rx += re.escape(seg); fixed += seg; last = m.end()
            ls = _lits(m.group(1))
            if ls is None: rx += r'[\w-]+'
            else: rx += '(?:' + '|'.join(re.escape(x) for x in ls) + ')'; fixed += ''.join(ls)
        rx += re.escape(tok[last:]); fixed += tok[last:]
        if re.search(r'[A-Za-z]', fixed): out.append(re.compile(rx))
    _GLUED[k] = out
    return out
def dead_class(c, txt): return c not in txt and not risky(c, txt)
RULE = re.compile(r'(?<![\w-])([^{}@;/]+?)\{([^{}]*)\}')
def scan(p, txt):
    w = rd(p); b = w.find('/* ===== BOARD4 begin'); head = w if b < 0 else w[:b]; tail = '' if b < 0 else w[b:]
    cm = re.compile(r'/\*.*?\*/', re.S)
    dead = []
    def keep(m):
        sel = m.group(1).strip()
        if re.match(r'^[\d.%,\s]+$', sel) or sel in ('from', 'to') or not sel: return m.group(0)
        alts = [a for a in sel.split(',') if a.strip()]
        for a in alts:
            cls = re.findall(r'\.([A-Za-z_][\w-]*)', a)
            if not (cls and any(dead_class(c, txt) for c in cls)): return m.group(0)
        dead.append(sel); return ''
    # 保留注释位置：先把注释换成占位，再还原
    parts = []; last = 0; out = ''
    for c in cm.finditer(head):
        out += RULE.sub(keep, head[last:c.start()]) + c.group(0); last = c.end()
    out += RULE.sub(keep, head[last:])
    return dead, out + tail, w
if __name__ == '__main__':
    txt = corpus(); tot = 0; n = 0
    for r, d, f in os.walk(root):
        for x in f:
            if not x.endswith('.wxss'): continue
            p = os.path.join(r, x)
            if any(os.path.relpath(p, root).startswith(k) for k in SKIP): continue
            dead, new, old = scan(p, txt)
            if dead:
                tot += len(old) - len(new); n += len(dead)
                print('%6d  %3d 条  %s' % (len(old) - len(new), len(dead), os.path.relpath(p, root)))
                if '--apply' in sys.argv: open(p, 'w', encoding='utf-8').write(new)
    print('合计 %d 条，%d 字节' % (n, tot))
