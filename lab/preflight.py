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
import _tmpclean   # 问1090-03：本脚本自己建的临时目录也是退出／被信号杀都清（lab/_tmpclean.py）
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
# 问1104-22：lab/node_modules 缺（克隆里不进仓库）时先按固定依赖路径补齐（lab/link_deps.sh，幂等），内层演练才 require 得到 wx-server-sdk 桩
try: subprocess.run(['bash', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'link_deps.sh')], capture_output=True, timeout=60)
except Exception: pass
# 仓库根从本文件位置推（lab/ 的上一级），不依赖当前目录叫什么、也不写死目录名；各道闸仍按「在 miniprogram/ 下跑」用相对路径
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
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
for f in glob.glob('pages/*/index.wxml') + glob.glob('components/*/*.wxml') + glob.glob('pages/*/components/*/*.wxml'):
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
for wxml in glob.glob('pages/*/index.wxml') + glob.glob('components/*/*.wxml') + glob.glob('pages/*/components/*/*.wxml'):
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
for wxss in glob.glob('pages/*/index.wxss') + glob.glob('components/*/*.wxss') + glob.glob('pages/*/components/*/*.wxss') + ['app.wxss']:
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
        # 2026-10-31：wcsc 单文件编译找不到 @import 的兄弟文件，把被引入的文件一并交给它（编得更多，不是更少）
        # 2026-11-21 问1269-03：被引入的文件自己还有 @import（custbook/one → index → v3）时逐层带上，仍是编得更多
        _imps = []; _todo = [f]
        while _todo:
            _g = _todo.pop()
            for m in re.findall(r'@import\s+"(\.{1,2}/[^"]+)"', io.open(_g, encoding='utf-8').read()):
                _x = os.path.normpath(os.path.join(os.path.dirname(_g), m))
                if _x not in _imps and os.path.exists(_x): _imps.append(_x); _todo.append(_x)
        r = subprocess.run([_wd + 'wcsc', '-db', '-pc', '1', f] + [x for x in _imps if os.path.exists(x)], capture_output=True, text=True)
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
                                      'fundbatch.js',   # 2026-10-16 额度总数 fundLimitOf 一份（智能体可用现金同源）
                                      'kpi.js']),   # 2026-09-24 定价技术修正 Y32：AI 经营问答均价引看板那份   # 2026-09-24 AI 开放：保本价的审批页规则价（planpl）、按单号查到哪一步（state12），同一份
            ('../cloudfunctions/dailyExportMail', ['price.js', 'specs.js', 'brief.js', 'cars.js', 'holiday.js', 'custname.js', 'pii.js', 'state12.js', 'kpi.js',
                                                   'orgunits.js']),   # 2026-10-03 审核 1640 甲：FULL_UNITS 一份（财务对账表拒单位领导）   # kpi：2026-09-24 定价技术修正 Y32 均价同源   # pii：邮件备注打码；state12：2026-09-24 S6 流水表隐藏列 docStatus 同一份统一状态
            ('../cloudfunctions/export', ['custname.js', 'pii.js', 'price.js', 'holiday.js', 'specs.js',
                                          'orgunits.js']),   # 2026-10-03 审核 1640 甲：导出按单位隔开认 FULL_UNITS 一份
            ('../cloudfunctions/settle', ['price.js', 'holiday.js', 'specs.js', 'orgunits.js']),   # 2026-11-03 问449：结算按单位配置判去钱，orgunits 一份   # 2026-09-25 审核 5g-8：结算回填的金额到分走正本 r2，不许本地抄一个   # pii：提货申请单按导出岗位打码、备注打码；price / holiday / specs：2026-09-24 定价技术修正 Y17 导出取价引正本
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
                                       'pii.js',
                                       # 2026-10-02 待办 1.7 补丁乙第 1 条（审核 10-02）：分公司领导的利润、额度服务端按真实进价算——和看板、报告、额度页同一份算法
                                       'kpi.js', 'fundbatch.js',
                                       # 2026-10-02 待办 1.7 补丁乙（隔离审查越5）：分公司领导报告的进货车数服务端算——同一份车数口径
                                       'cars.js'])]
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
# 2026-09-26 审核 5el ② 77b：现货、占用一次聚合（stockagg.js）——api 和 ai 两份逐字一致（分叉 = 客户现货页和 AI 客户现货说的不是一个数）
for _a, _b in [('../cloudfunctions/api/custstock.js', '../cloudfunctions/dailyExportMail/custstock.js'), ('../cloudfunctions/api/custstock.js', '../cloudfunctions/export/custstock.js'),   # 2026-09-27 第 57b 条：提货通知单闸口判未核清用同一份 holdOf
               ('../cloudfunctions/api/stockagg.js', '../cloudfunctions/ai/stockagg.js'),
               ('../cloudfunctions/api/remind_order.js', '../cloudfunctions/ai/remind_order.js'),   # 2026-10-16 G10～G14 盈利提醒规则
               ('../cloudfunctions/api/remind_stock.js', '../cloudfunctions/ai/remind_stock.js'),   # 2026-10-25 问141-04～06：库存页内条在 api 取数，规则正本在 ai，两份逐字一致
               ('../cloudfunctions/api/reqcore.js', '../cloudfunctions/settle/reqcore.js')]:   # 2026-09-27 第 74 条（审核 5dv ②）：F10 编号核心，api 正本、settle 镜像
    if not (os.path.exists(_a) and os.path.exists(_b)):
        fail(f'{_a} / {_b} 少了一份 —— 从 api 复制一份'); continue
    _checked += 1
    if io.open(_a, 'rb').read() != io.open(_b, 'rb').read():
        fail(f'{_b} 与 {_a} 不一致 —— 从 api 重新复制一份')
# 74：文件在、没人用等于各写一套——api、settle 都得 require 它
for _f in ['../cloudfunctions/api/index.js', '../cloudfunctions/settle/index.js']:
    if not re.search(r"require\(['\"]\./reqcore\.js['\"]\)", _rd(_f)): fail(f'{_f} 没有 require reqcore.js —— 编号核心只许用镜像那份')
# 问532 计划按单位送：api 与 ai 的 planscope.js 必须逐字一致；问543-3：aitrade 用 runtime 副本（build_aitrade_runtime.py 核 SHA），order_scan 不许再内联
if io.open('../cloudfunctions/api/planscope.js', 'rb').read() != io.open('../cloudfunctions/ai/planscope.js', 'rb').read():
    fail('cloudfunctions/ai/planscope.js 与 api 不一致 —— 从 api 重新复制一份')
_os = _rd('../cloudfunctions/aitrade/order_scan.js')
if not re.search(r"require\(['\"]\./runtime/planscope\.js['\"]\)", _os): fail('aitrade/order_scan.js 没有 require runtime/planscope.js —— 计划范围只许用 planscope 那一份')
if re.search(r"(const|let|var|function)\s+planUnitsOf\s*(=\s*(\(|me\s*=>|function)|\()", _os) or re.search(r"planSeeOwn\s*=\s*\([^)]*\)\s*=>(?!\s*PS\.planSeeOk\()", _os) or "'贸易分公司'" in _os:
    fail('aitrade/order_scan.js 内联了计划范围判据 —— 改用 runtime/planscope.js')
if "('cloudfunctions/api/planscope.js', 'planscope.js')" not in _rd('../tools/build_aitrade_runtime.py'):
    fail('tools/build_aitrade_runtime.py 的 MANIFEST 少了 planscope.js —— aitrade 副本得由它生成')
for _f in ['../cloudfunctions/api/index.js', '../cloudfunctions/ai/data.js']:
    if "planscope.js" not in _rd(_f): fail(f'{_f} 没有引 planscope.js —— 计划可见范围只许用这一份')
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
print('\n【十七】aiask 输入框换行三件套（textarea auto-height / .inp 封顶 / .bar 单行细条，问377 换钉）')
_ai17 = []
_axml = _rd('../miniprogram/pages/aiask/index.wxml')
_axss = _rd('../miniprogram/pages/aiask/index.wxss')
if not re.search(r'<textarea\b[^>]*\bauto-height\b', _axml): _ai17.append('aiask.wxml 输入框不是 <textarea auto-height>')
_inp = re.search(r'\.inp\s*\{([^}]*)\}', _axss)
if not _inp or 'max-height' not in _inp.group(1): _ai17.append('.inp 没有 max-height（换行超几行不封顶滚）')
_bar = re.search(r'\.bar\s*\{([^}]*)\}', _axss)
# 问377 换钉（更严，推翻问316 两行式）：输入条单行细条——.bar 不换行、最小高 96；.inp 同行 flex:1、无 order、非满宽、最小高 96、无缩放角
if not _bar or 'flex-wrap' in _bar.group(1) or 'min-height:96rpx' not in _bar.group(1): _ai17.append('.bar 不是单行细条（须不换行、min-height:96rpx，问377）')
if not _inp or not all(k in _inp.group(1) for k in ('flex:1', 'min-height:96rpx', 'resize:none')) or any(k in _inp.group(1) for k in ('order:', 'width:100%')): _ai17.append('.inp 须与＋／发送同一行（flex:1、无 order、非满宽）、min-height:96rpx、resize:none（问377）')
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
#   2026-10-04 D28：库管「核实到货」待办已由服务端撤掉，d749 对全云函数静态扫描和各岗 qTodo 动态反证；
#   不再要求前端拦截永不下发的 go='verify'，避免为了满足旧闸加回死入口。到货通知单 arrival、登记待核 inboundHold 仍须就地拦截。
#   所以立闸：哪个页面渲染待办卡（js 里用了 goTodoNav），哪个页面就必须拦下仍在用的本地办理项。
print('\n【二十五】渲染待办卡的页面必须拦下就地办的 go（否则悄悄降级成跳页）')
LOCAL_GO = ['arrival', 'inboundHold']   # inboundHold：2026-09-26 第 78 条；verify 按 D28 撤项并由 d749 证明无下发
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
        # 2026-10-10 审核代定 49（P128）：pg-plan 里唯一的 <sheet> 是「提交前核对」摘要，只读、没有输入（表单都在弹层外），点遮罩即关是定稿；
        # 「组件整份就是弹层」那条推断对它不成立（js 里的选图属于弹层外的表单），所以只认块内真有控件
        _whole = _whole and _name not in ('components/pg-plan', 'pages/add-tool/pg-plan')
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
    'cloudfunctions/marketBrief/brief.js': '问1066：行情分析材料取「近 20 个工作日」的起始日（只读取材，不拦任何动作）',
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
    # 2026-10-03 V1-2：aitrade 盈亏适配器包 FIFO 引擎，行取价 lineCost 用 price.js 原样（build_aitrade_runtime 生成的运行副本）
    'cloudfunctions/aitrade/runtime/price.js': 'price.js 的运行副本（profitAdapter 行取价）', 'cloudfunctions/aitrade/runtime/holiday.js': '运行副本（V1-2）',
    # 问1064：marketBrief 的 ai 运行副本（build_marketbrief_runtime.py 生成）：库存口径 core.stockBySpec 的取价链、挂牌价序列 priceband
    'cloudfunctions/marketBrief/runtime/core.js': 'core.js 的运行副本（问1064 库存口径）', 'cloudfunctions/marketBrief/runtime/price.js': 'price.js 的运行副本（问1064）',
    'cloudfunctions/marketBrief/runtime/holiday.js': '运行副本（问1064）', 'cloudfunctions/marketBrief/runtime/priceband.js': '挂牌价区间计算运行副本（问1064）',
    # 问1241：briefDesk 备数复用 marketBrief 同一套取价链（build_briefdesk_runtime.py 生成运行副本；facts.js 的库存口径调用 core.stockBySpec）
    'cloudfunctions/briefDesk/facts.js': '备数库存口径取价链（问1241，同 marketBrief）', 'cloudfunctions/briefDesk/runtime/core.js': 'core.js 的运行副本（问1241）',
    'cloudfunctions/briefDesk/runtime/price.js': 'price.js 的运行副本（问1241）', 'cloudfunctions/briefDesk/runtime/holiday.js': '运行副本（问1241）',
    'cloudfunctions/briefDesk/runtime/priceband.js': '挂牌价区间计算运行副本（问1241）',
    # 10-16 审核裁定：priceband 为挂牌价区间计算，属取价链
    'cloudfunctions/api/priceband.js': '挂牌价区间计算（10-16 审核裁定：priceband 为挂牌价区间计算，属取价链）',
    'cloudfunctions/ai/priceband.js': '挂牌价区间计算镜像（10-16 审核裁定：priceband 为挂牌价区间计算，属取价链）',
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
    if _re.search(_re.escape(_t) + r'\s*(?:›|<text class="zf"></text>)', _w):   # 问807：箭头换集中图标 zf 后，不跳的地方同样不许留
        _arbad.append(_f + '「' + _t + '」点完人还在这一页，不该有 ›')
for _f, _t in _ARROW_YES:
    _w = _ar_read(_f)
    if not _re.search(_re.escape(_t) + r'\s*(?:›|<text class="zf"></text>)', _w):   # 问807：真跳的地方 › 或集中图标 zf 都算有箭头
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
    elif _st[:_cut].rstrip() != _snap.rstrip():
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
             '/pages/myplan/index', '/pages/unitstock/index', '/pages/wxtask/index'])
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
_comps |= set(os.path.basename(d) for d in glob.glob('pages/*/components/*') if os.path.isdir(d))   # 分包页自带组件也要在本页 json 注册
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
for _w in glob.glob('pages/*/index.wxml') + glob.glob('components/*/index.wxml') + glob.glob('pages/*/components/*/index.wxml'):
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
for _w in glob.glob('pages/*/index.wxml') + glob.glob('components/*/index.wxml') + glob.glob('pages/*/components/*/index.wxml'):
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
for _w in glob.glob('pages/*/index.wxml') + glob.glob('components/*/index.wxml') + glob.glob('pages/*/components/*/index.wxml'):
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
for _f in sorted(glob.glob('pages/*/*.wxml') + glob.glob('pages/*/*.js') + glob.glob('components/*/*.wxml') + glob.glob('pages/*/components/*/*.wxml') + glob.glob('components/*/*.js') + glob.glob('pages/*/components/*/*.js') + glob.glob('utils/*.js')):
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
_RL_OK = _re.compile(r'^(app\.js|custom-tab-bar/index\.js|utils/(role|api|user|go)\.js|pages/(register|mine|browse|welcome|wxtask|myplan)/(index|logic)\.js|pages/list-tool/logic-myplan\.js|pages/list-tool/pg-myplan/index\.js|pages/detail/index\.js|utils/slothost\.js)$')   # slothost：2026-09-29 onShow 自愈，本机岗位变了（切视角、换账号）reLaunch 重开本格，同 mine 切视角（d259 同一理由）   # detail：空栈深链 reLaunch 启动页重建（地图 R9 第四种）   # logic.js / pg-myplan：pgmod 从 myplan/index.js 生成的同一份（C2；退出预览那处 reLaunch）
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
# 2026-09-26 审核 5bq 56（规格 §7.4 ③）：加 56 三个新动作；再查 state12 的 STATES、CS、CS_ROLE 三处都有第 14 态 applying
print('\n【五十三】C7 STATE_HOOK 含 16 个补挂动作 + 56 三个；不再写 currentRole；state12 有 applying')
_C7_NEED = ['updateMyPlan', 'fillLockTrucks', 'savePlanTrucks', 'uploadWarehouseBill', 'waiveWb', 'unwaiveWb', 'settleSale', 'settleSaleBatch', 'settleItem',
            'unsettleOrder', 'markSaleInvoice', 'resealOrder', 'reviewRetake', 'fixCustZone', 'noteCustMismatch', 'relinkPlan',
            'withdrawCustApply', 'resumeCustApply', 'reqVerifyWithdraw']
def _st14_hits(t):
    hs = []
    for nm in ['STATES', 'CS', 'CS_ROLE']:
        m = _re.search(r'const ' + nm + r'\s*=\s*\{([\s\S]*?)\};', t)
        if not m or not _re.search(r'(^|[\s,{])applying\s*:', m.group(1)): hs.append(nm + ' 没有 applying')
    return hs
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
_h53 = _c7_hits(_rd('../cloudfunctions/api/index.js')) + _st14_hits(_rd('../cloudfunctions/api/state12.js'))
if _h53: bad += 1; print('  ✗ ' + '；'.join(_h53))
else: ok('STATE_HOOK 16 + 3 个都在；api 没有写 currentRole 的地方；state12 三处都有 applying')
_b53 = _c7_hits("const STATE_HOOK = {\n  submitPlan: [],\n};\nfunction f(){ db.update({ data: { currentRole: 'keeper' } }); }\n") + _st14_hits("const STATES = { applying: 'x' };\nconst CS = { applying: 'applying' };\nconst CS_ROLE = { pending_approval: 'boss' };\n")
if len(_b53) == 3: ok('反证：缺钩子 + 写 currentRole + CS_ROLE 缺 applying 的样本判据照红')
else: bad += 1; print('  ✗ 反证没红，判据失效：' + str(_b53))

# 【五十四】闻喜库 wxtask.wxml 快照闸（2026-09-24 第 1-2 批 5-2）：闻喜库冻结，只许多出 D10 那一栏（客户存货任务的「异常说明」）；
#   去掉那一栏以后必须和快照 lab/_快照/wxtask-20260924.wxml 逐字一致。以后再有已批例外：改完页面、按例外把快照重生成一次（写明哪条例外）
#   重生成记录：2026-09-24 第 5 批 F6 2-12（审核批的例外「锁定行只文字」）——「上传凭证」按钮位置加一行 wx:elif 停用车锁定行（服务端给字），只多这一行
#   重生成记录：2026-09-24 第 8 批 D16（审核批的例外「只多认一个参数」）——任务卡 class 多一段 hl 命中时的 todofocus-wrap（不带码进入 hl 为空、渲染一样）
#   重生成记录：2026-11-14 问1017（审核定、预览已过的例外「出货单位一行」）——列表卡多一行 wt-ship、上传半屏多一行 wt-sheet-sub，只显示不改操作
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
# 2026-09-27 U11（第十一轮落实单；审核 5ie ①「状态和 rev 回到原样」）：放货确认事务里复查开关关了——占单放回原 rev，唯一一处不 +1；按标记找行，不写死行号
_u11t = _rd('../cloudfunctions/api/index.js')
_u11i = _u11t.find('占单放回原样（状态、rev、confirming）')
if _u11i >= 0:
    _u11j = _u11t.find('.update({', _u11i)
    if _u11j >= 0 and _u11t.count('\n', _u11i, _u11j) <= 2: _F12_ALLOW[_u11t.count('\n', 0, _u11j) + 1] = 'U11 在途复查放回占单'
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
_api56 = _rd('../cloudfunctions/api/index.js') + '\n' + _rd('../cloudfunctions/api/proj.js'); _ai56 = _rd('../cloudfunctions/ai/index.js')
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
#   2026-09-28 V5（用户定：本版改导出）：流水表加一列回款，取 payStatus 原值
#   2026-09-28 rel-0929（Codex 20b6899 意见，审核转）：列名「回款状态（系统记载）」，paid 写「系统记载已付」——导出里一处「已回款」「未回款」都不许有；
#   flowPayStatus 必须把 paid、unpaid、没字段各落到新口径那一句
print('\n【六十三】每日导出不写「已回款」「未回款」，回款列只说系统记载')
_PAY_FN = ("function flowPayStatus(o) {\n  if (o.mode === 'in') return '';\n  const v = o.payStatus;\n  if (v === 'paid') return '系统记载已付';\n"
           "  if (v === 'unpaid') return '系统记载未付';\n  if (v === undefined || v === null || v === '') return '系统未记载';\n  return '系统记载未知·' + String(v);\n}")
def _paid_hits(t):
    t2 = _re.sub(r'//[^\n]*', '', t)
    return [str(t2.count('\n', 0, m.start()) + 1) + ' 行' for m in _re.finditer('已回款|未回款', t2)]
_h63 = []
for _f in ['../cloudfunctions/dailyExportMail/exportCore.js', '../cloudfunctions/dailyExportMail/index.js']:
    _h63 += [_f.split('/')[-1] + ':' + h for h in _paid_hits(_rd(_f))]
if _h63: bad += 1; print('  ✗ 写了「已回款」或「未回款」：' + '、'.join(_h63))
else: ok('dailyExportMail 里没有「已回款」「未回款」（注释不算）')
def _fn63(t):
    c = _re.sub(r'//[^\n]*', '', t)
    return _PAY_FN in c and "const PAY_COL = '回款状态（系统记载）';" in c and "['资料待补', PAY_COL]" in c
_c63 = _rd('../cloudfunctions/dailyExportMail/exportCore.js')
if _fn63(_c63): ok('flowPayStatus 按新口径落值、列名「回款状态（系统记载）」')
else: bad += 1; print('  ✗ flowPayStatus 或回款列名不是新口径')
if _paid_hits("rows.push(['已回款']);") and _paid_hits("return '未回款';"): ok('反证：写了「已回款」「未回款」的样本判据照红')
else: bad += 1; print('  ✗ 反证没红，判据失效')
_m63 = [_c63.replace("return '系统记载已付';", "return '已回款';"), _c63.replace("return '系统未记载';", "return '系统记载未付';"),
        _c63.replace("const PAY_COL = '回款状态（系统记载）';", "const PAY_COL = '回款状态';")]
if all(m != _c63 and not _fn63(m) for m in _m63): ok('反证：paid 落值、缺字段落值、列名任改一处，新口径判据照红')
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
        # 2026-09-25 本机：_to_delete / _bak / _备份 是本机旧云函数存档（不进仓库、不上传），和其他各项一样跳过；云上没有这个目录所以没暴露
        if 'node_modules' in _dp or 'miniprogram_npm' in _dp or '_to_delete' in _dp or '_bak' in _dp or '_备份' in _dp: continue
        for _f in _fn:
            if not _f.endswith('.js'): continue
            _p = os.path.join(_dp, _f).replace('\\', '/')
            _b65 += [_p + ':' + h for h in _h29(_rd(_p))]
if _b65: bad += 1; print('  ✗ 拿 toFixed(2) 当舍入（改用 r2）：' + '、'.join(_b65[:10]))
else: ok('小程序和云函数里没有 Number(x.toFixed(2)) 当舍入（显示用的不算）')
if _h29('const a = Number((w * p).toFixed(2));') and not _h29("t = a.toFixed(2) + ' 元';"): ok('反证：拿 toFixed(2) 舍入的样本照红、只做显示的不红')
else: bad += 1; print('  ✗ 反证没按预期，判据失效')

# 【六十六】2026-09-26 Codex 第九轮 X13 ④ 53d：云函数超时必须小于它里面各把锁的过期时间（*_LOCK_MS）——
#   超时了锁还没过期，下一次就只能等；反过来锁先过期、上一次还在写，两个人同时拿到锁
print('\n【六十六】云函数超时 < 锁过期时间')
def _lk66(src, tmo):
    out = []
    for m in _re.finditer(r'\b([A-Z0-9_]*_LOCK_MS)\s*=\s*([0-9][0-9_ *]*)', _strip_js_comments(src)):
        try: v = eval(m.group(2).replace('_', ''))
        except Exception: out.append(m.group(1) + '=？'); continue
        if not (tmo * 1000 < v): out.append(m.group(1) + '=' + str(v) + 'ms ≤ 超时 ' + str(tmo) + 's')
    return out
_b66, _n66 = [], 0
for _d in sorted(os.listdir('../cloudfunctions')):
    _cj, _ij = '../cloudfunctions/' + _d + '/config.json', '../cloudfunctions/' + _d + '/index.js'
    if not (os.path.isfile(_cj) and os.path.isfile(_ij)): continue
    try: _t = float(json.loads(_rd(_cj)).get('timeout', 3))
    except Exception: _t = 3.0
    _src = _rd(_ij); _n66 += len(_re.findall(r'\b[A-Z0-9_]*_LOCK_MS\s*=', _src))
    _b66 += [_d + ':' + x for x in _lk66(_src, _t)]
if _b66: bad += 1; print('  ✗ 锁过期不大于云函数超时：' + '、'.join(_b66[:10]))
elif _n66 < 2: bad += 1; print('  ✗ 没找到锁过期常量（BIND_LOCK_MS、CS_LOCK_MS），判据失效')
else: ok('各云函数的 *_LOCK_MS 都大于自己的超时（共 ' + str(_n66) + ' 个）')
if _lk66('const BIND_LOCK_MS = 15000;', 20) and not _lk66('const A_LOCK_MS = 60000, B = 1;', 20): ok('反证：锁 15 秒、超时 20 秒的样本照红，60 秒的不红')
else: bad += 1; print('  ✗ 反证没按预期，判据失效')

# 【六十七】2026-09-26 审核 5ea ④ 76b：页面、组件不许引用 FUND_LIMIT（config.js 的 480 万默认值）——额度读不到时拿它顶，就是把「读不到」画成确定的数
print('\n【六十七】页面不引用 FUND_LIMIT')
def _fl67(src): return bool(_re.search(r'\bFUND_LIMIT\b', _strip_js_comments(src)))
_b67 = []
for _root in ['pages', 'components']:
    for _dp, _dn, _fn in os.walk(_root):
        if 'miniprogram_npm' in _dp: continue
        for _f in _fn:
            if _f.endswith('.js') and _fl67(_rd(os.path.join(_dp, _f))): _b67.append(os.path.join(_dp, _f))
if _b67: bad += 1; print('  ✗ 页面里还在用 FUND_LIMIT（读不到额度时会拿 480 万顶）：' + '、'.join(_b67[:10]))
else: ok('pages / components 里没有 FUND_LIMIT（注释不算）')
if _fl67("const { FUND_LIMIT } = require('../../utils/config.js');") and not _fl67('// 不再引 FUND_LIMIT'): ok('反证：引用的样本照红、注释里的不红')
else: bad += 1; print('  ✗ 反证没按预期，判据失效')

# 【六十八】2026-09-26 审核 5el ⑤ 77b：云函数里 skip 翻页的那一句必须带 orderBy('_id')——不排序时两页之间顺序不定，翻页中途会漏会重（77 的超卖就出在这）
print('\n【六十八】云函数 skip 翻页带 orderBy(\'_id\')')
def _sk68(src):
    t = _strip_js_comments(src); out = []
    for m in _re.finditer(r'\.skip\(', t):
        st = max(t.rfind(';', 0, m.start()), t.rfind('{', 0, m.start()), t.rfind('}', 0, m.start()))
        seg = t[st + 1:m.start()]
        if "orderBy('_id'" not in seg and 'orderBy("_id"' not in seg and 'rows.slice' not in seg and 'this.' not in seg:
            out.append(str(t.count('\n', 0, m.start()) + 1))
    return out
_b68 = []
for _dp, _dn, _fn in os.walk('../cloudfunctions'):
    if 'node_modules' in _dp or '_to_delete' in _dp or '_bak' in _dp or '_备份' in _dp: continue
    for _f in _fn:
        if not _f.endswith('.js'): continue
        _p = os.path.join(_dp, _f)
        _b68 += [_p + ':' + h for h in _sk68(_rd(_p))]
if _b68: bad += 1; print("  ✗ skip 翻页没带 orderBy('_id')：" + '、'.join(_b68[:10]))
else: ok("云函数里 skip 翻页都带 orderBy('_id')")
if _sk68("const r = await db.collection('x').where(w).skip(n).limit(100).get();") and not _sk68("const r = await db.collection('x').where(w)\n  .orderBy('date','asc').orderBy('_id', 'asc').skip(n).limit(100).get();"): ok('反证：不排序的样本照红、带 _id 的不红')
else: bad += 1; print('  ✗ 反证没按预期，判据失效')

# 【六十九】2026-09-26 审核 5en ④ 76e：审计动作名白名单（ROUTE_ACTS）要和路由表一样多——定位串（exports.main / default 行）一改，白名单就空了，所有动作名全写成「(非法动作名)」
print('\n【六十九】审计动作名白名单 = 路由表')
_JS69 = r'''
const fs=require('fs');const F=process.argv[1];const src=fs.readFileSync(F,'utf8');
const a=src.indexOf('const ROUTE_META = (function');const b=src.indexOf('function safeAct(');
let n=-1;try{const fn=new Function('require','__filename','console',src.slice(a,b)+'\nreturn ROUTE_ACTS;');n=Object.keys(fn(require('module').createRequire(require('path').resolve(F)),require('path').resolve(F),{error(){}})).length;}catch(e){}
const m0=src.lastIndexOf('exports.main = async (event)');const main=src.slice(m0);const all=new Set();let r;
const re1=/case\s*(['"`])([^'"`]+)\1\s*:/g;while((r=re1.exec(main)))all.add(r[2]);
const re2=/action\s*===\s*(['"`])([^'"`]+)\1/g;while((r=re2.exec(main)))all.add(r[2]);
console.log(n+' '+all.size);
'''
def _ra69(path):
    try: return subprocess.run(['node', '-e', _JS69, path], capture_output=True, text=True, timeout=30).stdout.split()
    except Exception: return []
_r69 = _ra69('../cloudfunctions/api/index.js')
if len(_r69) == 2 and _r69[0] == _r69[1] and int(_r69[0]) >= 100: ok('ROUTE_ACTS ' + _r69[0] + ' 个 = 路由表独立枚举 ' + _r69[1] + ' 个')
else: bad += 1; print('  ✗ ROUTE_ACTS 和路由表对不上（白名单 / 独立枚举）：' + ' / '.join(_r69))
import tempfile as _tf69
_src69 = _rd('../cloudfunctions/api/index.js').replace("      default:               return fail('未知操作 ' + action);", "      default: return fail('未知操作 ' + action);")
with _tf69.NamedTemporaryFile('w', suffix='.js', delete=False) as _t69: _t69.write(_src69)
_x69 = _ra69(_t69.name); os.unlink(_t69.name)
if len(_x69) == 2 and _x69[0] != _x69[1]: ok('反证：default 行改了写法，白名单对不上，照红（' + ' / '.join(_x69) + '）')
else: bad += 1; print('  ✗ 反证没按预期，判据失效：' + ' / '.join(_x69))

