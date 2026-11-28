# -*- coding: utf-8 -*-
"""d790 同步线·对账差异：下下来的文件 sha256 和 manifest 对不上 / 没下下来 / manifest 的 exportId、prev 和记录不一致
→ 整批不收、后面的批也不收、水位不动、本机一个文件不写；changesSince 列进 _待核-changesSince.txt，不改账。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cbk_drill_lib import Drill, Sandbox, FakeCloud, FLOW, PRICE

D = Drill('d790')
S = Sandbox()
try:
    BS = S.mod('batch_sync')
    C = FakeCloud()
    C.batch('FAKE_B1', '', '20260901', [('flow', FLOW('20260901'), b'FAKE_1')])
    D.ok(C.sync(BS, S)['accepted'] == ['FAKE_B1'], '先收 FAKE_B1 当水位')
    C.batch('FAKE_B2', 'FAKE_B1', '20260902', [('flow', FLOW('20260902'), b'FAKE_2'), ('price', PRICE('20260902'), b'FAKE_p2')])
    C.batch('FAKE_B3', 'FAKE_B2', '20260903', [('flow', FLOW('20260903'), b'FAKE_3')])
    C.store['exports/202609/FAKE_B2/' + PRICE('20260902')] = b'FAKE_p2_tampered'       # 云端文件和 manifest 对不上
    r = C.sync(BS, S)
    D.ok(r['accepted'] == [] and any('sha256 和 manifest 不一致' in a for a in r['alerts']), 'sha256 不一致：FAKE_B2 不收、告警')
    D.ok(not os.path.exists(os.path.join(S.exp, '2026-09', FLOW('20260902'))), '同批里 sha 对的流水表也没写（整批不收）')
    D.ok(BS.watermark(BS.load_state(S.exp)) == 'FAKE_B1' and not any('FAKE_B3/' + FLOW('20260903') in p for p in C.dl),
         '水位停在 FAKE_B1，后面的 FAKE_B3 文件也没下')
    C.store['exports/202609/FAKE_B2/' + PRICE('20260902')] = None
    r = C.sync(BS, S)
    D.ok(r['accepted'] == [] and any('没下下来' in a for a in r['alerts']), '文件没下下来：不收')
    C.store['exports/202609/FAKE_B2/' + PRICE('20260902')] = b'FAKE_p2'
    C.store['exports/202609/FAKE_B2/manifest.json']['exportId'] = 'FAKE_别的'
    r = C.sync(BS, S)
    D.ok(r['accepted'] == [] and any('exportId' in a and '不一致' in a for a in r['alerts']), 'manifest 的 exportId 和记录不一致：不收')
    C.store['exports/202609/FAKE_B2/manifest.json']['exportId'] = 'FAKE_B2'
    C.store['exports/202609/FAKE_B2/manifest.json']['prevExportId'] = 'FAKE_B0'
    r = C.sync(BS, S)
    D.ok(r['accepted'] == [] and any('prevExportId 和批次记录不一致' in a for a in r['alerts']), 'manifest 的 prevExportId 和记录不一致：不收')
    C.store['exports/202609/FAKE_B2/manifest.json']['prevExportId'] = 'FAKE_B1'
    del C.store['exports/202609/FAKE_B3/manifest.json']
    r = C.sync(BS, S)
    D.ok(r['accepted'] == ['FAKE_B2'] and any('FAKE_B3' in a and 'manifest.json 取不到' in a for a in r['alerts']),
         '修好后收 FAKE_B2；FAKE_B3 的 manifest 没写完 → 不收')
    S2 = Sandbox()
    try:
        C2 = FakeCloud()
        C2.batch('FAKE_B1', '', '20260901', [('flow', FLOW('20260901'), b'x')],
                 changes=[{'kind': 'void', 'bizType': 'outbound', 'bizId': 'FAKE-T001', 'rev': 2},
                          {'kind': 'crossPeriodEdit', 'bizType': 'outbound', 'bizId': 'FAKE-T002', 'rev': 3}])
        r = C2.sync(BS, S2)
        pend = open(os.path.join(S2.exp, '_待核-changesSince.txt'), encoding='utf-8').read()
        D.ok(r['accepted'] == ['FAKE_B1'] and 'void outbound FAKE-T001 rev2' in pend and 'crossPeriodEdit outbound FAKE-T002 rev3' in pend,
             'changesSince 两条列进 _待核-changesSince.txt')
        D.ok(any('2 条 changesSince' in a for a in r['alerts']), '告警说带 2 条 changesSince、不自动改账')
    finally:
        S2.cleanup()
finally:
    S.cleanup()
D.done()
