#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""小程序流水表 → 桌面大表：一键比对，缺的自动补录。

用户 2026-09-02 定：「小程序和 excel 表不一致，核对更新太慢」。
以前靠人逐单看，8 月漏了三车 108.049 吨谁也没发现。这个脚本把那一步做掉。

  python3 sync_from_flow.py                 # 只比对，不动表（默认）
  python3 sync_from_flow.py --apply         # 把小程序有、大表没有的『出库』行补录进出库表
  python3 sync_from_flow.py --flow <路径>   # 指定流水表，默认取 03-导出对账表 里 mtime 最新的一份
  python3 sync_from_flow.py --price <路径>  # 指定指导价导出表，默认取 03-导出对账表 里 mtime 最新的一份
  python3 sync_from_flow.py --ledger <路径> # 指定大表（测试在副本上跑用），默认 04-库存台账/山晋国贸出入库总表.xlsx

对齐键：出库按 提货单号+规格+吨数（吨数留 1 公斤容差）；入库按 车牌+规格+吨数+日期（1 公斤容差）——
入库表没有流水表的 RK 单号这一栏，只能按这四样对。

2026-09-02 修复：原来 read_ledger() 只读『出库表』一张表，流水表里的入库(RK)记录天然在
出库表里找不到，导致 45 行入库记录被误判成"漏记"。现在按流水表『类型』分流：
入库行比『入库表』，出库行才比『出库表』，两头不再混着比。

2026-09-20 追加式订正（业务负责人本人在场确认后改）：流水表里吨数为负的行是「订正笔」——
小程序不改原记录，另记一笔把它抵掉。这类行**单列一节报出来，不当漏记、不进第二道配对、
--apply 永远不补**。来历取「改过」列（小程序写「订正 原单号」），旧文件没有那一列就退回备注。

三条硬规矩：
  一、只报「小程序有、大表没有」的行；出库方向 --apply 可自动补录，入库方向只报不补
      （大表入库表列结构与流水表不同，自动补录风险大，留给人工核）。
      反过来大表有而小程序没有的，只报不删——大表里有手工补录的历史行，删了就出事。
  二、吨数或单价对不上的，只报不改。以盖章出库单为准，那是人要拿实物核的事。
  三、销售单价小程序侧为 0/空时留空，绝不按指导价或别的单子估价（红线）。
