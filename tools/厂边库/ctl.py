# -*- coding: utf-8 -*-
"""受控 --apply 步骤单的执行与核对工具（2026-09-28 代码 d468，Codex 同意受控 --apply 后审核派）。
用法：/usr/bin/python3 ctl.py <步骤> [--root 厂边库目录] [--out 记录目录]
  步骤：1换入  2备份  3对账  4写表  5再跑  回滚  还原脚本  清沙箱
  2026-10-04 加（待用户定第 13、15、16 条）：
    每一步开头把「跑的脚本 SHA1」打出来并落 <步骤>-脚本SHA1.txt、记进 state.json；
    1换入 在真目录上 yes 之后还要第二道确认：照步骤单输入新版 SHA1 前 8 位（屏幕上不提示这串）；
    清沙箱：只删 --root 指的沙箱镜像（必须是 …/沙箱/厂边库、不是真目录、不是软链），连同本工具在记录目录里
      拷出来的整表副本，再把记录目录剩下的文件扫一遍车牌、手机号、身份证、openid，有就红。
  环境变量 CBK_REAL_ROOT 只给演练用：把它当成「真目录」再多护一个（~/Desktop/厂边库 照样护着，不会因此变成可随便写）。
  --root 缺省 ~/Desktop/厂边库（真目录）；副本演练传沙箱里的厂边库。
  --out  缺省 本文件所在目录/真跑-<今天>；每步的原始输出、预期清单、逐格差异都落在这里。
退出码：0 这一步全过；1 有红项（照步骤单停止条件办）；2 前一步没做。
写大表的只有 4写表、5再跑（都是调现役 daily_sync.py --apply --unattended，和 18:10 定时任务同参数）和 回滚（用第 2 步手工备份覆盖）。
屏幕和落盘输出不带车牌、手机号、身份证、openid、购货/供货单位名。"""
import sys, os, re, json, glob, shutil, hashlib, subprocess, datetime, argparse

HERE = os.path.dirname(os.path.abspath(__file__))
REAL_HARD = os.path.expanduser('~/Desktop/厂边库')
REAL = os.path.abspath(os.environ.get('CBK_REAL_ROOT') or REAL_HARD)   # 演练用假「真目录」；不设就是真目录
V5 = os.path.join(REAL, '_备份', '20260928-V5', '第二轮')
NEW_SFF = os.path.join(V5, '029修复', 'sync_from_flow-新.py')
CELLCMP = os.path.join(V5, '复跑', 'cellcmp.py')
LEDGER0 = 'bfdedaf80a0f72a2656671fd8678be8ab85a0595'   # 现在的真表
SFF_OLD = '4d18168f4328f23efd0dc34a9f5b40cde70db1e3'
SFF_NEW = '503748caf40923fe9a3a48d69da1f9878911e56e'
EXPECT = {   # 换入后 04-库存台账 下各脚本的期望 SHA1（sync_from_flow 之外都不换）
    'sync_from_flow.py': SFF_NEW,
    'recalc.py': 'f9d8085a8a30a4cfeaf30a6670e34dc843a51363',
    'recon_daily.py': '8092f83e893b75adac732d07a0d5c6dbedb38818',
    'office/soffice.py': '451b68340d3bde8cbb4757d968ece72f89319944',
    'cols.py': '9d1e5651bb1e333f474480aa6634cd74971e3011',
    'daily_sync.py': 'beb1c99d7613c4796db4b3a9c5df802874485a12',
    'sync_prices_from_mp.py': '8c71ac2e39cb56b59c2d652ee8d07734029bdffa',
    'import_prices.py': '6fb82e4673319d4f3942c9545c59db22e11225a5',
    'finalize_ledger.py': 'afe8dc0596a4d457f880b2ec5c92052b6fcfeb1b',
    'crosscheck.py': 'cfd8111ab7128724b2e880360ebbfbbdb0243c55',
    'recon_tables.py': '63e03d5893fad44a66756e7841541ed6fa98d007',
    'fetch_cloud_exports.py': '91517d348a00e4aff992a59dc5774c7a68fd991b',
}
ENV = ['env', '-i', 'PATH=/usr/bin:/bin', '/usr/bin/python3']

ap = argparse.ArgumentParser()
ap.add_argument('step', choices=['1换入', '2备份', '3对账', '4写表', '5再跑', '回滚', '还原脚本', '清沙箱'])
ap.add_argument('--root', default=REAL)
ap.add_argument('--out', default=None)
A = ap.parse_args()
ROOT = os.path.abspath(A.root); L4 = os.path.join(ROOT, '04-库存台账')
LEDGER = os.path.join(L4, '山晋国贸出入库总表.xlsx'); TMP = os.path.join(ROOT, '99-临时')
OUT = os.path.abspath(A.out or os.path.join(HERE, '真跑-' + datetime.date.today().strftime('%Y%m%d')))
os.makedirs(OUT, exist_ok=True)
STATE = os.path.join(OUT, 'state.json')
BAK = os.path.join(OUT, '手工备份', '山晋国贸出入库总表-手工备份.xlsx')
PROTECTED = {os.path.abspath(REAL_HARD), os.path.realpath(REAL_HARD), REAL, os.path.realpath(REAL)}
IS_REAL = ROOT in PROTECTED or os.path.realpath(ROOT) in PROTECTED
if REAL != os.path.abspath(REAL_HARD) and os.path.realpath(ROOT) == os.path.realpath(REAL_HARD):
    print('✗ 设了演练用的 CBK_REAL_ROOT 却指着真目录 ~/Desktop/厂边库 跑，拒绝（换入源会取错地方）。'); sys.exit(2)
