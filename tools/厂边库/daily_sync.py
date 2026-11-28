#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""一条命令把「小程序 → 大表 → 厂边库文件夹」三头对齐。

用户 2026-09-02 原话：**「最主要的还是数据一致问题，现在就是小程序录进去了，
大表跟不上，要不就是厂边库文件夹里没东西。」**

问题不在缺工具，在于工具散成了四五个、每个都要人记着跑、跑的顺序还不能错。
所以这里只做一件事：**把顺序固化成一条命令**，让「今天到底一致没一致」有个准信。

    python3 daily_sync.py                  # 默认：归档凭证+改名+报差异，账一个字不动（自动任务就跑这个）
    python3 daily_sync.py --readonly       # 纯看：连凭证也不解，只报差异
    python3 daily_sync.py --apply          # 该补的补上（补价+补单+重算大表），写之前自动备份

干六件事，顺序不能换：

  1. 收料   —— 找到今天那封 17:30 邮件带下来的三样：流水表、指导价、凭证 zip
  2. 归档   —— 凭证 zip 按包里的相对路径解进厂边库（这就是「文件夹里没东西」的解法）
  3. 补价   —— sync_prices_from_mp.py：指导价缺哪期补哪期（价必须先补，见下）
  4. 补单   —— sync_from_flow.py：小程序有、大表没有的出库行补录
  5. 重算   —— recalc → finalize（体检脚本在 skill 的 scripts/ 里，有就跑）
  6. 报账   —— 还剩哪些不一致，逐条列出来

**为什么价必须在单之前补**：出库行入账那一刻要按发货当日指导价算采购成本，
表里没有那期就退回上一期，金额当场就错了，事后补价也不会自动纠正。
2026-08-15 那次栽的就是这个顺序。

