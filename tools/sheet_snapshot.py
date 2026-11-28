# -*- coding: utf-8 -*-
# 2026-09-27 U14（第十一轮落实单；Codex X20）：总表只读快照——给 e6_baseline.js / h4_shadow.js 用。
#  只读（openpyxl data_only、read_only），不写总表；只出单号、日期、规格、件、吨、单价、状态，不出备注、车牌、供货/购货单位。
#  跳过全空行、单据状态「作废」的行；有内容但规格、件数或重量读不出的行进 unreadable。
#  提货单号只在一车的首行填，续行继承上一行（和 recon_daily 同一讲法）。
# 用法：python3 tools/sheet_snapshot.py <总表.xlsx>   → 标准输出一份 JSON
import sys, json, hashlib, os, datetime
import openpyxl


def sha256(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def txt(v):
    if v is None:
        return ''
    if isinstance(v, (datetime.datetime, datetime.date)):
        return v.strftime('%Y-%m-%d')
    return str(v).strip()


def num(v):
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return float(v)
    try:
        return float(str(v).strip())
    except Exception:
        return None


# 列位（1 起算）：入库表 A 本方单号 B 建龙发货单号 C 日期 F 规格 I 件数 J 理论重量 K 采购单价 N 单据状态
IN_COLS = dict(code=1, ticket=2, date=3, spec=6, pieces=9, weight=10, price=11, state=14)
# 出库表 A 本方单号 B 提货单号 C 日期 D 类型 H 规格 K 件数 L 理论重量 M 销售单价 S 单据状态
OUT_COLS = dict(code=1, ticket=2, date=3, type=4, spec=8, pieces=11, weight=12, price=13, state=19)


def rows_of(ws, cols, sheet, unreadable):
    out, last = [], ''
    key_cols = [cols['ticket'], cols['spec'], cols['pieces'], cols['weight']]
    for i, r in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
        g = lambda c: r[c - 1] if len(r) >= c else None
        if all(g(c) in (None, '') for c in key_cols):
            continue
        state = txt(g(cols['state']))
        t = txt(g(cols['ticket']))
        if t:
            last = t
        else:
            t = last
        if state == '作废':
            continue
        spec, pcs, w = txt(g(cols['spec'])), num(g(cols['pieces'])), num(g(cols['weight']))
        if not spec or w is None or pcs is None:
            unreadable.append({'sheet': sheet, 'row': i, 'ticket': t, 'why': '规格、件数或重量读不出'})
            continue
        o = {'row': i, 'ticket': t, 'code': txt(g(cols['code'])), 'date': txt(g(cols['date'])), 'spec': spec,
             'pieces': pcs, 'weight': w, 'price': num(g(cols['price'])), 'state': state}
        if 'type' in cols:
            o['type'] = txt(g(cols['type']))
        out.append(o)
    return out


def main(p):
    st = os.stat(p)
    res = {'file': os.path.basename(p), 'sha256': sha256(p),
           'mtime': datetime.datetime.fromtimestamp(st.st_mtime).strftime('%Y-%m-%d %H:%M:%S'), 'unreadable': []}
    wb = openpyxl.load_workbook(p, data_only=True, read_only=True)
    for need in ('入库表', '出库表', '资金与额度'):
        if need not in wb.sheetnames:
            res['unreadable'].append({'sheet': need, 'row': 0, 'ticket': '', 'why': '页不存在'})
    res['in_rows'] = rows_of(wb['入库表'], IN_COLS, '入库表', res['unreadable']) if '入库表' in wb.sheetnames else []
    res['out_rows'] = rows_of(wb['出库表'], OUT_COLS, '出库表', res['unreadable']) if '出库表' in wb.sheetnames else []
    res['prepaid'] = None
    if '资金与额度' in wb.sheetnames:
        v = num(wb['资金与额度']['B4'].value)
        if v is None:
            res['unreadable'].append({'sheet': '资金与额度', 'row': 4, 'ticket': '', 'why': 'B4 已预付读不出'})
        res['prepaid'] = v
    wb.close()
    return res


if __name__ == '__main__':
    if len(sys.argv) != 2 or not os.path.isfile(sys.argv[1]):
        sys.stderr.write('用法：python3 tools/sheet_snapshot.py <总表.xlsx>\n')
        sys.exit(1)
    sys.stdout.write(json.dumps(main(sys.argv[1]), ensure_ascii=False))
