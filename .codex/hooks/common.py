# 钩子公共部分（2026-09-23 阶段 A1/A2，代码会话写、审核核）。
# ★ 钩子写坏会卡住所有会话：这里任何异常都吞掉、一律 exit 0（备份 / 检查失败只提示，不拦改动）。
import os, re, sys, json, time, hashlib, shutil

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))   # 项目根：.claude/hooks 往上两级
WATCH = ('miniprogram' + os.sep, 'cloudfunctions' + os.sep)
EXT = ('.js', '.wxml', '.wxss', '.json')
BACKUP = os.path.join(ROOT, '_备份', '钩子')
LOG = os.path.join(ROOT, 'docs', '_改动日志.txt')

def payload():
    try: return json.load(sys.stdin)
    except Exception: return {}

def rel(p):
    """项目里 miniprogram/ 或 cloudfunctions/ 下的文件 → 相对路径；否则 None"""
    try:
        a = os.path.abspath(p)
        if not a.startswith(ROOT + os.sep): return None
        r = a[len(ROOT) + 1:]
        if not r.startswith(WATCH) or os.sep + 'node_modules' + os.sep in a: return None
        return r
    except Exception: return None

# Bash 里改文件（sed -i / python / cp / >）碰不到 Write|Edit 钩子。
# 2026-09-23 审核退回 A2 后重写：**不再按命令文字猜**（首版把 md 正文里的 x.js、按 cwd 拼出来的不存在路径、
# 写 /tmp 的只读命令都记成了改动，64 条里 50 条假）。现在：
#   · 改前（Pre）记下时间戳；改后（Post）只认**真在这之后被改过、真实存在**的监视目录文件；
#   · 还要命令里点名过它（路径后缀对得上），别的会话同一时刻改的不算到这条命令头上；
#   · 喂给 cat / tee 的 heredoc 正文是写进文件的内容，不是命令，不拿来点名。
MUTATE = re.compile(r"sed\s+-i|python3?\b|\bnode\b|\bcp\b|\bmv\b|\btee\b|perl\s+-[a-z]*i")
REDIR = re.compile(r"(?<![0-9&<])>>?\s*([^\s;&|<>]+)")
def mutating(cmd, cwd):
    """改动型命令：sed -i / python / node / cp / mv / tee / perl -i，或重定向写进**项目里**的文件（2>&1、>/dev/null、> /tmp 都不算）"""
    c = cmd_text(cmd)
    if MUTATE.search(c): return True
    for t in REDIR.findall(c):
        t = t.strip('"\'')
        if t.startswith('&') or t == '/dev/null': continue
        a = os.path.abspath(t if os.path.isabs(t) else os.path.join(cwd or ROOT, t))
        if a.startswith(ROOT + os.sep): return True
    return False
TOKEN = re.compile(r"[^\s'\"=()<>|;,`]+\.(?:js|wxml|wxss|json)\b")
HEREDOC = re.compile(r"(\S+)[^\n]*?<<-?\s*['\"]?(\w+)['\"]?[^\n]*\n(.*?)\n\2(?=\s|$)", re.S)
STATE = os.path.join(os.environ.get('TMPDIR', '/tmp'), 'claude-hooks-state')

def cmd_text(cmd):
    """去掉 cat / tee 的 heredoc 正文（那是文件内容），python / node / bash 的 heredoc 正文保留（那是代码）"""
    def cut(m):
        return m.group(0) if not re.match(r"(cat|tee)$", os.path.basename(m.group(1))) else m.group(0).split('\n', 1)[0]
    return HEREDOC.sub(cut, cmd)

def named(cmd):
    """命令里点名的文件片段（去掉 ./ ../ 前缀），用来和真改过的文件对后缀"""
    out = set()
    for tok in TOKEN.findall(cmd_text(cmd)):
        if any(ch in tok for ch in '*?[]{}$'): continue
        t = re.sub(r"^(\.\.?/)+", "", tok)
        if t: out.add(t)
    return out

def watched():
    for w in ('miniprogram', 'cloudfunctions'):
        for dp, dn, fn in os.walk(os.path.join(ROOT, w)):
            dn[:] = [x for x in dn if x != 'node_modules' and not x.startswith('.')]
            for f in fn:
                if f.endswith(EXT): yield os.path.join(dp, f)

def key(d):
    return (d.get('session_id') or 'x') + '-' + (d.get('tool_use_id') or 'x')

def pre_mark(d):
    os.makedirs(STATE, exist_ok=True)
    with open(os.path.join(STATE, key(d)), 'w') as f: f.write(str(time.time() - 0.5))

def files_of(d):
    ti = d.get('tool_input') or {}
    if d.get('tool_name') in ('Write', 'Edit', 'MultiEdit', 'NotebookEdit'):
        f = ti.get('file_path') or ti.get('notebook_path') or ''
        r = rel(f)
        return [r] if r and (os.path.isfile(os.path.join(ROOT, r)) or d.get('hook_event_name') != 'PostToolUse') else []
    cmd = ti.get('command') or ''
    if not cmd or not mutating(cmd, d.get('cwd') or ROOT): return []
    names = named(cmd)
    if not names: return []
    def hit(r): return any(r == n or r.endswith('/' + n) for n in names)   # 路径后缀对得上才算这条命令改的
    if d.get('hook_event_name') == 'PostToolUse':
        # 只认 Pre 之后真被改过的
        try:
            p = os.path.join(STATE, key(d)); t0 = float(open(p).read()); os.remove(p)
        except Exception:
            return []
        out = []
        for a in watched():
            try:
                if os.path.getmtime(a) >= t0:
                    r = rel(a)
                    if r and hit(r): out.append(r)
            except Exception: pass
        return out
    # Pre：备份点名过、真实存在的文件（按各个基准目录逐个试，只收 isfile 的那个）
    cwd = d.get('cwd') or ROOT
    bases = [cwd, ROOT, os.path.join(ROOT, 'miniprogram')]
    for m in re.finditer(r"\bcd\s+([^\s;&|]+)", cmd):
        t = m.group(1).strip('"\'')
        bases.append(t if os.path.isabs(t) else os.path.join(cwd, t))
    out = []
    for n in names:
        for b in ([''] if os.path.isabs(n) else bases):
            c = n if os.path.isabs(n) else os.path.join(b, n)
            r = rel(c)
            if r and os.path.isfile(os.path.join(ROOT, r)):
                if r not in out: out.append(r)
                break
    return out

def sess(d):
    return (d.get('session_id') or 'unknown')[:8]

def md5(p):
    h = hashlib.md5()
    with open(p, 'rb') as f: h.update(f.read())
    return h.hexdigest()
