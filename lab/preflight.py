#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""上传新版前的六道闸门。在 miniprogram/ 目录下跑：

    cd miniprogram && python3 ../lab/preflight.py

配合 check_consistency.py（导入导出/data 字段）和 lab 的 d1~d14 演练一起用。
退出码 0 才谈上传。

第六项查的是**用户定过的用词口径**。注释里也不许把废弃词当反例写出来——
那会让这道闸门天天报假阳性，报久了就没人当回事（和 name_guard 一个道理）。
"""
import json, io, os, re, glob, sys
# 2026-09-24 C2（路由表-C2-v2 §一-④）：页面逻辑可以搬进 logic.js（原页 Page(require('./logic.js')())，槽内模块 pg-* 同一份）。
# 各道闸读源码一律走 _rd(p)（口径审查 3，审核定：显式读，不拦截任何加载）：普通文件原样；pages/x/index.js、components/x/index.js
# 额外接上它**真正 require** 的 logic.js（先去掉注释再认 require）
import re as _re0
def _rd(p, errors=None):
    txt = io.open(p, encoding='utf-8', errors=errors).read() if errors else io.open(p, encoding='utf-8').read()
    sp = os.fspath(p).replace('\\', '/')
    if sp.endswith('/index.js') and ('/pages/' in '/' + sp or '/components/' in '/' + sp):
        code = _re0.sub(r'/\*[\s\S]*?\*/', '', _re0.sub(r'(^|[^:])//[^\n]*', r'\1', txt))
        for rel in _re0.findall(r"require\('([^']*logic\.js)'\)", code):
            lg = os.path.normpath(os.path.join(os.path.dirname(os.fspath(p)), rel))
            if os.path.exists(lg): txt += '\n' + io.open(lg, encoding='utf-8').read()
    return txt

import subprocess
ROOT = os.path.abspath('..')
print('=' * 60)
print('  项目：' + ROOT)
try:
    _cfg = json.load(io.open(os.path.join(ROOT, 'project.config.json'), encoding='utf-8'))
    print('  appid：' + str(_cfg.get('appid')))
except Exception:
    pass
if os.path.exists(os.path.join(ROOT, '.ACTIVE-PROJECT')):
    print('  ✓ 这是正在使用的项目')
else:
    print('  ⚠️  这个目录没有 .ACTIVE-PROJECT 标记 —— 很可能不是在用的项目！')
    print('     在这里改代码，手机上不会有任何变化。改之前先确认。')
print('=' * 60 + '\n')

bad = 0
def fail(m):
    global bad; bad += 1; print('  ✗ ' + m)
def ok(m): print('  ✓ ' + m)

app = json.load(io.open('app.json', encoding='utf-8'))
pages = set(app.get('pages', []))
for sp in app.get('subPackages', []) or app.get('subpackages', []) or []:
    for p in sp.get('pages', []):
        pages.add(sp['root'].rstrip('/') + '/' + p)

print('【一】页面注册：目录里有的页面，app.json 里都得有')
dirs = sorted(d for d in glob.glob('pages/*') if os.path.isdir(d))
n0 = bad
# ★ 2026-09-20：这条闸原来一刀切「目录在就必须注册」，理由是「点进去会白屏」——
# 而那个风险**只在还有入口指向它时才成立**。撤功能时本项目的做法是
# **留文件、去注册**（没有 git，删了不可恢复），那时目录一定还在。
# 所以判据改准：没注册可以，**但全项目不许再有任何一处跳向它** —— 真有人跳，白屏那条风险就回来了。
_allsrc = ''
for _f in glob.glob('**/*.js', recursive=True) + glob.glob('**/*.wxml', recursive=True):
    if 'node_modules' in _f: continue
    try: _allsrc += _rd(_f)
    except Exception: pass
for d in dirs:
    if d + '/index' not in pages:
        _route = '/' + d + '/index'
        if _route in _allsrc:
            fail(f'{d} 没注册，却还有地方跳向它 —— 点进去会白屏（要么注册回来，要么把那处入口也撤掉）')
for p in pages:
    if not os.path.exists(p + '.js'):
        fail(f'app.json 注册了 {p} 但文件不存在')
if bad == n0: ok(f'{len(dirs)} 个页面目录全部已注册')

print('\n【二】JSON 合法性')
n = 0
for f in glob.glob('**/*.json', recursive=True):
    if 'node_modules' in f: continue
    try: json.load(io.open(f, encoding='utf-8')); n += 1
    except Exception as e: fail(f'{f}: {e}')
ok(f'{n} 个 json 全部可解析')

print('\n【三】wxml 标签配平')
TAGS = ['view', 'text', 'block', 'scroll-view', 'picker', 'swiper', 'form', 'label', 'navigator']
n = n0 = 0; n0 = bad
for f in glob.glob('**/*.wxml', recursive=True):
    s = _rd(f)
    for t in TAGS:
        o = len(re.findall(r'<' + t + r'[\s>]', s)); c = s.count('</' + t + '>')
        if o != c: fail(f'{f}: <{t}> 开 {o} 闭 {c}')
    n += 1
if bad == n0: ok(f'{n} 个 wxml 标签配平')

print('\n【四】wxss 括号配平')
n = 0; n0 = bad
for f in glob.glob('**/*.wxss', recursive=True):
    s = _rd(f)
    if s.count('{') != s.count('}'): fail(f'{f}: 花括号 {s.count("{")}/{s.count("}")}')
    if s.count('(') != s.count(')'): fail(f'{f}: 圆括号 {s.count("(")}/{s.count(")")}')
    n += 1
if bad == n0: ok(f'{n} 个 wxss 括号配平')

print('\n【五】wxml 绑定的方法，js 里必须有')
n0 = bad
EV = (r'(?:bind|catch)(?:tap|change|input|blur|focus|confirm|load|error'
      r'|scrolltolower|scrolltoupper|longpress|submit|reset)="([A-Za-z_$][\w$]*)"')
for f in glob.glob('pages/*/index.wxml') + glob.glob('components/*/*.wxml'):
    js = f[:-5] + '.js'
    if not os.path.exists(js): continue
    src = _rd(js)
    for m in set(re.findall(EV, _rd(f))):
        if not re.search(r'(?:^|[\s,{])' + re.escape(m) + r'\s*(?:\(|:\s*function|=)', src, re.M):
            fail(f'{f}: 绑了 {m}，{os.path.basename(js)} 里找不到')
if bad == n0: ok('绑定方法齐全')

print('\n【六】scroll-view 横滚：设了 flex 就必须有 enable-flex')
# 微信的 scroll-view 内部还包了一层滚动容器，默认不开 flex——
# 不加 enable-flex，子节点就不是 flex item，display:flex 白设，
# 药丸退化成块级各占一行、紧紧贴在一起（2026-08-29 看板栽过）。
n0 = bad
for wxml in glob.glob('pages/*/index.wxml') + glob.glob('components/*/*.wxml'):
    wxss = wxml[:-5] + '.wxss'
    if not os.path.exists(wxss): continue
    ml = _rd(wxml)
    ss = _rd(wxss)
    for m in re.finditer(r'<scroll-view([^>]*)>', ml):
        attr = m.group(1)
        cm = re.search(r'class="([^"]+)"', attr)
        if not cm: continue
        for cls in cm.group(1).split():
            if '{' in cls or not cls: continue
            for d in re.finditer(r'(?m)^\s*\.' + re.escape(cls) + r'\s*\{([^}]*)\}', ss):
                if re.search(r'display\s*:\s*(flex|grid)', d.group(1)) and 'enable-flex' not in attr:
                    fail(f'{wxml}: .{cls} 设了 display:flex，但 scroll-view 没写 enable-flex')
if bad == n0: ok('scroll-view 的 flex 都开了 enable-flex')

print('\n【七】同页类名重复定义且属性冲突')
# 只追加新属性的分层写法是有意的，不报；同一个属性被后面盖掉才是隐患——
# 2026-08-29 detail 页的 .miss-box 就是这么被盖成琥珀底琥珀字的。
def _props(body):
    d = {}
    for kv in body.split(';'):
        if ':' in kv:
            k, v = kv.split(':', 1)
            if k.strip(): d[k.strip()] = v.strip()
    return d
n0 = bad
for wxss in glob.glob('pages/*/index.wxss') + glob.glob('components/*/*.wxss') + ['app.wxss']:
    if not os.path.exists(wxss): continue
    ss = _rd(wxss)
    seen = {}
    for m in re.finditer(r'(?m)^\s*(\.[A-Za-z0-9_-]+)\s*\{([^}]*)\}', ss):
        seen.setdefault(m.group(1), []).append((ss[:m.start()].count('\n') + 1, _props(m.group(2))))
    for cls, lst in sorted(seen.items()):
        if len(lst) < 2: continue
        first = lst[0][1]
        for ln, later in lst[1:]:
            clash = [k for k in first if k in later and later[k] != first[k]]
            if clash:
                fail(f'{wxss}:{ln} {cls} 覆盖了前面第 {lst[0][0]} 行的 {"、".join(clash)}')
if bad == n0: ok('没有互相覆盖的重复定义')

print('\n【八】颜色：不用纯色，一律暖调中间色（2026-08-30 用户重申）')
# 用户原话：「不要用纯色，要用灰色中间色。」两条一起查：
#   1. 纯黑纯白（#000 / #fff / white / black）—— 纯白在暖底上偏冷发飘，纯黑压不住。
#   2. 正灰（R==G==B，比如 #333333 / #888888）—— 那是冷的，跟整套暖底不搭。
#      灰要暖灰：--ink #1F1E1D / --ink2 #3D3A35 / --gray #8C867C / --gray2 #A8A199 / --faint #C4BDB2。
#
# 豁免改成**就地声明**（2026-08-30 改）：在那一行写 PURE-OK 加理由。
# 原来是按整个文件豁免，millstock 因为撕页日历被整份放过，
# 结果同一份文件里粘贴框和三个数字框的纯白一直没人查得到——一整个文件的洞。
# 半透明的 rgba(255,255,255,.x) 不算：那是高光，是光不是填充。
PURE_MARK = 'PURE-OK'
def _hex(c):
    c = c.lower().lstrip('#')
    if len(c) == 3: c = ''.join(x * 2 for x in c)
    return c[:6] if len(c) >= 6 else None
def _scan(f):
    """返回 [(行号, 色值, 毛病)]，跳过注释、跳过就地声明过的行。"""
    src = _rd(f)
    src = re.sub(r'/\*.*?\*/', lambda m: '\n' * m.group(0).count('\n'), src, flags=re.S)
    src = re.sub(r'//[^\n]*', '', src)
    out = []
    for k, line in enumerate(src.split('\n'), 1):
        raw = _rd(f).split('\n')[k - 1] if False else None
        for m in re.finditer(r'#[0-9a-fA-F]{3,8}\b', line):
            h = _hex(m.group(0))
            if not h: continue
            r0, g0, b0 = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
            if r0 == g0 == b0:
                why = '纯黑纯白' if h in ('000000', 'ffffff') else '正灰（冷）'
                out.append((k, m.group(0), why))
        if re.search(r'(?<![\w-])(color|background|background-color|fill|stroke)\s*:\s*(white|black)\b', line):
            out.append((k, 'white/black', '纯黑纯白'))
    return out
n0 = bad
_files = ['app.wxss']
for _d, _sub, _fs in os.walk('.'):
    if 'node_modules' in _d: continue
    for _f in _fs:
        if _f.endswith(('.wxss', '.js')) and not _f.endswith('app.wxss'):
            _files.append(os.path.relpath(os.path.join(_d, _f), '.'))
for f in sorted(set(_files)):
    if not os.path.exists(f): continue
    lines = _rd(f).split('\n')
    for ln, c, why in _scan(f):
        near = ' '.join(lines[max(0, ln - 4):ln + 1])
        if PURE_MARK in near:            # 就地声明过，放行
            continue
        fail(f'{f}:{ln} 用了{why} {c} —— 换暖调（--ink/--ink2/--gray/--gray2/--faint/--ondark），'
             f'确有理由就在那一行写 PURE-OK 加理由')
if bad == n0:
    ok('没有纯色、没有正灰')
    _decl = []
    for f in sorted(set(_files)):
        if not os.path.exists(f): continue
        for k, line in enumerate(_rd(f).split('\n'), 1):
            if PURE_MARK in line:
                _decl.append(f'{f}:{k} {line.strip()[:76]}')
    for d in _decl:
        print('         就地声明：' + d)

print('\n【九】用词口径（用户定过的，界面和注释都不许出现）')
BANNED = [
    ('授信',     '已废弃，一律「预付额度」——它不是银行给的信用额度'),
    ('闻喜一库', '已改称「闻喜承岳库」（2026-08-31 用户定）'),
]
# 旧称呼→新称呼的归一表本身必须留着旧词（老单据落库时写的就是它），
# 那一行写 WORD-OK 声明，跟第八道的 PURE-OK 一个路子。
n0 = bad
for word, why in BANNED:
    hit = []
    for f in glob.glob('**/*.wxml', recursive=True) + glob.glob('**/*.js', recursive=True) \
           + glob.glob('**/*.wxss', recursive=True):
        if 'node_modules' in f: continue
        for k, line in enumerate(_rd(f, errors='ignore').split('\n'), 1):
            if word in line and 'WORD-OK' not in line:
                hit.append(f'{f}:{k}')
    if hit: fail(f'还有「{word}」（{why}）：' + '、'.join(hit[:6]))
if bad == n0: ok('没有废弃用词')

print('\n【十】同一个页面里方法重名（后者悄悄盖掉前者）')
# 2026-09-02 栽的：pages/mine/index.js 里有两个 loadTodo，对象字面量同名键后者覆盖前者，
# 于是「我的待办」卡片那个 loadTodo 从来没被调用过，tdLoad 永远是 true，
# 卡片永远停在「正在看这条链上还有什么没走完…」。
# node --check 不报（语法完全合法），第五道「绑定的方法 js 里必须有」也不报——
# 两个都 grep 得到 ≥1。只有人打开那一页才看得见。
n0 = bad
_dupre = re.compile(r'^  ([A-Za-z_$][\w$]*)\s*\(([^()]*)\)\s*\{')
for f in glob.glob('pages/**/*.js', recursive=True) + glob.glob('components/**/*.js', recursive=True) \
       + glob.glob('custom-tab-bar/*.js'):
    if 'node_modules' in f: continue
    seen = {}
    for k, line in enumerate(_rd(f, errors='ignore').split('\n'), 1):
        m = _dupre.match(line)
        if not m: continue
        name = m.group(1)
        if name in ('if', 'for', 'while', 'switch', 'catch', 'function', 'return'): continue
        seen.setdefault(name, []).append(k)
    for name, lines in seen.items():
        if len(lines) > 1:
            fail(f'{f} 里 {name}() 定义了 {len(lines)} 次（第 ' + '、'.join(map(str, lines))
                 + ' 行）——后面那个会把前面的整个盖掉，改名或合并')
if bad == n0: ok('没有重名方法')

print('\n【十一】用开发者工具自带的编译器编 wxss / wxml')
# 2026-09-17 栽的：样式规则去掉所有旧声明后，开头留下一个孤立的「;」，
# 大括号配对、前十道都不报，开发者工具一编译就白屏「编译 .wxss 文件错误」。
n0 = bad
_wd = '/Applications/wechatwebdevtools.app/Contents/Resources/app.asar.unpacked/node_modules/wcc-exec/'
if not os.path.exists(_wd + 'wcsc'):
    print('  - 本机没装微信开发者工具，跳过')
else:
    for f in sorted(glob.glob('**/*.wxss', recursive=True)):
        if 'node_modules' in f: continue
        r = subprocess.run([_wd + 'wcsc', '-db', '-pc', '1', f], capture_output=True, text=True)
        err = (r.stderr or '').strip()
        if 'ERR' in err: fail(err.split('\n')[0])
    wx = [f for f in glob.glob('**/*.wxml', recursive=True) if 'node_modules' not in f]
    wxs = [f for f in glob.glob('**/*.wxs', recursive=True) if 'node_modules' not in f]
    r = subprocess.run([_wd + 'wcc', '-d'] + wx + wxs, capture_output=True, text=True)
    if r.returncode != 0: fail('wxml 编译失败：' + (r.stderr or '').strip()[:200])
    if bad == n0: ok('wxss %d 个、wxml %d 个全部编译通过' % (len(glob.glob('**/*.wxss', recursive=True)), len(wx)))

print('\n【十二】云函数里的镜像文件必须和小程序 utils 逐字一致')
# 2026-09-17：ai 云函数复制了 price.js / specs.js 算保本价、区间；dailyExportMail 早就复制了几份。
# 两边一旦悄悄分叉，同一批货在小程序和 AI 里会算出两个保本价。
n0 = bad
# holiday.js 跟着 price.js 走：price.js 现在 require('./holiday.js')，
# 哪个目录有 price.js 的副本，哪个目录就必须有 holiday.js，**少一个那个云函数当场起不来**。
_mirrors = [('../cloudfunctions/ai', ['price.js', 'specs.js', 'freight.js', 'holiday.js',
                                      'orgunits.js',   # 2026-09-23 待办 1.5⑤：所属单位 27 项三处同一份
                                      'custname.js',   # 2026-09-23 待办 1.8：客户显示一份
                                      'pii.js',   # 2026-09-24 个人信息出口：送模型前、留痕前打码同一份
                                      'planpl.js', 'state12.js',
                                      'kpi.js']),   # 2026-09-24 定价技术修正 Y32：AI 经营问答均价引看板那份   # 2026-09-24 AI 开放：保本价的审批页规则价（planpl）、按单号查到哪一步（state12），同一份
            ('../cloudfunctions/dailyExportMail', ['price.js', 'specs.js', 'brief.js', 'cars.js', 'holiday.js', 'custname.js', 'pii.js', 'state12.js', 'kpi.js']),   # kpi：2026-09-24 定价技术修正 Y32 均价同源   # pii：邮件备注打码；state12：2026-09-24 S6 流水表隐藏列 docStatus 同一份统一状态
            ('../cloudfunctions/export', ['custname.js', 'pii.js', 'price.js', 'holiday.js', 'specs.js']),
            ('../cloudfunctions/settle', ['price.js', 'holiday.js', 'specs.js']),   # 2026-09-25 审核 5g-8：结算回填的金额到分走正本 r2，不许本地抄一个   # pii：提货申请单按导出岗位打码、备注打码；price / holiday / specs：2026-09-24 定价技术修正 Y17 导出取价引正本
            ('../cloudfunctions/settle', ['settlelock.js']),
            # 工作日历（2026-09-20 马超定：法定节假日用前一天工作日的价、补班日正常录入）。
            # 两头分叉 = 同一天在小程序里能存价、服务端拒收（或反过来），而且是静默的。
            ('../cloudfunctions/api', ['holiday.js',
                                       # 统一 12 态换算（2026-09-23 待办 1.2）：前后端同一份，分叉 = 小程序和服务端说的状态不一样
                                       'state12.js',
                                       # 权限状态表（2026-09-23 待办 1.3）：按钮和服务端认同一张表
                                       'permtable.js',
                                       'orgunits.js', 'custname.js',
                                       # 2026-09-23 待办 1.14：客户「今日报价」服务端算——和看板报价块同一份算法、同一张运费表
                                       'dailyquote.js', 'freight.js',
                                       # 2026-09-23 待办 C1：计划详情「审批要看的」盈亏小票服务端算——和审批列表卡同一份算法（planpl 引 price / specs）
                                       'planpl.js', 'price.js', 'specs.js',
                                       # 2026-09-24 设计第六批 ②：隐私打码一份——服务端下发操作记录前跑同一个 maskText
                                       'pii.js'])]
_checked = 0
for _d, _fs in _mirrors:
    for _f in _fs:
        _a, _b = os.path.join(_d, _f), os.path.join('utils', _f)
        if not os.path.exists(_a): continue
        _checked += 1
        if io.open(_a, 'rb').read() != io.open(_b, 'rb').read():
            fail(f'{_a} 与 miniprogram/{_b} 不一致 —— 从 utils 重新复制一份')
# 2026-09-24 同步线 S5 6-1：客户存货可用（custstock.availOf）只在云函数里——api 和 dailyExportMail 两份逐字一致，而且**两份都得在**
# （分叉 = 客户页面上的可用和每日导出给 Mac 端的可用对不上；少一份 = 导出那头悄悄没有五列）
for _a, _b in [('../cloudfunctions/api/custstock.js', '../cloudfunctions/dailyExportMail/custstock.js')]:
    if not (os.path.exists(_a) and os.path.exists(_b)):
        fail(f'{_a} / {_b} 少了一份 —— 从 api 复制一份'); continue
    _checked += 1
    if io.open(_a, 'rb').read() != io.open(_b, 'rb').read():
        fail(f'{_b} 与 {_a} 不一致 —— 从 api 重新复制一份')
if bad == n0: ok(f'{_checked} 个镜像文件一致')

# 【十三】wxss 里不许出现"未定义的 CSS 变量"（2026-09-18 走查 J33：--fg/--brand/--green 写错名
#   不报错、不崩溃，只是字色/底色悄悄回退失效——和"写死数字"同一类静默 bug，能一次扫出来）
print('\n【十三】wxss 里的 CSS 变量都要有定义（否则字色/底色悄悄失效）')
import glob as _glob
import re as _re
_defined = set()
for _f in _glob.glob('../miniprogram/**/*.wxss', recursive=True):
    for _m in re.finditer(r'(--[a-zA-Z0-9-]+)\s*:', _rd(_f)):
        _defined.add(_m.group(1))
_runtime = {'--dx', '--dy', '--sc', '--lw', '--w'}   # 组件 style="--x:{{}}" 运行时注入，不在 wxss 里定义
_cssbad = []
for _f in _glob.glob('../miniprogram/**/*.wxss', recursive=True):
    for _i, _line in enumerate(io.open(_f, encoding='utf-8'), 1):
        _code = re.sub(r'/\*.*?\*/', '', _line)   # 去掉注释
        for _m in re.finditer(r'var\((--[a-zA-Z0-9-]+)(\s*,)?', _code):
            _v, _fb = _m.group(1), _m.group(2)
            if _v not in _defined and _v not in _runtime and not _fb:
                _cssbad.append(_f.replace('../miniprogram/', '') + ':' + str(_i) + ' ' + _v)
if _cssbad:
    bad += 1
    print('  ✗ 用到了没定义的 CSS 变量（无兜底）：\n     ' + '\n     '.join(_cssbad))
else:
    ok('没有未定义的 CSS 变量')


# 【十四】弹层遮罩必须挡住背后页面滚动（catchtouchmove）——2026-09-19 真机项转静态：
#   没有 catchtouchmove 的 mask，手指在弹层上划会把背后页面也划走（滚动穿透）。设了不等于真机完美，但没设一定穿透。
print('\n【十四】弹层遮罩 mask 都要有 catchtouchmove（防滚动穿透）')
_maskbad = []
for _f in _glob.glob('../miniprogram/pages/**/*.wxml', recursive=True) + _glob.glob('../miniprogram/components/**/*.wxml', recursive=True):
    for _i, _line in enumerate(io.open(_f, encoding='utf-8'), 1):
        if re.search(r'class="[a-z0-9-]*mask[a-z0-9- ]*"', _line) and 'catchtouchmove' not in _line:
            _maskbad.append(_f.replace('../miniprogram/', '') + ':' + str(_i))
if _maskbad: bad += 1; print('  ✗ 这些 mask 没挡滚动穿透（加 catchtouchmove="noop"）：\n     ' + '\n     '.join(_maskbad))
else: ok('所有 mask 都有 catchtouchmove')

# 【十五】六处自由文本位必须带折行保护（word-break/overflow-wrap）——2026-09-19：
#   库管重传原因、待审原因、改单原因、领导批注、注册驳回原因、改动记录理由——长文本没折行会把卡撑变形。
print('\n【十五】自由文本位都要折行保护（长文本不撑破卡）')
_wrap_targets = [('pages/wxtask/index.wxss', '.wt-need'), ('pages/planexport/index.wxss', '.pending-req'),
    ('pages/detail/index.wxss', '.pending-req'), ('pages/approve/index.wxss', '.reason'),
    ('pages/approve/index.wxss', '.rt'), ('pages/register/index.wxss', '.rejv'), ('pages/detail/index.wxss', '.edit-by')]
_wrapbad = []
for _rel, _sel in _wrap_targets:
    try: _css = _rd('../miniprogram/' + _rel)
    except: _wrapbad.append(_rel + ' 读不到'); continue
    _m = re.search(re.escape(_sel) + r'\s*\{([^}]*)\}', _css)
    if not _m or ('break-all' not in _m.group(1) and 'overflow-wrap' not in _m.group(1) and 'break-word' not in _m.group(1)):
        _wrapbad.append(_rel + ' ' + _sel)
if _wrapbad: bad += 1; print('  ✗ 这些自由文本类缺折行保护（word-break:break-all; overflow-wrap:anywhere）：\n     ' + '\n     '.join(_wrapbad))
else: ok(f'{len(_wrap_targets)} 处自由文本位都有折行保护')

# 【十六】填单输入框要有 cursor-spacing（键盘避让）——2026-09-19：底部输入框没设，键盘弹起会盖住。
#   搜索框（.sinput，页顶、不在键盘覆盖区）豁免。
print('\n【十六】输入框都要有 cursor-spacing（键盘不盖住填写位）')
_csbad = []
for _f in _glob.glob('../miniprogram/pages/**/*.wxml', recursive=True):
    for _i, _line in enumerate(io.open(_f, encoding='utf-8'), 1):
        for _m in re.finditer(r'<(input|textarea)\b[^>]*>', _line):
            _tag = _m.group(0)
            if 'cursor-spacing' in _tag: continue
            if 'sinput' in _tag or 'search' in _tag.lower(): continue   # 页顶搜索框豁免
            _csbad.append(_f.replace('../miniprogram/', '') + ':' + str(_i))
if _csbad: bad += 1; print('  ✗ 这些输入框没设 cursor-spacing（键盘会盖住；页顶搜索框可豁免）：\n     ' + '\n     '.join(_csbad))
else: ok('所有填写输入框都有 cursor-spacing（搜索框豁免）')

# 【十七】aiask 多行输入框：textarea auto-height + 封顶滚 + 输入条 min-height（2026-09-19 真机项转静态）
print('\n【十七】aiask 输入框换行三件套（textarea auto-height / .inp 封顶 / .bar min-height）')
_ai17 = []
_axml = _rd('../miniprogram/pages/aiask/index.wxml')
_axss = _rd('../miniprogram/pages/aiask/index.wxss')
if not re.search(r'<textarea\b[^>]*\bauto-height\b', _axml): _ai17.append('aiask.wxml 输入框不是 <textarea auto-height>')
_inp = re.search(r'\.inp\s*\{([^}]*)\}', _axss)
if not _inp or 'max-height' not in _inp.group(1): _ai17.append('.inp 没有 max-height（换行超几行不封顶滚）')
_bar = re.search(r'\.bar\s*\{([^}]*)\}', _axss)
if not _bar or 'min-height' not in _bar.group(1): _ai17.append('.bar 没有 min-height（改多行后输入条高度）')
if _ai17: bad += 1; print('  ✗ aiask 换行三件套缺：\n     ' + '\n     '.join(_ai17))
else: ok('aiask textarea auto-height + .inp 封顶 + .bar min-height 都在')

# 【十八】navigateTo 不许指向 tabBar 页（官方语义：navigateTo 打不开 tabBar 里的页，静默失败、点了没反应）——
#   2026-09-19 设计大改导航，这类手滑（该 switchTab/reLaunch 却写了 navigateTo）静默失败最难人工发现。
print('\n【十八】navigateTo 不能指向 tabBar 页（否则静默失败、点了没反应）')
_tabpaths = set('/' + x.get('pagePath', '') for x in app.get('tabBar', {}).get('list', []))
_navbad = []
for _f in _glob.glob('../miniprogram/**/*.js', recursive=True):
    try: _s = _rd(_f)
    except: continue
    for _m in re.finditer(r'navigateTo\(\s*\{[^}]*?url:\s*[\'"]([^\'"?]+)', _s):
        if _m.group(1) in _tabpaths:
            _navbad.append(_f.replace('../miniprogram/', '') + ' → ' + _m.group(1))
if _navbad: bad += 1; print('  ✗ 这些 navigateTo 指向了 tabBar 页（改用 switchTab 或 reLaunch）：\n     ' + '\n     '.join(_navbad))
else: ok('没有 navigateTo 指向 tabBar 页（' + str(len(_tabpaths)) + ' 个 tabBar 页都没被 navigateTo）')

# 【十九】switchTab 的 url 不许带参数（官方语义：switchTab 不支持带参，? 后面静默丢失）——
#   要带参走 storage（openDocFilter/todoLocate 那套），别指望 url 传过去。
print('\n【十九】switchTab 不许带参数（带了静默丢失，改用 storage 传）')
_stbad = []
for _f in _glob.glob('../miniprogram/**/*.js', recursive=True):
    try: _s = _rd(_f)
    except: continue
    for _m in re.finditer(r'switchTab\(\s*\{[^}]*?url:\s*[\'"]([^\'"]+)', _s):
        if '?' in _m.group(1):
            _stbad.append(_f.replace('../miniprogram/', '') + ' → ' + _m.group(1))
if _stbad: bad += 1; print('  ✗ 这些 switchTab 带了参数（会被丢弃）：\n     ' + '\n     '.join(_stbad))
else: ok('switchTab 都不带参数')

# 【二十】渲染待办卡的页面必须挂全"待办能就地打开的弹层组件"（2026-09-19 弹层化）——
#   漏挂一个：用户从那一页点同一条待办，看到的是另一套界面（这正是"两种界面"的来源）。
#   规矩：哪里有待办卡（js 里用了 goTodoNav），哪里就要在 json 注册全部待办弹层组件。
#   invoice/settle 弹层化之后，把新组件名加进 TODO_SHEETS，这条闸自动保证三页都挂齐。
print('\n【二十】待办卡页面必须挂全待办弹层组件（否则"两种界面"）')
TODO_SHEETS = ['saleinvoice-sheet', 'invoice-sheet']
_todobad = []
for _f in _glob.glob('../miniprogram/pages/**/index.js', recursive=True):
    try: _js = _rd(_f)
    except: continue
    if 'goTodoNav' not in _js: continue          # 不是渲染待办卡的页面
    try: _pj = io.open(os.path.join(os.path.dirname(_f), 'index.json'), encoding='utf-8').read()
    except: _pj = ''
    for _c in TODO_SHEETS:
        if ('"' + _c + '"') not in _pj:
            _todobad.append(_f.replace('../miniprogram/', '').replace('/index.js', '') + ' 缺挂 ' + _c)
if _todobad: bad += 1; print('  ✗ 这些待办卡页面没挂全弹层组件：\n     ' + '\n     '.join(_todobad))
else: ok('待办卡页面都挂了 ' + '、'.join(TODO_SHEETS))

# 闸跟着入口走（2026-09-19 aa审核）：任何"会打开这些弹层对应老页"的页面，也必须挂对应组件。
# 否则留一条通向老页的路，"两种界面"就还在（看板「未核发票」就是活例）。老页自己那目录豁免。
SHEET_OLDPAGE = { 'saleinvoice-sheet': 'pages/saleinvoice/index', 'invoice-sheet': 'pages/invoice/index' }
_entbad = []
for _f in _glob.glob('../miniprogram/pages/**/index.js', recursive=True):
    _pdir = os.path.dirname(_f).replace('../miniprogram/', '')
    _txt = ''
    for _ext in ('index.js', 'index.wxml'):
        try: _txt += io.open(os.path.join(os.path.dirname(_f), _ext), encoding='utf-8').read()
        except: pass
    try: _pj = io.open(os.path.join(os.path.dirname(_f), 'index.json'), encoding='utf-8').read()
    except: _pj = ''
    for _comp, _old in SHEET_OLDPAGE.items():
        if _pdir == _old.rsplit('/', 1)[0] or ('pages/' + _pdir.split('/')[-1]) == _old.rsplit('/', 1)[0]:
            continue                          # 老页自己豁免
        if _old in _txt and ('"' + _comp + '"') not in _pj:
            _entbad.append(_pdir + ' 跳/引了 ' + _old + ' 却没挂 ' + _comp)
if _entbad: bad += 1; print('  ✗ 这些页面留了通向老页的入口却没挂弹层（改成开弹层、或挂上组件）：\n     ' + '\n     '.join(_entbad))
else: ok('没有页面留通向弹层老页的入口（入口都断干净或已挂组件）')

# 【二十一】挂了弹层的页面，开/关弹层必须把悬浮页签条藏掉（2026-09-19 查出，不在任何清单上）——
#   custom-tab-bar 的 .bar 是 z-index:900、固定贴底 116rpx；components/sheet 是 801。
#   不藏页签条，弹层底部那排按钮（「导出」「回填」）就被页签条压在下面，点不着。
#   开发者工具与渲染器都看不出来（层叠关系要真机叠起来才显形），所以立成静态闸。
#   两种页签条接法都算数：tabBar.list 里的页用 getTabBar()，wxml 里嵌 <custom-tab-bar id="tabbar"> 的页用 selectComponent。
try:
    _TABBAR_PAGES = set(json.load(io.open('../miniprogram/app.json', encoding='utf-8')).get('tabBar', {}).get('list', []) and
                        [_t['pagePath'] for _t in json.load(io.open('../miniprogram/app.json', encoding='utf-8'))['tabBar']['list']])
except Exception:
    _TABBAR_PAGES = set()
print('\n【二十一】挂弹层的页面必须藏页签条（二级页没有页签条，不在此列）')
_zbad = []
for _f in _glob.glob('../miniprogram/pages/**/index.wxml', recursive=True):
    try: _w = _rd(_f)
    except: continue
    _w_nc = _re.sub(r'<!--[\s\S]*?-->', '', _w)          # 注释里提到 <sheet> 不算挂
    if not _re.search(r'<sheet\b|<[a-z]+-sheet\b', _w_nc): continue
    _d = os.path.dirname(_f)
    try: _js = _rd(os.path.join(_d, 'index.js'))
    except: _js = ''
    try: _pj = _rd(os.path.join(_d, 'index.json'))
    except: _pj = ''
    _name = _d.replace('../miniprogram/', '')
    _js_nc = _re.sub(r'//[^\n]*', '', _js)
    # 判据是"这一页有没有页签条"，不是"有没有挂弹层"（2026-09-20 binder 误报一次后改的）：
    # 二级页（wxml 里没嵌 custom-tab-bar、也不在 app.json tabBar.list 里）压根没有页签条，
    # 给它硬加一个 _tabHide 是加一段永远调不到的死代码。
    _isTab = ('custom-tab-bar' in _pj) or (_name + '/index' in _TABBAR_PAGES)
    if not _isTab: continue
    if '_tabHide(true)' not in _js_nc or '_tabHide(false)' not in _js_nc:
        _zbad.append(_name + ' 挂了弹层却没有 _tabHide(true/false)')
        continue
    # 接法要对上：嵌组件的页必须走 selectComponent，tabBar.list 里的页走 getTabBar
    if 'custom-tab-bar' in _pj and 'selectComponent' not in _js_nc:
        _zbad.append(_name + ' 页签条是嵌的 #tabbar 组件，_tabHide 却没走 selectComponent（调不到，等于没藏）')
if _zbad: bad += 1; print('  ✗ 这些页面弹层开着时页签条不退场：\n     ' + '\n     '.join(_zbad))
else: ok('挂弹层的页面都在开弹层时藏页签条')

# 【二十二】不许"用户没点任何东西就被甩到另一页"（2026-09-19 用户原话：「给人一种莫名奇妙就弹出一个页面的感觉」）。
#   形态：setTimeout(... 跳页 API ...) —— 延时自动跳。
#   **2026-09-20 扩成全量扫描**：原来这条只扫 import 页那三个分支，于是 `request:346` 的
#   `setTimeout(() => wx.navigateBack(), 1250)` 一直在闸外——**我们以为立了闸，其实只挡住三处。**
#   现在扫 pages 下所有 js，五个跳页 API 全认（navigateTo/switchTab/reLaunch/redirectTo/navigateBack）。
#   navigateBack 也算：它同样是"他没点就换了一页"。唯一的例外是权限/登录态的"告知后退回来处"，
#   那种是 navigateBack 自己带 fail 兜底的一句，白名单显式列出、**只许缩不许扩**。
print('\n【二十二】不许延时自动跳页（用户没点就被甩走）')
AUTOJUMP_ALLOW = {
    # 文件 -> 允许的条数。权限不够时「告知后退回来处」，不是把他甩走，是把他送回来。
}
_ajbad = []
for _f in sorted(_glob.glob('../miniprogram/pages/**/*.js', recursive=True)):
    try: _js = _rd(_f)
    except: continue
    _js_nc = _re.sub(r'//[^\n]*', '', _js)
    _js_nc = _re.sub(r'/\*[\s\S]*?\*/', '', _js_nc)
    _hits = _re.findall(r'setTimeout\([^;]{0,240}?(?:navigateTo|switchTab|reLaunch|redirectTo|navigateBack)[^;]{0,160}', _js_nc)
    _name = _f.replace('../miniprogram/', '')
    _allow = AUTOJUMP_ALLOW.get(_name, 0)
    if len(_hits) > _allow:
        _ajbad.append(_name + ' 有 ' + str(len(_hits)) + ' 处延时自动跳（允许 ' + str(_allow) + '）：' + _hits[_allow][:70].replace('\n', ' '))
    elif len(_hits) < _allow:
        _ajbad.append(_name + ' 白名单该改短了：实际 ' + str(len(_hits)) + ' 处，名单写着 ' + str(_allow))
if _ajbad: bad += 1; print('  ✗ 自动跳页（把 setTimeout 撤掉、改成他点了才走）：\n     ' + '\n     '.join(_ajbad))
else: ok('全量扫过 pages/**/*.js，没有延时自动跳（白名单只许缩不许扩）')

# 【二十三】组件 triggerEvent 出去的事件，宿主必须接（2026-09-20）。
#   由来：invoice-sheet 里「去导入结算单」原来是 reLaunch 去结算整页（清栈、回不来），
#   改成 triggerEvent('gosettle') 交给宿主就地开结算弹层——**宿主漏接就是点了没反应**，
#   而且不报错（wxml 上没绑就是没绑），只能静态闸挡。
print('\n【二十三】组件发出的事件，挂它的页面必须接')
COMP_EVENTS = { 'invoice-sheet': ['close', 'done', 'gosettle'], 'settle-sheet': ['close', 'done'] }
_evbad = []
for _f in _glob.glob('../miniprogram/pages/**/index.wxml', recursive=True):
    try: _w = _rd(_f)
    except: continue
    _w_nc = _re.sub(r'<!--[\s\S]*?-->', '', _w)
    _name = os.path.dirname(_f).replace('../miniprogram/', '')
    for _c, _evs in COMP_EVENTS.items():
        for _m in _re.finditer(r'<' + _c + r'\b[^>]*>', _w_nc):
            _tag = _m.group(0)
            for _e in _evs:
                if ('bind:' + _e) not in _tag and ('bind' + _e) not in _tag:
                    _evbad.append(_name + ' 挂了 ' + _c + ' 却没接 bind:' + _e)
if _evbad: bad += 1; print('  ✗ 这些页面漏接组件事件（点了没反应，且不报错）：\n     ' + '\n     '.join(_evbad))
else: ok('挂了弹层组件的页面都接全了它的事件')

# 【二十四】ROLE_TABS 冻结（2026-09-20 用户本人否决「照闻喜库重排其余五岗」）。
#   他的三句原话：「全部都是看板」「不要」「不要像闻喜库那样，闻喜库是特例。」
#   role.js:55-78 那 8 行每一条都是他历次亲自拍板的结果（注释里带日期和「马超定」）。
#   **改动线 ≠ 改落点**：减步数只许在页内解决（弹层、就地办完、待办卡带按钮），
#   不许通过换他打开 app 看见的第一页来减步数。谁施工时撞到「这样就得改页签了」，停手去找 aa审核。
#   快照：lab/_ref/role-tabs-snapshot.json —— 一动就红；真要改，用户本人点头后连快照一起改。
print('\n【二十四】ROLE_TABS 冻结（页签是用户本人逐条拍的，不许顺手动）')
try:
    _rs = _rd('../miniprogram/utils/role.js')
    _tmap = dict(_re.findall(r"(\w+):\s*\{\s*path:\s*'([^']+)'", _rs))
    _blk = _re.search(r'const ROLE_TABS = \{[\s\S]*?\n\};', _rs).group(0)
    _now = {}
    for _role, _arr in _re.findall(r'\n  (\w+):\s*\[([^\]]*)\]', _blk):
        _now[_role] = [_tmap.get(_k.strip().replace('T.', ''), '?' + _k.strip()) for _k in _arr.split(',') if _k.strip()]
    _want = json.load(io.open('../lab/_ref/role-tabs-snapshot.json', encoding='utf-8'))
    _diff = []
    for _r in sorted(set(list(_want.keys()) + list(_now.keys()))):
        if _now.get(_r) != _want.get(_r):
            _diff.append('  ' + _r + '：现在 ' + str(_now.get(_r)) + '\n      快照 ' + str(_want.get(_r)))
    if _diff:
        bad += 1
        print('  ✗ ROLE_TABS 被改了（页签只有用户本人能改；真改了就连快照一起改）：\n' + '\n'.join(_diff))
    else:
        ok('七个角色的页签与快照逐条一致')
except Exception as _e:
    bad += 1; print('  ✗ ROLE_TABS 快照比对没跑起来：' + str(_e))

# 【二十五】渲染待办卡的页面，必须自己拦下"该就地办完"的那几条 go（2026-09-20）。
#   由来：arrival / verify 的正路是宿主页当场开弹层（点开就是这件事本身）。
#   宿主没拦 → 掉进 todonav 的兜底 → 退回老行为（跳流水页）。兜底能办事，但那是降级，不是正路。
#   **这是一颗现在不响的雷**：今天能渲染待办卡的只有 add/mine/settle 三处，前两个拦了，
#   settle 的 SETTLE_GO 收不到 arrival。**哪天谁给第四个页面挂上待办卡，用户当天就吃到降级。**
#   所以立闸：哪个页面渲染待办卡（js 里用了 goTodoNav），哪个页面就必须拦下这几条。
print('\n【二十五】渲染待办卡的页面必须拦下就地办的 go（否则悄悄降级成跳页）')
LOCAL_GO = ['arrival', 'verify']
_lgbad = []
for _f in _glob.glob('../miniprogram/pages/**/index.js', recursive=True):
    try: _js = _rd(_f)
    except: continue
    if 'goTodoNav' not in _js: continue                    # 不是渲染待办卡的页面
    _name = _f.replace('../miniprogram/', '').replace('/index.js', '')
    _js_nc = _re.sub(r'//[^\n]*', '', _js)
    # 例外：这一页先按白名单筛过待办（如 settle:158 的 SETTLE_GO = {settle:1, planexport:1, saleinvoice:1}），
    # 名单里没有这条 go 的，这条 go 根本到不了这一页——不必为一条收不到的待办挂一个弹层。
    # 判据要"筛过"而不是"提过"：名单必须真被用来 filter，否则一个同名变量就能骗过这道闸。
    _wl = _re.search(r'const\s+\w+_GO\s*=\s*\{([^}]*)\}', _js_nc)
    _filtered = bool(_wl) and bool(_re.search(r'\w+_GO\[[^\]]+\]\s*===?\s*1', _js_nc))
    _wlkeys = set(_re.findall(r'(\w+)\s*:', _wl.group(1))) if _wl else set()
    for _g in LOCAL_GO:
        if _filtered and _g not in _wlkeys: continue      # 这一页筛掉了这条 go，收不到
        if ("=== '" + _g + "'") not in _js_nc:
            _lgbad.append(_name + " 渲染了待办卡，却没拦 go='" + _g + "'（会掉进 todonav 兜底、降级成跳页）")
if _lgbad: bad += 1; print('  ✗ 这些页面会让待办悄悄降级：\n     ' + '\n     '.join(_lgbad))
else: ok('渲染待办卡的页面都拦下了 ' + '、'.join(LOCAL_GO))

# 【二十六】弹层底部 slot="foot" 那一层必须自己撑满宽度（2026-09-20）。
#   机理：components/sheet/index.wxss:25 的 .sheet-act 是 display:flex，
#   slot 里那个 view 就是它的直接 flex 项，默认 flex:0 1 auto → **收缩到内容宽**；
#   而按钮自己的 flex:1 在一个不是 flex 容器的父节点里是**空操作**，撑不开。
#   结果：通栏按钮缩成两三个字宽、文字还可能溢出——看着像坏了，热区也从通栏掉到几个字。
#   今天五处里只有 saleinvoice-sheet 补了 width:100%，**这个不对称本身就是线索**
#   （"一件事做了一处、漏了同类的另几处"今晚第五回）。所以闸扫全部 slot="foot"，不钉具体行。
print('\n【二十六】弹层底部按钮区必须撑满（slot="foot" 是 .sheet-act 的 flex 项，不给宽就缩成文字宽）')
_ftbad = []
for _f in _glob.glob('../miniprogram/pages/**/index.wxml', recursive=True) + _glob.glob('../miniprogram/components/**/index.wxml', recursive=True):
    try: _w = _rd(_f)
    except: continue
    if 'slot="foot"' not in _w: continue
    _name = _f.replace('../miniprogram/', '').replace('/index.wxml', '')
    try: _ws = _rd(_f.replace('.wxml', '.wxss'))
    except: _ws = ''
    _ws_nc = _re.sub(r'/\*[\s\S]*?\*/', '', _ws)
    for _tag in _re.findall(r'<view[^>]*slot="foot"[^>]*>', _w):
        _cls = _re.search(r'class="([^"]*)"', _tag)
        _names = [c for c in (_cls.group(1).split() if _cls else []) if '{' not in c]
        # 判据是「这个 class 真有一条规则给了宽度」，不是「写了 class」——
        # 写个没定义的 class 一样缩，闸要认代码真的跑了什么。
        # 要认的是「**这个元素自己**拿到了宽度」，所以只看选择器的**最后一段**：
        # `.foot .save{flex:1}` 给的是子元素，不是 .foot —— 反向验证时正是这一条差点骗过闸。
        _okw = False
        for _sel, _body in _re.findall(r'([^{}]+)\{([^}]*)\}', _ws_nc):
            _b = _body.replace(' ', '')
            if 'width:100%' not in _b and 'flex:1' not in _b: continue
            for _one in _sel.split(','):
                _last = _re.split(r'[\s>+~]+', _one.strip())[-1]
                if any(('.' + _c) in _last for _c in _names): _okw = True
        if not _okw:
            _ftbad.append(_name + ' 的 slot="foot" 没有撑满宽度的样式（按钮会缩成文字宽）')
if _ftbad: bad += 1; print('  ✗ 这些弹层的底部按钮会缩成文字宽：\n     ' + '\n     '.join(_ftbad))
else: ok('所有 slot="foot" 都自己撑满了宽度')

# 【二十七】装了输入的弹层，点遮罩不许关（2026-09-20）。
#   现状病根：宿主一律传 mask-close="{{!xxxBusy}}" —— **只挡住"上传中"那一半，漏了"填了一半"那一半**。
#   他填到一半、手指冲着内容去偏了一点落在遮罩上 → 弹层静默关掉，填的全没了，一句话都不问。
#   最重的是 verify-sheet：observers.show 每次打开都清 photo，**误关一次照片真没了、重开找不回**。
#   依据 Apple《HIG · Modality》原文（aa审核 2026-09-20 实取）：
#     "…if closing the view could result in the loss of user-generated content, be sure to explain
#      the situation and give people ways to resolve it."（原文说的是"不管手势还是按钮"）
#   今晚只关"点遮罩"这条误触路；"点 ✕ 问一句"要动壳 + 七个宿主，明天做。
#   判据只看 <sheet> 自己那一段，不看整份文件：pages/customer 的搜索框在页面上、不在弹层里，
#   把整份文件当依据会把它一起误判（**闸要认这一段里真的有输入，不认文件里出现过 <input>**）。
print('\n【二十七】装了输入的弹层，点遮罩不许关（防"填了一半被误触清空"）')
_INPUTISH = ['<input', '<textarea', '<checkbox', '<picker', '<switch', '<editor']
_mcbad = []
for _f in _glob.glob('../miniprogram/pages/**/index.wxml', recursive=True) + _glob.glob('../miniprogram/components/**/index.wxml', recursive=True):
    try: _w = _rd(_f)
    except: continue
    if '<sheet' not in _w: continue
    _name = _f.replace('../miniprogram/', '').replace('/index.wxml', '')
    try: _wjs = _rd(_f.replace('.wxml', '.js'))
    except: _wjs = ''
    _w_nc = _re.sub(r'<!--[\s\S]*?-->', '', _w)
    for _m in _re.finditer(r'<sheet\b[^>]*>', _w_nc):
        _end = _w_nc.find('</sheet>', _m.end())
        _blk = _w_nc[_m.end():_end if _end > 0 else len(_w_nc)]
        _tag = _m.group(0)
        # 这一段里有没有能让人输入的东西：控件标签，或者组件整份就是这个弹层时 js 里的选文件/拍照
        _whole = _tag.startswith('<sheet') and _w_nc.count('<sheet') == 1 and '/components/' in _f
        _has = any(_t in _blk for _t in _INPUTISH) or (_whole and _re.search(r'choose(Media|MessageFile|Image)', _wjs))
        if not _has: continue
        _mc = _re.search(r'mask-close="\{\{([^}]*)\}\}"', _tag)
        if not _mc or _mc.group(1).strip() != 'false':
            _mcbad.append(_name + ' 的弹层装了输入，mask-close 却是 ' + (_mc.group(0) if _mc else '默认 true') + '（点遮罩会静默清空他填的）')
if _mcbad: bad += 1; print('  ✗ 这些弹层点一下遮罩就会丢数据：\n     ' + '\n     '.join(_mcbad))
else: ok('装了输入的弹层，点遮罩都关不掉')

# 【二十八】工作日历只许用在「算哪天的价」上（2026-09-20，aa审核 定的范围硬限）。
#   用户原话是「法定节假日前一天的工作日**价格**」——他说的是价格。
#   **一份新日历最容易被后面的人当成「通用的工作日判断」拿去用**，而它一旦进了出入库那条链，
#   库房节假日照常收发货就会被拦死 —— 出事那天正好是所有人都放假、没人能改代码的时候。
#   白名单只许缩不许扩；要加一个新调用方，先问「它是在算价吗」。
print('\n【二十八】holiday.js 只许被取价那条链引用（别扩散成"通用工作日判断"）')
_HOL_OK = {
    'miniprogram/utils/price.js': '取价日归一（toPriceCeiling）',
    'miniprogram/utils/holiday.js': '它自己',
    'miniprogram/pages/prices/index.js': '指导价维护页：生效日期归到上一个工作日',
    'cloudfunctions/api/index.js': '存价拦截 + 假期镜像',
    'cloudfunctions/api/holiday.js': '镜像副本',
    'cloudfunctions/ai/price.js': 'price.js 的副本', 'cloudfunctions/ai/holiday.js': '镜像副本',
    # 2026-09-25（d266b 漂日期查出，报审核）：AI 价格序列只认「真发布过价」的日子——就是算哪天的价（补班日算、节假日镜像不算），不拦任何动作
    # 2026-09-25 审核 5o-1 认：扩这一条的依据——AI 价格序列原来按周六日滤，补班那天挂的价被丢（d266b 按工作日造数扫出来的真毛病，改动清单 §174）；以后照旧只许缩不许扩
    'cloudfunctions/ai/core.js': 'AI 价格序列（publishedSeries）：只认工作日历上的发布日',
    'cloudfunctions/dailyExportMail/price.js': 'price.js 的副本',
    'cloudfunctions/dailyExportMail/holiday.js': '镜像副本',
    'miniprogram/pages/detail/index.js': '只读显示：状态行「已多久」、超时变琥珀按工作日算（审核 2026-09-23 返修 Q4 / D10 定，不拦任何动作）',
    # 2026-09-23 待办 1.14：报价块「今天该看哪一期的价、算不算未更新」——就是算哪天的价（price.js 同口径），不拦任何动作
    'miniprogram/utils/dailyquote.js': '每日指导价报价：今天该看哪一期、周末节假日归前一个工作日',
    'cloudfunctions/api/dailyquote.js': '镜像副本（客户今日报价）',
    'cloudfunctions/api/price.js': 'price.js 的副本（C1 计划详情盈亏小票）',
    # 2026-09-24 定价技术修正 1 / 17（Y17，审核 09-24 定稿的施工单点名）：导出表的暂估价改引取价正本——就是算哪天的价，不拦任何动作
    'cloudfunctions/export/price.js': 'price.js 的副本（导出表暂估价，Y17）', 'cloudfunctions/export/holiday.js': '镜像副本（Y17）',
    # 2026-09-25 审核 5g-8：settle 镜像 price.js 正本（结算回填金额到分）——副本本身不在 settle 里算日子，只因 price.js 要 require
    'cloudfunctions/settle/price.js': 'price.js 的副本（结算回填 r2，审核 5g-8）', 'cloudfunctions/settle/holiday.js': '镜像副本（审核 5g-8）',
}
_holbad = []
for _root in ['.', '../cloudfunctions']:
    for _dp, _dn, _fn in os.walk(_root):
        if 'node_modules' in _dp or '_to_delete' in _dp or '_bak' in _dp or '_备份' in _dp: continue
        for _f in _fn:
            if not _f.endswith('.js'): continue
            _full = os.path.join(_dp, _f)
            try: _t = _rd(_full)
            except: continue
            if 'holiday.js' not in _t: continue
            _key = os.path.normpath(_full).replace('../', '').replace('./', '')
            if not _key.startswith('cloudfunctions'): _key = 'miniprogram/' + _key
            if _key not in _HOL_OK:
                _holbad.append(_key + ' 引了工作日历，但它不在取价那条链上')
if _holbad: bad += 1; print('  ✗ 日历扩散到了不该去的地方：\n     ' + '\n     '.join(_holbad))
else: ok('工作日历只在取价那条链上（%d 处，白名单）' % len(_HOL_OK))

# 【二十九】`›` 只许出现在"真的把人带走"的地方（2026-09-20，逐条判定见
#   docs/判定-11处带箭头但不跳-20260920.md）。
#   判据一句话：**那个动作做完之后，他人在哪儿？** 还在这一页 → 不许有箭头；
#   去了别处、要他自己退回来 → 箭头正是在告诉他这件事。
#   `openDocument`/`navigateTo`/`switchTab` 算走；`setData`/`showToast`/`showActionSheet`/`chooseMedia` 算留
#   （`chooseMedia` 全屏盖住，但选完自动弹回本页 —— **全屏不等于离开**）。
#   ★ 立法为什么是白名单 + 黑名单，不是"这 11 处都不许有"：
#     留的那 3 处真的跳走，一刀切会让它们长期红着，**而一道长期红着的闸等于没有闸**。
print('\n【二十九】箭头只许出现在真跳走的地方（不跳还留 › 是骗人）')
_ARROW_NO = [   # 做完还在这一页 —— 不许有 ›
    ('pages/planexport/index.wxml', '存到相册'), ('pages/planexport/index.wxml', '按吨重排'),
    ('pages/planexport/index.wxml', '销售单'),
    ('pages/approve/index.wxml', '重试'), ('pages/approve/index.wxml', '改角色'),
    ('pages/stock/index.wxml', '复位'), ('pages/import/index.wxml', '拍照识别报价单'),
    ('components/todobar/index.wxml', '看全部'),
]
_ARROW_YES = [  # openDocument 整屏盖住、要他自己按返回 —— 必须有 ›
    ('pages/planexport/index.wxml', '重新导出'), ('pages/planexport/index.wxml', '提货申请单'),
    ('pages/planexport/index.wxml', '建投出库单'),
]
_arbad = []
_arcache = {}
def _ar_read(f):
    if f not in _arcache:
        try: _arcache[f] = _re.sub(r'<!--[\s\S]*?-->', '', _rd(f))
        except: _arcache[f] = ''
    return _arcache[f]
for _f, _t in _ARROW_NO:
    _w = _ar_read(_f)
    if _re.search(_re.escape(_t) + r'\s*›', _w):
        _arbad.append(_f + '「' + _t + '」点完人还在这一页，不该有 ›')
for _f, _t in _ARROW_YES:
    _w = _ar_read(_f)
    if not _re.search(_re.escape(_t) + r'\s*›', _w):
        _arbad.append(_f + '「' + _t + '」会用 openDocument 整屏盖住（要他自己按返回），› 不该删')
if _arbad: bad += 1; print('  ✗ 箭头和实际行为对不上：\n     ' + '\n     '.join(_arbad))
else: ok('箭头与行为一致（不跳的 %d 处没箭头、真跳的 %d 处有）' % (len(_ARROW_NO), len(_ARROW_YES)))

# 【三十】装了输入的弹层，点 ✕ 要先问一句（2026-09-20）。
#   Apple《HIG · Modality》原文管的是两条路：「**不管用手势还是按钮**」。
#   我们分开处理：点遮罩＝误触 → 直接不关（第二十七条）；点 ✕＝他有意要走 → 问一句。
#   **只有"这会儿关掉会丢东西"的时候才问** —— 让没填任何东西的人也点两下，
#   就是为 1% 的情形让 100% 的人付代价（§0.26）。所以判据是：有 mask-close=false 的弹层
#   （＝装了输入），就必须同时给 confirm-close，且**不许写死 true**（写死 true 就是没分情形）。
print('\n【三十】装了输入的弹层，点 ✕ 前要问一句（confirm-close 跟着"有没有未保存内容"走）')
_ccbad = []
for _f in _glob.glob('../miniprogram/pages/**/index.wxml', recursive=True) + _glob.glob('../miniprogram/components/**/index.wxml', recursive=True):
    try: _w = _re.sub(r'<!--[\s\S]*?-->', '', _rd(_f))
    except: continue
    _name = _f.replace('../miniprogram/', '').replace('/index.wxml', '')
    try: _wjs = _rd(_f.replace('.wxml', '.js'))
    except: _wjs = ''
    # ★ 标签要整个取出来：属性值里有 `>`（如 confirm-close="{{selN > 0}}"）时，
    # `[^>]*` 会在那个 `>` 上截断、后面的属性全看不见 —— **闸会因此漏判**。
    # 这就是"闸的判据本身是空的"那一类（今晚栽过一次：子选择器冒充父元素宽度）。
    for _m in _re.finditer(r'<sheet\b(?:[^>"]|"[^"]*")*>', _w):
        _tag = _m.group(0)
        if not _re.search(r'mask-close="\{\{\s*false\s*\}\}"', _tag): continue   # 没装输入的不在此列
        _end = _w.find('</sheet>', _m.end())
        _blk = _w[_m.end():_end if _end > 0 else len(_w)]
        # 判据不是"有没有控件"，是"**会不会丢他产出的东西**"——填的字、勾的单、拍的照、传的文件。
        # 只有 picker（选日期/选月份）的弹层：关掉最多丢两下点选，问一句反而是噪音（§0.26）。
        _typed = any(t in _blk for t in ['<input', '<textarea', '<checkbox', '<switch']) \
                 or bool(_re.search(r'choose(Media|MessageFile|Image)', _wjs))
        _cc = _re.search(r'confirm-close="\{\{([^}]*)\}\}"', _tag)
        if not _cc:
            if _typed:
                _ccbad.append(_name + ' 的弹层装了输入，点 ✕ 却一句不问就关（填的东西没了）')
        elif _cc.group(1).strip() in ('true', 'false'):
            _ccbad.append(_name + ' 的 confirm-close 写死成 ' + _cc.group(1).strip() + '，没跟着"有没有未保存内容"走')
if _ccbad: bad += 1; print('  ✗ 这些弹层点 ✕ 会静默丢东西：\n     ' + '\n     '.join(_ccbad))
else: ok('装了输入的弹层，点 ✕ 都会先问一句')

# 【三十一】弹窗按钮色只许走那一套约定（2026-09-20）。
#   09-18 走查 E7 就立了：确认近黑、取消灰、danger 红、ok 绿（2026-09-20 补 warn 琥珀）。
#   今天两个人**一起绕开它另写了一套**（我派「加 confirmColor」、代码写死十六进制），
#   而且后来在 utils/user.js、pages/prices 又各查出一处 —— 一共三处各写各的。
#   **两套颜色长得一模一样，看不出来，直到有人要调色。** 所以做成闸：
#   除了 utils/api.js 那一处定义，任何地方不许再出现 confirmColor / cancelColor。
print('\n【三十一】弹窗按钮色只走 utils/api.js 那一套（danger/ok/warn），别各写各的')
_mcolor = []
for _f in _glob.glob('pages/**/*.js', recursive=True) + _glob.glob('components/**/*.js', recursive=True) + _glob.glob('utils/*.js'):
    if _f.replace('\\', '/').endswith('utils/api.js'): continue
    try: _t = _rd(_f)
    except: continue
    _t_nc = _re.sub(r'//[^\n]*', '', _t)
    if _re.search(r'confirmColor\s*:|cancelColor\s*:', _t_nc):
        _mcolor.append(_f + ' 自己写了弹窗按钮色（该传 danger/ok/warn）')
if _mcolor: bad += 1; print('  ✗ 这些地方绕开了那套约定：\n     ' + '\n     '.join(_mcolor))
else: ok('弹窗按钮色只有一处定义')

# 【三十二】跳转必须有兜底（2026-09-20）。
#   微信的 navigateTo / switchTab / reLaunch / redirectTo **失败时不抛异常、不报错、什么都不发生** ——
#   人看到的就是「点了没反应」，而他只会以为是自己手机卡。实拍到过一次：
#   落地页「登录 / 注册」点下去，屏幕「动一下、回来了」，此外什么都没有。
#   立闸前先把 75 处补完了（utils/go.js 两档兜底 + 五处特写），所以这条现在是干净的，
#   **它守的是以后新加的那一处**。写 wx.xxx 也行、走 go() 也行，只要那一处能看见 fail。
print('\n【三十二】跳转必须有兜底（失败不许静默）')
_navbad = []
for _f in (_glob.glob('pages/**/*.js', recursive=True) + _glob.glob('components/**/*.js', recursive=True)):
    try: _t = _rd(_f)
    except: continue
    _t_nc = _re.sub(r'/\*[\s\S]*?\*/', '', _t)
    _t_nc = _re.sub(r'//[^\n]*', '', _t_nc)
    for _m in _re.finditer(r'wx\.(navigateTo|switchTab|reLaunch|redirectTo)\(', _t_nc):
        # 看这次调用本身：从 ( 起括号配平，整段里必须出现 fail
        _d, _k = 0, _m.end() - 1
        while _k < len(_t_nc):
            if _t_nc[_k] == '(': _d += 1
            elif _t_nc[_k] == ')':
                _d -= 1
                if _d == 0: break
            _k += 1
        if 'fail' in _t_nc[_m.start():_k + 1]: continue
        # 它**自己就是别人的 fail 兜底**（`fail: () => wx.reLaunch(...)` 这种最后一跳）→ 放过。
        # 链条总得有个末端；再往下套一层"兜底的兜底"只是把同一句话多写一遍。
        # 判据只看它前面那一小段里是不是紧跟着 fail 回调的起手式，不做整棵树的解析。
        if _re.search(r'fail\s*:\s*(\([^)]*\)\s*=>|function\s*\([^)]*\)\s*\{)\s*$', _t_nc[max(0, _m.start() - 60):_m.start()]):
            continue
        _navbad.append(_f + ' 有一处 wx.' + _m.group(1) + ' 没有 fail 兜底（走 utils/go.js 的 go()，或就地写 fail）')
if _navbad: bad += 1; print('  ✗ 这些跳转失败了会静默：\n     ' + '\n     '.join(sorted(set(_navbad))))
else: ok('所有跳转都有 fail 兜底（新加的那一处也逃不掉）')

# 【三十三】人员称呼不许手拼（2026-09-23 待办 1.8 立闸；1.10（D13，用户定）翻过来：
#   「公司 · 姓名」（客户）、「单位 · 姓名」（内部）现在是**唯一正确写法**，但只许 utils/custname.js 拼（云函数里逐字镜像）。
#   禁的是手拼：页面 / 云函数里自己把单位、公司和人名用「 · 」连起来（custname 改了口径这些地方跟不上）；
#   公司为空时拿人名兜底（customerName || byName / || me.name）；自己拼「客户自助（姓名）」（走 custname.selfOp）。
#   内部日志照记人不在此列——闸只扫会显示出去的代码。
print('\n【三十三】人员称呼只走 custname.js（「公司 · 姓名」「单位 · 姓名」不许手拼、不许拿人名兜底）')
_cnbad = []
_CN_PAT = [
    (r'customerName\s*\|\|\s*[\w.]*byName', '公司为空时回退成提交人姓名'),
    (r'customerName\s*\|\|\s*me\.name', '公司为空时回退成本人姓名'),
    (r'byName\s*\|\|\s*[\w.]*customerName', '先显示人名、公司放后面'),
    (r"'客户自助（'\s*\+", '「客户自助（姓名）」'),
    (r'\{\{\s*[\w.]*company\s*\}\}\s*·\s*\{\{\s*[\w.]*customerName', 'wxml 里「公司 · 客户姓名」'),
    (r'company\s*\|\|\s*[\w.]*customerName\)', '「公司 || 客户姓名」兜底'),
    (r'company\s*\|\|\s*me\.name\)', '「公司 || 本人姓名」兜底'),
    # 1.10（D13）：单位 / 公司 + 「 · 」+ 人名，手拼
    (r"(orgUnit|company|[uU]nit\w*)\s*\)?\s*\+\s*' · '\s*\+", '手拼「单位 / 公司 · 姓名」（走 custname.whoLabel / nameLabel）'),
    (r'\{\{\s*[\w.]*(orgUnit|[uU]nit)\s*\}\}\s*·\s*\{\{\s*[\w.]*[nN]ame', 'wxml 里手拼「单位 · 姓名」'),
]
_cn_files = (_glob.glob('pages/**/*.js', recursive=True) + _glob.glob('pages/**/*.wxml', recursive=True)
             + _glob.glob('components/**/*.js', recursive=True) + _glob.glob('components/**/*.wxml', recursive=True)
             + [f for d in ['api', 'export', 'ai', 'dailyExportMail'] for f in _glob.glob('../cloudfunctions/' + d + '/*.js')])
for _f in _cn_files:
    if _f.endswith('custname.js'): continue
    try: _t = _rd(_f)
    except: continue
    _t_nc = _re.sub(r'/\*[\s\S]*?\*/', '', _t)
    _t_nc = _re.sub(r'<!--[\s\S]*?-->', '', _t_nc)
    _t_nc = _re.sub(r'//[^\n]*', '', _t_nc)
    for _pat, _why in _CN_PAT:
        if _re.search(_pat, _t_nc): _cnbad.append(_f.replace('../', '') + '：' + _why)
if _cnbad: bad += 1; print('  ✗ 这些地方人员称呼是手拼的（改走 utils/custname.js 的 whoLabel / nameLabel / opLabel / custOf）：\n     ' + '\n     '.join(sorted(set(_cnbad))))
else: ok('人员称呼都走 custname.js，没有手拼、没有拿人名兜底')

# 【三十四】跳转方式按页面类型（2026-09-23 待办 2.2，C 方案六路由表）。
#   原来【十八】【十九】只认直写的 wx.navigateTo({url:'…'})，经 go()/_nav() 封装的六十多处扫不到。
#   这条三种写法都认（wx.xxx({url:'…'}) / go('xxx','…') / _nav('xxx','…')），只看字面量 url：
#   ① tabBar.list 里的真页签只许 switchTab；② 详情页（detail、request）只许 navigateTo（redirectTo 替换也行）；
#   ③ reLaunch 只许去 7 个假页签（ROLE_TABS 冻结 + tabBar 5 个上限，只能 reLaunch，审核 2026-09-23 定保留）和登录入口。
# 【三十九】看板首屏不许动（2026-09-23 总表 D14，用户截图再次强调：「大图 + 山晋国贸 + 闻喜库 + 在库合计无论怎么改都不许动」）。
#   stock/index.wxml 从文件头到在库合计块结束（到「走查 G9：取数失败时」那行注释为止）与快照 lab/_快照/stock-首屏-D14.wxml 逐字比对。
#   新加的块一律放在首屏以下；这一段哪怕多一个空格也红——真要改，先拿到用户本人的话，再换快照。
print('\n【三十九】看板首屏（大图 + 山晋国贸 + 闻喜库 + 在库合计）与快照逐字一致（D14）')
try:
    _st = _rd('pages/stock/index.wxml')
    _snap = _rd('../lab/_快照/stock-首屏-D14.wxml')
    _cut = _st.find('<!-- 走查 G9：取数失败时')
    if _cut < 0: bad += 1; print('  ✗ 找不到首屏结束标记「走查 G9：取数失败时」——在库合计后面那段被挪了或改了')
    elif _st[:_cut] != _snap:
        bad += 1
        _a, _b = _st[:_cut].split('\n'), _snap.split('\n')
        _k = next((j for j in range(min(len(_a), len(_b))) if _a[j] != _b[j]), min(len(_a), len(_b)))
        print('  ✗ 首屏变了（第 ' + str(_k + 1) + ' 行起不同）：\n     现在：' + (_a[_k] if _k < len(_a) else '（没了）')[:120] + '\n     快照：' + (_b[_k] if _k < len(_b) else '（没了）')[:120])
    else: ok('首屏与快照逐字一致（' + str(_snap.count('\n')) + ' 行）')
except Exception as _e:
    bad += 1; print('  ✗ 首屏比对没跑起来：' + str(_e))

print('\n【三十四】跳转方式按页面类型（真页签 switchTab、详情 navigateTo、reLaunch 只去假页签和登录入口）')
_rtbad = []
try:
    _appj = json.load(io.open('app.json', encoding='utf-8'))
    _tabs = set('/' + x['pagePath'] for x in (_appj.get('tabBar') or {}).get('list', []))
except Exception: _tabs = set()
_FAKE = set(['/pages/planapprove/index', '/pages/salesplan/index', '/pages/plan/index', '/pages/customer/index',
             '/pages/myplan/index', '/pages/custstock/index', '/pages/wxtask/index'])
_ENTRY = set(['/pages/welcome/index', '/pages/register/index', '/pages/browse/index'])   # browse：没注册的人看的公开页
_DETAIL = set(['/pages/detail/index', '/pages/request/index'])
_RT_PAT = [r"wx\.(navigateTo|switchTab|reLaunch|redirectTo)\(\s*\{\s*url\s*:\s*'([^']+)'",
           r"\bgo\(\s*'(navigateTo|switchTab|reLaunch|redirectTo)'\s*,\s*'([^']+)'",
           r"\b_nav\(\s*'(navigateTo|switchTab|reLaunch|redirectTo)'\s*,\s*'([^']+)'"]
for _f in (_glob.glob('pages/**/*.js', recursive=True) + _glob.glob('components/**/*.js', recursive=True)
           + _glob.glob('utils/*.js') + ['app.js', 'custom-tab-bar/index.js']):
    try: _t = _rd(_f)
    except: continue
    _t_nc = _re.sub(r'/\*[\s\S]*?\*/', '', _t)
    _t_nc = _re.sub(r'//[^\n]*', '', _t_nc)
    for _pat in _RT_PAT:
        for _m in _re.finditer(_pat, _t_nc):
            _fn, _url = _m.group(1), _m.group(2).split('?')[0]
            if _url in ('', '/'): continue   # '/' + route 这类拼出来的动态地址，这条闸只管字面量
            # 刚切过岗位（setRole）之后的 reLaunch：页签集合变了，必须整个重建（mine 切视角、运维退出预览）
            if _fn == 'reLaunch' and 'setRole(' in _t_nc[max(0, _m.start() - 240):_m.start()]: continue
            if _url in _tabs and _fn not in ('switchTab',):
                if _fn == 'reLaunch' and _f in ('app.js', 'utils/api.js', 'utils/user.js', 'pages/welcome/index.js', 'pages/register/index.js'): continue   # 登录/闸口落地
                _rtbad.append(_f + '：' + _fn + ' 去真页签 ' + _url + '（只许 switchTab）')
            elif _url in _DETAIL and _fn not in ('navigateTo', 'redirectTo'):
                _rtbad.append(_f + '：' + _fn + ' 去详情页 ' + _url + '（只许 navigateTo）')
            elif _fn == 'reLaunch' and _url not in _FAKE and _url not in _ENTRY and _url not in _tabs:
                _rtbad.append(_f + '：reLaunch 去 ' + _url + '（普通流程不许清栈，只有假页签和登录入口能 reLaunch）')
if _rtbad: bad += 1; print('  ✗ 这些跳转方式不对：\n     ' + '\n     '.join(sorted(set(_rtbad))))
else: ok('跳转方式都对（含 go() / _nav() 封装的写法）')

# 【三十五】所有 js 语法能过（2026-09-23 代码自查补的闸）。
#   当天两回：行尾注释写在「},」前面，把闭合括号吞进注释里——页面整页起不来，而前面三十四条都是扫文本的，看不出来。
#   一个 node 进程把小程序和各云函数的 js 全 parse 一遍（只编译不执行），几秒钟。
print('\n【三十五】所有 js 语法能过（小程序 + 云函数，只编译不执行）')
_chk = r"""
const fs=require('fs'),path=require('path'),vm=require('vm'),Module=require('module');
const roots=process.argv.slice(1);const bad=[];let n=0;
function walk(d){for(const f of fs.readdirSync(d)){if(f==='node_modules'||f==='_to_delete'||f.startsWith('.'))continue;const p=path.join(d,f);const st=fs.statSync(p);
 if(st.isDirectory())walk(p);else if(f.endsWith('.js')){n++;try{new vm.Script(Module.wrap(fs.readFileSync(p,'utf8')),{filename:p});}catch(e){bad.push(p+'：'+String(e.message).slice(0,80));}}}}
