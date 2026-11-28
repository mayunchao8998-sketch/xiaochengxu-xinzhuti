#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""闻喜库每日对账 · 一键跑

    python3 recon_daily.py

零参数。自己找大表、自己找最新的小程序流水表、缓存值空了自己重算临时副本。

它查的是「系统外部的锚点对不对得上」，不是「表里的数自洽不自洽」——
后者 check_ledger 已经在做，而且漏掉一整车时它照样全绿（结存＝入库减出库，
漏一车结存跟着虚高一车，恒等式永远闭合）。

退出码 0 = 三方对得上；1 = 有疑点，逐条查明；2 = 跑不起来（缺文件/环境）。
"""
import sys, os, re, glob, shutil, subprocess, tempfile, datetime, argparse

try:
    import openpyxl
except ImportError:
    sys.exit('需要 openpyxl：pip3 install openpyxl --break-system-packages')

HOME = os.path.expanduser('~')


def guess_archive():
    """找「厂边库」根目录。

    脚本本身就躺在 厂边库/04-库存台账/ 下，所以自身位置最靠谱；
    再兜底几个常见挂载点——同一份脚本在 Mac 本机和挂载 VM 里看到的路径不一样。
    """
    here = os.path.dirname(os.path.abspath(__file__))
    cands = [os.path.dirname(here)]                       # 04-库存台账 的上一级
    cands += [os.path.join(HOME, *p) for p in [
        ('Desktop', '厂边库'),                             # Mac 本机
        ('mnt', 'Desktop', '厂边库'),                      # device_bash 的挂载 VM
    ]]
    for c in cands:
        if os.path.isdir(os.path.join(c, '04-库存台账')):
            return c
    return cands[0]


DEF_ARCHIVE = guess_archive()

# 出库表 / 入库表列位（与 cols.py 的 O_* / I_* 一致）
O_CODE, O_TICKET, O_DATE, O_TYPE, O_SPEC = 1, 2, 3, 4, 8
O_PIECES, O_WEIGHT, O_PRICE, O_SALE, O_STATE = 11, 12, 13, 14, 19
O_TRUCK = 6
I_DATE, I_SPEC, I_WEIGHT, I_AMT, I_STATE = 3, 6, 10, 12, 14
I_TRUCK = 4
# 小程序入库从这天起（问1303-04）；此前的入库是上线前历史，单列、不进额度「已用」
GO_LIVE = '2026-08-29'
# 已登记、只记不改的数据差：单号 → 台账编号。只豁免这张单，别的单有差照样不通过
KNOWN_PLATE_DIFF = {'SJTH-202608-007': '问1303-06'}

# 只认 8 位连续日期或 YYYY-MM-DD，且月 01-12、日 01-31。
# 不加这道，SJTH-202608-001 里的「202608-00」会被认成 2026-08-00 这种鬼日期。
DATE_RE = re.compile(r'(?<!\d)(20\d{2})-?(0[1-9]|1[0-2])-?(0[1-9]|[12]\d|3[01])(?!\d)')
# 单据编号：新规 SJTH-YYYYMM-NNN，兼容历史 CK/RK+8位日期
CODE_RE = re.compile(r'(SJTH-\d{6}-\d{3}|[CR]K\d{8}-?\d{0,3})', re.I)
# 车牌。三处写法都要认：大表 F 列的「晋M05377D、晋M06865D」、
# 小程序旧单挤在一格的「晋M05377D 晋 M06865D」（中间带空格）、凭证文件名尾巴上的车牌。
PLATE_RE = re.compile(
    r'[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼]\s*[A-Z]\s*[A-Z0-9]{5,6}')


def plates(*vals):
    """从任意几段文本里把车牌抠出来去重。空格一律去掉再比。"""
    got = set()
    for v in vals:
        for m in PLATE_RE.finditer(str(v or '')):
            got.add(m.group(0).replace(' ', ''))
    return got


def car_trips(groups):
    """车次 = Σ 每张单内的不同车牌数。

    **车次不是车辆数**：晋M05377D 8-26 拉了一趟、8-27 又拉一趟，那是两车，不是一辆车。
    所以只能在一张单**内部**去重，再跨单相加；全局去重会把跑了两趟的车算成一车。
    单里一个车牌都没抠出来的，按一单一车兜底——宁可少算，不凭空多算。

    groups: {单号: [该单所有行的车牌文本, ...]}
    """
    n = 0
    for _, vals in groups.items():
        n += max(len(plates(*vals)), 1)
    return n



def ymd(v):
    if isinstance(v, (datetime.date, datetime.datetime)):
        return v.strftime('%Y-%m-%d')
    return str(v).strip()[:10] if v else ''


def num(v):
    return float(v) if isinstance(v, (int, float)) else None


def rows_of(ws, spec_col, weight_col):
    """真数据行 ＝ 规格或重量有值。

    绝不用单号列过滤：一张提货单多个规格时，续行的单号是空的（A 列公式继承上一行），
    按单号筛会把续行整个丢掉——行数少了、总吨数没人核，一路错到底。
    """
    return [r for r in range(2, ws.max_row + 1)
            if ws.cell(r, spec_col).value or ws.cell(r, weight_col).value]


def find_ledger(archive):
    p = os.path.join(archive, '04-库存台账', '山晋国贸出入库总表.xlsx')
    return p if os.path.exists(p) else None


def find_flow(archive):
    """找最新的小程序《出入库流水表》。

    **按落盘时间（mtime）排，不按文件名里的日期。**
    文件名不可靠：同一天导第二份常写成「…202608281.xlsx」（末尾加序号），
    这时 20260828 后面跟着数字，日期正则的后视断言不匹配，识别成空日期——
    照文件名排就会挑中上一份旧的，拿旧快照比出一堆过时差异。2026-08-28 踩过。
    mtime 才是「哪份最后写进来」的可靠判据。
    """
    cand = []
    for p in glob.glob(os.path.join(archive, '03-导出对账表', '**', '*.xlsx'), recursive=True):
        b = os.path.basename(p)
        if b.startswith('.') or '流水' not in b:
            continue
        ds = ['-'.join(m) for m in DATE_RE.findall(b)]
        cand.append((os.path.getmtime(p), max(ds) if ds else '', p))
    if not cand:
        return None, ''
    cand.sort(reverse=True)
    mt, day, path = cand[0]
    # 文件名里没认出日期时，用落盘日期代替，好判断新鲜度
    return path, day or datetime.date.fromtimestamp(mt).strftime('%Y-%m-%d')


def recalc(src):
    """大表跑过 finalize 之后缓存值是空的（fullCalcOnLoad=True，等打开时才算）。
    拷一份到临时目录用 LibreOffice 重算，绝不动用户那份正式表——在正式表上重算会掉隐藏列标记。
    """
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from office.soffice import find_soffice
    soffice = find_soffice() or shutil.which('libreoffice')
    if not soffice:
        return None, '这台机器上没装 LibreOffice'
    d = tempfile.mkdtemp(prefix='recon_')
    # 问1090-03 临时目录残渣闸：退出时清；被 SIGALRM／SIGTERM 杀也清，清完仍按原信号退出
    import atexit, signal
    atexit.register(shutil.rmtree, d, True)
    def _bye(sig, _f, _d=d):
        shutil.rmtree(_d, True)
        signal.signal(sig, signal.SIG_DFL)
        os.kill(os.getpid(), sig)
    for _s in (signal.SIGALRM, signal.SIGTERM):
        signal.signal(_s, _bye)
    tmp = os.path.join(d, os.path.basename(src))
    shutil.copy2(src, tmp)
    # 输出必须落到另一个目录：源和目标同名同路径时 soffice 直接拒绝执行，什么也不干
    outd = os.path.join(d, 'out')
    os.makedirs(outd, exist_ok=True)
    try:
        r = subprocess.run([soffice, '--headless', '--norestore', '--convert-to',
                            'xlsx:Calc MS Excel 2007 XML', '--outdir', outd, tmp],
                           capture_output=True, timeout=300)
        dst = os.path.join(outd, os.path.basename(src))
        if os.path.exists(dst):
            return dst, ''
        err = (r.stderr or b'').decode('utf8', 'ignore').strip() \
            or (r.stdout or b'').decode('utf8', 'ignore').strip()
        return None, f'重算没产出文件（退出码 {r.returncode}）{(" · " + err[:200]) if err else ""}'
    except subprocess.TimeoutExpired:
        return None, '重算超时（300 秒）'
    except Exception as e:
        return None, f'重算出错：{e}'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('ledger', nargs='?', help='总表路径，默认自动找')
    ap.add_argument('--archive', default=DEF_ARCHIVE)
    ap.add_argument('--xcx', help='小程序流水表，默认自动找最新的')
    a = ap.parse_args()

    archive = os.path.expanduser(a.archive)
    ledger = a.ledger or find_ledger(archive)
    if not ledger or not os.path.exists(ledger):
        sys.exit(f'找不到总表：{ledger or os.path.join(archive, "04-库存台账")}')

    bad = 0
    lines = []
    def P(s=''):
        print(s); lines.append(s)
    def ok(c, m):
        nonlocal bad
        P(('  通过   ' if c else '  不通过 ') + m)
        if not c: bad += 1
    def note(m): P('  注意   ' + m)

    P('=' * 72)
    P('  闻喜库每日对账 · 外部锚点检查      ' + datetime.datetime.now().strftime('%Y-%m-%d %H:%M'))
    P('=' * 72)

    wb = openpyxl.load_workbook(ledger, data_only=True)
    out, inn = wb['出库表'], wb['入库表']
    tz = wb['库存台账（按规格）']

    # 缓存值空 = 跑过 finalize。自己重算一份临时副本，不要求人工先动手。
    if num(tz.cell(24, 4).value) is None:
        P('\n  （总表缓存值为空，说明跑过 finalize；正在拷贝副本重算，不动你那份正式表）')
        tmp, why = recalc(ledger)
        if tmp:
            wb = openpyxl.load_workbook(tmp, data_only=True)
            out, inn, tz = wb['出库表'], wb['入库表'], wb['库存台账（按规格）']
            P('  （重算完成）')
        else:
            note(f'算不了缓存值：{why}。勾稽类检查会跳过。'
                 '用 WPS/Excel 打开一次总表让它自动重算，再跑一遍即可。')

    orows = rows_of(out, O_SPEC, O_WEIGHT)
    live = [r for r in orows if str(out.cell(r, O_STATE).value or '正常') == '正常']
    ow = sum(float(out.cell(r, O_WEIGHT).value or 0) for r in live)
    have_days = {ymd(out.cell(r, O_DATE).value) for r in live}
    # 大表侧按提货单号（B 列）为准。B 列只在一张单的首行填、续行留空，
    # 续行必须继承上一张单的单号——不能回退到 A 列本方单号：A 列是
    # 「CK＋日期＋当日序」的公式，同一张单的第二行会算出 CK…-02 这种新号，
    # 拿它当单号，一张两行的单会被数成两张、车次凭空多一车。
    # （2026-09-01 补录 SJTH-202608-005 时踩到：续行被认成 CK20260831-02。）
    tickets = {}
    _last_tk = ''
    for r in live:
        b = str(out.cell(r, O_TICKET).value or '').strip()
        if b:
            _last_tk = b
        c = b or _last_tk or str(out.cell(r, O_CODE).value or '').strip()
        if c:
            tickets.setdefault(c, []).append(r)

    # ── 一、取数完整性：先证明脚本自己没读漏 ────────────────────
    P('\n【一】取数完整性（先证明这个脚本自己没读漏行）')
    tz_out = num(tz.cell(24, 4).value)
    if tz_out is None:
        note('读不到库存台账合计，本项跳过')
    else:
        ok(abs(ow - tz_out) < 0.002,
           f'出库表逐行合计 {ow:.3f} 吨 ＝ 库存台账出库合计 {tz_out:.3f} 吨')
        if abs(ow - tz_out) >= 0.002:
            note('对不上说明取数漏行或多行——首先检查是不是按单号列过滤了，续行不填单号。')
    P(f'         出库 {len(live)} 行 / {len(tickets)} 张单 / {len(have_days)} 个业务日')

    # ── 二、外部锚点：归档目录里的业务日期 vs 出库表 ────────────
    # 整个脚本的灵魂：不看表里的数，看外面有没有痕迹。
    P('\n【二】外部锚点 · 归档凭证的日期 vs 出库表')
    seen = {}
    for sub in ['09-我方销售结算单', '01-装车单与磅单']:
        for p in glob.glob(os.path.join(archive, sub, '**', '*'), recursive=True):
            if os.path.isdir(p):
                continue
            b = os.path.basename(p)
            if b.startswith('.'):
                continue
            # 单号已经入账的凭证不作日期缺口：销售结算单/定价单的文件名带的是
            # 结算日、定价日，跟实际发货日本来就可以差一两天（005 结算 8-30、发货 8-31）。
            if {c.upper() for c in CODE_RE.findall(b)} & {t.upper() for t in tickets}:
                continue
            for m in DATE_RE.finditer(b):
                seen.setdefault(f'{m.group(1)}-{m.group(2)}-{m.group(3)}', []).append(
                    os.path.relpath(p, archive))
    # 计划单/定价单/结算单上的日期是计划日、定价日、结算日，跟实际发货日
    # 差一两天是常态（005：8-30 定价开单、8-31 实际发车）。逐日严格比会天天误报，
    # 误报一多人就不看了，比漏报更危险。所以给 ±2 天窗口；真漏一整车时，
    # 【三】单号锚点和【三之三】序号连续性照样抓得到，不靠这一节兜底。
    def _near(d, days=2):
        try:
            dt = datetime.date(*map(int, d.split('-')))
        except Exception:
            return False
        for k in range(-days, days + 1):
            if (dt + datetime.timedelta(days=k)).strftime('%Y-%m-%d') in have_days:
                return True
        return False
    miss = sorted(d for d in seen if not _near(d))
    ok(not miss, f'归档里有凭证痕迹的 {len(seen)} 个日期，出库表都有对应记录'
                 if not miss else f'{len(miss)} 个日期有凭证痕迹却没有出库记录')
    for d in miss:
        P(f'         ✗ {d}')
        for f in sorted(seen[d])[:6]:
            P(f'             {f}')
        note(f'{d} 逐张打开看图，确认有没有盖章＋签字的实物出库单。有就是漏记一整车。')

    # ── 三、单号锚点 ────────────────────────────────────────────
    P('\n【三】单号锚点 · 凭证文件名里的编号 vs 出库表')
    tbl = {c.upper() for c in tickets}
    files = {}
    for sub in ['09-我方销售结算单', '01-装车单与磅单']:
        for p in glob.glob(os.path.join(archive, sub, '**', '*'), recursive=True):
            if os.path.isdir(p):
                continue
            for m in CODE_RE.finditer(os.path.basename(p)):
                files.setdefault(m.group(1).upper(), []).append(os.path.relpath(p, archive))
    orphan = sorted(c for c in files if not c.startswith('RK') and c not in tbl)
    ok(not orphan, '凭证上的出库单号都能在出库表找到'
                   if not orphan else f'{len(orphan)} 个单号有凭证、表里没有')
    for c in orphan:
        P(f'         ✗ {c}')
        for f in sorted(files[c])[:4]:
            P(f'             {f}')

    # ── 三之二、车数锚点 ────────────────────────────────────────
    # 一张提货单可以派两辆车。凡是报「N 车」，单位是车不是单——
    # 2026-08-28 经营周报按单据条数数车，一单两车的 SJTH-202608-002 被算成 1 车，
    # 印出「出库 2 车」而实际 3 车。吨数金额全对，所以别的检查项一个都没响。
    P('\n【三之二】车数锚点 · 凭证车牌 vs 大表车牌')
    tgroups = {c: [out.cell(r, O_TRUCK).value for r in rs] for c, rs in tickets.items()}
    tbl_trips = car_trips(tgroups)
    tbl_plates = plates(*[out.cell(r, O_TRUCK).value for r in live])
    doc_plates, doc_pairs = set(), set()
    in_doc_plates = set()   # 入库车的照片（文件名带 RK 单号）：只比入库表（问1303-02①）
    for sub in ['09-我方销售结算单', '01-装车单与磅单']:
        for pth in glob.glob(os.path.join(archive, sub, '**', '*'), recursive=True):
            if not os.path.isdir(pth):
                b = os.path.basename(pth)
                ps = plates(b)
                if re.search(r'RK\d{8}', b, re.I):
                    in_doc_plates |= ps
                    continue
                doc_plates |= ps
                cs = [m.group(1).upper() for m in CODE_RE.finditer(b)]
                for c in (cs or ['']):
                    for pl in ps:
                        doc_pairs.add((c, pl))
    P(f'         大表 {tbl_trips} 车次（{len(tbl_plates)} 个车牌，同一辆车跑两趟算两车）'
      f'：{sorted(tbl_plates)}')
    if not doc_plates:
        note('凭证文件名里一个车牌都没有，本项没法比。'
             '归档时建议把车牌写进文件名（出库单-客户-日期-单号-序-车牌.jpg）。')
    else:
        P(f'         凭证 {len(doc_pairs)} 车次（单号＋车牌配对去重）')
        ok(len(doc_pairs) <= tbl_trips,
           f'凭证车次 {len(doc_pairs)} ≤ 大表车次 {tbl_trips}'
           if len(doc_pairs) <= tbl_trips
           else f'凭证有 {len(doc_pairs)} 车次，大表只记了 {tbl_trips} 车次')
        onlyDoc = sorted(doc_plates - tbl_plates)
        ok(not onlyDoc, f'凭证上的 {len(doc_plates)} 个车牌，大表都有'
                        if not onlyDoc else f'{len(onlyDoc)} 个车牌有凭证、大表没有')
        for c in onlyDoc:
            P(f'         ✗ {c}')
        if onlyDoc:
            note('凭证上有、大表没有＝很可能漏了一整车，或者两个车牌被挤进同一格没拆开。')
    if in_doc_plates:
        in_tbl_plates = plates(*[inn.cell(r, I_TRUCK).value
                                 for r in rows_of(inn, I_SPEC, I_WEIGHT)])
        onlyIn = sorted(in_doc_plates - in_tbl_plates)
        ok(not onlyIn, f'入库照上的 {len(in_doc_plates)} 个车牌，入库表都有'
                       if not onlyIn else f'{len(onlyIn)} 个车牌有入库照、入库表没有')
        for c in onlyIn:
            P(f'         ✗ {c}')

    # ── 四、售价：不许挂暂估、不许留空 ──────────────────────────
    # ── 三之三、提货单号连续性：当月序号不许断 ──────────────────
    # 序号是开单时发出去的，发出去就得在大表找到落点。缺号＝要么漏登一整车、
    # 要么作废了没留记录。SJTH-202608-005 漏了两天没人发现，就是没人盯序号。
    P('\n【三之三】提货单号连续性（当月序号不许断）')
    import collections as _collections
    by_month = _collections.defaultdict(set)
    for t in tickets:
        m = re.fullmatch(r'SJTH-(\d{6})-(\d{3})', t.upper())
        if m:
            by_month[m.group(1)].add(int(m.group(2)))
    for sub in ['09-我方销售结算单', '01-装车单与磅单', '99-临时']:
        for f in glob.glob(os.path.join(archive, sub, '**', '*'), recursive=True):
            for c in CODE_RE.findall(os.path.basename(f)):
                m = re.fullmatch(r'SJTH-(\d{6})-(\d{3})', c.upper())
                if m:
                    by_month[m.group(1)].add(int(m.group(2)))
    if not by_month:
        note('还没有 SJTH 单号，跳过')
    for mm in sorted(by_month):
        nums = by_month[mm]
        intbl = set()
        for t in tickets:
            m = re.fullmatch(r'SJTH-(\d{6})-(\d{3})', t.upper())
            if m and m.group(1) == mm:
                intbl.add(int(m.group(2)))
        gaps = [n for n in range(1, max(nums) + 1) if n not in nums]
        ok(not gaps,
           f'{mm} 序号 1–{max(nums):03d} 连续，无缺号' if not gaps
           else f'{mm} 缺号：' + '、'.join(f'SJTH-{mm}-{n:03d}' for n in gaps))
        if gaps:
            note('缺号要么是漏登一整车，要么是作废了没记录。去小程序查这几个号，'
                 '作废的在备注里写明，别让号凭空消失。')
        only_doc = sorted(n for n in nums if n not in intbl)
        ok(not only_doc,
           f'{mm} 有凭证的单号大表都有' if not only_doc
           else f'{mm} 这些号有凭证、大表里没有：'
                + '、'.join(f'SJTH-{mm}-{n:03d}' for n in only_doc))

    # ── 三之四、临时目录里躺着没归档的正式单据 ────────────────────
    # 销售结算单 XS-202608-005 在 99-临时 躺了两天，第七节只按 09 目录找，
    # 一路报「归档里还没有这张表，跳过」——单据明明开了，脚本却当它不存在。
    P('\n【三之四】临时目录里有没有没归档的正式单据')
    formal_codes = set()
    for sub in ['09-我方销售结算单', '01-装车单与磅单']:
        for f in glob.glob(os.path.join(archive, sub, '**', '*'), recursive=True):
            _b = os.path.basename(f)
            formal_codes |= {c.upper() for c in CODE_RE.findall(_b)}
            formal_codes |= {c.upper() for c in re.findall(r'XS-\d{6}-\d{3}', _b, re.I)}
    stray, leftover = [], []
    for f in glob.glob(os.path.join(archive, '99-临时', '**', '*'), recursive=True):
        b = os.path.basename(f)
        if os.path.isdir(f) or b.startswith('.') or b.startswith('演习') or b.startswith('_'):
            continue
        if not re.search(r'(销售结算单|出库单|入库单|提货申请单|提货计划单|定价单|磅单|到货通知单)', b):
            continue
        codes = {c.upper() for c in CODE_RE.findall(b)} | {
            c.upper() for c in re.findall(r'XS-\d{6}-\d{3}', b, re.I)}
        rel = os.path.relpath(f, archive)
        # 正式目录里已经有这个单号了 → 临时目录这份只是残留副本，可删，不算漏归档
        (leftover if codes and (codes & formal_codes) else stray).append(rel)
    ok(not stray, '99-临时 里没有该归档的正式单据' if not stray
                  else f'99-临时 里有 {len(stray)} 份正式单据没归档')
    for f in sorted(stray)[:10]:
        P(f'         ✗ {f}')
    if stray:
        note('正式单据留在临时目录，等于对账脚本在正式目录找不到它、当它没开过。'
             '按《归档命名规范》挪进 09-我方销售结算单 / 01-装车单与磅单 的对应月份。')
    if leftover:
        note(f'另有 {len(leftover)} 份是已归档后留在临时目录的副本，可删：'
             + '、'.join(os.path.basename(f) for f in sorted(leftover)[:5]))

    P('\n【四】销售单价')
    nop = [r for r in live if not (float(out.cell(r, O_PRICE).value or 0) > 0)]
    ok(not nop, '每一行都有销售单价'
                if not nop else f'{len(nop)} 行没有销售单价（系统不再自动估价，须库管补填）')
    for r in nop[:8]:
        P(f'         ✗ 第 {r} 行 {out.cell(r, O_SPEC).value} '
          f'{out.cell(r, O_DATE).value} {out.cell(r, O_TICKET).value or ""}')
    prices = sorted({float(out.cell(r, O_PRICE).value or 0) for r in live if out.cell(r, O_PRICE).value})
    P(f'         表里出现的售价：{prices}')
    note('逐个对一遍盖章定价单。跟定价单不符的是挂着暂估，让库管改；'
         '建龙挂牌价不是我方售价，见到它就是错的。')

    # ── 五、大表 ↔ 小程序 ───────────────────────────────────────
    P('\n【五】大表 ↔ 小程序')
    flow, flow_day = (a.xcx, '') if a.xcx else find_flow(archive)
    if not flow or not os.path.exists(flow):
        note('没找到小程序导出的流水表。让用户在小程序流水页点「导出 Excel」，'
             '存进 03-导出对账表/YYYY-MM/ 再跑。本项跳过。')
    else:
        age = (datetime.date.today() - datetime.date(*map(int, flow_day.split('-')))).days \
            if flow_day else None
        P(f'         用的是：{os.path.relpath(flow, archive)}')
        stale = bool(age)
        if age is not None and age > 0:
            note(f'这份流水表截止到 {flow_day}，距今 {age} 天。'
                 f'小程序侧可能已经变了——先导一份新的再下结论。')

        def ok5(c, m):
            """快照一旧，这一节两个方向都不可信：2026-08-28 拿一天前的导出比，
            报了一堆并不存在的差异；2026-09-01 反过来，漏记的 005 不在旧快照里，
            五项全绿。所以过期快照一律只出「存疑」、不判通过也不计不通过——
            这一节今天就是没法核，去导张新的流水表才算数。"""
            if stale:
                note(('对上了' if c else '对不上') + '（快照旧，本项今天不作数）：' + m)
            else:
                ok(c, m)
        xw = openpyxl.load_workbook(flow, data_only=True)
        xs = xw[xw.sheetnames[0]]
        hdr = None
        for r in range(1, 12):
            if '单据编号' in [str(xs.cell(r, c).value or '') for c in range(1, 30)]:
                hdr = r
                break
        if not hdr:
            note('认不出流水表表头，跳过')
        else:
            col = {str(xs.cell(hdr, c).value or '').strip(): c for c in range(1, 30)}
            cT, cW, cD = col.get('类型'), col.get('理论重量(吨)'), col.get('业务日期')
            # 比单号要比「提货通知单号」，不是「单据编号」：
            # 2026-08-27 起提货单号就是出库单号（SJTH-YYYYMM-NNN），大表 A/B 列存的是它；
            # 小程序的「单据编号」是建单时自动生成的本方单号（CK…），两者本来就不是一回事，
            # 拿它俩比会天天报假差异。提货通知单号只在一张单的首行填，续行留空——
            # 所以按单号收集时要跳过空值，不能把空串当成一个单号。
            cC = col.get('提货通知单号')
            cC2 = col.get('单据编号')   # 逐行兜底：提货通知单号这格空的话，2026-08-27 起
            # 单据编号本身就是提货单号（SJTH-YYYYMM-NNN），不再是旧的 CK 本方单号，可以直接顶上
            cP = col.get('销售单价(元/吨)')
            cK = col.get('车牌号')
            xw_t = 0.0
            xdays, xcodes, xprices, xplates = set(), set(), set(), set()
            xg = {}
            for r in range(hdr + 1, xs.max_row + 1):
                if str(xs.cell(r, cT).value or '') != '出库':
                    continue
                w = num(xs.cell(r, cW).value)
                if w is None:
                    continue
                xw_t += w
                xdays.add(ymd(xs.cell(r, cD).value))
                v = str(xs.cell(r, cC).value or '').strip() if cC else ''
                if not v and cC2:
                    v = str(xs.cell(r, cC2).value or '').strip()
                if v:
                    xcodes.add(v.upper())
                if cP and num(xs.cell(r, cP).value):
                    xprices.add(num(xs.cell(r, cP).value))
                if cK:
                    xplates |= plates(xs.cell(r, cK).value)
                    xg.setdefault(v.upper() if v else '_', []).append(xs.cell(r, cK).value)
            ok5(abs(xw_t - ow) < 0.002, f'出库吨数：大表 {ow:.3f}　小程序 {xw_t:.3f}')
            ok5(xdays == have_days,
               f'出库业务日期：大表 {sorted(have_days)}　小程序 {sorted(xdays)}')
            ok5(xcodes == tbl, f'提货单号：大表 {sorted(tbl)}　小程序 {sorted(xcodes)}')
            if xcodes != tbl:
                onlyT = sorted(tbl - xcodes)
                if onlyT:
                    note('这些单号大表有、小程序的「提货通知单号」栏是空的：'
                         + '、'.join(onlyT) + '。让库管在改单里把提货单号补上，'
                         '否则两边只能靠吨数猜对应关系。')
            ok5(xprices == set(prices), f'销售单价：大表 {sorted(prices)}　小程序 {sorted(xprices)}')
            if cK:
                xtrips = car_trips(xg)
                # 同一张单两边车牌集合不同的单（小程序侧有行车牌记成了别的车，数据差只记不改）
                tg = {str(k).strip().upper(): v for k, v in tgroups.items()}
                diff_orders = sorted(k for k, v in xg.items() if k != '_' and k in tg
                                     and plates(*v) != plates(*tg[k]))
                # 已登记的数据差（问1303-06：SJTH-202608-007 小程序侧三行车牌记成晋L73684）。
                # 只豁免这张单本身：扣掉它之后两边车次、车牌必须仍然全等；别的单有差照样不通过。
                known = [k for k in diff_orders if k in KNOWN_PLATE_DIFF]
                unknown = [k for k in diff_orders if k not in KNOWN_PLATE_DIFF]
                base_ok = xtrips == tbl_trips and xplates == tbl_plates
                if not base_ok and known and not unknown:
                    xg2 = {k: v for k, v in xg.items() if k not in known}
                    tg2 = {k: v for k, v in tg.items() if k not in known}
                    base_ok = (car_trips(xg2) == car_trips(tg2)
                               and plates(*[x for v in xg2.values() for x in v])
                               == plates(*[x for v in tg2.values() for x in v]))
                    if base_ok:
                        P('         已登记数据差：' + '、'.join(f'{k}（{KNOWN_PLATE_DIFF[k]}）' for k in known)
                          + f'——大表 {tbl_trips} 车、小程序 {xtrips} 车，差在这几张单，其余单车次车牌全等')
                ok5(base_ok, f'出库车次：大表 {tbl_trips} 车　小程序 {xtrips} 车')
                if xplates != tbl_plates or xtrips != tbl_trips:
                    P(f'         大表 {sorted(tbl_plates)}')
                    P(f'         小程序 {sorted(xplates)}')
                    note('车数对不上：要么漏了一车，要么两个车牌被塞进同一个字段没拆开。'
                         '经营报告的车数按车牌去重算，塞一格里它数得出来，但提货申请单会逐行印错。')
                    if diff_orders:
                        note('同一张单两边车牌集合不同：' + '、'.join(diff_orders) +
                             '。不是两个车牌挤一格，是小程序侧有行的车牌记成了别的车；'
                             '数据差只记不改，已登记的见上，其余要逐单查。')
            if xdays != have_days or abs(xw_t - ow) >= 0.002:
                note('两边对不上＝有一边漏单或记错。以盖章实物出库单为准，逐单查。')

    # ── 六、三组数分开报 ────────────────────────────────────────
    P('\n【六】今日数（三组分开，别混成一句）')
    try:
        z = wb['资金与额度']
        g = lambda r: num(z.cell(r, 2).value)
        pre, used, avail, rate = g(4), g(6), g(8), g(9)
        stock, tons = g(7), g(10)
        sale, cost, gp = g(20), g(21), g(22)
        f2 = lambda v: f'{v:,.2f}' if isinstance(v, float) else '—'
        if used is not None:
            # 问1303-03：额度「已用」跟小程序 price.js fundUsed 同口径＝上线日起、非作废的入库采购额；
            # 上线前历史（08-13～08-22）单列，不占额度。大表资金页 B6 是全部累计采购，只用于恒等式。
            used_post = used_pre = 0.0
            n_post = n_pre = 0
            for r in rows_of(inn, I_SPEC, I_WEIGHT):
                if str(inn.cell(r, I_STATE).value or '正常') != '正常':
                    continue
                amt = num(inn.cell(r, I_AMT).value) or 0.0
                if ymd(inn.cell(r, I_DATE).value) < GO_LIVE:
                    used_pre += amt; n_pre += 1
                else:
                    used_post += amt; n_post += 1
            used_post, used_pre = round(used_post, 2), round(used_pre, 2)
            avail_m = round(pre - used_post, 2) if pre is not None else None
            rate_m = used_post / pre if pre else None
            P(f'         预付　已预付 {f2(pre)}　已用 {f2(used_post)}（上线日 {GO_LIVE} 起 {n_post} 行，'
              f'同小程序看板口径）　可用 {f2(avail_m)}　'
              f'使用率 {rate_m*100:.1f}%' if rate_m is not None else '')
            P(f'         上线前历史采购 {f2(used_pre)}（{n_pre} 行，{GO_LIVE} 以前，不占额度，单列）')
            P('         已登记数据差（问1303-10，只记不改）：SFN261010654（2026-10-15 晋M08418D 盘螺Φ10 35.62 吨）'
              '小程序单价 3185.82、大表 3202，金额差 576.36——小程序导出里金额停在 35.440 吨时的 113,478.88，'
              '吨数后改成 35.620 吨（10-25 用户定）金额没重算，单价被倒推成 3185.82；'
              '十月的钢厂结算单、入库单、对账发票归档里没有（02-钢厂结算单／10-发票 只到 8 月），哪边对要等这三份')
            P(f'         货　　在库 {tons:.3f} 吨　存货占用 {f2(stock)}')
            P(f'         销售　累计销售 {f2(sale)}　出库成本 {f2(cost)}　毛利 {f2(gp)}')
            if all(v is not None for v in (used, cost, stock)):
                d = used - cost - stock
                # 问1303-02③：出库吨数多于入库吨数的规格（超发），库存台账用 MAX(0,…) 把负存货压成 0，
                # 出库成本照记，恒等式就差出这部分。差额按规格解释到分，不强行配平；
                # 超发本身是数据差（问1303-07），只记不改。
                over, over_sum = [], 0.0
                for r in range(2, 24):
                    sp, tin, tout = tz.cell(r, 2).value, num(tz.cell(r, 3).value), num(tz.cell(r, 4).value)
                    avg, cst, hold = num(tz.cell(r, 7).value), num(tz.cell(r, 10).value), num(tz.cell(r, 8).value)
                    if None in (tin, tout, avg, cst, hold) or tout - tin <= 0.0005:
                        continue
                    gap = round(cst - tin * avg + hold, 2)
                    over.append((sp, tout - tin, gap)); over_sum += gap
                ok(abs(d + over_sum) < 1,
                   f'恒等式 采购 {f2(used)} － 出库成本 {f2(cost)} ＝ 在库货值 {f2(stock)}'
                   + (f'（差 {f2(d)}，由超发规格解释，见下）' if over else ''))
                for sp, t, gp_ in over:
                    P(f'         超发规格 {sp}：出库比入库多 {t:.3f} 吨，出库成本比入库金额多 {f2(gp_)} 元'
                      f'（问1303-07，数据差只记不改）')
        else:
            note('资金页读不到缓存值，本节跳过')
    except Exception as e:
        note(f'读资金页出错：{e}')

    # ── 七、小程序进出的每一张表 ↔ 大表 ────────────────────────
    # 2026-08-30 用户定：「小程序每一个导出的表，必须和大表核对无误。
    # 每导进的一个表，必须和大表核对无误。大表是退路，是所有数据的基地。」
    # 上面第五节只核了流水表这一张，其余十几张归 recon_tables.py 管。
    # 调它的 run_checks 而不是另写一遍——同一份算法只能有一处，两处必然跑偏。
    P('\n【七】小程序进出的表 ↔ 大表（逐张）')
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import recon_tables
        bad += recon_tables.run_checks(ledger, emit=P, head=False)
    except Exception as e:
        note(f'逐张核对没跑起来：{e}（单独跑 python3 recon_tables.py 看详情）')

    P('\n' + '=' * 72)
    P(f'  {"三方对得上" if not bad else str(bad) + " 项不通过，逐条查明后才算完"}')
    P('  这个脚本只查「有没有痕迹对不上」。痕迹本身要人逐张看图核实——')
    P('  判断一车发没发、多少吨、哪天发的，只认盖章＋司机签字的实物出库单。')
    P('  账面平衡不算证据：出库漏一车，结存跟着虚高一车，恒等式照样闭合。')
    P('=' * 72)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
