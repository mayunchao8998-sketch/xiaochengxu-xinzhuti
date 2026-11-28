# -*- coding: utf-8 -*-
"""d787 同步线·映射：manifest 里的文件落回老位置、老文件名（流水表/指导价 → 03-导出对账表/YYYY-MM/，凭证包 → 99-临时/）。
名字不是「闻喜库-<类>-YYYYMMDD」形状、kind 不认、path 不在本批目录里 → 整批不收、一个文件都不下、水位不动。
假云端在内存里（FakeCloud），不发网络请求。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cbk_drill_lib import Drill, Sandbox, FakeCloud, FLOW, PRICE, EVID

D = Drill('d787')
S = Sandbox()
try:
    BS = S.mod('batch_sync')
    C = FakeCloud()
    C.batch('FAKE_B1', '', '20260903', [('flow', FLOW('20260903'), b'FAKE_flow'), ('price', PRICE('20260903'), b'FAKE_price'),
                                       ('evidence', EVID('20260903'), b'FAKE_zip')])
    r = C.sync(BS, S)
    D.ok(r['used'] and r['accepted'] == ['FAKE_B1'], '有批次记录：收了 FAKE_B1（%s）' % r['accepted'])
    D.ok(open(os.path.join(S.exp, '2026-09', FLOW('20260903')), 'rb').read() == b'FAKE_flow', '流水表落到 03-导出对账表/2026-09/，名字不变')
    D.ok(os.path.isfile(os.path.join(S.exp, '2026-09', PRICE('20260903'))), '指导价落到 03-导出对账表/2026-09/')
    D.ok(os.path.isfile(os.path.join(S.tmpd, EVID('20260903'))) and not os.path.exists(os.path.join(S.exp, '2026-09', EVID('20260903'))),
         '凭证包落到 99-临时/（daily_sync 照旧去那儿解）')
    D.ok(BS.watermark(BS.load_state(S.exp)) == 'FAKE_B1', '水位记到 FAKE_B1')

    for tag, f, lab in (('名字', ('flow', '../闻喜库-出入库流水表-20260904.xlsx', b'x'), '名字带 ../'),
                        ('kind', ('FAKE_kind', FLOW('20260904'), b'x'), 'kind 不认'),
                        ('形状', ('flow', 'FAKE_流水表.xlsx', b'x'), '名字不是 闻喜库-<类>-YYYYMMDD')):
        S2 = Sandbox()
        try:
            C2 = FakeCloud(); C2.batch('FAKE_B2', '', '20260904', [('price', PRICE('20260904'), b'ok'), f])
            r = C2.sync(BS, S2)
            files = [x for _, _, fs in os.walk(S2.exp) for x in fs] + os.listdir(S2.tmpd)
            D.ok(r['accepted'] == [] and files == [] and not any('/FAKE_B2/' in p and not p.endswith('manifest.json') for p in C2.dl)
                 and any('认不出该放哪' in a for a in r['alerts']), '%s：整批不收、一个文件没下没写、告警「认不出该放哪」' % lab)
        finally:
            S2.cleanup()
    S3 = Sandbox()
    try:
        C3 = FakeCloud(); m = C3.batch('FAKE_B3', '', '20260905', [('flow', FLOW('20260905'), b'x')])
        m['files'][0]['path'] = 'exports/202609/FAKE_别批/' + FLOW('20260905'); C3.store['exports/202609/FAKE_别批/' + FLOW('20260905')] = b'x'
        r = C3.sync(BS, S3)
        D.ok(r['accepted'] == [] and not os.listdir(S3.exp) and any('不在本批目录' in a for a in r['alerts']), 'path 指到别的批目录：不收、告警')
    finally:
        S3.cleanup()
finally:
    S.cleanup()
D.done()