roots.forEach(walk);console.log(JSON.stringify({n:n,bad:bad}));
"""
try:
    _r = subprocess.run(['node', '-e', _chk, '.', '../cloudfunctions'], capture_output=True, text=True, timeout=120)
    _o = json.loads((_r.stdout or '{}').strip().split('\n')[-1] or '{}')
    if _o.get('bad'): bad += 1; print('  ✗ 这些 js 语法不过（页面/云函数当场起不来）：\n     ' + '\n     '.join(_o['bad']))
    else: ok('%d 个 js 文件语法全过' % _o.get('n', 0))
except Exception as _e:
    bad += 1; print('  ✗ 语法检查没跑起来：' + str(_e)[:100])

# 【三十六】行尾注释里不许「吞」代码（2026-09-23 代码 3.3 抓到：detail 操作记录 act/note 两个字段被
#   「…, // 待办 1.8：客户只显示公司名 act: l.act || '', note: …」吞进注释，语法照过、【三十五】看不出，
#   操作记录「做了什么」整列空了）。判据：代码行尾的 // 注释里，中文说明之后又跟着一段 ASCII 代码
#   （this. / const / let / return / key: / fn( ）。只查带日期的行尾注释（插入改动标记的那种），老注释不扫。
print('\n【三十六】行尾注释没吞代码（改动标记后面不许再跟代码）')
_swb = []
_SW_CHAIN = r"[\u4e00-\u9fff][^\u4e00-\u9fff]{0,40}\.(get|where|update|remove|add|catch|then|count)\("   # 2026-09-24 审核定：只认这几种链式调用（d206 测误报 / 漏报）
_SW = _re.compile(r"[\u4e00-\u9fff）」][^\u4e00-\u9fff]*\b(this\.|const |let |return |[a-zA-Z_]\w*: |[a-zA-Z_]\w*\([^)])")   # 提到函数名「stamp()」不算，带参数的调用才算
for _root in ('.', '../cloudfunctions'):
    for _dp, _dn, _fn in os.walk(_root):
        if 'node_modules' in _dp or '_to_delete' in _dp: continue
        for _f in _fn:
            if not _f.endswith('.js'): continue
            _pp = os.path.join(_dp, _f)
            try: _ls = _rd(_pp).split('\n')
            except Exception: continue
            for _i, _l in enumerate(_ls, 1):
                if _l.lstrip().startswith('//'): continue
                _k = _l.find('// 20')
                if _k < 0 or not _re.match(r'// 20\d\d-\d\d-\d\d', _l[_k:]): continue
                if _SW.search(_l[_k:]): _swb.append('%s:%d  %s' % (_pp, _i, _l[_k:].strip()[:90]))
            # 2026-09-24 补（代码两次踩到「// I8 返修 2：…companyKey.get().catch(…)」「// 口径审查 1：按方向写.catch(…)」——注释不带日期，上面那条扫不到）；
            # 审核定收窄：只抓行尾注释里、中文后面紧跟数据库 / Promise 链式调用（_SW_CHAIN，空括号也算；// 前空格数不限）
            for _i, _l in enumerate(_ls, 1):
                if _l.lstrip().startswith('//'): continue
                _m2 = _re.search(r"\S\s*(//.*)$", _l)
                if not _m2: continue
                if _re.search(_SW_CHAIN, _m2.group(1)): _swb.append('%s:%d  %s' % (_pp, _i, _m2.group(1).strip()[:90]))
if _swb: bad += 1; print('  ✗ 这些行尾注释后面跟着像代码的东西（多半是插注释时把后半行吞了，拆成两行）：\n     ' + '\n     '.join(_swb))
else: ok('行尾改动标记后面没有被吞的代码')

# 【三十七】页面 wxml 里用了项目自定义组件（components/ 下的名字），就必须在本页 json 的 usingComponents 里注册
#   （2026-09-23 4.3 抓到：导入页加了 <sheet> 没注册，前面三十六条都看不出来；app.json 没有全局注册）
print('\n【三十七】页面用到的自定义组件都注册了')
_comps = set(d for d in os.listdir('components') if os.path.isdir(os.path.join('components', d)))
_uc = []
for _w in glob.glob('pages/*/index.wxml') + glob.glob('custom-tab-bar/index.wxml'):
    try: _t = _re.sub(r'<!--[\s\S]*?-->', '', _rd(_w))
    except Exception: continue
    _used = set(m for m in _re.findall(r'<([a-z][a-z0-9-]*)[\s/>]', _t) if m in _comps)
    if not _used: continue
    try: _reg = set((json.load(io.open(_w[:-5] + '.json', encoding='utf-8')).get('usingComponents') or {}).keys())
    except Exception: _reg = set()
    for _c in sorted(_used - _reg): _uc.append(_w + '：<' + _c + '> 没在 ' + _w[:-5] + '.json 注册')
if _uc: bad += 1; print('  ✗ 用了没注册的组件（真机上这块不渲染）：\n     ' + '\n     '.join(_uc))
else: ok('页面里的自定义组件都注册了')

# 【三十八】输入框只挂 bindblur 不挂 bindinput = 值只在失焦时存（2026-09-23 返修 B1，用户真机报「锁价补司机输不进去，得输一栏保存一次」）
#   真机上键盘弹着直接点「保存 / 提交」，tap 先于 blur，正在输的那一栏丢。一律边输边存（bindinput），失焦只做校验 / 换算。
print('\n【三十八】输入框边输边存（不许只挂 bindblur；bindinput 要真存回绑定值）')
_blur = []
for _w in glob.glob('pages/*/index.wxml') + glob.glob('components/*/index.wxml'):
    try: _t = _re.sub(r'<!--[\s\S]*?-->', '', _rd(_w))
    except Exception: continue
    for _m in _re.finditer(r'<(input|textarea)\b[^>]*>', _t):
        if 'bindblur' in _m.group(0) and 'bindinput' not in _m.group(0):
            _blur.append(_w + ':' + str(_t[:_m.start()].count('\n') + 1))
if _blur: bad += 1; print('  ✗ 这些输入框只在失焦时存值（键盘弹着点保存会丢这一格）：\n     ' + '\n     '.join(_blur))
else: ok('输入框都边输边存')
# 2026-09-23 返修 B2 升级（用户真机连报两次「客户名称输不进去」）：挂了 bindinput 还不够——处理函数得**真把绑定的值存回去**。
#   plan onCustType 只存候选、不存 customerName：候选一变就重渲，value="{{customerName}}" 还是旧值，刚输的字被冲回去。
#   判据：<input|textarea value="{{X}}" bindinput="h">，h（或它调的本页方法）里要出现 X 的名字；
#   按 data-k / data-f 写的通用设值，这个输入框的 data-k / data-f 必须就是 X 的最后一段。
def _b2_body(js, name):
    m = _re.search(r'(?m)^\s*' + _re.escape(name) + r'\s*\([^)]*\)\s*\{', js)
    if not m: return None
    i, d = m.end(), 1
    while i < len(js) and d:
        if js[i] == '{': d += 1
        elif js[i] == '}': d -= 1
        i += 1
    return js[m.end():i]
_nostore = []
for _w in glob.glob('pages/*/index.wxml') + glob.glob('components/*/index.wxml'):
    try:
        _t = _re.sub(r'<!--[\s\S]*?-->', '', _rd(_w))
        _js = _rd(_w.replace('.wxml', '.js'))
    except Exception: continue
    for _m in _re.finditer(r'<(input|textarea)\b([^>]*)>', _t):
        _a = _m.group(2)
        _v = _re.search(r'\bvalue="\{\{\s*([^}]+?)\s*\}\}"', _a); _h = _re.search(r'\bbindinput="(\w+)"', _a)
        if not _v or not _h: continue
        _parts = [x for x in _re.split(r'[.\[\]]', _v.group(1).strip()) if x and not x.isdigit()]
        if not _parts: continue
        _last, _root = _parts[-1], _parts[0]
        _b = _b2_body(_js, _h.group(1))
        _where = _w + ':' + str(_t[:_m.start()].count('\n') + 1) + ' ' + _h.group(1) + ' ← ' + _v.group(1)
        if _b is None: _nostore.append(_where + '（找不到处理函数）'); continue
        _gk = _re.search(r'(?:dataset|\bd)\.(f|k|key|field)\b', _b)
        if _gk:
            _dk = _re.search(r'\bdata-' + _gk.group(1) + r'="([^"]*)"', _a)
            if not (_dk and _dk.group(1) == _last): _nostore.append(_where + '（通用设值的 data-' + _gk.group(1) + ' 和绑定字段对不上）')
            continue
        if _last in _b or _root in _b or _re.search(r'\[\s*[\'"][^\'"]*[\'"]\s*\+', _b): continue
        if any(_last in (_b2_body(_js, c) or '') or _root in (_b2_body(_js, c) or '') for c in _re.findall(r'this\.(\w+)\(', _b)): continue
        _nostore.append(_where)
if _nostore: bad += 1; print('  ✗ 这些输入框的 bindinput 没把绑定的值存回去（一重渲刚输的字就被冲回旧值）：\n     ' + '\n     '.join(_nostore))
else: ok('挂了 bindinput 的输入框，处理函数都把绑定值存回去了')

# 【四十】输入框下方的候选 / 「带入」一律 touchstart 选中（2026-09-23 返修 B2 追加，用户真机：客户名称候选一个都点不上）。
#   真机键盘弹着时手指落下 → 先触发输入框失焦 → 键盘收起、页面回弹整块下移 → tap 落点已不在候选上（或被当成收键盘吞掉）。
#   touchstart 早于失焦和回弹。判据：class 里带 mruc（候选行）/ thb（「带入」钮）的元素不许用 bindtap / catchtap 选中。
print('\n【四十】输入框候选 / 带入用 touchstart 选中（不许 bindtap）')
_tapbad = []
for _w in glob.glob('pages/*/index.wxml') + glob.glob('components/*/index.wxml'):
    try: _t = _re.sub(r'<!--[\s\S]*?-->', '', _rd(_w))
    except Exception: continue
    for _m in _re.finditer(r'<(view|text)\b[^>]*>', _t):
        _tag = _m.group(0)
        _c = _re.search(r'class="([^"]*)"', _tag)
        if not _c or not _re.search(r'\b(mruc|thb)\b', _c.group(1)): continue
        if _re.search(r'\b(bind|catch)tap=', _tag): _tapbad.append(_w + ':' + str(_t[:_m.start()].count('\n') + 1))
if _tapbad: bad += 1; print('  ✗ 这些候选 / 带入还是 tap 选中（真机键盘弹着点不上）：\n     ' + '\n     '.join(_tapbad))
else: ok('输入框候选 / 带入都用 touchstart 选中')

# 【四十一】闻喜库页用空状态组件必须带 legacy（2026-09-23 1.13 返修，审核定）：闻喜库「配色与玻璃样式」冻结，
#   emptydraw 1.13 改成品牌玻璃方块后 wxtask 两处跟着变了——组件加 legacy 出改版前那一版，这里钉住，以后再改组件也带不进闻喜库。
print('\n【四十一】闻喜库页 emptydraw 必须带 legacy（冻结页不跟组件改版）')
_wx = _re.sub(r'<!--[\s\S]*?-->', '', _rd('pages/wxtask/index.wxml'))
_edbad = [m.group(0)[:80] for m in _re.finditer(r'<emptydraw\b[^>]*>', _wx) if not _re.search(r'\blegacy="\{\{true\}\}"', m.group(0))]
if _edbad: bad += 1; print('  ✗ wxtask 这几处空态没带 legacy：\n     ' + '\n     '.join(_edbad))
else: ok('wxtask 的空态都带 legacy（%d 处）' % len(_re.findall(r'<emptydraw\b', _wx)))

# 【四十二】客户现货首屏不许动（2026-09-23 审核定，照【三十九】看板 D14 的做法）：customer/index.wxml 从文件头到
#   「数量实时变动，以实际发货为准」那一行（含搜索框「查型号看余量」），资料齐全那一态——补资料提示条（0.7 R5，已批例外）先抠掉再比——
#   与快照 lab/_快照/customer-首屏.wxml 逐字比对。真要改，先拿到用户本人的话，再换快照。
# 2026-09-24 C2（开工前须知 §一-4，审核定）：客户现货挂进 stock 槽以后真正显示的是 components/pg-spot，比对对象换成它；快照内容逐字不变
print('\n【四十二】客户现货首屏与快照逐字一致（补资料提示条除外；比 components/pg-spot）')
try:
    _cw = _rd('components/pg-spot/index.wxml')
    _csn = _rd('../lab/_快照/customer-首屏.wxml')
    _em = '<view class="foot">数量实时变动，以实际发货为准</view>'
    _ci = _cw.find(_em)
    if _ci < 0: bad += 1; print('  ✗ 找不到首屏结束标记「数量实时变动，以实际发货为准」——这一行被改了或挪了')
    else:
        _cseg = _re.sub(r'  <!-- 2026-09-23 待办 0\.7 R5：[^\n]*-->\n  <view class="pending-req" wx:(?:el)?if="\{\{profReq\}\}">[\s\S]*?\n  </view>\n', '', _cw[:_ci + len(_em)], count=1)   # 设计 §101 复查：维护优先后补资料条成了 wx:elif
        # 2026-09-24 审核 A：出错态那一行（wx:if error，正常态不存在）——正常态快照比的时候抠掉；带着它整段另比「出错态」快照
        _errline = _re.search(r'  <view class="pending-req" wx:if="\{\{error\}\}" bindtap="retry">\{\{error\}\}</view><!-- 出错态[^\n]*-->\n', _cseg)
        _cseg_err = _cseg
        if _errline: _cseg = _cseg.replace(_errline.group(0), '', 1)
        try: _csn_err = _rd('../lab/_快照/customer-首屏-出错态.wxml')
        except Exception: _csn_err = None
        if _csn_err is None or _cseg_err != _csn_err:
            bad += 1; print('  ✗ 客户现货首屏「出错态」和快照 lab/_快照/customer-首屏-出错态.wxml 不一致（或快照不存在）')
        if _cseg != _csn:
            bad += 1
            _a, _b = _cseg.split('\n'), _csn.split('\n')
            _k = next((j for j in range(min(len(_a), len(_b))) if _a[j] != _b[j]), min(len(_a), len(_b)))
            print('  ✗ 客户现货首屏变了（第 ' + str(_k + 1) + ' 行起不同）：\n     现在：' + (_a[_k] if _k < len(_a) else '（没了）')[:120] + '\n     快照：' + (_b[_k] if _k < len(_b) else '（没了）')[:120])
        else: ok('客户现货首屏与快照逐字一致（' + str(_csn.count('\n')) + ' 行）')
except Exception as _e:
    bad += 1; print('  ✗ 客户现货首屏比对没跑起来：' + str(_e))

# 【四十三】占位字只写字段名（2026-09-23 §85-3，审核定）：placeholder / placeholderText 里不许有举例（如 / 例如 / 比如）、
#   样例值（长串数字、车牌、单号、Φ规格）、「必填 / 选填 / 可不填」、规则或后果说明（看得到、会一直、半年、锁定、为什么、写清…）。
#   白名单：闻喜库页冻结不查；aiask「今天的次数用完了…」是状态（1.16 状态留）。
print('\n【四十三】输入框占位字只写字段名（不举例、不写样例值、不写必填选填和规则说明）')
_phbad = []
_phpat = _re.compile(r"""placeholder(?:Text)?\s*[:=]\s*(['"])(.*?)\1""", _re.S)
_phno = _re.compile(r'如[：: ]|例如|比如|譬如|必填|选填|可不填|可后补|看得到|会一直|半年|不可|锁定|自动沿用|填了|不填|写清|为什么|一句|\d{3,}|[A-Z]{2,}\d|晋[A-Z]|Φ\d|，')
for _f in sorted(glob.glob('pages/*/*.wxml') + glob.glob('pages/*/*.js') + glob.glob('components/*/*.wxml') + glob.glob('components/*/*.js') + glob.glob('utils/*.js')):
    if 'wxtask' in _f: continue
    _t = _rd(_f)
    for _m in _phpat.finditer(_t):
        _v = _m.group(2)
        if '次数用完了' in _v: continue
        if _phno.search(_v): _phbad.append(_f + ':' + str(_t[:_m.start()].count('\n') + 1) + '  ' + _v.replace('\n', '⏎')[:60])
if _phbad: bad += 1; print('  ✗ 这些占位字不是字段名：\n     ' + '\n     '.join(_phbad))
else: ok('占位字都只写字段名')

# 【四十四】C2：客户现货两份模板一致（2026-09-24 设计核 C2 第 2 块）——pages/customer（原页，兜底 / 深链）和 components/pg-spot（stock 槽里真正显示的）
#   wxml 逐字一样（原页末尾那行页内假底栏 <custom-tab-bar id="tabbar" /> 除外），wxss 逐字一样。改一处忘改另一处 → 红
print('\n【四十四】客户现货：原页和槽内模块 pg-spot 模板 / 样式逐字一致')
try:
    _pw = _rd('pages/customer/index.wxml').rstrip()
    _tb = '<custom-tab-bar id="tabbar" />'
    if _pw.endswith(_tb): _pw = _pw[:-len(_tb)].rstrip()
    _sw = _rd('components/pg-spot/index.wxml').rstrip()
    _ps = _rd('pages/customer/index.wxss')
    _ss = _rd('components/pg-spot/index.wxss')
    _imp = _ss.split('\n', 1)[0]
    # 口径审查 4 + §98 复核 2：隔离后显式引全局样式那一行——只有第一行**恰好等于**这串才去掉；后面跟了任何东西都照样比
    if _imp == '@import "/app.wxss";': _ss = _ss.split('\n', 1)[1] if '\n' in _ss else ''
    if _pw != _sw:
        bad += 1
        _a, _b = _pw.split('\n'), _sw.split('\n')
        _k = next((j for j in range(min(len(_a), len(_b))) if _a[j] != _b[j]), min(len(_a), len(_b)))
        print('  ✗ 两份 wxml 不一样（第 ' + str(_k + 1) + ' 行起）：\n     customer：' + (_a[_k] if _k < len(_a) else '（没了）')[:120] + '\n     pg-spot ：' + (_b[_k] if _k < len(_b) else '（没了）')[:120])
    elif _ps != _ss: bad += 1; print('  ✗ 两份 wxss 不一样（pages/customer/index.wxss ≠ components/pg-spot/index.wxss）')
    else: ok('两份模板、样式逐字一致')
except Exception as _e:
    bad += 1; print('  ✗ 两份模板比对没跑起来：' + str(_e))

# 【四十五】个人信息出口防漏闸（2026-09-24 审核定；设计《清单-个人信息出口》§七-4）：api 里每个读动作（q* / my* / list* / custStockList /
#   activeUsers / pendingUsers），只要函数里查了 orders / plans / customer_stock_jobs / requests / users 又 done( 下发，就必须过统一出口
#   （piiScrub / userOut / flowOut / canFullPii），或者写固定标记「// pii-whitelist: 只回什么」。新加的读动作漏了就红
print('\n【四十五】个人信息出口：读动作下发单据 / 账号必须过统一出口或写明白名单')
try:
    _asrc = _rd('../cloudfunctions/api/index.js')
    _cases = _re.findall(r"case '([a-zA-Z]+)':\s*return await (act\w+)\(", _asrc)
    _reads = sorted(set((a, f) for a, f in _cases if _re.match(r'^(q[A-Z]|my[A-Z]|list[A-Z])', a) or a in ('custStockList', 'activeUsers', 'pendingUsers')))
    def _fbody(fn):
        _m = _re.search(r'\nasync function ' + fn + r'\([^)]*\)\s*\{', _asrc)
        if not _m: return ''
        _i, _d = _m.end(), 1
        while _d and _i < len(_asrc):
            _c = _asrc[_i]; _d += (_c == '{') - (_c == '}'); _i += 1
        return _asrc[_m.start():_i]
    _leak = []
    for _a, _f in _reads:
        _b = _fbody(_f)
        # 取单据的助手函数（getAllOrders / unsealedOpen 里面查 orders）也算——qOrders 就是经它取的，只认 collection( 会漏
        # 审核定：白名单只认固定标记「// pii-whitelist: 理由」（整行、理由不许空），不能靠随便一行注释过闸
        if _re.search(r'collection\((ORDERS|PLANS|CUST_STOCK_JOBS|REQUESTS|USERS)\)|getAllOrders\(|unsealedOpen\(', _b) and 'done(' in _b and not _re.search(r'piiScrub\(|userOut\(|flowOut\(|canFullPii\(', _b) and not _re.search(r'(?m)^\s*// pii-whitelist: \S', _b):
            _leak.append(_a + '（' + _f + '）')
    if _leak: bad += 1; print('  ✗ 这些读动作把单据 / 账号原样下发，没过统一出口也没写白名单：\n     ' + '\n     '.join(_leak))
    else: ok(str(len(_reads)) + ' 个读动作都过了统一出口或写明了白名单')
except Exception as _e:
    bad += 1; print('  ✗ 个人信息出口防漏闸没跑起来：' + str(_e))

# 【四十六】小程序代码里不许用正则后行断言 (?<= / (?<!（2026-09-24 代码自查：iOS 老版本微信的 JS 引擎不认，整个文件当场起不来，
#   工具链、演练都在 Node 里跑、查不出来）。只查小程序端 js（云函数跑在 Node 上，不受限）
print('\n【四十六】小程序 js 里没有正则后行断言（iOS 老版本不认）')
_lb = []
for _f in _glob.glob('**/*.js', recursive=True):
    if 'node_modules' in _f or 'miniprogram_npm' in _f: continue
    try: _src = _rd(_f)
    except Exception: continue
    _code = _re.sub(r'(^|[^:])//[^\n]*', r'\1', _src)
    if _re.search(r'\(\?<[!=]', _code): _lb.append(_f)
if _lb: bad += 1; print('  ✗ 这些文件用了后行断言：\n     ' + '\n     '.join(_lb))
else: ok('没有后行断言')

# 【四十七】页面不许再自己写状态表（2026-09-24 C6，清单-C6状态文字 改法 4：防回潮）。
#   主状态一律读服务端 st（utils/stview.js）；页面 / 组件 js 里出现「状态码: '待… / 已… / 异常'」这种对象值就红。
#   okSign / toast 的动作提示（「已批准 · 已转到已处理」）不是以状态码为键，不算
print('\n【四十七】页面 / 组件 js 里没有自写的状态表（主状态读 st）')
_STK = r'(customer_submitted|pending|approved|rejected|canceled|locked|draft|to_submit|pending_approval|keeper_export|wenxi_pending|keeper_confirm|settle_pending|purchase_settle|completed|exception)'
_sttab = []
for _f in _glob.glob('pages/**/*.js', recursive=True) + _glob.glob('components/**/*.js', recursive=True):
    try: _src = _rd(_f)
    except Exception: continue
    _code = _re.sub(r'/\*[\s\S]*?\*/', '', _re.sub(r'(^|[^:])//[^\n]*', r'\1', _src))
    if _re.search(r'[{,]\s*' + _STK + r"\s*:\s*'(待|已|异常)", _code): _sttab.append(_f)
if _sttab: bad += 1; print('  ✗ 这些文件又自己写了状态表（改读 st，走 utils/stview.js）：\n     ' + '\n     '.join(_sttab))
else: ok('没有自写的状态表')

# 【四十八】跳转防回潮（2026-09-24 C13 清单第 7 条；地图 R9、N3 / N8）：
#   ① reLaunch 只许白名单文件（启动、登录、退出、切视角、底栏假页签、go.js 的 goTab）；
#   ② 页面 / 组件 js 不许裸 wx.navigateTo（一律 go.js：失败有话、栈满 redirectTo）
print('\n【四十八】跳转：reLaunch 只在白名单、不裸 wx.navigateTo')
_RL_OK = _re.compile(r'^(app\.js|custom-tab-bar/index\.js|utils/(role|api|user|go)\.js|pages/(register|mine|browse|welcome|wxtask|myplan)/(index|logic)\.js|components/pg-myplan/index\.js|pages/detail/index\.js)$')   # detail：空栈深链 reLaunch 启动页重建（地图 R9 第四种）   # logic.js / pg-myplan：pgmod 从 myplan/index.js 生成的同一份（C2；退出预览那处 reLaunch）
_rl, _nv = [], []
for _f in _glob.glob('**/*.js', recursive=True):
    if 'node_modules' in _f or 'miniprogram_npm' in _f: continue
    try: _src = _rd(_f)
    except Exception: continue
    _code = _re.sub(r'/\*[\s\S]*?\*/', '', _re.sub(r'(^|[^:])//[^\n]*', r'\1', _src))
    if _re.search(r"wx\.reLaunch\s*\(|go\(\s*'reLaunch'", _code) and not _RL_OK.match(_f): _rl.append(_f)
    if _re.search(r'wx\.navigateTo\s*\(', _code) and _f != 'utils/go.js': _nv.append(_f)
if _rl: bad += 1; print('  ✗ 这些文件用了 reLaunch（不在白名单；本岗页签用 go.js 的 goTab，二级页 go(\'navigateTo\')）：\n     ' + '\n     '.join(_rl))
else: ok('reLaunch 只在白名单文件')
if _nv: bad += 1; print('  ✗ 这些文件裸用 wx.navigateTo（改走 utils/go.js）：\n     ' + '\n     '.join(_nv))
else: ok('没有裸 wx.navigateTo')

# 【四十九】C2 槽内模块 / 工具页生成物和真本一致（2026-09-24 C2 批；lab/pgmod.py）：
#   pages/X/logic.js 是 index.js 的工厂版；components/pg-* 与 pages/{add,pickup}-tool 的 wxml / wxss / json 是原页去掉页内假底栏的同一份。
#   改了原页没重跑生成器，槽里挂的就是旧逻辑——当场红
print('\n【四十九】C2 槽内模块、工具页和原页同一份（lab/pgmod.py --check）')
import subprocess as _sp
_pm = _sp.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pgmod.py'), '--check'], capture_output=True, text=True)
if _pm.returncode != 0: bad += 1; print('  ✗ 这些生成物和原页对不上（改了原页后没重跑 python3 lab/pgmod.py）：\n     ' + '\n     '.join(_pm.stdout.split()))
else: ok('logic.js、pg-* 模块、两个工具页都和原页一致')

# 【五十】ROLE_TABS 显示层冻结（2026-09-24 C2 批 5-2，路由表 §一-①-4）：每岗页签（名称、图标、顺序、逻辑页）和快照逐字一样；
#   每一项落在真页签槽（slot.slotOf 后在 app.json tabBar.list 里，能 switchTab；闻喜库除外）；同一岗位两项不落同一个槽
print('\n【五十】ROLE_TABS 名称 / 图标 / 顺序不变，每项落真页签槽、同岗不撞槽')
_js = r'''
global.wx={getStorageSync(){return ''},setStorageSync(){},removeStorageSync(){}};
const R=require('./utils/role.js'), S=require('./utils/slot.js');
const app=require('./app.json'); const tabs=(app.tabBar.list||[]).map(t=>'/'+t.pagePath);
const out={}, errs=[];
['boss','keeper','purchase','sales','admin','guest','wenxi'].forEach(r=>{
  out[r]=R.tabsOf(r).map(t=>[t.text,t.icon,t.path]);
  if(r==='wenxi')return;
  const slots=R.tabsOf(r).map(t=>S.slotOf(t.path,r));
  slots.forEach((p,i)=>{ if(tabs.indexOf(p)<0) errs.push(r+'「'+R.tabsOf(r)[i].text+'」落在 '+p+'（不是真页签槽）'); });
  if(new Set(slots).size!==slots.length) errs.push(r+' 两项落同一个槽：'+slots.join('、'));
});
console.log(JSON.stringify({out:out,errs:errs}));
'''
_r50 = subprocess.run(['node', '-e', _js], capture_output=True, text=True, cwd='.')
try:
    _o50 = json.loads(_r50.stdout)
    _snap = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '_快照', 'role_tabs-20260924.json'), encoding='utf-8'))
    _diff = [r for r in _snap if _snap[r] != _o50['out'].get(r)]
    if _diff or _o50['errs']:
        bad += 1
        if _diff: print('  ✗ 这些岗位的页签和快照不一样（ROLE_TABS 冻结）：' + '、'.join(_diff))
        for e in _o50['errs']: print('  ✗ ' + e)
    else: ok('7 个岗位页签和快照一致；每项落真页签槽、同岗不撞槽')
