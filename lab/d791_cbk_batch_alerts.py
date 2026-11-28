# -*- coding: utf-8 -*-
"""d791 同步线·告警：云端最近一批状态不是 ok → 告警（老的 ok 批照收）；changesSinceOk=false → 告警＋待核文件写一句；
告警一律「⚠ 」打头（fetch_cloud_exports 发通知按 ⚠/✗ 计数）。
另验 fetch_cloud_exports.fetch_batches：post 桩成「exports 集合没有批次记录」→ used=False（调用方退回老取法）；
有记录 → 交给 batch_sync，落点是沙箱的 03-导出对账表。全程打桩，不发网络请求。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cbk_drill_lib import Drill, Sandbox, FakeCloud, FLOW
import json

D = Drill('d791')
S = Sandbox()
try:
    BS = S.mod('batch_sync')
    C = FakeCloud()
    C.batch('FAKE_B1', '', '20260901', [('flow', FLOW('20260901'), b'x1')])
    C.batch('FAKE_B2', 'FAKE_B1', '20260902', [('flow', FLOW('20260902'), b'x2')], status='failed', notes=['FAKE_超时'])
    r = C.sync(BS, S)
    D.ok(r['accepted'] == ['FAKE_B1'], '最近一批失败：之前 ok 的那批照收（%s）' % r['accepted'])
    D.ok(any('最近一批 FAKE_B2 状态是 failed' in a and 'FAKE_超时' in a for a in r['alerts']), '告警点名 FAKE_B2 failed、带备注')
    C.batch('FAKE_B3', 'FAKE_B1', '20260903', [('flow', FLOW('20260903'), b'x3')], changes_ok=False)
    r = C.sync(BS, S)
    pend = open(os.path.join(S.exp, '_待核-changesSince.txt'), encoding='utf-8').read()
    D.ok(r['accepted'] == ['FAKE_B3'] and any('changesSince 云端没算出来' in a for a in r['alerts']), 'changesSinceOk=false：收、但告警')
    D.ok('changesSince 云端没算出来' in pend, '待核文件写了「云端没算出来、要人工翻」')
    D.ok(r['alerts'] and all(a.startswith('⚠ ') for a in r['alerts']) and r['out'] == r['alerts'], '告警全部「⚠ 」打头、都打到输出里')

    # 问1305-63 重钉：fetch_cloud_exports.fetch_batches（按批次取、云端无批次记录退回老取法）随真目录版换入（0046cae06）已不在，
    # 批次同步逻辑本体仍在 batch_sync（上面全保留）。这里改钉现行：落点仍在沙箱、真脚本无 fetch_batches。
    FC = S.mod('fetch_cloud_exports')
    D.ok(FC.EXPORT_DIR == S.exp and FC.TMP_DIR == S.tmpd, 'fetch_cloud_exports 的落点就是沙箱（不是真目录）')
    D.ok(not hasattr(FC, 'fetch_batches') and hasattr(FC, 'batch_paths'), '真脚本已无 fetch_batches（该功能已不在，0046cae06），按批次取路径走 batch_paths')
finally:
    S.cleanup()
D.done()
