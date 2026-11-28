# -*- coding: utf-8 -*-
"""d780 厂边库第 11 条：同价期、周末不再误判成「缺一期」（sync_prices_from_mp.plan_periods）。
标准答案手写：大表计价表只有 09-01；小程序 08-31～09-07。
  09-02 同 09-01 → 不加期；09-03 变价 → 要补；09-04 同 09-03（链式：新补的期当上一期）→ 不加期；
  09-05 周六（价不同也不加）→ 不加期；09-07 同 09-03 → 不加期；08-31 早于最晚一期且会加期 → older。
跑一次 --apply 后再跑：计价表只多 09-03 一期，再跑报「没有缺口」、每日报价不再缺。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cbk_drill_lib import Drill, Sandbox, price_export, ledger

D = Drill('d780')
S = Sandbox()
try:
    G6, L12 = ('高线', '6mmHPB300', 6), ('螺纹钢', '12mmHRB400E', 12)
    def day(a, b): return [(G6[0], G6[1], G6[2], a), (L12[0], L12[1], L12[2], b)]
    full = {'2026-08-31': day(3310, 3210), '2026-09-01': day(3300, 3200), '2026-09-02': day(3300, 3200),
            '2026-09-03': day(3320, 3200), '2026-09-04': day(3320, 3200), '2026-09-05': day(3330, 3200),
            '2026-09-07': day(3320, 3200)}
    led = os.path.join(S.l4, '山晋国贸出入库总表.xlsx')
    ledger(led, prices=[('2026-09-01', G6[0], G6[1], G6[2], 3300), ('2026-09-01', L12[0], L12[1], L12[2], 3200)],
           daily=['2026-09-01'])

    # 一、推演函数本身
    M = S.mod('sync_prices_from_mp')
    pe = os.path.join(S.exp, '2026-09', '闻喜库-指导价-20260907.xlsx')
    price_export(pe, full)
    mp = M.read_export(pe); hist = []
    seen, daily = M.ledger_days(led, hist)
    todo, older, same = M.plan_periods(mp, seen, hist)
    D.ok(todo == ['2026-09-03'], '要补的期只有 09-03（实际 %s）' % todo)
    D.ok(older == ['2026-08-31'], '比最晚一期早的只有 08-31（实际 %s）' % older)
    sd = dict(same)
    D.ok(sorted(sd) == ['2026-09-02', '2026-09-04', '2026-09-05', '2026-09-07'], '不加期 4 天：09-02、09-04、09-05、09-07（实际 %s）' % sorted(sd))
    D.ok('周六' in sd.get('2026-09-05', ''), '09-05 判为周末不加期（%s）' % sd.get('2026-09-05'))
    D.ok('相同' in sd.get('2026-09-04', ''), '09-04 跟新补的 09-03 比（链式），同价不加期（%s）' % sd.get('2026-09-04'))

    # 二、脚本只看不写
    r = S.run('sync_prices_from_mp.py', led, '--src', pe)
    D.ok(r.returncode == 0 and '要补 1 期：2026-09-03' in r.stdout, '只看：报「要补 1 期：2026-09-03」')
    D.ok('不加期（不算缺）4 天' in r.stdout, '只看：同价/周末 4 天单列「不加期（不算缺）」')

    # 三、--apply 后再跑：没有缺口（去掉 08-31，那天早于最晚一期，import_prices 本来就拒）
    del full['2026-08-31']
    pe2 = os.path.join(S.exp, '2026-09', '闻喜库-指导价-20260907b.xlsx')
    price_export(pe2, full)
    r1 = S.run('sync_prices_from_mp.py', led, '--src', pe2, '--apply')
    D.ok(r1.returncode == 0 and '✗' not in r1.stdout, '--apply 跑完没有 ✗（退出码 %d）' % r1.returncode)
    hist = []; seen2, daily2 = M.ledger_days(led, hist)
    D.ok(sorted(seen2) == ['2026-09-01', '2026-09-03'], '计价表只多了 09-03 一期（实际 %s）' % sorted(seen2))
    D.ok(sorted(daily2) == sorted(full), '每日报价 6 天都登了（实际 %d 天）' % len(daily2))
    r2 = S.run('sync_prices_from_mp.py', led, '--src', pe2)
    D.ok('✓ 计价表没有缺口' in r2.stdout and '要补' not in r2.stdout, '再跑：「计价表没有缺口」，不再报要补')
    D.ok('每日报价还差' not in r2.stdout, '再跑：每日报价不再缺')
finally:
    S.cleanup()
D.done()
