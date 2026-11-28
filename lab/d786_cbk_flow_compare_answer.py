# -*- coding: utf-8 -*-
"""d786 厂边库第 17 条：sync_from_flow（029 候选版副本）比对逻辑另验——手写标准答案逐节对。
大表出库表（FAKE）：T001 Φ12×9 10t｜T002 Φ12×9 30t｜T003 Φ6（盘螺）5t 单价 3600｜T009 Φ12×9 8t｜T000 08-20（区间外）
流水表（FAKE，09-01～09-03）：
  T001 10t 同 → 不报；T002 改成 28t → 「小程序已改」吨数 30.000→28.000；T003 写「盘螺Φ6」单价 3650 → 配上、单价不一致；
  T004 12t、T005 盘螺Φ6 3t 绿灯 → 漏记要补；T006 09-03 没指导价 → 缺价不补；T007 editCount=1 → 黄灯；
  T008 -2t → 订正笔；T010 deleted=true → 已删不补；T009 只在大表 → 大表有小程序没有；T000 区间外不报。
只比对退出 1；--apply 写 T004、T005（盘螺写成 Φ6（盘螺），回款「未回款」），退出 4；再 --apply 一行不多写。
问1305-63 重钉：真脚本现行输出为「补录 出库 N 行、入库 M 行」「出库、入库都没有要补的行」，断言照现行原文，且补录行数加上入库 0 行。"""
import os, sys, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cbk_drill_lib import Drill, Sandbox, ledger, flow_export, price_export, tools