except Exception as _e50:
    bad += 1; print('  ✗ 读不出页签：' + str(_e50) + ' ' + _r50.stderr[:200])

# 【五十一】客户白名单 custGuestJob 不许带 plateNote（2026-09-24 C2 批 5-3，C11：同车牌上一张是别家的提醒只给库管、领导、运维）
print('\n【五十一】客户白名单 custGuestJob 不下发 plateNote')
_api = _rd('../cloudfunctions/api/index.js')
_m51 = _re.search(r'function custGuestJob\([\s\S]*?\n\}', _api)
_b51 = _re.sub(r'(^|[^:])//[^\n]*', r'\1', _m51.group(0)) if _m51 else ''
if not _m51: bad += 1; print('  ✗ 找不到 custGuestJob')
elif 'plateNote' in _b51: bad += 1; print('  ✗ custGuestJob 里出现 plateNote（客户不许拿到别家用过这辆车的提醒）')
else: ok('custGuestJob 不带 plateNote')

# 【五十二】E4：别人的单和不存在的单同一句（2026-09-24 C7E4E5 批 5-1；设计草稿 docs/演练草稿-C7E4E5/preflight_E4_C7_gates.py 抄进，断言 P-1 / P-2 / 反证 P-a）
#   api / export / ai 里不许再有 NOT_UNIT、NOT_YOURS；同一个函数里「…不存在」和「无权…」两句并存就红（两句能区分 = 拿别人单号能试出存不存在）
#   岗位整体拦截、跟单子存不存在无关的两句并存，进 _E4_ALLOW 并写理由（审核认过才加）
print('\n【五十二】E4 别人的单和不存在的单同一句（api、export、ai）')
_E4_ALLOW = {}
def _nocmt52(t): return _re.sub(r'/\*[\s\S]*?\*/', '', _re.sub(r'(^|[^:\'"])//[^\n]*', r'\1', t))
def _e4_hits(t):
    t = _nocmt52(t); hs = []
    if _re.search(r'\bNOT_(UNIT|YOURS)\b', t): hs.append('还有 NOT_UNIT / NOT_YOURS')
    ps = _re.split(r'\n(?:async\s+)?function\s+(\w+)\s*\(', t)
    for i in range(1, len(ps), 2):
        nm, body = ps[i], ps[i + 1]
        ms = _re.findall(r"fail\(\s*'([^']*)'", body) + _re.findall(r"_fail:\s*'([^']*)'", body)
        nx = [m for m in ms if '不存在' in m and m != '无权限或不存在']
        dn = [m for m in ms if m.startswith('无权') and m != '无权限或不存在']
        if nx and dn and nm not in _E4_ALLOW: hs.append(nm + '：「' + nx[0] + '」和「' + dn[0] + '」两句能区分')
    return hs