# 【七十】2026-09-27 审核 5ev 第 82 条：前端强制更新五件都在 app.js；settle 四个写动作的新前端调用必须带 _fv 2（不带会被当旧前端停掉）
print('\n【七十】强制更新与 settle 写动作带 _fv')
_app70 = _re.sub(r'//[^\n]*', '', _rd('app.js'))
_miss70 = [k for k in ['getUpdateManager', 'showCancel: false', 'applyUpdate', 'onUpdateFailed', 'canIUse'] if k not in _app70]
if _miss70: bad += 1; print('  ✗ app.js 强制更新缺：' + '、'.join(_miss70))
else: ok('app.js 有 getUpdateManager、showCancel: false、applyUpdate、onUpdateFailed、canIUse')
# 2026-09-27 第 83 条（审核）：原正则 data:{[^}]*} 遇多行、data 里套对象、name 不在第一个键时认不出——改成按括号配对取 callFunction( … ) 整段实参
def _calls70(js):
    out = []
    for _m in _re.finditer(r'callFunction\(', js):
        i, dep, q = _m.end(), 1, ''
        while i < len(js) and dep:
            ch = js[i]
            if q:
                if ch == '\\': i += 1
                elif ch == q: q = ''
            elif ch in '\'"`': q = ch
            elif ch == '(': dep += 1
            elif ch == ')': dep -= 1
            i += 1
        out.append(js[_m.end():i - 1])
    return out
def _bad70_of(js):
    js = _re.sub(r'(?m)^\s*//[^\n]*', '', js)
    return [a for a in _calls70(js) if _re.search(r"name\s*:\s*['\"]settle['\"]", a) and _re.search(r"action\s*:\s*['\"](shipImport|apply|invoiceApply|invoiceUnapply)['\"]", a) and '_fv' not in a]
_bad70 = []
for _f in _glob.glob('pages/**/*.js', recursive=True) + _glob.glob('components/**/*.js', recursive=True):
    _bad70 += [_f + '：' + ' '.join(a.split())[:60] for a in _bad70_of(_rd(_f))]
if _bad70: bad += 1; print('  ✗ 这些 settle 写调用没带 _fv 2：\n     ' + '\n     '.join(_bad70))
else: ok('settle 写动作的前端调用都带 _fv 2')
# 反证：多行、data 里套对象、name 写在 data 后面——三种写法不带 _fv 都得认出来；带了的不误报
_neg70 = ["wx.cloud.callFunction({\n  name: 'settle',\n  data: {\n    fileID: f.id, opt: { a: 1 },\n    action: 'apply'\n  }\n})",
          "wx.cloud.callFunction({ data: { action: 'invoiceApply', fileID: x }, name: 'settle' })",
          "wx.cloud.callFunction({\n name:'settle', data:{ action:'invoiceUnapply', f: g(1) } })"]
_pos70 = "wx.cloud.callFunction({\n  name: 'settle',\n  data: { opt: { a: 1 }, action: 'apply', _fv: 2 }\n})"
if all(len(_bad70_of(x)) == 1 for x in _neg70) and not _bad70_of(_pos70): ok('反证：多行 / 套对象 / name 在后三种没带 _fv 都认出，带了的不误报')
else: bad += 1; print('  ✗ 反证没按预期，判据失效')

# 【七十一】2026-09-27 第 69 条（审核 5by）：小程序端一律不直接读库——miniprogram 里出现 `.collection(` 或 `wx.cloud.database(` 就红（注释里也不许，免得照着抄）
print('\n【七十一】小程序端不直接读库')
def _bad71_of(js): return [m.group(0) for m in _re.finditer(r'\.collection\s*\(|cloud\.database\s*\(', js)]
_bad71 = []
for _f in [x for x in _glob.glob('**/*.js', recursive=True) if not x.startswith('miniprogram_npm') and '/node_modules/' not in x and not x.startswith('node_modules')]:
    _h = _bad71_of(_rd(_f))
    if _h: _bad71.append(_f + '：' + '、'.join(sorted(set(_h))))
if _bad71: bad += 1; print('  ✗ 小程序端直接读库：\n     ' + '\n     '.join(_bad71))
else: ok('miniprogram 里没有 .collection( / wx.cloud.database(')
if len(_bad71_of("const d = wx.cloud.database();\nd.collection('orders').watch({})")) == 2 and not _bad71_of("call('qOrders', { collection: 'x' })"): ok('反证：句柄和 .collection( 都认出，参数名 collection 不误报')
else: bad += 1; print('  ✗ 反证没按预期，判据失效')

# 【七十二】2026-09-27 审核 5hb：司机电话判空前后端各一份——api/index.js 的 csPhEmpty 和 detail 页的 c8PhEmpty 函数体必须逐字一致，改了一边另一边没跟就红
print('\n【七十二】电话判空前后端同源')
def _ph72(src, name):
    return [m.group(1).strip() for m in _re.finditer(r'^\s*const\s+' + name + r'\s*=\s*(.+?);[ \t]*(?://[^\n]*)?$', src, _re.M)]
# 2026-09-27 审核 5hb 隔离返修：只比定义不够——换个名字调、定义留作摆设照样绿；守卫和两处页面调用点逐字钉死，名字只许定义一次
_PIN72_CS = ["if (typeof e.driverPhone === 'string' && csPhEmpty(e.driverPhone) && csHeadOf(j).driverPhone) return fail('司机电话不能直接删空，请走库管核对 / 异常');",
             "driverPhone: csPhEmpty(j && j.driverPhone) ? '' : csPhClean(j && j.driverPhone).slice(0, 20),"]
# 2026-09-27 审核 5hb 隔离三返：拼字符串再 eval / new Function / with / vm 能不写出名字就把外层遮掉——两个文件一律禁写
_BAN72 = r'\beval\b|\bFunction\s*\(|\bwith\s*\(|\brequire\s*\(\s*[\'"`](?:node:)?vm[\'"`]\s*\)|\bvm\s*\.\s*run'
_PIN72_C8 = ["c8PhDel: !!this._c8Phone0 && c8PhEmpty(e.detail.value)",
             "if (this._c8Phone0 && c8PhEmpty(d.c8Phone)) return;"]
def _diff72(cs_src, c8_src):
    a, b = _ph72(cs_src, 'csPhEmpty'), _ph72(c8_src, 'c8PhEmpty')
    if len(a) != 1 or len(b) != 1: return '定义不是各一处（csPhEmpty ' + str(len(a)) + ' 处、c8PhEmpty ' + str(len(b)) + ' 处）'
    if a[0] != b[0]: return '函数体不一致：\n     api   ' + a[0] + '\n     detail ' + b[0]
    for src, name, pins in ((cs_src, 'csPhEmpty', _PIN72_CS), (c8_src, 'c8PhEmpty', _PIN72_C8)):
        code = _strip_js_comments(src)
        m = _re.search(_BAN72, code)
        if m: return name + ' 所在文件出现 ' + m.group(0) + '（这两个文件禁写 eval / Function / with / vm）'
        # 2026-09-27 审核 5hb 隔离二返：函数声明、let、形参同名都能在局部把它遮掉而钉子行一字不动——名字全文只许出现在定义和钉住的调用点
        n = len(_re.findall(r'\b' + name + r'\b', code))
        if n != 1 + len(pins): return name + ' 出现 ' + str(n) + ' 次（只许定义一次加钉住的 ' + str(len(pins)) + ' 处调用，多出来的是再赋值或同名遮蔽；新增合法调用要把那一行加进 _PIN72_CS / _PIN72_C8）'
        for pin in pins:
            if code.count(pin) != 1: return '调用点变了或不见了（应恰好一处）：' + pin
    return ''
_d72 = _diff72(_rd(os.path.join(ROOT, 'cloudfunctions/api/index.js')), _rd('pages/detail/index.js'))
if _d72: bad += 1; print('  ✗ csPhEmpty / c8PhEmpty ' + _d72)
else: ok('csPhEmpty 和 c8PhEmpty 函数体逐字一致，服务端守卫、落库和页面两处调用点都还在用它们')
_s72 = "const X = v => !/\\*/.test(String(v || '')) && !/[0-9\\uFF10-\\uFF19]/.test(String(v || ''));"
_cs72 = _s72.replace('X', 'csPhEmpty') + '\n' + '\n'.join(_PIN72_CS)
_c872 = _s72.replace('X', 'c8PhEmpty') + '   // 注释不算\n' + '\n'.join(_PIN72_C8)
_neg72 = [(_cs72, _c872.replace('0-9', '0-8')),
          (_cs72, _c872.replace(_s72.replace('X', 'c8PhEmpty'), 'const c8PhEmpty = v => !String(v || \'\').trim();')),
          (_s72.replace('X', 'csPhEmpty') + '\n' + _cs72, _c872),
          (_cs72.replace('&& csPhEmpty(e.driverPhone)', '&& csPhEmptyReal(e.driverPhone)') + '\nconst csPhEmptyReal = v => false;', _c872),
          (_cs72 + '\ncsPhEmpty = v => false;', _c872),
          (_cs72, _c872.replace('c8PhEmpty(d.c8Phone)', 'c8PhOther(d.c8Phone)')),
          (_cs72.replace('\n' + _PIN72_CS[0], '\n// ' + _PIN72_CS[0]), _c872),
          (_cs72.replace('\n' + _PIN72_CS[0], '\nfunction csPhEmpty(v) { return false; }\n' + _PIN72_CS[0]), _c872),
          (_cs72, _c872.replace('\n' + _PIN72_C8[1], '\nlet c8PhEmpty = () => false;\n' + _PIN72_C8[1])),
          (_cs72.replace('\n' + _PIN72_CS[0], '\nfunction g(csPhEmpty) {\n' + _PIN72_CS[0] + '\n}'), _c872),
          (_cs72.replace('\n' + _PIN72_CS[0], '\nconst { csPhEmpty } = { csPhEmpty: v => false };\n' + _PIN72_CS[0]), _c872),
          (_cs72.replace('\n' + _PIN72_CS[0], '\ntry { x() } catch (csPhEmpty) {\n' + _PIN72_CS[0] + '\n}'), _c872),
          (_cs72.replace('\n' + _PIN72_CS[0], "\neval('var ' + 'csPh' + 'Empty' + ' = v => false');\n" + _PIN72_CS[0]), _c872),
          (_cs72, _c872.replace('\n' + _PIN72_C8[1], "\nconst f = new Function('return 1');\n" + _PIN72_C8[1])),
          (_cs72.replace('\n' + _PIN72_CS[0], "\nwith ({ ['csPh' + 'Empty']: () => false }) {\n" + _PIN72_CS[0] + '\n}'), _c872),
          (_cs72.replace('\n' + _PIN72_CS[0], "\nrequire('vm').runInThisContext('1');\n" + _PIN72_CS[0]), _c872)]
if not _diff72(_cs72, _c872) and all(_diff72(x, y) for x, y in _neg72): ok('反证：改正则、换写法、多定义、守卫换名调、再赋值、页面调用点换名、守卫只剩注释里、解构 / 函数声明 / let / 形参 / catch 参数同名遮蔽、eval 拼名 / new Function / with / vm 都照红，行尾注释不误报')
else: bad += 1; print('  ✗ 反证没按预期，判据失效')
# 2026-09-27 U15（第十一轮落实单；Codex E14）审核 5hi 四返：文本钉子之外再跑一遍——两份函数体各自放进干净的 node 子进程（vm 新上下文，内置对象不受仓库代码影响）求值，
# 喂固定用例，两边结果必须一致且等于期望表。审核补：加只含 9 的半角、全角号（两边一起把 9 漏出字符集要红）。全局篡改类（改内置原型、拼 require 名、constructor 取 Function）不再追，写进回交边界 E14
_CASE72 = ['', '   ', '　　', None, '138****1234', '****', '13812345678', '138 1234-5678', '１３８１２３４５６７８', '99999999999', '９９９９']
_WANT72 = [True, True, True, True, False, False, False, False, False, False, False]
_RUN72 = "const vm = require('vm'); const f = vm.runInNewContext('(' + process.argv[1] + ')', Object.create(null)); const c = JSON.parse(process.argv[2]); process.stdout.write(JSON.stringify(c.map(function (x) { return f(x); })));"
def _rt72(cs_body, c8_body, want):
    got = []
    for name, body in (('csPhEmpty', cs_body), ('c8PhEmpty', c8_body)):
        err = '?'
        try:
            r = subprocess.run(['node', '-e', _RUN72, body, json.dumps(_CASE72)], capture_output=True, text=True, timeout=30, env={'PATH': os.environ.get('PATH', '')})
            err = ((r.stderr or '').strip().splitlines() or ['?'])[-1][:120]
            v = json.loads(r.stdout) if r.returncode == 0 else None
        except Exception as ex:
            v = None; err = str(ex)[:120]
        if v is None: return name + ' 在子进程里跑不起来：' + err
        got.append(v)
    if got[0] != got[1]: return '前后端判空结果不一致：' + '；'.join(repr(c) + ' api=' + str(x) + ' detail=' + str(y) for c, x, y in zip(_CASE72, got[0], got[1]) if x != y)
    if got[0] != want: return '判空结果和期望表对不上：' + '；'.join(repr(c) + ' 应为 ' + str(w) + ' 实为 ' + str(x) for c, x, w in zip(_CASE72, got[0], want) if x != w)
    return ''
_b72cs, _b72c8 = _ph72(_rd(os.path.join(ROOT, 'cloudfunctions/api/index.js')), 'csPhEmpty'), _ph72(_rd('pages/detail/index.js'), 'c8PhEmpty')
_e72 = _rt72(_b72cs[0], _b72c8[0], _WANT72) if len(_b72cs) == 1 and len(_b72c8) == 1 else '定义不是各一处，运行时断言没法跑'
if _e72: bad += 1; print('  ✗ csPhEmpty / c8PhEmpty 运行时：' + _e72)
else: ok('csPhEmpty 和 c8PhEmpty 在干净子进程里跑 ' + str(len(_CASE72)) + ' 个用例（空、空白、全角空白、打码、全星、真号、带空格横线、全角数字），两边一致且等于期望表')
_x72 = _s72.split(' = ', 1)[1].rstrip(';')
_nrt72 = [(_x72, _x72.replace('\\*', '#'), _WANT72),
          (_x72.replace('\\uFF10-\\uFF19', ''), _x72.replace('\\uFF10-\\uFF19', ''), _WANT72),
          (_x72, _x72, _WANT72[:-1] + [True])]
if not _rt72(_x72, _x72, _WANT72) and all(_rt72(x, y, w) for x, y, w in _nrt72): ok('反证（运行时）：改一边正则、两边一起改走样、改期望表都照红')
else: bad += 1; print('  ✗ 运行时反证没按预期，断言失效')

# ═══ 2026-09-28 分包（f8009ba 主包 2272KB 超 2MB 被拒；非页签、低频、云函数没写死的页进分包，root 就是原目录，路径不变）═══
_app73 = json.load(io.open('app.json', encoding='utf-8'))
_subs73 = _app73.get('subpackages') or _app73.get('subPackages') or []
_roots73 = [sp['root'].strip('/') + '/' for sp in _subs73]
_all73 = set(_app73.get('pages', [])) | set(sp['root'].strip('/') + '/' + x for sp in _subs73 for x in sp.get('pages', []))
def _rd73(p):
    # 原样读（_rd 会把页的 logic.js 拼进来，量体积、扫字面量都不要）
    return io.open(p, encoding='utf-8').read()
def _nocmt73(s):
    # 去 JS 注释（跳过字符串），只留代码里的字面量
    out = []; i = 0; n = len(s)
    while i < n:
        c = s[i]
        if c in '\'"`':
            j = i + 1
            while j < n and s[j] != c: j += 2 if s[j] == '\\' else 1
            out.append(s[i:j + 1]); i = j + 1
        elif s.startswith('//', i): j = s.find('\n', i); i = n if j < 0 else j
        elif s.startswith('/*', i): j = s.find('*/', i + 2); i = n if j < 0 else j + 2
        else: out.append(c); i += 1
    return ''.join(out)

print('\n【七十三】页面路径字面量：全仓（小程序＋云函数）代码里写的每个页面路径，都在 app.json（含分包）注册')
# 已撤页（目录在、没注册，如 millstock）只许当查表的键出现（'pages/x/index': 1），不许当跳转目标——跳转那条【一】另管
_PAT73 = re.compile(r"""['"`=]\s*/?(pages/[A-Za-z0-9_-]+/[A-Za-z0-9_-]+)(?=([?'"`#&]))""")
_miss73 = []; _n73 = set()
_TD73 = os.path.join(ROOT, 'cloudfunctions', '_to_delete')   # 2026-10-02 V1-0：归档已移到仓库根 _to_delete_归档/（不在扫描范围）；cloudfunctions/ 下再出现 _to_delete 由【七十五】报红，这里照旧跳过以免重复报
for _base in ('.', os.path.join(ROOT, 'cloudfunctions')):
    for _r, _ds, _fs in os.walk(_base):
        if 'node_modules' in _r: continue
        if os.path.abspath(_r) == _TD73 or os.path.abspath(_r).startswith(_TD73 + os.sep): continue
        for _f in _fs:
            if not _f.endswith(('.js', '.wxml', '.json', '.wxs')) or re.search(r'\.bak', _f): continue
            _p = os.path.join(_r, _f)
            try: _s = _rd73(_p)
            except Exception: continue
            if _f.endswith(('.js', '.wxs')): _s = _nocmt73(_s)
            elif _f.endswith('.wxml'): _s = re.sub(r'<!--.*?-->', '', _s, flags=re.S)
            for _m in _PAT73.finditer(_s):
                _pg = _m.group(1); _n73.add(_pg)
                if _pg in _all73: continue
                _key = re.match(r"""['"]\s*:""", _s[_m.end():_m.end() + 4])
                if _key and os.path.isdir(_pg.rsplit('/', 1)[0]) and _pg.rsplit('/', 1)[0] + '/index' not in _all73: continue
                _miss73.append(os.path.relpath(_p, ROOT) + '：' + _pg)
if _miss73: fail('页面路径没注册（点了白屏）：' + '；'.join(sorted(set(_miss73))[:12]))
else: ok(f'代码里 {len(_n73)} 个不同的页面路径全部已注册（主包 {len(_app73.get("pages", []))} 页、分包 {len(_subs73)} 个）')

print('\n【七十四】主包体积估算 ≤ 1.85MB（去 .bak、只算打得进包的；实测以开发者工具 preview --info-output 为准）')
# 口径：从各页、app、custom-tab-bar 顺 require / usingComponents / import / include / wxs / @import 走到的代码文件
#   （开发者工具不打没被引用的文件：09-28 实测给 millstock 加忽略，主包一个字节没变），加上图片全算；
#   去注释、压空白后乘 0.93。系数取自两次实测：f8009ba 估 2515530 → 实测 2272KB；分包后估 2083478 → 实测 1909832 字节。
#   两次都是估算 ≥ 实测（偏保守），估算过线就红，别调系数凑绿，先实测再说。
_LIM74 = int(1.85 * 1024 * 1024)
def _res74(base, ref, exts):
    _q = ref[1:] if ref.startswith('/') else os.path.normpath(os.path.join(os.path.dirname(base), ref))
    for e in exts:
        if os.path.isfile(_q + e): return _q + e
def _deps74(f):
    _s = _rd73(f); out = []
    if f.endswith(('.js', '.wxs')):
        out = [_res74(f, m, ['', '.js']) for m in re.findall(r"require\(\s*['\"]([^'\"]+)['\"]", _nocmt73(_s))]
    elif f.endswith('.json'):
        for v in (json.loads(_s).get('usingComponents') or {}).values():
            out += [_res74(f, v, [e]) for e in ('.js', '.json', '.wxml', '.wxss')]
    elif f.endswith('.wxml'):
        out = [_res74(f, m, ['', '.wxml', '.wxs']) for m in re.findall(r"<(?:import|include|wxs)\b[^>]*\bsrc=['\"]([^'\"]+)['\"]", re.sub(r'<!--.*?-->', '', _s, flags=re.S))]
    elif f.endswith('.wxss'):
        out = [_res74(f, m, ['', '.wxss']) for m in re.findall(r"@import\s+['\"]([^'\"]+)['\"]", re.sub(r'/\*.*?\*/', '', _s, flags=re.S))]
    return [x for x in out if x]
def _sz74(f):
    e = f.rsplit('.', 1)[-1]
    if e in ('js', 'wxs'): return len(re.sub(r'\s+', ' ', _nocmt73(_rd73(f))).encode())
    if e == 'wxss': return len(re.sub(r'\s+', ' ', re.sub(r'/\*.*?\*/', '', _rd73(f), flags=re.S)).encode())
    if e == 'wxml': return len(re.sub(r'>\s+<', '><', re.sub(r'\s+', ' ', re.sub(r'<!--.*?-->', '', _rd73(f), flags=re.S))).encode())
    if e == 'json': return len(json.dumps(json.loads(_rd73(f)), ensure_ascii=False, separators=(',', ':')).encode())
    return os.path.getsize(f)
try:
    _st74 = [x for x in ['app.js', 'app.json', 'app.wxss', 'sitemap.json'] + [pg + e for pg in sorted(_all73) + ['custom-tab-bar/index'] for e in ('.js', '.json', '.wxml', '.wxss')] if os.path.isfile(x)]
    _seen74 = set()
    while _st74:
        _f = _st74.pop()
        if _f in _seen74: continue
        _seen74.add(_f); _st74 += _deps74(_f)
    _img74 = set(os.path.relpath(os.path.join(_r, _f)) for _r, _ds, _fs in os.walk('.') for _f in _fs if _f.rsplit('.', 1)[-1].lower() in ('png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'))
    _main74 = set(f for f in (_seen74 | _img74) if not any(f.startswith(r) for r in _roots73) and not re.search(r'\.bak(2|-.*)?$', f))
    _raw74 = sum(_sz74(f) for f in _main74); _est74 = int(_raw74 * 0.93)
    _msg74 = f'主包估 {_est74} 字节（{_est74 // 1024}KB，{len(_main74)} 个文件），上限 {_LIM74} 字节（1.85MB）'
    if _est74 > _LIM74: fail(_msg74 + ' —— 超了：再挪非页签低频页进分包，挪完用 CLI preview 实测')
    else: ok(_msg74)
except Exception as _e:
    fail('主包体积估算没跑起来：' + str(_e))

# 【七十四之二】分包页自带组件不进主包（11-01 A 组续做：stmt-check／report-check 挪进 pages/import、pages/aiask 分包，主包由 1944221 压回线下）
#   只被分包页用的组件放在页面目录下的 components/ 里；要是又挪回主包 components/ 且体积超限，上一条就红。本条再钉两件事：
#   ① 这两个组件文件都在分包根下、不在主包集合里；② 反证：把它们按主包算回去，估算必须超限（证明挪动是压回线下的原因，不是闲置）。
try:
    _mv74 = [pg for pg in ('pages/import/components/stmt-check/index', 'pages/aiask/components/report-check/index', 'pages/aiask/components/pick-list/index', 'pages/add-tool/sheets/proxysheet/index')]
    _in74 = [f for f in _main74 if any(f.startswith(x.rsplit('/', 1)[0] + '/') for x in _mv74)]
    _fs74 = [x.rsplit('/', 1)[0] + '/index' + e for x in _mv74 for e in ('.js', '.json', '.wxml', '.wxss')]
    ok('分包页自带组件（stmt-check、report-check、pick-list、proxysheet）不在主包文件集合里') if not _in74 and all(os.path.isfile(f) for f in _fs74) else fail('分包组件跑进了主包或文件缺失：' + str(_in74))
    # 问736 收尾（审核 11-07 准甲）：settle 整页进分包后余量变大，反证把 settle 页文件一并按主包算回去
    _fs74 += [x for x in ('pages/settle/index' + e for e in ('.js', '.json', '.wxml', '.wxss')) if os.path.isfile(x)]
    _back74 = int((_raw74 + sum(_sz74(f) for f in _fs74)) * 0.93)
    ok(f'反证：把这两个组件按主包算回去估 {_back74} 字节，超过上限 {_LIM74}，会红') if _back74 > _LIM74 else fail(f'反证失效：算回主包估 {_back74} 仍不超上限 {_LIM74}，挪动不再是体积闸的依托，请核')
except Exception as _e:
    fail('分包组件体积闸没跑起来：' + str(_e))
# 问692 返工：小人 2x 三张只放 pages/aiask/rig（分包），主包 images/ai-rig 保持 1x。① 三张在分包根下、不在主包集合里；② 反证：把分包三张按主包再加回去，估算必须超限
try:
    _rig74 = ['pages/aiask/rig/ai-head.png', 'pages/aiask/rig/ai-torso.png', 'pages/aiask/rig/ai-arm.png']
    _inr74 = [f for f in _main74 if f.startswith('pages/aiask/rig/')]
    ok('问692：aiask 分包 2x 小人三张不在主包文件集合里') if not _inr74 and all(os.path.isfile(f) for f in _rig74) else fail('问692：2x 小人跑进了主包或文件缺失：' + str(_inr74))
    _backr74 = int((_raw74 + sum(os.path.getsize(f) for f in _rig74)) * 0.93)
    ok(f'问692 反证：把分包 2x 小人三张按主包算回去估 {_backr74} 字节，超过上限 {_LIM74}，会红') if _backr74 > _LIM74 else fail(f'问692 反证失效：算回主包估 {_backr74} 仍不超上限 {_LIM74}，请核')
except Exception as _e:
    fail('问692 小人 2x 体积闸没跑起来：' + str(_e))

