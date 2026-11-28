# -*- coding: utf-8 -*-
"""d794 问1303-12：山晋总表出库成本（O 列）按先进先出，不是库存台账加权均价。
一、cols.out_formulas 写出来的新行 O 格没有公式（旧：出库吨×库存台账加权均价 SUMIFS）。
二、fifo_costs.js 用小程序同一套 FIFO 引擎算：两批入库不同价、一张出库跨两批，成本≠加权均价算法的数。
三、fifo_apply.py apply：O 写成数值＝引擎数；入库里「按结算量结算、金额≠吨×单价」的行金额写数值；备注标明来历；
    再跑一遍一格不动（文件字节不变）。
四、反证：把 cols.py 改回加权均价公式，一必红（d799 登记了这条变异）。"""
import os, sys, io, json, hashlib, subprocess, shutil
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cbk_drill_lib import Drill, Sandbox

D = Drill('d794')
S = Sandbox()
try:
    import openpyxl
    K = S.mod('cols')
    # 一、新行 O 格无公式
    wb = openpyxl.Workbook(); ws = wb.active
    K.out_formulas(ws, 2)
    ov = ws.cell(2, K.O_OUTCOST).value
    D.ok(ov is None, '新出库行 O 格没有公式（实际 %r）' % (ov,))
    D.ok(not any(isinstance(c.value, str) and 'SUMIFS' in c.value and 'O_' not in c.value and '$G:$G' in c.value for c in ws[2]),
         '新行任何一格都不再按库存台账加权均价（$G:$G）算成本')
    # 二、引擎：两批入库（3000、3200 元/吨，第二批结算金额 31904＝按结算量，不等于 10×3200），出库 15 吨跨两批
    raw = os.path.join(S.tmpd, 'raw'); os.makedirs(raw)
    def it(w, price, amt, spec='Φ16×12000'):
        return {'spec': spec, 'weight': w, 'settled': True, 'costPrice': price, 'costAmount': amt, 'saleAmount': 0, 'settleQty': round(amt / price, 4)}
    orders = [
        {'_id': 'a', 'code': 'RK1', 'mode': 'in', 'date': '2026-09-01', 'voided': False, 'stockOwner': '', 'verified': True, 'settleStatus': 'settled', 'items': [it(10, 3000, 30000)]},
        {'_id': 'b', 'code': 'RK2', 'mode': 'in', 'date': '2026-09-02', 'voided': False, 'stockOwner': '', 'verified': True, 'settleStatus': 'settled', 'items': [it(10, 3200, 31904)]},
        {'_id': 'c', 'code': 'CK1', 'mode': 'out', 'date': '2026-09-05', 'voided': False, 'stockOwner': '', 'wxStatus': 'done', 'wbConfirmed': True, 'verified': True,
         'items': [{'spec': 'Φ16×12000', 'weight': 15, 'saleAmount': 60000, 'salePrice': 4000}]},
    ]
    for n, v in (('orders', orders), ('prices', [])):
        io.open(os.path.join(raw, n + '.json'), 'w', encoding='utf-8').write(json.dumps(v, ensure_ascii=False))
    fj = os.path.join(S.tmpd, 'fifo.json')
    repo = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    r = subprocess.run(['node', os.path.join(S.l4, 'fifo_costs.js'), raw, fj, '2026-09-10'], capture_output=True, text=True,
                       env=dict(os.environ, BOOKS_REPO=repo), timeout=120)
    D.ok(r.returncode == 0, 'fifo_costs.js 跑通 %s' % (r.stdout + r.stderr).strip()[-120:])
    d = json.load(io.open(fj, encoding='utf-8'))
    fifo = d['outs'][0]['cogsFen'] / 100.0
    avg = 15 * (30000 + 31904) / 20.0   # 加权均价算法
    D.ok(abs(fifo - (30000 + 5 * 31904 / 10.0)) < 0.005, 'FIFO 出库成本 = 第一批 10 吨 + 第二批 5 吨 = 45952.00（实际 %.2f）' % fifo)
    D.ok(abs(fifo - avg) > 1, 'FIFO %.2f 与加权均价算法 %.2f 不同——这条演练分得出两种算法' % (fifo, avg))
    D.ok(any(L['diff'] for L in d['ins']) and sum(1 for L in d['ins'] if L['diff']) == 1, '只有按结算量结算的那张入库层标 diff')
    # 三、写表
    led = os.path.join(S.tmpd, 'a.xlsx')
    wb = openpyxl.Workbook(); wo = wb.active; wo.title = '出库表'; wi = wb.create_sheet('入库表')
    wi.cell(2, K.I_DATE, '2026-09-01'); wi.cell(2, K.I_SPEC, 'Φ16×12000'); wi.cell(2, K.I_WEIGHT, 10); wi.cell(2, K.I_STATUS, '正常')
    wi.cell(3, K.I_DATE, '2026-09-02'); wi.cell(3, K.I_SPEC, 'Φ16×12000'); wi.cell(3, K.I_WEIGHT, 10); wi.cell(3, K.I_STATUS, '正常')
    wi.cell(3, K.I_BUYAMT, '=ROUND(J3*K3,2)')
    for c, v in ((K.O_DATE, '2026-09-05'), (K.O_MODE, '出库'), (K.O_SPEC, 'Φ16×12000'), (K.O_WEIGHT, 15)):
        wo.cell(2, c, v)
    K.out_formulas(wo, 2)
    wb.save(led)
    r = S.run('fifo_apply.py', 'apply', led, fj)
    D.ok(r.returncode == 0, 'apply 退出码 0（%s）' % (r.stdout + r.stderr).strip()[-100:])
    wb = openpyxl.load_workbook(led)
    D.ok(wb['出库表'].cell(2, K.O_OUTCOST).value == 45952.0, 'O 列写成数值 45952.00（实际 %r）' % (wb['出库表'].cell(2, K.O_OUTCOST).value,))
    D.ok('问1303-12 先进先出' in str(wb['出库表'].cell(2, K.O_REMARK).value) and '2026-09-10' in str(wb['出库表'].cell(2, K.O_REMARK).value),
         '备注写明来历和算数日期')
    D.ok(wb['入库表'].cell(3, K.I_BUYAMT).value == 31904.0, '按结算量结算的入库行金额写成 31904.00（实际 %r）' % (wb['入库表'].cell(3, K.I_BUYAMT).value,))
    D.ok(wb['入库表'].cell(2, K.I_BUYAMT).value is None, '金额就是吨×单价的入库行不动')
    h0 = hashlib.sha1(open(led, 'rb').read()).hexdigest()
    r = S.run('fifo_apply.py', 'apply', led, fj)
    D.ok(r.returncode == 0 and '改 0 格' in r.stdout and hashlib.sha1(open(led, 'rb').read()).hexdigest() == h0, '再跑一遍：改 0 格、文件字节不变')
finally:
    S.cleanup()
D.done()