_h52 = _e4_hits(_rd('../cloudfunctions/api/index.js')) + ['export ' + x for x in _e4_hits(_rd('../cloudfunctions/export/index.js'))] + ['ai ' + x for x in _e4_hits(_rd('../cloudfunctions/ai/index.js'))]
if _h52: bad += 1; print('  ✗ 这些地方还能区分「不存在」和「无权」：\n     ' + '\n     '.join(_h52[:20]))
else: ok('api、export、ai 没有 NOT_UNIT / NOT_YOURS，没有函数两句并存（白名单 ' + str(len(_E4_ALLOW)) + ' 个）')
# 口径审核员（C7E4E5 审）：tableGate 读单以后除了「无权限或不存在」不许别的 fail（岗位整体不能做的在读单之前回）
def _tg52(t):
    m = _re.search(r'async function tableGate\([\s\S]*?\n\}', _nocmt52(t))
    if not m: return ['找不到 tableGate']
    body = m.group(0); i = body.find('.doc(id).get()')
    if i < 0: return ['tableGate 里找不到读单那一行']
    other = [x for x in _re.findall(r'fail\(([^)]*)\)', body[i:]) if x.strip() != 'NOPE_MSG']
    return ['tableGate 读单之后还有别的回话：' + '、'.join(other[:3])] if other else []
