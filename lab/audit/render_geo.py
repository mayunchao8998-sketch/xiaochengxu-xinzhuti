#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""第四道闸门「渲染几何」的量具：把 wxml/wxss 渲染成网页，量出来，不靠眼看。

    # 1) 在设备上打包（容器里没有小程序源码）
    cd <仓库根>/miniprogram
    tar czf ../lab/_render.tgz app.wxss app.json $(find pages custom-tab-bar components -name '*.wxml' -o -name '*.wxss')
    # 2) 把包搬进容器，解开，然后
    python3 render_geo.py          # 生成 out/*.html
    node    render_geo.js          # 渲染 + 量 + 截图，结果落 geo.json / shot/

为什么必须渲染：2026-08-30 这套量具第一次跑就抓到经营月报的三格横向溢出 76rpx——
吨数带三位小数、旁边挂同样三位小数的增量，两串数字中间没有断字点，三等分排不下。
代码扫描、语法检查、28 个演练，一个都抓不到，因为它不是逻辑错，是**量**的问题。

它能抓什么、不能抓什么：
  能   —— 横向溢出、同级块左右边界不齐、卡内留白不对称、整页结构错位
  不能 —— 真机像素级手感。容器里是 Noto 不是苹方，动画/印章/canvas 都不跑。
           别拿它抠字重和字距（第 7 条），那半只能在开发者工具或真机上看。

已知的假阳性，见到别当 bug：
  · 绝对定位 + 由数据给 left 的元素（看板走势气泡 .trendtip）——style 绑定被丢了
  · 逐字点亮的动效（.creed 八字）——if/else 两支同时渲染会叠在一起
  · <input> 在浏览器里的默认宽度比微信大，request 页的单位字会被顶出去一点点

  **flex:1 的格子里放 input 或不可断行的长数字，没写 min-width:0 → 它不肯缩，把页面撑宽。**
  三处都是这一个病：经营报告三格、建龙厂库存三个输入框、提货申请页的单位字。
