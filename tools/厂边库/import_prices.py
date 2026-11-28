#!/usr/bin/env python3
"""把一期《太原建筑钢材工程采购指导价》追加进总表的「指导价」sheet。

指导价通常是图片，先人工把 16 档抄成 JSON（抄错一个数字全表都错，抄完自己核一遍），
再跑这个脚本。脚本负责：追加在最后、写公式不写死值、8-10mm 自动拆成直径 8 和 10、
样式和锁定属性从模板行复制、日期升序校验、同一期重复录入直接拒绝。

压缩：各档建龙价与上一期完全相同的，本期不录入（取价会自动沿用上一期，结果一致），
指导价表长期保持精简。原件仍照常归档到 08 目录。确需强制留档加 --force。

用法：
    python3 import_prices.py 总表.xlsx 一期报价.json
    python3 <xlsx skill>/scripts/recalc.py 总表.xlsx
    python3 check_ledger.py 总表.xlsx

JSON 格式（dia 可以写成 [8, 10] 表示"8-10mm 一档同价"，脚本会拆成两行）：

{
  "date": "2026-08-13",
  "rows": [
    {"cat": "高线",   "spec": "6mmHPB300",    "dia": 6,       "net": 3650, "mill": 3275, "cg": 3365, "chg": -20},
    {"cat": "高线",   "spec": "8-10mmHPB300", "dia": [8, 10], "net": 3550, "mill": 3175, "cg": 3265, "chg": -20},
    {"cat": "盘螺",   "spec": "6mm",          "dia": 6,       "net": 3750, "mill": 3375, "cg": 3465, "chg": -20},
    {"cat": "盘螺",   "spec": "8-10mm",       "dia": [8, 10], "net": 3550, "mill": 3175, "cg": 3265, "chg": -20},
    {"cat": "盘螺",   "spec": "12mm",         "dia": 12,      "net": 3650, "mill": 3275, "cg": 3365, "chg": -10},
    {"cat": "螺纹钢", "spec": "12mmHRB400E",  "dia": 12,      "net": 3500, "mill": 3125, "cg": 3215, "chg": -10}
  ]
}

原件"涨跌"列写"–"表示持平，chg 记 0。
"""
import json
import argparse
import datetime
import openpyxl

import cols as K

CATS = ('高线', '盘螺', '螺纹钢')
NEEDED_DIA = {
    '高线': {6, 8, 10},
    '盘螺': {6, 8, 10, 12},
    '螺纹钢': {12, 14, 16, 18, 20, 22, 25, 28, 32},
}