_t52 = _tg52(_rd('../cloudfunctions/api/index.js'))
if _t52: bad += 1; print('  ✗ ' + _t52[0])
else: ok('tableGate 读单之后只回「无权限或不存在」')
_tb52 = _tg52("\nasync function tableGate(me, action, e) {\n  const c = await db.collection(X).doc(id).get();\n  if (x) return fail(NOPE_MSG);\n  return fail('你不在这条申请的会签名单里');\n}\n")
if _tb52: ok('反证：读单后还有「不在会签名单」的样本判据照红')
else: bad += 1; print('  ✗ tableGate 反证没红，判据失效')
_b52 = _e4_hits("\nasync function actQX(me, e) {\n  if (!d) return fail('单据不存在');\n  if (d.o !== me.o) return fail('无权查看这张单');\n}\nconst NOT_UNIT = 'x';\n")
if len(_b52) == 2: ok('反证：两句并存 + NOT_UNIT 的样本判据照红')
else: bad += 1; print('  ✗ 反证没红，判据失效：' + str(_b52))

# 【五十三】C7：STATE_HOOK 含 16 个补挂动作；api 不再写 currentRole（2026-09-24 C7E4E5 批 5-2；d240 3-4、4-3）
print('\n【五十三】C7 STATE_HOOK 含 16 个补挂动作；不再写 currentRole')
_C7_NEED = ['updateMyPlan', 'fillLockTrucks', 'savePlanTrucks', 'uploadWarehouseBill', 'waiveWb', 'unwaiveWb', 'settleSale', 'settleSaleBatch', 'settleItem',
            'unsettleOrder', 'markSaleInvoice', 'resealOrder', 'reviewRetake', 'fixCustZone', 'noteCustMismatch', 'relinkPlan']
