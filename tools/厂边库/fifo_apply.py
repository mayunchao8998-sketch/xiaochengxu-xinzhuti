# -*- coding: utf-8 -*-
"""问1303-12：山晋总表「出库成本(元)」O 列改按先进先出（FIFO）。
O 列不再是公式（旧：出库吨 × 库存台账入库加权均价），而是 fifo_costs.js 用小程序同一套 FIFO 引擎逐单算出的数值；
P 毛利、库存台账的出库成本／库存占用金额仍是公式，由 O 推出（采购 − 出库成本 ＝ 在库货值）。
用法：
  fifo_apply.py apply <总表.xlsx> <fifo.json>   把 O 列写成 FIFO 数值；一格没变就不保存（幂等）。返回 0。
  fifo_apply.py check <总表.xlsx> <fifo.json>   总表须已重算：库存占用金额按规格逐项对 fifo.json 的在库货值，差一分就退出码 1。"""
import sys, os, io, json, re, datetime
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import cols
from sync_from_flow import to_ledger_spec

TAG = '出库成本：问1303-12 先进先出'


def _key(date, spec, milli):
    return (str(date or '')[:10], to_ledger_spec(spec), int(milli))


def apply(ledger, fj):
    from openpyxl import load_workbook
    d = json.load(io.open(fj, encoding='utf-8'))
    pool = {}
    for o in d['outs']:
        pool.setdefault(_key(o['date'], o['spec'], o['milli']), []).append(o)
    wb = load_workbook(ledger)
    ws = wb['出库表']
    changed = nomatch = 0
    for r in range(2, ws.max_row + 1):
        if ws.cell(r, cols.O_MODE).value != '出库' or not ws.cell(r, cols.O_DATE).value:
            continue
        try:
            k = _key(ws.cell(r, cols.O_DATE).value, ws.cell(r, cols.O_SPEC).value, round(float(ws.cell(r, cols.O_WEIGHT).value) * 1000))
        except (TypeError, ValueError):
            k = None
        hit = pool.get(k) if k else None
        cur = ws.cell(r, cols.O_OUTCOST).value
        if not hit:
            nomatch += 1
            if cur is not None:
                ws.cell(r, cols.O_OUTCOST, None); changed += 1
            continue
        v = round(hit.pop(0)['cogsFen'] / 100.0, 2)
        rem = str(ws.cell(r, cols.O_REMARK).value or '')
        if cur != v or TAG not in rem:
            ws.cell(r, cols.O_OUTCOST, v)
            if TAG in rem:   # 换了数就换日期；同一天重跑不改
                rem = re.sub(re.escape(TAG) + r'（[^）]*）。?', '', rem).rstrip()
            ws.cell(r, cols.O_REMARK, (rem + ' ' if rem else '') + '%s（%s 算）。' % (TAG, d['asOf']))
            changed += 1
    # 入库表：采购金额按小程序口径（已结算用结算金额）。总表 L 是 理论重量×单价，结算量不同的行会差几百元，使 采购−出库成本 对不上在库货值
    wi = wb['入库表']
    ipool = {}
    for L in d.get('ins', []):
        if L['costFen'] is not None:
            ipool.setdefault(_key(L['date'], L['spec'], L['milli']), []).append(L)
    for r in range(2, wi.max_row + 1):
        if wi.cell(r, cols.I_STATUS).value != '正常' or not wi.cell(r, cols.I_DATE).value:
            continue
        try:
            k = _key(wi.cell(r, cols.I_DATE).value, wi.cell(r, cols.I_SPEC).value, round(float(wi.cell(r, cols.I_WEIGHT).value) * 1000))
        except (TypeError, ValueError):
            continue
        hit = ipool.get(k)
        if not hit:
            continue
        hit_row = hit.pop(0)
        want = round(hit_row['costFen'] / 100.0, 2)
        cur = wi.cell(r, cols.I_BUYAMT).value
        if not hit_row['diff']:   # 金额就是 吨×单价：总表公式本来算得对，不动
            continue
        if not (isinstance(cur, str) and cur.startswith('=')) and cur is not None and abs(float(cur) - want) <= 0.004:
            continue   # 已经是这个数（数值行，重跑不动）
        wi.cell(r, cols.I_BUYAMT, want)
        rem = str(wi.cell(r, cols.I_REMARK).value or '')
        wi.cell(r, cols.I_REMARK, (rem + ' ' if rem else '') + '采购金额：问1303-12 按小程序结算金额 %.2f（%s 算）。' % (want, d['asOf']))
        changed += 1
    print('出库行未配上 FIFO 的 %d 行（O 留空）' % nomatch)
    if changed:
        wb.save(ledger)
    print('FIFO 出库成本改 %d 格' % changed)
    return 0


def check(ledger, fj):
    from openpyxl import load_workbook
    d = json.load(io.open(fj, encoding='utf-8'))
    ws = load_workbook(ledger, data_only=True)['库存台账（按规格）']
    want = {to_ledger_spec(k): v['cost'] for k, v in d['stock'].items()}
    got, bad = {}, []
    for r in range(2, ws.max_row + 1):
        k, h = ws.cell(r, cols.S_SPEC).value, ws.cell(r, cols.S_STOCKAMT).value
        if k and k != '合计' and h is not None:
            got[k] = float(h)
    for k in sorted(set(want) | set(got)):
        a, b = round(got.get(k, 0.0), 2), round(want.get(k, 0.0), 2)
        if abs(a - b) > 0.004:
            bad.append((k, a, b))
    print('在库货值逐规格对小程序 FIFO：%d 规格，不符 %d' % (len(set(want) | set(got)), len(bad)))
    for k, a, b in bad:
        print('  ✗ %s 总表 %.2f ≠ 小程序 %.2f（差 %.2f）' % (k, a, b, a - b))
    return 1 if bad else 0


if __name__ == '__main__':
    if len(sys.argv) != 4 or sys.argv[1] not in ('apply', 'check'):
        sys.exit(__doc__)
    sys.exit((apply if sys.argv[1] == 'apply' else check)(sys.argv[2], sys.argv[3]))