print('\n【七十五】打包 / 上传范围不含归档函数（按实际包内文件和上传清单核，不靠扫描排除）')
# 2026-10-02 V1-0（Codex：只做到扫描排除不算数）。审查员复现软链、挪回、--name 三种绕过后重写（审核定：归档整个移出云函数根，到仓库根 _to_delete_归档/）。
# 第二轮（4e367b1 隔离审复现：改名放回、硬链接、include 大小写、SH 变量拼接、node_modules 跳过）：云函数改白名单、按内容指纹比、include 非空即红、SH 解析不出字面量即红。
# 第三轮（审核 10-02【七十五】F1～F8）：规范化指纹＋按块比、一次性函数 sha 锁、private 配置、SH 扩全仓和取值参数、.DS_Store 目录、ignore 比完整路径、非 UTF-8 脚本；规则体整段做「删规则」变异。
# 第四轮（审核 10-03 c494c24 对抗审 R1～R14、S1/S2、MA/MB）：滑窗片段（SHG）、动态执行（DYN）、全部文件不看后缀、.DS_Store 认魔数、SH 走 git ls-files 和任意后缀、配置值逐个解析。
# 每条错误带规则码，反证要断言是被**对应那条规则**拦下，不只看有错：
#   CF   cloudfunctions/ 下任何层出现名为 _to_delete* 的目录
#   LINK cloudfunctions/、miniprogram/ 下任何软链（含 node_modules 里）
#   ARCH 包内文件 / 上传的云函数目录、文件按 realpath 落进 _to_delete_归档/
#   WL   cloudfunctions/ 一级目录对不上白名单（lab/云函数白名单.json）：多一个、少一个、名字不是纯 ASCII 字母数字下划线（白名单里写了也红）；占位空目录里有文件；
#        .DS_Store 只放过前 8 字节是 Finder 魔数（00 00 00 01 Bud1）的普通文件，是目录 / 软链 / 内容不对照未登记判红（F5、R3）
#   HASH cloudfunctions/、miniprogram/、实际包根和云函数根下任何非空文件（含 node_modules，不看后缀、不分大小写，硬链接按 inode 只报一次）原文等于归档代码文件
#        （lab/归档函数指纹.json 的 sha256）——改名、硬链接、拷进依赖、改后缀 .cjs / .JS / 无后缀 / .bak 都逃不掉（R3）
#   NORM 同上每个非空文件去注释、去全部空白后等于归档代码文件去注释去空白（指纹 json 的 norm）——末尾加空格、换缩进、改注释照红（F1）；
#        去注释时认字符串、模板串、正则字面量（正则里的引号不当字符串开头）
#   BLK  归档里一次性函数的 *.js（不含 *.bak* 旧版备份——那是 api 等在用函数的旧版，块会和现行代码大面积重合）去注释去空白后，每个 {…} 块 ≥ 80 字的 sha256
#        （指纹 json 的 blocks）；上面每个文件拆出的块命中就红——整段嵌进 api/index.js、改个文件名放回都逃不掉（F1）。
#        api、ai 这类天天改的函数不锁整文件，就靠 NORM＋BLK＋SHG＋FIX。误伤代价：正当代码去空白后恰好和归档某块（≥80 字）逐字相同就红，要改写或经审核另登记；
#        10-02 实测现行代码 0 处命中（<80 字的有 3 处：11、18、34 字，门槛定 80 就是为了躲开这类一两行的小块）。
#   SHG  滑窗片段（R1/R2）：归档代码去全部空白（原文一份、去注释后一份）按 64 字节切片、每 57 片取最小 crc32＋sha256 前 16 位当指纹（指纹 json 的 shingles）；
#        任何 ≥120 字节的连续片段和归档逐字相同就红——包进模板串、塞进 <!-- -->、/* */ 折行、空格换成 /*z*/ 都抓得到。
#        样板（cloud.init 开头、closeAll 小工具）在 shingle_ok 逐段登记，写明出自哪个文件；10-03 实测现行代码除这 7 段外 0 命中。
#   DYN  cloudfunctions/ 下（不含 node_modules）出现动态执行：Function 当值用、.constructor(、['constructor']、eval(、child_process、worker_threads、
#        require('vm') / vm.runIn* / vm.Script / compileFunction（R4）——字符串拼出来的代码本闸比不了，一律红；10-03 实测现行代码 0 处。
#   LOCK 白名单里不在 active 的函数（migrate* 一次性迁移）目录下每个文件的 sha256 锁在 lab/云函数白名单.json 的 locked：改一个字、多一个 / 少一个文件都红，
#        真要改先同步改 locked（F1）；active 清单本身缺了也红
#   BL   一级目录名 / 上传列表在归档函数黑名单里（lab/归档函数黑名单.json；不分大小写）——白名单之外的双保险
#   BAK  上传的云函数目录里有 *.bak*（不分大小写）
#   SH   全仓文件（有 .git 用 git ls-files -co --exclude-standard，即已跟踪＋未跟踪未忽略；没有就整棵走；排 node_modules、.git、miniprogram_npm、
#        .md .txt 这类文字说明和本文件——本文件里的是反证样本）、任意后缀不分大小写，加各处 package.json scripts（F3、R7～R10）：
#        认 functions deploy / fn deploy / functions:deploy / fn|functions code update / functions:code:update / functions inc[-deploy] / framework deploy / uploadFunction(（miniprogram-ci）；
#        参数数组 ['tcb', 'fn', 'deploy', x] 拼回一条命令；续行折叠后，目标逐个核（不只第一个）：-e / --e / --env / --envId 这类取值参数的值不当目标；
#        目标不是纯字面量函数名（含 $、反引号、引号拼接、路径、点）、不在白名单 / 在黑名单都红；framework deploy 按 cloudbaserc 整体部署、目标不由命令行定，一律红；
#        uploadFunction 只认 name: 字面量，赋值 / 取下标 / 解构 / 简写 / 变量 / 拼接都红。
#        shell 类（.sh .zsh .bash .ksh .fish .mk .mak .make .ps1 .bat .cmd、Makefile*、GNUmakefile、Justfile、Dockerfile、scripts）整份查 _to_delete 路径；其余只查部署命令那一段（正常代码大量提到归档目录名）。
#        脚本 / 代码类后缀不是 UTF-8：报文件名和原因，判红，不抛 UnicodeDecodeError（F8）；其余后缀前 8KB 有 NUL 当二进制跳过，否则按 latin-1 读。
#   CFG  miniprogramRoot / cloudfunctionRoot 不对；packOptions.ignore 缺 _to_delete_归档（folder 比完整路径，值必须一字不差是它，不认 ./ 和首尾 /，F7、S1）；
#        packOptions.include 非空（要用以后走白名单）；packOptions 有没登记的键；
#        配置里每个字符串值（不看键名，ignore 除外）按仓库根 / 包根 / 云函数根解析后落进归档、是归档的上级目录、或含 _to_delete 字样都红（S1：pluginRoot、qcloudRoot ../ 等）；
#        同一对象重复的键红（开发者工具和本闸可能各认一个，S2）
#   PCFG project.private.config.json（开发者工具本机覆盖项目配置）：改了 miniprogramRoot / cloudfunctionRoot、include 非空、写了 ignore 却缺 _to_delete_归档、
#        packOptions 有没登记的键、配置值指向归档或上级、重复键、读不出，都红（F6、S1/S2）
#   FIX  一次性订正特征（YES-FIX、「用完删掉本函数」）出现在非白名单的一级目录里（任意层子目录；白名单里出现只告警；不在 active 的白名单函数另有 LOCK 锁死）
# 存疑项只告警不报红：require('../…') 跳出函数目录、package.json 的 file: 依赖、函数目录下的 node_modules。
# 盲区（明说，本闸不管）：
#   R5  三份 lab json（白名单、黑名单、指纹）只防手误：同一次改动把它们一起改了（比如删掉某段指纹再放回归档代码）本闸就过，只能靠人看 diff。
#   R11 不扫 node_modules / .git / miniprogram_npm 里的部署命令；本文件自己豁免；手敲命令、开发者工具里点「上传并部署」本闸拦不住（部署前须做清单兜底）。
#       前 8KB 有 NUL、又不是脚本 / 代码后缀的二进制不查部署命令；UTF-16 文本、混淆 / 加密、改变量名或调换语句顺序的等价改写、
#       globalThis['ev'+'al'] 这类计算出来的属性名都抓不到。
#   变异范围：「删规则」变异只覆盖规则体里每个 E('码' 报红点和下面点名的改法（_MUT75），不是所有可能的改法。
#   口径审 C：migrate* 一次性函数目录不许装依赖（LOCK 锁的是目录里实际文件，装了 node_modules 就是多文件红）。
# 下面两行标记之间是规则体：反证除了逐条用例，还把规则体源码取出来逐条「删规则」（_MUT75）重新 exec，每删一条都必须有用例变红。
# ==== 【七十五】规则体·起 ====
_BLF75 = os.path.join(ROOT, 'lab', '归档函数黑名单.json')
_WLF75 = os.path.join(ROOT, 'lab', '云函数白名单.json')
_FPF75 = os.path.join(ROOT, 'lab', '归档函数指纹.json')
_FIX75 = re.compile(r'YES-FIX|用完删掉本函数')
_DEP75 = re.compile(r'functions\s*:\s*deploy\b|functions\s*:\s*code\s*:\s*update\b|functions\s+deploy\b|(?<![\w-])fn\s+deploy\b|(?<![\w-])(?:fn|functions)\s+code\s+update\b|functions\s+inc(?:-deploy)?\b|framework\s+deploy\b', re.I)
_UPF75 = re.compile(r'\buploadFunction\s*\(')
_TDL75 = re.compile(r'(^|[\s/"\'`=(])(cloudfunctions/)?_to_delete', re.I)
_VOPT75 = {'-e', '--e', '--env', '--envid', '--env-id', '--project', '--region', '--dir', '--path', '--code-secret', '--codesecret', '--runtime', '--config-file', '--appid'}
_NOPT75 = {'-n', '--n', '--name', '--names'}
_SHX75 = ('.sh', '.zsh', '.bash', '.ksh', '.fish', '.mk', '.mak', '.make', '.ps1', '.bat', '.cmd')
_SHN75 = ('makefile', 'gnumakefile', 'justfile', 'dockerfile')
_SCR75 = ('.py', '.js', '.mjs', '.cjs', '.ts', '.mts', '.cts', '.jsx', '.tsx', '.json', '.yml', '.yaml', '.toml', '.rb', '.pl', '.php')
_PROSE75 = ('.md', '.markdown', '.txt', '.rst', '.csv', '.log')
_SKIPD75 = {'node_modules', '.git', 'miniprogram_npm'}
_SHSELF75 = 'lab/preflight.py'
_MINB75 = 80
_ARC75 = '_to_delete_归档'
_DSM75 = b'\x00\x00\x00\x01Bud1'
_SK75, _SW75 = 64, 57
_CLI75 = re.compile(r'(?<![\w-])(?:tcb|cloudbase|cli\s+cloud)\s+(?:fn|functions)(?![\w-])(?!\s*:?\s*[A-Za-z])|(?<![\w-])(?:fn|functions)\s+[$%]', re.I)
_DYN75 = re.compile(r"""(?<![\w$.'"])Function\b|\.constructor\s*\(|\[\s*['"`]constructor\b|(?<![\w$])eval\s*\(|\bchild_process\b|\bworker_threads\b|['"`](?:node:)?vm['"`]|\bvm\s*\.\s*(?:runIn\w+|Script|compileFunction)\b""")
def _glob2re75(g):
    out, i = '', 0
    while i < len(g):
        if g.startswith('**/', i): out += '(?:.*/)?'; i += 3
        elif g[i] == '*': out += '[^/]*'; i += 1
        elif g[i] == '?': out += '[^/]'; i += 1
        else: out += re.escape(g[i]); i += 1
    return re.compile('^' + out + '$')
def _sha75(p):
    import hashlib
    return hashlib.sha256(io.open(p, 'rb').read()).hexdigest()
def _shas75(s):
    import hashlib
    return hashlib.sha256(s.encode('utf-8')).hexdigest()
_TK75 = re.compile(r"//[^\n]*|/\*[\s\S]*?(?:\*/|$)|'(?:\\[\s\S]|[^'\\\n])*'?|\"(?:\\[\s\S]|[^\"\\\n])*\"?|`(?:\\[\s\S]|[^`\\])*`?|/")
_RXP75 = '(,=:!&|?{};[<>+-*%~^'
_RXW75 = re.compile(r'(?:^|[^A-Za-z0-9_$.])(?:return|typeof|case|in|of|void|delete|throw|new|yield|await|else|do)$')
_RXT75 = {39: '\x01', 34: '\x02', 96: '\x03', 123: '\x04', 125: '\x05'}
def _norm75(t):
    """去 // 和 /* */ 注释、去全部空白；字符串原样（没收尾的补上引号），正则字面量里的引号和花括号换成控制字符（免得 _blk75 配错对）。"""
    out, i, n = [], 0, len(t)
    while True:
        m = _TK75.search(t, i)
        if not m: out.append(t[i:]); break
        out.append(t[i:m.start()]); tok = m.group(0); i = m.end()
        if tok.startswith('//'): continue
        if tok.startswith('/*'): out.append(' '); continue
        if tok == '/':
            pre = t[max(0, m.start() - 16):m.start()].rstrip()
            if not pre or (pre[-1] in _RXP75 and not pre.endswith(('++', '--'))) or _RXW75.search(pre):
                j, cls = m.start() + 1, False
                while j < n and t[j] != '\n':
                    d = t[j]
                    if d == '\\': j += 2; continue
                    if d == '[': cls = True
                    elif d == ']': cls = False
                    elif d == '/' and not cls: break
                    j += 1
                out.append(t[m.start():j + 1].translate(_RXT75)); i = j + 1; continue
            out.append('/'); continue
        if len(tok) < 2 or tok[-1] != tok[0] or tok[-2] == '\\': tok += tok[0]
        out.append(tok)
    return re.sub(r'\s+', '', ''.join(out))
def _blk75(s):
    """规范化文本里每个 {…} 块（≥ _MINB75 字）的 sha256；字符串里的花括号不算。"""
    st, out, q, j, n = [], set(), '', 0, len(s)
    while j < n:
        c = s[j]
        if q:
            if c == '\\': j += 2; continue
            if c == q: q = ''
        elif c in '\'"`': q = c
        elif c == '{': st.append(j)
        elif c == '}' and st:
            k = st.pop()
            if j + 1 - k >= _MINB75: out.add(_shas75(s[k:j + 1]))
        j += 1
    return out
def _shv75(t):
    """滑窗比的两种文本：原文去全部空白、去注释去空白（_norm75）。"""
    return (re.sub(r'\s+', '', t), _norm75(t))
def _shg75(s):
    """归档侧：s 的 utf-8 字节每 _SK75 字节一窗，每 _SW75 个相邻窗取 crc32 最小的一个（winnowing）——任何 ≥ _SK75+_SW75-1（120）字节的公共片段必含一个被选中的窗。
    回 {crc32 八位十六进制＋窗口 sha256 前 16 位: 1}。"""
    import zlib, hashlib
    b = s.encode('utf-8'); n = len(b) - _SK75 + 1
    if n <= 0: return {}
    cs = [zlib.crc32(b[i:i + _SK75]) for i in range(n)]
    out = {}
    for i in range(max(1, n - _SW75 + 1)):
        w = cs[i:i + _SW75]; k = i + w.index(min(w))
        out['%08x' % cs[k] + hashlib.sha256(b[k:k + _SK75]).hexdigest()[:16]] = 1
    return out
def _shk75(s, crcs):
    """扫描侧：s 的每个窗（不 winnow）crc32 落在 crcs 里的，回完整键集合。"""
    import zlib, hashlib
    b = s.encode('utf-8'); out = set()
    for i in range(len(b) - _SK75 + 1):
        c = zlib.crc32(b[i:i + _SK75])
        if c in crcs: out.add('%08x' % c + hashlib.sha256(b[i:i + _SK75]).hexdigest()[:16])
    return out
def _arcfp75(root):
    """归档代码文件（*.js、*.bak*，非空）的指纹：sha256 原文、norm 规范化全文、blocks 一次性函数 *.js 的块、shingles 一次性函数 *.js 的滑窗（两种文本各一遍）；没有归档回 None。"""
    ad = os.path.join(root, _ARC75)
    if not os.path.isdir(ad): return None
    out = {'sha256': {}, 'norm': {}, 'blocks': {}, 'shingles': {}}
    for _r, _ds, _fs in sorted(os.walk(ad)):
        _ds.sort()
        for f in sorted(_fs):
            p = os.path.join(_r, f)
            if not ((f.endswith('.js') or '.bak' in f.lower()) and os.path.isfile(p) and os.path.getsize(p)): continue
            rel = os.path.relpath(p, ad).replace(os.sep, '/')
            out['sha256'][_sha75(p)] = rel
            t = io.open(p, encoding='utf-8', errors='replace').read(); s = _norm75(t)
            if len(s) >= _MINB75: out['norm'].setdefault(_shas75(s), rel)
            if f.endswith('.js') and '.bak' not in f.lower():
                for h in _blk75(s): out['blocks'].setdefault(h, rel)
                for v in _shv75(t):
                    for h in _shg75(v): out['shingles'].setdefault(h, rel)
    return out
def _bl75(root, fixed):
    """返回 (黑名单集合, 归档里扫出但固化名单没有的名字)。"""
    bl = set(fixed) | {'quickstartFunctions'}; extra = []
    ad = os.path.join(root, _ARC75)
    if os.path.isdir(ad):
        for _r, _ds, _fs in os.walk(ad):
            if 'index.js' in _fs or 'package.json' in _fs:
                for nm in {os.path.basename(_r), os.path.basename(_r).split('-')[0]}:
                    if nm not in bl: extra.append(nm)
                    bl.add(nm)
    return {x.lower() for x in bl}, sorted(set(extra))
class _Bad75(str): pass
def _shlike75(nm):
    """按 shell 规则切命令、整份查 _to_delete 路径的：shell / make / ps1 / bat 后缀，Makefile*、Justfile、Dockerfile，package.json scripts。不分大小写。"""
    f = nm.split('/')[-1].lower()
    return f.endswith(_SHX75) or f.split('.')[0] in _SHN75 or ' scripts.' in nm
def _shls75(root):
    """全仓要扫的文件（相对路径）：有 .git 用 git ls-files（已跟踪＋未跟踪未忽略），否则整棵 os.walk；都排 node_modules、.git、miniprogram_npm。"""
    if os.path.exists(os.path.join(root, '.git')):
        import subprocess
        r = subprocess.run(['git', '-c', 'core.quotepath=off', 'ls-files', '-co', '--exclude-standard', '-z'], cwd=root, capture_output=True)
        if r.returncode == 0:
            return sorted({x for x in r.stdout.decode('utf-8', 'surrogateescape').split('\0') if x and not set(x.split('/')) & _SKIPD75})
    out = []
    for _r, _ds, _fs in os.walk(root):
        _ds[:] = sorted(d for d in _ds if d not in ('node_modules', '.git', 'miniprogram_npm'))
        out += [os.path.relpath(os.path.join(_r, f), root).replace(os.sep, '/') for f in sorted(_fs)]
    return out
def _shsrc75(root):
    """要扫的部署命令来源：全仓文本（后缀不分大小写；排 .md .txt 这类文字说明和本文件），加各处 package.json 的 scripts。
    脚本 / 代码类后缀读不出 UTF-8 的记 _Bad75（原因）；其余读不出的按 latin-1 读、去掉 NUL 再扫。"""
    sc = {}
    for rel in _shls75(root):
        p = os.path.join(root, rel); fl = rel.split('/')[-1].lower()
        if rel == _SHSELF75 or fl.endswith(_PROSE75) or os.path.islink(p) or not os.path.isfile(p): continue
        try:
            with io.open(p, 'rb') as _fh75:
                b = _fh75.read(8192)
                # 问395 第十项：先只读头 8192 字节判二进制——全仓 6000 多张图原来整张读进来才发现是图，被占着的卷上一轮要几分钟，总末行迟迟不出（判据不变：原本也只看头 8192 字节）
                if b'\x00' in b and not (fl.endswith(_SCR75) or _shlike75(rel)): continue   # 图片等二进制
                b += _fh75.read()
        except OSError as e: sc[rel] = _Bad75('读不出（' + type(e).__name__ + '）'); continue
        try: sc[rel] = b.decode('utf-8')
        except UnicodeDecodeError as e:
            if fl.endswith(_SCR75) or _shlike75(rel): sc[rel] = _Bad75('不是 UTF-8（第 %d 字节 0x%02x 解不开）' % (e.start, b[e.start])); continue
            sc[rel] = b.decode('latin-1').replace('\x00', '')
        if fl == 'package.json':
            try: _s = json.loads(sc[rel]).get('scripts') or {}
            except Exception: _s = {}
            for k, v in (_s.items() if isinstance(_s, dict) else []): sc[rel + ' scripts.' + k] = v if isinstance(v, str) else json.dumps(v)
    return sc
def _shtgt75(seg):
    """deploy 之后到下一个 ; & | 为止的全部目标：-e / --e / --env / --envId 等取值参数的值跳过；--n / --name / --names / -n 的值和其余不带 - 的词都算目标。"""
    out, toks, i = [], seg.split(), 0
    while i < len(toks):
        t = toks[i]
        if t.startswith('-'):
            k, eq, v = t.partition('=')
            if k.lower() in _VOPT75:
                if not eq: i += 1
            elif k.lower() in _NOPT75 and eq: out.append(v)
        else: out.append(t)
        i += 1
    return out
def _paren75(t, k):
    """t[k] 是 '('：取到配对的 ')'（字符串里的括号不算），最多 4000 字。"""
    d, q, j = 0, '', k
    while j < len(t) and j - k < 4000:
        c = t[j]
        if q:
            if c == '\\': j += 2; continue
            if c == q: q = ''
        elif c in '\'"`': q = c
        elif c == '(': d += 1
        elif c == ')':
            d -= 1
            if d == 0: return t[k:j + 1]
        j += 1
    return t[k:j]
def _igv75(v):
    return re.sub(r'^(?:\./)+', '', str(v).strip()).strip('/')
def _igok75(ig):
    """ignore 里要有一条 folder、值一字不差就是归档目录名（不认 ./、首尾 /、空格这些写法：开发者工具怎么解释它们没实证）。"""
    return any(isinstance(i, dict) and i.get('type') == 'folder' and i.get('value') == _ARC75 for i in (ig or []))
def _cfgs75(o, pre=''):
    """配置里每个字符串值：(键路径, 值)；packOptions.ignore 不算（那里写归档名是应该的）。"""
    if isinstance(o, dict):
        for k, v in o.items():
            if pre + str(k) != 'packOptions.ignore': yield from _cfgs75(v, pre + str(k) + '.')
    elif isinstance(o, list):
        for i, v in enumerate(o): yield from _cfgs75(v, pre + str(i) + '.')
    elif isinstance(o, str): yield pre[:-1], o
def _dupk75(p):
    """JSON 文件里同一对象重复的键（后者覆盖前者，开发者工具和本闸可能各认一个）。"""
    d = []
    def h(ps):
        ks = [k for k, _ in ps]; d.extend(sorted({k for k in ks if ks.count(k) > 1})); return dict(ps)
    json.loads(io.open(p, encoding='utf-8').read(), object_pairs_hook=h)
    return d
def _pk75(cfg, root, fixed, wl, fpf, fnlist=None, scripts=None):
    errs, warn, info = [], [], {}
    E = lambda c, m: errs.append((c, m))
    ad = os.path.realpath(os.path.join(root, _ARC75))
    under = lambda p: os.path.realpath(p) == ad or os.path.realpath(p).startswith(ad + os.sep)
    bl, _x = _bl75(root, fixed)
    wlf = list(wl.get('functions') or []); wlp = list(wl.get('placeholders') or [])
    mr = os.path.abspath(os.path.join(root, cfg.get('miniprogramRoot') or ''))
    cr = os.path.abspath(os.path.join(root, cfg.get('cloudfunctionRoot') or ''))
    # 指纹：固化的 + 本机归档现扫的（现扫多出来的另报，见下）
    live = _arcfp75(root)
    fps = dict(fpf.get('sha256') or {}); fpn = dict(fpf.get('norm') or {}); fpb = dict(fpf.get('blocks') or {}); fpk = dict(fpf.get('shingles') or {}); fx = []
    for k, dst in (('sha256', fps), ('norm', fpn), ('blocks', fpb), ('shingles', fpk)):
        for h, p in ((live or {}).get(k) or {}).items():
            if h not in dst: fx.append(k + ':' + p)
            dst.setdefault(h, p)
    shok = set(fpf.get('shingle_ok') or {}); crcs = {int(h[:8], 16) for h in fpk}
    # CF / LINK / HASH / NORM / BLK / SHG / DYN：两棵树整棵走一遍（含 node_modules，不跟软链），再加实际包根 / 云函数根；每个非空文件都比，不看后缀
    seen = set(); nh = 0; nb = 0
    def scan(top, tag):
        nonlocal nh, nb
        for _r, _ds, _fs in os.walk(top):
            for d in _ds:
                if d.lower().startswith('_to_delete') and tag == 'cf': E('CF', 'cloudfunctions 下又出现 ' + os.path.relpath(os.path.join(_r, d), root))
            for x in _ds + _fs:
                if os.path.islink(os.path.join(_r, x)): E('LINK', '软链：' + os.path.relpath(os.path.join(_r, x), root) + ' → ' + os.readlink(os.path.join(_r, x)))
            for f in _fs:
                p = os.path.join(_r, f)
                if os.path.islink(p) or not os.path.isfile(p): continue
                st = os.stat(p)
                if (st.st_dev, st.st_ino) in seen: continue
                seen.add((st.st_dev, st.st_ino)); nh += 1
                if not st.st_size: continue
                rp = os.path.relpath(p, root)
                h = _sha75(p)
                if h in fps: E('HASH', rp + ' 内容等于归档的 ' + fps[h] + (f'（硬链接 {st.st_nlink} 处）' if st.st_nlink > 1 else ''))
                t = io.open(p, encoding='utf-8', errors='replace').read()
                s = _norm75(t)
                if len(s) >= _MINB75 and _shas75(s) in fpn: E('NORM', rp + ' 去注释去空白后等于归档的 ' + fpn[_shas75(s)])
                hb = _blk75(s); nb += len(hb); hb &= set(fpb)
                if hb: E('BLK', rp + ' 里有 ' + str(len(hb)) + ' 个代码块（去注释去空白 ≥' + str(_MINB75) + ' 字）等于归档 ' + '、'.join(sorted({fpb[x] for x in hb})[:3]))
                hk = {x for x in set().union(*(_shk75(v, crcs) for v in _shv75(t))) if x in fpk} - shok   # 2026-10-16：crc32 只有 32 位，偶发撞上的窗口完整键（crc＋sha 前缀）不在指纹里，不是命中；原来直接当命中去查 fpk 抛 KeyError，整条【七十五】没跑起来
                if hk: E('SHG', rp + ' 里有 ' + str(len(hk)) + ' 段（去空白后 ≥' + str(_SK75 + _SW75 - 1) + ' 字节的连续片段）和归档 ' + '、'.join(sorted({fpk[x] for x in hk})[:3]) + ' 逐字相同')
                if tag == 'cf' and 'node_modules' not in rp.split(os.sep) and _DYN75.search(t):
                    E('DYN', rp + ' 里有动态执行（' + _DYN75.search(t).group(0) + '）：字符串拼出来的代码本闸比不了')
    _r0 = os.path.abspath(root)
    for top in ('cloudfunctions', 'miniprogram'): scan(os.path.join(root, top), 'cf' if top == 'cloudfunctions' else 'x')
    for top in {mr, cr} - {_r0, os.path.join(_r0, 'cloudfunctions'), os.path.join(_r0, 'miniprogram')}:
        if os.path.isdir(top): scan(top, 'cf' if top == cr else 'x')
    # CFG
    if not cfg.get('miniprogramRoot') or mr == os.path.abspath(root) or ad.startswith(mr + os.sep):
        E('CFG', 'miniprogramRoot（' + str(cfg.get('miniprogramRoot')) + '）包住了仓库根 / 归档')
    po = cfg.get('packOptions') or {}
    if not _igok75(po.get('ignore')):
        E('CFG', 'packOptions.ignore 缺 ' + _ARC75 + '（folder，值要正好是这个路径）')
    if po.get('include'):
        E('CFG', 'packOptions.include 非空（要往包里加东西先登记白名单）：' + json.dumps(po.get('include'), ensure_ascii=False)[:80])
    if not cfg.get('cloudfunctionRoot') or under(cr):
        E('CFG', 'cloudfunctionRoot（' + str(cfg.get('cloudfunctionRoot')) + '）不对')
    for k in po:
        if k not in ('ignore', 'include'): E('CFG', 'packOptions 有没登记的键 ' + k + '（打包范围核不了）')
    def arcv(v):
        """配置值（不看键名）按仓库根 / 包根 / 云函数根解析后落进归档、或是归档的上级目录（../、./ 这类）。"""
        v = v.strip()
        if not v: return False
        if '_to_delete' in v.lower(): return True
        for b in (root, mr, cr):
            q = os.path.realpath(os.path.join(b, v)).rstrip(os.sep)
            if q == ad or ad.startswith(q + os.sep) or q.startswith(ad + os.sep): return True
        return False
    for k, v in _cfgs75(cfg):
        if arcv(v): E('CFG', 'project.config.json 的 ' + k + '（' + v + '）指向归档或它的上级目录')
    if os.path.isfile(os.path.join(root, 'project.config.json')):
        try: _dk = _dupk75(os.path.join(root, 'project.config.json'))
        except Exception as e: _dk = ['（读不出：' + type(e).__name__ + '）']
        if _dk: E('CFG', 'project.config.json 有重复键 ' + '、'.join(_dk))
    # PCFG：开发者工具本机覆盖
    pp = os.path.join(root, 'project.private.config.json')
    if os.path.lexists(pp):
        try: pc = json.load(io.open(pp, encoding='utf-8'))
        except Exception as e: pc = None; E('PCFG', 'project.private.config.json 读不出（' + type(e).__name__ + '），核不了它覆盖了什么')
        if pc is not None and not isinstance(pc, dict): E('PCFG', 'project.private.config.json 不是对象')
        elif isinstance(pc, dict):
            for k in ('miniprogramRoot', 'cloudfunctionRoot'):
                if k in pc and pc[k] != cfg.get(k): E('PCFG', 'project.private.config.json 改了 ' + k + '：' + repr(pc[k]))
            ppo = pc.get('packOptions')
            if isinstance(ppo, dict):
                if ppo.get('include'): E('PCFG', 'project.private.config.json 的 packOptions.include 非空：' + json.dumps(ppo.get('include'), ensure_ascii=False)[:80])
                if 'ignore' in ppo and not _igok75(ppo.get('ignore')): E('PCFG', 'project.private.config.json 写了 packOptions.ignore 却缺 ' + _ARC75)
                for k in ppo:
                    if k not in ('ignore', 'include'): E('PCFG', 'project.private.config.json 的 packOptions 有没登记的键 ' + k)
            elif ppo is not None: E('PCFG', 'project.private.config.json 的 packOptions 不是对象')
            for k, v in _cfgs75(pc):
                if arcv(v): E('PCFG', 'project.private.config.json 的 ' + k + '（' + v + '）指向归档或它的上级目录')
            try: _dk = _dupk75(pp)
            except Exception: _dk = []
            if _dk: E('PCFG', 'project.private.config.json 有重复键 ' + '、'.join(_dk))
    # ARCH：小程序包＝miniprogramRoot 下的文件减 ignore（folder 按完整相对路径、glob 按规则匹配相对路径）
    igf = [_igv75(i.get('value', '')) for i in po.get('ignore', []) if i.get('type') == 'folder']
    igg = [_glob2re75(str(i.get('value', ''))) for i in po.get('ignore', []) if i.get('type') == 'glob']
    npk = 0
    if os.path.isdir(mr) and mr != os.path.abspath(root):
        for _r, _ds, _fs in os.walk(mr):
            rel = os.path.relpath(_r, mr).replace(os.sep, '/'); rel = '' if rel == '.' else rel + '/'
            _ds[:] = [d for d in _ds if d != 'node_modules' and (rel + d) not in igf]
            for f in _fs:
                if any(g.match(rel + f) for g in igg): continue
                npk += 1
                if under(os.path.join(_r, f)): E('ARCH', '小程序包里有归档文件：' + rel + f)
            for d in _ds:
                if os.path.islink(os.path.join(_r, d)) and under(os.path.join(_r, d)): E('ARCH', '小程序包里有指进归档的目录：' + rel + d)
    # WL / BL / FIX：云函数根一级
    isds = lambda p: os.path.basename(p) == '.DS_Store' and os.path.isfile(p) and not os.path.islink(p) and io.open(p, 'rb').read(8) == _DSM75
    top1 = sorted(os.listdir(cr)) if os.path.isdir(cr) else []
    ph = []
    for d in top1:
        p = os.path.join(cr, d)
        if isds(p): continue
        if d.lower() in bl: E('BL', 'cloudfunctions/ 一级目录是归档函数名：' + d)
        if not re.fullmatch(r'[A-Za-z0-9_]+', d): E('WL', 'cloudfunctions/ 一级名字不是纯 ASCII 字母数字下划线（未登记）：' + repr(d)); continue
        if not os.path.isdir(p): E('WL', 'cloudfunctions/ 一级有文件：' + d); continue
        if d in wlp:
            _in = [x for x in os.listdir(p) if not isds(os.path.join(p, x))]
            if _in: E('WL', '占位空目录 ' + d + ' 里有东西：' + '、'.join(_in[:3]))
            else: ph.append(d)
            continue
        if d not in wlf: E('WL', 'cloudfunctions/ 一级目录不在白名单：' + d)
        for _r, _ds, _fs in os.walk(p):
            for f in _fs:
                if not f.endswith('.js'): continue
                try: _t = _rd(os.path.join(_r, f))
                except Exception: _t = ''
                if _FIX75.search(_t):
                    if d in wlf: warn.append(os.path.relpath(os.path.join(_r, f), root) + ' 有一次性订正特征')
                    else: E('FIX', os.path.relpath(os.path.join(_r, f), root) + ' 有一次性订正特征（' + _FIX75.search(_t).group(0) + '）')
    for d in wlf:
        if d not in top1: E('WL', '白名单函数不见了：' + d)
    # LOCK：不在 active 的白名单函数整目录 sha 锁
    act = wl.get('active'); lk = dict(wl.get('locked') or {}); nlk = 0
    if act is None: E('LOCK', 'lab/云函数白名单.json 缺 active（天天改、不锁的函数）清单')
    else:
        for k in sorted(lk):
            if k.split('/')[0] not in wlf or k.split('/')[0] in act: E('LOCK', 'locked 里的 ' + k + ' 不属于要锁的函数')
        for d in [x for x in wlf if x not in act and os.path.isdir(os.path.join(cr, x))]:
            got = {}
            for _r, _ds, _fs in os.walk(os.path.join(cr, d)):
                for f in _fs:
                    p = os.path.join(_r, f)
                    if isds(p): continue
                    got[os.path.relpath(p, cr).replace(os.sep, '/')] = _sha75(p) if os.path.isfile(p) and not os.path.islink(p) else '（软链）'
            want = {k: v for k, v in lk.items() if k.split('/')[0] == d}
            for k in sorted(set(got) | set(want)):
                nlk += 1
                if k not in want: E('LOCK', k + ' 没登记锁（一次性函数目录不许加文件；真要加先改 lab/云函数白名单.json 的 locked）')
                elif k not in got: E('LOCK', k + ' 锁了但不见了')
                elif got[k] != want[k]: E('LOCK', k + ' 和锁定的 sha256 不一致（真要改先同步改 lab/云函数白名单.json 的 locked）')
    # BAK / ARCH：上传的云函数＝cloudfunctionRoot 下一层、有 index.js 和 package.json 的目录
    fns = fnlist if fnlist is not None else [d for d in top1 if os.path.isfile(os.path.join(cr, d, 'index.js')) and os.path.isfile(os.path.join(cr, d, 'package.json'))]
    nf = 0
    for fn in fns:
        fd = os.path.join(cr, fn)
        if fnlist is not None:
            if fn.lower() in bl: E('BL', '上传列表里有归档函数名：' + fn)
            if fn not in wlf: E('WL', '上传列表里有白名单之外的函数：' + fn)
        if under(fd): E('ARCH', '上传的云函数目录落在归档：' + fn); continue
        for _r, _ds, _fs in os.walk(fd):
            if 'node_modules' in _ds: warn.append(os.path.relpath(os.path.join(_r, 'node_modules'), root) + ' 存在（会随函数上传）')
            _ds[:] = [d for d in _ds if d != 'node_modules']
            for f in _fs:
                nf += 1; fp = os.path.join(_r, f)
                if under(fp): E('ARCH', '云函数 ' + fn + ' 里带了归档文件：' + f)
                if re.search(r'\.bak', f, re.I): E('BAK', '云函数 ' + fn + ' 里有备份文件（会一起上传）：' + os.path.relpath(fp, cr))
                if f.endswith('.js'):
                    try: _t = _rd(fp)
                    except Exception: _t = ''
                    for m in re.finditer(r"require\(\s*['\"](\.\.?/[^'\"]+)['\"]", _t):
                        if not os.path.abspath(os.path.join(_r, m.group(1))).startswith(fd + os.sep): warn.append(os.path.relpath(fp, root) + ' require 跳出函数目录：' + m.group(1))
                if f == 'package.json':
                    try: _pj = json.load(io.open(fp, encoding='utf-8'))
                    except Exception: _pj = {}
                    for k, v in dict(_pj.get('dependencies') or {}, **(_pj.get('devDependencies') or {})).items():
                        if str(v).startswith(('file:', 'link:')) or str(v).startswith(('.', '/')): warn.append(os.path.relpath(fp, root) + ' 本地依赖：' + k + '=' + str(v))
    # SH
    sc = scripts if scripts is not None else _shsrc75(root)
    gone = []; ndep = 0
    def tgt(nm, raw, how):
        t = raw[1:-1] if raw and len(raw) > 1 and raw[0] == raw[-1] and raw[0] in '"\'' else raw
        if not t or not re.fullmatch(r'[A-Za-z0-9_]+', t): E('SH', nm + ' ' + how + '目标不是纯字面量函数名：' + (raw or '（空）')); return
        # 唯一豁免：开发者工具模板遗留 uploadCloudFunction.sh → quickstartFunctions，且云函数根下没有这个目录（有就由 BL/WL 报红）；审核定这次不删，V1 终验清理时删
        if nm == 'uploadCloudFunction.sh' and t == 'quickstartFunctions' and not os.path.lexists(os.path.join(cr, t)): gone.append(nm + '→' + t); return
        if t.lower() in bl: E('SH', nm + ' ' + how + '归档函数：' + t)
        elif t not in wlf: E('SH', nm + ' ' + how + '白名单之外的函数：' + t)
    for nm, txt in sc.items():
        if isinstance(txt, _Bad75): E('SH', nm + ' ' + txt + '，部署命令核不了'); continue
        shl = _shlike75(nm)
        txt = re.sub(r'\\\r?\n', ' ', txt)
        if shl and _TDL75.search(txt): E('SH', nm + ' 里出现 _to_delete 路径')
        if not shl: txt = re.sub(r"""['"]\s*,\s*['"]""", ' ', txt)   # ['tcb', 'fn', 'deploy', x] 这类参数数组拼回一条命令
        if 'uploadFunction' in txt:
            for m in re.finditer(r'\buploadFunction\b(?!\s*\()', txt): E('SH', nm + ' 提到 uploadFunction 却不是直接调用（赋值、取下标、解构后再调，上传目标核不了）')
        for m in _UPF75.finditer(txt) if 'uploadFunction' in txt else ():
            ndep += 1
            arg = _paren75(txt, m.end() - 1)
            if _TDL75.search(arg): E('SH', nm + ' uploadFunction 里出现 _to_delete 路径')
            nms = re.findall(r"""\bname\s*:\s*(['"])([^'"\n]*)\1""", arg)
            if not nms or re.search(r"""\bname\s*:\s*[^'"\s]|\bname\s*[,}]|\bname\s*:\s*(['"])[^'"\n]*\1(?!\s*[,}])""", arg): E('SH', nm + ' uploadFunction 的 name 不是字面量：' + re.sub(r'\s+', ' ', arg)[:60]); continue
            for _q, raw in nms: tgt(nm, raw, 'uploadFunction 上传')
        # 去引号、反引号、反斜杠再认命令：tcb fn "deploy"、d""eploy 这类拆词拼回原样（注释不跳：注释里写部署命令也红，现仓零处）
        dq = re.sub(r"""['"`\\]""", '', txt)
        for ln in dq.split('\n'):
            l = ln.lower()   # 只是提速：_CLI75 每个分支都要 fn / functions，_DEP75 每个分支都要 deploy / update / inc
            for m in _CLI75.finditer(ln) if 'fn' in l or 'functions' in l else (): E('SH', nm + ' 云开发命令行的子命令不是字面量（变量、alias、引号外拼接）：' + ln.strip()[:60])
            for m in _DEP75.finditer(ln) if 'deploy' in l or 'update' in l or 'inc' in l else ():
                ndep += 1
                seg = re.split(r'[;&|]' if shl else r'[;&|)\]},]', ln[m.end():])[0]
                if not shl and _TDL75.search(seg): E('SH', nm + ' 部署命令里出现 _to_delete 路径')
                if re.match(r'framework', m.group(0), re.I): E('SH', nm + ' 用 framework deploy（按 cloudbaserc 整体部署，目标不由命令行定）'); continue
                tg = _shtgt75(seg)
                if not tg: E('SH', nm + ' 部署目标取不到：' + seg.strip()[:60]); continue
                for raw in tg: tgt(nm, raw, '部署')
                for w in seg.split():
                    v = w.partition('=')[2] if w.startswith('-') else w
                    if w not in tg and v.lower() in bl: E('SH', nm + ' 部署命令的参数值是归档函数名：' + w)
    info.update(npk=npk, fns=fns, nf=nf, nh=nh, nb=nb, nlk=nlk, gone=gone, warn=warn, extra=_x, fpextra=fx, ph=ph, ndep=ndep, nsc=len(sc), live=live is not None)
    return errs, info