def _c7_hits(t):
    hs = []
    m = _re.search(r'const STATE_HOOK\s*=\s*\{([\s\S]*?)\n\};', t)
    ks = _re.findall(r'^\s*([a-zA-Z]+)\s*:', m.group(1), _re.M) if m else []
    miss = [k for k in _C7_NEED if k not in ks]
    if not m: hs.append('找不到 STATE_HOOK')
    elif miss: hs.append('STATE_HOOK 还缺：' + '、'.join(miss))
    w = _re.findall(r'currentRole:\s*[\'"a-zA-Z_]', _nocmt52(t))
    if w: hs.append('还有 ' + str(len(w)) + ' 处写 currentRole')
    return hs
_h53 = _c7_hits(_rd('../cloudfunctions/api/index.js'))
if _h53: bad += 1; print('  ✗ ' + '；'.join(_h53))
else: ok('STATE_HOOK 16 个都在；api 没有写 currentRole 的地方')
_b53 = _c7_hits("const STATE_HOOK = {\n  submitPlan: [],\n};\nfunction f(){ db.update({ data: { currentRole: 'keeper' } }); }\n")
if len(_b53) == 2: ok('反证：缺钩子 + 写 currentRole 的样本判据照红')
else: bad += 1; print('  ✗ 反证没红，判据失效：' + str(_b53))