D = Drill('d786')
S = Sandbox()
try:
    import openpyxl
    sys.path.insert(0, tools()); import cols as K; sys.path.pop(0)
    led = os.path.join(S.l4, '山晋国贸出入库总表.xlsx')
    R = lambda code, d, spec, w, p=3600: dict(code=code, date=d, spec=spec, weight=w, price=p)
    ledger(led, outs=[R('FAKE-T001', '2026-09-01', 'Φ12×9', 10), R('FAKE-T002', '2026-09-01', 'Φ12×9', 30),
                      R('FAKE-T003', '2026-09-02', 'Φ6（盘螺）', 5), R('FAKE-T009', '2026-09-02', 'Φ12×9', 8),
                      R('FAKE-T000', '2026-08-20', 'Φ12×9', 7)])
    F = lambda code, d, spec, w, **ex: dict(code=code, date=d, spec=spec, weight=w, extra=ex)
    fl = os.path.join(S.exp, '2026-09', '闻喜库-出入库流水表-20260903.xlsx')
    flow_export(fl, [F('FAKE-T001', '2026-09-01', 'Φ12×9', 10), F('FAKE-T002', '2026-09-01', 'Φ12×9', 28),
                     F('FAKE-T003', '2026-09-02', '盘螺Φ6', 5, **{'销售单价(元/吨)': 3650}),
                     F('FAKE-T004', '2026-09-02', 'Φ12×9', 12), F('FAKE-T005', '2026-09-02', '盘螺Φ6', 3),
                     F('FAKE-T006', '2026-09-03', 'Φ12×9', 9), F('FAKE-T007', '2026-09-02', 'Φ12×9', 6, editCount=1),
                     F('FAKE-T008', '2026-09-02', 'Φ12×9', -2, 备注='FAKE_订正 FAKE-T001'),
                     F('FAKE-T010', '2026-09-02', 'Φ12×9', 4, deleted='true')])
    pe = os.path.join(S.exp, '2026-09', '闻喜库-指导价-20260903.xlsx')
    price_export(pe, {d: [('螺纹钢', '12mmHRB400E', 12, 3200), ('盘螺', '6mm', 6, 3300)] for d in ('2026-09-01', '2026-09-02')})

    def sec(out, title):
        """取「title」那一节下面缩进的行"""
        m = re.search(re.escape(title) + r'[^\n]*\n((?:   [^\n]*\n)*)', out)
        return m.group(1) if m else ''
    codes = lambda t: sorted(set(re.findall(r'FAKE-T\d{3}', t)))

    r = S.run('sync_from_flow.py', '--flow', fl, '--price', pe, '--ledger', led)
    o = r.stdout
    D.ok(r.returncode == 1, '只比对：有差异，退出 1（实际 %d）' % r.returncode)
    cs = sec(o, '【订正笔】')
    D.ok(re.findall(r'^\s+\S+\s+(FAKE-T\d{3})', cs, re.M) == ['FAKE-T008'] and 'FAKE-T001' in cs, '订正笔只有 T008，来历带出原单 T001（%s）' % codes(cs))
    D.ok(codes(sec(o, '【小程序已删的行】')) == ['FAKE-T010'], '已删只有 T010')
    D.ok(codes(sec(o, '✗【出库：漏记但当天缺指导价，不补】')) == ['FAKE-T006'], '缺价不补只有 T006')
    y = sec(o, '⚠【黄灯：漏记但不自动补，只报】')
    D.ok(codes(y) == ['FAKE-T007'] and '小程序改过单' in y, '黄灯只有 T007，理由「小程序改过单」')
    D.ok(codes(sec(o, '【出库：小程序有、大表没有】')) == ['FAKE-T004', 'FAKE-T005'], '绿灯漏记 T004、T005（%s）' % codes(sec(o, '【出库：小程序有、大表没有】')))
    c = sec(o, '【出库：小程序已改、大表待人工改】')
    D.ok(codes(c) == ['FAKE-T002'] and '吨数 30.000→28.000' in c, '小程序已改只有 T002，吨数 30.000→28.000')
    D.ok(codes(sec(o, '【出库：大表有、小程序没有】')) == ['FAKE-T009'], '大表有小程序没有只有 T009（T000 区间外不报）')
    p = sec(o, '【两边都有但单价不一致】')
    D.ok(codes(p) == ['FAKE-T003'] and '3650.00' in p and '3600.00' in p, '盘螺Φ6 配上 Φ6（盘螺），报单价 3650/3600')
    D.ok('【日期/客户不一致】无' in o, '日期/客户都一致')

    def out_rows():
        ws = openpyxl.load_workbook(led)['出库表']
        return [(ws.cell(r, K.O_TICKET).value, ws.cell(r, K.O_SPEC).value, ws.cell(r, K.O_WEIGHT).value, ws.cell(r, K.O_PAY).value)
                for r in range(2, ws.max_row + 1) if ws.cell(r, K.O_DATE).value]
    r = S.run('sync_from_flow.py', '--flow', fl, '--price', pe, '--ledger', led, '--apply')
    rows = out_rows()
    D.ok(r.returncode == 4 and '补录 出库 2 行、入库 0 行' in r.stdout, '--apply：补 2 行，有缺价/黄灯退出 4（实际 %d）' % r.returncode)
    D.ok(rows[5:] == [('FAKE-T004', 'Φ12×9', 12, '未回款'), ('FAKE-T005', 'Φ6（盘螺）', 3, '未回款')], '新行：T004、T005（盘螺写 Φ6（盘螺）、回款未回款）%s' % rows[5:])
    D.ok([x[2] for x in rows if x[0] == 'FAKE-T002'] == [30], 'T002 大表仍是 30 吨，没改没补')
    D.ok(not {'FAKE-T006', 'FAKE-T007', 'FAKE-T008', 'FAKE-T010'} & {x[0] for x in rows}, 'T006/T007/T008/T010 一行没进大表')
    D.ok(len(os.listdir(S.tmpd)) == 1, '写前在 99-临时 备份了一份')
    r = S.run('sync_from_flow.py', '--flow', fl, '--price', pe, '--ledger', led, '--apply')
    D.ok(out_rows() == rows and '出库、入库都没有要补的行' in r.stdout and r.returncode == 4, '再 --apply：一行不多写（退出 %d）' % r.returncode)
finally:
    S.cleanup()
D.done()