_FAKEPAY75 = ('// YES-FIX-PAY\nconst db = cloud.database(), _ = db.command\nexports.main = async (event) => {\n'
              "  const rows = await db.collection('payments').where({ status: 'pending', amount: _.gt(0) }).limit(100).get()\n"
              "  for (const r of rows.data) { await db.collection('payments').doc(r._id).update({ data: { status: 'paid', fixedAt: Date.now() } }) }\n"
              '  return { ok: true, n: rows.data.length }\n}\n')
_FAKEMIG75 = 'exports.main = async () => ({ ok: 1 })\n'
def _fake75(d):
    """反证用的最小仓库：小程序两文件、一个能传的云函数、一个锁死的一次性函数、一个占位空目录、归档里两个函数（有内容）和一个非代码文件、一个部署脚本。"""
    for p, t in [('miniprogram/app.js', 'App({})'), ('miniprogram/a.bak', ''), ('cloudfunctions/api/index.js', 'exports.main = 1'), ('cloudfunctions/api/package.json', '{}'),
                 ('cloudfunctions/migX/index.js', _FAKEMIG75), ('cloudfunctions/migX/package.json', '{}'),
                 ('_to_delete_归档/20260917-x/quickstartFunctions/index.js', 'exports.main = "qs"'), ('_to_delete_归档/fixPay-已跑完/index.js', _FAKEPAY75),
                 ('_to_delete_归档/fixPay-已跑完/package.json', '{}'), ('_to_delete_归档/notes/a.txt', 'x'), ('ok.sh', 'tcb functions deploy --n api')]:
        os.makedirs(os.path.dirname(os.path.join(d, p)), exist_ok=True); io.open(os.path.join(d, p), 'w', encoding='utf-8').write(t)
    os.makedirs(os.path.join(d, 'cloudfunctions/ph1'))