"""
import sys, os, io, glob, argparse, datetime, shutil
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cols
from openpyxl import load_workbook

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # 厂边库/（跟 daily_sync.py 一致，别硬编挂载路径）
LEDGER = os.path.join(BASE, '04-库存台账', '山晋国贸出入库总表.xlsx')

def newest_flow():
    fs = glob.glob(os.path.join(BASE, '03-导出对账表', '*', '*流水表*.xlsx'))
    if not fs: return None
    return max(fs, key=os.path.getmtime)          # 按 mtime，别信文件名里的日期

def newest_price():
    fs = [f for f in glob.glob(os.path.join(BASE, '03-导出对账表', '*', '*指导价*.xlsx'))
          if not os.path.basename(f).startswith(('~$', '_'))]
    return max(fs, key=os.path.getmtime) if fs else None

def price_days(path):
    """指导价导出表里有建龙价的 (生效日期, 品类, 直径)（含周末镜像行）。没有文件 → 空集，等于每天都缺价。
    2026-09-28 ⑮：按档判，不按日——某天缺一档（如 09-22 缺螺纹 Φ12），那一档的出库不补，否则大表 LOOKUP 会取上一期旧价。"""
    if not path or not os.path.exists(path): return set()
    ws = load_workbook(path, data_only=True).worksheets[0]
    hdr = {str(ws.cell(4, c).value or '').strip(): c for c in range(1, ws.max_column + 1)}
    if any(h not in hdr for h in ('生效日期', '建龙价', '品类', '直径')):
        raise SystemExit('%s 不像指导价导出表（第 4 行表头缺 生效日期 / 品类 / 直径 / 建龙价）' % os.path.basename(path))
    days = set()
    for r in range(5, ws.max_row + 1):
        d = ws.cell(r, hdr['生效日期']).value
        cat = str(ws.cell(r, hdr['品类']).value or '').strip()
        try: dia = int(float(ws.cell(r, hdr['直径']).value))
        except (TypeError, ValueError): continue
        if d and cat and ws.cell(r, hdr['建龙价']).value: days.add((str(d)[:10], cat, dia))
    return days

import re as _re
def to_ledger_spec(spec):
    """2026-10-25 补：小程序写「盘螺Φ10」，大表库存台账／选项页的写法是「Φ10（盘螺）」（高线同）。
    原来盘螺按小程序写法落表，库存台账 SUMIFS 对不上、直径公式也取不出，结存和成本都会漏。螺纹钢「Φ16×12000」原样。"""
    m = _re.match(r'^(盘螺|高线)\s*[ΦφФф]\s*(\d+(?:\.\d+)?)\s*$', str(spec or '').strip())
    return 'Φ%s（%s）' % (m.group(2), m.group(1)) if m else str(spec or '').strip()

def ledger_cat_dia(spec):
    """照大表出库表 W 品类、V 直径两列公式的口径解析规格（公式见 cols.py 写行处）；解析不出直径返回 None。"""
    s = to_ledger_spec(spec)
    cat = '盘螺' if '盘螺' in s else ('高线' if '高线' in s else '螺纹钢')
    for sep in ('×', '（'):
        i = s.find(sep)
        if i >= 1:
            try:
                v = float(s[1:i].strip())
                return cat, (int(v) if v == int(v) else v)
            except ValueError:
                pass
            break
    return cat, None

def has_price(x, pdays):
    cat, dia = ledger_cat_dia(x['spec'])
    return dia is not None and (x['date'], cat, dia) in pdays

def read_flow(path):
    """流水表表头在第 4 行，数据从第 5 行起，末尾有『合计』行。"""
    ws = load_workbook(path, data_only=True)[load_workbook(path).sheetnames[0]]
    hdr = {}
    for c in range(1, ws.max_column + 1):
        v = ws.cell(4, c).value
        if v: hdr[str(v).strip()] = c
    need = ['单据编号', '类型', '业务日期', '车牌号', '供货/收货单位', '规格', '件数', '理论重量(吨)']
    miss = [k for k in need if k not in hdr]
    if miss: raise SystemExit('流水表表头缺列：%s（表头应在第 4 行）' % '、'.join(miss))
    g = lambda r, k: ws.cell(r, hdr[k]).value if k in hdr else None
    rows = []
    for r in range(5, ws.max_row + 1):
        if str(g(r, '单据编号') or '').strip() in ('', '合计'): continue
        w = g(r, '理论重量(吨)')
        if not w: continue
        rows.append({
            'code': str(g(r, '单据编号')).strip(), 'mode': str(g(r, '类型') or '').strip(),
            'date': str(g(r, '业务日期') or '')[:10], 'truck': str(g(r, '车牌号') or '').strip(),
            'buyer': str(g(r, '供货/收货单位') or '').strip(), 'spec': str(g(r, '规格') or '').strip(),
            'pieces': g(r, '件数'), 'weight': float(w),
            'price': g(r, '销售单价(元/吨)'), 'settle': str(g(r, '结算状态') or '').strip(),
            'note': str(g(r, '备注') or '').strip(),
            # 「改过」列是 2026-09-20 那批小程序才加的，**旧的导出文件没有这一列**。
            # 按列名取、取不到就空 —— 绝不能按列号硬取，否则读旧文件会错位读到别的列。
            'edited': str(g(r, '改过') or '').strip(), 'row': r,
            # 2026-09-28 V5 方案 A：牌号、回款、单据状态一律取流水表原值，取不到留空（补录时列进差异，不再硬写）。
            # 回款：流水表要有「回款状态」列才取；隐藏列 payEvidence 只说凭证在不在、不等于已回款（Codex 第五轮），不拿来当回款。
            # 单据状态：有「单据状态」列取原文；没有就看隐藏列 voided（true→作废、false→正常）；都没有留空。
            'grade': str(g(r, '牌号') or '').strip(),
            # 2026-09-28 rel-0929（Codex 20b6899 意见，审核转）：只认新列「回款状态（系统记载）」；旧列名「回款状态」、缺列另记 pay_col，gate 一律黄灯
            'pay': str(g(r, PAY_COL) or '').strip() if PAY_COL in hdr else str(g(r, '回款状态') or '').strip(),
            'pay_col': 'new' if PAY_COL in hdr else ('old' if '回款状态' in hdr else None),
            'status': (str(g(r, '单据状态') or '').strip() if '单据状态' in hdr else
                       {'true': '作废', 'false': '正常'}.get(str(g(r, 'voided') or '').strip().lower(), '')),
            'deleted': str(g(r, 'deleted') or '').strip().lower() == 'true',
            # 2026-09-28 V5 ⑥ 审核（口径审查不合格两处）：「改过」列真实导出里没有，改认隐藏列 editCount、docStatus、diffOpen；缺列记 None（gate 判黄灯）
            # rev 只读备查不判（正常流转也会加一）；editCount 是改单批准才加一
            'rev': (str(g(r, 'rev')).strip() if g(r, 'rev') is not None else '') if 'rev' in hdr else None,
            'edit': (str(g(r, 'editCount')).strip() if g(r, 'editCount') is not None else '') if 'editCount' in hdr else None,
            'diff': str(g(r, 'diffOpen') or '').strip().lower() if 'diffOpen' in hdr else None,
            'fix': (str(g(r, 'fixCount')).strip() if g(r, 'fixCount') is not None else '') if 'fixCount' in hdr else None,
            'doc': str(g(r, 'docStatus') or '').strip() if 'docStatus' in hdr else None,
            # 2026-09-28 V5 ⑥：绿灯判定要的四样。「凭证」可见列是盖章单有/缺，不是付款凭证，不拿来用。
            'channel': str(g(r, '结算方式') or '').strip(),
            'proof': str(g(r, '付款凭证') or g(r, 'payEvidence') or '').strip(),
            'proof_ids': str(g(r, 'payProofIds') or '').strip(),
            'pay_mode': str(g(r, '付款方式') or '').strip(),
            # 2026-10-25：入库绿灯要建龙发货单号。优先隐藏列 sfn，没有就用「提货通知单号」且必须 SFN 开头
            'sfn': (str(g(r, 'sfn') or '').strip() or (str(g(r, '提货通知单号') or '').strip() if str(g(r, '提货通知单号') or '').strip().upper().startswith('SFN') else '')),
        })
    period = str(ws.cell(2, 1).value or '')
    return rows, period

def read_ledger_out():
    """出库表：对齐键用提货单号(本方单号沿用上一行填过的编号)+规格+吨数。"""
    ws = load_workbook(LEDGER)['出库表']
    rows, cur = [], None
    for r in range(2, ws.max_row + 1):
        d = ws.cell(r, cols.O_DATE).value; w = ws.cell(r, cols.O_WEIGHT).value
        if not d or not w: continue
        t = str(ws.cell(r, cols.O_TICKET).value or '').strip()
        if t: cur = t
        rows.append({'code': cur, 'spec': str(ws.cell(r, cols.O_SPEC).value or '').strip(),
                     'weight': float(w), 'price': ws.cell(r, cols.O_SELLPRICE).value,
                     'truck': str(ws.cell(r, cols.O_TRUCK).value or '').strip(),
                     'buyer': str(ws.cell(r, O_BUYER_COL).value or '').strip() if O_BUYER_COL else None,
                     'channel': str(ws.cell(r, O_CHANNEL_COL).value or '').strip() if O_CHANNEL_COL else None,
                     'date': str(d)[:10], 'row': r})
    return rows

def ledger_out_cols():
    """⑪ 客户列、对内/对外列按 cols 取，再核第 1 行表头名；cols 没这一项或表头对不上 → None（客户列报「大表缺客户列，没比」）。"""
    ws = load_workbook(LEDGER, read_only=True)['出库表']
    h = {i + 1: str(v or '') for i, v in enumerate(next(ws.iter_rows(min_row=1, max_row=1, values_only=True)))}
    b = getattr(cols, 'O_BUYER', None); c = getattr(cols, 'O_CHANNEL', None)
    b = b if b and ('购货单位' in h.get(b, '') or '客户' in h.get(b, '')) else None
    c = c if c and '对内' in h.get(c, '') and '对外' in h.get(c, '') else None
    return b, c
O_BUYER_COL = O_CHANNEL_COL = None

def channel_of(x):
    """⑫ 流水表行的对内/对外：看「类型」和「结算方式」（对内保供/对外销售）；判不出返回空，不写死「对外」。"""
    if '对内' in x['mode'] or '对内' in x['channel']: return '对内'
    if '对外' in x['channel'] or '对外' in x['mode']: return '对外'
    return ''

def read_ledger_in():
    """入库表：没有流水表的 RK 单号这一栏，对齐键用 车牌+规格+吨数+日期。"""
    ws = load_workbook(LEDGER)['入库表']
    rows = []
    for r in range(2, ws.max_row + 1):
        d = ws.cell(r, cols.I_DATE).value; w = ws.cell(r, cols.I_WEIGHT).value
        if not d or not w: continue
        rows.append({'spec': str(ws.cell(r, cols.I_SPEC).value or '').strip(),
                     'sfn': str(ws.cell(r, cols.I_TICKET).value or '').strip(),
                     'weight': float(w),
                     'truck': str(ws.cell(r, cols.I_TRUCK).value or '').strip(),
                     'date': str(d)[:10], 'row': r})
    return rows

# 规格归一：两边写法不一样，不归一就报假差异。
# 2026-09-02 实例：盘螺在小程序里写「盘螺Φ6」，在大表库存台账里写「Φ6（盘螺）」，
# 同一批货配不上，脚本报「小程序有、大表没有 70.44 吨」——**大表里其实好好地躺着两行**
# （SFN_FAKE_0001 第 12 行、SFN_FAKE_0002 第 29 行）。我拿建龙发货表核实了「货确实发了」，
# 却没核实「大表是不是已经有了」，直接把假差异当成漏记报给了用户。
# 教训：脚本报出来的差异，落到「大表漏记」这种结论之前，必须回大表按单号再搜一次。
def norm_spec(v):
    s = str(v or '').strip()
    s = (s.replace('Ф', 'Φ').replace('φ', 'Φ').replace('ф', 'Φ')
           .replace('⌀', 'Φ').replace('∅', 'Φ'))
    s = s.replace('x', '×').replace('X', '×').replace('*', '×')
    s = s.replace('（', '(').replace('）', ')')
    cat = ''
    for c in ('盘螺', '高线'):
        if c in s:
            cat = c
            s = s.replace(c, '')
    s = s.replace('(', '').replace(')', '').replace(' ', '').replace('　', '')
    if s.upper().endswith('MM'):
        s = s[:-2]
    return cat + s.upper()


# 2026-09-28 rel-0929：小程序导出的回款列（exportCore flowPayStatus）。系统里的 paid 多是建单时直接置的，不是到账核实，只有「系统记载未付」能走绿灯；
# 写进大表的回款只能是 PAY_LEDGER 里的值（查不到就 KeyError，不会落出别的字）
PAY_COL = '回款状态（系统记载）'
# 2026-10-25 用户令（现在先把该补的数据补上）：「系统记载已付」且没有付款凭证的出库行，行照补（库存要核减），回款一格留空、不填已回款，备注写明回款未填；
# 有付款凭证的仍然黄灯（见 gate）。空串＝不写这一格。
PAY_LEDGER = {'系统记载未付': '未回款', '系统记载已付': ''}
DOC_OK = ('keeper_confirm', 'settle_pending', 'completed')   # 审核 09-28：没确认实发的 keeper_export、wenxi_pending 不算「云端已确认」


def gate(x):
    """2026-09-28 V5 ⑥ 绿灯闸（口径同 S2 副本 gate/pay_of、讨论稿 20260923 :41）：返回不补的理由，空才是绿灯。
    绿灯：对外单、单据状态「正常」、牌号和销售单价都有、editCount==0、fixCount==0、没有未结差异、docStatus 在白名单、回款列（新列名）是「系统记载未付」且没有付款凭证。
    rel-0929：系统记载已付、系统未记载、未知值、未付但有凭证、旧列名「回款状态」、缺列一律黄灯；绿灯行回款只写「未回款」，不猜、不补默认值。"""
    why = []
    # 2026-09-28 V5 ⑧ 审核（讨论稿 20260923 :41「缺付款凭证」黄灯、「不得自动填已回款来凑齐字段」）
    # 2026-09-28 V5 ⑩ 审核收紧：「已回款」一律黄灯——Codex 第五轮 S6（凭证图片不等于到账，写已回款要核实金额和到账日期）、
    #   待用户统一定-20260924 第 2 条（已回款一律不让系统自动写，用户定之前照严的做）、小程序 paid 多是批准建单时直接置的
    has_proof = bool(x['proof'] in ('已有付款凭证', '有', '已上传') or x['proof'].startswith('cloud://') or x['proof_ids'])
    # 2026-09-28 rel-0929：只有新列、值「系统记载未付」、没有付款凭证才可能绿灯；已付、系统未记载、未知值、未付有凭证、旧列名、缺列一律黄灯
    if x.get('pay_col') is None:
        why.append('来源没给回款列')
    elif x['pay_col'] != 'new':
        why.append('旧列名「回款状态」=' + (x['pay'] or '空'))
    elif x['pay'] not in PAY_LEDGER:
        why.append('回款=' + x['pay'] if x['pay'] else '回款列空')
    elif x['proof'] == '没读出来':
        why.append('付款凭证没读出来')
    elif has_proof:
        why.append('系统记载未付但已有付款凭证 · 待财务核对')
    if '对内' in x['mode'] or '对内' in x['channel']:
        why.append('对内单')
    elif '对外' not in x['channel'] and '对外' not in x['mode']:
        why.append('来源没给对内/对外')
    if x['pay_mode'].lower() in ('credit', '先货后款', '赊销'):
        why.append('先货后款')
    if x['status'] != '正常':
        why.append('单据状态=' + x['status'] if x['status'] else '来源没给单据状态')
    # 2026-10-25 用户令（先补数据）：来源没给牌号不再拦——牌号一格留空（不猜 HRB400E），牌号不进任何成本／库存公式；备注写明
    pass
    try:
        if not float(x['price'] or 0) > 0: why.append('没有销售单价')
    except (TypeError, ValueError):
        why.append('没有销售单价')
    # 2026-09-28 V5 ⑥ 审核（讨论稿 :39 第 4 条「没有撤单/改单/差异标记」）：改单只认隐藏列 editCount==0；差异只认 diffOpen==false
    if x['edit'] is None:
        why.append('来源没给改单信息')
    elif x['edit'] not in ('0', '0.0'):
        why.append('小程序改过单')
    if x['diff'] is None:
        why.append('来源没给差异信息')
    elif x['diff'] != 'false':
        why.append('有未结差异' if x['diff'] == 'true' else '差异信息=' + (x['diff'] or '空'))
    # 2026-09-28 V5 ⑨ 审核：运维订正（api actFixOrderRows）不加 editCount，导出另给 fixCount；只认 0
    if x['fix'] is None:
        why.append('来源没给订正信息')
    elif x['fix'] not in ('0', '0.0'):
        why.append('运维订正过' if x['fix'] else '订正信息=空')
    # 单据状态按 state12 白名单（dailyExportMail/state12.js STATES 18-33、ofOrder 42-68）：已确认实发的三个，直发多 purchase_settle；
    # exception、canceled、认不出的、空、缺列都是黄灯
    ok_doc = DOC_OK + (('purchase_settle',) if '直发' in x['mode'] else ())
    if x['doc'] is None:
        why.append('来源没给docStatus')
    elif x['doc'] not in ok_doc:
        why.append('docStatus=' + (x['doc'] or '空'))
    return why


def load_in_fix():
    """2026-10-25：入库吨数订正（04-库存台账/入库吨数订正.json）。导出文件是定时快照，小程序里随后订正的吨数导出里还是旧值；
    只有「导出值等于 from」时才改成 to（导出一旦更新成新值就自动失效），不凭空造数。"""
    import json
    fp = os.path.join(BASE, '04-库存台账', '入库吨数订正.json')
    if not os.path.exists(fp): return {}
    with io.open(fp, encoding='utf-8') as f:
        return json.load(f)

def gate_in(x, pdays, dup_sfn):
    """2026-10-25 入库绿灯：已批准（单据状态正常且 docStatus 白名单）、有建龙发货单号 SFN、规格/吨数/日期/车牌齐、没改过没订正没差异、
    有牌号、那天有指导价（采购价是公式取价）、流水表里该发货单号不重复。返回不补的理由，空才是绿灯；来源没给的列不填。"""
    why = []
    if x['status'] != '正常': why.append('单据状态=' + (x['status'] or '来源没给'))
    if not x['sfn'].upper().startswith('SFN'): why.append('没有建龙发货单号')
    if x['doc'] is None or x['doc'] not in DOC_OK + ('purchase_settle',): why.append('docStatus=' + str(x['doc'] if x['doc'] is not None else '来源没给'))
    for k, nm in (('spec', '规格'), ('date', '日期'), ('truck', '车牌')):
        if not x[k]: why.append('缺' + nm)
    if not float(x['weight'] or 0) > 0: why.append('缺吨数')
    if not x['grade']: why.append('来源没给牌号')
    if x['edit'] not in ('0', '0.0'): why.append('小程序改过单')
    if x['diff'] != 'false': why.append('有未结差异或来源没给')
    if x['fix'] not in ('0', '0.0'): why.append('运维订正过或来源没给')
    if not has_price(x, pdays): why.append('缺指导价')
    if dup_sfn.get(x['sfn'], 0) > 1: why.append('流水表里发货单号重复')
    return why

def key_out(x): return (x['code'], norm_spec(x['spec']), round(float(x['weight']), 3))
def key_in(x): return (x['truck'], norm_spec(x['spec']), round(float(x['weight']), 3), x['date'])

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--apply', action='store_true')
    ap.add_argument('--flow', default=None)
    ap.add_argument('--price', default=None)
    ap.add_argument('--ledger', default=None)
    a = ap.parse_args()
    global LEDGER
    if a.ledger: LEDGER = os.path.abspath(a.ledger)
    flow_path = a.flow or newest_flow()
    if not flow_path: raise SystemExit('03-导出对账表 里没有流水表')
    fl, period = read_flow(flow_path)
    # 2026-09-28 V5 方案 A：小程序里已删的行（隐藏列 deleted=true）不是漏记，永远不补
    fl_del = [x for x in fl if x.get('deleted')]
    fl = [x for x in fl if not x.get('deleted')]
    price_path = a.price or newest_price()
    pdays = price_days(price_path)
    # ★ 2026-09-20（业务负责人本人在场确认后改）：追加式订正。
    # 小程序从这天起支持「不改原记录，另记一笔把它抵掉」——那一笔的吨数是负数。
    # 不特判的话，这个脚本会把它当成「大表漏记」，--apply 时补成一行
    # 「正常出库 / 已回款」（:258 硬写），**人看不出它是一笔订正**：
    # 合计层面数学是对的，账面上却多一行看起来正常的负数出库，半年后翻账没人能解释。
    # 所以：负吨数的行单列一节，既不报漏记、也不进第二道配对、--apply 永远不碰。
    fl_corr = [x for x in fl if float(x.get('weight') or 0) < 0]
    fl_out = [x for x in fl if x['mode'] != '入库' and float(x.get('weight') or 0) >= 0]
    fl_in = [x for x in fl if x['mode'] == '入库' and float(x.get('weight') or 0) >= 0]

    in_fix = load_in_fix(); in_fixed = []
    for x in fl_in:
        f = in_fix.get(x['sfn'])
        if f and abs(float(x['weight']) - float(f['from'])) < 0.0005:
            in_fixed.append((x['sfn'], x['weight'], float(f['to']), f.get('why', '')))
            x['weight'] = float(f['to'])

    global O_BUYER_COL, O_CHANNEL_COL
    O_BUYER_COL, O_CHANNEL_COL = ledger_out_cols()
    lg = read_ledger_out()
    lg_in = read_ledger_in()
    print('流水表：%s' % os.path.basename(flow_path))
    print('        %s' % period)
    print('大表出库表：%d 行 %.3f 吨' % (len(lg), sum(x['weight'] for x in lg)))
    print('大表入库表：%d 行 %.3f 吨\n' % (len(lg_in), sum(x['weight'] for x in lg_in)))

    # 流水表只导了一段区间，大表是全量：只在这段区间里比，否则区间外的全被误报成"小程序缺"
    days = sorted(set(x['date'] for x in fl if x['date']))
    lo, hi = (days[0], days[-1]) if days else ('', '')
    print('比对区间：%s ~ %s（流水表覆盖到哪就比到哪，区间外的大表行不参与）\n' % (lo, hi))

    lgk = {key_out(x): x for x in lg}
    only_flow = [x for x in fl_out if key_out(x) not in lgk]
    ws_l = load_workbook(LEDGER)['出库表']
    lg_in_range = [x for x in lg if lo <= str(ws_l.cell(x['row'], cols.O_DATE).value or '')[:10] <= hi]
    flk = {key_out(x) for x in fl_out}
    only_ledger = [x for x in lg_in_range if key_out(x) not in flk]

    # 2026-09-18 第二道配对（用户拍板：小程序里改过的单，大表要提醒、绝不能当漏记再补一行）：
    # 小程序上线了改单审批，吨数从 30 改成 28 之后，(单号,规格,30) 在大表还在、(单号,规格,28) 大表没有——
    # 原来会被当成"漏记"补录进去，同一张提货单在大表出现两行，库存台账多扣一车。
    # 所以：第一道键没配上的，再按 提货单号+规格 配一次；配上了就是「小程序已改」，只报不改不补。
    # 同一单同一规格多行（两车同规格）按顺序一一对应，多出来的仍走原来的漏记/多行口径。
    changed = []
    by_cs_ledger = {}
    for x in only_ledger:
        by_cs_ledger.setdefault((x['code'], norm_spec(x['spec'])), []).append(x)
    still_only_flow = []
    for x in only_flow:
        cand = by_cs_ledger.get((x['code'], norm_spec(x['spec'])))
        if cand:
            m = cand.pop(0)
            changed.append((x, m))
        else:
            still_only_flow.append(x)
    only_flow = still_only_flow
    matched_ledger_rows = {m['row'] for _, m in changed}
    only_ledger = [x for x in only_ledger if x['row'] not in matched_ledger_rows]

    # 2026-09-28 V5 方案 A：缺指导价的日子，那天的出库漏记行不补（补进去会按上一期价算成本，事后补价也不纠正）
    no_price = [x for x in only_flow if not has_price(x, pdays)]
    only_flow = [x for x in only_flow if has_price(x, pdays)]
    # 2026-09-28 V5 ⑥：只写绿灯；黄灯（缺回款/牌号/单价、有付款凭证、非正常、改过、流水表同键两行）只报不写
    from collections import Counter
    dup = Counter(key_out(x) for x in fl_out)
    yellow = []
    for x in only_flow:
        why = gate(x) + (['流水表同单同规格同吨出现 %d 行' % dup[key_out(x)]] if dup[key_out(x)] > 1 else [])
        if why: yellow.append((x, why))
    ykeys = {id(x) for x, _ in yellow}
    only_flow = [x for x in only_flow if id(x) not in ykeys]

    lgk_in = {key_in(x) for x in lg_in}
    lg_sfn = {(r_['sfn'], r_['truck'], norm_spec(r_['spec'])) for r_ in lg_in if r_['sfn']}
    only_flow_in = [x for x in fl_in if key_in(x) not in lgk_in
                    and not (x['sfn'] and (x['sfn'], x['truck'], norm_spec(x['spec'])) in lg_sfn)]
    from collections import Counter as _C
    dup_sfn = _C(x['sfn'] for x in fl_in if x['sfn'])
    in_yellow = [(x, gate_in(x, pdays, dup_sfn)) for x in only_flow_in]
    in_green = [x for x, w in in_yellow if not w]
    in_yellow = [(x, w) for x, w in in_yellow if w]
    for sf, a_, b_, why_ in in_fixed:
        print('入库吨数订正：%s %.3f → %.3f（%s）' % (sf, a_, b_, why_))

    if fl_corr:
        print('【订正笔】%d 行 —— 小程序里「不改原单、另记一笔」的订正，**不是漏记**' % len(fl_corr))
        for x in fl_corr:
            # 来历优先看「改过」列（小程序写的「订正 原单号」），没有那一列就退回备注
            src = x.get('edited') or x.get('note') or '（来历不明，去小程序上核）'
            print('   %s %-18s %-14s %10.3f 吨  %s' % (x['date'], x['code'], x['spec'], x['weight'], src))
        print('   ——这几行不参与漏记比对、也不会被 --apply 补进大表；')
        print('     要对账请把它和它订正的那张原单放在一起看（合计层面它们自然抵掉）。\n')

    print('指导价：%s（%d 天有价）\n' % (os.path.basename(price_path) if price_path else '没有指导价导出表', len({d for d, _, _ in pdays})))
    if fl_del:
        print('【小程序已删的行】%d 行 —— 不是漏记，永远不补' % len(fl_del))
        for x in fl_del:
            print('   %s %-18s %-14s %10.3f 吨' % (x['date'], x['code'], x['spec'], x['weight']))
        print()
    if no_price:
        print('✗【出库：漏记但当天缺指导价，不补】%d 行 —— 先补上那天的指导价再跑' % len(no_price))
        for x in no_price:
            print('   %s %s %-14s %8.3f 吨' % (x['date'], x['code'], x['spec'], x['weight']))
        print()
    if yellow:
        print('⚠【黄灯：漏记但不自动补，只报】%d 行 —— 人工核过再补' % len(yellow))
        for x, why in yellow:
            print('   %s %s %-14s %8.3f 吨  %s' % (x['date'], x['code'], x['spec'], x['weight'], '；'.join(why)))
        print()
    if only_flow:
        print('【出库：小程序有、大表没有】%d 行 —— 这就是漏记（绿灯，--apply 会补）' % len(only_flow))
        for x in only_flow:
            print('   %s %s %-14s %8.3f 吨  %s  %s' % (x['date'], x['code'], x['spec'], x['weight'], x['truck'], x['buyer'][:16]))
    else:
        print('【出库：小程序有、大表没有】无')
    print()
    if changed:
        print('【出库：小程序已改、大表待人工改】%d 行 —— 只报，不补录、不改数（拿盖章单核过再动表）' % len(changed))
        for x, m in changed:
            fp = float(x['price'] or 0); lp = float(m['price'] or 0)
            parts = []
            if abs(float(x['weight']) - float(m['weight'])) > 0.0005:
                parts.append('吨数 %.3f→%.3f' % (float(m['weight']), float(x['weight'])))
            if fp and lp and abs(fp - lp) > 0.005:
                parts.append('单价 %.2f→%.2f' % (lp, fp))
            if x['truck'] and m['truck'] and x['truck'] != m['truck']:
                parts.append('车牌 %s→%s' % (m['truck'], x['truck']))
            print('   行%-3d %s %-14s 小程序已改：%s（大表→小程序）' % (m['row'], x['code'], x['spec'], '，'.join(parts) or '键不同但数值相同，请人工看'))
    else:
        print('【出库：小程序已改、大表待人工改】无')
    print()
    if only_ledger:
        print('【出库：大表有、小程序没有】%d 行 —— 只报不删，人工看' % len(only_ledger))
        for x in only_ledger:
            print('   行%-3d %s %-14s %8.3f 吨' % (x['row'], x['code'], x['spec'], x['weight']))
    else:
        print('【出库：大表有、小程序没有】无')
    print()
    if only_flow_in:
        print('【入库：小程序有、大表没有】%d 行 —— 绿灯 %d 行（--apply 会补）、黄灯 %d 行（只报）' % (len(only_flow_in), len(in_green), len(in_yellow)))
        for x in only_flow_in:
            w_ = dict((id(a_), b_) for a_, b_ in in_yellow).get(id(x))
            print('   %s %s %-14s %8.3f 吨  %s  %s  %s' % (x['date'], x['code'], x['spec'], x['weight'], x['truck'], x['sfn'], ('黄灯：' + '；'.join(w_)) if w_ else '绿灯'))
    else:
        print('【入库：小程序有、大表没有】无')
    print()
    diff = []
    for x in fl_out:
        m = lgk.get(key_out(x))
        if not m: continue
        fp = float(x['price'] or 0); lp = float(m['price'] or 0)
        if fp and lp and abs(fp - lp) > 0.005:
            diff.append((x, m, fp, lp))
    if diff:
        print('【两边都有但单价不一致】%d 行 —— 只报不改，以盖章单和定价单为准' % len(diff))
        for x, m, fp, lp in diff:
            print('   %s %-14s 小程序 %.2f / 大表 %.2f' % (x['code'], x['spec'], fp, lp))
    else:
        print('【单价不一致】无')
    # 2026-09-28 V5 ⑪ 审核：两边都有（key_out 配上）的行再比业务日期、客户名——applyPlanChange 改 party/date 不动吨数，
    # 已入表的行只比单价会当成没变。不一致只报不改。客户列取不到就明说没比，不静默跳过。
    # 对内/对外：大表有「对内/对外」列才比（流水表「结算方式」写对内保供/对外销售）；运费：大表出库表、流水表可见列都没有，不比。
    print()
    if not O_BUYER_COL:
        print('【两边都有但日期/客户不一致】大表缺客户列，没比客户（只比了日期）')
    if not O_CHANNEL_COL:
        print('【两边都有但日期/客户不一致】大表缺对内/对外列，没比对内/对外')
    nb = lambda s: ''.join(str(s or '').split())
    ch_of = channel_of
    dc = []
    for x in fl_out:
        m = lgk.get(key_out(x))
        if not m: continue
        parts = []
        if x['date'] != m['date']:
            parts.append('日期 %s→%s' % (m['date'] or '空', x['date'] or '空'))
        if O_BUYER_COL and nb(x['buyer']) != nb(m['buyer']):
            parts.append('客户 %s→%s' % (m['buyer'] or '空', x['buyer'] or '空'))
        if O_CHANNEL_COL and ch_of(x) and m['channel'] and ch_of(x) != m['channel']:
            parts.append('对内/对外 %s→%s' % (m['channel'], ch_of(x)))
        if parts: dc.append((x, m, parts))
    if dc:
        print('【两边都有但日期/客户不一致】%d 行 —— 只报不改，以盖章单为准（大表→小程序）' % len(dc))
        for x, m, parts in dc:
            print('   行%-3d %s %-14s %s' % (m['row'], x['code'], x['spec'], '，'.join(parts)))
    else:
        print('【日期/客户不一致】无')

    if not a.apply:
        print('\n（只比对，没动表。要补录出库／入库绿灯行加 --apply）')
        return 1 if (only_flow or only_ledger or diff or dc or not O_BUYER_COL or not O_CHANNEL_COL or only_flow_in or changed or no_price or yellow) else 0

    if in_yellow:
        print('\n入库黄灯 %d 行不自动补，需人工核。' % len(in_yellow))

    if changed:
        print('\n有 %d 行是小程序里改过的单，脚本不动大表，请人工按盖章单改。' % len(changed))
    if not only_flow and not in_green:
        print('\n出库、入库都没有要补的行。')
        return 4 if (no_price or yellow or in_yellow) else 0
    # 2026-09-28 rel-0929：写表前再核一遍——要补的每行回款都得在 PAY_LEDGER 里，否则一行不写、不备份
    bad_pay = [x['code'] for x in only_flow if x.get('pay_col') != 'new' or x['pay'] not in PAY_LEDGER]
    if bad_pay:
        raise SystemExit('回款不是「系统记载未付」却到了写表这一步，一行不写：%s' % '、'.join(bad_pay))
    bak = os.path.join(BASE, '99-临时', '%s-备份-%s-同步补录前.xlsx'
                       % (os.path.splitext(os.path.basename(LEDGER))[0], datetime.datetime.now().strftime('%Y%m%d-%H%M%S')))
    shutil.copy(LEDGER, bak)
    print('\n备份 → %s' % os.path.basename(bak))
    wb = load_workbook(LEDGER); ws = wb['出库表']
    r = 2
    while ws.cell(r, cols.O_DATE).value: r += 1
    seen = set()
    for x in only_flow:
        tk = x['code'] if x['code'] not in seen else ''
        seen.add(x['code'])
        ws.cell(r, cols.O_TICKET, tk); ws.cell(r, cols.O_DATE, x['date'])
        ws.cell(r, cols.O_MODE, '直发' if '直发' in x['mode'] else '出库')
        if channel_of(x): ws.cell(r, cols.O_CHANNEL, channel_of(x))   # ⑫ 和 gate、比对同一判法；判不出的行 gate 已判黄，到不了这里，也不写死「对外」
        ws.cell(r, cols.O_TRUCK, x['truck']); ws.cell(r, cols.O_BUYER, x['buyer'])
        ws.cell(r, cols.O_SPEC, to_ledger_spec(x['spec']))   # 2026-10-25：盘螺按大表写法「Φ10（盘螺）」落表
        if x['grade']: ws.cell(r, cols.O_GRADE, x['grade'])   # 2026-09-28 V5 方案 A：原来写死 HRB400E；⑥ 起只有绿灯行能到这里，牌号一定有
        if x['pieces']: ws.cell(r, cols.O_PIECES, x['pieces'])
        ws.cell(r, cols.O_WEIGHT, x['weight'])
        if x['price'] and float(x['price']) > 0: ws.cell(r, cols.O_SELLPRICE, float(x['price']))
        ws.cell(r, cols.O_SETTLE, '已结算' if '已结算' in x['settle'] else '未结算')
        # 2026-09-28 V5 方案 A：原来写死「已回款」「正常」，没回款的单也落成已回款。改取流水表原值，取不到留空（上面已列进差异）
        if PAY_LEDGER[x['pay']]: ws.cell(r, cols.O_PAY, PAY_LEDGER[x['pay']])   # 空串＝系统记载已付且无付款凭证：回款一格留空，不填已回款
        ws.cell(r, cols.O_STATUS, x['status'])   # rel-0929：回款只可能写「未回款」（PAY_LEDGER 唯一的值）；状态只会是「正常」
        ws.cell(r, cols.O_REMARK, ('由小程序流水表同步补录 %s。%s'
                                   % (datetime.date.today().isoformat(), x['note'])
                                   + ('回款未填：系统记载已付，无付款凭证。' if not PAY_LEDGER[x['pay']] else '')
                                   + ('' if x['grade'] else '来源未给牌号，牌号留空。'))[:400])
        cols.out_formulas(ws, r)
        print('   补 行%-3d %s %-14s %8.3f 吨' % (r, x['code'], x['spec'], x['weight']))
        r += 1
    # 2026-10-25 入库绿灯行：列照入库表表头；来源没有的列（合同项次）不填；采购单价/金额/小票/辅助列走公式
    wi = wb['入库表']
    ri = 2
    while wi.cell(ri, cols.I_DATE).value: ri += 1
    for x in in_green:
        wi.cell(ri, cols.I_TICKET, x['sfn']); wi.cell(ri, cols.I_DATE, x['date']); wi.cell(ri, cols.I_TRUCK, x['truck'])
        wi.cell(ri, cols.I_SUPPLIER, x['buyer'] or '山西建龙实业有限公司')
        wi.cell(ri, cols.I_SPEC, to_ledger_spec(x['spec'])); wi.cell(ri, cols.I_GRADE, x['grade'])
        if x['pieces']: wi.cell(ri, cols.I_PIECES, x['pieces'])
        wi.cell(ri, cols.I_WEIGHT, float(x['weight']))
        wi.cell(ri, cols.I_SETTLE, '已结算' if '已结算' in x['settle'] else '未结算'); wi.cell(ri, cols.I_STATUS, x['status'])
        wi.cell(ri, cols.I_REMARK, ('由小程序流水表同步补录 %s。%s' % (datetime.date.today().isoformat(), x['note']))[:400])
        wi.cell(ri, cols.I_INVOICE, '未开票')
        cols.in_formulas(wi, ri)
        print('   补入库 行%-3d %s %-14s %8.3f 吨  %s' % (ri, x['sfn'], to_ledger_spec(x['spec']), float(x['weight']), x['truck']))
        ri += 1
    wb.save(LEDGER)
    print('\n补录 出库 %d 行、入库 %d 行。用 Excel 打开会自动重算（表设了 fullCalcOnLoad）。' % (len(only_flow), len(in_green)))
    print('补完记得跑 recon_daily.py 复核一遍。')
    if no_price or yellow or in_yellow:
        print('✗ 还有 %d 行没补（出库缺指导价 %d、出库黄灯 %d、入库黄灯 %d），退出码 4。' % (len(no_price) + len(yellow) + len(in_yellow), len(no_price), len(yellow), len(in_yellow)))
    return 4 if (no_price or yellow or in_yellow) else 0

if __name__ == '__main__':
    sys.exit(main())