def expand(rows):
    """把 dia 是列表的行拆开——"8-10mm"是一档同价，直径 8 和 10 必须各一行。
    只写 8 的话 Φ10 的货取不到价，会被当成未计价静默漏掉。"""
    out = []
    for it in rows:
        dias = it['dia'] if isinstance(it['dia'], (list, tuple)) else [it['dia']]
        for d in dias:
            row = dict(it)
            row['dia'] = int(d)
            out.append(row)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('ledger')
    ap.add_argument('prices_json')
    ap.add_argument('--allow-gap', action='store_true',
                    help='允许这一期缺档（默认缺档直接退出，防止漏抄）')
    ap.add_argument('--force', action='store_true',
                    help='即使各档建龙价与上一期完全相同也强制录入（默认跳过，见「压缩」）')
    a = ap.parse_args()

    payload = json.load(open(a.prices_json, encoding='utf-8'))
    date = str(payload['date'])[:10]
    rows = expand(payload['rows'])

    for it in rows:
        if it['cat'] not in CATS:
            raise SystemExit(f"品类只能是 {CATS}，收到「{it['cat']}」。"
                             "写错了取价时匹配不上，那一档的货全部取不到价。")

    # 缺档检查：抄漏一行，那个规格的货就永远取不到价，而且体检抓不出来
    gaps = []
    for cat, need in NEEDED_DIA.items():
        have = {it['dia'] for it in rows if it['cat'] == cat}
        miss = sorted(need - have)
        if miss:
            gaps.append(f'{cat} 缺直径 {miss}')
    if gaps:
        msg = f'这一期不全：{"；".join(gaps)}'
        if not a.allow_gap:
            raise SystemExit(msg + '\n对着原件再核一遍。'
                             '确认原件本来就没这几档，再加 --allow-gap 重跑。')
        print('⚠ ' + msg + '（已用 --allow-gap 放行）')

    wb = openpyxl.load_workbook(a.ledger)
    ws = wb[K.PRICES]

    # 每天都登「每日报价」宽表（幂等，按日期）——不论计价表这次录不录，每日留痕都要有
    d_row, d_new = K.log_daily_quote(wb, date, payload['rows'])

    # 计价表现有各期：同一期不重复；新一期须比最晚一期新（LOOKUP 要求日期升序）
    seen, last = set(), ''
    r = K.PRICE_ROW_MIN
    for rr in range(K.PRICE_ROW_MIN, ws.max_row + 1):
        v = ws.cell(row=rr, column=K.P_DATE).value
        d = str(v)[:10] if v else ''
        if d[:2] == '20' and ws.cell(row=rr, column=K.P_DIA).value is not None:
            seen.add(d)
            last = max(last, d)
            r = rr + 1

    # 计价表最近一档价，用于判断是否变价
    latest = {}   # (品类, 直径) -> (生效日期, 建龙价)
    for rr in range(K.PRICE_ROW_MIN, ws.max_row + 1):
        v = ws.cell(row=rr, column=K.P_DATE).value
        d = str(v)[:10] if v else ''
        cat0 = ws.cell(row=rr, column=K.P_CAT).value
        dia0 = ws.cell(row=rr, column=K.P_DIA).value
        mill0 = ws.cell(row=rr, column=K.P_MILL).value
        if d[:2] == '20' and dia0 is not None and cat0:
            key = (str(cat0), int(dia0))
            if key not in latest or d > latest[key][0]:
                latest[key] = (d, mill0)

    # 决定计价表是否新增一期。计价表精简：只在变价时加期；未变则每日报价已留痕，计价表不动。
    # 硬规则（2026-08-15）：周五的价适用于周五、周六、周日；周末不单独出价、不新增计价期，
    # 周末的货按"生效日期≤业务日期的最近一期"自动落到周五那期。
    try:
        wd = datetime.date.fromisoformat(date).weekday()   # 周一=0 … 周六=5、周日=6
    except ValueError:
        wd = None
    reason = None       # None=新增一期；否则是"不加期"的原因
    if date in seen:
        reason = f'计价表已有 {date} 这一期，不重复录'
    elif last and date < last:
        raise SystemExit(f'表里最晚一期是 {last}，这一期 {date} 更早。'
                         '指导价计价表必须按日期升序追加，插在中间取价会取错。'
                         f'先把 {last} 之后的行剪下来，补完这一期再贴回去。')
    elif wd in (5, 6) and not a.force:
        reason = '周六/周日按周五价，不单独计价（取价自动沿用周五那期）'
    elif latest and not a.force:
        changed = [it for it in rows
                   if latest.get((it['cat'], it['dia']), (None, None))[1] != it['mill']]
        if not changed:
            reason = '各档建龙价与上一期相同，计价表不新增期（取价自动沿用上一期，结果一致）'
        else:
            print('本期变动档：' + '；'.join(
                f"{it['cat']}Φ{it['dia']} "
                f"{latest.get((it['cat'], it['dia']), (None, '新档'))[1]}→{it['mill']}"
                for it in changed))

    first = last_row = None
    if reason is None:
        # 追加一期到计价表（长表）。L、M 是全局参数块，M2 价差唯一入口，绝不能碰。
        data_cols = list(range(1, 12)) + [K.P_DATENUM]
        first = r
        for it in rows:
            ws.cell(row=r, column=K.P_DATE, value=date)
            ws.cell(row=r, column=K.P_CAT, value=it['cat'])
            ws.cell(row=r, column=K.P_SPEC, value=it['spec'])
            ws.cell(row=r, column=K.P_DIA, value=it['dia'])
            ws.cell(row=r, column=K.P_NET, value=it.get('net'))
            ws.cell(row=r, column=K.P_MILL, value=it['mill'])
            ws.cell(row=r, column=K.P_CG, value=it.get('cg'))
            ws.cell(row=r, column=K.P_CHG, value=it.get('chg', 0))
            ws.cell(row=r, column=11, value=it.get('note', ''))
            K.price_formulas(ws, r)   # I 价差=$M$2、J 我方单价=F-I、N 日期序号
            r += 1
        last_row = r - 1
        de, do = K.data_style_donors(2)
        for rr in range(first, last_row + 1):
            K.copy_row_style(ws, de if rr % 2 == 0 else do, rr, data_cols)
        if last_row >= K.PRICE_ROW_MAX:
            print(f'⚠ 指导价已写到第 {last_row} 行，超过引用上限 '
                  f'{K.PRICE_ROW_MAX}。同步改 cols.py 的 PRICE_ROW_MAX、'
                  '入库表 J 列公式、当日库存 I/J 列公式，否则新一期取不到。')

    K.protect_all(wb)          # 保存前统一补齐各页保护密码
    wb.save(a.ledger)
    print(f'每日报价：{date} ' + ('新增一行' if d_new else '更新该行'))
    if reason:
        print('计价表：' + reason)
    else:
        print(f'计价表：{date} 新增一期（第 {first}–{last_row} 行），现有 {len(seen) + 1} 期')
    print('接着必须跑：')
    print(f'  python3 provision_rows.py {a.ledger}   # 补回被占用的指导价待用行')
    print(f'  python3 <xlsx skill>/scripts/recalc.py {a.ledger}')
    print(f'  python3 check_ledger.py {a.ledger}')


if __name__ == '__main__':
    main()
