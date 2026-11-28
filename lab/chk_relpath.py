#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""问398：全 miniprogram 树相对路径必须解析到存在的文件。
查 js require/import（./ ../ / 开头）、json usingComponents（./ ../ / 开头）、wxml import/include/wxs src、wxss @import、app.json pages。
旧闸 _res74 对解析不到的引用静默丢弃，搬目录后断路径查不出来；本闸反过来，断一条就红。
用法：python3 chk_relpath.py [miniprogram 目录]（默认当前目录）。退出码 0 全通，1 有断。"""
import io, os, re, json, sys

def _nocmt(s):
    return re.sub(r'(^|[^:\'"\\])//[^\n]*', r'\1', re.sub(r'/\*[\s\S]*?\*/', '', s))

def _rel(ref):
    return ref.startswith(('./', '../', '/'))

def _ok(root, base, ref, exts, dirindex=False):
    q = os.path.normpath(os.path.join(root, ref[1:])) if ref.startswith('/') else os.path.normpath(os.path.join(os.path.dirname(base), ref))
    for e in exts:
        if os.path.isfile(q + e): return True
    if dirindex and os.path.isfile(os.path.join(q, 'index.js')): return True
    return False

def scan(root):
    bad = []
    for d, ds, fs in os.walk(root):
        ds[:] = [x for x in ds if x not in ('node_modules', 'miniprogram_npm', '.git')]
        for fn in fs:
            p = os.path.join(d, fn)
            ext = fn.rsplit('.', 1)[-1] if '.' in fn else ''
            if ext not in ('js', 'wxs', 'json', 'wxml', 'wxss'): continue
            try: s = io.open(p, encoding='utf-8').read()
            except Exception: continue
            shown = os.path.relpath(p, root)
            refs = []   # (引用, 候选后缀, 允许目录 index)
            if ext in ('js', 'wxs'):
                c = _nocmt(s)
                for m in re.findall(r"\brequire\(\s*['\"]([^'\"]+)['\"]", c) + re.findall(r"^\s*import\s[^;\n]*?from\s*['\"]([^'\"]+)['\"]", c, flags=re.M) + re.findall(r"^\s*import\s*['\"]([^'\"]+)['\"]", c, flags=re.M):
                    if _rel(m): refs.append((m, ['', '.js', '.json', '.wxs'], True))
            elif ext == 'json':
                try: o = json.loads(s)
                except Exception: continue
                if isinstance(o, dict):
                    for v in (o.get('usingComponents') or {}).values():
                        if isinstance(v, str) and _rel(v):
                            for e in ('.json', '.js', '.wxml'): refs.append((v, [e], False))
                    if fn == 'app.json' and os.path.dirname(p) == root:
                        pgs = [(pg, '') for pg in o.get('pages') or []]
                        for sp in (o.get('subpackages') or o.get('subPackages') or []):
                            pgs += [(sp.get('root', '').rstrip('/') + '/' + pg, '') for pg in sp.get('pages') or []]
                        for pg, _ in pgs:
                            for e in ('.js', '.wxml'):
                                if not os.path.isfile(os.path.join(root, pg + e)): bad.append('%s：页面 %s 缺 %s' % (shown, pg, e))
            elif ext == 'wxml':
                c = re.sub(r'<!--[\s\S]*?-->', '', s)
                for m in re.findall(r"<(?:import|include|wxs)\b[^>]*\bsrc=['\"]([^'\"]+)['\"]", c):
                    if _rel(m) and '{{' not in m: refs.append((m, [''], False))
            elif ext == 'wxss':
                c = re.sub(r'/\*[\s\S]*?\*/', '', s)
                for m in re.findall(r"@import\s+['\"]([^'\"]+)['\"]", c):
                    if _rel(m): refs.append((m, ['', '.wxss'], False))
            for ref, exts, di in refs:
                if not _ok(root, p, ref, exts, di): bad.append('%s：%s 解析不到（试 %s）' % (shown, ref, '/'.join(exts) or '原名'))
    return sorted(set(bad))

if __name__ == '__main__':
    r = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '.')
    b = scan(r)
    for x in b: print('  ✗ ' + x)
    print('✗ 相对路径断了 %d 处' % len(b) if b else '✓ 全树相对路径均解析到存在的文件')
    sys.exit(1 if b else 0)
