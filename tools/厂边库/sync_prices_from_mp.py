#!/usr/bin/env python3
"""把小程序里录的指导价拉进桌面总表，不用再回头问人要报价单。

背景（2026-09-02）：用户每天在小程序里传《太原建筑钢材工程采购指导价》，
可桌面总表的「指导价」页要人工再录一遍，两边从 8-28 起就断了，
于是我每次缺哪天就回头问他一次。他原话：「每日指导价的问题你问了我很多次，
我每天都在小程序里上传，你不要再问这个问题。」

所以定死一条：**小程序是指导价的正本，桌面这边按天拉齐，不许再问人。**
缺哪天先跑这个脚本；跑完还缺，才轮到去 08-钢厂指导价 找原件，再没有才问人。

数据来自云函数 dailyExportMail 每天随对账邮件发的《闻喜库-指导价-YYYYMMDD.xlsx》，
存在 03-导出对账表/YYYY-MM/ 下。本脚本自己挑最新的那份（按修改时间，不按文件名——
文件名末尾带序号时日期正则会匹配空、排到最后，挑中昨天那份，这坑踩过）。

真正的写入交给 import_prices.py，一行都不重写：那边管着「变价才加期、周末不加期、
公式不写死值、8-10mm 拆两行、缺档拦截、样式和锁定属性复制」这一整套规矩。
这里只做两件事：找出小程序有而大表没有的期，按日期从早到晚一期一期喂过去。

用法：
    python3 sync_prices_from_mp.py 山晋国贸出入库总表.xlsx            # 只看差多少，不写
    python3 sync_prices_from_mp.py 山晋国贸出入库总表.xlsx --apply    # 真写（先自动备份）
    python3 sync_prices_from_mp.py 总表.xlsx --src 某个指导价.xlsx --apply

写完照例：recalc.py → check_ledger.py → finalize_ledger.py。
写之前先让用户关掉 Excel，否则他一保存就把写进去的整个盖回去。
"""
import argparse
import datetime
import glob
import json
import os
import shutil
import subprocess
import sys
import tempfile

import openpyxl

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.dirname(HERE)                       # 厂边库/
EXPORT_DIR = os.path.join(BASE, '03-导出对账表')
TMP_DIR = os.path.join(BASE, '99-临时')

CATS = ('高线', '盘螺', '螺纹钢')


def newest_price_export():
    """按修改时间挑最新的一份指导价导出。别信文件名里的日期。"""
    pats = os.path.join(EXPORT_DIR, '*', '*指导价*.xlsx')
    fs = [f for f in glob.glob(pats) if not os.path.basename(f).startswith('~$')]
    if not fs:
        return None
    fs.sort(key=os.path.getmtime)
    return fs[-1]


def read_export(path):
    """读云函数导出的指导价表 → {日期: [行]}。表头在第 4 行，数据从第 5 行起。"""
    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb[wb.sheetnames[0]]
    hdr = [str(ws.cell(row=4, column=c).value or '').strip() for c in range(1, ws.max_column + 1)]
    need = ['生效日期', '品类', '规格材质', '直径', '网价', '建龙价', '价差']
    miss = [h for h in need if h not in hdr]
    if miss:
        raise SystemExit(f'{os.path.basename(path)} 不像是指导价导出表，表头缺 {miss}。'
                         '确认挑的是《闻喜库-指导价-YYYYMMDD.xlsx》那一份。')
    ix = {h: hdr.index(h) + 1 for h in hdr if h}
    days = {}
    for r in range(5, ws.max_row + 1):
        d = ws.cell(row=r, column=ix['生效日期']).value
        if not d:
            continue
        d = str(d)[:10]
        cat = str(ws.cell(row=r, column=ix['品类']).value or '').strip()
        dia = ws.cell(row=r, column=ix['直径']).value
        mill = ws.cell(row=r, column=ix['建龙价']).value
        if cat not in CATS or dia is None or not mill:
            continue
        # 周末镜像行不要：那是跟周五同值的副本，录进计价表会让「最晚一期」落在周末，
        # 从周一起一直沿用下去，硬规则「周末按周五价」就被绕过了。
        if str(ws.cell(row=r, column=ix.get('备注', 1)).value or '').find('周末镜像') >= 0:
            continue
        days.setdefault(d, []).append({
            'cat': cat,
            'spec': str(ws.cell(row=r, column=ix['规格材质']).value or ''),
            'dia': int(dia),
            'net': ws.cell(row=r, column=ix['网价']).value or None,
            'mill': float(mill),
            'chg': 0,
        })
    return days


