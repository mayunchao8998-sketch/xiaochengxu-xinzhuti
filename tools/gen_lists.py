#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""V1-0 五份机械清单（10-03 A1 加库存消费者）：从当前代码生成，不手写。用法（仓库根目录）：

    python3 tools/gen_lists.py            # 写 docs/清单/*.md
    python3 tools/gen_lists.py --check    # 只比对，清单和代码对不上退出 1

清单：页面路由、云函数 action、媒体调用点、盈亏消费者、库存消费者。头部写生成时的 HEAD SHA（工作区有改动另注明）。
扫描范围：miniprogram/ 与 cloudfunctions/（不含 node_modules、_to_delete、_bak、_备份、*.bak*）。注释不计：整份文件先去注释再逐行匹配
（JS 的 //、跨行 /* */，认字符串、模板串、正则字面量；wxml 的跨行 <!-- -->），行号同原文件（2026-10-03 审核 R14：不再按行首像不像注释整行跳过）。
action 清单（2026-10-03 审核 R12、R13）：同一行多个 case 逐个列，case 'a': case 'b': return await x() 两个都记 x；
每个 action 加一列「在哪些表里」（NAMETABLES 里同一云函数的各张权限 / 放行表），往 WENXI_ALLOW、GUEST_ALLOW 等表加一个已有 action，--check 也红。
盈亏消费者是按词扫的机械命中，「计算 / 展示 / 读传」是按行粗分，人工复核以文件:行为准。

--check 和 preflight【七十八】比法（2026-10-02 审核【七十五】F2）：去掉头部 HEAD、把「文件:行号」的行号抹掉后再比——
内容（action 集合、处理函数、分发方式、命中行数等）对不上判红；只有行号变了只告警（提示重跑本脚本），不再因为挪行就红。

盲区（机械扫描抓不到，靠人审）：
- 处理函数只取同行第一个 await 调用：同一行改写成先调原函数、再在行尾接一个 helper 分支
  （如 `case 'x': return await a(e) || await b(e)`、`case 'x': if (k) return await a(e); return await b(e)`），清单不变；
- 动态分发：`HANDLERS[action]()`、`this[name]()`、字符串拼出来的 action 名、`require(变量)`、switch 外另起的 if 链（PRE 只认条件里只有 action === 'x' 的直判），
  都列不出来，只能靠下面 NAMETABLES 的反向校验兜住表里点了名的那部分；