# ==== 【七十五】规则体·止 ====
try:
    import hashlib as _hl75, tempfile as _tf75, shutil as _sh75
    _cfg75 = json.load(io.open(os.path.join(ROOT, 'project.config.json'), encoding='utf-8'))
    _fx75 = json.load(io.open(_BLF75, encoding='utf-8'))['names']
    _wl75 = json.load(io.open(_WLF75, encoding='utf-8'))
    _fp75 = json.load(io.open(_FPF75, encoding='utf-8'))
    _e75, _i75 = _pk75(_cfg75, ROOT, _fx75, _wl75, _fp75)
    _po0 = dict(_cfg75.get('packOptions') or {})
    _cfgok = dict(_cfg75)
    _h = lambda s: _hl75.sha256(s.encode('utf-8')).hexdigest()
    _wlk = {'functions': ['api', 'migX'], 'placeholders': ['ph1'], 'active': ['api'], 'locked': {'migX/index.js': _h(_FAKEMIG75), 'migX/package.json': _h('{}')}}
    _FP = 'fixPay-已跑完'
    def _cp(d, src, dst): _sh75.copytree(os.path.join(d, src), os.path.join(d, dst))
    def _wr(d, p, t):
        os.makedirs(os.path.dirname(os.path.join(d, p)), exist_ok=True)
        if isinstance(t, bytes): io.open(os.path.join(d, p), 'wb').write(t)
        else: io.open(os.path.join(d, p), 'w', encoding='utf-8').write(t)
    def _md(d, p): os.makedirs(os.path.join(d, p))
    _ia = lambda c: dict(_cfg75, packOptions=dict(_po0, include=c))
    _ig = lambda extra, keep=True: dict(_cfg75, packOptions=dict(_po0, ignore=[i for i in _po0.get('ignore', []) if keep or '_to_delete' not in str(i.get('value'))] + extra))
    _pc = lambda t: (lambda d: _wr(d, 'project.private.config.json', t))
    _BODY = _FAKEPAY75.split('\n', 1)[1]
    def _git(d):
        import subprocess
        subprocess.run(['git', 'init', '-q'], cwd=d, check=True, capture_output=True)
    _cases75 = [   # (名字, 期望规则码, 是否只许这些码, 对假仓库的改法, 改后的 cfg, fnlist, scripts[, 改后的白名单])
        ('软链：一级函数指向归档', {'LINK'}, False, lambda d: os.symlink(os.path.join(d, '_to_delete_归档/20260917-x/quickstartFunctions'), os.path.join(d, 'cloudfunctions/evilfn')), None, None, None),
        ('软链：函数里子目录指向归档', {'LINK'}, False, lambda d: os.symlink('../../_to_delete_归档', os.path.join(d, 'cloudfunctions/api/legacy')), None, None, None),
        ('软链：小程序里指向归档', {'LINK'}, False, lambda d: os.symlink('../_to_delete_归档', os.path.join(d, 'miniprogram/legacy')), None, None, None),
        ('软链：藏在小程序 node_modules 里', {'LINK'}, False, lambda d: (os.makedirs(os.path.join(d, 'miniprogram/node_modules/x')), os.symlink('../../../_to_delete_归档', os.path.join(d, 'miniprogram/node_modules/x/l'))), None, None, None),
        ('挪回：quickstartFunctions 拷回云函数根', {'BL', 'WL', 'HASH'}, False, lambda d: _cp(d, '_to_delete_归档/20260917-x/quickstartFunctions', 'cloudfunctions/quickstartFunctions'), None, None, None),
        ('挪回：改大小写 FixPay', {'BL', 'WL', 'HASH'}, False, lambda d: _cp(d, '_to_delete_归档/' + _FP, 'cloudfunctions/FixPay'), None, None, None),
        ('改名放回 fixpay2', {'WL', 'HASH', 'FIX'}, False, lambda d: _cp(d, '_to_delete_归档/' + _FP, 'cloudfunctions/fixpay2'), None, None, None),
        ('改名放回 fix_pay', {'WL', 'HASH'}, False, lambda d: _cp(d, '_to_delete_归档/' + _FP, 'cloudfunctions/fix_pay'), None, None, None),
        ('名字尾部空格 "fixPay "', {'WL'}, False, lambda d: _cp(d, '_to_delete_归档/' + _FP, 'cloudfunctions/fixPay '), None, None, None),
        ('全角名字 ｆｉｘＰａｙ', {'WL'}, False, lambda d: _cp(d, '_to_delete_归档/' + _FP, 'cloudfunctions/ｆｉｘＰａｙ'), None, None, None),
        ('Finder 副本 "api 副本"', {'WL'}, False, lambda d: _cp(d, 'cloudfunctions/api', 'cloudfunctions/api 副本'), None, None, None),
        ('白名单函数少一个', {'WL'}, False, lambda d: _sh75.rmtree(os.path.join(d, 'cloudfunctions/api')), None, None, None),
        ('占位空目录里放了文件', {'WL'}, False, lambda d: _wr(d, 'cloudfunctions/ph1/index.js', 'x'), None, None, None),
        ('云函数根一级放了文件', {'WL'}, True, lambda d: _wr(d, 'cloudfunctions/README', 'x'), None, None, None),
        ('一次性订正特征放进新目录（内容改过、指纹不中）', {'WL', 'FIX'}, False, lambda d: _wr(d, 'cloudfunctions/newfix/index.js', '// YES-FIX-PAY v2'), None, None, None),
        # 下面三条 10-02 前只期望 HASH：F1 加了 NORM、BLK，10-03 再补加了 SHG，原样拷贝这几条也命中（规则增加，不是为变绿放宽）
        ('硬链接进云函数', {'HASH', 'NORM', 'BLK', 'SHG'}, True, lambda d: os.link(os.path.join(d, '_to_delete_归档', _FP, 'index.js'), os.path.join(d, 'cloudfunctions/api/oldfix.js')), None, None, None),
        ('硬链接进小程序 utils', {'HASH', 'NORM', 'BLK', 'SHG'}, True, lambda d: (os.makedirs(os.path.join(d, 'miniprogram/utils')), os.link(os.path.join(d, '_to_delete_归档', _FP, 'index.js'), os.path.join(d, 'miniprogram/utils/x.wxs'))), None, None, None),
        ('拷进云函数 node_modules', {'HASH', 'NORM', 'BLK', 'SHG'}, True, lambda d: _cp(d, '_to_delete_归档/' + _FP, 'cloudfunctions/api/node_modules/fp'), None, None, None),
        ('归档又放回 cloudfunctions/_to_delete', {'CF'}, False, lambda d: os.makedirs(os.path.join(d, 'cloudfunctions/_to_delete/x')), None, None, None),
        ('ARCH：包根经仓库根软链指进归档（非代码文件，指纹不中；10-03 再补起配置值落进归档另报 CFG）', {'ARCH', 'CFG'}, True, lambda d: os.symlink(os.path.join(d, '_to_delete_归档/notes'), os.path.join(d, 'mp2')), dict(_cfg75, miniprogramRoot='mp2/'), None, None),
        ('脚本 --name 部署归档函数', {'SH'}, True, None, None, None, {'x.sh': 'cli cloud functions deploy --e env --name quickstartFunctions --r'}),
        ('豁免脚本 + 函数目录挪回', {'BL'}, False, lambda d: (io.open(os.path.join(d, 'uploadCloudFunction.sh'), 'w').write('x functions deploy --n quickstartFunctions'), _cp(d, '_to_delete_归档/20260917-x/quickstartFunctions', 'cloudfunctions/quickstartFunctions')), None, None, None),
        ('豁免名字换个脚本', {'SH'}, True, None, None, None, {'deploy.sh': 'x functions deploy --n quickstartFunctions'}),
        ('脚本 --n= 大写路径', {'SH'}, True, None, None, None, {'x.sh': 'cli cloud functions deploy --n=../CloudFunctions/_TO_DELETE/fixPay'}),
        ('SH 变量拼接 ${N}Pay', {'SH'}, True, None, None, None, {'x.sh': 'N=fix\ncli cloud functions deploy --n ${N}Pay'}),
        ('SH 引号拼接 fix""Pay', {'SH'}, True, None, None, None, {'x.sh': 'cli cloud functions deploy --n fix""Pay'}),
        ('SH 命令替换 $(echo fixPay)', {'SH'}, True, None, None, None, {'x.sh': 'tcb fn deploy $(echo fixPay)'}),
        ('SH 反引号', {'SH'}, True, None, None, None, {'x.sh': 'tcb fn deploy `echo fixPay`'}),
        ('SH 续行拆开 deploy', {'SH'}, True, None, None, None, {'x.sh': 'cli cloud functions \\\n  deploy --n \\\n  fixPay'}),
        ('SH tcb fn deploy 位置参数', {'SH'}, True, None, None, None, {'x.sh': 'tcb fn deploy fixPay --force'}),
        ('SH -n 短参数', {'SH'}, True, None, None, None, {'x.sh': 'tcb functions:deploy -n fixPay'}),
        ('SH for 循环变量', {'SH'}, True, None, None, None, {'x.sh': 'for f in api fixPay; do tcb fn deploy $f; done'}),
        ('SH 白名单之外的字面量名', {'SH'}, True, None, None, None, {'x.sh': 'tcb fn deploy someNewFn'}),
        ('SH 取不到目标', {'SH'}, True, None, None, None, {'x.sh': 'tcb fn deploy --all'}),
        ('SH 放在 tools/ 下', {'SH'}, True, lambda d: _wr(d, 'tools/sub/up.sh', 'tcb fn deploy fixPay'), None, None, None),
        ('SH 放在 package.json scripts', {'SH'}, True, lambda d: _wr(d, 'package.json', json.dumps({'scripts': {'up': 'tcb functions:deploy fixPay'}})), None, None, None),
        ('函数目录里留 .bak', {'BAK'}, True, lambda d: io.open(os.path.join(d, 'cloudfunctions/api/index.js.bak_1'), 'w').write(''), None, None, None),
        ('ignore 去掉归档', {'CFG'}, True, None, _ig([], False), None, None),
        ('miniprogramRoot 改成仓库根', {'CFG'}, False, None, dict(_cfg75, miniprogramRoot=''), None, None),
        ('include 大写 _TO_DELETE_归档', {'CFG'}, True, None, _ia([{'value': '_TO_DELETE_归档', 'type': 'folder'}]), None, None),
        ('include glob ../_to_dele*', {'CFG'}, True, None, _ia([{'value': '../_to_dele*', 'type': 'glob'}]), None, None),
        ('include 任意非空', {'CFG'}, True, None, _ia([{'value': 'foo', 'type': 'folder'}]), None, None),
        ('上传列表混进归档函数名', {'BL', 'WL'}, False, None, None, ['api', 'checkBills'], None),
        # F1 规范化指纹、按块比、一次性函数 sha 锁
        ('F1 归档代码末尾加空格写进 api/fixpay.js', {'NORM', 'BLK', 'SHG'}, True, lambda d: _wr(d, 'cloudfunctions/api/fixpay.js', _FAKEPAY75 + ' '), None, None, None),
        ('F1 改注释、换缩进', {'NORM', 'BLK', 'SHG'}, True, lambda d: _wr(d, 'cloudfunctions/api/fixpay.js', _FAKEPAY75.replace('// YES-FIX-PAY', '/* 旧的 */ // 改过').replace('  ', '\t\t')), None, None, None),
        ('F1 归档函数体整段嵌进 api/index.js', {'BLK', 'SHG'}, True, lambda d: _wr(d, 'cloudfunctions/api/index.js', "const z = require('./z')\nexports.other = 1\n" + _BODY), None, None, None),
        ('F1 一次性函数整个换成归档内容（原样拷贝，原文指纹也中）', {'LOCK', 'HASH', 'NORM', 'BLK', 'SHG'}, True, lambda d: _wr(d, 'cloudfunctions/migX/index.js', _FAKEPAY75), None, None, None),
        ('F1 一次性函数改一个字', {'LOCK'}, True, lambda d: _wr(d, 'cloudfunctions/migX/index.js', _FAKEMIG75.replace('1', '2')), None, None, None),
        ('F1 一次性函数多一个文件', {'LOCK'}, True, lambda d: _wr(d, 'cloudfunctions/migX/lib/x.js', 'x'), None, None, None),
        ('F1 一次性函数锁定文件删了', {'LOCK'}, True, lambda d: os.remove(os.path.join(d, 'cloudfunctions/migX/package.json')), None, None, None),
        ('F1 白名单缺 active', {'LOCK'}, True, None, None, None, None, dict(_wlk, active=None)),
        ('F1 locked 登记了天天改的函数', {'LOCK'}, True, None, None, None, None, dict(_wlk, locked=dict(_wlk['locked'], **{'api/index.js': _h('exports.main = 1')}))),
        ('F1 归档代码改名 .txt 放进小程序（原文不变；10-03 再补起不看后缀，NORM/BLK/SHG 也中）', {'HASH', 'NORM', 'BLK', 'SHG'}, True, lambda d: _wr(d, 'miniprogram/x.txt', _FAKEPAY75), None, None, None),
        # F3 取值参数、多目标、新命令、全仓扫描、miniprogram-ci
        ('F3 -e 的值不当目标：tcb fn deploy -e api fixPay', {'SH'}, True, None, None, None, {'x.sh': 'tcb fn deploy -e api fixPay'}),
        ('F3 --envId=prod fixPay', {'SH'}, True, None, None, None, {'x.sh': 'tcb fn deploy --envId=prod fixPay'}),
        ('F3 -e 吃掉归档名、目标是 api（10-03 再补改判：参数值是归档名也红）', {'SH'}, True, None, None, None, {'x.sh': 'tcb fn deploy -e fixPay api'}),
        ('F3 -e 的值不当目标：tcb fn deploy -e someEnv api：放行', set(), True, None, None, None, {'x.sh': 'tcb fn deploy -e someEnv api'}),
        ('F3 多目标第二个是归档', {'SH'}, True, None, None, None, {'x.sh': 'tcb fn deploy api fixPay'}),
        ('F3 --names api fixPay', {'SH'}, True, None, None, None, {'x.sh': 'tcb fn deploy --names api fixPay'}),
        ('F3 tcb fn code update', {'SH'}, True, None, None, None, {'x.sh': 'tcb fn code update fixPay'}),
        ('F3 functions:code:update', {'SH'}, True, None, None, None, {'x.sh': 'tcb functions:code:update fixPay'}),
        ('F3 cli cloud functions inc-deploy', {'SH'}, True, None, None, None, {'x.sh': 'cli cloud functions inc-deploy --names fixPay'}),
        ('F3 tcb framework deploy', {'SH'}, True, None, None, None, {'x.sh': 'tcb framework deploy'}),
        ('F3 framework deploy 后面跟白名单名也红', {'SH'}, True, None, None, None, {'x.sh': 'tcb framework deploy api'}),
        ('F3 .py 参数数组', {'SH'}, True, lambda d: _wr(d, 'tools/up.py', "import subprocess\nsubprocess.run(['tcb', 'fn', 'deploy', 'fixPay'])\n"), None, None, None),
        ('F3 .js 模板串变量', {'SH'}, True, lambda d: _wr(d, 'lab/up.js', "execSync(`tcb fn deploy ${name}`)\n"), None, None, None),
        ('F3 .zsh', {'SH'}, True, lambda d: _wr(d, 'up.zsh', 'tcb fn deploy fixPay'), None, None, None),
        ('F3 .mk', {'SH'}, True, lambda d: _wr(d, 'x/up.mk', 'up:\n\ttcb fn deploy fixPay'), None, None, None),
        ('F3 Makefile', {'SH'}, True, lambda d: _wr(d, 'Makefile', 'up:\n\ttcb fn deploy fixPay'), None, None, None),
        ('F3 藏在 docs 深处的 .sh', {'SH'}, True, lambda d: _wr(d, 'docs/x/y/a.sh', 'tcb fn deploy fixPay'), None, None, None),
        ('F3 miniprogram-ci uploadFunction 归档名', {'SH'}, True, lambda d: _wr(d, 'tools/ci.js', "ci.cloud.uploadFunction({ project, env: 'e', name: 'fixPay', path: 'cloudfunctions/api' })"), None, None, None),
        ('F3 uploadFunction name 简写', {'SH'}, True, lambda d: _wr(d, 'tools/ci.js', 'ci.cloud.uploadFunction({ project, name, path })'), None, None, None),
        ('F3 uploadFunction name api：放行', set(), True, lambda d: _wr(d, 'tools/ci.js', "ci.cloud.uploadFunction({ project, env: 'e', name: 'api', path: 'cloudfunctions/api' })"), None, None, None),
        ('F3 node_modules 里的脚本：不扫', set(), True, lambda d: _wr(d, 'node_modules/x/a.sh', 'tcb fn deploy fixPay'), None, None, None),
        # F4 专属反证
        ('F4 脚本里只有 _to_delete 路径', {'SH'}, True, None, None, None, {'x.sh': 'cp -r _to_delete_归档/a /tmp/b'}),
        ('F4 .py 部署段 --dir 指进归档', {'SH'}, True, lambda d: _wr(d, 'tools/up.py', "os.system('tcb fn deploy api --dir _to_delete_归档/x')\n"), None, None, None),
        ('F4 uploadFunction path 指进归档', {'SH'}, True, lambda d: _wr(d, 'tools/ci.js', "ci.cloud.uploadFunction({ name: 'api', path: '_to_delete_归档/x' })"), None, None, None),
        ('F4 ARCH under(fd)：上传目录软链进归档', {'ARCH'}, False, lambda d: os.symlink(os.path.join(d, '_to_delete_归档/notes'), os.path.join(d, 'cloudfunctions/evil')), None, ['evil'], None),
        ('F4 ARCH under(fp)：函数里文件软链进归档', {'LINK', 'ARCH'}, True, lambda d: os.symlink(os.path.join(d, '_to_delete_归档/notes/a.txt'), os.path.join(d, 'cloudfunctions/api/notes.txt')), None, None, None),
        ('F4 cloudfunctionRoot 指进归档', {'CFG'}, False, None, dict(_cfg75, cloudfunctionRoot='_to_delete_归档/'), None, None),
        ('F4 cloudfunctionRoot 缺', {'CFG'}, False, None, {k: v for k, v in _cfg75.items() if k != 'cloudfunctionRoot'}, None, None),
        # F5 .DS_Store 只放过普通文件
        ('F5 云函数根一级 .DS_Store 是目录', {'WL'}, True, lambda d: _md(d, 'cloudfunctions/.DS_Store'), None, None, None),
        ('F5 占位目录里 .DS_Store 是目录', {'WL'}, True, lambda d: _md(d, 'cloudfunctions/ph1/.DS_Store'), None, None, None),
        ('F5 .DS_Store 普通文件且有 Bud1 文件头：放行', set(), True, lambda d: [_wr(d, p, _DSM75 + b'\x00' * 8) for p in ('cloudfunctions/.DS_Store', 'cloudfunctions/ph1/.DS_Store', 'cloudfunctions/migX/.DS_Store')], None, None, None),
        # F6 project.private.config.json
        ('F6 private 加 include', {'PCFG'}, True, _pc(json.dumps({'packOptions': {'include': [{'type': 'folder', 'value': '_to_delete_归档'}]}})), None, None, None),
        ('F6 private 改 cloudfunctionRoot', {'PCFG'}, True, _pc(json.dumps({'cloudfunctionRoot': '_to_delete_归档/'})), None, None, None),
        ('F6 private 改 miniprogramRoot', {'PCFG'}, True, _pc(json.dumps({'miniprogramRoot': './'})), None, None, None),
        ('F6 private ignore 缺归档', {'PCFG'}, True, _pc(json.dumps({'packOptions': {'ignore': []}})), None, None, None),
        ('F6 private packOptions 不是对象', {'PCFG'}, True, _pc(json.dumps({'packOptions': 'x'})), None, None, None),
        ('F6 private 不是对象', {'PCFG'}, True, _pc('[]'), None, None, None),
        ('F6 private 读不出', {'PCFG'}, True, _pc('{bad'), None, None, None),
        ('F6 private 改 miniprogramRoot 成别的普通目录', {'PCFG'}, True, _pc(json.dumps({'miniprogramRoot': 'mp3/'})), None, None, None),
        ('F6 private include 非空（不指归档）', {'PCFG'}, True, _pc(json.dumps({'packOptions': {'include': [{'type': 'folder', 'value': 'foo'}]}})), None, None, None),
        ('F6 private 只有 setting：放行', set(), True, _pc(json.dumps({'setting': {'urlCheck': False}, 'cloudfunctionRoot': _cfg75.get('cloudfunctionRoot')})), None, None, None),
        # F7 ignore folder 比完整路径
        ('F7 ignore 写成 foo/_to_delete_归档', {'CFG'}, True, None, _ig([{'type': 'folder', 'value': 'foo/_to_delete_归档'}], False), None, None),
        ('F7 ignore 写成 ../_to_delete_归档', {'CFG'}, True, None, _ig([{'type': 'folder', 'value': '../_to_delete_归档'}], False), None, None),
        ('F7 ignore legacy 不放过 sub/legacy', {'LINK', 'ARCH'}, True, lambda d: (os.makedirs(os.path.join(d, 'miniprogram/sub')), os.symlink(os.path.join(d, '_to_delete_归档/notes'), os.path.join(d, 'miniprogram/sub/legacy'))), _ig([{'type': 'folder', 'value': 'legacy'}]), None, None),
        # F8 非 UTF-8 脚本
        ('F8 .sh 不是 UTF-8', {'SH'}, True, lambda d: _wr(d, 'x.sh', b'tcb fn deploy \xff\xfe api'), None, None, None),
        # 10-03 再补（审核 rv188）R1/R2：滑窗比，不靠分词
        ('R1 归档代码包进模板串 ${(function(){…})()}', {'SHG'}, False, lambda d: _wr(d, 'cloudfunctions/api/x.js', 'const s = `${(function(){\n' + _FAKEPAY75 + '\n})()}`\n'), None, None, None),
        ('R2 归档代码夹在两行 <!-- ` 之间', {'SHG'}, False, lambda d: _wr(d, 'miniprogram/x.wxml', '<!-- `\n' + _FAKEPAY75 + '<!-- `\n'), None, None, None),
        ('R1 归档代码整段塞进 /* */（去注释那份比不到，只靠原文去空白）', {'SHG'}, True, lambda d: _wr(d, 'cloudfunctions/api/x.js', 'exports.a = 1\n/*\n' + _FAKEPAY75 + '*/\n'), None, None, None),
        ('R1 每个空格换成 /*z*/（原文去空白比不到，只靠去注释那份）', {'NORM', 'BLK', 'SHG'}, True, lambda d: _wr(d, 'cloudfunctions/api/x.js', _FAKEPAY75.replace(' ', '/*z*/')), None, None, None),
        ('R1 模板串里放 /* 和 */ 把归档代码夹在中间', {'BLK', 'SHG'}, True, lambda d: _wr(d, 'cloudfunctions/api/x.js', 'const g = `/*`\n' + _FAKEPAY75 + 'const h = `*/`\n'), None, None, None),
        # R3：任何后缀、无后缀、大写后缀都比；.DS_Store 要验 Bud1 文件头
        ('R3 .cjs 换缩进', {'NORM', 'BLK', 'SHG'}, True, lambda d: _wr(d, 'cloudfunctions/api/x.cjs', _FAKEPAY75.replace('  ', '\t')), None, None, None),
        ('R3 大写 .JS 加空格', {'NORM', 'BLK', 'SHG'}, True, lambda d: _wr(d, 'miniprogram/x.JS', _FAKEPAY75 + ' '), None, None, None),
        ('R3 无后缀文件', {'NORM', 'BLK', 'SHG'}, True, lambda d: _wr(d, 'cloudfunctions/api/lib', _FAKEPAY75 + '\n'), None, None, None),
        ('R3 .bak 文件', {'NORM', 'BLK', 'SHG'}, True, lambda d: _wr(d, 'miniprogram/x.bak', _FAKEPAY75 + '\n'), None, None, None),
        ('R3 .DS_Store 没文件头（一次性函数里）', {'LOCK'}, True, lambda d: _wr(d, 'cloudfunctions/migX/.DS_Store', 'x'), None, None, None),
        ('R3 .DS_Store 没文件头（云函数根一级）', {'WL'}, True, lambda d: _wr(d, 'cloudfunctions/.DS_Store', 'x'), None, None, None),
        ('R3 .DS_Store 没文件头（占位目录里）', {'WL'}, True, lambda d: _wr(d, 'cloudfunctions/ph1/.DS_Store', 'x'), None, None, None),
        ('R3 .DS_Store 有文件头但后面是归档代码', {'BLK', 'SHG'}, False, lambda d: _wr(d, 'cloudfunctions/ph1/.DS_Store', _DSM75 + _FAKEPAY75.encode('utf-8')), None, None, None),
        # R4：云函数里动态执行
        ('R4 new Function', {'DYN'}, True, lambda d: _wr(d, 'cloudfunctions/api/x.js', "module.exports = new Function('a', 'return a')"), None, None, None),
        ('R4 Function 当值传', {'DYN'}, True, lambda d: _wr(d, 'cloudfunctions/api/x.js', 'module.exports = s => Reflect.construct(Function, [s])'), None, None, None),
        ('R4 .constructor(', {'DYN'}, True, lambda d: _wr(d, 'cloudfunctions/api/x.js', "module.exports = (() => 0).constructor('return 1')"), None, None, None),
        ('R4 eval', {'DYN'}, True, lambda d: _wr(d, 'cloudfunctions/api/x.js', 'module.exports = s => eval(s)'), None, None, None),
        ('R4 child_process', {'DYN'}, True, lambda d: _wr(d, 'cloudfunctions/api/x.js', "const cp = require('child_process')"), None, None, None),
        ('R4 vm', {'DYN'}, True, lambda d: _wr(d, 'cloudfunctions/api/x.js', "const vm = require('vm')"), None, None, None),
        # R7～R10：部署命令拆词、变量、alias、注释开头、赋值、全仓任意后缀
        ('R7 引号拆开 "deploy"', {'SH'}, True, None, None, None, {'x.sh': 'tcb fn "deploy" fixPay'}),
        ('R7 子命令是变量 $D', {'SH'}, True, None, None, None, {'x.sh': 'D=deploy\ntcb fn $D fixPay'}),
        ('R7 alias', {'SH'}, True, None, None, None, {'x.sh': "alias up='tcb fn deploy'\nup fixPay"}),
        ('R7 .js 字符串拼子命令', {'SH'}, True, lambda d: _wr(d, 'tools/up.js', "execSync('tcb fn ' + cmd + ' fixPay')\n"), None, None, None),
        ('R7 .js .replace 换目标', {'SH'}, True, lambda d: _wr(d, 'tools/up.js', "execSync('tcb fn deploy X'.replace('X', n))\n"), None, None, None),
        ('R9 /* */ 开头的行', {'SH'}, True, lambda d: _wr(d, 'tools/up.js', "/* x */ execSync('tcb fn deploy fixPay')\n"), None, None, None),
        ('R9 赋值给变量', {'SH'}, True, lambda d: _wr(d, 'tools/up.js', "const c = 'tcb fn deploy fixPay'\n"), None, None, None),
        ('R10 uploadFunction 赋值后再调', {'SH'}, True, lambda d: _wr(d, 'tools/ci.js', "const up = ci.cloud.uploadFunction\nup({ name: 'api' })\n"), None, None, None),
        ('R10 uploadFunction 两个 name 后者是变量', {'SH'}, True, lambda d: _wr(d, 'tools/ci.js', "ci.cloud.uploadFunction({ name: 'api', name: n })"), None, None, None),
        ('R10 uploadFunction 展开后简写 name', {'SH'}, True, lambda d: _wr(d, 'tools/ci.js', "ci.cloud.uploadFunction({ name: 'api', ...o, name })"), None, None, None),
        ('R10 uploadFunction name 字面量后面拼接', {'SH'}, True, lambda d: _wr(d, 'tools/ci.js', "ci.cloud.uploadFunction({ name: 'api' + x })"), None, None, None),
        ('R8 .yml', {'SH'}, True, lambda d: _wr(d, '.github/workflows/d.yml', 'run: tcb fn deploy fixPay\n'), None, None, None),
        ('R8 无后缀 bin/deploy', {'SH'}, True, lambda d: _wr(d, 'bin/deploy', 'tcb fn deploy fixPay\n'), None, None, None),
        ('R8 --name= 取值是白名单之外', {'SH'}, True, None, None, None, {'x.sh': 'tcb fn deploy api --name=someNewFn'}),
        ('R8 .zsh 整份查 _to_delete', {'SH'}, True, lambda d: _wr(d, 'up.zsh', 'cp -r _to_delete_归档/a /tmp/b'), None, None, None),
        ('R8 .bash 整份查 _to_delete', {'SH'}, True, lambda d: _wr(d, 'up.bash', 'cp -r _to_delete_归档/a /tmp/b'), None, None, None),
        ('R8 大写 .SH 整份查 _to_delete', {'SH'}, True, lambda d: _wr(d, 'UP.SH', 'cp -r _to_delete_归档/a /tmp/b'), None, None, None),
        ('R8 .mk 整份查 _to_delete', {'SH'}, True, lambda d: _wr(d, 'x/up.mk', 'up:\n\tcp -r _to_delete_归档/a /tmp/b'), None, None, None),
        ('R8 .mak 整份查 _to_delete', {'SH'}, True, lambda d: _wr(d, 'deploy.mak', 'up:\n\tcp -r _to_delete_归档/a /tmp/b'), None, None, None),
        ('R8 .ps1 整份查 _to_delete', {'SH'}, True, lambda d: _wr(d, 'up.ps1', 'Copy-Item _to_delete_归档/a b'), None, None, None),
        ('R8 Makefile.deploy 整份查 _to_delete', {'SH'}, True, lambda d: _wr(d, 'Makefile.deploy', 'up:\n\tcp -r _to_delete_归档/a /tmp/b'), None, None, None),
        ('R8 Justfile 整份查 _to_delete', {'SH'}, True, lambda d: _wr(d, 'Justfile', 'up:\n\tcp -r _to_delete_归档/a /tmp/b'), None, None, None),
        ('R8 package.json scripts 整份查 _to_delete', {'SH'}, True, lambda d: _wr(d, 'package.json', json.dumps({'scripts': {'x': 'cp -r _to_delete_归档/a /tmp/b'}})), None, None, None),
        ('R8 大写 .PY 不是 UTF-8', {'SH'}, True, lambda d: _wr(d, 'tools/UP.PY', b'x = 1 \xff'), None, None, None),
        ('R8 .mjs 不是 UTF-8', {'SH'}, True, lambda d: _wr(d, 'tools/up.mjs', b'x = 1 \xff'), None, None, None),
        ('R8 .sh 里有 NUL（不当二进制跳过）', {'SH'}, True, lambda d: _wr(d, 'x.sh', b'tcb fn deploy fixPay\x00'), None, None, None),
        ('R8 git 仓库：未跟踪的脚本也扫', {'SH'}, True, lambda d: (_git(d), _wr(d, 'tools/a.sh', 'tcb fn deploy fixPay')), None, None, None),
        ('R8 git 仓库：.gitignore 忽略的、node_modules 里的不扫', set(), True, lambda d: (_git(d), _wr(d, '.gitignore', 'ign/\n'), _wr(d, 'ign/a.sh', 'tcb fn deploy fixPay'), _wr(d, 'node_modules/x/a.sh', 'tcb fn deploy fixPay')), None, None, None),
        # S1/S2：配置值（不看键名）落进归档或它的上级目录、未登记的 packOptions 键、重复键
        ('S1 pluginRoot 指进归档', {'CFG'}, True, None, dict(_cfg75, pluginRoot='_to_delete_归档/x/'), None, None),
        ('S1 qcloudRoot 是 ../', {'CFG'}, True, None, dict(_cfg75, qcloudRoot='../'), None, None),
        ('S1 配置值含 _TO_DELETE（路径还不存在）', {'CFG'}, True, None, dict(_cfg75, cloudfunctionTemplateRoot='tpl/_TO_DELETE_x/'), None, None),
        ('S1 配置值经仓库根软链进归档（按包根解析）', {'CFG'}, True, lambda d: os.symlink(os.path.join(d, '_to_delete_归档'), os.path.join(d, 'lnk')), dict(_cfg75, pluginRoot='../lnk'), None, None),
        ('S1 setting.packNpmRelationList 指进归档', {'CFG'}, True, None, dict(_cfg75, setting=dict(_cfg75.get('setting') or {}, packNpmRelationList=[{'packageJsonPath': './_to_delete_归档/package.json', 'miniprogramNpmDistDir': './miniprogram/'}])), None, None),
        ('S1 packOptions.files', {'CFG'}, True, None, dict(_cfg75, packOptions=dict(_po0, files=['x'])), None, None),
        ('S2 project.config.json 重复键', {'CFG'}, True, lambda d: _wr(d, 'project.config.json', '{"miniprogramRoot": "miniprogram/", "miniprogramRoot": "x/"}'), None, None, None),
        ('S2 private 重复键', {'PCFG'}, True, _pc('{"setting": {}, "setting": {}}'), None, None, None),
        ('S1 private srcMiniprogramRoot 是 ../', {'PCFG'}, True, _pc(json.dumps({'srcMiniprogramRoot': '../'})), None, None, None),
        ('S1 private packOptions.files', {'PCFG'}, True, _pc(json.dumps({'packOptions': {'files': ['x']}})), None, None, None),
        ('S1 ignore 写成 ./_to_delete_归档/（不认这种写法）', {'CFG'}, True, None, _ig([{'type': 'folder', 'value': './_to_delete_归档/'}], False), None, None),
        ('S1 ignore 只有 glob 型', {'CFG'}, True, None, _ig([{'type': 'glob', 'value': '_to_delete_归档'}], False), None, None),
        # 加固变异（审核点名 MA2/4/7/16/19/20/22/23 等，上面已有的不重复）
        ('MA4 miniprogramRoot 换成真目录 mp2、里面是归档代码', {'HASH', 'NORM', 'BLK', 'SHG'}, True, lambda d: (_cp(d, 'miniprogram', 'mp2'), _wr(d, 'mp2/x.js', _FAKEPAY75)), dict(_cfg75, miniprogramRoot='mp2/'), None, None),
        ('MA19 两处硬链接只报一次', {'HASH': 1, 'NORM': 1, 'BLK': 1, 'SHG': 1}, True, lambda d: [os.link(os.path.join(d, '_to_delete_归档', _FP, 'index.js'), os.path.join(d, 'cloudfunctions/api', x)) for x in ('a.js', 'b.js')], None, None, None),
        ('MA20 订正特征在新目录的子目录里', {'WL', 'FIX'}, True, lambda d: _wr(d, 'cloudfunctions/newfix/lib/a.js', '// YES-FIX-PAY v2'), None, None, None),
        ('MA22 大写 .BAK', {'BAK'}, True, lambda d: _wr(d, 'cloudfunctions/api/index.js.BAK', ''), None, None, None),
        ('MB2 上传目录软链到归档里的空目录', {'ARCH'}, False, lambda d: (_md(d, '_to_delete_归档/empty'), os.symlink(os.path.join(d, '_to_delete_归档/empty'), os.path.join(d, 'cloudfunctions/evil2'))), None, ['evil2'], None),
        # rv188 mutdrv 旧变异补杀（MB5/MB7/MA6/MA11/MA13/MA15）
        ('MB5 cloudfunctionRoot 指进归档：under(cr) 和逐值各报', {'CFG': 12}, False, lambda d: _wr(d, '_to_delete_归档/cf/x.txt', 'x'), dict(_cfg75, cloudfunctionRoot='_to_delete_归档/cf/'), None, None),
        ('MB7 软链冒充 .DS_Store（内容有魔数）', {'LINK', 'WL'}, True, lambda d: (_wr(d, 'z.bin', _DSM75 + b'\x00' * 8), os.symlink(os.path.join(d, 'z.bin'), os.path.join(d, 'cloudfunctions/.DS_Store'))), None, None, None),
        ('MA6 正则字面量里有引号，后面改注释', {'NORM', 'BLK', 'SHG'}, True, lambda d: (_wr(d, '_to_delete_归档/rx/index.js', "const q = s.replace(/'/g, \"x\") // c1\n" + _FAKEPAY75), _wr(d, 'cloudfunctions/api/rx.js', "const q = s.replace(/'/g, \"x\") // c2\n" + _FAKEPAY75)), None, None, None),
        ('MA11 部署目标是变量 "$FN"', {'SH'}, True, None, None, None, {'x.sh': 'tcb fn deploy "$FN"'}),
        ('MA11 部署目标不是纯字面量，就算白名单里有也红', {'WL', 'SH'}, True, None, None, None, {'x.sh': 'tcb fn deploy a.b'},
         dict(_wlk, functions=_wlk['functions'] + ['a.b'], active=_wlk['active'] + ['a.b'])),
        ('MA13 续行接白名单函数：放行', set(), True, None, None, None, {'x.sh': 'tcb fn deploy \\\n  api\n'}),
        ('MA15 一级名字非 ASCII，就算白名单里有也红', {'WL'}, True, lambda d: (_wr(d, 'cloudfunctions/аpi/index.js', 'exports.main=1'), _wr(d, 'cloudfunctions/аpi/package.json', '{}')), None, None, None,
         dict(_wlk, functions=_wlk['functions'] + ['аpi'], active=_wlk['active'] + ['аpi'])),
    ]
    # 「删规则」变异：规则体里每个 E('码', …) 逐个换成空操作，加下面这些点名改法；每个变异都必须让至少一条用例结果不对
    _A75 = '# ==== 【七十五】规则体·'
    _src75 = io.open(os.path.abspath(__file__), encoding='utf-8').read()
    _rb75 = _src75.split(_A75 + '起 ====\n', 1)[1].split(_A75 + '止 ====', 1)[0]
    _MUT75 = []
    for _m in re.finditer(r"(?<![\w.])E\('([A-Z]+)'", _rb75):
        _MUT75.append(('删 ' + _m.group(1) + ' 第 ' + str(_rb75.count('\n', 0, _m.start()) + 1) + ' 行', _rb75[:_m.start()] + '_N' + _rb75[_m.start() + 1:]))
    _nE75 = len(_MUT75)
    for _nm, _o, _n in [
        ('F5 .DS_Store 目录也放过', "isds = lambda p: os.path.basename(p) == '.DS_Store' and os.path.isfile(p) and not os.path.islink(p) and io.open(p, 'rb').read(8) == _DSM75", "isds = lambda p: os.path.basename(p) == '.DS_Store'"),
        ('R3 .DS_Store 不验文件头', " and io.open(p, 'rb').read(8) == _DSM75", ''),
        ('F7 ignore 只比末段', "i.get('type') == 'folder' and i.get('value') == _ARC75 for", "i.get('type') == 'folder' and _igv75(i.get('value', '')).split('/')[-1] == _ARC75 for"),
        ('S1 ignore 去 ./ 和首尾 / 再比', "and i.get('value') == _ARC75 for", "and _igv75(i.get('value', '')) == _ARC75 for"),
        ('MA16 ignore glob 型也算', "i.get('type') == 'folder' and i.get('value') == _ARC75", "i.get('type') in ('folder', 'glob') and i.get('value') == _ARC75"),
        ('F7 包内遍历按目录名忽略', "(rel + d) not in igf]", "(rel + d) not in igf and d not in igf]"),
        ('F3 取值参数的值当目标', 'if not eq: i += 1', 'pass'),
        ('F3 只查第一个目标', "for raw in tg: tgt(", "for raw in tg[:1]: tgt("),
        ('F3 不认 fn deploy', r"|(?<![\w-])fn\s+deploy\b", ''),
        ('F3 不认 functions:code:update', r"|functions\s*:\s*code\s*:\s*update\b", ''),
        ('F3 不认 code update', r"|(?<![\w-])(?:fn|functions)\s+code\s+update\b", ''),
        ('F3 不认 functions inc', r"|functions\s+inc(?:-deploy)?\b", ''),
        ('F3 不认 framework deploy', r"|framework\s+deploy\b", ''),
        ('F3 framework deploy 照普通命令查目标', "if re.match(r'framework', m.group(0), re.I):", "if False:"),
        ('R8 .zsh 不当 shell', "'.sh', '.zsh', ", "'.sh', "),
        ('R8 .bash 不当 shell', "'.zsh', '.bash', ", "'.zsh', "),
        ('R8 .mk 不当 shell', "'.fish', '.mk', ", "'.fish', "),
        ('R8 .mak 不当 shell', "'.mk', '.mak', ", "'.mk', "),
        ('R8 .ps1 不当 shell', "'.make', '.ps1', ", "'.make', "),
        ('R8 Makefile 不当 shell', "_SHN75 = ('makefile', ", "_SHN75 = ("),
        ('R8 Justfile 不当 shell', "'gnumakefile', 'justfile', ", "'gnumakefile', "),
        ('R8 后缀分大小写', "f = nm.split('/')[-1].lower()", "f = nm.split('/')[-1]"),
        ('R8 scripts 不当 shell', " or ' scripts.' in nm", ''),
        ('R8 .py 不是 UTF-8 不判红', "_SCR75 = ('.py', ", "_SCR75 = ("),
        ('R8 .mjs 不是 UTF-8 不判红', "'.js', '.mjs', ", "'.js', "),
        ('R8 有 NUL 的一律当二进制跳过', r"if b'\x00' in b and not (fl.endswith(_SCR75) or _shlike75(rel)): continue", r"if b'\x00' in b: continue"),
        ('R8 git 模式只扫已跟踪', "'ls-files', '-co',", "'ls-files', '-c',"),
        ('R8 git 模式不排 node_modules', "if x and not set(x.split('/')) & _SKIPD75", 'if x'),
        ('F3 只扫 tools/、lab/', "_ds[:] = sorted(d for d in _ds if d not in ('node_modules', '.git', 'miniprogram_npm'))", "_ds[:] = sorted(d for d in _ds if d in ('tools', 'lab'))"),
        ('F3 node_modules 也扫', "if d not in ('node_modules', '.git', 'miniprogram_npm'))", "if d not in ('.git', 'miniprogram_npm'))"),
        ('F3 不认 uploadFunction', r"_UPF75 = re.compile(r'\buploadFunction\s*\(')", r"_UPF75 = re.compile(r'\bNOuploadFunction\s*\(')"),
        ('F3 .py 参数数组不拼回', 'if not shl: txt = re.sub(', 'if False: txt = re.sub('),
        ('F8 非 UTF-8 不接', 'except UnicodeDecodeError as e:', 'except ZeroDivisionError as e:'),
        ('F1 注释不去', "if tok.startswith('//'): continue", "if tok.startswith('//'): out.append(tok); continue"),
        ('F1 空白不去', "return re.sub(r'\\s+', '', ''.join(out))", "return ''.join(out)"),
        ('F1 块只比整文件', "if j + 1 - k >= _MINB75: out.add(", "if k == 0 and j + 1 - k >= _MINB75: out.add("),
        ('F1 指纹只用固化 sha256', "for k, dst in (('sha256', fps), ('norm', fpn), ('blocks', fpb), ('shingles', fpk)):", "for k, dst in (('sha256', fps),):"),
        ('R1 滑窗不比原文去空白', "return (re.sub(r'\\s+', '', t), _norm75(t))", "return (_norm75(t),)"),
        ('R1 滑窗不比去注释', "return (re.sub(r'\\s+', '', t), _norm75(t))", "return (re.sub(r'\\s+', '', t),)"),
        ('R3 只比 .js / .wxs', "                if not st.st_size: continue\n", "                if not st.st_size or not f.endswith(('.js', '.wxs')): continue\n"),
        ('R4 不认 Function', r"""(?<![\w$.'"])Function\b|""", ''),
        ('R4 不认 .constructor(', r"|\.constructor\s*\(", ''),
        ('R4 不认 eval', r"|(?<![\w$])eval\s*\(", ''),
        ('R4 不认 child_process', r"|\bchild_process\b", ''),
        ('R4 不认 vm', r"""|['"`](?:node:)?vm['"`]""", ''),
        ('S1 不认上级目录', "if q == ad or ad.startswith(q + os.sep) or q.startswith(ad + os.sep): return True", "if q == ad or q.startswith(ad + os.sep): return True"),
        ('S1 不认 _to_delete 字样', "if '_to_delete' in v.lower(): return True", 'pass'),
        ('S1 配置值只按仓库根解析', "for b in (root, mr, cr):", "for b in (root,):"),
        ('R10 name 后跟变量不判红', r"""\bname\s*:\s*[^'"\s]|""", ''),
        ('R10 简写 name 不判红', r"""|\bname\s*[,}]""", ''),
        ('R10 name 字面量后拼接不判红', r"""|\bname\s*:\s*(['"])[^'"\n]*\1(?!\s*[,}])""", ''),
        ('MA4 不扫包根 / 云函数根额外目录', "for top in {mr, cr} - {", "for top in set() - {"),
        ('MA7 模板串不当字符串', r"""|`(?:\\[\s\S]|[^`\\])*`?|/")""", r"""|/")"""),
        ('MA19 硬链接不去重', "if (st.st_dev, st.st_ino) in seen: continue", 'pass'),
        ('MA20 FIX 不扫子目录', "for _r, _ds, _fs in os.walk(p):\n            for f in _fs:\n                if not f.endswith('.js'): continue", "for _r, _ds, _fs in [next(os.walk(p))]:\n            for f in _fs:\n                if not f.endswith('.js'): continue"),
        ('MA22 BAK 只认小写', r"re.search(r'\.bak', f, re.I)", r"re.search(r'\.bak', f)"),
        ('MB5 CFG 只删 under(cr) 半边', "if not cfg.get('cloudfunctionRoot') or under(cr):", "if not cfg.get('cloudfunctionRoot'):"),
        ('MB7 isds 软链放过', "and os.path.isfile(p) and not os.path.islink(p) and io.open(p, 'rb')", "and os.path.isfile(p) and io.open(p, 'rb')"),
        ('MA6 norm 去掉正则字面量识别', "if not pre or (pre[-1] in _RXP75 and not pre.endswith(('++', '--'))) or _RXW75.search(pre):", 'if False:'),
        ('MA11 部署目标字面量检查放宽', "if not t or not re.fullmatch(r'[A-Za-z0-9_]+', t):", 'if not t:'),
        ('MA13 续行不折叠', "txt = re.sub(r'\\\\\\r?\\n', ' ', txt)", 'pass'),
        ('MA15 一级名字非 ASCII 不判红', "if not re.fullmatch(r'[A-Za-z0-9_]+', d): E('WL'", "if False: E('WL'"),
        ('MA23 --name= 取值不当目标', "elif k.lower() in _NOPT75 and eq: out.append(v)", "elif False: out.append(v)"),
        ('F1 LOCK 不比 sha', 'elif got[k] != want[k]:', 'elif False:'),
    ]:
        if _rb75.count(_o) != 1: raise RuntimeError('变异「' + _nm + '」在规则体里出现 ' + str(_rb75.count(_o)) + ' 次，要正好 1 次')
        _MUT75.append((_nm, _rb75.replace(_o, _n)))
    _mods75 = []
    for _nm, _s in _MUT75:
        _g = dict(globals()); _g['_N'] = lambda *a: None
        exec(compile(_s, '<变异 ' + _nm + '>', 'exec'), _g)
        _mods75.append((_nm, _g['_pk75']))
    _bad75 = []
    _d0 = _tf75.mkdtemp(prefix='pf75-')
    try:
        _fake75(_d0)
        _base = _pk75(_cfgok, _d0, _fx75, _wlk, {})
        if _base[0]: _bad75.append('假仓库本身就红：' + str(_base[0][:2]))
        if _base[1]['npk'] != 1: _bad75.append('glob ignore 没生效（a.bak 进了包）')
        if _base[1]['ph'] != ['ph1']: _bad75.append('占位空目录没认出')
        if _base[1]['nlk'] != 2: _bad75.append('一次性函数没锁上（核了 ' + str(_base[1]['nlk']) + ' 个文件）')
        _wr(_d0, 'cloudfunctions/api/fix.js', '// 用完删掉本函数')
        _b2 = _pk75(_cfgok, _d0, _fx75, _wlk, {})
        if _b2[0] or not any('订正特征' in w for w in _b2[1]['warn']): _bad75.append('白名单函数里的订正特征应只告警（实得 ' + str([c for c, _ in _b2[0]]) + '）')
    finally:
        _sh75.rmtree(_d0, ignore_errors=True)
    def _judge75(pk, d, c, fl, sc, wl, codes, only):
        try: _gl = [x for x, _ in pk(c or _cfgok, d, _fx75, wl, {}, fl, sc)[0]]
        except Exception as _x: return '抛异常 ' + repr(_x)[:80]
        _got = set(_gl)
        if isinstance(codes, dict):   # 码 → 条数（硬链接去重这类要数条数）
            if any(_gl.count(k) != v for k, v in codes.items()) or (only and _got != set(codes)): return '期望 ' + str(codes) + '，实得 ' + str({k: _gl.count(k) for k in _got})
            return ''
        if not codes <= _got or (only and _got != codes): return '期望 ' + ('只有 ' if only else '') + ('、'.join(sorted(codes)) or '全绿') + '，实得 ' + ('、'.join(sorted(_got)) or '全绿')
        return ''
    _alive75 = dict(_mods75)
    for _cs in _cases75:
        _nm, _codes, _only, _mut, _c, _fl, _sc = _cs[:7]
        _wlc = _cs[7] if len(_cs) > 7 else _wlk
        _d = _tf75.mkdtemp(prefix='pf75-')
        try:
            _fake75(_d)
            if _mut: _mut(_d)
            _r = _judge75(_pk75, _d, _c, _fl, _sc, _wlc, _codes, _only)
            if _r: _bad75.append(_nm + '（' + _r + '）')
            for _mn in list(_alive75):
                if _judge75(_alive75[_mn], _d, _c, _fl, _sc, _wlc, _codes, _only): del _alive75[_mn]
        finally:
            _sh75.rmtree(_d, ignore_errors=True)
    if _alive75: _bad75.append('删了这些规则没有一条用例变红：' + '、'.join(_alive75))
    if _e75: fail('打包 / 上传范围有问题：' + '；'.join('[' + c + '] ' + m for c, m in _e75[:6]))
    elif _i75['extra']: fail('归档里有黑名单没收的函数名（补进 lab/归档函数黑名单.json）：' + '、'.join(_i75['extra']))
    elif _i75['fpextra']: fail('归档里有指纹没收的代码文件（重生成 lab/归档函数指纹.json）：' + '、'.join(_i75['fpextra'][:5]))
    elif _bad75: fail('【七十五】反证没按对应规则红（闸是摆设）：' + '；'.join(_bad75))
    else:
        ok(f'小程序包实际进包 {_i75["npk"]} 个文件（folder 按完整路径 + glob 忽略后）、云函数 {len(_i75["fns"])} 个（{"、".join(_i75["fns"])}）共 {_i75["nf"]} 个文件，都不含归档；cloudfunctions/ 一级＝白名单 {len(_wl75["functions"])} 个' + (f'＋占位空目录 {len(_i75["ph"])} 个（{"、".join(_i75["ph"])}）' if _i75['ph'] else '') + '，无 _to_delete、无软链、无 *.bak*、无黑名单名；project.private.config.json 没改根目录、没加 include')
        ok(f'内容指纹：cloudfunctions/、miniprogram/ 下 {_i75["nh"]} 个文件（含 node_modules，硬链接按 inode 去重）（不看后缀）原文、去注释去空白全文、{_i75["nb"]} 个 ≥{_MINB75} 字代码块、≥{_SK75 + _SW75 - 1} 字节连续片段都不中归档（固化 sha256 {len(_fp75["sha256"])}、norm {len(_fp75["norm"])}、块 {len(_fp75["blocks"])}、滑窗 {len(_fp75.get("shingles") or {})}，登记样板 {len(_fp75.get("shingle_ok") or {})} 段' + ('，本机归档现扫一致' if _i75['live'] else '，本机无归档、按固化比') + f'）；一次性函数 {len(_wl75["functions"]) - len(_wl75["active"])} 个共 {_i75["nlk"]} 个文件和锁定 sha256 一致；全仓部署脚本 {_i75["nsc"]} 份、部署命令 {_i75["ndep"]} 处目标都是白名单字面量')
        ok(f'反证 {len(_cases75)}/{len(_cases75)} 都被对应规则拦下（其中【七十五】F1～F8 {sum(1 for c in _cases75 if c[0][:2] in ("F1", "F3", "F4", "F5", "F6", "F7", "F8"))} 条、10-03 再补 R/S/MA {sum(1 for c in _cases75 if c[0][:1] in ("R", "S") or c[0][:2] in ("MA", "MB"))} 条）；「删规则」变异 {len(_MUT75)}/{len(_MUT75)} 都有用例变红（每处报红点逐个删 {_nE75} 个、点名改法 {len(_MUT75) - _nE75} 个）；白名单函数里的订正特征只告警')
    if _i75['gone']: print('  · 上传脚本点名但 cloudfunctions/ 下没有的函数（uploadCloudFunction.sh 是开发者工具模板遗留，传不上去；删除放 V1 终验清理）：' + '、'.join(_i75['gone']))
    print('  · 存疑项扫描（只告警）：' + ('；'.join(_i75['warn'][:6]) if _i75['warn'] else 'require 跳出函数目录、file: 本地依赖、函数目录下 node_modules、白名单函数里的订正特征都没有'))