写之前先让用户关掉 Excel。他开着表时写回等于白写——他一保存就把写进去的整个盖回去，
而且不报任何错。
"""
import argparse
import datetime
import glob
import hashlib
import os
import re
import shutil
import subprocess
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.dirname(HERE)                    # 厂边库/
LEDGER = os.path.join(HERE, '山晋国贸出入库总表.xlsx')
EXPORT_DIR = os.path.join(BASE, '03-导出对账表')
TMP_DIR = os.path.join(BASE, '99-临时')

STEP = 0


def _sha(p):
    with open(p, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()


def _restore(bak, ledger, sha0):
    """2026-09-28 V5 ⑥ 审核：用改表前备份还原大表，还原后核 sha；失败不抛、不删备份，打一行叫人手工覆盖（调用处退出码 10）。"""
    try:
        shutil.copy2(bak, ledger)
        assert _sha(ledger) == sha0
        return True
    except Exception as e:
        print(f'\n✗ 大表还原失败（{e!r}），用 99-临时/{os.path.basename(bak)} 手工覆盖回去。退出码 10。')
        return False


def _price_last_row(p):
    import cols
    from openpyxl import load_workbook
    ws = load_workbook(p)[cols.PRICES]
    last = max([r for r in range(cols.PRICE_ROW_MIN, ws.max_row + 1)
                if str(ws.cell(r, cols.P_DATE).value or '')[:2] == '20' and ws.cell(r, cols.P_DIA).value is not None] or [0])
    return cols.PRICE_ROW_MAX, last


# 2026-09-28 V5 ⑩ 审核：取价上限读表里公式的实际上限——入库表、当日库存里全部 指导价!$X$2:$X$N 的 N 取最小；一个都没有返回 None
_CAP_RE = re.compile(r"(?:'指导价'|指导价)!\$?[A-Z]{1,3}\$?2:\$?[A-Z]{1,3}\$?(\d+)(?!\d)")
def _formula_cap(p):
    import cols
    from openpyxl import load_workbook
    wb = load_workbook(p)
    ns = [int(n) for s in (cols.IN_SHEET, cols.TODAY) if s in wb.sheetnames for row in wb[s].iter_rows() for c in row
          if isinstance(c.value, str) and c.value.startswith('=') for n in _CAP_RE.findall(c.value)]
    return min(ns) if ns else None


def _cells(p):
    from openpyxl import load_workbook
    wb = load_workbook(p)
    return [(ws.title, [(c.coordinate, c.value) for row in ws.iter_rows() for c in row if c.value is not None])
            for ws in wb.worksheets]


def head(t):
    global STEP
    STEP += 1
    print('\n' + '─' * 68)
    print(f'【{STEP}】{t}')
    print('─' * 68)


def newest(pattern):
    """按 mtime 挑最新的。别按文件名里的日期挑——文件名末尾带序号时日期正则匹配空、
    排到最后，会挑中昨天那份，拿旧快照比出一堆早就修好的『差异』（2026-08-28 踩过）。"""
    fs = [f for f in glob.glob(pattern, recursive=True)
          if not os.path.basename(f).startswith(('~$', '_'))]
    if not fs:
        return None
    fs.sort(key=os.path.getmtime)
    return fs[-1]


def run(script, *args):
    p = os.path.join(HERE, script)
    if not os.path.exists(p):
        print(f'  ⚠ 没有 {script}，这一步跳过')
        return None
    r = subprocess.run([sys.executable, p, *args], capture_output=True, text=True)
    out = (r.stdout + r.stderr).rstrip()
    for line in out.splitlines():
        print('  ' + line)
    if r.returncode != 0:
        print(f'  ✗ {script} 退出码 {r.returncode}')
    return r


def _dir_hashes(d):
    """目标目录里已有文件的内容指纹。用来认出「同一张凭证，只是改过名」——
    2026-09-02 踩过：把 `出库单-陕西华欣创-20260901-SJTH-`（没扩展名、没单号）改名成
    规范名之后，凭证包里那一份又被当成「新文件」要求解压，一解就多出一份重名不同名的副本。
    只比文件名认不出改过名的，必须比内容。"""
    import hashlib
    out = {}
    if not os.path.isdir(d):
        return out
    for n in os.listdir(d):
        f = os.path.join(d, n)
        if not os.path.isfile(f):
            continue
        try:
            with open(f, 'rb') as fh:
                out[hashlib.md5(fh.read()).hexdigest()] = n
        except OSError:
            pass
    return out


def unpack_evidence(zp, apply_, strict=False):
    """凭证 zip 按包里的相对路径解进厂边库。同名不覆盖；改过名的按内容指纹认出来，也不重复解。
    盖章件是原始凭证，覆盖没有好处，冲突一律报出来让人看。

    strict=True（无人值守的 --archive-only 用）：包里文件名没有完整单号的，一律不解，只报。
    2026-09-03 踩的：09-02 那个旧包里的 `出库单-山西超跃钢铁-20260830-SJTH`（单号被截、没车牌）
    跟已归档的 `出库单-超跃-20260831-SJTH-202608-005-晋M95868.jpg` 是同一张纸的两次拍照，
    md5 不同、躲过了内容去重，解进去就是一份永远被体检①点名、机器又找不着的垃圾，
    而这条桥默认删不掉文件。云函数早已加了「单号形状不合格就退回本方单号」的闸门
    （evidence.js/planFor），现在还冒半截号的必定来自旧包，旧包的东西早归档过了，不解不丢东西。
    有人盯着跑 --apply 时不启用——人能当场判断。"""
    import hashlib
    added, skipped, clash, renamed = [], [], [], []
    with zipfile.ZipFile(zp) as z:
        for n in z.namelist():
            if n.endswith('/') or n.startswith(('__MACOSX', '.')):
                continue
            rel = n.replace('\\', '/').lstrip('/')
            if '..' in rel.split('/'):
                clash.append((rel, '路径里有 ..，不解'))
                continue
            dst = os.path.join(BASE, rel)
            if os.path.exists(dst):
                skipped.append(rel)
                continue
            base = os.path.basename(rel)
            # 先比内容，再看文件名（2026-09-05 调整顺序）：
            # 半截号的重拍件只要内容已经归档过，就是「同一张纸的另一次拍照」，
            # 认出来跳过即可，不该每趟都当问题报——顺序反了会永远报同一条。
            h = hashlib.md5(z.read(n)).hexdigest()
            have = _dir_hashes(os.path.dirname(dst))
            if h in have:
                renamed.append((rel, have[h]))
                continue
            if strict and base.startswith('出库单') and not CODE_RE.search(base):
                clash.append((rel, '文件名里没有完整单号，多半是旧包里的重拍件，自动模式不解'
                                   '（要解就人工跑 --apply 并当场核对）'))
                continue
            added.append(rel)
            if apply_:
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                with z.open(n) as src, open(dst, 'wb') as f:
                    shutil.copyfileobj(src, f)
    return added, skipped, clash, renamed



# ── 凭证体检：把「每次核账都要人工收拾」的三类活变成机器的事 ──────────
#
# 2026-09-02 用户原话：**「为啥你总是丢三落四？每次核账都得调整这么长时间。」**
# 复盘下来，拖时间的从来不是比数，是这三件反复出现的杂事：
#   ① 文件名里没有完整单号 → 机器看不见它 → 每次都要人工改名
#   ② 同一张图两个名字（改过名又解压了一次）→ 目录越堆越乱
#   ③ 一张单派了两三辆车，盖章件只归了一张 → 缺凭证，但没人点名说缺哪辆
# 这三件以前全靠人记着做，所以同一类毛病一犯再犯。现在每次跑 daily_sync 自动查。
CODE_RE = re.compile(r'(?:SJTH|XS)-\d{6}-\d{3}')
PLATE_RE = re.compile(r'[一-龥][A-Z][A-Z0-9]{4,6}')


def evidence_health(apply_):
    """扫 09-我方销售结算单/ 下的盖章件，报三类病；--apply 时自动改名、并重复文件。"""
    root = os.path.join(BASE, '09-我方销售结算单')
    if not os.path.isdir(root):
        print('  没有 09-我方销售结算单 目录，跳过。')
        return
    files = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in ('_to_delete',)]
        for fn in filenames:
            if fn.startswith('.') or fn.startswith('~$'):
                continue
            # 只认拍照件。这个目录里还躺着我方定价单 xlsx、给财务的打包 zip，
            # 它们不是盖章凭证，混进来会让下面三项全报假的。
            # 没有扩展名的**要收**——从手机直接丢进来的常常就是这样，正是要抓的那一类。
            ext = os.path.splitext(fn)[1].lower()
            if ext and ext not in ('.jpg', '.jpeg', '.png', '.heic', '.pdf'):
                continue
            files.append(os.path.join(dirpath, fn))

    # ① 文件名里没有完整单号
    noCode = [f for f in files
              if os.path.basename(f).startswith('出库单') and not CODE_RE.search(os.path.basename(f))]
    if noCode:
        print(f'  ✗ {len(noCode)} 张盖章件的文件名里没有完整单号——对账脚本永远找不到它们：')
        for f in noCode:
            print('      ' + os.path.relpath(f, BASE))
        print('      正确写法：出库单-<客户简称>-<YYYYMMDD>-<提货单号>-<车牌>.jpg')
        print('      （云函数打包时已按这个格式命名；还出现半截号，说明那张单的'
              '「提货单号」栏被人填了半截，去小程序把它补全，下次打包就对了。）')
    else:
        print('  ✓ 盖章件文件名都带完整单号')

    # ② 同一张图两个名字：按内容 md5 比，认得出改过名的
    by_md5 = {}
    for f in files:
        try:
            h = hashlib.md5(open(f, 'rb').read()).hexdigest()
        except OSError:
            continue
        by_md5.setdefault(h, []).append(f)
    dup = {h: v for h, v in by_md5.items() if len(v) > 1}
    if dup:
        print(f'  ✗ {len(dup)} 组同图不同名（多半是改名后又解压了一次）：')
        for h, v in dup.items():
            # 留名字最规范的那个（带完整单号 + 带车牌 + 最长）
            keep = sorted(v, key=lambda p: (bool(CODE_RE.search(os.path.basename(p))),
                                            bool(PLATE_RE.search(os.path.basename(p))),
                                            len(os.path.basename(p))))[-1]
            print('      留 ' + os.path.relpath(keep, BASE))
            for p in v:
                if p == keep:
                    continue
                print('      ' + ('移走 ' if apply_ else '待移走 ') + os.path.relpath(p, BASE))
                if apply_:
                    td = os.path.join(os.path.dirname(p), '_to_delete')
                    os.makedirs(td, exist_ok=True)
                    dst = os.path.join(td, '重名同图-' + os.path.basename(p))
                    if not os.path.basename(p).lower().endswith(('.jpg', '.jpeg', '.png', '.pdf')):
                        dst += '.jpg'      # 从手机直接丢进来的常常连扩展名都没有
                    shutil.move(p, dst)
    else:
        print('  ✓ 没有同图不同名')

    # ③ 一单多车，盖章件缺哪辆：拿大表出库表的车牌当基准
    try:
        import openpyxl
        ws = openpyxl.load_workbook(LEDGER, data_only=True)['出库表']
    except Exception as e:
        print(f'  （读不出大表出库表，跳过多车凭证核对：{e}）')
        return
    want = {}
    cur = ''
    for r in range(2, ws.max_row + 1):
        a, b = ws.cell(row=r, column=1).value, ws.cell(row=r, column=2).value
        if b:
            cur = str(b).strip()
        elif a:
            cur = str(a).strip()
        if not CODE_RE.fullmatch(cur or ''):
            continue
        if str(ws.cell(row=r, column=19).value or '') == '作废':
            continue
        tk = str(ws.cell(row=r, column=6).value or '').strip()
        for m in PLATE_RE.findall(tk):
            want.setdefault(cur, set()).add(m)
    have = {}
    names = [os.path.basename(f) for f in files]
    for n in names:
        m = CODE_RE.search(n)
        if not m:
            continue
        for p in PLATE_RE.findall(n):
            have.setdefault(m.group(0), set()).add(p)
    miss = []
    for code, plates in sorted(want.items()):
        got = have.get(code, set())
        gap = plates - got
        if gap:
            miss.append((code, sorted(gap), len(plates)))
    if miss:
        print(f'  ✗ {len(miss)} 张单的盖章件不齐（一车一张，缺哪辆点名）：')
        for code, gap, n in miss:
            print(f'      {code}　共 {n} 车，缺 ' + '、'.join(gap))
        print('      缺的去问库房要，或让库管在小程序那张单上补传。')
        print('      【只催凭证，不动账】本公司口径：**有了提货单就是出库**（2026-09-02 用户定）。')
        print('      盖章实物单没回来，只说明纸还在路上，**不是“可能没发货”**——')
        print('      不许据此撤出库行、不许减销售额、不许去问用户“要不要裁掉”。')
    else:
        print('  ✓ 每张单的每一辆车都有盖章件')


def check_stock_alerts(ledger_path):
    """读大表入库表/出库表，算各规格结存，标出结存为零或偏低的规格。
    用途：库管已批的计划里要提某个规格的货，但库里其实已经没了——这种事没人盯就没人知道。
    这一步纯读，不改任何东西。"""
    try:
        import openpyxl
    except ImportError:
        print('  ⚠ 没有 openpyxl，跳过库存预警。')
        return

    try:
        wb = openpyxl.load_workbook(ledger_path, data_only=True)
    except Exception as e:
        print(f'  ✗ 打不开大表：{e}')
        return

    # ── 入库表：F 规格(col6)、J 理论重量(col10)、N 单据状态(col14) ──
    stock = {}   # {规格: 结存吨数}
    try:
        ws_in = wb['入库表']
        for r in range(2, ws_in.max_row + 1):
            status = str(ws_in.cell(row=r, column=14).value or '').strip()
            if status == '作废':
                continue
            spec = str(ws_in.cell(row=r, column=6).value or '').strip()
            if not spec:
                continue
            w = ws_in.cell(row=r, column=10).value
            try:
                w = float(w)
            except (TypeError, ValueError):
                continue
            stock[spec] = stock.get(spec, 0) + w
    except Exception as e:
        print(f'  ✗ 读入库表失败：{e}')
        return

    # ── 出库表：D 类型(col4)、H 规格(col8)、L 理论重量(col12)、S 单据状态(col19) ──
    try:
        ws_out = wb['出库表']
        for r in range(2, ws_out.max_row + 1):
            status = str(ws_out.cell(row=r, column=19).value or '').strip()
            if status == '作废':
                continue
            typ = str(ws_out.cell(row=r, column=4).value or '').strip()
            # 直发不走库存，不扣结存
            if typ == '直发':
                continue
            spec = str(ws_out.cell(row=r, column=8).value or '').strip()
            if not spec:
                continue
            w = ws_out.cell(row=r, column=12).value
            try:
                w = float(w)
            except (TypeError, ValueError):
                continue
            stock[spec] = stock.get(spec, 0) - w
    except Exception as e:
        print(f'  ✗ 读出库表失败：{e}')
        return

    wb.close()

    if not stock:
        print('  （入库表和出库表都是空的，没有库存数据。）')
        return

    # ── 分类报告 ──
    zero = []    # 结存 ≤ 0
    low = []     # 结存 > 0 但 ≤ 10 吨
    ok = []      # 结存 > 10 吨
    for spec in sorted(stock.keys()):
        bal = round(stock[spec], 3)
        if bal <= 0:
            zero.append((spec, bal))
        elif bal <= 10:
            low.append((spec, bal))
        else:
            ok.append((spec, bal))

    if zero:
        print(f'  ✗ {len(zero)} 个规格结存见底（≤0），如有待提货的计划会提不了货：')
        for spec, bal in zero:
            print(f'      {spec}　结存 {bal} 吨')
    if low:
        print(f'  ⚠ {len(low)} 个规格结存偏低（≤10 吨），新计划要留意：')
        for spec, bal in low:
            print(f'      {spec}　结存 {bal} 吨')
    if not zero and not low:
        print('  ✓ 所有规格结存均 >10 吨，暂无预警。')
    else:
        # 总览
        print(f'  共 {len(stock)} 个规格：{len(zero)} 个见底、{len(low)} 个偏低、{len(ok)} 个正常。')
        print('  见底的规格如有待提货/已批未提的计划，请尽快安排补货或通知客户调整。')


def count_new_periods(stdout):
    """补价真新增了几期（2026-10-04 修，待用户定第 14 条）。
    以前数 sync_prices_from_mp 输出里 `✓ ` 打头的行：「✓ 计价表没有缺口」、同价期/周末只登每日报价的那天
    也各算 1 期，末行「补指导价 N 期」就虚高。现在只数 import_prices 明说「计价表：<日期> 新增一期」的行，
    同一天出现两次也只算一次。"""
    return len(set(re.findall(r'^\s*计价表：(\S+) 新增一期', stdout or '', re.M)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--apply', action='store_true', help='补价+补单+重算大表（会改账，写前自动备份）')
    ap.add_argument('--readonly', action='store_true',
                    help='纯看：连凭证也不解，只报差异。默认（不带参数）是要归档凭证的')
    # --archive-only 保留只为兼容老命令：现在裸跑就等于它，给了也不报错
    ap.add_argument('--archive-only', action='store_true', help='（已是默认行为，保留兼容）')
    ap.add_argument('--ledger', default=LEDGER)
    # 2026-09-28 V5 ⑥：18:10 定时任务带 --apply 时同时带这个——没人盯着，凭证照旧按严格规则解
    ap.add_argument('--unattended', action='store_true', help='无人值守（定时任务用）')
    a = ap.parse_args()

    if a.readonly and a.apply:
        print('--readonly 和 --apply 不能一起用：前者一个字不写，后者要改账。')
        return 2
    # 三档：默认=归档凭证+只读对账（账不动）；--apply=归档+改账；--readonly=纯看
    # 归档凭证是整理文件、不是记账，所以默认就做——「厂边库文件夹里没东西」靠的就是这一步。
    # 改账（补价/补单/重算大表）只有 --apply 才做，那一步必须有人点头。
    # U23 影子期闸（丁节已定：先上线，7 天影子同步上线后补跑，期间总表不回写）。
    # 04-库存台账/_影子期.json 在且今天落在区间里 → --apply 当没带（照旧归档、对账、报差异，只是不改账）。
    if a.apply:
        import batch_sync as _BS
        _in, _why = _BS.shadow_state(HERE)
        if _in:
            print('⚠ ' + _why)
            a.apply = False
    write_files = not a.readonly
    write_ledger = a.apply
    price_skip = False   # 2026-09-28 V5 方案 A：补单时有没有因缺指导价没补的行
    # 无人盯着跑时（非 --apply）严格：文件名没完整单号的凭证不解，只报，免得往文件夹堆删不掉的垃圾
    strict_archive = not a.apply or a.unattended
    n_rows = n_price = 0; bak0 = sha0 = None

    print(f'闻喜库 每日一致性同步　{datetime.datetime.now():%Y-%m-%d %H:%M}')
    print(f'台账：{os.path.relpath(a.ledger, BASE)}')
    print('模式：' + ('纯看，一个字不写' if a.readonly else
                      '归档凭证+改账（写前自动备份）' if a.apply else '归档凭证+只读对账，账不动（默认）'))
    if a.apply:
        _d, _n = os.path.split(os.path.abspath(a.ledger))
        if any(os.path.exists(os.path.join(_d, x)) for x in ('.~lock.' + _n + '#', '~$' + _n)):   # ⑥：Excel 的 ~$ 也认
            print('\n⚠ 检测到 Excel/LibreOffice 可能正开着这张表。')
            print('  开着的时候写回等于白写——他一保存就把写进去的整个盖回旧版，还不报错。')
            print('  先关掉表，再跑一次。')
            return 2

    # ── 1. 收料 ──────────────────────────────────────────────
    head('收料：今天的三样附件在不在')
    flow = newest(os.path.join(EXPORT_DIR, '*', '*流水表*.xlsx'))
    price = newest(os.path.join(EXPORT_DIR, '*', '*指导价*.xlsx'))
    ev = newest(os.path.join(TMP_DIR, '*凭证*.zip')) or newest(os.path.join(EXPORT_DIR, '*', '*凭证*.zip'))
    # 2026-09-24 审核 S1：过期即红。按文件名里的日期判（下载时间不可信），
    # 17:40 以后要有当天的流水表，之前要有昨天的；拿不到就整轮不许报「对齐」。
    import re as _re
    _now = datetime.datetime.now()
    _expect = (_now.date() if (_now.hour * 60 + _now.minute) >= 17 * 60 + 40
               else _now.date() - datetime.timedelta(days=1))
    stale = True
    if flow:
        _m = _re.search(r'(20\d{6})', os.path.basename(flow))
        if _m:
            try:
                stale = datetime.datetime.strptime(_m.group(1), '%Y%m%d').date() < _expect
            except ValueError:
                stale = True   # 文件名里凑出不存在的日期，按过期处理
    if stale:
        print(f'  ✗ 未取得新数据：应有 {_expect:%Y-%m-%d} 的流水表，最新的是 '
              + (os.path.basename(flow) if flow else '（一份都没有）') + '。今天不对账。')
    for tag, f in (('流水表', flow), ('指导价', price), ('凭证包', ev)):
        if f:
            age = (datetime.datetime.now()
                   - datetime.datetime.fromtimestamp(os.path.getmtime(f))).days
            warn = '　⚠ 这是 %d 天前的，拿旧快照比出来的差异是过时的' % age if age >= 1 else ''
            print(f'  ✓ {tag}：{os.path.relpath(f, BASE)}{warn}')
        else:
            print(f'  ✗ {tag}：没找到。'
                  + ('把 17:30 那封邮件的附件存进 03-导出对账表/YYYY-MM/ 再跑。'
                     if tag != '凭证包' else '凭证包存进 99-临时/ 或 03-导出对账表/YYYY-MM/。'))

    # ── 2. 归档 ──────────────────────────────────────────────
    head('归档：把小程序里传的盖章凭证解进厂边库')
    if not ev:
        print('  没有凭证包，跳过。「厂边库文件夹里没东西」多半就是这一步一直没做。')
    else:
        added, skipped, clash, renamed = unpack_evidence(ev, write_files, strict=strict_archive)
        print(f'  包里 {len(added) + len(skipped) + len(renamed)} 份：新增 {len(added)}，'
              f'已归档过 {len(skipped)}，改过名后仍是同一张 {len(renamed)}')
        for r, asname in renamed:
            print(f'  = {r}　已存在，现名 {asname}')
        for r in added:
            print(('  + ' if write_files else '  （待解）') + r)
        for r, why in clash:
            print(f'  ✗ {r}　{why}')
        if added and not write_files:
            print('  以上加 --apply 才真解压。')

    # ── 3. 凭证体检 ───────────────────────────────────────────
    head('凭证体检：名字带没带单号、有没有同图两名、多车的盖章件齐不齐')
    evidence_health(write_files)

    # ── 4. 补价（必须在补单之前）──────────────────────────────
    # 2026-09-24 审核 S1：数据过期时 --apply 一律不写账（事前闸）
    if stale and write_ledger:
        print('\n✗ 数据过期，--apply 不执行：拿旧快照补价补单会写错账。先取到当天数据再跑。')
        return 3

    fcap = None
    if write_ledger:
        # 2026-09-28 V5 ⑩ 红灯：表里取价公式的实际上限读不到、或和 cols.PRICE_ROW_MAX 不一致，写任何东西之前就停（退出码 11）
        import cols
        fcap = _formula_cap(a.ledger)
        if fcap is None:
            print('\n✗ 入库表、当日库存里读不到取价公式的上限（指导价!$X$2:$X$N），这一轮不写，大表没动。退出码 11。')
            return 11
        if fcap != cols.PRICE_ROW_MAX:
            print(f'\n✗ 公式上限 {fcap} 和 cols 上限 {cols.PRICE_ROW_MAX} 不一致，先完成扩容换入。这一轮不写，大表没动。退出码 11。')
            return 11

    if write_ledger:
        # 2026-09-28 V5 ⑥：任何一步写表之前先整表备份一份，核过 sha 才往下走；备份不成就整轮不写（退出码 9）
        sha0 = _sha(a.ledger)
        bak0 = os.path.join(TMP_DIR, os.path.basename(a.ledger).replace(
            '.xlsx', f'-备份-{datetime.datetime.now():%Y%m%d-%H%M%S}-改表前.xlsx'))
        try:
            os.makedirs(TMP_DIR, exist_ok=True)
            shutil.copy2(a.ledger, bak0)
            assert _sha(bak0) == sha0
        except Exception as e:
            print(f'\n✗ 改表前备份没做成（{e!r}），整轮不写。')
            return 9
        print(f'\n改表前备份 → {os.path.relpath(bak0, BASE)}')

    head('补指导价：小程序是正本，缺哪期补哪期')
    if not write_ledger:
        print('  账不动，跳过补价。缺的期在最后的比对里会报出来（要补加 --apply）。')
    elif not price:
        print('  ✗ 没有指导价导出表，跳过补价；下一步补单时缺价的日子出库行一律不补（2026-09-28 V5 方案 A）。')
    else:
        rp = run('sync_prices_from_mp.py', a.ledger, '--src', price, *(['--apply'] if a.apply else []))
        n_price = count_new_periods(rp.stdout) if rp else 0
        # ⑥ 红灯：补价写过了取价公式的上限（cols.PRICE_ROW_MAX），超出的期入库行取不到，成本按旧价算。整表还原、这一轮不写
        cap, last = _price_last_row(a.ledger)
        cap = min(cap, fcap)   # ⑩：公式上限和 cols 取小的
        if last > cap:
            if not _restore(bak0, a.ledger, sha0): return 10
            os.remove(bak0)
            print(f'\n✗ 补价要写到指导价第 {last} 行，取价公式只认到第 {cap} 行：大表已还原成改表前原样，这一轮补价补单都不写。')
            print('  先把取价范围扩上去（cols.PRICE_ROW_MAX 和表里公式一起改），再让它自动跑。退出码 8。')
            return 8

    # ── 4. 补单 ──────────────────────────────────────────────
    head('补出库行：小程序有、大表没有的补进去')
    if not write_ledger:
        print('  账不动，跳过补单。差异在最后的比对里逐条列出（要补加 --apply）。')
    elif not flow:
        print('  没有流水表，跳过。')
    else:
        # 2026-09-28 V5 方案 A：把指导价导出表和大表路径传过去——缺价那天的出库行不补（退出码 4），补的是 --ledger 指的那张表
        rs = run('sync_from_flow.py', '--flow', flow, '--ledger', a.ledger,
                 *(['--price', price] if price else []), *(['--apply'] if a.apply else []))
        price_skip = rs is not None and rs.returncode == 4
        m = re.search(r'^补录 (\d+) 行', rs.stdout, re.M) if rs else None
        n_rows = int(m.group(1)) if m else 0

    # ── 4.9 出库成本按先进先出（问1303-12）：新出库行当天带 FIFO 数，不留加权均价公式 ──
    if write_ledger:
        head('出库成本（先进先出）')
        run('fifo_step.py', a.ledger)

    # ── 5. 重算 ──────────────────────────────────────────────
    head('重算与收尾')
    if not write_ledger:
        print('  账不动，不重算，大表原样不动（要改账加 --apply）。')
    elif _sha(a.ledger) == sha0 or _cells(a.ledger) == _cells(bak0):
        # ⑥ 幂等：补价补单没改任何一格，就不重算不收尾，大表还原成原字节；这份备份用不上，删掉。
        # 补价有一种会「白写」：某期和上一期同价，计价表不加期，下次又当缺期重写每日报价同样的值（格不变、字节变）
        if _sha(a.ledger) != sha0:
            if not _restore(bak0, a.ledger, sha0): return 10
            print('  补价补单写过表但没有一格变化，已还原成原文件。')
        os.remove(bak0); bak0 = None; n_price = n_rows = 0
        print('  不重算，大表一个字节没动。')
    else:
        print('  recalc（这张表要两三分钟，别按默认 30 秒的超时）…')
        run('recalc.py', a.ledger, '600')
        # 体检脚本在 jianlong-ledger skill 的 scripts/ 里，桌面上不一定有
        run('check_ledger.py', a.ledger)
        print('  finalize（最后一步，跑完不要再 recalc）…')
        run('finalize_ledger.py', a.ledger)

    # ── 6. 报账 ──────────────────────────────────────────────
    head('还剩哪些不一致')
    print('  下面这份是三方比对，退出码 0 才算今天对齐了：')
    if stale:
        # 2026-09-24 审核 S1：过期不对账，旧差异不打出来，免得被当真
        print('  ✗ 数据过期，今天不对账（上面凭证已归档，比对等取到当天数据再做）。')
        return 3
    r = run('recon_daily.py', a.ledger)

    # ── 6.5 两账交叉校验：每件重两头一致 + 硬/软分层结论（只读，各档都跑）──
    head('两账交叉校验（每件重两头一致 + 差异分「硬错/对照凭证/只报」三栏）')
    run('crosscheck.py', '--ledger', a.ledger)

    # ── 7. 库存预警：哪些规格结存见底了 ──────────────────────────
    head('库存预警：哪些规格结存见底了')
    check_stock_alerts(a.ledger)

    print('\n' + '─' * 68)
    if write_ledger:
        print(f'本次改表：补指导价 {n_price} 期，补出库 {n_rows} 行；'
              + (f'改表前备份 → {os.path.relpath(bak0, BASE)}' if bak0 else '大表一个字节没动，没留备份'))
    if a.readonly:
        print('做完了（纯看模式）：凭证没解、大表没动，上面全是待办。')
    elif write_ledger:
        print('做完了。凭证已归档，大表也补/重算过了。')
    else:
        print('做完了。凭证已归档改名，大表一个字没动——上面报出来的差异要人来定夺（要补加 --apply）。')
    print('凡是脚本报出来但没自动改的（吨数对不上、单价对不上、大表有小程序没有），')
    print('都要拿盖章的实物出库单去核，不许在表里自己改数。')
    # 2026-09-24 审核 S1：数据过期整轮记失败（退出码 3）；找不到对账脚本不再算成功（退出码 1）
    if stale:
        print('✗ 数据过期：上面比的是旧快照，今天不对账。')
        return 3
    if price_skip:
        print('✗ 有出库行没补（缺指导价或黄灯，见上面补单一节），退出码 4。')
        return 4
    if r is None:
        print('✗ 没跑成三方比对（recon_daily.py 不在），今天不算对齐。')
        return 1
    return 0 if r.returncode == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