- 模板串 `${…}` 里的代码整段当字符串，里面的 case / 调用不认；正则字面量判据只看本行「/」前面的字符（上一行末尾不看）；
- 媒体 / 盈亏按正则逐行扫，跨行拼出来的调用（`wx['choose' + k]`）、别名（`const up = wx.cloud.uploadFile`）之后的调用点抓不到。
"""
import json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'docs', '清单')
SKIP_DIR = ('node_modules', '_to_delete', '_bak', '_备份', 'miniprogram_npm')


def sh(*a):
    return subprocess.run(a, cwd=ROOT, capture_output=True, text=True).stdout.strip()


def head():
    sha = sh('git', 'rev-parse', '--short', 'HEAD')
    dirty = sh('git', 'status', '--porcelain', '--', 'miniprogram', 'cloudfunctions')
    return sha + ('（工作区 miniprogram/cloudfunctions 有未提交改动）' if dirty else '')


def walk(base, exts):
    for r, ds, fs in os.walk(os.path.join(ROOT, base)):
        ds[:] = sorted(d for d in ds if d not in SKIP_DIR and not d.startswith('.'))
        for f in sorted(fs):
            if f.endswith(exts) and not re.search(r'\.bak', f):
                yield os.path.relpath(os.path.join(r, f), ROOT)


def lines(p):
    with open(os.path.join(ROOT, p), encoding='utf-8', errors='replace') as fh:
        return fh.read().split('\n')


def is_comment(s):
    """整行注释（或空行）。行尾注释由 code() 去掉，所以注释里的词不会被各清单当成命中。"""
    t = s.strip()
    return t.startswith(('//', '/*', '*', '<!--')) or not t


RX_PREV = '(,=:!&|?{};[<>+-*%~^'                                       # 「/」前的有效字符是这些（或行首，含箭头 =>）→ 正则字面量开头，否则是除号；后缀 ++ / -- 除外
RX_WORD = re.compile(r'(?:^|[^A-Za-z0-9_$.])(return|typeof|case|in|of|void|delete|throw|new|yield|await|else|do)$')


def code(s):
    """去掉 JS 行尾 // 注释（跳过字符串里的 //，如 'https://'；跳过正则字面量，如 /https?:\\/\\// 、/[\\/:*?"<>|]/ ）；整行块注释由 is_comment 管。
    正则判据（2026-10-02 审核）：「/」前一个有效字符是 ( , = : ! & | ? { } ; [ 、运算符（含 =>，后缀 ++/-- 除外）或行首，或前面是 return 这类关键字；体内认 \\x 转义和 […] 字符类。"""
    q, i = '', 0
    while i < len(s):
        c = s[i]
        if q:
            if c == '\\': i += 2; continue
            if c == q: q = ''
        elif c in '\'"`': q = c
        elif s.startswith('//', i): return s[:i].rstrip()
        elif s.startswith('/*', i):
            j = s.find('*/', i + 2)
            if j < 0: return s
            i = j + 2; continue
        elif c == '/':
            pre = s[:i].rstrip()
            if not pre or (pre[-1] in RX_PREV and not pre.endswith(('++', '--'))) or RX_WORD.search(pre):
                j, cls = i + 1, False
                while j < len(s):
                    d = s[j]
                    if d == '\\': j += 2; continue
                    if d == '[': cls = True
                    elif d == ']': cls = False
                    elif d == '/' and not cls: break
                    j += 1
                i = j + 1; continue
        i += 1
    return s


def strip_js(text):
    """整份 JS 去注释，行数不变（2026-10-03 审核 R14：不再按「行首像注释」整行跳过——行首 /* x */ 后面的代码照算，
    以 * 开头的乘法续行也照算）。认字符串、模板串（可跨行）、正则字面量（判据同 code()）、跨行 /* */。"""
    done, cur, q, i, n = [], [], '', 0, len(text)
    def put(t):
        for ch in t:
            if ch == '\n': done.append(''.join(cur)); cur.clear()
            else: cur.append(ch)
    while i < n:
        c = text[i]
        if q:
            if c == '\\' and i + 1 < n:
                put(text[i:i + 2]); i += 2; continue
            put(c)
            if c == q or (c == '\n' and q != '`'): q = ''
            i += 1; continue
        if c in '\'"`':
            q = c; put(c); i += 1; continue
        if text.startswith('//', i):
            j = text.find('\n', i)
            i = n if j < 0 else j; continue
        if text.startswith('/*', i):
            j = text.find('*/', i + 2)
            j = n if j < 0 else j + 2
            put('\n' * text.count('\n', i, j)); i = j; continue
        if c == '/':
            pre = ''.join(cur).rstrip()
            if not pre or (pre[-1] in RX_PREV and not pre.endswith(('++', '--'))) or RX_WORD.search(pre):
                j, cls = i + 1, False
                while j < n and text[j] != '\n':
                    d = text[j]
                    if d == '\\': j += 2; continue
                    if d == '[': cls = True
                    elif d == ']': cls = False
                    elif d == '/' and not cls: break
                    j += 1
                j = min(j + 1, n); put(text[i:j]); i = j; continue
        put(c); i += 1
    done.append(''.join(cur))
    return '\n'.join(done)


def strip_wxml(text):
    """整份 wxml 去 <!-- … -->（可跨行），行数不变。"""
    return re.sub(r'<!--[\s\S]*?(?:-->|$)', lambda m: '\n' * m.group(0).count('\n'), text)


_CL = {}


def clines(p):
    """去注释后的各行（行号同原文件）；全空的行照留（调用方按需跳过）。"""
    if p not in _CL:
        t = '\n'.join(lines(p))
        _CL[p] = (strip_wxml(t) if p.endswith('.wxml') else strip_js(t)).split('\n')
    return _CL[p]


def runtime(p):
    if p.startswith('miniprogram/'):
        return '前端'
    m = re.match(r'cloudfunctions/([^/]+)/', p)
    return m.group(1) if m else '?'


MIRROR = re.compile(r'^miniprogram/(components/pg-[^/]+/|pages/(add-tool|pickup-tool)/|pages/[^/]+/logic\.js$)')


def mirror_tag(p):
    return '（pgmod 生成镜像）' if MIRROR.match(p) else ''


def hdr(title, note):
    return ['# ' + title, '', '> 生成：`python3 tools/gen_lists.py`（禁止手改）；HEAD ' + head() + '。' + note, '']


# ── 1. 页面路由 ──
def pages():
    app = json.load(open(os.path.join(ROOT, 'miniprogram', 'app.json'), encoding='utf-8'))
    rows = [('主包', p) for p in app.get('pages', [])]
    for s in app.get('subpackages', app.get('subPackages', [])):
        rows += [('分包 ' + s['root'], s['root'].rstrip('/') + '/' + p) for p in s.get('pages', [])]
    tab = [t.get('pagePath') for t in (app.get('tabBar') or {}).get('list', [])]
    out = hdr('页面路由清单', '来源 miniprogram/app.json（pages + subpackages）。')
    out += ['共 %d 页（主包 %d、分包 %d）。' % (len(rows), sum(1 for r in rows if r[0] == '主包'), sum(1 for r in rows if r[0] != '主包')), '',
            '| # | 路由 | 所在包 | tabBar | 页面目录有 index.js |', '|---|---|---|---|---|']
    for i, (pk, p) in enumerate(rows, 1):
        out.append('| %d | %s | %s | %s | %s |' % (i, p, pk, '是' if p in tab else '', '是' if os.path.isfile(os.path.join(ROOT, 'miniprogram', p + '.js')) else '**否**'))
    reg = set(p for _, p in rows)
    orphan = sorted(set(os.path.dirname(os.path.relpath(f, 'miniprogram')) + '/index' for f in walk('miniprogram/pages', ('index.js',))) - reg)
    out += ['', '## 有目录、未注册（不可达）', ''] + (['- ' + p for p in orphan] or ['（无）'])
    return out


# ── 2. 云函数 action ──
# 各云函数分发写法不同，四种都认：api 的 `case 'x':`；settle 的 `event.action/_act === 'x'`；
# ai 的 ALLOW 表键（同时要在 HANDLERS 里）；export 的入口里 `type === 'x'`。都没有的记「无分发（定时 / 一次性）」。
CASE = re.compile(r"""(?<![A-Za-z0-9_$.])case\s+['"]([A-Za-z0-9_]+)['"]\s*:""")   # 同行多个 case 逐个认（R13，finditer）；行已去注释
CALL = re.compile(r'await\s+([A-Za-z0-9_]+)\s*\(')
EVACT = re.compile(r"""(?:event\.action|_act)\s*===?\s*['"]([A-Za-z0-9_]+)['"]""")
TYPEQ = re.compile(r"""\btype\s*===?\s*['"]([A-Za-z0-9_]+)['"]""")


PRE = re.compile(r"""^\s*if\s*\(\s*action\s*===?\s*['"]([A-Za-z0-9_]+)['"]\s*\)""")   # api 入口 switch 前的直判（条件只有 action === 'x'）
DEF = re.compile(r"""\b(?:event|e)\.(action|type)\s*\|\|\s*['"]([A-Za-z0-9_]+)['"]""")    # 不传 action / type 时落到的默认分支
TIMER = re.compile(r"""(?:\.Type\s*===?\s*['"]Timer['"]|isTimerType\(\s*\w+\.Type\s*\))\s*&&\s*!\s*cloud\.getWXContext\(\)\.OPENID""")   # 2026-10-12：线上 Type 是小写 timer，入口改用 TIMER_SRC.isTimerType(x.Type)，两种写法都认
TIMER_SRC = re.compile(r"""ctx\.SOURCE\s*===\s*['"]wx_trigger['"].*TriggerName\s*===\s*['"]([A-Za-z0-9_]+)['"]""")   # aitrade：只信 SDK SOURCE 的定时分支
NOGATE = re.compile(r'^\s*if\s*\(\s*!me\s*\)\s*return')
OPENID_DENY = re.compile(r'^\s*if\s*\(\s*cloud\.getWXContext\(\)\.OPENID\s*\)\s*return')


def dispatch(fn, ls, cl):
    """返回 [(action, 行, 处理, 分发, 段, 备注)]；段＝「表内」（switch case / event.action / ALLOW / type）或「前置/默认」（switch 前直判、默认分支、Timer）。"""
    rows, seen = [], set()
    def add(a, i, h, how, seg='表内', note=''):
        if a not in seen:
            seen.add(a); rows.append([a, i, h, how, seg, note])
        elif note:
            r = next(r for r in rows if r[0] == a)
            if note not in r[5]: r[5] = '；'.join(x for x in (r[5], note) if x)
    main = next((i for i, s in enumerate(ls, 1) if re.match(r'^exports\.main\s*=', s)), 0)   # 只认定义行（api:791 有一行代码里提到 'exports.main'）
    gate = next((i for i, s in enumerate(ls, 1) if i > main and NOGATE.match(s)), 0)
    inallow = False
    for i, s in enumerate(cl, 1):
        if not s.strip():
            continue
        if main and i >= main:
            if TIMER.search(s):
                add('（Timer）', i, '（块内）', '定时分支', '前置/默认', '无 OPENID 才进')
            mt = TIMER_SRC.search(s)
            if mt:
                add('（Timer）', i, '（块内）', '定时分支', '前置/默认', '无 OPENID 且 SDK SOURCE=wx_trigger、触发器 ' + mt.group(1) + ' 才进')
            m = PRE.match(s)
            if m:
                c = CALL.search(s[m.end():])
                add(m.group(1), i, c.group(1) if c else '（块内）', 'switch 前直判', '前置/默认', ('无身份闸（在 if (!me) 之前）' + ('；未注册返回 publicUser(null)' if m.group(1) == 'me' else '')) if gate and i < gate else '')
            for m in DEF.finditer(s):
                add(m.group(2), i, '（默认）', '默认（不传 ' + m.group(1) + '）', '前置/默认', m.group(2) + '（默认）')
        cs = list(CASE.finditer(s))
        for k, m in enumerate(cs):
            seg = s[m.end():cs[k + 1].start()] if k + 1 < len(cs) else s[m.end():]
            if not seg.strip() and k + 1 < len(cs): seg = s[cs[-1].end():]   # case 'a': case 'b': return await x() → a、b 都记 x
            c = CALL.search(seg)
            add(m.group(1), i, c.group(1) if c else '（下一行起）', 'case')
        if re.match(r'^\s*default\s*:', s) and main and i >= main:
            add('（default）', i, re.sub(r'^\s*default\s*:\s*', '', s).strip()[:40], 'switch default', '前置/默认', '未知动作一律拒')
        for m in EVACT.finditer(s):
            c = CALL.search(s[m.end():]); add(m.group(1), i, c.group(1) if c else '（块内）', 'event.action')
        if fn == 'export' and main and i >= main:
            for m in TYPEQ.finditer(s):
                add(m.group(1), i, '（块内）', 'type')
        if re.match(r'^const ALLOW = \{', s):
            inallow = True; continue
        if inallow:
            if re.match(r'^\};', s):
                inallow = False; continue
            m = re.match(r"""^\s*([A-Za-z0-9_]+)\s*:\s*(.+?)\s*,?\s*(//.*)?$""", s)
            if m:
                rl = re.sub(r"['\s]", '', m.group(2)).rstrip(',')
                add(m.group(1), i, 'HANDLERS.' + m.group(1) + '　角色 ' + rl, 'ALLOW', '表内',
                    '对 wenxi 放行：后台车牌核对，不是 AI 助手入口' if 'wenxi' in rl.strip('[]').split(',') else '')
    return rows


# 反向校验：各权限 / 放行表里点到的动作名都要在清单里（以后再出新分发写法，这里能拦住）
NAMETABLES = [('api', 'GUEST_ALLOW', '['), ('api', 'WENXI_ALLOW', '['), ('api', 'AUD_SKIP', '['), ('api', 'REQ_SKIP', '['),
              ('settle', 'ACTION_ROLE', '{'), ('export', 'DOC_ROLE', '{'), ('ai', 'ALLOW', '{'), ('ai', 'HANDLERS', '{'),
              ('aitrade', 'ALLOW', '{'), ('aitrade', 'HANDLERS', '{')]


def table_names(fn, var, br):
    src = '\n'.join(clines('cloudfunctions/%s/index.js' % fn))
    m = re.search(r'\bconst\s+' + var + r'\s*=\s*' + re.escape(br), src)
    if not m:
        return None
    end = {'[': ']', '{': '}'}[br]; d, j = 0, m.end() - 1
    while j < len(src):
        d += src[j] == br; d -= src[j] == end
        if d == 0: break
        j += 1
    body = src[m.end():j]
    if br == '[':
        return re.findall(r"""['"]([A-Za-z0-9_]+)['"]""", body)
    body = re.sub(r"'[^'\n]*'|\"[^\"\n]*\"|`[^`]*`", "''", body)   # 只取顶层键：先抹字符串，再反复去掉嵌套的 []、{}、()（值里的角色数组、内联函数体）
    while True:
        b2 = re.sub(r'\[[^\[\]]*\]|\{[^{}]*\}|\([^()]*\)', '', body)
        if b2 == body: break
        body = b2
    return re.findall(r'(?:^|[,{\s])([A-Za-z0-9_]+)\s*:', body)


def reverse_check(listed):
    miss = []
    for fn, var, br in NAMETABLES:
        ns = table_names(fn, var, br)
        if ns is None:
            miss.append('%s 里找不到 %s' % (fn, var)); continue
        miss += ['%s.%s：%s' % (fn, var, n) for n in ns if n not in listed.get(fn, set())]
    return miss


def admin_only(ls, h):
    """处理函数开头是否有 `me.role !== 'admin'` 即拒；核不到就照实写，不写死「仅 admin」。"""
    i = next((k for k, s in enumerate(ls) if re.match(r'^async function ' + re.escape(h) + r'\(', s)), None)
    if i is None:
        return '⚠ 找不到处理函数 ' + h
    return '仅 admin（%s 开头判）' % h if any("me.role !== 'admin'" in code(s) for s in ls[i + 1:i + 4]) else '⚠ ' + h + ' 开头核不到仅 admin'


# 人工备注（2026-10-02 审核要求）：能从代码核的现场核
NOTES = {('api', 'qReqVerify'): admin_only, ('api', 'reqVerifyDecide'): admin_only,
         ('export', 'ledger'): '业务经理、物采放行（不在 DOC_ROLE），来源「用户 08-31」'}


def actions():
    out = hdr('云函数 action 清单', '按各云函数入口的分发机械列出：表内＝api `case`、settle `event.action/_act ===`、ai `ALLOW` 表、export `type ===`；前置/默认＝api switch 前的 `if (action === …)` 直判、`event.action || …` / `event.type || …` 默认分支、switch default、Timer 定时分支。处理函数取同行 await 的第一个调用。')
    total = [0, 0]
    body = []
    listed = {}
    for fn in sorted(os.listdir(os.path.join(ROOT, 'cloudfunctions'))):
        p = 'cloudfunctions/%s/index.js' % fn
        if fn in SKIP_DIR or fn.startswith(('.', '_')) or not os.path.isfile(os.path.join(ROOT, p)):
            continue
        ls = lines(p)
        rows = dispatch(fn, ls, clines(p))
        for r in rows:
            n = NOTES.get((fn, r[0]))
            if n:
                r[5] = '；'.join(x for x in (r[5], n(ls, r[2]) if callable(n) else n) if x)
        listed[fn] = set(r[0] for r in rows)
        tabs = [(v, set(table_names(f, v, b) or [])) for f, v, b in NAMETABLES if f == fn]   # R12：每个 action 在哪些权限 / 放行表里，往表里加名字清单就变
        nin = sum(1 for r in rows if r[4] == '表内'); npre = sum(1 for r in rows if r[4] != '表内' and not r[0].startswith('（'))
        total[0] += nin; total[1] += npre
        body += ['', '## %s（%d 个：表内 %d + 前置/默认 %d）' % (fn, nin + npre, nin, npre), '']
        dfl = [r for r in rows if r[3].startswith(('默认', 'switch default', '定时'))]
        if rows:
            body.append('默认分支：' + ('；'.join('%s → %s（%s:%d）' % (r[3], r[0], p, r[1]) for r in dfl) or '无') + '。')
            body += ['', '| action | 分发 | 段 | 行 | 处理 | 在哪些表里 | 备注 |', '|---|---|---|---|---|---|---|'] + ['| %s | %s | %s | %s:%d | %s | %s | %s |' % (a, how, seg, p, i, h.replace('|', '\\|'), '、'.join(v for v, ns in tabs if a in ns), note) for a, i, h, how, seg, note in rows]
        else:
            deny = next((i for i, s in enumerate(ls, 1) if OPENID_DENY.match(s)), 0)
            body.append('（入口无 action 分发：定时触发或一次性脚本' + ('；有 OPENID 即拒（%s:%d）' % (p, deny) if deny else '') + '）')
    dup = {}
    for s in clines('cloudfunctions/api/index.js'):
        for m in CASE.finditer(s):
            dup[m.group(1)] = dup.get(m.group(1), 0) + 1
    dd = sorted(k for k, v in dup.items() if v > 1)
    miss = reverse_check(listed)
    # 反证：每张表抽一个名字从清单里拿掉，反向校验必须报出它（报不出＝校验是摆设）
    for f, v, b in NAMETABLES:
        ns = table_names(f, v, b) or []
        if not ns:
            continue
        cut = dict(listed); cut[f] = listed.get(f, set()) - {ns[0]}
        if not any(x.endswith('.%s：%s' % (v, ns[0])) for x in reverse_check(cut)):
            miss.append('反证没红：%s.%s 拿掉 %s' % (f, v, ns[0]))
    REV_MISS[:] = miss
    rev = ['', '## 反向校验', '', '从 ' + '、'.join('%s.%s' % (f, v) for f, v, _ in NAMETABLES) + ' 抽出的动作名' + ('全部在上面的清单里。' if not miss else '有 %d 个不在清单里：%s。' % (len(miss), '、'.join(miss)))]
    return out + ['合计 %d 个 = 表内 %d + 前置/默认 %d（另列 switch default、Timer 定时分支各自一行，不计数；api 里重名 case：%s）。' % (sum(total), total[0], total[1], '、'.join(dd) or '无')] + body + rev


REV_MISS = []


# ── 3. 媒体调用点 ──
MEDIA = re.compile(r'\b(wx\.(?:chooseImage|chooseMedia|chooseVideo|chooseMessageFile|previewImage|previewMedia|uploadFile|downloadFile|saveImageToPhotosAlbum|saveVideoToPhotosAlbum|getImageInfo|compressImage|openDocument|scanCode|createCameraContext|canvasToTempFilePath'
                   r'|shareFileMessage|shareVideoMessage|saveFileToDisk|saveFile|getSavedFileList|getFileSystemManager)'
                   r'|wx\.cloud\.(?:uploadFile|downloadFile|getTempFileURL|deleteFile)'
                   r'|cloud\.(?:uploadFile|downloadFile|getTempFileURL|deleteFile)'
                   r'|<camera\b|<canvas\b)')


def mkind(k):
    if re.search(r'shareFileMessage|shareVideoMessage|saveFileToDisk|saveFile$|getSavedFileList|getFileSystemManager|openDocument', k): return '文件出口'
    if re.search(r'scanCode', k): return '扫码'
    if re.search(r'camera|canvas|Camera|Canvas', k): return '相机画布'
    if re.search(r'preview', k): return '预览'
    if re.search(r'upload|download|TempFileURL|deleteFile', k, re.I): return '上传下载'
    return '拍照选图'


def media():
    rows = []
    for p in list(walk('miniprogram', ('.js', '.wxml'))) + list(walk('cloudfunctions', ('.js',))):
        for i, s in enumerate(clines(p), 1):
            for m in MEDIA.finditer(s):
                k = m.group(1)
                if k.startswith('cloud.') and p.startswith('miniprogram/'):
                    continue
                rows.append((runtime(p), k, p, i))
    out = hdr('媒体调用点清单', '拍照 / 选图 / 预览 / 上传下载 / 扫码 / 相机画布 / 文件出口（转发文件、存盘、文件系统）；整行注释和行尾注释不计。')
    cnt, kc = {}, {}
    for r in rows:
        cnt[r[1]] = cnt.get(r[1], 0) + 1
        kc[mkind(r[1])] = kc.get(mkind(r[1]), 0) + 1
    out += ['共 %d 处（' % len(rows) + '，'.join('%s %d' % kv for kv in sorted(kc.items(), key=lambda x: -x[1])) + '）：' + '，'.join('%s %d' % kv for kv in sorted(cnt.items(), key=lambda x: -x[1])) + '。', '',
            '| # | 运行时 | 类别 | 调用 | 位置 |', '|---|---|---|---|---|']
    out += ['| %d | %s | %s | %s | %s:%d%s |' % (n, r[0], mkind(r[1]), r[1], r[2], r[3], mirror_tag(r[2])) for n, r in enumerate(rows, 1)]
    return out


# ── 4. 盈亏消费者 ──
PL = re.compile(r'毛利|利润|盈亏|成本|\b[A-Za-z_$]*(?:[Pp]rofit|[Gg]ross|[Cc]ost|COST|PROFIT|GROSS)[A-Za-z0-9_$]*\b')
CALC = re.compile(r'[^=!<>]=[^=]|[+\-*/]\s*\(?\s*[A-Za-z0-9_.(]|\.reduce\(|Math\.|toFixed|\+=')


def kind(p, s):
    if p.endswith('.wxml'):
        return '展示'
    t = re.sub(r"'[^']*'|\"[^\"]*\"|`[^`]*`", "''", s)
    if CALC.search(t) and PL.search(t):
        return '计算'
    if PL.search(t):
        return '读传'
    return '展示'   # 只在字符串里出现：文案、表头、提示


def profit():
    rows = []
    for p in list(walk('miniprogram', ('.js', '.wxml', '.wxs'))) + list(walk('cloudfunctions', ('.js',))):
        for i, s in enumerate(clines(p), 1):
            ws = sorted(set(m.group(0) for m in PL.finditer(s)))
            if ws:
                rows.append((runtime(p), p, i, kind(p, s), '、'.join(ws)[:80]))
    out = hdr('盈亏消费者清单', '凡计算或展示毛利 / 利润 / 盈亏 / 成本（含 profit、gross、cost 类标识符）的行；注释行不计。「类别」按行粗分：计算＝该行对这些量做运算或赋值，读传＝只取值/传参，展示＝wxml 或只在文案里。')
    agg = {}
    for r in rows:
        k = (r[0], r[1])
        a = agg.setdefault(k, {'计算': 0, '读传': 0, '展示': 0})
        a[r[3]] += 1
    rts = {}
    for (rt, _), a in agg.items():
        x = rts.setdefault(rt, [0, 0])
        x[0] += 1
        x[1] += sum(a.values())
    out += ['共 %d 行、%d 个文件。按运行时：' % (len(rows), len(agg)) + '，'.join('%s %d 文件 / %d 行' % (k, v[0], v[1]) for k, v in sorted(rts.items())) + '。', '',
            '## 按文件汇总', '', '| 运行时 | 文件 | 计算 | 读传 | 展示 |', '|---|---|---|---|---|']
    for (rt, p), a in sorted(agg.items()):
        out.append('| %s | %s%s | %d | %d | %d |' % (rt, p, mirror_tag(p), a['计算'], a['读传'], a['展示']))
    out += ['', '## 逐行', '', '| 运行时 | 位置 | 类别 | 命中词 |', '|---|---|---|---|']
    out += ['| %s | %s:%d | %s | %s |' % (r[0], r[1], r[2], r[3], r[4].replace('|', '\\|')) for r in rows]
    return out


# ── 5. 库存消费者 ──（2026-10-03 V1-1 A1：结存 / 占用 / 可用的计算点各在哪定义、被谁调，守恒对账见 lab/d506）
# 只按函数名扫：定义行（function 名 / 名: function / const 名 =）和调用行（名( 或 .名(）。函数名表外另写一套算库存的抓不到，靠 d506 和人审。
STOCK_FNS = ['stockRemain', 'stockRemainX', 'fifoRemain', 'batchLots', 'stockBySpec', 'stockLeftBySpec', 'reservedBySpec', 'leftByKey',
             'guestView', 'rawShape', 'occMatch', 'occupiesStock', 'sfcRows', 'issuingSweep', 'pickupBackToLocked']
SDEF = re.compile(r'(?:\bfunction\s+(%s)\s*\()|(?:\b(?:const|let|var)\s+(%s)\s*=)|(?:^\s*(%s)\s*:\s*(?:async\s+)?function\b)' % (('|'.join(STOCK_FNS),) * 3))
SCALL = re.compile(r'(?<![A-Za-z0-9_$])(%s)\s*\(' % '|'.join(STOCK_FNS))


def stock():
    defs, calls = [], []
    for p in list(walk('miniprogram', ('.js', '.wxs'))) + list(walk('cloudfunctions', ('.js',))):
        for i, s in enumerate(clines(p), 1):
            t = re.sub(r"'[^']*'|\"[^\"]*\"|`[^`]*`", "''", s)
            dn = set()
            for m in SDEF.finditer(t):
                n = m.group(1) or m.group(2) or m.group(3)
                dn.add(n)
                defs.append((n, runtime(p), p, i))
            for n in sorted(set(m.group(1) for m in SCALL.finditer(t)) - dn):
                calls.append((n, runtime(p), p, i))
    out = hdr('库存消费者清单', '结存 / 占用 / 可用 / 收发存的计算函数（名单见 tools/gen_lists.py STOCK_FNS）在哪定义、在哪调用；注释行不计。口径和守恒对账见 lab/d506_a1_stock_conservation.js。')
    out += ['共 %d 处定义、%d 处调用、%d 个函数名。' % (len(defs), len(calls), len(STOCK_FNS)), '',
            '## 按函数汇总', '', '| 函数 | 定义（运行时：文件） | 调用处数 |', '|---|---|---|']
    for n in STOCK_FNS:
        ds = [d for d in defs if d[0] == n]
        out.append('| %s | %s | %d |' % (n, '<br>'.join('%s：%s%s' % (d[1], d[2], mirror_tag(d[2])) for d in ds) or '（无定义）', sum(1 for c in calls if c[0] == n)))
    out += ['', '## 定义', '', '| 函数 | 运行时 | 位置 |', '|---|---|---|']
    out += ['| %s | %s | %s:%d |' % d for d in defs]
    out += ['', '## 调用', '', '| 函数 | 运行时 | 位置 |', '|---|---|---|']
    out += ['| %s | %s | %s:%d |' % c for c in calls]
    return out


LISTS = [('页面路由.md', pages), ('api-action.md', actions), ('媒体调用点.md', media), ('盈亏消费者.md', profit), ('库存消费者.md', stock)]


_LN = re.compile(r'(\.(?:js|wxml|wxs|wxss|json)):\d+')


def cmp_list(old, new):
    """same＝一致；lines＝只有「文件:行号」的行号不同（只告警）；diff＝内容不同（判红）。HEAD 那句不比。"""
    strip = lambda t: re.sub(r'HEAD [^。]*。', '', t)
    if strip(old) == strip(new):
        return 'same'
    return 'lines' if _LN.sub(r'\1:#', strip(old)) == _LN.sub(r'\1:#', strip(new)) else 'diff'


def check_all():
    """[(清单名, same / lines / diff)]；跑完 REV_MISS 也更新了。"""
    out = []
    for name, f in LISTS:
        txt = '\n'.join(f()) + '\n'
        p = os.path.join(OUT, name)
        old = open(p, encoding='utf-8').read() if os.path.isfile(p) else ''
        out.append((name, cmp_list(old, txt)))
    return out


def main():
    check = '--check' in sys.argv
    os.makedirs(OUT, exist_ok=True)
    bad = 0
    if check:
        for name, st in check_all():
            if st == 'diff':
                print('✗ 清单和代码对不上：docs/清单/' + name)
                bad += 1
            elif st == 'lines':
                print('⚠ 只有行号变了（内容一致，重跑 python3 tools/gen_lists.py 刷新）：docs/清单/' + name)
    else:
        for name, f in LISTS:
            txt = '\n'.join(f()) + '\n'
            open(os.path.join(OUT, name), 'w', encoding='utf-8').write(txt)
            print('写 docs/清单/' + name + '（' + str(txt.count('\n')) + ' 行）')
    if REV_MISS:
        print('✗ 反向校验：权限 / 放行表里的动作名不在 action 清单里（多半是出了新的分发写法）：' + '、'.join(REV_MISS))
        bad += 1
    if check and not bad:
        print('✓ 五份清单与代码一致（内容；行号变化只告警）')
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