except Exception as _e:
    fail('【七十五】没跑起来：' + repr(_e))

print('\n【七十六】共享函数镜像（北京日序 / 规格键 / 金额到分）和正本 shared/ 比 SHA，禁止手改（V1-1）')
try:
    import importlib.util, tempfile, shutil
    _sp76 = importlib.util.spec_from_file_location('gen_shared', os.path.join(ROOT, 'tools', 'gen_shared.py'))
    _g76 = importlib.util.module_from_spec(_sp76); _sp76.loader.exec_module(_g76)
    _e76, _n76 = _g76.check(ROOT)
    # 反证：临时目录里拷正本 + 镜像，各改一处，check 必须红
    def _rp76(p, a, b):
        with open(p, 'rb') as f: s = f.read()
        with open(p, 'wb') as f: f.write(s.replace(a, b, 1))
    _cases76 = [
        ('镜像正文手改一字', lambda d: _rp76(os.path.join(d, 'cloudfunctions/settle/cents.js'), b'Math.floor', b'Math.round')),
        ('正本改了没重生成', lambda d: _rp76(os.path.join(d, 'shared/bjday.js'), b'BJ', b'BJ ')),
        ('镜像删掉一份', lambda d: os.remove(os.path.join(d, 'cloudfunctions/ai/speckey.js'))),
        ('手改生成头 SHA', lambda d: _rp76(os.path.join(d, 'miniprogram/utils/bjday.js'), b'sha256 ', b'sha256 0')),
        # b67f132 隔离审：软链。内容拷对了、只是换成软链，也必须红（跟着软链读写会落到仓库外）
        ('镜像文件换成软链（指向仓库外内容正确的副本）', lambda d: (shutil.copy(os.path.join(d, 'cloudfunctions/api/cents.js'), d + '-out.js'), os.remove(os.path.join(d, 'cloudfunctions/api/cents.js')), os.symlink(d + '-out.js', os.path.join(d, 'cloudfunctions/api/cents.js')))),
        ('镜像目录换成软链', lambda d: (shutil.move(os.path.join(d, 'cloudfunctions/ai'), d + '-outdir'), os.symlink(d + '-outdir', os.path.join(d, 'cloudfunctions/ai')))),
        ('正本换成软链', lambda d: (shutil.move(os.path.join(d, 'shared/cents.js'), d + '-src.js'), os.symlink(d + '-src.js', os.path.join(d, 'shared/cents.js')))),
    ]
    _bad76 = []
    for _nm, _mut in _cases76:
        _d = tempfile.mkdtemp(prefix='pf76-')
        try:
            for _t in ['shared'] + _g76.TARGETS:
                os.makedirs(os.path.join(_d, _t), exist_ok=True)
                for _f in _g76.SOURCES:
                    _s = os.path.join(ROOT, _t, _f)
                    if os.path.isfile(_s): shutil.copy(_s, os.path.join(_d, _t, _f))
            _mut(_d)
            if not _g76.check(_d)[0]: _bad76.append(_nm)
        finally:
            shutil.rmtree(_d, ignore_errors=True)
            for _x in ('-out.js', '-outdir', '-src.js'):
                if os.path.isdir(_d + _x): shutil.rmtree(_d + _x, ignore_errors=True)
                elif os.path.lexists(_d + _x): os.remove(_d + _x)
    # 写入也不跟软链：假仓库里镜像目录换成指向仓库外的软链，跑生成脚本必须退出 1、仓库外文件不被改
    _d = tempfile.mkdtemp(prefix='pf76w-'); _o = _d + '-outside'
    try:
        os.makedirs(os.path.join(_d, 'tools')); shutil.copy(os.path.join(ROOT, 'tools', 'gen_shared.py'), os.path.join(_d, 'tools'))
        for _t in ['shared'] + _g76.TARGETS:
            os.makedirs(os.path.join(_d, _t), exist_ok=True)
            for _f in _g76.SOURCES:
                if os.path.isfile(os.path.join(ROOT, _t, _f)): shutil.copy(os.path.join(ROOT, _t, _f), os.path.join(_d, _t, _f))   # 2026-10-03 甲⑤：timer_source 只给 api / ai
        os.makedirs(_o); io.open(os.path.join(_o, 'cents.js'), 'w').write('outside')
        shutil.rmtree(os.path.join(_d, 'cloudfunctions/export')); os.symlink(_o, os.path.join(_d, 'cloudfunctions/export'))
        _rw = subprocess.run([sys.executable, os.path.join(_d, 'tools', 'gen_shared.py')], capture_output=True, text=True)
        if _rw.returncode != 1 or io.open(os.path.join(_o, 'cents.js')).read() != 'outside': _bad76.append('生成脚本跟着软链写到了仓库外（退出码 ' + str(_rw.returncode) + '）')
    finally:
        shutil.rmtree(_d, ignore_errors=True); shutil.rmtree(_o, ignore_errors=True)
    # 和【七十五】LINK 是同一条断言：镜像都在 cloudfunctions/、miniprogram/ 下，那两棵树里任何软链【七十五】已经报红
    _out76 = [t for t in _g76.TARGETS if not t.startswith(('cloudfunctions/', 'miniprogram/'))]
    if _out76: _bad76.append('镜像目录不在【七十五】LINK 覆盖范围：' + '、'.join(_out76))
    if _e76: fail('共享函数镜像和正本对不上（改正本后跑 python3 tools/gen_shared.py，镜像不许手改）：' + '；'.join(_e76[:6]))
    elif _bad76: fail('【七十六】反证没红（闸是摆设）：' + '、'.join(_bad76))
    else:
        ok(f'{len(_g76.SOURCES)} 个正本 × {len(_g76.TARGETS)} 个运行时 = {_n76} 份镜像，生成头 SHA 和正文 SHA 都等于正本')
        ok(f'反证 {len(_cases76) + 1}/{len(_cases76) + 1} 照红（镜像手改、正本改了没重生成、镜像缺、手改头、镜像文件 / 镜像目录 / 正本换软链；生成脚本遇软链目录退出 1、不写仓库外）；镜像目录都在【七十五】LINK 覆盖范围内')
except Exception as _e:
    fail('【七十六】没跑起来：' + str(_e))

print('\n【七十七】lab/、tools/ 源码不写死仓库目录名（干净副本换个目录名演练照跑）')
# 2026-10-02 V1-0（审核）：mpreq.js 等原来写 resolve(__dirname,'../..') + '/小程序-新主体/…'，副本目录名一变 26 个演练 ENOENT。
# 一律从 __dirname 相对找仓库根；这里扫 lab/、tools/ 下 .js/.py/.sh 的非注释行，出现本仓库目录名（或「小程序-新主体」）就红。注释里的历史说明不算。
def _hc77(txt, names):
    hits = []
    for i, ln in enumerate(txt.split('\n'), 1):
        t = ln.strip()
        if not t or t.startswith(('//', '#', '*', '/*')): continue
        # 2026-10-10：按「整词」匹配。克隆目录叫 wcs 时，preflight 自己的 wcsc（开发者工具编译器）会被子串命中，七十七误报；
        # 目录名两侧不能紧挨字母数字下划线（路径分隔、引号、空格都算边界），中文名照旧。
        if any(_re0.search(r'(?<![A-Za-z0-9_])' + _re0.escape(n) + r'(?![A-Za-z0-9_])', ln) for n in names): hits.append(i)
    return hits
try:
    _nm77 = sorted({os.path.basename(ROOT), '小程序' + '-新主体'})   # 拆开写，免得本条自己命中
    _bad77 = []; _n77 = 0
    for _base in ('lab', 'tools'):
        for _r, _ds, _fs in os.walk(os.path.join(ROOT, _base)):
            _ds[:] = [d for d in _ds if d != 'node_modules' and not d.startswith(('_', '.'))]
            for _f in _fs:
                if not _f.endswith(('.js', '.py', '.sh')) or _f.startswith('.'): continue
                _p = os.path.join(_r, _f); _n77 += 1
                _h = _hc77(io.open(_p, encoding='utf-8', errors='replace').read(), _nm77)
                if _h: _bad77.append(os.path.relpath(_p, ROOT) + ':' + ','.join(map(str, _h[:3])))
    _q77 = '小程序' + '-新主体'
    _neg77 = [x for x, want in [("const R = require('path').resolve(__dirname, '../..') + '/" + _q77 + "/miniprogram';", True),
                                ("NEXT = os.path.join(HOME, 'Desktop', '" + _q77 + "')", True),
                                ("// 原来硬写着「" + _q77 + "」", False), ("const R = require('path').resolve(__dirname, '..');", False)]
              if bool(_hc77(x, _nm77)) != want]
    if _bad77: fail('源码写死了仓库目录名（改成从 __dirname 相对找仓库根）：' + '；'.join(_bad77[:8]))
    elif _neg77: fail('【七十七】反证不对：' + '；'.join(_neg77))
    else:
        ok(f'lab/、tools/ 下 {_n77} 个源码文件的非注释行都没有写死仓库目录名（{"、".join(_nm77)}）')
        ok('反证 4/4：写死的 require 路径、写死的 Desktop 路径照红，注释里的历史说明、相对写法不红')
except Exception as _e:
    fail('【七十七】没跑起来：' + repr(_e))

print('\n【七十八】五份机械清单（页面路由、api action、媒体调用点、盈亏消费者、库存消费者）和代码一致（tools/gen_lists.py --check 同一套比法）')
# 2026-10-03（审核【七十五】F2）：清单以前只在手跑 gen_lists 时才比，810e7d5 加了 qUnitCost 清单没跟上也没人知道。
# 比法：去掉头部 HEAD、把「文件:行号」的行号抹掉再比——action 集合、处理函数、分发方式、命中行数对不上判红；只有行号变了只告警。
# 盲区写在 tools/gen_lists.py 文件头（同一行改写再接 helper 分支、动态分发、跨行 / 别名调用都抓不到）。挪行导致同文件里两条的先后次序变了，按内容不同判红（要重跑生成）。
try:
    import importlib.util as _iu78
    _sp78 = _iu78.spec_from_file_location('_gen_lists78', os.path.join(ROOT, 'tools', 'gen_lists.py'))
    _gl78 = _iu78.module_from_spec(_sp78); _sp78.loader.exec_module(_gl78)
    _st78 = []; _txt78 = {}
    for _nm78, _f78 in _gl78.LISTS:
        _txt78[_nm78] = '\n'.join(_f78()) + '\n'
        _p78 = os.path.join(_gl78.OUT, _nm78)
        _st78.append((_nm78, _gl78.cmp_list(io.open(_p78, encoding='utf-8').read() if os.path.isfile(_p78) else '', _txt78[_nm78])))
    _a78 = _txt78['api-action.md']
    _hd78 = re.search(r'HEAD [^。]*。', _a78)
    _neg78 = [nm for nm, t, want in [
        ('action 改名', _a78.replace('| qUnitCost |', '| qUnitCostX |'), 'diff'),
        ('处理函数换了', _a78.replace('| actQUnitCost |', '| actQUnitCost2 |'), 'diff'),
        ('少一个 action', '\n'.join(l for l in _a78.split('\n') if not l.startswith('| qUnitCost |')), 'diff'),
        ('只有行号变了', re.sub(r'(index\.js):(\d+)', lambda m: m.group(1) + ':' + str(int(m.group(2)) + 3), _a78), 'lines'),
        ('只有 HEAD 变了', _a78.replace(_hd78.group(0), 'HEAD 0000000（工作区 miniprogram/cloudfunctions 有未提交改动）。') if _hd78 else '', 'same'),
    ] if _gl78.cmp_list(t, _a78) != want]
    if '| qUnitCost |' not in _a78 or '| actQUnitCost |' not in _a78: _neg78.append('反证样本 qUnitCost / actQUnitCost 不在清单里了，换一个')
    # 10-03 审核 c494c24 R12～R14：在副本里改 api/index.js 源码，清单必须跟着变（或该不变的不变）
    import tempfile as _tf78, shutil as _sh78
    _src78 = io.open(os.path.join(ROOT, 'cloudfunctions/api/index.js'), encoding='utf-8').read()
    _uc78 = "      case 'qUnitCost':"
    _R0_78 = _gl78.ROOT; _tmp78 = _tf78.mkdtemp(prefix='pf78-')
    try:
        for _fn78 in os.listdir(os.path.join(ROOT, 'cloudfunctions')):
            _ix78 = os.path.join(ROOT, 'cloudfunctions', _fn78, 'index.js')
            if os.path.isfile(_ix78):
                os.makedirs(os.path.join(_tmp78, 'cloudfunctions', _fn78)); _sh78.copyfile(_ix78, os.path.join(_tmp78, 'cloudfunctions', _fn78, 'index.js'))
        def _act78(src):
            io.open(os.path.join(_tmp78, 'cloudfunctions/api/index.js'), 'w', encoding='utf-8').write(src)
            _gl78.ROOT = _tmp78; _gl78._CL.clear()
            try: return '\n'.join(_gl78.actions()) + '\n'
            finally: _gl78.ROOT = _R0_78; _gl78._CL.clear()
        _b78 = _act78(_src78)
        _rx78 = lambda t, a, h: re.search(r'^\| ' + a + r' \| case \| 表内 \| [^|]+ \| ' + h + r' \|', t, re.M)
        for _nm78, _new78, _chk78 in [
            ('R12 往 WENXI_ALLOW 加已有 action', _src78.replace('const WENXI_ALLOW = [', "const WENXI_ALLOW = ['qMillStock', ", 1), lambda t: _gl78.cmp_list(_b78, t) == 'diff'),
            ('R12 往 GUEST_ALLOW 加已有 action', _src78.replace('const GUEST_ALLOW = [', "const GUEST_ALLOW = ['qMillStock', ", 1), lambda t: _gl78.cmp_list(_b78, t) == 'diff'),
            ('R13 同行第二个 case', _src78.replace(_uc78, "      case 'qUnitCost': case 'zzR13':", 1), lambda t: _rx78(t, 'zzR13', 'actQUnitCost') and _rx78(t, 'qUnitCost', 'actQUnitCost')),
            ('R14 行首 /* */ 后的 case', _src78.replace(_uc78, "      /* x */ case 'zzR14': return await actQUnitCost(me, event)\n" + _uc78, 1), lambda t: _rx78(t, 'zzR14', 'actQUnitCost')),
            ('R14 注释里的 case 不算', _src78.replace(_uc78, "      // case 'zzR14b': return await actQUnitCost(me, event)\n      /*\n      case 'zzR14c': return await actQUnitCost(me, event)\n      */\n" + _uc78, 1),
             lambda t: 'zzR14' not in t and _gl78.cmp_list(_b78, t) == 'lines'),
        ]:
            if _new78 == _src78: _neg78.append(_nm78 + '（锚点不在源码里了，换一个）'); continue
            if not _chk78(_act78(_new78)): _neg78.append(_nm78)
    finally:
        _gl78.ROOT = _R0_78; _gl78._CL.clear(); _sh78.rmtree(_tmp78, ignore_errors=True)
    _d78 = [n for n, s in _st78 if s == 'diff']; _l78 = [n for n, s in _st78 if s == 'lines']
    if _d78: fail('清单和代码对不上（跑 python3 tools/gen_lists.py 重新生成并提交）：' + '、'.join('docs/清单/' + n for n in _d78))
    elif _gl78.REV_MISS: fail('反向校验：权限 / 放行表里的动作名不在 action 清单里：' + '、'.join(_gl78.REV_MISS))
    elif _neg78: fail('【七十八】反证不对：' + '、'.join(_neg78))
    else:
        ok(f'五份清单内容和代码一致（{"、".join(n.replace(".md", "") for n, _ in _st78)}）；权限 / 放行表反向校验无漏')
        ok(f'反证 {10}/10：action 改名、处理函数换了、少一个 action 判红；只有行号变了只告警；只有 HEAD 变了算一致；R12 往 WENXI_ALLOW / GUEST_ALLOW 加已有 action 判红；R13 同行第二个 case 列出；R14 行首 /* */ 后的 case 列出、注释里的 case 不列')
    if _l78: print('  ⚠ 只有行号变了（内容一致，只告警；有空重跑 python3 tools/gen_lists.py 刷新）：' + '、'.join('docs/清单/' + n for n in _l78))
except Exception as _e:
    fail('【七十八】没跑起来：' + repr(_e))

print('\n【七十九】aitrade 运行副本与正本一致（tools/build_aitrade_runtime.py --check，2026-10-03 审核返修⑤）')
try:
    import subprocess as _sp79
    _o79 = _sp79.run(['python3', os.path.join(ROOT, 'tools', 'build_aitrade_runtime.py'), '--check'], cwd=ROOT, capture_output=True, text=True)
    if _o79.returncode == 0: ok((_o79.stdout or '').strip())
    else: fail('运行副本和正本对不上（跑 python3 tools/build_aitrade_runtime.py 重新生成并提交）：' + ((_o79.stdout or '') + (_o79.stderr or '')).strip())
except Exception as _e:
    fail('【七十九】没跑起来：' + repr(_e))

print('\n【八十】单位表只增不删：历史出现过的单位名，当前表里没有就必须在 ORG_RENAMED 登记新名（Z03 方案甲）')
# 2026-10-16 Z03：单位全称就是主键（stockOwner、orgUnit、授权表都存全称）。表里直接删名/改名而不迁移，旧单旧人旧寄存货就劈成两池。
# 规矩：lab/org_units_history.json 记曾出现过的全部单位名（只增不删）；orgunits.js 的 ORG_RENAMED 登记 旧名→新名，运维再跑 migrateOrgRename。
def _org80(src, hist):
    # hist：lab/org_units_history.json 的整个字典（names 曾出现过的全部名字，born 因改名诞生的 新名→旧名）
    errs = []
    names = hist.get('names', []); born = hist.get('born', {})
    m = re.search(r"const ORG_UNITS = \[(.*?)\];", src, re.S)
    units = re.findall(r"'([^']+)'", m.group(1)) if m else []
    mr = re.search(r"const ORG_RENAMED = \{(.*?)\};", src, re.S)
    ren = dict(re.findall(r"'([^']+)'\s*:\s*'([^']+)'", mr.group(1))) if mr else None
    if not units: errs.append('读不到 ORG_UNITS')
    if ren is None: errs.append('读不到 ORG_RENAMED（orgunits.js 要有 const ORG_RENAMED = {...};）')
    ren = ren or {}
    def final(o):
        t, n = ren[o], 0
        while t in ren and n < 20: t = ren[t]; n += 1
        return t
    for h in names:
        if h not in units and h not in ren: errs.append('单位「%s」历史上有过、现在 ORG_UNITS 里没有，ORG_RENAMED 也没登记新名（改名要登记旧名→新名并跑迁移）' % h)
    for o, n in ren.items():
        if final(o) not in units: errs.append('ORG_RENAMED 里「%s」的最终新名「%s」不在 ORG_UNITS 里' % (o, final(o)))
        if o in units: errs.append('ORG_RENAMED 里的旧名「%s」还在 ORG_UNITS 里（旧名该从表里去掉）' % o)
        if o not in names: errs.append('ORG_RENAMED 里的旧名「%s」不在历史清单里' % o)
        # 防误并：新名必须是因这次改名才诞生的（born 里登记 新名→旧名）；原本就在用／用过的单位（在 names 里却不在 born 里）不许当新名
        if n not in born: errs.append('ORG_RENAMED 里「%s」→「%s」：新名不是因这次改名诞生的（lab/org_units_history.json 的 born 里没有「%s」）；若「%s」本来就是在用的单位，这会把两个单位并成一个' % (o, n, n, n))
    fin = {}
    heads = [o for o in ren if o not in ren.values()]   # 链式 A→B→C 里 B 是中间名，只数链头
    for o in heads:
        f = final(o)
        if f in fin: errs.append('「%s」和「%s」改成了同一个最终新名「%s」，会并池' % (fin[f], o, f))
        fin[f] = o
    for u in units:
        if u not in names: errs.append('单位「%s」是新增的，没追加进 lab/org_units_history.json' % u)
    for n, o in born.items():
        if n not in names or o not in names: errs.append('born 里的「%s」←「%s」有一头不在 names 里' % (n, o))
    if len(set(units)) != len(units): errs.append('ORG_UNITS 有重名')
    msh = re.search(r"const ORG_SHORT = \{(.*?)\};", src, re.S)
    shorts = dict(re.findall(r"'([^']+)'\s*:\s*'([^']+)'", msh.group(1))) if msh else None
    if shorts is None: errs.append('读不到 ORG_SHORT（orgunits.js 要有 const ORG_SHORT = {...};）')
    for u in units:
        if shorts is not None and not shorts.get(u): errs.append('单位「%s」在 ORG_SHORT 里没有简称（订阅消息标题和范围小标要用；改名/新增时同步补）' % u)
    # FULL_UNITS（公司领导、贸易分公司）：手写的名字，必须都在 ORG_UNITS 里；改名的旧名新名都不许是它们
    mt = re.search(r"const TOP_UNIT = '([^']+)'", src)
    mf = re.search(r"const FULL_UNITS = \[(.*?)\];", src, re.S)
    full = []
    if mf:
        for tok in [t.strip() for t in mf.group(1).split(',') if t.strip()]:
            full.append(mt.group(1) if (tok == 'TOP_UNIT' and mt) else tok.strip("'"))
    else: errs.append('读不到 FULL_UNITS')
    for fu in full:
        if fu not in units: errs.append('FULL_UNITS 里的「%s」不在 ORG_UNITS 里（改了名会误降权）' % fu)
    for o, n in ren.items():
        for x in (o, n, final(o)):
            if x in full: errs.append('ORG_RENAMED 里「%s」→「%s」牵涉 FULL_UNITS 的「%s」（改名后会误降权，或别的单位改成这个名字就拿到全公司权限）' % (o, n, x))
    # orgunits.js 里的 ORG_EVER／ORG_BORN 要和 json 一致（迁移动作用的是它们）
    me_ = re.search(r"const ORG_EVER = \[(.*?)\];", src, re.S)
    ever = re.findall(r"'([^']+)'", me_.group(1)) if me_ else None
    if ever is None: errs.append('读不到 ORG_EVER')
    elif ever != names: errs.append('orgunits.js 的 ORG_EVER 和 lab/org_units_history.json 的 names 不一致')
    mb = re.search(r"const ORG_BORN = \{(.*?)\};", src, re.S)
    bn = dict(re.findall(r"'([^']+)'\s*:\s*'([^']+)'", mb.group(1))) if mb else None
    if bn is None: errs.append('读不到 ORG_BORN')
    elif bn != born: errs.append('orgunits.js 的 ORG_BORN 和 lab/org_units_history.json 的 born 不一致')
    return errs
try:
    _src80 = io.open('utils/orgunits.js', encoding='utf-8').read()
    _h80 = json.load(io.open(os.path.join(ROOT, 'lab', 'org_units_history.json'), encoding='utf-8'))
    _n80 = _h80['names']
    _e80 = _org80(_src80, _h80)
    for _x in _e80: fail(_x)
    if not _e80: ok('当前单位表 %d 项、历史清单 %d 项，一致（改名对照表现为 %s）；FULL_UNITS、ORG_SHORT、ORG_EVER／ORG_BORN 都对得上' % (len(re.findall(r"'([^']+)'", re.search(r"const ORG_UNITS = \[(.*?)\];", _src80, re.S).group(1))), len(_n80), re.search(r"const ORG_RENAMED = (\{.*?\});", _src80, re.S).group(1)))
    _u0, _u1 = _n80[0], _n80[1]; _nn = _u0 + '改'
    def _d(**kw):
        d = {'names': list(_n80), 'born': {}}; d.update(kw); return d
    def _drop(sx, u): return sx.replace("'" + u + "',", "", 1)
    def _reg(sx, o, n): return sx.replace("const ORG_RENAMED = {};", "const ORG_RENAMED = {'" + o + "': '" + n + "'};")
    def _ever(sx, names, born):   # 同步 ORG_EVER／ORG_BORN（模拟「正确登记」）
        sx = re.sub(r"const ORG_EVER = \[.*?\];", "const ORG_EVER = [" + ",".join("'%s'" % x for x in names) + "];", sx, 1, flags=re.S)
        return re.sub(r"const ORG_BORN = \{.*?\};", "const ORG_BORN = {" + ",".join("'%s':'%s'" % kv for kv in born.items()) + "};", sx, 1, flags=re.S)
    _good = _ever(_reg(_drop(_src80, _u0).replace("'" + _u1 + "',", "'" + _u1 + "','" + _nn + "',", 1).replace("const ORG_SHORT = {", "const ORG_SHORT = { '" + _nn + "': '新简',", 1), _u0, _nn), _n80 + [_nn], {_nn: _u0})
    _cases80 = [
        ('当前真实状态', _src80, _h80, False),
        ('删名不登记', _drop(_src80, _u0), _h80, True),
        ('改名且正确登记（新名进 names 和 born、有简称）', _good, _d(names=_n80 + [_nn], born={_nn: _u0}), False),
        ('登记了但新名不在表里', _reg(_drop(_src80, _u0), _u0, '不存在的新单位'), _h80, True),
        ('新增单位但历史清单没跟上', _src80.replace("'" + _u0 + "',", "'" + _u0 + "','新增测试单位',", 1), _h80, True),
        ('旧名登记了却还留在表里', _reg(_src80, _u0, _u1), _h80, True),
        ('误并：新名是原本在用的单位', _reg(_drop(_src80, _u0), _u0, _u1), _h80, True),
        ('误并：两个旧名改成同一个新名', _good.replace("const ORG_RENAMED = {'" + _u0 + "': '" + _nn + "'};", "const ORG_RENAMED = {'" + _u0 + "': '" + _nn + "','" + _u1 + "': '" + _nn + "'};"), _d(names=_n80 + [_nn], born={_nn: _u0}), True),
        ('FULL_UNITS 里的名字不在 ORG_UNITS 里', _drop(_src80, '贸易分公司'), _h80, True),
        ('FULL_UNITS 名字被当旧名改掉', _reg(_good.replace("'" + _u0 + "',", "'" + _u0 + "',", 1), '贸易分公司', _nn), _d(names=_n80 + [_nn], born={_nn: '贸易分公司'}), True),
        ('FULL_UNITS 名字被当新名', _good.replace("'" + _nn + "'", "'公司领导'"), _d(names=_n80 + ['公司领导'], born={'公司领导': _u0}), True),
    ]
    _good80 = 0
    for _nm, _s, _h, _wantbad in _cases80:
        _r = _org80(_s, _h)
        if bool(_r) == _wantbad: _good80 += 1
        else: fail('【八十】闸的反证没过：%s（应%s，实际%s：%s）' % (_nm, '红' if _wantbad else '绿', '红' if _r else '绿', (_r or [''])[0][:60]))
    if _good80 == len(_cases80): ok('内置正反例 %d/%d：删名不登记红；正确登记绿；新名不在表里红；新增没进历史红；旧名还在表里红；误并（新名是在用单位／两旧名同新名）红；FULL_UNITS 缺名／被改名红' % (_good80, len(_cases80)))
