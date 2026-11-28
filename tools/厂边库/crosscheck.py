#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""两账交叉校验 + 硬/软分层结论。

用户 2026-09-03 要的：「两套账要互相检查，确保他俩无误。」

现有 recon_daily / sync_from_flow 已经把「谁多谁少、数对不对」比得很全了。
这个脚本只补两件它们没做、而「确保无误」最缺的事：

  一、每件重两头一致 —— 抓「数被改错」的唯一手段（skill 说是固定体检项，但一直没进自动跑）。
      同一个规格，大表入库表的 吨/件 必须等于出库表的 吨/件——件重是物理量，不该变。
      2026-09-02 那个 0.28 吨的尾巴（Φ18×9000 进 2.520/件、出 2.510/件）就是这么抓出来的。
      漏车、漏行能靠凭证核出来；数被人改错，只有这一项能抓。

  二、硬/软分层结论 —— 现有脚本把所有 ✗ 平铺成「N 项不通过」，人还得逐条分轻重，
      这正是「每次核账都得调半天」的根子。这里把差异分三栏：
        A 硬错·账内自相矛盾（必须修）—— 不依赖任何凭证就能断定是错的
        B 要对照凭证定夺 —— 小程序有、大表没有：可能大表漏记(要补)，也可能盖章单没回、
          本就不该入大表(正常中间态，别动账)。脚本判不准盖章单回没回（那是 recon 的凭证锚点在管），
          所以只列出来、指向凭证，不硬判。2026-09-03 超跃那单就栽在把「中间态」当「欠账」。
        C 只报不删 / 入库方向 —— 大表有小程序没有多是历史手工行；入库方向不自动补。

**只读，一个字不写。** 存在性比对复用 sync_from_flow 的读表和归一化函数——
同一套对齐键只能有一处，两处必然跑偏（2026-09-02 就是归一化两处不一致报了假差异）。

    python3 crosscheck.py            # 独立跑
    python3 crosscheck.py --ledger <路径>   # 指定大表（测试在副本上跑用）
    （daily_sync.py 末尾也会带它跑一遍）

退出码：0 = 没有硬错；1 = 有 A 类硬错，必须修。
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cols
import sync_from_flow as sff
from openpyxl import load_workbook

LEDGER = sff.LEDGER
if '--ledger' in sys.argv[1:-1]:
    LEDGER = sff.LEDGER = os.path.abspath(sys.argv[sys.argv.index('--ledger') + 1])


def _agg_pieceweight(sheet, c_spec, c_pieces, c_weight):
    """按归一化规格聚合 Σ件、Σ吨。只算件数、吨数都 >0 的行。"""
    ws = load_workbook(LEDGER, data_only=True)[sheet]
    agg = {}
    for r in range(2, ws.max_row + 1):
        w = ws.cell(r, c_weight).value
        p = ws.cell(r, c_pieces).value
        s = ws.cell(r, c_spec).value
        if not w or not p or not s:
            continue
        try:
            w = float(w); p = float(p)
        except (TypeError, ValueError):
            continue
        if p <= 0:
            continue
        k = sff.norm_spec(s)
        a = agg.setdefault(k, [0.0, 0.0])
        a[0] += p; a[1] += w
    return agg  # {规格: [Σ件, Σ吨]}


# 小程序入库从这天起；此前的大表入库行属上线前历史
GO_LIVE = '2026-08-29'