if IS_REAL:
    print('!' * 60 + '\n!!  正在操作真实目录 ~/Desktop/厂边库  !!\n' + '!' * 60)

bad = 0
def ok(c, m):
    global bad
    print(('  ✅ ' if c else '  ❌ ') + m); bad += 0 if c else 1
    return c
def sha(p): return hashlib.sha1(open(p, 'rb').read()).hexdigest()
def st_load():
    return json.load(open(STATE, encoding='utf-8')) if os.path.exists(STATE) else {}
def st_save(d):
    s = st_load(); s.update(d); json.dump(s, open(STATE, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
def need(key, what):
    s = st_load()
    if key not in s:
        print('✗ 先做%s（%s 里没有记录）。' % (what, STATE)); sys.exit(2)
    return s

# ── 打码 ──
PLATE = re.compile(r'[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼][A-Z][·\s]?[A-Z0-9]{4,6}')
RULES = [(PLATE, '〔车牌〕'), (re.compile(r'(?<!\d)1[3-9]\d{9}(?!\d)'), '〔手机号〕'),
         (re.compile(r'(?<![\dA-Za-z])\d{17}[\dXx](?![\dA-Za-z])'), '〔身份证〕'), (re.compile(r'\bo[A-Za-z0-9_-]{27}\b'), '〔openid〕'),
         (re.compile(r'((?:出库单|提货单|结算单|入库单|定价单)-)([^-/\s]{2,20})(-20\d{6})'), r'\1〔单位〕\3'),
         (re.compile(r'([一-鿿]{1,8}(?:单|通知|清单|凭证|合同|发票)-)([^-/\s〔]{2,20})(-20\d{6})'), r'\1〔单位〕\3')]
NAMES = []
def newest(pattern):
    fs = [f for f in glob.glob(pattern) if not os.path.basename(f).startswith(('~$', '_'))]
    return sorted(fs, key=os.path.getmtime)[-1] if fs else None
def load_names():
    """大表出库表购货单位、入库表供货单位、结算对账项目名/地点，加流水表客户，按长到短替换成〔单位〕"""
    import openpyxl
    s = set()
    try:
        wb = openpyxl.load_workbook(LEDGER, read_only=True)
        for sh, cs in (('出库表', (7,)), ('入库表', (5,)), ('结算对账', (1, 2))):
            for row in wb[sh].iter_rows(min_row=2, values_only=True):
                for c in cs:
                    v = row[c - 1] if len(row) >= c else None
                    if isinstance(v, str) and len(v.strip()) >= 2: s.add(v.strip())
    except Exception as e:
        print('  （读单位名打码表失败：%r，只按规则打码）' % e)
    try:
        sys.path.insert(0, L4); import sync_from_flow as sff
        f = newest(os.path.join(ROOT, '03-导出对账表', '*', '*流水表*.xlsx'))
        if f:
            for x in sff.read_flow(f)[0]:
                if len(str(x.get('buyer') or '').strip()) >= 2: s.add(str(x['buyer']).strip())
    except Exception as e:
        print('  （读流水表客户名失败：%r）' % e)
    for n in list(s):
        t = re.sub(r'(有限责任公司|有限公司|公司)$', '', n)
        if len(t) >= 2: s.add(t)
    NAMES[:] = sorted(s, key=len, reverse=True)
def mask(t):
    t = str(t)
    for p, r in RULES: t = p.sub(r, t)
    for n in NAMES: t = t.replace(n, '〔单位〕')
    return t

def inputs():
    e = os.path.join(ROOT, '03-导出对账表', '*')
    fl, pr = newest(os.path.join(e, '*流水表*.xlsx')), newest(os.path.join(e, '*指导价*.xlsx'))
    return {'flow': fl, 'flow_sha': sha(fl) if fl else None, 'price': pr, 'price_sha': sha(pr) if pr else None}
def tmp_files():
    # 用 ctime：copy2 会拷回 mtime，同名覆盖只有 ctime 会变
    return {os.path.basename(f): (sha(f), os.stat(f).st_ctime_ns) for f in glob.glob(os.path.join(TMP, '*.xlsx'))}
def tmp_new(t0, t1):
    """本次新建或被改写（同名覆盖）的备份：名字 → sha"""
    return {f: v[0] for f, v in t1.items() if t0.get(f) != v}
def check_price_bak(log, pre, fresh):
    """sync_prices 的「补指导价前」备份：日志说留了哪份，那份必须是本次写的、sha 等于跑前真表；日志没说就不许冒新的"""
    said = re.findall(r'已备份：99-临时/(山晋国贸出入库总表-补指导价前-\d+\.xlsx)', log)
    got = sorted(f for f in fresh if '-补指导价前-' in f)
    if said:
        ok(sorted(set(said)) == got and all(fresh[f] == pre for f in got),
           '「补指导价前」备份 %s，是本次写的、sha 等于跑前真表 %s（本次新建或改写：%s）' % (said, pre[:8], ['%s %s' % (f, fresh[f][:8]) for f in got] or '无'))
    else:
        ok(not got, '日志没说补指导价前备份，99-临时 也没冒新的（%s）' % (got or '无'))
def locked():
    return [x for x in ('.~lock.山晋国贸出入库总表.xlsx#', '~$山晋国贸出入库总表.xlsx') if os.path.exists(os.path.join(L4, x))]
def launchd_busy():
    if not IS_REAL: return False
    r = subprocess.run(['launchctl', 'print', 'gui/%d/com.shanjin.daily-recon' % os.getuid()], capture_output=True, text=True)
    return 'state = running' in r.stdout
def window_bad():
    n = datetime.datetime.now(); m = n.hour * 60 + n.minute
    return 18 * 60 <= m < 18 * 60 + 40

HIDDEN = '（真目录换入：第二道确认通过后再记）'
def script_shas(hide_src=False):
    """这一步会用到的脚本此刻的 SHA1：ctl.py 自己、换入源、04-库存台账 下 EXPECT 里的各个（没有的写「没有」）。
    hide_src：真目录 1换入 第二道确认之前不把换入源 SHA1 打出来（那串就是第二道确认要输的，打了等于提示）"""
    out = {'ctl.py': sha(os.path.abspath(__file__))}
    out['换入源 029修复/sync_from_flow-新.py'] = HIDDEN if hide_src else (sha(NEW_SFF) if os.path.exists(NEW_SFF) else '（没有）')
    for f in EXPECT:
        p = os.path.join(L4, f)
        out['04-库存台账/' + f] = sha(p) if os.path.isfile(p) else '（没有）'
    return out
def record_shas(step, hide_src=False):
    d = script_shas(hide_src)
    lines = ['跑的脚本 SHA1（%s，%s）：' % (step, datetime.datetime.now().isoformat(timespec='seconds'))]
    lines += ['  %-40s %s' % (k, v) for k, v in d.items()]
    print('\n'.join(lines))
    open(os.path.join(OUT, '%s-脚本SHA1.txt' % step), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
    st_save({'脚本SHA1-' + step: d})
    return d

def daily_sync(tag, *args):
    r = subprocess.run(ENV + ['daily_sync.py', *args], cwd=L4, capture_output=True, text=True)
    log = mask(r.stdout + r.stderr)
    p = os.path.join(OUT, '%s-日志.txt' % tag)
    open(p, 'w', encoding='utf-8').write(log + '\n〔退出码 %d〕\n' % r.returncode)
    print('  daily_sync %s → 退出码 %d，日志 %s' % (' '.join(args) or '（默认：只对账）', r.returncode, os.path.basename(p)))
    return r.returncode, log

def recon_keys(log):
    """日志「还剩哪些不一致」一节里的「不通过」项，数字换成 N，做成可比的键"""
    m = re.search(r'【\d+】还剩哪些不一致(.*?)(?:\n─{20,}\n【\d+】|\Z)', log, re.S)
    sec, keys = '', set()
    for ln in (m.group(1) if m else '').splitlines():
        h = re.match(r'\s*(【[^】]+】)', ln)
        if h: sec = h.group(1)
        k = re.search(r'不通过\s*(.*)', ln)
        if k:
            t = re.split(r'[：:]', k.group(1))[0]
            keys.add(sec + ' ' + re.sub(r'\d+(\.\d+)?', 'N', t).strip())
    return keys
def hard_errors(log):
    m = re.search(r'【A 硬错[^】]*】(.*)', log)
    return m.group(1).strip() if m else '（没找到 A 硬错一栏）'

def recalc_copy(src, name):
    dst = os.path.join(OUT, name); shutil.copy2(src, dst)
    r = subprocess.run(ENV + [os.path.join(L4, 'recalc.py'), dst, '600'], capture_output=True, text=True)
    try: j = json.loads(r.stdout[r.stdout.index('{'):])
    except Exception: j = {'status': '读不出', 'raw': r.stdout[-300:] + r.stderr[-300:]}
    return dst, j

# ─────────────────────────────── 各步 ───────────────────────────────
def step1():
    print('【1 换入 sync_from_flow 029 修复版】')
    if IS_REAL:
        try: a = input('  要往真实目录换入脚本，输入 yes 继续：').strip()
        except EOFError: a = ''
        if a != 'yes':
            ok(False, '没输入 yes（收到 %r），没换、没备份，真目录没动' % a); return
        # 第二道确认（待用户定第 15 条）：照步骤单输入新版 SHA1 前 8 位。屏幕上不提示这串，免得顺手抄
        try: b = input('  第二道确认：照步骤单输入要换入的新版 sync_from_flow SHA1 前 8 位：').strip().lower()
        except EOFError: b = ''
        if b != SFF_NEW[:8]:
            ok(False, '第二道确认没对上（收到 %d 个字符），没换、没备份，真目录没动' % len(b)); return
        record_shas('1换入')      # 确认过了，补记换入源 SHA1（覆盖开头那份隐去的）
    ok(not launchd_busy(), '18:10 定时任务现在没在跑')
    old_bak = os.path.join(OUT, '换入前旧版', 'sync_from_flow.py')
    cur = sha(os.path.join(L4, 'sync_from_flow.py'))
    ok(sha(NEW_SFF) == SFF_NEW, '新版源文件 029修复/sync_from_flow-新.py = %s' % SFF_NEW[:8])
    if bad: return
    if cur == SFF_OLD:
        os.makedirs(os.path.dirname(old_bak), exist_ok=True); shutil.copy2(os.path.join(L4, 'sync_from_flow.py'), old_bak)
        ok(sha(old_bak) == SFF_OLD, '换入前旧版已备份 → %s（%s）' % (old_bak, SFF_OLD[:8]))
        if bad: return
        shutil.copy2(NEW_SFF, os.path.join(L4, 'sync_from_flow.py'))
    elif cur == SFF_NEW:
        ok(os.path.exists(old_bak) and sha(old_bak) == SFF_OLD, '已经换过；旧版备份在 %s' % old_bak)
    else:
        ok(False, '现役 sync_from_flow.py 是 %s，既不是旧版 %s 也不是新版 %s，停' % (cur[:8], SFF_OLD[:8], SFF_NEW[:8])); return
    print('  换入后各脚本 SHA1（期望 → 实际）：')
    for f, h in EXPECT.items():
        p = os.path.join(L4, f); a = sha(p) if os.path.exists(p) else '（没有）'
        ok(a == h, '%-24s %s → %s' % (f, h[:8], a[:8]))
    st_save({'换入': {'old_bak': old_bak, 'time': datetime.datetime.now().isoformat(timespec='seconds')}})

def step2():
    print('【2 手工备份真表】')
    need('换入', '第 1 步')
    ok(not locked(), '大表没被 Excel/LibreOffice 打开（没有锁文件）')
    ok(not launchd_busy(), '18:10 定时任务现在没在跑')
    s0 = sha(LEDGER)
    if not ok(s0 == LEDGER0, '真表前哈希 %s（应为 %s）' % (s0, LEDGER0)):
        print('  ✗ 前哈希不对，停：不备份、不往下走，把这一屏原样报审核。'); return
    if bad: return
    os.makedirs(os.path.dirname(BAK), exist_ok=True); shutil.copy2(LEDGER, BAK)
    ok(sha(BAK) == s0, '手工备份 → %s（%s）' % (BAK, sha(BAK)[:8]))
    st_save({'备份': {'path': BAK, 'sha': s0}})

def step3():
    print('【3 只对账一次 + 列预期清单】')
    s = need('备份', '第 2 步')
    ok(not window_bad(), '现在不在 18:00～18:40（这段 18:10 定时任务要取数，数据会变）')
    ok(not launchd_busy(), '18:10 定时任务现在没在跑')
    ok(sha(LEDGER) == s['备份']['sha'], '真表仍是手工备份那份（%s）' % s['备份']['sha'][:8])
    if bad: print('\n✗ 前置没过，没跑。'); return
    load_names()
    inp = inputs()
    rc, log = daily_sync('3-只对账')
    ok(sha(LEDGER) == s['备份']['sha'], '只对账跑完真表没动')
    ok('今天不对账' not in log and '未取得新数据' not in log, '数据不过期（过期的话第 4 步会被 daily_sync 闸住，先等取到当天数据）')
    sys.path.insert(0, L4); import sync_from_flow as sff
    # 预期：用和 daily_sync 同一份流水表、指导价，跑现役 sff、sync_prices 的只看不写
    r1 = subprocess.run(ENV + ['sync_from_flow.py', '--flow', inp['flow'], '--ledger', LEDGER] + (['--price', inp['price']] if inp['price'] else []),
                        cwd=L4, capture_output=True, text=True)
    r2 = subprocess.run(ENV + ['sync_prices_from_mp.py', LEDGER, '--src', inp['price']], cwd=L4, capture_output=True, text=True) if inp['price'] else None
    open(os.path.join(OUT, '3-补单只看-原文.txt'), 'w', encoding='utf-8').write(mask(r1.stdout + r1.stderr) + '\n〔退出码 %d〕\n' % r1.returncode)
    if r2: open(os.path.join(OUT, '3-补价只看-原文.txt'), 'w', encoding='utf-8').write(mask(r2.stdout + r2.stderr) + '\n〔退出码 %d〕\n' % r2.returncode)
    ok(sha(LEDGER) == s['备份']['sha'], '两个只看不写跑完真表没动')
    rows, on = [], False
    for ln in r1.stdout.splitlines():
        if ln.startswith('【出库：小程序有、大表没有】'): on = '无' not in ln; continue
        if on:
            m = re.match(r'\s+(\d{4}-\d{2}-\d{2}) (\S+) (.+?)\s+(-?[\d.]+) 吨', ln)
            if not m: on = False; continue
            rows.append({'date': m.group(1), 'code': m.group(2), 'spec': m.group(3).strip(), 'ledger_spec': sff.ledger_spec(m.group(3).strip()), 'weight': float(m.group(4))})
    todo, gap, older = [], [], []
    if r2:
        m = re.search(r'^要补 \d+ 期：(.*)$', r2.stdout, re.M); todo = m.group(1).split('、') if m else []
        m = re.search(r'每日报价还差 \d+ 天：([^，]*)', r2.stdout); gap = m.group(1).split('、') if m else []
        m = re.search(r'还早，脚本不动它们：(.*)$', r2.stdout, re.M); older = m.group(1).split('、') if m else []
    daily = sorted(set(todo) | set(gap))
    exp = {'inputs': inp, 'rows': rows, 'price_periods': todo, 'daily_days': daily, 'older_not_touched': older,
           'recon_keys': sorted(recon_keys(log)), 'rc': rc, 'ledger_sha': s['备份']['sha']}
    json.dump(exp, open(os.path.join(OUT, '3-预期清单.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    txt = ['预期清单（%s）' % datetime.datetime.now().strftime('%Y-%m-%d %H:%M'),
           '流水表 %s（%s）' % (os.path.basename(inp['flow'] or '（没有）'), (inp['flow_sha'] or '')[:8]),
           '指导价 %s（%s）' % (os.path.basename(inp['price'] or '（没有）'), (inp['price_sha'] or '')[:8]),
           '', '预期新增出库行 %d 行（绿灯；单号/日期/规格→大表写法/吨数）：' % len(rows)]
    txt += ['  %s  %s  %s → %s  %.3f 吨' % (x['code'], x['date'], x['spec'], x['ledger_spec'], x['weight']) for x in rows] or ['  （无）']
    txt += ['合计 %.3f 吨' % sum(x['weight'] for x in rows), '',
            '预期补指导价期：%s' % ('、'.join(todo) or '（无）'),
            '  和上一期同价的期 import_prices 不加行；每日报价要补的天：%s' % ('、'.join(daily) or '无'),
            '人工处理清单（早于大表最晚一期，不自动倒插）：%d 期%s' % (len(older), '：' + '、'.join(older) if older else ''),
            '', '只对账退出码 %d；三方比对「不通过」%d 项（第 4 步拿来对照）：' % (rc, len(exp['recon_keys']))]
    txt += ['  ' + k for k in exp['recon_keys']]
    open(os.path.join(OUT, '3-预期清单.txt'), 'w', encoding='utf-8').write(mask('\n'.join(txt)) + '\n')
    print('\n' + mask('\n'.join(txt)))
    st_save({'预期': True})

def cell_diff(pre_f, post_f, pre_v, post_v, exp_rows):
    """全部 sheet 逐格：公式/常量按原文比，值按重算副本比"""
    import openpyxl
    A, B = openpyxl.load_workbook(pre_f), openpyxl.load_workbook(post_f)
    Av, Bv = openpyxl.load_workbook(pre_v, data_only=True), openpyxl.load_workbook(post_v, data_only=True)
    SENS = {'出库表': {6, 7}, '入库表': {4, 5}, '结算对账': {1, 2, 15}}
    unf, unv, follow, lines, errs = [], [], {}, [], 0
    if A.sheetnames != B.sheetnames: unf.append('工作表不同 %s → %s' % (A.sheetnames, B.sheetnames))
    for s in B.sheetnames:
        if s not in A.sheetnames: continue
        a, b, av, bv = A[s], B[s], Av[s], Bv[s]
        for r in range(1, max(a.max_row, b.max_row) + 1):
            inr = r in exp_rows.get(s, ())
            for c in range(1, max(a.max_column, b.max_column) + 1):
                x, y = a.cell(r, c).value, b.cell(r, c).value
                xv, yv = av.cell(r, c).value, bv.cell(r, c).value
                co = '%s!%s' % (s, b.cell(r, c).coordinate)
                hide = c in SENS.get(s, ())
                sx = lambda v: '〔打码〕' if hide else mask(repr(v))
                if isinstance(yv, str) and re.match(r'#(REF|VALUE|N/A|DIV|NAME|NULL|NUM)', yv): errs += 1
                if x != y:
                    lines.append('[公式/常量]%s %s: %s → %s' % ('' if inr else '〔范围外〕', co, sx(x), sx(y)))
                    if not inr: unf.append(co)
                if xv != yv:
                    isf = isinstance(y, str) and y.startswith('=')
                    lines.append('[值]%s %s: %s → %s' % ('' if inr else ('〔范围外·公式随动〕' if isf else '〔范围外〕'), co, sx(xv), sx(yv)))
                    if not inr:
                        if isf: follow[s] = follow.get(s, 0) + 1
                        else: unv.append(co)
    return unf, unv, follow, lines, errs

def stock(wb):
    st = {}
    w = wb['入库表']
    for r in range(2, w.max_row + 1):
        if str(w.cell(r, 14).value or '').strip() == '作废' or not w.cell(r, 6).value: continue
        try: k = str(w.cell(r, 6).value).strip(); st[k] = st.get(k, 0) + float(w.cell(r, 10).value)
        except (TypeError, ValueError): pass
    w = wb['出库表']
    for r in range(2, w.max_row + 1):
        if str(w.cell(r, 19).value or '').strip() == '作废' or str(w.cell(r, 4).value or '').strip() == '直发' or not w.cell(r, 8).value: continue
        try: k = str(w.cell(r, 8).value).strip(); st[k] = st.get(k, 0) - float(w.cell(r, 12).value)
        except (TypeError, ValueError): pass
    return st

def step4():
    print('【4 带 --apply 跑一次（--unattended，和 18:10 定时任务同参数）】')
    s = need('预期', '第 3 步')
    exp = json.load(open(os.path.join(OUT, '3-预期清单.json'), encoding='utf-8'))
    ok(not window_bad(), '现在不在 18:00～18:40')
    ok(not launchd_busy(), '18:10 定时任务现在没在跑')
    ok(not locked(), '大表没被打开')
    ok(sha(LEDGER) == s['备份']['sha'], '真表仍是手工备份那份（%s）' % s['备份']['sha'][:8])
    inp = inputs()
    ok(inp['flow_sha'] == exp['inputs']['flow_sha'] and inp['price_sha'] == exp['inputs']['price_sha'],
       '流水表、指导价还是第 3 步那两份（变了就重做第 3 步）')
    if bad: print('\n✗ 前置没过，没写表。'); return
    load_names()
    import openpyxl; sys.path.insert(0, L4); import cols, sync_from_flow as sff
    t0 = tmp_files()
    rc, log = daily_sync('4-写表', '--apply', '--unattended')
    s1 = sha(LEDGER); post = os.path.join(OUT, '4-写表后.xlsx'); shutil.copy2(LEDGER, post)
    print('\n  真表后哈希 %s（前 %s）' % (s1, s['备份']['sha'][:8]))
    t1 = tmp_files(); new_t = tmp_new(t0, t1)
    print('  99-临时 本次新建或改写的备份：' + ('；'.join('%s（%s）' % (f, h[:8]) for f, h in sorted(new_t.items())) or '无'))
    check_price_bak(log, s['备份']['sha'], new_t)
    m = re.search(r'本次改表：补指导价 (\d+) 期，补出库 (\d+) 行；(.*)', log)
    print('  日志末段：' + (m.group(0) if m else '（没找到「本次改表」一行）'))
    changed = s1 != s['备份']['sha']
    if changed:
        bk = [f for f in new_t if f.endswith('-改表前.xlsx')]
        ok(len(bk) == 1 and new_t[bk[0]] == s['备份']['sha'], 'daily_sync 改表前自动备份 1 份，sha 等于手工备份')
        mm = re.search(r'"status": "(\w+)",\s*"total_errors": (\d+)', log)
        ok(mm and mm.group(1) == 'success' and mm.group(2) == '0', 'daily_sync 里的 recalc：%s' % (' '.join(mm.group(0).split()) if mm else '没找到'))
    else:
        ok(not [f for f in new_t if f.endswith('-改表前.xlsx')], '大表没变，没留改表前备份')
    open(os.path.join(OUT, '4-重算日志.txt'), 'w', encoding='utf-8').write(
        '\n'.join(l for l in log.splitlines() if re.search(r'recalc|finalize|"status"|"total_|formula|error|错误|重算', l)) + '\n')

    A_, B_ = openpyxl.load_workbook(BAK), openpyxl.load_workbook(post)
    wo0, wo = A_['出库表'], B_['出库表']
    new_r = [r for r in range(2, wo.max_row + 1) if wo.cell(r, cols.O_DATE).value not in (None, '') and wo0.cell(r, cols.O_DATE).value in (None, '')]
    cur, got = '', []
    for r in range(2, wo.max_row + 1):
        if wo.cell(r, cols.O_TICKET).value: cur = str(wo.cell(r, cols.O_TICKET).value).strip()
        if r in new_r:
            got.append({'row': r, 'code': cur, 'date': str(wo.cell(r, cols.O_DATE).value)[:10], 'spec': str(wo.cell(r, cols.O_SPEC).value),
                        'weight': float(wo.cell(r, cols.O_WEIGHT).value or 0), 'price': wo.cell(r, cols.O_SELLPRICE).value, 'mode': wo.cell(r, cols.O_MODE).value})
    key = lambda x, sp: (x['code'], x['date'], sff.norm_spec(sp), round(x['weight'], 3))
    want = [key(x, x['ledger_spec']) for x in exp['rows']]; have = [key(x, x['spec']) for x in got]
    extra = list(have); missing = []
    for k in want:
        if k in extra: extra.remove(k)
        else: missing.append(k)
    print('\n  实际新增出库行 %d 行（预期 %d 行）：' % (len(got), len(want)))
    for x in got:
        print('    行%-4d %s  %s  %s  %.3f 吨  %s' % (x['row'], x['code'], x['date'], x['spec'], x['weight'], '对上预期' if key(x, x['spec']) in want else '〔预期里没有〕'))
    ok(not extra, '没有超出预期清单的出库行（多出 %d 行 %s）' % (len(extra), extra or ''))
    ok(not missing, '预期清单里的出库行都写了（没写 %d 行 %s）' % (len(missing), missing or ''))
    wp0, wp = A_['指导价'], B_['指导价']
    pr_rows = [r for r in range(2, wp.max_row + 1) if wp.cell(r, cols.P_DATE).value not in (None, '') and wp0.cell(r, cols.P_DATE).value in (None, '')]
    pdates = sorted({str(wp.cell(r, cols.P_DATE).value)[:10] for r in pr_rows})
    ok(set(pdates) <= set(exp['price_periods']), '指导价新增期 %s，都在预期 %s 里' % (pdates or '无', exp['price_periods'] or '无'))
    same = [d for d in exp['price_periods'] if d not in pdates]
    if same: print('    预期里这几期没加行：%s（和上一期同价，import_prices 不加期）' % '、'.join(same))
    wq0, wq = A_['每日报价'], B_['每日报价']
    dq = [r for r in range(cols.DAILY_FIRST_ROW, wq.max_row + 1) if wq.cell(r, 1).value not in (None, '') and wq0.cell(r, 1).value in (None, '')]
    ddates = sorted(str(wq.cell(r, 1).value)[:10] for r in dq)
    ok(set(ddates) <= set(exp['daily_days']), '每日报价新增天 %s，都在预期 %s 里' % (ddates or '无', exp['daily_days'] or '无'))

    exp_rows = {'出库表': set(new_r), '指导价': set(pr_rows), '每日报价': set(dq)}
    if changed:
        pv, j0 = recalc_copy(BAK, '4-手工备份-重算.xlsx'); qv, j1 = recalc_copy(post, '4-写表后-重算.xlsx')
        ok(j0.get('status') == 'success' and j1.get('status') == 'success' and j1.get('total_errors') == 0,
           '手工备份、写表后各拷副本 env -i 重算：%s / %s，错误 %s / %s' % (j0.get('status'), j1.get('status'), j0.get('total_errors'), j1.get('total_errors')))
        unf, unv, follow, lines, errs = cell_diff(BAK, post, pv, qv, exp_rows)
        open(os.path.join(OUT, '4-逐格差异.txt'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n共 %d 处\n' % len(lines))
        print('  逐格差异（全部 sheet，公式＋值）%d 处，全文 4-逐格差异.txt；预期范围：出库表行 %s，指导价行 %s，每日报价行 %s'
              % (len(lines), sorted(new_r), '%d～%d' % (min(pr_rows), max(pr_rows)) if pr_rows else '无', sorted(dq)))
        ok(not unf, '公式/常量：预期范围外 %d 格变化 %s' % (len(unf), unf[:10] or ''))
        ok(not unv, '值：预期范围外、非公式格 %d 格变化 %s' % (len(unv), unv[:10] or ''))
        print('    预期范围外只有公式格的值随新行变：%s' % ('，'.join('%s %d 格' % kv for kv in sorted(follow.items())) or '无'))
        ok(errs == 0, '写表后重算副本逐格扫错误值 %d 个' % errs)
        V = openpyxl.load_workbook(qv, data_only=True)['出库表']
        for x in got:
            n = V.cell(x['row'], cols.O_SELLAMT).value; p = float(x['price'] or 0)
            ok(n is not None and abs(float(n) - x['weight'] * p) < 0.01 and V.cell(x['row'], cols.O_DIA).value and V.cell(x['row'], cols.O_CAT).value,
               '行%d 金额 N=%r ＝ %.3f×%g；V 直径 %r、W 品类 %r' % (x['row'], n, x['weight'], p, V.cell(x['row'], cols.O_DIA).value, V.cell(x['row'], cols.O_CAT).value))
        s_a, s_b = stock(A_), stock(B_); dexp = {}
        for x in got:
            if x['mode'] != '直发': dexp[x['spec'].strip()] = round(dexp.get(x['spec'].strip(), 0) - x['weight'], 3)
        dd = {k: round(s_b.get(k, 0) - s_a.get(k, 0), 3) for k in set(s_a) | set(s_b) if abs(s_b.get(k, 0) - s_a.get(k, 0)) > 1e-9}
        ok(dd == dexp, '结存变化只在新增行的规格上、数量等于新增吨数：%s' % (dd or '无变化'))
        neg = {k: round(v, 3) for k, v in s_b.items() if v < -1e-9 and s_a.get(k, 0) >= -1e-9}
        ok(not neg, '没有因这次写入新出现的负结存 %s' % (neg or ''))
    else:
        ok(not exp['rows'], '大表一个字节没动，预期新增出库行也是 0 行（预期 %d 行）' % len(exp['rows']))
        for p in exp['price_periods']:
            noop = re.search(r'✓ %s\n\s+每日报价：%s 更新该行\n\s+计价表：各档建龙价与上一期相同' % (p, p), log) is not None
            ok(noop, '预期期 %s：每日报价原行已有、计价表同价不加期，大表没变＝值本来就一样（空操作）' % p)
    k1 = set(recon_keys(log)); k0 = set(exp['recon_keys'])
    print('\n  —— 退出码单列（和写入成败分开判，不凭退出码判过）——')
    print('  daily_sync 退出码 %d。三方比对「不通过」写表后 %d 项，只对账时 %d 项。' % (rc, len(k1), len(k0)))
    ok(k1 <= k0, '写表后的「不通过」项都是第 3 步只对账时就有的已知项（新冒出 %d 项 %s）' % (len(k1 - k0), sorted(k1 - k0) or ''))
    if k0 - k1: print('    写表后消掉的项：%s' % sorted(k0 - k1))
    ok(hard_errors(log).startswith('无'), '两账交叉校验 A 硬错：%s' % hard_errors(log)[:60])
    if rc == 4: print('    退出码 4＝还有缺指导价或黄灯的行没补（只报不写，本来就不在预期清单里），见日志补单一节。')
    st_save({'写表': {'sha': s1, 'rc': rc, 'post': post, 'rows': [x['row'] for x in got], 'codes': sorted({x['code'] for x in got})}})

def step5():
    print('【5 原样再跑一次 --apply（不许重复写）】')
    s = need('写表', '第 4 步')
    ok(not window_bad(), '现在不在 18:00～18:40'); ok(not locked(), '大表没被打开')
    s1 = s['写表']['sha']
    ok(sha(LEDGER) == s1, '真表仍是第 4 步写完那份（%s）' % s1[:8])
    if bad: print('\n✗ 前置没过，没跑。'); return
    import openpyxl; sys.path.insert(0, L4); import cols
    load_names(); t0 = tmp_files()
    rc, log = daily_sync('5-再跑', '--apply', '--unattended')
    s2 = sha(LEDGER); t1 = tmp_files(); fresh = tmp_new(t0, t1); new_t = sorted(fresh)
    check_price_bak(log, s1, fresh)
    ok(re.search(r'本次改表：补指导价 0 期，补出库 0 行；大表一个字节没动，没留备份', log) is not None, '日志末段：0 期 0 行、大表一个字节没动、没留备份')
    ok(s2 == s1, '真表 sha 不变（%s → %s）' % (s1[:8], s2[:8]))
    ok(not [f for f in new_t if f.endswith('-改表前.xlsx')], '没有新的改表前备份（99-临时 新增：%s）' % (new_t or '无'))
    post2 = os.path.join(OUT, '5-再跑后.xlsx'); shutil.copy2(LEDGER, post2)
    cc = subprocess.run(['/usr/bin/python3', CELLCMP, s['写表']['post'], post2], capture_output=True, text=True)
    open(os.path.join(OUT, '5-逐格比对.txt'), 'w', encoding='utf-8').write(mask(cc.stdout))
    ok(cc.returncode == 0, '逐格比对 第 4 步后 vs 再跑后（公式＋值）：%s' % (cc.stdout.strip().splitlines() or ['?'])[-1])
    wo = openpyxl.load_workbook(post2)['出库表']; cnt = {}
    for r in range(2, wo.max_row + 1):
        v = wo.cell(r, cols.O_TICKET).value
        if v in s['写表']['codes']: cnt[v] = cnt.get(v, 0) + 1
    print('  第 4 步写入的单号在出库表的起始行数：%s' % (cnt or '无'))
    k1 = set(recon_keys(log)); k0 = set(json.load(open(os.path.join(OUT, '3-预期清单.json'), encoding='utf-8'))['recon_keys'])
    print('  再跑退出码 %d（单列，不凭它判过）；「不通过」%d 项，新冒出 %s' % (rc, len(k1), sorted(k1 - k0) or '无'))
    st_save({'再跑': {'sha': s2, 'rc': rc}})

def rollback():
    print('【回滚：用第 2 步手工备份覆盖真表】')
    s = need('备份', '第 2 步')
    ok(not locked(), '大表没被打开')
    ok(sha(BAK) == s['备份']['sha'], '手工备份仍是 %s' % s['备份']['sha'][:8])
    if bad: print('✗ 备份不对，不覆盖；找审核。'); return
    print('  回滚前真表 %s' % sha(LEDGER))
    shutil.copy2(BAK, LEDGER)
    ok(sha(LEDGER) == s['备份']['sha'], '真表已核回 %s' % s['备份']['sha'])
    st_save({'回滚': datetime.datetime.now().isoformat(timespec='seconds')})

def restore_script():
    print('【还原脚本：sync_from_flow.py 换回 4d18168f】')
    s = need('换入', '第 1 步')
    ok(sha(s['换入']['old_bak']) == SFF_OLD, '旧版备份仍是 %s' % SFF_OLD[:8])
    if bad: return
    shutil.copy2(s['换入']['old_bak'], os.path.join(L4, 'sync_from_flow.py'))
    ok(sha(os.path.join(L4, 'sync_from_flow.py')) == SFF_OLD, 'sync_from_flow.py 已换回 %s' % SFF_OLD[:8])

def clean_sandbox():
    print('【清沙箱：删镜像 + 扫记录目录身份信息】')
    r_abs, r_real = ROOT, os.path.realpath(ROOT)
    if IS_REAL or any(os.path.realpath(x).startswith(r_real + os.sep) or os.path.realpath(x) == r_real for x in PROTECTED):
        ok(False, '--root 是真目录（或真目录在它底下），拒绝，一个文件没删'); return
    if r_abs != r_real:
        ok(False, '--root 本身或上级是软链（%s 实际指向别处），拒绝，一个文件没删' % r_abs); return
    if os.path.basename(r_abs) != '厂边库' or os.path.basename(os.path.dirname(r_abs)) != '沙箱':
        ok(False, '--root 不是 …/沙箱/厂边库 形状，拒绝，一个文件没删'); return
    if os.path.realpath(OUT).startswith(r_real + os.sep):
        ok(False, '记录目录在沙箱里面，删沙箱会连记录一起删，拒绝'); return
    if os.path.isdir(r_abs):
        n = sum(len(fs) for _, _, fs in os.walk(r_abs))
        shutil.rmtree(r_abs)        # rmtree 不跟软链进去，只删链接本身
        ok(not os.path.exists(r_abs), '沙箱镜像已删（%d 个文件）' % n)
    else:
        print('  沙箱镜像本来就不在')
    for rel in ('手工备份/山晋国贸出入库总表-手工备份.xlsx', '4-写表后.xlsx', '4-手工备份-重算.xlsx', '4-写表后-重算.xlsx', '5-再跑后.xlsx'):
        f = os.path.join(OUT, rel)
        if os.path.isfile(f) and not os.path.islink(f):
            os.remove(f); print('  删本工具拷出的整表副本 %s' % rel)
    hits = {}
    for dp, _, fs in os.walk(OUT):
        for fn in fs:
            f = os.path.join(dp, fn); txt = ''
            if os.path.islink(f): continue
            if fn.endswith(('.txt', '.json', '.csv', '.log', '.md')):
                txt = open(f, encoding='utf-8', errors='replace').read()
            elif fn.endswith('.xlsx'):
                try:
                    import openpyxl
                    wb = openpyxl.load_workbook(f, read_only=True, data_only=True)
                    txt = '\n'.join(' '.join(str(v) for v in row if v is not None) for w in wb.worksheets for row in w.iter_rows(values_only=True))
                except Exception as e:
                    hits[os.path.relpath(f, OUT)] = ['读不开（%s），按有身份信息处理' % type(e).__name__]; continue
            got = [lab for (pat, lab) in RULES[:4] if pat.search(txt)]
            if got: hits[os.path.relpath(f, OUT)] = got
    for f, lab in sorted(hits.items()):
        print('    %s：%s' % (f, '、'.join(lab)))     # 只报文件和种类，不打值
    ok(not hits, '记录目录扫车牌、手机号、身份证、openid：%d 个文件有' % len(hits))

record_shas(A.step, hide_src=(A.step == '1换入' and IS_REAL))
{'1换入': step1, '2备份': step2, '3对账': step3, '4写表': step4, '5再跑': step5, '回滚': rollback, '还原脚本': restore_script, '清沙箱': clean_sandbox}[A.step]()
print('\n' + ('✅ 这一步全过' if not bad else '❌ %d 项红，停。照步骤单「停止条件」办。' % bad))
print('记录目录：%s' % OUT)
sys.exit(1 if bad else 0)
