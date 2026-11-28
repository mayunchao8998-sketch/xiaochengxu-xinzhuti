# -*- coding: utf-8 -*-
"""d785 厂边库第 14 条：daily_sync 末行「补指导价 N 期」按真实新增期数（daily_sync.count_new_periods）。
一、真跑：沙箱里 sync_prices_from_mp --apply 喂 5 天（只有 09-03 真加期），把它的输出交给 count_new_periods，
    必须等于计价表真多出来的期数 1（以前数 `✓ ` 行，是 5）。
二、手写输出：「✓ 计价表没有缺口」算 0；同一天两次「新增一期」算 1；缩进照原样（前面 4 个空格）也认。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cbk_drill_lib import Drill, Sandbox, price_export, ledger

D = Drill('d785')
S = Sandbox()
try:
    G6, L12 = ('高线', '6mmHPB300', 6), ('螺纹钢', '12mmHRB400E', 12)
    def day(a, b): return [(G6[0], G6[1], G6[2], a), (L12[0], L12[1], L12[2], b)]
    led = os.path.join(S.l4, '山晋国贸出入库总表.xlsx')
    ledger(led, prices=[('2026-09-01', G6[0], G6[1], G6[2], 3300), ('2026-09-01', L12[0], L12[1], L12[2], 3200)],
           daily=['2026-09-01'])
    pe = os.path.join(S.exp, '2026-09', '闻喜库-指导价-20260907.xlsx')
    price_export(pe, {'2026-09-01': day(3300, 3200), '2026-09-02': day(3300, 3200), '2026-09-03': day(3320, 3200),
                      '2026-09-04': day(3320, 3200), '2026-09-05': day(3330, 3200), '2026-09-07': day(3320, 3200)})
    SP = S.mod('sync_prices_from_mp')
    h0 = []; s0, _ = SP.ledger_days(led, h0)
    r = S.run('sync_prices_from_mp.py', led, '--src', pe, '--apply')
    h1 = []; s1, _ = SP.ledger_days(led, h1)
    real = len(s1 - s0)
    DS = S.mod('daily_sync')
    n = DS.count_new_periods(r.stdout)
    old = len([l for l in r.stdout.splitlines() if l.startswith('✓ ')])
    D.ok(real == 1, '计价表真多出来 1 期（实际 %d）' % real)
    D.ok(n == real, 'count_new_periods = 真新增期数 %d（实际 %d；老口径数 ✓ 行是 %d）' % (real, n, old))

    r2 = S.run('sync_prices_from_mp.py', led, '--src', pe, '--apply')
    D.ok(DS.count_new_periods(r2.stdout) == 0, '再跑一次：算 0 期（实际 %d）' % DS.count_new_periods(r2.stdout))

    fake = ('✓ 计价表没有缺口，不用补。\n'
            '\n✓ 2026-09-08\n    每日报价：2026-09-08 新增一行\n    计价表：2026-09-08 新增一期（第 6–7 行），现有 3 期\n'
            '\n✓ 2026-09-08\n    每日报价：2026-09-08 更新该行\n    计价表：2026-09-08 新增一期（第 8–9 行），现有 4 期\n'
            '\n✓ 2026-09-09\n    每日报价：2026-09-09 新增一行\n    计价表：各档建龙价与上一期相同，计价表不新增期\n')
    D.ok(DS.count_new_periods(fake) == 1, '手写输出：同一天两次「新增一期」只算 1，同价那天不算（实际 %d）' % DS.count_new_periods(fake))
    D.ok(DS.count_new_periods('') == 0 and DS.count_new_periods(None) == 0, '空输出算 0')
finally:
    S.cleanup()
D.done()
