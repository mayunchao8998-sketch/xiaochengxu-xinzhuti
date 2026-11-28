# -*- coding: utf-8 -*-
"""问1303-01：集采、本部各建一份备用总表（结构照山晋那份：入库表／出库表／库存台账／资金与额度／指导价…）。
数只来自本机重算的该账本流水表（build_flow_local.js，线上同一份 exportCore＋exportfmt），不手填。
做法：以山晋总表为模板，清掉入库表、出库表、分批明细、票据索引、结算对账里山晋的数据，把该账本流水行按山晋同一套列填进去，
公式列照 cols.py 重置；出库表右侧加「应收(元)／回款(元)」，集采再加「应收利息(元)」。
用法：build_book_master.py --book cs|hq --flow 流水表.xlsx --template 山晋总表.xlsx --out 输出.xlsx
只写 --out，不改模板、不碰云端。"""
import sys, os, io, argparse, shutil
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cols as K
from copy import copy
from openpyxl import load_workbook

ORG = {'cs': '集采分公司', 'hq': '物资贸易总部'}
HEAD_ROW = 4


def read_flow(path):
    ws = load_workbook(path, data_only=True).worksheets[0]
    hdr = {str(ws.cell(HEAD_ROW, c).value or '').strip(): c for c in range(1, ws.max_column + 1)}
    g = lambda r, k: ws.cell(r, hdr[k]).value if k in hdr else None
    ins, outs = [], []
    for r in range(HEAD_ROW + 1, ws.max_row + 1):
        code = str(g(r, '单据编号') or '').strip()
        if not code or code.startswith('合计'):
            continue
        row = {k: g(r, k) for k in hdr}
        (ins if str(g(r, '类型')).strip() == '入库' else outs).append(row)
    return ins, outs


COSTS = {}


def num(v):
    try:
        return float(v)
    except Exception:
        return None


def settle_of(s):
    return '已结算' if str(s or '').startswith('已结算') else '未结算'


def fill_in(ws, rows):
    last = max(ws.max_row, 1 + len(rows))
    for r in range(2, last + 1):
        if r > ws.max_row or ws.cell(r, K.I_SUPPLIER).value is None and r > 2 and False:
            pass
        K.in_formulas(ws, r)
        for c in list(range(K.I_TICKET, K.I_WEIGHT + 1)) + [K.I_SETTLE, K.I_STATUS, K.I_REMARK, K.I_INVOICE]:
            if c != K.I_BUYPRICE:
                ws.cell(r, c).value = None
        ws.cell(r, K.I_SUPPLIER).value = '山西建龙实业有限公司'
        ws.cell(r, K.I_GRADE).value = 'HRB400E'
        ws.cell(r, K.I_INVOICE).value = '未开票'
    donors = K.data_style_donors(2)
    for r in range(ws.max_row + 1, last + 1):
        K.copy_row_style(ws, donors[r % 2], r, range(1, K.IN_LAST_COL + 1))
    for i, o in enumerate(rows):
        r = 2 + i
        ws.cell(r, K.I_TICKET).value = str(o.get('sfn') or o.get('提货通知单号') or '')
        ws.cell(r, K.I_DATE).value = str(o.get('业务日期') or '')[:10]
        ws.cell(r, K.I_TRUCK).value = o.get('车牌号')
        ws.cell(r, K.I_SUPPLIER).value = o.get('供货/收货单位') or '山西建龙实业有限公司'
        ws.cell(r, K.I_SPEC).value = o.get('规格')
        ws.cell(r, K.I_GRADE).value = o.get('牌号') or 'HRB400E'
        ws.cell(r, K.I_PIECES).value = num(o.get('件数'))
        ws.cell(r, K.I_WEIGHT).value = num(o.get('理论重量(吨)'))
        p = num(o.get('采购单价(元/吨)'))
        c = COSTS.get(str(o.get('单据编号') or ''))   # 小程序 price.js lineCost 的价，与看板「已用」同一口径
        if c and c[0].get('priced'):
            p = c[0]['price']
        if p:   # 小程序入库单的采购价照录；没有就留取指导价的公式
            ws.cell(r, K.I_BUYPRICE).value = p
        ws.cell(r, K.I_SETTLE).value = settle_of(o.get('结算状态'))
        ws.cell(r, K.I_STATUS).value = '作废' if str(o.get('voided')).lower() == 'true' else '正常'
        ws.cell(r, K.I_REMARK).value = o.get('备注')
    return len(rows)