"""
import re, os, sys, json, html

BLOCKISH = {'view':'div','scroll-view':'div','swiper':'div','swiper-item':'div','block':'div',
            'cover-view':'div','movable-area':'div','movable-view':'div','form':'div',
            'label':'label','picker':'div','picker-view':'div','checkbox-group':'div',
            'radio-group':'div','navigator':'div','slot':'div','page-container':'div'}
INLINE  = {'text':'span','cover-image':'span','icon':'span','checkbox':'span','radio':'span',
           'rich-text':'span','progress':'span'}
SELF    = {'image':'img','input':'input','canvas':'canvas','textarea':'textarea',
           'switch':'span','slider':'span','video':'div','camera':'div','map':'div',
           'ad':'div','open-data':'span','web-view':'div','audio':'div','official-account':'div'}

def ph(expr):
    """把 {{expr}} 换成长度大致合理的占位。"""
    e = expr.strip()
    low = e.lower()
    if re.search(r'price|amount|money|total|sum|fee|val|num|cnt|count|qty|weight|ton|w\b', low):
        return '1,234.56'
    if 'date' in low or 'time' in low or 'day' in low:
        return '2026-08-30'
    if 'name' in low or 'title' in low or 'label' in low:
        return '示例名称'
    if 'spec' in low:
        return 'Φ14×9000'
    if 'code' in low or 'no' in low:
        return 'SJTH-202608-001'
    if re.match(r"^'[^']*'$", e) or re.match(r'^"[^"]*"$', e):
        return e[1:-1]
    return '示例文字'

def clsfix(v):
    """class 里的三目/表达式，取第一个字符串字面量。"""
    def rep(m):
        inner = m.group(1)
        lits = re.findall(r"'([^']*)'|\"([^\"]*)\"", inner)
        for a,b in lits:
            s = a or b
            if s.strip(): return ' '+s+' '
        return ' '
    return re.sub(r'\{\{(.*?)\}\}', rep, v, flags=re.S)

TAG = re.compile(r'<(/?)([a-zA-Z][\w-]*)((?:\s[^<>]*?)?)(/?)>', re.S)
ATTR = re.compile(r'([:\w.-]+)\s*=\s*"([^"]*)"')

def conv(wxml):
    s = re.sub(r'<!--.*?-->', '', wxml, flags=re.S)
    out = []
    stack = []
    pos = 0
    for m in TAG.finditer(s):
        txt = s[pos:m.start()]
        pos = m.end()
        if txt.strip():
            t = re.sub(r'\{\{(.*?)\}\}', lambda x: ph(x.group(1)), txt, flags=re.S)
            out.append(html.escape(t, quote=False))
        close, tag, attrs, selfc = m.group(1), m.group(2), m.group(3) or '', m.group(4)
        low = tag.lower()
        if low in BLOCKISH: h = BLOCKISH[low]
        elif low in INLINE: h = INLINE[low]
        elif low in SELF:   h = SELF[low]
        else:               h = 'div'          # 自定义组件当块处理
        if close:
            out.append('</%s>' % h); continue
        a = dict(ATTR.findall(attrs))
        keep = []
        if 'class' in a:
            c = clsfix(a['class']).strip()
            c = re.sub(r'\s+', ' ', c)
            if c: keep.append('class="%s"' % html.escape(c))
        st = a.get('style','')
        if st and '{{' not in st:
            keep.append('style="%s"' % html.escape(st))
        elif st:
            # style 是数据给的（.trendtip 的 left 就是），这里给不出真值。
            # 打个记号让量尺跳过它——否则它会以 left:auto 落在 0 上，
            # 每次都报一条假的横向溢出。假阳性挂久了，这道闸门的溢出数就没人看了。
            keep.append('data-unresolved="1"')
        keep.append('data-wx="%s"' % low)
        void = low in ('image','input','canvas') or selfc == '/'
        if low == 'image':
            keep.append('src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="')
        if low == 'input':
            keep.append('value="示例"')
        if void:
            out.append('<%s %s>' % (h, ' '.join(keep)))
            if h in ('div','span','label','canvas','textarea','button'):
                out.append('</%s>' % h)
        else:
            out.append('<%s %s>' % (h, ' '.join(keep)))
    tail = s[pos:]
    if tail.strip():
        out.append(html.escape(re.sub(r'\{\{(.*?)\}\}', lambda x: ph(x.group(1)), tail, flags=re.S), quote=False))
    return ''.join(out)

def css(w):
    w = re.sub(r'/\*.*?\*/', '', w, flags=re.S)
    w = re.sub(r'@import[^;]*;', '', w)
    w = re.sub(r'([\d.]+)rpx', lambda m: '%spx' % m.group(1), w)
    # wxss 的 page 选择器 = html/body
    w = re.sub(r'(^|\})\s*page\s*\{', r'\1 body{', w)
    # 标签转成 div/span 后，类型选择器也必须同步，否则 picker 的收缩规则丢失。
    tags = sorted(set(BLOCKISH) | set(INLINE) | set(SELF), key=len, reverse=True)
    pattern = r'(?<![\w.#-])(' + '|'.join(map(re.escape, tags)) + r')(?![\w-])'
    w = re.sub(r'([^{}]+)\{', lambda m: re.sub(pattern,
        lambda t: '[data-wx="%s"]' % t.group(1), m.group(1)) + '{', w)
    return w

def page_paths(app):
    pages = list(app.get('pages') or [])
    for sp in (app.get('subpackages') or []) + (app.get('subPackages') or []):
        pages.extend(sp['root'].strip('/') + '/' + p for p in sp.get('pages', []))
    return list(dict.fromkeys(pages))

def page_name(route):
    return route.replace('/', '__')

if __name__ == '__main__':
    root = '.'
    app = css(open('app.wxss', encoding='utf-8').read())
    _aj = json.load(open('app.json', encoding='utf-8'))
    pages = page_paths(_aj)
    os.makedirs('out', exist_ok=True)
    made = []
    for p in pages:
        d = p                      # 'pages/xxx/index'
        wxml = d + '.wxml'; wxss = d + '.wxss'
        if not os.path.exists(wxml): continue
        body = conv(open(wxml, encoding='utf-8').read())
        pc = css(open(wxss, encoding='utf-8').read()) if os.path.exists(wxss) else ''
        name = page_name(d)
        doc = ('<!doctype html><meta charset="utf-8"><style>\n'
               'html,body{margin:0;padding:0;width:750px}\n'
               '*{box-sizing:border-box}\n'
               'div{display:block}span{display:inline}\n'
               'body{font:28px/1.6 "Noto Sans CJK SC","Noto Sans SC",sans-serif}\n'
               + app + '\n/* ---- page ---- */\n' + pc + '\n</style>\n' + body)
        open('out/%s.html' % name, 'w', encoding='utf-8').write(doc)
        made.append(name)
    print(len(made), ' '.join(made))