# 【五十四】闻喜库 wxtask.wxml 快照闸（2026-09-24 第 1-2 批 5-2）：闻喜库冻结，只许多出 D10 那一栏（客户存货任务的「异常说明」）；
#   去掉那一栏以后必须和快照 lab/_快照/wxtask-20260924.wxml 逐字一致。以后再有已批例外：改完页面、按例外把快照重生成一次（写明哪条例外）
#   重生成记录：2026-09-24 第 5 批 F6 2-12（审核批的例外「锁定行只文字」）——「上传凭证」按钮位置加一行 wx:elif 停用车锁定行（服务端给字），只多这一行
#   重生成记录：2026-09-24 第 8 批 D16（审核批的例外「只多认一个参数」）——任务卡 class 多一段 hl 命中时的 todofocus-wrap（不带码进入 hl 为空、渲染一样）
print('\n【五十四】闻喜库 wxtask.wxml 只许多 D10「异常说明」一栏')
_R54 = _re.compile(r'    <!-- 2026-09-24 第 1-2 批 D10（已批例外）[^\n]*\n    <view class="wt-grp" wx:if="\{\{cur\.isCs\}\}">\n[^\n]*\n    </view>\n')
# 2026-09-24 返修 3（审核 5a-3）：中间那行逐字锁死；位置锁在最后一个照片组（wx:for groups 那块）收尾之后；再锁 submit() 请求体字段集合
_L54 = '      <input class="wt-note" maxlength="60" cursor-spacing="120" placeholder="异常说明" placeholder-class="wt-actph" value="{{cur.note}}" bindinput="onNote" />\n'
_P54 = '        <view class="wt-add" data-k="{{g.key}}" bindtap="pick" aria-role="button" aria-label="添加照片">＋</view>\n      </view>\n    </view>\n'
def _wx54(w, snap):
    hs = []
    blk = _R54.findall(w)
    if len(blk) != 1: hs.append('D10 那一栏应正好 1 处（现在 ' + str(len(blk)) + ' 处）')
    else:
        if blk[0].split('\n', 2)[2] != _L54 + '    </view>\n': hs.append('D10 那一栏中间那行和批的不一样（只许一个「异常说明」输入框，逐字锁定）')
        if not w.replace(blk[0], '\0').split('\0')[0].endswith(_P54): hs.append('D10 那一栏不在最后一个照片组后面')
    if _R54.sub('', w) != snap: hs.append('去掉 D10 那一栏以后和快照不一致（闻喜库冻结，别的节点不许动）')
    return hs
_K54 = ['bill', 'head', 'id', 'note', 'pieces', 'stamp', 'tail', 'truck', 'weights']
def _body54(js):
    m = _re.search(r'  submit\(\) \{[\s\S]*?const body = \{([\s\S]*?)\n    \};\n([^\n]*)', js)
    if not m: return ['找不到 submit() 的请求体']
    ks = set(_re.findall(r'(?:^|[\s,{])([a-zA-Z_]+):', _re.sub(r'\([^()]*\)|\{[^{}]*\}', '', _re.sub(r'//[^\n]*', '', m.group(1)))))
    ks |= set(_re.findall(r'body\.([a-zA-Z_]+)\s*=', m.group(2)))
    return [] if sorted(ks) == _K54 else ['submit() 请求体字段变了：' + '、'.join(sorted(ks))]
_w54 = _rd('pages/wxtask/index.wxml'); _s54 = _rd('../lab/_快照/wxtask-20260924.wxml')
_h54 = _wx54(_w54, _s54)
if _h54: bad += 1; print('  ✗ ' + '；'.join(_h54))
else: ok('wxtask.wxml 只多 D10 一栏，其余和快照逐字一致')
_b54 = _wx54(_w54.replace('<text class="wt-out" bindtap="logout">退出登录</text>', '<text class="wt-out" bindtap="logout">退出</text>'), _s54)
if _b54: ok('反证：改一个别的节点，判据照红')
else: bad += 1; print('  ✗ 反证没红，判据失效')
_j54 = _rd('pages/wxtask/index.js'); _hb54 = _body54(_j54)
if _hb54: bad += 1; print('  ✗ ' + '；'.join(_hb54))
else: ok('wxtask submit() 请求体字段只是 ' + '、'.join(_K54))
if _wx54(_w54.replace('bindinput="onNote" />', 'bindinput="onNote" bindtap="pick" />'), _s54): ok('反证：D10 那一行塞个 bindtap，判据照红')
else: bad += 1; print('  ✗ 反证（塞 bindtap）没红，判据失效')
if _body54(_j54.replace('      id: cur.oid, truck: cur.truck,', '      id: cur.oid, truck: cur.truck, extra: 1,')): ok('反证：请求体多一个字段，判据照红')
else: bad += 1; print('  ✗ 反证（多字段）没红，判据失效')

# 【五十五】F12 业务单版本号（2026-09-24 第 1-2 批 5-1）：计划、出入库单、客户存货、申请四个集合的每个写点（update / add）都要带 rev——
#   字面量 data 第一项 rev: _.inc(1)（建单 rev: 1），变量 data 过 withRev(…) / newRev(…)。状态快照走 stCol(kind)，不在扫描范围。白名单带理由（审核认过才加）
print('\n【五十五】F12 业务单每个写点都带 rev')
_F12_ALLOW = {}
# 2026-09-25 审核 5f F6：export 生成客户存货通知单也是写点，一并扫（export 里集合名是字面量 'customer_stock_jobs' 等，也认；export 不给白名单）
def _rev_hits(t, allow=None):
    allow = _F12_ALLOW if allow is None else allow
    hs = []
    for m in _re.finditer(r'\.(update|add)\(\s*\{', t):
        back = t[max(0, m.start() - 400):m.start()]
        cm = list(_re.finditer(r'collection\(([A-Za-z_]+|\'[a-z_]+\')\)', back))
        if not cm or ';' in back[cm[-1].end():] or cm[-1].group(1) not in ('PLANS', 'ORDERS', 'CUST_STOCK_JOBS', 'REQUESTS', "'plans'", "'orders'", "'customer_stock_jobs'", "'requests'"): continue
        rest = t[m.end():m.end() + 700]
        rest = rest[_re.match(r'(?:\s*//[^\n]*\n|\s+)*', rest).end():]
        ln = t.count('\n', 0, m.start()) + 1
        if _re.match(r'data:\s*\{\s*rev:\s*(_\.inc\(1\)|1)\s*,', rest) or _re.match(r'data:\s*(withRev|newRev)\(', rest) or _re.match(r'data:\s*Object\.assign\(\{\s*rev:\s*_\.inc\(1\)\s*\}', rest): continue
        if ln in allow: continue
        hs.append(str(ln) + ' 行 ' + cm[-1].group(1) + '.' + m.group(1))
    return hs