def fill_out(ws, rows, book):
    last = max(ws.max_row, 1 + len(rows))
    hdr_donor = ws.cell(1, K.OUT_LAST_COL)
    extra = [('应收(元)', 25), ('回款(元)', 26)] + ([('应收利息(元)', 27)] if book == 'cs' else [])
    for t, c in extra:
        ws.cell(1, c).value = t
        ws.cell(1, c)._style = copy(hdr_donor._style)
        ws.column_dimensions[ws.cell(1, c).column_letter].width = 14
    donors = K.data_style_donors(2)
    for r in range(2, last + 1):
        K.out_formulas(ws, r)
        for c in list(range(K.O_TICKET, K.O_SELLPRICE + 1)) + [K.O_SETTLE, K.O_PAY, K.O_STATUS, K.O_REMARK]:
            ws.cell(r, c).value = None
        ws.cell(r, K.O_MODE).value = '出库'; ws.cell(r, K.O_CHANNEL).value = '对外'
        ws.cell(r, K.O_GRADE).value = 'HRB400E'; ws.cell(r, K.O_STATUS).value = '正常'
        if r > ws.max_row or ws.cell(r, K.OUT_LAST_COL)._style is None:
            pass
        for c in range(1, K.OUT_LAST_COL + 1):
            if r >= 2 + len(rows) and r > 166:
                K.copy_row_style(ws, donors[r % 2], r, [c])
        # 应收＝销售金额－回款；回款＝回款状态「已回款」的销售金额（山晋同口径：系统记载已付不当已回款）
        ws.cell(r, 25).value = f'=IF(N(N{r})=0,"",ROUND(N{r}-N(Z{r}),2))'
        ws.cell(r, 26).value = f'=IF(R{r}="已回款",N{r},0)'
        for c in (25, 26) + ((27,) if book == 'cs' else ()):
            ws.cell(r, c)._style = copy(ws.cell(r, K.O_SELLAMT)._style)
    for i, o in enumerate(rows):
        r = 2 + i
        ws.cell(r, K.O_TICKET).value = str(o.get('提货通知单号') or '')
        ws.cell(r, K.O_DATE).value = str(o.get('业务日期') or '')[:10]
        ws.cell(r, K.O_MODE).value = str(o.get('类型') or '出库')
        ws.cell(r, K.O_CHANNEL).value = '对内' if '对内' in str(o.get('结算方式') or '') else '对外'
        ws.cell(r, K.O_TRUCK).value = o.get('车牌号')
        ws.cell(r, K.O_BUYER).value = o.get('供货/收货单位')
        ws.cell(r, K.O_SPEC).value = o.get('规格')
        ws.cell(r, K.O_GRADE).value = o.get('牌号') or 'HRB400E'
        ws.cell(r, K.O_PIECES).value = num(o.get('件数'))
        ws.cell(r, K.O_WEIGHT).value = num(o.get('理论重量(吨)'))
        p = num(o.get('销售单价(元/吨)'))
        ws.cell(r, K.O_SELLPRICE).value = p if p else None   # 红线：没有销售价就留空，不估价
        ws.cell(r, K.O_SETTLE).value = settle_of(o.get('结算状态'))
        ws.cell(r, K.O_STATUS).value = '作废' if str(o.get('voided')).lower() == 'true' else '正常'
        ws.cell(r, K.O_REMARK).value = o.get('备注')
    return len(rows)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--book', required=True, choices=['cs', 'hq'])
    ap.add_argument('--flow', required=True); ap.add_argument('--costs'); ap.add_argument('--template', required=True); ap.add_argument('--out', required=True)
    a = ap.parse_args()
    ins, outs = read_flow(a.flow)
    import json
    global COSTS
    COSTS = json.load(io.open(a.costs, encoding='utf-8')) if a.costs else {}
    wb = load_workbook(a.template)
    n_in = fill_in(wb[K.IN_SHEET], ins)
    n_out = fill_out(wb[K.OUT_SHEET], outs, a.book)
    for ws, first in ((wb['分批明细'], 5), (wb['票据索引'], 6), (wb['结算对账'], 6)):
        for row in ws.iter_rows(min_row=first, max_row=ws.max_row):
            for c in row:
                c.value = None
    fw = wb['资金与额度']
    fw['B4'].value = 0   # 云端额度设置只有一份（millstock/CONFIG，山晋账），没有集采、本部各自的额度；不估，留 0
    for r in range(1, fw.max_row + 1):
        if fw.cell(r, 1).value == '额度状态':
            fw.cell(r, 2).value = '=IF(B4=0,"额度未设置",' + str(fw.cell(r, 2).value).lstrip('=') + ')'
    ws = wb['说明']
    ws['A1'].value = '《%s出入库总表》使用说明' % ORG[a.book]
    K.protect_all(wb)
    wb.save(a.out)
    print('%s：入库 %d 行、出库 %d 行 → %s' % (ORG[a.book], n_in, n_out, a.out))


main()
