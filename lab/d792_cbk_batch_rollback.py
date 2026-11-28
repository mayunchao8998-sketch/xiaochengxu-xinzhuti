# -*- coding: utf-8 -*-
"""d792 同步线·回滚：batch_sync.rollback(导出目录, exportId)（不连网）只退最近收的一批：
它写的文件挪进 _历史版/回滚-…，被它顶掉的旧版挪回原位，水位退一批；不是最近一批 / 收下后又被改过 → 拒绝、什么都不动。
回滚后再同步，同一批能重新收回来。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cbk_drill_lib import Drill, Sandbox, FakeCloud, FLOW, PRICE

D = Drill('d792')
S = Sandbox()
try:
    BS = S.mod('batch_sync')
    fp = os.path.join(S.exp, '2026-09', FLOW('20260903'))
    pp = os.path.join(S.exp, '2026-09', PRICE('20260903'))
    C = FakeCloud()
    C.batch('FAKE_B1', '', '20260903', [('flow', FLOW('20260903'), b'FAKE_v1')])
    C.batch('FAKE_B2', 'FAKE_B1', '20260903', [('flow', FLOW('20260903'), b'FAKE_v2'), ('price', PRICE('20260903'), b'FAKE_p')])
    C.recs[1]['generatedAtMs'] = 0            # 先只让 FAKE_B1 是最新
    D.ok(C.sync(BS, S)['accepted'] == ['FAKE_B1'], '收 FAKE_B1')
    C.recs[1]['generatedAtMs'] = 9000
    D.ok(C.sync(BS, S)['accepted'] == ['FAKE_B2'] and open(fp, 'rb').read() == b'FAKE_v2', '收 FAKE_B2，流水表成 v2')

    msgs = []
    RB = lambda eid: (BS.rollback(S.exp, eid, out=msgs.append), '\n'.join(msgs))
    ok_, txt = RB('FAKE_B1')
    D.ok(ok_ is False and '不是最近收的一批' in txt and open(fp, 'rb').read() == b'FAKE_v2', '退 FAKE_B1（不是最近一批）：拒绝、没动')
    open(pp, 'ab').write('FAKE_人改'.encode())
    del msgs[:]
    ok_, txt = RB('FAKE_B2')
    D.ok(ok_ is False and '又被改过' in txt and open(fp, 'rb').read() == b'FAKE_v2'
         and BS.watermark(BS.load_state(S.exp)) == 'FAKE_B2', '指导价收下后被改过：拒绝、流水表和水位都没动')
    open(pp, 'wb').write(b'FAKE_p')
    del msgs[:]
    ok_, txt = RB('FAKE_B2')
    D.ok(ok_ is True and '水位退回 FAKE_B1' in txt, '退 FAKE_B2：成功，水位退回 FAKE_B1（%s）' % txt.strip()[-40:])
    hist = os.listdir(os.path.join(S.exp, '_历史版'))
    D.ok(open(fp, 'rb').read() == b'FAKE_v1' and not os.path.exists(pp), '流水表回到 v1，指导价从原位撤走')
    D.ok(sorted(h.split('-')[0] + '-' + h.split('-')[1] for h in hist) == ['回滚-FAKE_B2', '回滚-FAKE_B2'], '本批写的两份挪进 _历史版/回滚-FAKE_B2-…，没删（%s）' % hist)
    r = C.sync(BS, S)
    D.ok(r['accepted'] == ['FAKE_B2'] and open(fp, 'rb').read() == b'FAKE_v2', '再同步：FAKE_B2 重新收回来')
finally:
    S.cleanup()
D.done()
