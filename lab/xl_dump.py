# -*- coding: utf-8 -*-
# 大表 → JSON：给 x_report.js 用（经营报告 ↔ 大表逐项核对）
#
# 大表的金额、成本、毛利、结存全是公式，文件里不存结果；openpyxl 读出来是空的。
# 所以先把大表**复制一份**用 LibreOffice 重算（原表一个字不动），再读重算后的副本。
#
# 用法：python3 lab/xl_dump.py <输出.json>
#   环境变量 BIGTABLE 可指定大表路径，默认 厂边库/04-库存台账/山晋国贸出入库总表.xlsx
import json, os, shutil, subprocess, sys, tempfile, datetime
import openpyxl
import _tmpclean   # 问1090-03：临时目录退出／被信号杀都清

HERE = os.path.dirname(os.path.abspath(__file__))
DESK = os.path.abspath(os.path.join(HERE, '..', '..'))
SRC = os.environ.get('BIGTABLE') or os.path.join(DESK, '厂边库', '04-库存台账', '山晋国贸出入库总表.xlsx')
LEDGER_DIR = os.path.dirname(SRC)
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(tempfile.gettempdir(), 'xl-dump.json')


def recalc_copy():
    tmp = tempfile.mkdtemp(prefix='bigtable-')
    dst = os.path.join(tmp, '大表-重算.xlsx')
    shutil.copy2(SRC, dst)
    r = subprocess.run([sys.executable, os.path.join(LEDGER_DIR, 'recalc.py'), dst, '600'],
                       cwd=LEDGER_DIR, capture_output=True, text=True, timeout=900)
    if '"status": "success"' not in r.stdout:
        sys.exit('大表重算失败：\n' + r.stdout + r.stderr)
    return dst


def ymd(v):
    if isinstance(v, (datetime.date, datetime.datetime)):
        return v.strftime('%Y-%m-%d')
    return str(v or '').strip()[:10]


def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return 0.0


def rows(ws, header_row=1):
    head = [str(c or '').replace('\n', '').strip() for c in next(ws.iter_rows(min_row=header_row, max_row=header_row, values_only=True))]
    for r in ws.iter_rows(min_row=header_row + 1, values_only=True):
        yield {head[i]: r[i] for i in range(min(len(head), len(r))) if head[i]}


def main():
    wb = openpyxl.load_workbook(recalc_copy(), data_only=True)
    D = {'src': SRC, 'rk': [], 'ck': [], 'pr': [], 'tz': [], 'tot': {}}

    last = ''
    for r in rows(wb['入库表']):
        if not r.get('规格'):
            continue
        no = str(r.get('建龙发货单号') or r.get('本方单号') or '').strip() or last
        last = no
        D['rk'].append({'no': no, 'date': ymd(r.get('日期')), 'truck': r.get('车牌') or '', 'spec': r['规格'],
                        'pieces': num(r.get('件数')), 'w': num(r.get('理论重量(吨)')),
                        'price': num(r.get('采购单价(元/吨)')), 'amt': num(r.get('采购金额(元)')),
                        'settle': r.get('结算状态') or '', 'state': r.get('单据状态') or '',
                        'inv': r.get('开票状态') or ''})

    last = ''
    for r in rows(wb['出库表']):
        if not r.get('规格'):
            continue
        no = str(r.get('本方单号') or '').strip() or last
        last = no
        D['ck'].append({'no': no, 'date': ymd(r.get('日期')), 'typ': r.get('类型') or '', 'ch': r.get('对内/对外') or '',
                        'party': r.get('购货单位') or '', 'truck': r.get('车牌') or '', 'spec': r['规格'],
                        'pieces': num(r.get('件数')), 'w': num(r.get('理论重量(吨)')),
                        'saleprice': num(r.get('销售单价(元/吨)')), 'sale': num(r.get('销售金额(元)')),
                        'cost': num(r.get('出库成本(元)')), 'gp': num(r.get('毛利(元)')),
                        'settle': r.get('结算状态') or '', 'pay': r.get('回款状态') or '', 'state': r.get('单据状态') or ''})

    ws = wb['指导价']
    spread = num(ws['M2'].value) or 103
    for r in rows(ws):
        if not r.get('生效日期') or not r.get('直径(mm)'):
            continue
        D['pr'].append({'date': ymd(r['生效日期']), 'cat': r.get('品类') or '', 'dia': num(r['直径(mm)']),
                        'mill': num(r.get('建龙价')), 'spread': num(r.get('价差')) or spread})

    for r in rows(wb['库存台账（按规格）']):
        if not r.get('规格') or r.get('牌号') == '合计':
            continue
        D['tz'].append({'spec': r['规格'], 'inW': num(r.get('本期入库(吨)')), 'outW': num(r.get('本期出库(吨)')),
                        'dW': num(r.get('本期直发(吨，不影响结存)')), 'end': num(r.get('期末结存(吨)')),
                        'avg': num(r.get('入库加权均价(元/吨)')), 'occ': num(r.get('库存占用金额(元)')),
                        'sale': num(r.get('出库销售额(元)')), 'cost': num(r.get('出库成本(元)')), 'gp': num(r.get('出库毛利(元)'))})

    fz = {}
    for r in wb['资金与额度'].iter_rows(values_only=True):
        if r and r[0] and r[1] is not None and not isinstance(r[1], str):
            fz[str(r[0]).strip()] = num(r[1])
    T = D['tot']
    T['prepay'] = fz.get('已预付货款（元）')
    T['warn'] = fz.get('预警线（使用率）')
    T['used'] = fz.get('已用：累计提货采购额（元）')
    T['occ'] = fz.get('存货占用（元）')
    T['avail'] = fz.get('预付额度可用（元）')
    T['bal'] = fz.get('当前库存量（吨）')
    T['sale'] = fz.get('累计销售额（元）')
    T['cost'] = fz.get('累计出库成本（元）')
    T['gp'] = fz.get('累计毛利（元）')
    T['recvIn'] = fz.get('对内已发货未回款（元）')
    T['recvOut'] = fz.get('对外已发货未回款（元）')
    T['inW'] = round(sum(x['inW'] for x in D['tz']), 3)
    T['outW'] = round(sum(x['outW'] for x in D['tz']), 3)
    T['dW'] = round(sum(x['dW'] for x in D['tz']), 3)
    missing = [k for k, v in T.items() if v is None]
    if missing:
        sys.exit('资金与额度页没取到：' + '、'.join(missing))

    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(D, f, ensure_ascii=False, indent=1)
    print('大表取数完成 → %s：入库 %d 行、出库 %d 行、指导价 %d 条、台账 %d 档' % (OUT, len(D['rk']), len(D['ck']), len(D['pr']), len(D['tz'])))


if __name__ == '__main__':
    main()