except Exception as _e:
    fail('【八十】没跑起来：' + repr(_e))

# ---- 问113-J：三条只告警的新检查（只告警不拦，不改动上面任何探针）----
try:
    import subprocess as _sp113
    _files113 = [f for f in _sp113.check_output(['git', 'ls-files', '--', '*.wxml', '*.wxss'], universal_newlines=True).split('\n') if f and not f.startswith(('pages/wxtask/', 'pages/millstock/', 'custom-tab-bar/'))]
    _w113 = {'解释性文本': [], '嵌套圆角': [], '非 250ms 新动效': []}
    # 1) 解释性文本：wxml 里教人怎么填、解释规则的句子
    _exp113 = re.compile(r'>\s*(提示|说明|注意|注)[：:]|>\s*[^<>{}]{0,12}(请先|请在|请按|需先|可点击|点击.{0,6}可以|填写时|格式为)[^<>{}]*<')
    for _f in _files113:
        if _f.endswith('.wxml'):
            _t = _re.sub(r'<!--.*?-->', '', io.open(_f, encoding='utf-8').read(), flags=_re.S)
            _n = len(_exp113.findall(_t))
            if _n: _w113['解释性文本'].append('%s×%d' % (_f, _n))
    # 2) 嵌套圆角：后代选择器 .a .b 两层都带 border-radius 且内层 ≥ 16rpx
    _rule113 = re.compile(r'([^{}@]+)\{([^{}]*)\}')
    for _f in _files113:
        if _f.endswith('.wxss'):
            _t = _re.sub(r'/\*.*?\*/', '', io.open(_f, encoding='utf-8').read(), flags=_re.S)
            _rad = set()
            for _s, _b in _rule113.findall(_t):
                if re.search(r'border-radius:\s*[1-9]', _b):
                    for _x in _s.split(','): _rad.add(_x.strip())
            _n = 0
            for _s, _b in _rule113.findall(_t):
                _m = re.search(r'border-radius:\s*(\d+)rpx', _b)
                if not _m or int(_m.group(1)) < 16: continue
                for _x in _s.split(','):
                    _p = _x.strip().split()
                    if len(_p) == 2 and _p[0].startswith('.') and _p[0] in _rad and ':' not in _p[0]: _n += 1
            if _n: _w113['嵌套圆角'].append('%s×%d' % (_f, _n))
    # 3) 非 250ms 新动效：每个文件里非 250ms/非令牌的 transition／animation 时长个数，超过 lab/_ref/motion_allow.txt 登记数就告警
    _allow113 = {}
    _ap = os.path.join(ROOT, 'lab', '_ref', 'motion_allow.txt')
    if os.path.exists(_ap):
        for _l in io.open(_ap, encoding='utf-8'):
            _l = _l.strip()
            if _l and not _l.startswith('#'):
                _k, _, _v = _l.rpartition(' ')
                _allow113[_k] = int(_v)
    for _f in _files113:
        if _f.endswith('.wxss') and not _f.startswith('pages/register/'):
            _t = _re.sub(r'/\*.*?\*/', '', io.open(_f, encoding='utf-8').read(), flags=_re.S)
            _n = 0
            for _m in _re.finditer(r'(?<![-\w])(transition|animation)\s*:\s*([^;}]*)', _t):
                _v = _m.group(2)
                if _v.strip() in ('none', 'var(--pr)', 'var(--rl)') or 'reduce' in _v: continue
                if _re.search(r'250ms\s+ease-out', _v): continue
                _n += 1
            if _n > _allow113.get(_f, 0): _w113['非 250ms 新动效'].append('%s 实 %d 登记 %d' % (_f, _n, _allow113.get(_f, 0)))
    for _k, _v in _w113.items():
        if _v: print('  ! 【问113-J 告警】%s：%d 处（%s%s）' % (_k, len(_v), '；'.join(_v[:5]), '…' if len(_v) > 5 else ''))
        else: print('  ✓ 【问113-J】%s：无新增' % _k)
except Exception as _e:
    print('  ! 【问113-J】告警检查没跑起来：' + repr(_e))

# ---- 问113-F1／G／H：三份常驻守卫（只增不减；各自含反证，红即拦）----
for _g113 in ('chk_color.js', 'chk_shadow.js', 'chk_font.js', 'chk_tokens.js'):
    try:
        _r113 = subprocess.run(['node', os.path.join('..', 'lab', _g113)], capture_output=True, text=True, timeout=300, env=dict(os.environ, UNITSTOCK_LEGACY_NEW='1'))
        _last113 = (_r113.stdout.strip().split('\n') or [''])[-1]
        if _r113.returncode == 0: ok('【问113】%s：%s' % (_g113, _last113))
        else: fail('【问113】%s 红：%s' % (_g113, '；'.join(l.strip() for l in _r113.stdout.split('\n') if '✗' in l)[:300]))
    except Exception as _e:
        fail('【问113】%s 没跑起来：%r' % (_g113, _e))

# ---- 问377（原问316 守卫改钉）：问AI输入条几何守卫（单行细条：＋／输入／发送同一行同中线、单行高 ≤96、多行向上长贴底、无缩放角；含反证）----
try:
    _r316 = subprocess.run(['node', os.path.join('..', 'lab', 'd4001_q316_inputbar_geometry.js')], capture_output=True, text=True, timeout=300, env=dict(os.environ, UNITSTOCK_LEGACY_NEW='1'))
    _last316 = (_r316.stdout.strip().split('\n') or [''])[-1]
    if _r316.returncode == 0: ok('【问316】d4001 输入条几何：%s' % _last316)
    else: fail('【问316】d4001 红：%s' % '；'.join(l.strip() for l in _r316.stdout.split('\n') if '❌' in l)[:300])
except Exception as _e:
    fail('【问316】d4001 没跑起来：%r' % (_e,))

# ---- 问398：全树相对路径必须解析到存在的文件（旧闸 _res74 对解析不到的引用静默丢弃，搬目录后断路径一路绿；本闸断一条就红，含反证）----
try:
    import tempfile, shutil, importlib.util as _ilu
    _sp398 = _ilu.spec_from_file_location('chk_relpath', os.path.join(ROOT, 'lab', 'chk_relpath.py'))
    _m398 = _ilu.module_from_spec(_sp398); _sp398.loader.exec_module(_m398)
    _b398 = _m398.scan(os.path.abspath('.'))
    if _b398: fail('【问398】相对路径断了 %d 处：%s' % (len(_b398), '；'.join(_b398[:5])))
    else: ok('【问398】全 miniprogram 树相对路径（require/import、usingComponents、wxml import/include/wxs、wxss @import、app.json 页面）均解析到存在的文件')
    # 反证：在临时树里各造一条断路径，必须红；对应的好路径必须绿
    _t398 = tempfile.mkdtemp(prefix='pf398_')
    try:
        _cases398 = [
            ('pages/a/index.js', "require('../../utils/nope.js')", "require('../../utils/ok.js')"),
            ('pages/a/index.json', '{"usingComponents":{"x":"../../components/nope/index"}}', '{"usingComponents":{"x":"../../components/ok/index"}}'),
            ('pages/a/index.wxml', '<import src="../../nope.wxml"/>', '<import src="../../ok.wxml"/>'),
            ('pages/a/index.wxss', "@import '../../nope.wxss';", "@import '../../ok.wxss';"),
        ]
        for _rel398, _badtxt, _goodtxt in _cases398:
            shutil.rmtree(_t398); os.makedirs(os.path.join(_t398, 'pages/a')); os.makedirs(os.path.join(_t398, 'utils')); os.makedirs(os.path.join(_t398, 'components/ok'))
            for _f398 in ('utils/ok.js', 'components/ok/index.json', 'components/ok/index.js', 'components/ok/index.wxml', 'ok.wxml', 'ok.wxss'):
                io.open(os.path.join(_t398, _f398), 'w', encoding='utf-8').write('{}' if _f398.endswith('.json') else '')
            for _txt398, _want398 in ((_badtxt, True), (_goodtxt, False)):
                io.open(os.path.join(_t398, _rel398), 'w', encoding='utf-8').write(_txt398)
                if bool(_m398.scan(_t398)) != _want398: fail('【问398】闸的反证没过：%s（应%s）' % (_rel398, '红' if _want398 else '绿'))
    finally:
        shutil.rmtree(_t398, ignore_errors=True)
except Exception as _e:
    fail('【问398】没跑起来：' + repr(_e))


# ---- 问394-5：留出基线不降（静态：sha＋对照 git 参照基线的分数地板；含反证，不跑真模型）----
try:
    _r394 = subprocess.run(['node', os.path.join('..', 'lab', 'd5441_q394_heldout_floor.js')], capture_output=True, text=True, timeout=120, env=dict(os.environ, UNITSTOCK_LEGACY_NEW='1'))
    _last394 = (_r394.stdout.strip().split('\n') or [''])[-1]
    if _r394.returncode == 0: ok('【问394】留出基线不降：%s' % _last394)
    else: fail('【问394】留出基线下降或被改：%s' % '；'.join(l.strip() for l in _r394.stdout.split('\n') if '失败' in l)[:300])
except Exception as _e:
    fail('【问394】留出基线不降没跑起来：%r' % (_e,))

# ---- 清红三1102 项C：问393 货源闸旧前端回 UPDATE_MSG（d5430）、问396-A 类别色点含库龄分档（d5470）常驻；各自含撤修反证，红即拦 ----
for _q, _d in (('问393', 'd5430_r385_g3.js'), ('问396', 'd5470_q396a_cat_dots.js')):
    try:
        _rq = subprocess.run(['node', os.path.join('..', 'lab', _d)], capture_output=True, text=True, timeout=120, env=dict(os.environ, UNITSTOCK_LEGACY_NEW='1'))
        _lastq = (_rq.stdout.strip().split('\n') or [''])[-1]
        if _rq.returncode == 0: ok('【%s】%s：%s' % (_q, _d, _lastq))
        else: fail('【%s】%s 红：%s' % (_q, _d, '；'.join(l.strip() for l in _rq.stdout.split('\n') if ('❌' in l or l.startswith('红 ') or l.startswith('反证 '))) [:300] or _lastq))
    except Exception as _e:
        fail('【%s】%s 没跑起来：%r' % (_q, _d, _e))

# ---- 问1025：贸易两账判据 twobooks.js 三份（api／settle／export）逐字一致 ----
_tb = [io.open(os.path.join('..', 'cloudfunctions', _x, 'twobooks.js'), 'rb').read() for _x in ('api', 'settle', 'export')]
if _tb[0] == _tb[1] == _tb[2]: ok('【问1025】twobooks.js 三份逐字一致（api／settle／export）')
else: fail('【问1025】twobooks.js 三份分叉：贸易两账判据要同一份（改一份就三份一起改）')

# ---- 问1028（＝问992）：浅青底上不许青字（d7381 常驻，含自检）；红即拦 ----
try:
    _r1028 = subprocess.run(['node', os.path.join('..', 'lab', 'd7381_q1028_no_teal_on_teal.js')], capture_output=True, text=True, timeout=120)
    _l1028 = (_r1028.stdout.strip().split('\n') or [''])[-1]
    if _r1028.returncode == 0: ok('【问1028】d7381_q1028_no_teal_on_teal.js：%s' % _l1028)
    else: fail('【问1028】d7381 红：%s' % '；'.join(l.strip() for l in _r1028.stdout.split('\n') if '✗' in l)[:300])
except Exception as _e:
    fail('【问1028】d7381 没跑起来：%r' % (_e,))

# ---- 问1029／问1004-36／问1025：静态演练常驻（d7384 单号整行与报表列单位、d7386 对账带 book 与 custbook 窄屏、d7387 账本按岗位＋单位）；红即拦 ----
for _q, _d in (('问1029', 'd7384_q996_998_static.js'), ('问1004-36', 'd7386_q1004_36_70_static.js'), ('问1025', 'd7387_q1025_books_by_post_unit.js'), ('问1030', 'd7389_q1030_export_org_by_book.js'), ('问1029-15', 'd7390_q1029_15_unit_wording.js'), ('问1004-35／128', 'd7380_q1004_35_no_handwritten_unit_names.js'), ('问1063～1066', 'd7470_q1063_prices_brief.js'), ('问1004-69 顺序', 'd7471_q1004_69_order.js'), ('问1067 看板滚动条', 'd7472_q1067_tick.js')):
    try:
        _rq = subprocess.run(['node', os.path.join('..', 'lab', _d)], capture_output=True, text=True, timeout=120, env=dict(os.environ, UNITSTOCK_LEGACY_NEW='1'))
        _lastq = (_rq.stdout.strip().split('\n') or [''])[-1]
        if _rq.returncode == 0: ok('【%s】%s：%s' % (_q, _d, _lastq))
        else: fail('【%s】%s 红：%s' % (_q, _d, '；'.join(l.strip() for l in _rq.stdout.split('\n') if '✗' in l)[:300] or _lastq))
    except Exception as _e:
        fail('【%s】%s 没跑起来：%r' % (_q, _d, _e))

# ---- 问499 修补三 1103：单据读取的全公司判定 orgdoc.js 三份（api／ai／export）逐字一致；d5912／d5913 常驻（各含撤修反证），红即拦 ----
_od = [io.open(os.path.join('..', 'cloudfunctions', _x, 'orgdoc.js'), 'rb').read() for _x in ('api', 'ai', 'export')]
if _od[0] == _od[1] == _od[2]: ok('【问499】orgdoc.js 三份逐字一致（api／ai／export）')
else: fail('【问499】orgdoc.js 三份分叉：单据全公司判定要同一份（改一份就三份一起改）')
for _q, _d in (('问499', 'd5912_q499_doc_scope_by_unit.js'), ('问499', 'd5913_q499_reqid_after_auth_rest.js')):
    try:
        _rq = subprocess.run(['node', os.path.join('..', 'lab', _d)], capture_output=True, text=True, timeout=120, env=dict(os.environ, UNITSTOCK_LEGACY_NEW='1'))
        _lastq = (_rq.stdout.strip().split('\n') or [''])[-1]
        if _rq.returncode == 0: ok('【%s】%s：%s' % (_q, _d, _lastq))
        else: fail('【%s】%s 红：%s' % (_q, _d, _lastq))
    except Exception as _e:
        fail('【%s】%s 没跑起来：%r' % (_q, _d, _e))

# ---- 问499 审核退回 11-04：额度判据 AI 端（ai/fundgate.js）与 api fundSeeOk 同口径；周报 fundSee 两份一致 ----
try:
    _fg = subprocess.run(['node', '-e', "const g=require('../cloudfunctions/ai/fundgate.js').fundSeeOk;const t=[[{role:'admin'},1],[{role:'boss',orgUnit:'公司领导'},1],[{role:'boss',orgUnit:'贸易分公司'},1],[{role:'boss',orgUnit:''},0],[{role:'boss'},0],[{role:'boss',orgUnit:'集采分公司'},0],[{role:'boss',orgUnit:'物资贸易总部'},0],[{role:'boss',orgUnit:'电商分公司'},0],[{role:'sales',orgUnit:'公司领导'},0],[null,0]];const bad=t.filter(x=>!!g(x[0])!==!!x[1]);console.log(bad.length?'不一致 '+JSON.stringify(bad):'ok')"], capture_output=True, text=True, timeout=30)
    _api = io.open(os.path.join('..', 'cloudfunctions', 'api', 'index.js'), encoding='utf-8').read()
    _pin = "(String(me.orgUnit || '') !== '' && OU.isFullUnit(String(me.orgUnit || '')))" in _api and 'function fundSeeOk(me)' in _api
    # 问543-9：额度判据删 _bookView 死分支；员工合成的 _fullView 视角必须拦下
    _fl = [l for l in _api.split('\n') if l.startswith('function fundSeeOk(me)')]
    _pin = _pin and len(_fl) == 1 and '_bookView' not in _fl[0] and "me.role !== 'boss' || me._fullView) return false" in _fl[0]
    _w = [io.open(os.path.join('..', 'cloudfunctions', _x, 'weeklyreport.js'), 'rb').read() for _x in ('api', 'ai')]
    if _fg.stdout.strip() == 'ok' and _pin and _w[0] == _w[1]: ok('【问499】额度判据 api fundSeeOk 与 ai fundgate 同口径（空单位、寄存账单位不给），周报 fundSee 两份一致')
    else: fail('【问499】额度判据 api／ai 口径分叉：%s；api 钉住=%s；周报两份一致=%s' % (_fg.stdout.strip()[:200], _pin, _w[0] == _w[1]))
except Exception as _e:
    fail('【问499】额度判据同口径检查没跑起来：%r' % (_e,))

# ---- 问679／问597：全站按压曲线 d2561 不比基线多红（基线 13 处旧红：pages/stock 1、aiask 1、unitstock 11；只许缩不许涨，清单外的红即判红）----
_D2561_KNOWN = (('pages/stock/', 1), ('pages/aiask/', 1), ('pages/unitstock/', 11))
try:
    _r2561 = subprocess.run(['node', os.path.join('..', 'lab', 'd2561_press_curves.js')], capture_output=True, text=True, timeout=300, env=dict(os.environ, UNITSTOCK_LEGACY_NEW='1'))
    _reds = [l.strip()[2:].strip() for l in _r2561.stdout.split('\n') if l.strip().startswith('✗')]
    _cnt = dict((k, 0) for k, _ in _D2561_KNOWN); _extra = []
    for _l in _reds:
        _k = [k for k, _n in _D2561_KNOWN if _l.startswith(k)]
        if _k: _cnt[_k[0]] += 1
        else: _extra.append(_l[:60])
    _over = [k for k, n in _D2561_KNOWN if _cnt[k] > n]
    if _extra or _over: fail('【问679】d2561 按压曲线出现基线外的红：清单外 %s；超额 %s' % (_extra[:5], _over))
    elif not _reds and _r2561.returncode != 0: fail('【问679】d2561 非零退出却无红行，没跑完整')
    else: ok('【问679】d2561 按压曲线：旧红 %d 处（上限 13，均在 stock／aiask／unitstock 已知清单内），无新增' % len(_reds))
except Exception as _e:
    fail('【问679】d2561 没跑起来：%r' % (_e,))

# ---- 问1090-03：演练临时目录不留残渣（静态＋动态反证）----
# 背景：lab/ 里一百多份演练用 mkdtemp／os.tmpdir() 建临时目录，有的根本不清，有 finally 的遇 perl alarm 的 SIGALRM／SIGTERM 被杀时 finally 也不跑，
#   系统临时目录（/var/folders/…/T）一天天涨。规矩：建临时目录的文件必须经共享模块 lab/_tmpclean.js（JS）／lab/_tmpclean.py（Python），
#   或有等价三件套（退出时清＋SIGALRM 等信号处理＋清完再按原信号退出）；shell 用 trap EXIT＋ALRM／TERM。
# 静态：扫 lab/、tools/ 下 .js .py .sh 的非注释行，出现建临时目录／文件的写法（mkdtemp、os.tmpdir()、tempfile.、gettempdir、mktemp）而不合规，就红。
#   清单外新增即红；清单内是「有意落地、不是垃圾」的（用户要的报告、长期编译缓存），逐条写原因。
# 动态：起探针子进程（建临时目录后睡眠；JS 版另有看门狗兜 SIGKILL 和孤儿后代）：正常退出、未捕获异常、SIGALRM、SIGTERM 四种死法各断言残留 0、退出状态不被吞（被信号杀仍是被该信号杀）；
#   再起一个故意绕过共享模块的探针被 SIGALRM 杀，断言残留 1（检查「能红」的反证），随后手清；再造假树断言静态检查对各类违规必红、对合规必不红。
_X85_EXEMPT = {
    'lab/d869_wenxi_untouched.js': '闻喜库冻结探针，自带哈希钉（W5_REVIEWED）；正常路径自己 rmSync 清临时目录，接入共享模块要重钉，未经审核批准不动（问1090-03 审核令）',
    'lab/d2927_q090_style_rules.js': '样式规则探针，自带登记（24 项）；正常路径自己清临时目录，接入共享模块会让登记项红，未经审核批准不动（问1090-03 审核令）',
    'lab/_unitstock_pin.js': '冻结哈希钉文件（对 ff8f10aa 逐行登记），不改；只在 d2198 内被 require；两个小文件写后即同步 unlink（毫秒级窗口），改它会动冻结钉，未经审核批准不动（问1090-03 审核令）',
    'lab/fastrun.js': '长期编译缓存目录（lab-compile-cache-<uid>），有意跨次复用、不是演练残渣',
    'tools/parallel_compare.js': '缺省把对比报告落在系统临时目录供人取走（报告是产物不是垃圾），--out 可改',
    'tools/variant_scan.js': '缺省把扫描报告落在系统临时目录供人取走（报告是产物不是垃圾），--out 可改',
}
_X85_PAT = re.compile(r"mkdtemp|\btmpdir\s*\(|\btempfile\.|\bgettempdir\b|\bmktemp\b|\bimport\s+tempfile|\bTemporaryDirectory\b")
def _x85_code(txt, ext):
    if ext == '.js':
        txt = re.sub(r'(?m)^[ \t]*//[^\n]*', '', txt)   # 先去整行注释，免得注释里的 stock/** 被当成块注释开头
        txt = re.sub(r'/\*[\s\S]*?\*/', '', txt)
        return re.sub(r'(^|[^:\'"`\\])//[^\n]*', r'\1', txt)
    if ext == '.py':
        txt = re.sub(r'"""[\s\S]*?"""', '', txt)
        return re.sub(r'(^|\s)#[^\n]*', r'\1', txt)
    return '\n'.join(l for l in txt.split('\n') if not l.lstrip().startswith('#'))
def _x85_ok(code, ext):
    if ext == '.js':
        return bool(re.search(r"require\(\s*['\"](\./|\.\./)_tmpclean(\.js)?['\"]\s*\)", code)) or ("on('exit'" in code and 'SIGALRM' in code)
    if ext == '.py':
        return bool(re.search(r"^\s*import\s+_tmpclean\b", code, re.M)) or ('atexit' in code and 'SIGALRM' in code)
    return bool(re.search(r"\btrap\b[^\n]*\bEXIT\b", code)) and bool(re.search(r"\btrap\b[^\n]*\b(ALRM|SIGALRM)\b", code))
def _x85_scan(root, exempt=None):
    exempt = _X85_EXEMPT if exempt is None else exempt
    bad_ = []
    for top in ('lab', 'tools'):
        for dp, dn, fn in os.walk(os.path.join(root, top)):
            dn[:] = [d for d in dn if d not in ('node_modules', '.git', 'render_out', 'miniprogram_npm')]
            for n in fn:
                ext = os.path.splitext(n)[1]
                if ext not in ('.js', '.py', '.sh') or n in ('_tmpclean.js', '_tmpclean.py'):
                    continue
                rel = os.path.relpath(os.path.join(dp, n), root).replace(os.sep, '/')
                if rel in exempt:
                    continue
                try:
                    code = _x85_code(io.open(os.path.join(dp, n), encoding='utf-8', errors='replace').read(), ext)
                except OSError:
                    continue
                if _X85_PAT.search(code) and not _x85_ok(code, ext):
                    bad_.append(rel)
    return sorted(bad_)
def _x85_probe_run(node_src, mode, workdir, use_mod, sig=None):
    import subprocess as _sp, signal as _sg, time as _tm
    pf = os.path.join(workdir, 'probe_%s_%s.js' % (mode, 'mod' if use_mod else 'raw'))
    mod = os.path.join(ROOT, 'lab', '_tmpclean.js').replace('\\', '\\\\')
    io.open(pf, 'w', encoding='utf-8').write(node_src % {'MOD': ("require('%s');" % mod) if use_mod else '', 'MODE': mode})
    p = _sp.Popen(['node', pf], stdout=_sp.PIPE, stderr=_sp.PIPE, universal_newlines=True)
    d = p.stdout.readline().strip()
    if sig is not None:
        _tm.sleep(0.2); p.send_signal(sig)
    try: p.communicate(timeout=30)
    except _sp.TimeoutExpired:
        p.kill(); p.communicate()
    if d and use_mod:   # 被信号杀时由看门狗在约 1 秒内清，最多等 10 秒
        _t0 = _tm.time()
        while os.path.exists(d) and _tm.time() - _t0 < 10: _tm.sleep(0.2)
    return d, p.returncode, os.path.exists(d) if d else None
_X85_PROBE = r"""%(MOD)s
const fs = require('fs'), os = require('os'), path = require('path');
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pf85probe-')); fs.writeFileSync(path.join(d, 'a.txt'), 'x');
console.log(d);
if ('%(MODE)s' === 'throw') throw new Error('probe boom');
if ('%(MODE)s' === 'exit') process.exit(3);
if ('%(MODE)s' === 'sleep') setTimeout(function () {}, 60000);
"""
try:
    import signal as _sg85, tempfile as _tf85, shutil as _sh85
    _w85 = _tf85.mkdtemp(prefix='pf85w-')
    _bad85 = []
    try:
        _st = _x85_scan(ROOT)
        if _st: _bad85.append('建临时目录却没经共享模块（也无等价三件套）：%s' % '、'.join(_st[:12]))
        _cases = (('ok', None, 0), ('throw', None, 1), ('exit', None, 3), ('sleep', _sg85.SIGALRM, -_sg85.SIGALRM), ('sleep', _sg85.SIGTERM, -_sg85.SIGTERM), ('sleep', _sg85.SIGINT, -_sg85.SIGINT))
        for _m, _sig, _rc in _cases:
            _d, _r, _ex = _x85_probe_run(_X85_PROBE, _m, _w85, True, _sig)
            if _ex or _r != _rc or not _d: _bad85.append('探针 %s%s：残留=%s 退出状态=%s（应 %s）' % (_m, '' if _sig is None else '+信号%d' % _sig, _ex, _r, _rc))
            elif _ex: _sh85.rmtree(_d, ignore_errors=True)
        # Python 版共享模块：SIGALRM 杀带子进程的 Python 探针，目录和后代进程都不留
        import subprocess as _sp85, time as _tm85
        _pp = _sp85.Popen([sys.executable, '-c', "import sys; sys.path.insert(0, %r); import _tmpclean, tempfile, subprocess; d = tempfile.mkdtemp(prefix='pf85probe-'); print(d, flush=True); subprocess.run(['sleep', '30'])" % os.path.join(ROOT, 'lab')], stdout=_sp85.PIPE, universal_newlines=True)
        _pd = _pp.stdout.readline().strip(); _tm85.sleep(0.5); _pp.send_signal(_sg85.SIGALRM); _pp.wait()
        if not _pd or os.path.exists(_pd) or _pp.returncode != -_sg85.SIGALRM: _bad85.append('Python 探针 SIGALRM：残留=%s 退出状态=%s' % (os.path.exists(_pd) if _pd else None, _pp.returncode))
        if _pd: _sh85.rmtree(_pd, ignore_errors=True)
        # 反证一：绕过共享模块的探针被 SIGALRM 杀必须留下残渣（否则上面的「残留 0」不说明任何事）
        _d, _r, _ex = _x85_probe_run(_X85_PROBE, 'sleep', _w85, False, _sg85.SIGALRM)
        if _d: _tf = _tmpclean.track(_d)
        if not _ex: _bad85.append('反证失效：绕过共享模块的探针被 SIGALRM 杀后居然没有残渣，说明探针测不出东西')
        if _d: _sh85.rmtree(_d, ignore_errors=True)
        # 反证二：静态检查对各类违规必红、合规必不红
        _ft = os.path.join(_w85, 'fake')
        for _rel, _txt in (
            ('lab/bad1.js', "const fs=require('fs'),os=require('os');fs.mkdtempSync(os.tmpdir()+'/x');\n"),
            ('lab/bad2.py', "import tempfile\ntempfile.mkdtemp()\n"),
            ('tools/bad3.sh', "T=$(mktemp -d)\necho $T\n"),
            ('lab/bad4.js', "// require('./_tmpclean.js')\nrequire('os').tmpdir();\n"),
            ('lab/good1.js', "require('./_tmpclean.js');\nrequire('os').tmpdir();\n"),
            ('lab/good2.py', "import _tmpclean\nimport tempfile\ntempfile.mkdtemp()\n"),
            ('tools/good3.sh', "T=$(mktemp -d)\ntrap 'rm -rf $T' EXIT\ntrap 'exit 142' ALRM\n"),
            ('lab/good4.js', "const os=require('os');process.on('exit',()=>{});process.on('SIGALRM',()=>{});os.tmpdir();\n"),
            ('lab/exempt.js', "require('os').tmpdir();\n")):
            os.makedirs(os.path.dirname(os.path.join(_ft, _rel)), exist_ok=True)
            io.open(os.path.join(_ft, _rel), 'w', encoding='utf-8').write(_txt)
        _got = _x85_scan(_ft, {'lab/exempt.js': 'x'})
        if _got != ['lab/bad1.js', 'lab/bad2.py', 'lab/bad4.js', 'tools/bad3.sh']: _bad85.append('静态反证不对：该红的 bad1／bad2／bad3／bad4 和不该红的 good1～4／exempt 实得 %s' % _got)
        _n_exempt = [k for k in _X85_EXEMPT if not os.path.exists(os.path.join(ROOT, k))]
        if _n_exempt: _bad85.append('豁免清单里的文件已不存在，请删条目：%s' % _n_exempt)
    finally:
        _sh85.rmtree(_w85, ignore_errors=True)
    _left85 = [x for x in os.listdir(_tf85.gettempdir()) if x.startswith('pf85probe-')]
    if _left85: _bad85.append('系统临时目录里留着探针残渣：%s' % _left85[:5])
    if _bad85: fail('【问1090-03】临时目录残渣闸：' + '；'.join(_bad85))
    else: ok('【问1090-03】演练临时目录不留残渣：lab/、tools/ 建临时目录的文件全部经共享模块或有等价三件套（豁免 %d 条）；探针在正常／抛错／exit／SIGALRM／SIGTERM／SIGINT 下残留 0 且退出状态不被吞；绕过模块的探针被杀确有残渣（反证能红）；静态检查对违规必红' % len(_X85_EXEMPT))
