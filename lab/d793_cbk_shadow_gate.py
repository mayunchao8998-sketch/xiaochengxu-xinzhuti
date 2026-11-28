# -*- coding: utf-8 -*-
"""d793 同步线·U23 影子期闸：04-库存台账/_影子期.json 在、今天落在 start～start+days-1 → daily_sync --apply 当没带
（照旧归档、对账、报差异，总表一个字节不动）；过了期 / 没这个文件 → 行为和以前一样；文件读不懂 → 按影子期办。
沙箱里空跑 daily_sync --apply --unattended（没有当天流水表 → 以前的行为是「数据过期，--apply 不执行」退出 3）。
同时直调 shadow_state 验区间边界。"""
import os, sys, json, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cbk_drill_lib import Drill, Sandbox, ledger, sha1

D = Drill('d793')
S = Sandbox()
try:
    led = os.path.join(S.l4, '山晋国贸出入库总表.xlsx')
    ledger(led)
    sh = os.path.join(S.l4, '_影子期.json')
    today = datetime.date.today()
    s0 = sha1(led)

    def go():
        return S.run('daily_sync.py', '--apply', '--unattended')
    json.dump({'start': today.isoformat(), 'days': 7}, open(sh, 'w'))
    r = go()
    D.ok('影子期' in r.stdout and 'U23' in r.stdout and '账不动，跳过补价' in r.stdout, '影子期第 1 天：报影子期、按「账不动」走')
    D.ok('--apply 不执行' not in r.stdout and '改表前备份' not in r.stdout and sha1(led) == s0, '影子期：没进改账分支、总表 SHA1 没变')
    D.ok('模式：归档凭证+只读对账' in r.stdout, '模式行显示只读对账')
    os.remove(sh)
    r = go()
    D.ok('数据过期，--apply 不执行' in r.stdout and r.returncode == 3, '没有影子期文件：和以前一样（数据过期闸，退出 %d）' % r.returncode)
    open(sh, 'w').write('{FAKE_坏')
    r = go()
    D.ok('读不懂' in r.stdout and '账不动，跳过补价' in r.stdout and sha1(led) == s0, '影子期文件读不懂：按影子期办')
    BS = S.mod('batch_sync')
    json.dump({'start': '2026-09-01', 'days': 7}, open(sh, 'w'))
    d = datetime.date
    D.ok(BS.shadow_state(S.l4, d(2026, 9, 7))[0] and '第 7/7 天' in BS.shadow_state(S.l4, d(2026, 9, 7))[1], '第 7 天（09-07）还在影子期')
    D.ok(not BS.shadow_state(S.l4, d(2026, 9, 8))[0] and not BS.shadow_state(S.l4, d(2026, 8, 31))[0], '09-08 起、09-01 之前不在影子期')
    r = go()
    D.ok('数据过期，--apply 不执行' in r.stdout, '影子期已过（文件还在）：恢复原行为')
finally:
    S.cleanup()
D.done()