def ledger_days(ledger, hist=None):
    """大表「指导价」页已经有哪些期，以及最晚一期。
    hist 给一个 list 时，顺手把计价表每一档 (日期, 品类, 直径, 建龙价) 收进去，供 plan_periods 推演。"""
    wb = openpyxl.load_workbook(ledger, data_only=True)
    ws = wb['指导价']
    seen = set()
    for r in range(2, ws.max_row + 1):
        v = ws.cell(row=r, column=1).value
        d = str(v)[:10] if v else ''
        if d[:2] == '20' and ws.cell(row=r, column=4).value is not None:
            seen.add(d)
            cat0 = ws.cell(row=r, column=2).value
            if hist is not None and cat0:
                hist.append((d, str(cat0), int(ws.cell(row=r, column=4).value), ws.cell(row=r, column=6).value))
    daily = set()
    if '每日报价' in wb.sheetnames:
        wq = wb['每日报价']
        for r in range(5, wq.max_row + 1):
            v = wq.cell(row=r, column=1).value
            if v:
                daily.add(str(v)[:10])
    return seen, daily


def plan_periods(mp, seen, hist):
    """2026-10-04 修（待用户定第 11 条「同价期误判缺期」）：
    以前只看「小程序有、计价表没有」就算缺一期。可 import_prices 对周六周日、各档建龙价跟上一期相同的
    那一天本来就不加期（只登每日报价），于是这种日子永远进不了计价表，每轮都报「要补 1 期」、
    每次 --apply 都白留一份「补指导价前」备份。
    现在按 import_prices 同一套规则（:131～143）从早到晚推演一遍，推演里新加的期接着当「上一期」：
      周六/周日 → 不加期；各档建龙价跟当时生效的上一期全同 → 不加期；其余才算真要加期。
    返回 (todo 真要加期且不早于最晚一期, older 比最晚一期早、而且推演下来确实会加期的, same [(日期, 原因)])。
    推演只读，不写表；写入照旧交给 import_prices。"""
    h = list(hist)
    last = max(seen) if seen else ''
    todo, older, same = [], [], []
    for d in sorted(mp):
        if d in seen:
            continue
        try:
            wd = datetime.date.fromisoformat(d).weekday()
        except ValueError:
            wd = None
        if wd in (5, 6):
            same.append((d, '周六/周日按周五价，不加期'))
            continue
        lat = {}
        for (d0, c0, i0, m0) in h:          # 跟 import_prices 一样：每档取生效日期最晚的一行（只看 d 之前的）
            if d0 < d and ((c0, i0) not in lat or d0 > lat[(c0, i0)][0]):
                lat[(c0, i0)] = (d0, m0)
        changed = [it for it in mp[d] if lat.get((it['cat'], it['dia']), (None, None))[1] != it['mill']]
        if lat and not changed:
            same.append((d, '各档建龙价与上一期相同，不加期'))
            continue
        if last and d < last:
            older.append(d)
            continue
        todo.append(d)
        for it in mp[d]:
            h.append((d, it['cat'], it['dia'], it['mill']))
    return todo, older, same


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('ledger')
    ap.add_argument('--src', help='指定指导价导出表；不给就自动挑 03-导出对账表 里最新的一份')
    ap.add_argument('--apply', action='store_true', help='真写入（默认只报告差异）')
    a = ap.parse_args()

    src = a.src or newest_price_export()
    if not src:
        raise SystemExit('03-导出对账表 里没有指导价导出表。'
                         '等今天 17:30 的对账邮件到了，把附件存进 03-导出对账表/YYYY-MM/ 再跑。')
    print(f'指导价正本：{os.path.relpath(src, BASE)}'
          f'（{datetime.datetime.fromtimestamp(os.path.getmtime(src)):%Y-%m-%d %H:%M}）')

    mp = read_export(src)
    hist = []
    seen, daily = ledger_days(a.ledger, hist)
    print(f'小程序 {len(mp)} 期，大表计价表 {len(seen)} 期、每日报价 {len(daily)} 天')

    last = max(seen) if seen else ''
    todo, older, same = plan_periods(mp, seen, hist)
    if same:
        print(f'不加期（不算缺）{len(same)} 天：' + '；'.join(f'{d} {why}' for d, why in same))

    if older:
        print(f'\n⚠ 这几期比大表最晚一期（{last}）还早，脚本不动它们：{"、".join(older)}')
        print('  计价表必须按日期升序追加，插在中间取价会取错。要补的话人工处理。')

    if not todo:
        print('\n✓ 计价表没有缺口，不用补。')
        # 每日报价那张宽表是「天天登」，即使计价表不加期也要有行
        gap = sorted(set(mp) - daily)
        if gap:
            print(f'  （每日报价还差 {len(gap)} 天：{"、".join(gap)}，跑 --apply 一并补上）')
            if not a.apply:
                return
        else:
            return
    else:
        print(f'\n要补 {len(todo)} 期：{"、".join(todo)}')
        for d in todo:
            rows = mp[d]
            wd = '一二三四五六日'[datetime.date.fromisoformat(d).weekday()]
            print(f'  {d}（周{wd}）{len(rows)} 档　'
                  + '　'.join(f"{x['cat']}Φ{x['dia']}={x['mill']:g}" for x in rows[:4]) + ' …')
        gap = sorted(set(mp) - daily - set(todo))
        if gap:   # 同价期/周末不加期，但每日报价那天照样要登；有要补的期时也一并说出来（ctl 第 3 步靠这句列预期）
            print(f'  （每日报价还差 {len(gap)} 天：{"、".join(gap)}，跑 --apply 一并补上）')

    if not a.apply:
        print('\n只看不写。确认无误后加 --apply。')
        return

    os.makedirs(TMP_DIR, exist_ok=True)
    bak = os.path.join(TMP_DIR, os.path.basename(a.ledger).replace(
        '.xlsx', f'-补指导价前-{datetime.datetime.now():%Y%m%d%H%M}.xlsx'))
    shutil.copy2(a.ledger, bak)
    print(f'\n已备份：{os.path.relpath(bak, BASE)}')

    imp = os.path.join(HERE, 'import_prices.py')
    for d in sorted(set(todo) | (set(mp) - daily)):
        if d not in mp:
            continue
        with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8') as f:
            json.dump({'date': d, 'rows': mp[d]}, f, ensure_ascii=False)
            jp = f.name
        # 问1090-03 临时目录残渣闸：被 SIGALRM／SIGTERM 杀、异常退出时这个临时文件也清
        import atexit, signal
        atexit.register(lambda _p=jp: os.path.exists(_p) and os.unlink(_p))
        def _bye(sig, _f, _p=jp):
            os.path.exists(_p) and os.unlink(_p)
            signal.signal(sig, signal.SIG_DFL)
            os.kill(os.getpid(), sig)
        for _s in (signal.SIGALRM, signal.SIGTERM):
            signal.signal(_s, _bye)
        # --allow-gap：小程序那边偶尔某一档没录，缺档由 import_prices 打印出来，
        # 不能因为缺一档就整期不录——那样这一天所有规格都取不到价，比缺一档糟得多。
        r = subprocess.run([sys.executable, imp, a.ledger, jp, '--allow-gap'],
                           capture_output=True, text=True)
        os.unlink(jp)
        tag = '✓' if r.returncode == 0 else '✗'
        print(f'\n{tag} {d}')
        for line in (r.stdout + r.stderr).strip().splitlines():
            print('    ' + line)
        if r.returncode != 0:
            print('    这一期没写进去，后面的也停了——先把这条错处理掉。')
            break

    print('\n接着跑：recalc.py → check_ledger.py → finalize_ledger.py')


if __name__ == '__main__':
    main()