_h55 = _rev_hits(_rd('../cloudfunctions/api/index.js')) + ['export ' + x for x in _rev_hits(_rd('../cloudfunctions/export/index.js'), [])]
if _h55: bad += 1; print('  ✗ 这些写点没带 rev：' + '、'.join(_h55[:10]))
else: ok('四类业务单的写点都带 rev（api 白名单 ' + str(len(_F12_ALLOW)) + ' 个；export 生成通知单也扫，不给白名单）')
_b55e = _rev_hits("x\n  await db.collection('customer_stock_jobs').doc(id).update({ data: data });\n  await db.collection('customer_stock_jobs').doc(id).update({ data: Object.assign({ rev: _.inc(1) }, data) });\n", [])
if len(_b55e) == 1: ok('反证：export 字面量集合名漏 rev 的样本判据照红')
else: bad += 1; print('  ✗ 反证没红，判据失效：' + str(_b55e))
_b55 = _rev_hits("x\n  await db.collection(ORDERS).doc(id).update({ data: { zone: 'A' } });\n  await db.collection(PLANS).doc(id).update({ data: withRev(u) });\n")
if len(_b55) == 1: ok('反证：漏一个写点的样本判据照红')
else: bad += 1; print('  ✗ 反证没红，判据失效：' + str(_b55))

# 【五十六】F10-4b / 3-9（第 3-4 批 5-1，审核定只认 salesOpenid）：「是我的」判定一份——api ownsSales 与 ai ownsSales 逐字一致，
#   ai 不许再有认 p._openid 的 ownsPlan 私货；api 里业务经理的归属判定不许手写「salesOpenid === 我」（只许在 ownsSales 函数体里）
print('\n【五十六】业务经理「是我的」只一份判定（api ownsSales = ai ownsSales）')
def _fn_body(t, name):
    i = t.find('function ' + name + '(')
    if i < 0: return ''
    j = t.find('{', i); d = 0
    for k in range(j, len(t)):
        if t[k] == '{': d += 1
        elif t[k] == '}':
            d -= 1
            if d == 0: return t[i:k + 1]
    return ''
_api56 = _rd('../cloudfunctions/api/index.js'); _ai56 = _rd('../cloudfunctions/ai/index.js')
_o1, _o2 = _fn_body(_api56, 'ownsSales'), _fn_body(_ai56, 'ownsSales')
def _hand56(t):
    body = _fn_body(t, 'ownsSales')
    t2 = t.replace(body, '') if body else t
    t2 = _re.sub(r'//[^\n]*', '', t2)
    return [str(t2.count('\n', 0, m.start()) + 1) for m in _re.finditer(r'salesOpenid[^\n;]{0,20}===\s*(String\()?me\._openid|salesOpenid[^\n;]{0,20}===\s*(String\()?me\.oldOpenid', t2)]
_h56 = _hand56(_api56)
if not _o1 or _o1 != _o2: bad += 1; print('  ✗ ai 的 ownsSales 和 api 的不一致（或缺）')
elif _re.search(r'function ownsPlan\s*\(', _ai56): bad += 1; print('  ✗ ai 里还有自己写的 ownsPlan')
elif _h56: bad += 1; print('  ✗ api 里手写了业务经理归属判定（改调 ownsSales）：' + '、'.join(_h56[:8]))
else: ok('api / ai 同一份 ownsSales，没有手写的归属判定')
if _hand56("function ownsSales(me, o) { return o.salesOpenid === me._openid; }\nif (p.salesOpenid === me._openid) x();\n") == ['2']: ok('反证：手写一处的样本判据照红')
else: bad += 1; print('  ✗ 反证没红，判据失效')

# 【五十七】C8 / D10 分开（第 3-4 批 5-2）：退回、标异常的说明校验（c8Note）不许用在闻喜库上传里——闻喜库的说明是选填（D10），合成一个函数就交不上了
print('\n【五十七】C8 必填说明和闻喜库 D10 选填说明不是同一个校验')
def _c8_hits(t):
    out = []
    for fn in ('actUploadWenxiBill', 'actUploadCustStockWenxi'):
        b = _fn_body(t, fn)
        if 'c8Note(' in b or 'c8Type(' in b: out.append(fn)
    return out
_h57 = _c8_hits(_api56)
if 'function c8Note(' not in _api56: bad += 1; print('  ✗ 找不到 c8Note')
elif _h57: bad += 1; print('  ✗ 闻喜库上传用了 C8 的必填校验：' + '、'.join(_h57))
else: ok('闻喜库上传不用 c8Note / c8Type')
if _c8_hits("function actUploadWenxiBill(me, e) { const n = c8Note(e.note); }\n") == ['actUploadWenxiBill']: ok('反证：上传里调 c8Note 的样本判据照红')
else: bad += 1; print('  ✗ 反证没红，判据失效')

# 【五十八】diff_cases 稳定 ID（第 3-4 批 5-3）：差异事项只许经 openDiff 写入，_id 由 diffIdOf 按「原单 + 车 + 规格 + 类型」算，不许随机数
print('\n【五十八】差异事项 _id 稳定（不许随机）')
def _diff_hits(t):
    out = []
    for m in _re.finditer(r'collection\(DIFF_CASES\)\.add\(', t):
        fnm = _re.findall(r'async function (\w+)\(', t[:m.start()])
        if not fnm or fnm[-1] != 'openDiff': out.append(str(t.count('\n', 0, m.start()) + 1) + ' 行（' + (fnm[-1] if fnm else '?') + '）')
    b = _fn_body(t, 'diffIdOf')
    if not b or _re.search(r'random|Date\.now|nid\(|Math\.', b) or 'createHash' not in b: out.append('diffIdOf 不是按内容算的摘要')
    return out
_h58 = _diff_hits(_api56)
if _h58: bad += 1; print('  ✗ ' + '；'.join(_h58))
else: ok('diff_cases 只在 openDiff 里 add，_id 是内容摘要')
if _diff_hits("function diffIdOf(a) { return 'cy_' + crypto.randomBytes(12).toString('hex'); }\nasync function openDiff() { await db.collection(DIFF_CASES).add({}); }\n"): ok('反证：随机 _id 的样本判据照红')
else: bad += 1; print('  ✗ 反证没红，判据失效')

# 【五十九】F6 通知单版本（第 5-8 批 5-1）：客户存货通知单文件（noticeFileID）每个写点同一行里都要写版本表 notices——
#   只覆盖单字段 = 第 1 版被悄悄换掉、版本号和核验码对不上（原来 export 每次生成都覆盖这一个字段）
print('\n【五十九】写 noticeFileID 的地方同时写 notices 版本表')
def _ntc_hits(files):
    out = []
    for f, t in files:
        for m in _re.finditer(r'(?<![.\w])noticeFileID\s*:', t):
            ln = t.count('\n', 0, m.start()) + 1
            line = t.split('\n')[ln - 1]
            if not _re.search(r'(?<![.\w])notices\s*:', line): out.append(f + ':' + str(ln))
    return out
_f59 = [(f, _rd(f)) for f in ['../cloudfunctions/export/index.js', '../cloudfunctions/api/index.js']]
_h59 = _ntc_hits(_f59)
if _h59: bad += 1; print('  ✗ 只写了 noticeFileID、没写 notices：' + '、'.join(_h59))
else: ok('noticeFileID 的写点都带 notices（' + str(sum(len(_re.findall(r'(?<![.\w])noticeFileID\s*:', t)) for _, t in _f59)) + ' 处）')
if _ntc_hits([('样本', "await db.collection('customer_stock_jobs').doc(id).update({ data: { noticeGenerated: true, noticeFileID: up.fileID } });")]): ok('反证：只覆盖单字段的样本判据照红')
else: bad += 1; print('  ✗ 反证没红，判据失效')

# 【六十】D1 客户不认批次（第 5-8 批 5-2）：客户的返回体——客户存货白名单 custGuestJob、差异事项客户视图 diffGuestView——不许出现批次、预分配字段；
#   批次类差异（换批次、批次超账面）要在 DIFF_INTERNAL 里（客户不看，件里带批次号）
print('\n【六十】客户返回体里没有批次')
def _batch_hits(t):
    out = []
    for fn in ['custGuestJob', 'diffGuestView']:
        b = _fn_body(t, fn)
        if not b: out.append(fn + ' 找不到'); continue
        if _re.search(r'\bbatch|\balloc', b): out.append(fn + ' 里出现批次 / 预分配')
    m = _re.search(r"const DIFF_INTERNAL = \[([^\]]*)\]", t)
    if not m or '换批次' not in m.group(1) or '批次超账面' not in m.group(1): out.append('DIFF_INTERNAL 没列全批次类差异')
    return out
_h60 = _batch_hits(_api56)
if _h60: bad += 1; print('  ✗ ' + '；'.join(_h60))
else: ok('custGuestJob、diffGuestView 不带批次；批次类差异客户不看')
if _batch_hits("function custGuestJob(j) { return { batch: j.batchAlloc }; }\nfunction diffGuestView(d) { return {}; }\nconst DIFF_INTERNAL = ['换批次', '批次超账面'];"): ok('反证：白名单带了批次的样本判据照红')
else: bad += 1; print('  ✗ 反证没红，判据失效')

# 【六十一】D16 扫码定位不泄露码存不存在（第 5-8 批 5-3）：qWenxiLocate 里每个 fail 只许回常量 LOCATE_NO，唯一例外是「码已失效」（自己的旧版码）
print('\n【六十一】qWenxiLocate 无权 / 乱码回同一个常量')
def _loc_hits(t):
    b = _fn_body(t, 'actQWenxiLocate')
    if not b: return ['actQWenxiLocate 找不到']
    return [m.group(0) for m in _re.finditer(r'fail\(([^)]*)\)', b) if m.group(1).strip() not in ('LOCATE_NO', "'码已失效'")]
_h61 = _loc_hits(_api56)
if _h61: bad += 1; print('  ✗ 回了别的话：' + '、'.join(_h61))
else: ok('qWenxiLocate 的拒绝只有 LOCATE_NO（和「码已失效」）')
if _loc_hits("async function actQWenxiLocate(me, e) { if (!me) return fail(LOCATE_NO); return fail('这个码不是你们的'); }"): ok('反证：多一句别的话的样本判据照红')
else: bad += 1; print('  ✗ 反证没红，判据失效')

# 【六十二】S3 稳定键写入后不改（同步线云端 6-3）：api 里 `lineId:` / `vehicleId:` 这样的写法只许出现在发键的 withKeys、改单保键的 keepLineIds 里，
#   外加批准订正新建单那一行（vehicleId: 'v' + sid()）——别处出现 = 有人在改已发出的键（Mac 端按 lineId 配对，一改就配错）
print('\n【六十二】lineId / vehicleId 只在发键处写')
def _key_hits(t):
    allow = [(_fn_body(t, n) or '') for n in ['withKeys', 'keepLineIds', 'carryLineIds']]   # carryLineIds：只把原单里已有的键接回来
    out = []
    for m in _re.finditer(r'(?<![.\w])(lineId|vehicleId)\s*:', t):
        if any(b and b in t and t.find(b) <= m.start() < t.find(b) + len(b) for b in allow): continue
        line = t[t.rfind('\n', 0, m.start()) + 1: t.find('\n', m.start())]
        if "vehicleId: 'v' + sid()" in line and 'withKeys({ items: cItems })' in line: continue
        out.append(str(t.count('\n', 0, m.start()) + 1) + ' 行')
    return out
_h62 = _key_hits(_rd('../cloudfunctions/api/index.js'))
if _h62: bad += 1; print('  ✗ 这些地方在写 lineId / vehicleId：' + '、'.join(_h62))
else: ok('lineId / vehicleId 只在 withKeys、keepLineIds（和订正建单那一行）里写')
if _key_hits("function withKeys(d) { d.vehicleId = 1; }\nfunction keepLineIds() {}\nasync function actX() { await x.update({ data: { lineId: 'l9' } }); }"): ok('反证：别处写 lineId 的样本判据照红')
else: bad += 1; print('  ✗ 反证没红，判据失效')

# 【六十三】S6 回款三层（同步线云端 6-2，规格-S3S4S6 §九）：每日导出的代码里（dailyExportMail 的 exportCore / index）不许写「已回款」——
#   有凭证只是必要条件；总表 R 列只由核实过的到账记录写，导出只给 payEvidence（已有付款凭证 / 待财务核对）
print('\n【六十三】每日导出不写「已回款」')
def _paid_hits(t):
    t2 = _re.sub(r'//[^\n]*', '', t)
    return [str(t2.count('\n', 0, m.start()) + 1) + ' 行' for m in _re.finditer('已回款', t2)]
_h63 = []
for _f in ['../cloudfunctions/dailyExportMail/exportCore.js', '../cloudfunctions/dailyExportMail/index.js']:
    _h63 += [_f.split('/')[-1] + ':' + h for h in _paid_hits(_rd(_f))]
if _h63: bad += 1; print('  ✗ 写了「已回款」：' + '、'.join(_h63))
else: ok('dailyExportMail 里没有一处写「已回款」（注释不算）')
if _paid_hits("rows.push(['已回款']);"): ok('反证：写了「已回款」的样本判据照红')
else: bad += 1; print('  ✗ 反证没红，判据失效')

# 【六十四】0.45 只许在正本（定价技术修正 28，Y11）：miniprogram/ 里除 utils/price.js 外不许出现 0.45 字面量（注释不算）——
#   资金成本 0.45 元/吨/天改一次要改全，散在各页就会漏；一律引 price.js 的 HOLD_RATE
print('\n【六十四】0.45 只在 utils/price.js')
def _strip_js_comments(t):
    t = _re.sub(r'/\*.*?\*/', lambda m: '\n' * m.group(0).count('\n'), t, flags=_re.S)
    return _re.sub(r'//[^\n]*', '', t)
def _h45(t):
    t2 = _strip_js_comments(t)
    return [str(t2.count('\n', 0, m.start()) + 1) for m in _re.finditer(r'(?<![\d.])0\.45(?!\d)', t2)]
_b64 = []
for _dp, _dn, _fn in os.walk('.'):
    if 'node_modules' in _dp or 'miniprogram_npm' in _dp: continue
    for _f in _fn:
        if not _f.endswith('.js'): continue
        _p = os.path.join(_dp, _f).replace('\\', '/')
        if _p.endswith('utils/price.js'): continue
        _b64 += [_p + ':' + h for h in _h45(_rd(_p))]
if _b64: bad += 1; print('  ✗ 正本外写死 0.45（改引 price.js 的 HOLD_RATE）：' + '、'.join(_b64[:10]))
else: ok('miniprogram 里 0.45 只在 utils/price.js（注释不算）')
if _h45('const HOLD = 0.45;') and not _h45('// 0.45×库龄'): ok('反证：写死 0.45 的样本照红、注释里的不红')
else: bad += 1; print('  ✗ 反证没按预期，判据失效')

# 【六十五】金额舍入不许再用 toFixed(2)（定价技术修正 29，Y03）：Number(x.toFixed(2)) 遇 1.005 这类浮点尾巴少一分；
#   一律用 price.js 的 r2（云函数用镜像的 r2；settle 没镜像用同公式的 money2）。只做显示的 x.toFixed(2)（拼进字符串）不管
print('\n【六十五】金额舍入不用 Number(x.toFixed(2))')
def _h29(t):
    t2 = _strip_js_comments(t); out = []
    for m in _re.finditer(r'(?<![\w.$])Number\(', t2):
        d = 0; j = m.end() - 1; k = -1
        for q in range(j, len(t2)):
            c = t2[q]
            if c == '(': d += 1
            elif c == ')':
                d -= 1
                if d == 0: k = q; break
            elif c == '\n': break
        if k > 0 and t2[j + 1:k].endswith('.toFixed(2)'): out.append(str(t2.count('\n', 0, m.start()) + 1))
    return out
_b65 = []
for _root in ['.', '../cloudfunctions']:
    for _dp, _dn, _fn in os.walk(_root):
        if 'node_modules' in _dp or 'miniprogram_npm' in _dp: continue
        for _f in _fn:
            if not _f.endswith('.js'): continue
            _p = os.path.join(_dp, _f).replace('\\', '/')
            _b65 += [_p + ':' + h for h in _h29(_rd(_p))]
if _b65: bad += 1; print('  ✗ 拿 toFixed(2) 当舍入（改用 r2）：' + '、'.join(_b65[:10]))
else: ok('小程序和云函数里没有 Number(x.toFixed(2)) 当舍入（显示用的不算）')
if _h29('const a = Number((w * p).toFixed(2));') and not _h29("t = a.toFixed(2) + ' 元';"): ok('反证：拿 toFixed(2) 舍入的样本照红、只做显示的不红')
else: bad += 1; print('  ✗ 反证没按预期，判据失效')

print('\n' + (f'✗ 共 {bad} 条要处理，改完再传。' if bad else '✓ 六十五项全过。'))
sys.exit(1 if bad else 0)
