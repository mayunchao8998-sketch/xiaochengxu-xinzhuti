# -*- coding: utf-8 -*-
"""把 shanjin-ui-design 里能机器判的规矩变成硬闸门，别再靠每次自觉。"""
import os, re, sys, collections

ROOT = sys.argv[1] if len(sys.argv)>1 else '.'   # 用法: python3 uicheck.py <miniprogram 目录>
TIERS = {22,24,26,30,34,56,76,108}          # 规矩 3：字阶只有这几档
# 规矩 5：4pt 网格 = 8rpx。这里两次踩坑，记下来：
# 第一次写死一张只到 96 的梯子，112/120/128/144/152/176/200 全被报成假阳性 —— 它们都是 8 的倍数。
# 第二次改成「只认 8 的倍数」，报告从 46 条炸到 255 条：4/12/20rpx 满项目都是。
# 那些不是随手写的。8rpx = 4px = 一个整格，4rpx = 2px = 半格，是设计系统自己允许的半步；
# 2rpx = 1px 是视觉微调（角标内边距、复选框对位、箭头压线），根本不是布局间距。
# 判法定死：4 的倍数在网格；小于等于 4rpx 的算微调，不报。剩下的才是真的没在网格上。
def on_grid(v):
    return v <= 4 or v % 4 == 0
WARN  = ('var(--warnfg)','#96601F','var(--out)','#BC5A36','var(--red)','#B24A38')

def marked(css, token):
    """规矩 18 的就地豁免，照 PURE-OK 的样子：
       在声明块里写一行 /* WARN-OK 理由 */（或 TIER-OK / GRID-OK），对应那条规则就不报。
       只给**针尖大的标记**用（一两个字的暂估/超卖标、纯数字列、破坏性操作按钮），
       整句提示一律老老实实改成淡底 + 深中性字 + 一道竖标。
       写豁免必须带理由 —— 没理由的豁免等于把闸门关了。
    """
    ok = set()
    for m in re.finditer(r'([^{}]+)\{([^{}]*)\}', css):
        if token in m.group(2):
            # 选择器那一段里可能夹着上一条规则后面的注释（这里没剥注释），
            # 剥掉再归一化，否则 `/* 说明 */ .ptag` 跟 check() 里的 `.ptag` 对不上，
            # 豁免就静默失效 —— 2026-09-05 .ptag 就是这么漏的。
            sel = re.sub(r'/\*.*?\*/', ' ', m.group(1), flags=re.S)
            ok.add(' '.join(sel.split()))
    return ok

_WXML_CACHE = {}
def _wxml_of(path):
    """同目录下的 wxml（组件/页面都是 index.wxml 的规矩）。"""
    d = os.path.dirname(path)
    if d not in _WXML_CACHE:
        txt = ''
        for f in os.listdir(d):
            if f.endswith('.wxml'):
                txt += open(os.path.join(d, f), encoding='utf-8').read()
        _WXML_CACHE[d] = txt
    return _WXML_CACHE[d]

def cjk_in_class(path, sel):
    """选择器里最后一个 class 名，去 wxml 找它的节点，看标签之间的字面量有没有中文。
       {{...}} 里的插值不算 —— 那是数据，看不出来；只判写死在模板里的中文。
       返回找到的那段中文，没有就返回 ''。"""
    names = re.findall(r'\.([A-Za-z0-9_-]+)', sel)
    if not names:
        return ''
    cls = names[-1]
    wxml = _wxml_of(path)
    for m in re.finditer(r'class="([^"]*)"[^>]*>([^<]*)', wxml):
        if cls not in re.findall(r'[A-Za-z0-9_-]+', m.group(1)):
            continue
        txt = re.sub(r'\{\{.*?\}\}', '', m.group(2))
        z = re.search(r'[\u4e00-\u9fa5]+', txt)
        if z:
            return z.group(0)
    return ''

def rules(css):
    """粗切成 (选择器, 声明块)。够用了——wxss 没有嵌套。"""
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    return re.findall(r'([^{}]+)\{([^{}]*)\}', css)

def check(path):
    css = open(path, encoding='utf-8').read()
    rel = os.path.relpath(path, ROOT)
    out = []
    OKW = marked(css, 'WARN-OK')   # 规矩 18 就地豁免
    OKT = marked(css, 'TIER-OK')   # 规矩 3（字阶）就地豁免
    OKG = marked(css, 'GRID-OK')   # 规矩 5（间距网格）就地豁免
    for sel, body in rules(css):
        sel = ' '.join(sel.split())
        # 规矩 9：wxss 不认通配符和子选择器
        if '*' in sel or '>' in sel:
            out.append((rel, sel, '非法选择器'))
        for m in re.finditer(r'font-size:\s*(\d+(?:\.\d+)?)rpx', body):
            v = float(m.group(1))
            if v not in TIERS and sel not in OKT:
                out.append((rel, sel, '字号不在 7 档：%grpx' % v))
        # 规矩 6：中文不许负字距。凡是负字距，都得是纯数字/英文的行。
        # 老写法把「有负字距」直接当违规报，43 条全是 .hv/.fv/.iamt 这种纯数字位 —— 规矩本来就准的。
        # 现在去 wxml 里量：这个 class 的节点里如果出现了中文字面量，才算违规；量不到就不报。
        for m in re.finditer(r'letter-spacing:\s*(-[\d.]+)rpx', body):
            zh = cjk_in_class(path, sel)
            if zh:
                out.append((rel, sel, '负字距 %srpx 落在中文上：%s' % (m.group(1), zh)))
        # 规矩 5：间距走 4pt 网格
        for prop in ('margin','padding'):
            for m in re.finditer(prop + r'(?:-(?:top|bottom|left|right))?:\s*([^;]+)', body):
                for tok in m.group(1).split():
                    mm = re.fullmatch(r'(-?)(\d+(?:\.\d+)?)rpx', tok)
                    if mm and not on_grid(float(mm.group(2))) and sel not in OKG:
                        out.append((rel, sel, '%s 不在网格：%s' % (prop, tok)))
        # 规矩 18：整句提示不许染成饱和琥珀/红；语义色只留给小面积数字
        fs = re.search(r'font-size:\s*(\d+)rpx', body)
        col = re.search(r'(?<!-)color:\s*([^;]+)', body)
        if fs and col and int(fs.group(1)) <= 24:
            c = col.group(1).strip()
            if any(w in c for w in WARN) and 'background' not in body and sel not in OKW:
                out.append((rel, sel, '小字整句用了语义色 %s（规矩 18：淡玻璃底 + 深中性字）' % c))
    return out

hits = []
for dirpath, _, files in os.walk(ROOT):
    for f in files:
        if f.endswith('.wxss'):
            hits += check(os.path.join(dirpath, f))

by = collections.Counter(h[2].split('：')[0].split('（')[0] for h in hits)
for k, v in by.most_common():
    print('%-28s %d' % (k, v))
print('---- 共 %d 条 ----' % len(hits))
for h in hits:
    print('%-42s %-26s %s' % h)