def main():
    print('=' * 72)
    import datetime
    print('  两账交叉校验（只读）      ' + datetime.datetime.now().strftime('%Y-%m-%d %H:%M'))
    print('=' * 72)

    flow_path = sff.newest_flow()
    if not flow_path:
        print('  找不到小程序流水表，没法比。先跑 daily_sync.py 收料。')
        return 2
    flow, period = sff.read_flow(flow_path)
    print(f'  流水表：{os.path.basename(flow_path)}    {period}')

    # 按「类型」分流：入库归入库、其余（出库/直发）归出库
    flow_out = [x for x in flow if '入' not in x['mode']]
    flow_in = [x for x in flow if '入' in x['mode']]
    lout = sff.read_ledger_out()
    lin = sff.read_ledger_in()

    A, B, C = [], [], []   # 三栏：硬错 / 对照凭证 / 只报
    D = []                 # 上线前历史：小程序入库从 GO_LIVE 起，此前的大表入库行单列（问1303-04）

    # ── 存在性双向 ──────────────────────────────────────────────
    fo = {sff.key_out(x): x for x in flow_out}
    lo = {sff.key_out(x): x for x in lout}
    only_flow_out = [fo[k] for k in fo if k not in lo]
    only_led_out = [lo[k] for k in lo if k not in fo]

    fi = {sff.key_in(x): x for x in flow_in}
    li = {sff.key_in(x): x for x in lin}
    only_flow_in = [fi[k] for k in fi if k not in li]
    only_led_in = [li[k] for k in li if k not in fi]

    # 二次撮合：同单同规格两边都有、只是吨数对不上——这是「两边都有但数对不上」，
    # 不是一方漏记。不撮合就会误报成「小程序有大表没有」+「大表有小程序没有」两条，
    # 把一个吨数分歧说成两处缺失。(2026-09-03 v1 首跑就撞到 SJTH-202609-001：小 35.14 / 大 35.28。)
    def _cs(x): return (x['code'], sff.norm_spec(x['spec']))
    fo_by, lo_by = {}, {}
    for x in only_flow_out: fo_by.setdefault(_cs(x), []).append(x)
    for x in only_led_out: lo_by.setdefault(_cs(x), []).append(x)
    matched = set(fo_by) & set(lo_by)
    for cs in sorted(matched):
        fw = sum(x['weight'] for x in fo_by[cs])
        lw = sum(x['weight'] for x in lo_by[cs])
        truck = fo_by[cs][0].get('truck', '')
        B.append(f"吨数不一致 两边都有数对不上：{cs[0]} {cs[1]} 小程序 {fw:.3f}吨 / 大表 {lw:.3f}吨 "
                 f"{truck}——以盖章实物出库单核定实发；盖章单没回就都是暂估，别动账")
    for x in only_flow_out:
        if _cs(x) in matched: continue
        B.append(f"出库 小程序有大表没有：{x['date']} {x['code']} {x['spec']} {x['weight']:.3f}吨 "
                 f"{x['truck']}——大表漏记就补；这单盖章件没回则本不该入大表(对 recon 凭证锚点)")
    for x in only_led_out:
        if _cs(x) in matched: continue
        C.append(f"出库 大表有小程序没有：第{x['row']}行 {x['code']} {x['spec']} {x['weight']:.3f}吨"
                 "——多为历史手工行，只报不删")
    for x in only_flow_in:
        C.append(f"入库 小程序有大表没有：{x['date']} {x['truck']} {x['spec']} {x['weight']:.3f}吨"
                 "——入库方向不自动补，人工核")
    for x in only_led_in:
        if x['date'] and x['date'] < GO_LIVE:
            D.append(f"第{x['row']}行 {x['date']} {x['spec']} {x['weight']:.3f}吨")
            continue
        C.append(f"入库 大表有小程序没有：第{x['row']}行 {x['spec']} {x['weight']:.3f}吨——只报不删")

    # ── 单价不一致（两边都有的出库单）── 纯账内矛盾，硬错 ────────
    for k in set(fo) & set(lo):
        fp, lp = fo[k].get('price'), lo[k].get('price')
        try:
            if fp is not None and lp is not None and abs(float(fp) - float(lp)) > 0.5:
                A.append(f"售价不一致：{fo[k]['code']} {fo[k]['spec']} 小程序 {fp} / 大表 {lp}"
                         "——以盖章定价单为准，改错的那头")
        except (TypeError, ValueError):
            pass

    # ── 每件重两头一致（大表 入库 vs 出库）── 抓「数被改错」，硬错 ─
    inp = _agg_pieceweight('入库表', cols.I_SPEC, cols.I_PIECES, cols.I_WEIGHT)
    outp = _agg_pieceweight('出库表', cols.O_SPEC, cols.O_PIECES, cols.O_WEIGHT)
    both = sorted(set(inp) & set(outp))
    checked = 0
    for k in both:
        pin, win = inp[k]
        pout, wout = outp[k]
        if pin <= 0 or pout <= 0:
            continue
        ein, eout = win / pin, wout / pout
        checked += 1
        if abs(ein - eout) > 0.005:   # 5 公斤/件容差
            A.append(f"每件重不等：{k} 入 {ein:.3f}吨/件({win:.3f}/{pin:.0f}) ≠ "
                     f"出 {eout:.3f}吨/件({wout:.3f}/{pout:.0f})——有一头吨数被改错，去找盖章单")

    # ── 结论 ────────────────────────────────────────────────────
    print(f'\n  比对：出库 流水{len(flow_out)}行/大表{len(lout)}行，入库 流水{len(flow_in)}行/大表{len(lin)}行；'
          f'每件重核了 {checked} 个两头都有的规格')

    def emit(title, items):
        print(f'\n  【{title}】{("无" if not items else str(len(items))+" 条")}')
        for s in items:
            print('     · ' + s)

    emit('A 硬错 · 账内自相矛盾，必须修', A)
    emit('B 要对照凭证定夺 · 别急着动账', B)
    emit('C 只报不删 / 入库方向 · 人工看一眼', C)
    emit(f'D 上线前历史 · 入库 {GO_LIVE} 以前、小程序本来没有，单列不算差异', D)

    print('\n' + '=' * 72)
    if A:
        print(f'  ✗ {len(A)} 条硬错——账自己跟自己打架，跟凭证没关系，必须修。')
    elif B:
        print(f'  账内没有自相矛盾（每件重、单价都对）。{len(B)} 条差异要对着 recon 的凭证锚点定：'
              '盖章件齐了、实发核定了就补大表，没回就是正常中间态、别动账。')
    else:
        print('  两账对得上：账内无矛盾、每件重两头相等，没有要修的。')
    print('  提醒：两账都对上 ≠ 对。两边一起漏一整车照样自洽——那一类只有 recon 的凭证锚点抓得到。')
    return 1 if A else 0


if __name__ == '__main__':
    sys.exit(main())
