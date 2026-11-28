# -*- coding: utf-8 -*-
"""d789 同步线·幂等：收过的批次再跑一个字节不下；同名同内容不重写（含老取法已取过的那份）；
同名不同内容先把旧的挪进 _历史版/ 再写，不覆盖不删。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cbk_drill_lib import Drill, Sandbox, FakeCloud, FLOW, PRICE

D = Drill('d789')
S = Sandbox()
try:
    BS = S.mod('batch_sync')
    mon = os.path.join(S.exp, '2026-09'); os.makedirs(mon)
    fp = os.path.join(mon, FLOW('20260903'))
    open(fp, 'wb').write(b'FAKE_v1'); os.utime(fp, (1000000000, 1000000000))     # 老取法已取过的同内容一份
    C = FakeCloud()
    C.batch('FAKE_B1', '', '20260903', [('flow', FLOW('20260903'), b'FAKE_v1'), ('price', PRICE('20260903'), b'FAKE_p')])
    r = C.sync(BS, S)
    D.ok(r['accepted'] == ['FAKE_B1'] and r['wrote'] == [os.path.join(mon, PRICE('20260903'))], '老取法取过的同内容流水表不重写，只写了指导价（%s）' % [os.path.basename(x) for x in r['wrote']])
    D.ok(os.stat(fp).st_mtime == 1000000000, '流水表 mtime 没变')
    n = len(C.dl)
    r = C.sync(BS, S)
    D.ok(r['accepted'] == [] and r['wrote'] == [] and len(C.dl) == n, '同一批再跑：不收、不写、一次下载都没有')
    D.ok(len(BS.load_state(S.exp)['accepted']) == 1, '水位里 FAKE_B1 只有一条')
    C.batch('FAKE_B2', 'FAKE_B1', '20260903', [('flow', FLOW('20260903'), b'FAKE_v1')])
    r = C.sync(BS, S)
    D.ok(r['accepted'] == ['FAKE_B2'] and r['wrote'] == [] and os.stat(fp).st_mtime == 1000000000, '下一批同名同内容：收了批次、文件不重写')
    C.batch('FAKE_B3', 'FAKE_B2', '20260903', [('flow', FLOW('20260903'), b'FAKE_v2')])
    r = C.sync(BS, S)
    hd = os.path.join(S.exp, '_历史版')
    hist = os.listdir(hd) if os.path.isdir(hd) else []
    D.ok(open(fp, 'rb').read() == b'FAKE_v2' and len(hist) == 1 and open(os.path.join(hd, hist[0]), 'rb').read() == b'FAKE_v1',
         '同名不同内容：新版写进、旧版挪进 _历史版（%s）' % hist)
    D.ok(not any(x.endswith('.part') for _, _, fs in os.walk(S.root) for x in fs), '没留 .part 半截文件')
finally:
    S.cleanup()
D.done()
