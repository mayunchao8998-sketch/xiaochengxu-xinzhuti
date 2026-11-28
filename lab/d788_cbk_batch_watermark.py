# -*- coding: utf-8 -*-
"""d788 同步线·水位：第一次只收最新一批；之后沿 prevExportId 从水位接到最新、按从旧到新收；
链断了（中间缺一批）告警、一批都不收、水位不动。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cbk_drill_lib import Drill, Sandbox, FakeCloud, FLOW

D = Drill('d788')
S = Sandbox()
try:
    BS = S.mod('batch_sync')
    C = FakeCloud()
    for i, prev in ((1, ''), (2, 'FAKE_B1'), (3, 'FAKE_B2')):
        C.batch('FAKE_B%d' % i, prev, '2026090%d' % i, [('flow', FLOW('2026090%d' % i), b'FAKE_%d' % i)])
    C.recs.reverse()                 # 记录顺序打乱也要按 generatedAtMs 排
    r = C.sync(BS, S)
    D.ok(r['accepted'] == ['FAKE_B3'], '第一次：只收最新一批 FAKE_B3（%s）' % r['accepted'])
    D.ok(not any('FAKE_B1' in p or 'FAKE_B2' in p for p in C.dl), '更早的两批连 manifest 都没取')
    D.ok(not os.path.exists(os.path.join(S.exp, '2026-09', FLOW('20260901'))), '没补历史批的文件')
    C.batch('FAKE_B4', 'FAKE_B3', '20260904', [('flow', FLOW('20260904'), b'FAKE_4')])
    C.batch('FAKE_B5', 'FAKE_B4', '20260905', [('flow', FLOW('20260905'), b'FAKE_5')])
    r = C.sync(BS, S)
    st = BS.load_state(S.exp)
    D.ok(r['accepted'] == ['FAKE_B4', 'FAKE_B5'] and [a['exportId'] for a in st['accepted']] == ['FAKE_B3', 'FAKE_B4', 'FAKE_B5'],
         '沿链收：FAKE_B4、FAKE_B5 按从旧到新（%s）' % r['accepted'])
    C.batch('FAKE_B7', 'FAKE_B6', '20260907', [('flow', FLOW('20260907'), b'FAKE_7')])   # FAKE_B6 云端没有
    n = len(C.dl)
    r = C.sync(BS, S)
    D.ok(r['accepted'] == [] and any('批次链断了' in a for a in r['alerts']), '断链：一批不收、告警「批次链断了」')
    D.ok(BS.watermark(BS.load_state(S.exp)) == 'FAKE_B5' and len(C.dl) == n, '断链：水位停在 FAKE_B5，什么都没下')
    C.batch('FAKE_B6', 'FAKE_B5', '20260906', [('flow', FLOW('20260906'), b'FAKE_6')], ms=5500)
    r = C.sync(BS, S)
    D.ok(r['accepted'] == ['FAKE_B6', 'FAKE_B7'], '缺的那批补上后：接上链，FAKE_B6、FAKE_B7 一起收（%s）' % r['accepted'])
finally:
    S.cleanup()
D.done()