except Exception as _e:
    fail('【问1090-03】临时目录残渣闸没跑起来：%r' % (_e,))
# ---- 问1091-05：描述变更闸（工具目录、描述、守则指纹变了必须附专考矩阵前后差；一次只许改一个工具；稳定题对转错须为 0；守则须重封）----
try:
    _env = dict(os.environ, UNITSTOCK_LEGACY_NEW='1')
    _dd = subprocess.run(['node', os.path.join('..', 'lab', 'd7911_q1091_05_descwatch.js')], capture_output=True, text=True, timeout=120, env=_env)
    _dl = (_dd.stdout.strip().split('\n') or [''])[-1]
    _dw = subprocess.run(['node', os.path.join('..', 'lab', 'aieval', 'tools', 'descwatch.js')], capture_output=True, text=True, timeout=120, env=_env)
    _wl = (_dw.stdout.strip().split('\n') or [''])[-1]
    if _dd.returncode != 0 or '失败 0' not in _dl: fail('【问1091-05】描述闸演练 d7911 未全绿：%s' % _dl[:200])
    elif _dw.returncode != 0: fail('【问1091-05】%s' % _wl[:400])
    else: ok('【问1091-05】描述变更闸：d7911 正反证全绿；%s' % _wl[:120])
except Exception as _e:
    fail('【问1091-05】描述变更闸没跑起来：%r' % (_e,))

# ---- 问1094-06：跨分包同步 require 闸（主包页同步 require 分包文件，或分包 A 同步 require 分包 B，真机整页脚本加载失败＝页面空白；lab 的 node 装载不分包抓不到）----
try:
    _app94 = json.load(io.open('app.json', encoding='utf-8'))
    _subs94 = [x['root'].rstrip('/') for x in _app94.get('subpackages', [])]
    def _pkg94(rel):
        for _r in _subs94:
            if rel == _r or rel.startswith(_r + '/'): return _r
        return ''
    _re94 = re.compile(r"""(?<![.\w])require\(\s*['"](\.[^'"]*)['"]\s*\)""")
    def _scan94(files):   # files：{相对 miniprogram 的路径: 文本}；返回 [(文件, 行, 写法, 所在包, 目标包)]
        out = []
        for rel, src in files.items():
            for i, ln in enumerate(src.split('\n'), 1):
                code = re.sub(r'//.*$', '', ln)
                for m in _re94.finditer(code):
                    t = os.path.normpath(os.path.join(os.path.dirname(rel), m.group(1)))
                    if not t.endswith('.js') and not t.endswith('.json'):
                        t = t + ('/index.js' if os.path.isdir(t) else '.js')
                    a, b = _pkg94(rel), _pkg94(t)
                    if b and a != b: out.append((rel, i, m.group(1), a or '主包', b))
        return out
    _files94 = {}
    for _dp, _dn, _fn in os.walk('.'):
        if 'node_modules' in _dp: continue
        for _f in _fn:
            if _f.endswith('.js'):
                _rel = os.path.relpath(os.path.join(_dp, _f), '.')
                _files94[_rel] = io.open(os.path.join(_dp, _f), encoding='utf-8').read()
    _hit94 = _scan94(_files94)
    _bad94 = ['%s:%d 同步 require(\'%s\')（%s → %s）' % h for h in _hit94]
    # 反证：内存里把五处修复各撤回一次，必须各自变红（只红自己那一处）
    _undo94 = [
        ('pages/stock/index.js', "require('../../utils/marketbrief.js')", "require('../prices/brief.js')"),
        ('pages/planexport/index.js', "require.async('../aiask/x088_carry.js')", "require('../aiask/x088_carry.js')"),
        ('pages/import/index.js', "require.async('../aiask/x088_carry.js')", "require('../aiask/x088_carry.js')"),
        ('pages/aimem/index.js', "require.async('../aiask/hist/x088_hist.js')", "require('../aiask/hist/x088_hist.js')"),
        ('pages/pickup-tool/logic.js', "require.async('../aiask/x088_carry.js')", "require('../aiask/x088_carry.js')"),
    ]
    for _f94, _old94, _new94 in _undo94:
        _t94 = _files94.get(_f94, '')
        if _old94 not in _t94: _bad94.append('反证锚点不在：%s 里没有 %s（修复写法变了，请同步本条）' % (_f94, _old94)); continue
        _got94 = _scan94(dict(_files94, **{_f94: _t94.replace(_old94, _new94, 1)}))
        if sorted(set(h[0] for h in _got94) - set(h[0] for h in _hit94)) != [_f94]:
            _bad94.append('反证没变红：撤回 %s 的修复后扫描没抓到它（得到 %s）' % (_f94, sorted(set(h[0] for h in _got94))))
    # 扫描器自证：造一个主包引分包、一个分包引另一分包、一个同包（不该红）
    if _subs94:
        _s94 = _subs94[0]; _s94b = _subs94[1]
        _fake94 = {'pages/zz/index.js': "const a = require('../../%s/x.js');\n" % _s94,
                   _s94 + '/y.js': "const a = require('../../%s/x.js');\n" % _s94b,
                   _s94 + '/z.js': "const a = require('./x.js'); const b = require('../../utils/go.js'); // require('../../%s/x.js')\n" % _s94b}
        _fg94 = sorted(h[0] for h in _scan94(_fake94))
        if _fg94 != sorted(['pages/zz/index.js', _s94 + '/y.js']): _bad94.append('扫描器自证不对：该红的两处、不该红的同包／utils／注释，实得 %s' % _fg94)
    if _bad94: fail('【问1094-06】跨分包同步 require 闸：' + '；'.join(_bad94))
    else: ok('【问1094-06】跨分包同步 require 闸：%d 个 .js、%d 个分包，0 处主包／分包同步引用别的分包；五处修复各撤回一次必红；扫描器自证（主包→分包、分包→分包红；同包、utils、注释不红）' % (len(_files94), len(_subs94)))
except Exception as _e:
    fail('【问1094-06】跨分包同步 require 闸没跑起来：%r' % (_e,))

# ---- 问1095-02：台账闸（台账文字段写了「用户原话」却没有对应编号表格行＝问812／911 当初漏落地的根因；历史旧号在 lab/台账闸豁免.txt，只许删不许加）
try:
    def _ledgerGate95(text, archive_rows, grand):
        _rows = set(archive_rows)
        _L = text.split('\n')
        for _l in _L:
            _m = re.match(r'\|\s*(问[0-9]+(?:-[0-9A-Za-z]+)*)\s*\|', _l)
            if _m: _rows.add(_m.group(1).split('-')[0])
        _out = []
        for _i, _l in enumerate(_L):
            if _l.startswith('|') or '用户原话' not in _l: continue
            _m = re.match(r'(?:[-*]\s*|#+\s*)?(问[0-9]+)', _l)
            if not _m:
                _j = _i
                while _j >= 0 and not re.match(r'#+\s*问[0-9]+', _L[_j]): _j -= 1
                _m = re.match(r'#+\s*(问[0-9]+)', _L[_j]) if _j >= 0 else None
            if _m and _m.group(1) not in _rows and _m.group(1) not in grand and _m.group(1) not in _out: _out.append(_m.group(1))
        return _out
    _gf95 = set(x.strip() for x in io.open(os.path.join(ROOT, 'lab', '台账闸豁免.txt'), encoding='utf-8') if x.strip() and not x.startswith('#'))
    _arch95 = set()
    for _p95 in glob.glob(os.path.join(ROOT, 'docs', '归档', '问题编号台账-*.md')):
        for _l95 in io.open(_p95, encoding='utf-8'):
            _m95 = re.match(r'\|\s*(问[0-9]+(?:-[0-9A-Za-z]+)*)\s*\|', _l95)
            if _m95: _arch95.add(_m95.group(1).split('-')[0])
    _led95 = io.open(os.path.join(ROOT, 'docs', '问题编号台账.md'), encoding='utf-8').read()
    _bad95 = []
    _real95 = _ledgerGate95(_led95, _arch95, _gf95)
    if _real95: _bad95.append('台账里这些号写了「用户原话」却没有编号表格行：%s' % '、'.join(_real95[:12]))
    # 反证：问812 的文字段在、表格行删掉必红；行在则绿；豁免只认旧号，新号写了原话没行照红
    _t95 = '## 问812 月度回顾\n- 问812（11-08 用户真机截图）：用户原话「有必要放在设置里面吗」。\n| 问812 | 移进设置 | 在做 |\n'
    if _ledgerGate95(_t95, set(), set()) != []: _bad95.append('反证（有行不该红）不对')
    if _ledgerGate95(_t95.replace('| 问812 | 移进设置 | 在做 |\n', ''), set(), set()) != ['问812']: _bad95.append('反证没变红：删掉问812 表格行后台账闸没抓到')
    if _ledgerGate95('- 问99999（x）用户原话「y」。\n', set(), _gf95) != ['问99999']: _bad95.append('反证没变红：新号写了用户原话没有表格行，台账闸没抓到')
    if _bad95: fail('【问1095-02】台账闸：' + '；'.join(_bad95))
    else: ok('【问1095-02】台账闸：台账文字段写了「用户原话」的号都有编号表格行（历史旧号 %d 个在豁免名单、只许删不许加）；删掉问812 表格行必红、新号无行必红' % len(_gf95))
except Exception as _e:
    fail('【问1095-02】台账闸没跑起来：%r' % (_e,))

# ---- 问1182：位置类隐私接口闸（代码里调了 wx.getLocation 等，app.json 的 requiredPrivateInfos 必须声明，否则微信审核退回）
try:
    _loc_apis = ['getLocation', 'getFuzzyLocation', 'chooseLocation', 'choosePoi', 'chooseAddress', 'startLocationUpdate', 'startLocationUpdateBackground', 'onLocationChange']
    def _locGate1182(files, declared):
        _o = []
        for _fp, _tx in files:
            for _a in _loc_apis:
                if re.search(r'\bwx\s*\.\s*' + _a + r'\s*\(', _tx) and _a not in declared: _o.append('%s 调 wx.%s' % (_fp, _a))
        return _o
    _mp1182 = os.path.join(ROOT, 'miniprogram')
    _aj1182 = json.load(io.open(os.path.join(_mp1182, 'app.json'), encoding='utf-8'))
    _dec1182 = set(_aj1182.get('requiredPrivateInfos') or [])
    _fs1182 = []
    for _d, _ds, _fn in os.walk(_mp1182):
        if 'node_modules' in _d or 'miniprogram_npm' in _d: continue
        for _f in _fn:
            if _f.endswith('.js'): _fs1182.append((os.path.relpath(os.path.join(_d, _f), _mp1182), io.open(os.path.join(_d, _f), encoding='utf-8', errors='ignore').read()))
    _b1182 = _locGate1182(_fs1182, _dec1182)
    if _locGate1182([('x.js', "wx.getLocation({type:'gcj02'})")], set()) != ['x.js 调 wx.getLocation']: _b1182.append('反证没变红：未声明的 wx.getLocation 没抓到')
    if _b1182: fail('【问1182】位置隐私接口未在 app.json requiredPrivateInfos 声明：' + '；'.join(_b1182[:8]))
    else: ok('【问1182】位置隐私接口闸：小程序代码不调未声明的位置接口（反证未声明 getLocation 必红）')
except Exception as _e:
    fail('【问1182】位置隐私接口闸没跑起来：%r' % (_e,))

# ---- 问1300-08／12：混货探针＋全站页面只跟看板当前账（d7999v 三档身份×三家别账单号＝0，d7999x 全站无页内账分段／货主选择；反证须红）----
try:
    _env = dict(os.environ, UNITSTOCK_LEGACY_NEW='1')
    for _dn in ('d7999v_q1300_08_mixed_book_probe.js', 'd7999x_q1300_12_page_follow.js', 'd7999y_q1300_12_frozen_exact.js', 'd7999o_q1300_01_follow_table.js', 'd7999u_q1300_06_book_switch_now.js', 'd7999r_q1299_06_iobill_three_books.js', 'd7999z_q1300_09_page_switch.js', 'd7999w_q1298_01_fund_three_books.js', 'd7999zz_q1298_13_real_me.js', 'd7999zzy_q1298_14_real_admin_gates.js', 'd1850_icon_color_spots.js', 'd8097_q1302_03_health.js', 'd8101_q1302_01_fallback_chain.js', 'd8102_q1302_02_watchdog.js', 'd8103_q1305_02_evidence_self_book.js', 'd8104_q1305_03_docexport_book.js', 'd8105_q1305_04_edit_price_gate.js', 'd8106_q1305_05_unknown_unit_reject.js', 'd869_wenxi_untouched.js', 'd1881_c_frozen_zero_diff.js', 'd8107_q1305_06_frontend_content_gates.js', 'd8108_q1305_07_batch_by_book.js', 'd8109_q1305_22_shanjin_prepay_only.js', 'd8110_q1305_23_fund_write_deny_sales.js', 'd8111_q1305_26_wxcounted_gate.js', 'd8112_q1305_27_spread_single_source.js', 'd8113_q1305_29_dirty_book_reject.js', 'd8114_q1305_32_no_legacy_env.js', 'd8115_q1305_38_insight_text.js', 'd8116_q1305_41_custbook_errtext.js', 'd8119_q1305_49_status_confirm.js', 'd8117_q1305_43_profit_book_fifo.js', 'd8118_q1305_45_mine_stack_fold.js', 'd8121_q1305_55_trade_sales_readonly.js', 'd8098_q1258_mine_bar_tcs.js', 'd8099_q1259_aitrade_detail.js', 'd5940_q594_mine_head.js'):
        _pp = subprocess.run(['node', os.path.join('..', 'lab', _dn)], capture_output=True, text=True, timeout=420, env=_env)
        _pl = (_pp.stdout.strip().split('\n') or [''])[-1]
        if _pp.returncode != 0: fail('【问1300-08／12】%s 未全绿：%s' % (_dn, _pl[:200]))
        else: ok('【问1300-08／12】%s：%s' % (_dn, _pl[:80]))
except Exception as _e:
    fail('【问1300-08／12】混货探针闸没跑起来：%r' % (_e,))

# ---- 问1332（含问1343-10）：演示网关只读单本账（只开问答、event 自报 demo 不算、草稿导出指标查询拦、不存会话、凭条过期／换体／重用拒、网关口令只读环境变量、限次、打码）（d8166）；反证须红 ----
try:
    _env = dict(os.environ, UNITSTOCK_LEGACY_NEW='1')
    _pp = subprocess.run(['node', os.path.join('..', 'lab', 'd8166_q1332_demo_gate.js')], capture_output=True, text=True, timeout=300, env=_env)
    _pl = (_pp.stdout.strip().split('\n') or [''])[-1]
    if _pp.returncode != 0 or '全部通过' not in _pl: fail('【问1332】d8166 未全绿：%s' % (_pl[:200],))
    else: ok('【问1332】d8166 演示网关只读单本账：%s' % (_pl[:80],))
except Exception as _e:
    fail('【问1332】d8166 闸没跑起来：%r' % (_e,))

# ---- 问1301-09／1301-10／1305-60：加载提速契约（d2290，含主包页面／分包归属基线）与定时心跳（d7990，触发器全登 JOBS、keepAlive 唯一豁免、反证七处）进清单；d2290 此前不在清单里，C5 红了 11-21 起没人知道 ----
try:
    _env = dict(os.environ, UNITSTOCK_LEGACY_NEW='1')
    for _dn in ('d2290_load_speed.js', 'd7990_q1301_04_heartbeat.js'):
        _pp = subprocess.run(['node', os.path.join('..', 'lab', _dn)], capture_output=True, text=True, timeout=420, env=_env)
        _pl = (_pp.stdout.strip().split('\n') or [''])[-1]
        if _pp.returncode != 0 or '全红' not in _pl: fail('【问1301-09／10】%s 未全绿：%s' % (_dn, _pl[:200]))
        else: ok('【问1301-09／10】%s：%s' % (_dn, _pl[:80]))
except Exception as _e:
    fail('【问1301-09／10】d2290／d7990 闸没跑起来：%r' % (_e,))

# ---- 问1303-02／03／04：对账脚本（recon_daily／crosscheck）入库照只比入库表、已登记数据差只豁免一张、已用只取上线日起、上线前历史单列（d7996，反证八处须全红）----
try:
    _env = dict(os.environ, UNITSTOCK_LEGACY_NEW='1')
    _pp = subprocess.run(['node', os.path.join('..', 'lab', 'd7996_q1303_recon.js')], capture_output=True, text=True, timeout=300, env=_env)
    _pl = (_pp.stdout.strip().split('\n') or [''])[-1]
    if _pp.returncode != 0 or '全红' not in _pl: fail('【问1303】d7996 未全绿：%s' % (_pl[:200],))
    else: ok('【问1303】d7996：%s' % (_pl[:80],))
except Exception as _e:
    fail('【问1303】d7996 闸没跑起来：%r' % (_e,))

# ---- 问1297-16：出库导入页提交带本单位 stockOwner（集采、本部经理不被服务端拒；d7997，反证须红）----
try:
    _env = dict(os.environ, UNITSTOCK_LEGACY_NEW='1')
    _pp = subprocess.run(['node', os.path.join('..', 'lab', 'd7997_q1297_16_outimport_owner.js')], capture_output=True, text=True, timeout=300, env=_env)
    _pl = (_pp.stdout.strip().split('\n') or [''])[-1]
    if _pp.returncode != 0 or '全绿' not in _pl: fail('【问1297-16】d7997 未全绿：%s' % (_pl[:200],))
    else: ok('【问1297-16】d7997：%s' % (_pl[:80],))
except Exception as _e:
    fail('【问1297-16】d7997 闸没跑起来：%r' % (_e,))

# ---- 问1297-17：d16_paymode（回款方式→回款状态→应收；山晋国贸对内保供先货后款被硬拒）进 preflight，红了不再没人知道 ----
try:
    _env = dict(os.environ, UNITSTOCK_LEGACY_NEW='1')
    _pp = subprocess.run(['node', os.path.join('..', 'lab', 'd16_paymode.js')], capture_output=True, text=True, timeout=300, env=_env)
    _pl = (_pp.stdout.strip().split('\n') or [''])[-1]
    if _pp.returncode != 0 or '不通过' in _pl: fail('【问1297-17】d16 未通过：%s' % (_pl[:200],))
    else: ok('【问1297-17】d16：%s' % (_pl[:80],))
except Exception as _e:
    fail('【问1297-17】d16 闸没跑起来：%r' % (_e,))


# ---- 问1303-11：导出批次与邮件解绑（没配收件人三本账也出批次；反证须红）----
try:
    _env = dict(os.environ, UNITSTOCK_LEGACY_NEW='1')
    _pp = subprocess.run(['node', os.path.join('..', 'lab', 'd7999zzz_q1303_11_batches_without_recipient.js')], capture_output=True, text=True, timeout=300, env=_env)
    _pl = (_pp.stdout.strip().split('\n') or [''])[-1]
    if _pp.returncode != 0 or '全绿' not in _pl: fail('【问1303-11】批次与邮件解绑演练未全绿：%s' % (_pl[:200],))
    else: ok('【问1303-11】批次与邮件解绑：%s' % (_pl[:80],))
except Exception as _e:
    fail('【问1303-11】批次与邮件解绑演练没跑起来：%r' % (_e,))

# ---- 问1305-63：厂边库同步线演练 d780～d793 照真脚本现行行为重钉，d799 变异总跑（原件全绿、变异全红）进清单 ----
try:
    _env = dict(os.environ, UNITSTOCK_LEGACY_NEW='1')
    _pp = subprocess.run([sys.executable, os.path.join('..', 'lab', 'd799_cbk_mutation_all.py')], capture_output=True, text=True, timeout=900, env=_env)
    _pl = (_pp.stdout.strip().split('\n') or [''])[-1]
    if _pp.returncode != 0 or '全部通过' not in _pl: fail('【问1305-63】厂边库 d799 变异总跑未全绿：%s' % (_pl[:200],))
    else: ok('【问1305-63】厂边库 d780～d794 原件全绿、变异全红：%s' % (_pl[:80],))
except Exception as _e:
    fail('【问1305-63】厂边库 d799 没跑起来：%r' % (_e,))

# ---- 问1305-62：d468（分公司领导入库单只剩实物、AI 入库批次拒；反证 4 处）进 preflight：夹具单位被问1085 撤销后整份红了没人知道 ----
try:
    _env = dict(os.environ, UNITSTOCK_LEGACY_NEW='1')
    _pp = subprocess.run(['node', os.path.join('..', 'lab', 'd468_boss_unit_inorders.js')], capture_output=True, text=True, timeout=300, env=_env)
    _pl = (_pp.stdout.strip().split('\n') or [''])[-1]
    if _pp.returncode != 0 or '全部通过' not in _pl: fail('【问1305-62】d468 未通过：%s' % (_pl[:200],))
    else: ok('【问1305-62】d468：%s' % (_pl[:80],))
except Exception as _e:
    fail('【问1305-62】d468 闸没跑起来：%r' % (_e,))

# ---- 问1305-47：AI 系出数不含「待核」（d8422：没有数写「—」；静态扫 AI 系代码里白名单外的「待核」字面量；反证 wan／leak 撤改须红）----
try:
    _env = dict(os.environ, UNITSTOCK_LEGACY_NEW='1')
    _dn = 'd8422_q1305_47_no_pending_text.js'
    _pp = subprocess.run(['node', os.path.join('..', 'lab', _dn)], capture_output=True, text=True, timeout=420, env=_env)
    _pl = (_pp.stdout.strip().split('\n') or [''])[-1]
    if _pp.returncode != 0: fail('【问1305-47】%s 未全绿：%s' % (_dn, _pl[:200]))
    else: ok('【问1305-47】%s：%s' % (_dn, _pl[:80]))
    for _m in ('wan', 'leak'):
        _pm = subprocess.run(['node', os.path.join('..', 'lab', _dn)], capture_output=True, text=True, timeout=420, env=dict(_env, D8422_MUT=_m))
        if _pm.returncode == 0: fail('【问1305-47】%s 反证 %s 撤改后仍绿（判据失效）' % (_dn, _m))
        else: ok('【问1305-47】%s 反证 %s 撤改即红' % (_dn, _m))
except Exception as _e:
    fail('【问1305-47】AI 系出数不含待核闸没跑起来：%r' % (_e,))

# ---- 问1305-57：夜批一路卡死不拖垮整批（d8423：工作池＋单路上限；周／月分析不发混元；反证 wave／cap／week 撤改须红）----
try:
    _env = dict(os.environ, UNITSTOCK_LEGACY_NEW='1')
    _dn = 'd8423_q1305_57_nightbatch_pool.js'
    _pp = subprocess.run(['node', os.path.join('..', 'lab', _dn)], capture_output=True, text=True, timeout=420, env=_env)
    _pl = (_pp.stdout.strip().split('\n') or [''])[-1]
    if _pp.returncode != 0: fail('【问1305-57】%s 未全绿：%s' % (_dn, _pl[:200]))
    else: ok('【问1305-57】%s：%s' % (_dn, _pl[:80]))
    for _m in ('wave', 'cap', 'week'):
        _pm = subprocess.run(['node', os.path.join('..', 'lab', _dn)], capture_output=True, text=True, timeout=420, env=dict(_env, D8423_MUT=_m))
        if _pm.returncode == 0: fail('【问1305-57】%s 反证 %s 撤改后仍绿（判据失效）' % (_dn, _m))
        else: ok('【问1305-57】%s 反证 %s 撤改即红' % (_dn, _m))
except Exception as _e:
    fail('【问1305-57】夜批工作池闸没跑起来：%r' % (_e,))

# ---- 问1297-05／1297-15：赊销资金闸端到端（d7998b：集采／本部赊销不被预付闸拦、出单 unpaid＋credit、审批页先货后款；山晋仍被拦；六种撤改反证须红）----
try:
    _env = dict(os.environ, UNITSTOCK_LEGACY_NEW='1')
    _pp = subprocess.run(['node', os.path.join('..', 'lab', 'd7998b_q1297_05_credit_gate_e2e.js')], capture_output=True, text=True, timeout=420, env=_env)
    _pl = (_pp.stdout.strip().split('\n') or [''])[-1]
    if _pp.returncode != 0: fail('【问1297-05／15】d7998b 未全绿：%s' % (_pl[:200]))
    else: ok('【问1297-05／15】d7998b：%s' % (_pl[:80]))
    for _m in range(6):
        _pm = subprocess.run(['node', os.path.join('..', 'lab', 'd7998b_q1297_05_credit_gate_e2e.js')], capture_output=True, text=True, timeout=420, env=dict(_env, D7998B_MUT=str(_m)))
        if _pm.returncode == 0: fail('【问1297-05／15】d7998b 反证 M%d 撤改后仍绿（判据失效）' % (_m,))
        else: ok('【问1297-05／15】d7998b 反证 M%d 撤改即红' % (_m,))
except Exception as _e:
    fail('【问1297-05／15】d7998b 闸没跑起来：%r' % (_e,))

# ---- 问1298-04：日报邮件、周报额度按账读（d7998c：三本账各取本账 CONFIG／CONFIG#单位；集采、本部没配额度＝额度暂不可用；四种撤改反证自带）----
try:
    _env = dict(os.environ, UNITSTOCK_LEGACY_NEW='1')
    _pp = subprocess.run(['node', os.path.join('..', 'lab', 'd7998c_q1298_04_fund_report_books.js')], capture_output=True, text=True, timeout=420, env=_env)
    _pl = (_pp.stdout.strip().split('\n') or [''])[-1]
    if _pp.returncode != 0: fail('【问1298-04】d7998c 未全绿：%s' % (_pl[:200]))
    else: ok('【问1298-04】d7998c：%s' % (_pl[:80]))
except Exception as _e:
    fail('【问1298-04】d7998c 闸没跑起来：%r' % (_e,))

# ---- 问1298-05：额度闸门矩阵（d7504：各账只见本账额度、切账副本带 _fundSee 才读、_twoView 不放；撤 fundBookSee 即红已验）----
try:
    _env = dict(os.environ, UNITSTOCK_LEGACY_NEW='1')
    _pp = subprocess.run(['node', os.path.join('..', 'lab', 'd7504_q1081_07_quota_books.js')], capture_output=True, text=True, timeout=300, env=_env)
    _pl = (_pp.stdout.strip().split('\n') or [''])[-1]
    if _pp.returncode != 0: fail('【问1298-05】d7504 未全绿：%s' % (_pl[:200]))
    else: ok('【问1298-05】d7504：%s' % (_pl[:80]))
except Exception as _e:
    fail('【问1298-05】d7504 闸没跑起来：%r' % (_e,))

# ---- 问1081-44-06 退补二：d3786 红时原始输出整份落盘并报路径；自检造一次红，核落盘文件存在且含红项 ----
try:
    import tempfile, glob, shutil
    _env = dict(os.environ, UNITSTOCK_LEGACY_NEW='1')
    _pp = subprocess.run(['node', os.path.join('..', 'lab', 'd3786_q142_sheet_no_mask.js')], capture_output=True, text=True, timeout=600, env=_env)
    _pl = (_pp.stdout.strip().split('\n') or [''])[-1]
    if _pp.returncode != 0: fail('【问1081-44-06】d3786 未全绿：%s' % (_pl[:240]))
    else: ok('【问1081-44-06】d3786：%s' % (_pl[:80]))
    _td = tempfile.mkdtemp(prefix='d3786log')
    _ps = subprocess.run(['node', os.path.join('..', 'lab', 'd3786_q142_sheet_no_mask.js')], capture_output=True, text=True, timeout=600, env=dict(_env, D3786_SELFTEST='1', D3786_LOGDIR=_td))
    _fs = glob.glob(os.path.join(_td, 'd3786-*.txt'))
    if _ps.returncode != 0 and len(_fs) == 1 and '故意红' in io.open(_fs[0], encoding='utf-8').read() and _fs[0] in _ps.stdout: ok('【问1081-44-06】d3786 反证：故意造红即落盘、含红项、末行报出路径')
    else: fail('【问1081-44-06】d3786 红时落盘失效（退出码 %s，落盘 %d 份）' % (_ps.returncode, len(_fs)))
    shutil.rmtree(_td, ignore_errors=True)
except Exception as _e:
    fail('【问1081-44-06】d3786 闸没跑起来：%r' % (_e,))

print('\n' + (f'✗ 共 {bad} 条要处理，改完再传。' if bad else '✓ 八十八项全过。'))
sys.exit(1 if bad else 0)
