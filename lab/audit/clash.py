# -*- coding: utf-8 -*-
"""页面 wxss 里的类名如果和 app.wxss 的全局类重名，两条规则会合并，
全局那条没被覆盖的属性会活下来（display/padding/white-space 这种最阴）。
.plate 就是这么把挂牌搞歪的。这个必须是硬闸门。"""
import os, re, sys
ROOT = sys.argv[1] if len(sys.argv)>1 else '.'   # 用法: python3 clash.py <miniprogram 目录>
# 只认「裸单类选择器」：一条选择器整个就是 .foo（可以逗号分几条，每条都得是裸单类）。
# 复合的（.lv.on、.lever.r .knob、.card .title）管不到页面里同名的裸类——
# 原来不分这个，24 条报警里 22 条是这种假阳性，真的那 2 条淹在里面没人看
# （2026-08-30：闸门噪音太大就等于没有闸门）。
BARE = re.compile(r'^\.([A-Za-z][\w-]*)$')
def classes(css, bare_only=True):
    css = re.sub(r'/\*.*?\*/','',css,flags=re.S)
    out={}
    for sel,body in re.findall(r'([^{}]+)\{([^{}]*)\}', css):
        for one in sel.split(','):
            one = one.strip()
            m = BARE.match(one)
            if m:
                out.setdefault(m.group(1),[]).append(' '.join(body.split())[:90])
            elif not bare_only:
                for c in re.findall(r'\.([A-Za-z][\w-]*)', one):
                    out.setdefault(c,[]).append(' '.join(body.split())[:90])
    return out
g = classes(open(os.path.join(ROOT,'app.wxss'),encoding='utf-8').read())
bad=0
for dp,_,fs in os.walk(ROOT):
    for f in fs:
        if not f.endswith('.wxss') or dp==ROOT: continue
        p=os.path.join(dp,f)
        for c,bodies in classes(open(p,encoding='utf-8').read()).items():
            if c in g:
                bad+=1
                print('撞车  %-38s .%s' % (os.path.relpath(p,ROOT), c))
                print('        全局 app.wxss ← %s' % g[c][0])
                print('        本页        ← %s' % bodies[0])
print('---- 撞车 %d 处 ----' % bad)
