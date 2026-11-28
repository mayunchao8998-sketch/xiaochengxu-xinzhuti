#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""小程序进出的每一张表 ↔ 大表，逐张核对。

    python3 recon_tables.py              # 核全部
    python3 recon_tables.py pickup       # 只核提货申请单
    python3 recon_tables.py --list       # 看有哪些能核

零参数能跑。自己找大表、自己找归档里的凭证。

为什么单独一个脚本（2026-08-30 用户定）：
  「小程序每一个导出的表，必须和大表核对无误。每导进的一个表，必须和大表核对无误。
   大表是退路，是所有数据的基地。」
  recon_daily.py 核的是「流水表这一张」和「归档凭证的日期/单号/车牌」这几个外部锚点，
  管不到别的十六张表。这个脚本补那十六张。

为什么是配置表不是十七个脚本：
  十七个脚本就是十七份会各自跑偏的算法。这里把「哪张表 ↔ 大表哪几列」抽象成 TABLES 里的
  一行配置：认哪些文件、按什么键对上、比哪几项。加一张表就加一行。

对单键一律用**单据编号**（SJTH-YYYYMM-NNN）：
  车牌会看错（2026-08-30 就把「晋M06865D」读成过「晋M68650」）、日期会跨天、
  客户名会有简称，只有编号是印在纸上、两边都存的。

退出码 0 = 全对得上；1 = 有对不上的，逐条查明；2 = 跑不起来。
"""
import sys, os, re, glob, datetime, argparse

try:
    import openpyxl
except ImportError:
    sys.exit('需要 openpyxl：pip3 install openpyxl --break-system-packages')

HOME = os.path.expanduser('~')


def guess_archive():
    """找「厂边库」根目录。脚本自己就躺在 厂边库/04-库存台账/ 下，自身位置最靠谱。"""
    here = os.path.dirname(os.path.abspath(__file__))
    cands = [os.path.dirname(here)]
    cands += [os.path.join(HOME, *p) for p in [
        ('Desktop', '厂边库'), ('mnt', 'Desktop', '厂边库')]]
    for c in cands:
        if os.path.isdir(os.path.join(c, '04-库存台账')):
            return c
    return cands[0]


ARCHIVE = guess_archive()
CODE_RE = re.compile(r'SJTH[-\s]?\d{6}[-\s]?\d{3}', re.I)
PLATE_RE = re.compile(r'[一-龥][A-Z][A-Z0-9]{4,6}')


def norm_code(s):
    """单号归一：SJTH 202608 002 / sjth-202608-002 → SJTH-202608-002"""
    m = CODE_RE.search(str(s or ''))
    if not m:
        return ''
    d = re.sub(r'\D', '', m.group(0))
    return 'SJTH-' + d[:6] + '-' + d[6:9] if len(d) >= 9 else ''


def norm_spec(s):
    """规格归一。纸上印 Φ32*12000，大表存 Φ32×12000，西里尔 Ф 也要认。
    不归一的话每一行都报差异，报告就没人看了。"""
    t = str(s or '')
    t = t.replace('Ф', 'Φ').replace('φ', 'Φ')
    t = re.sub(r'[*xX×╳]', '×', t)
    return re.sub(r'\s', '', t)


def num(v):
    if v is None:
        return None
    try:
        return float(str(v).replace(',', '').strip())
    except Exception:
        return None


def plates(*vals):
    out = set()
    for v in vals:
        for m in PLATE_RE.finditer(str(v or '').replace(' ', '')):
            out.add(m.group(0))
    return out


def find_ledger():
    """总表。名字只写「山晋」——名字是原则问题（2026-08-28 用户定）。"""
    d = os.path.join(ARCHIVE, '04-库存台账')
    hit = sorted(glob.glob(os.path.join(d, '山晋*出入库总表*.xlsx')))
    hit = [f for f in hit if not os.path.basename(f).startswith('~$')]
    return hit[0] if hit else None



def short_party(s):
    """客户名归一成一个能做包含匹配的短词。

    同一个客户在三处写法不同：文件名里是简称（超跃）、定价单上是全称
    （山西超跃钢铁有限公司）、大表里也是全称。去掉省市前缀和公司后缀，
    剩下的字号就是三处都有的那一截。
    """
    t = str(s or '')
    t = re.sub(r'\.(xlsx|xls|jpg|jpeg|png|txt|pdf)$', '', t, flags=re.I)
    m = re.match(r'^[^-]+-([^-\d]+)-', t)          # 文件名：我方定价单-超跃-20260830
    if m:
        t = m.group(1)
    t = re.sub(r'^(山西|陕西|河南|河北|北京|上海|西安|太原|运城|海南)', '', t)
    t = re.sub(r'(供应链管理|钢铁|实业|贸易|国际贸易|集团)?(股份)?(有限公司|公司)$', '', t)
    t = t.strip()
    return t[:4] if len(t) > 4 else t


# ── 大表侧：入库表按建龙发货通知单号归集 ────────────────────────────
def read_ledger_in(ws):
    """入库表按 SFN 归集。一车一行，SFN 是建龙那头的唯一键，比日期车牌都硬。"""
    col = {}
    for c in range(1, ws.max_column + 1):
        k = str(ws.cell(1, c).value or '').replace('\n', '').strip()
        if k:
            col[k] = c
    need = ['建龙发货单号', '日期', '车牌', '规格', '件数', '理论重量(吨)']
    miss = [k for k in need if k not in col]
    if miss:
        return None, '入库表缺列：' + '、'.join(miss)
    def g(r, k):
        return ws.cell(r, col[k]).value if k in col else None
    rows = {}
    for r in range(2, ws.max_row + 1):
        sfn = str(g(r, '建龙发货单号') or '').strip().upper()
        w = num(g(r, '理论重量(吨)'))
        if not sfn or w is None:
            continue
        rows[sfn] = {
            'sfn': sfn, 'row': r,
            'date': str(g(r, '日期') or '')[:10],
            'truck': str(g(r, '车牌') or '').strip(),
            'spec': norm_spec(g(r, '规格')),
            'pieces': num(g(r, '件数')),
            'weight': w,
            'price': num(g(r, '采购单价(元/吨)')),
            'settle': str(g(r, '结算状态') or '').strip(),
            'invoiced': str(g(r, '开票状态') or '').strip(),
            'state': str(g(r, '单据状态') or '').strip(),
        }
    return rows, ''


def read_sheet_dates(wb, sheet, colname):
    """把某个 sheet 的日期列读成集合。指导价、每日报价都用它。

    表头不一定在第 1 行——「每日报价」上面压着标题和一行说明，表头在第 4 行。
    写死第 1 行会一天都读不到，然后把 19 天原件全报成「没登进表」。
    """
    if sheet not in wb.sheetnames:
        return set()
    ws = wb[sheet]
    col = hdr = 0
    for r in range(1, min(ws.max_row, 10) + 1):
        for c in range(1, ws.max_column + 1):
            if str(ws.cell(r, c).value or '').strip() == colname:
                col, hdr = c, r
                break
        if col:
            break
    if not col:
        return set()
    out = set()
    for r in range(hdr + 1, ws.max_row + 1):
        v = ws.cell(r, col).value
        if v is None or str(v).strip() == '':
            continue
        s = str(v)[:10] if not hasattr(v, 'strftime') else v.strftime('%Y-%m-%d')
        if re.match(r'^\d{4}-\d{2}-\d{2}$', s):
            out.add(s)
    return out


# ── 建龙那一头：发货表 / 结算单 / 发票 ───────────────────────────────
def parse_shipment(path):
    """建龙《产品销售综合报表》发货明细。表头在第 4 行，客户名在第 5 行起。

    这是**入库的源头**：它错了，采购成本、库存结存、预付额度一起错。
    """
    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb[wb.sheetnames[0]]
    hdr = 0
    for r in range(1, min(ws.max_row, 10) + 1):
        line = ' '.join(str(ws.cell(r, c).value or '') for c in range(1, ws.max_column + 1))
        if '发货通知单号' in line and '结算重量' in line:
            hdr = r
            break
    if not hdr:
        return None, '认不出表头（找不到「发货通知单号」那一行）'
    col = {str(ws.cell(hdr, c).value or '').replace('\n', '').strip(): c
           for c in range(1, ws.max_column + 1)}
    for k in ['发货通知单号', '规格', '结算重量']:
        if k not in col:
            return None, '缺列 ' + k
    rows = []
    for r in range(hdr + 1, ws.max_row + 1):
        first = str(ws.cell(r, 1).value or '').strip()
        if first.startswith(('总合计', '合计', '小计')):
            break
        sfn = str(ws.cell(r, col['发货通知单号']).value or '').strip().upper()
        w = num(ws.cell(r, col['结算重量']).value)
        if not sfn or w is None:
            continue
        cat = str(ws.cell(r, col['产品分类']).value or '').strip() if col.get('产品分类') else ''
        rows.append({
            'sfn': sfn, 'weight': w,
            # 大表把品类写进规格里（Φ6（盘螺）），发货表把它放在「产品分类」单独一列。
            # 不拼回去，盘螺和高线每一车都会报「规格对不上」。
            'spec': norm_spec(ws.cell(r, col['规格']).value)
                    + ('（%s）' % cat if cat in ('盘螺', '高线') else ''),
            'truck': str(ws.cell(r, col.get('车号', 0)).value or '').strip() if col.get('车号') else '',
            'pieces': num(ws.cell(r, col.get('件数', 0)).value) if col.get('件数') else None,
            'date': str(ws.cell(r, col.get('出货日期', 0)).value or '')[:10] if col.get('出货日期') else '',
        })
    return {'code': '', 'rows': rows}, ''


def parse_millsettle(path):
    """建龙（建投物贸）采购结算确认单。多 sheet，只认「山晋国际」那一个——
    别的 sheet 是别家的货，混进来会把不属于我们的车当成漏记。"""
    wb = openpyxl.load_workbook(path, data_only=True)
    name = next((s for s in wb.sheetnames if '山晋' in s), None)
    if not name:
        return None, '没有「山晋国际」这个 sheet（别家的结算单？）'
    ws = wb[name]
    hdr = 0
    for r in range(1, min(ws.max_row, 12) + 1):
        line = ' '.join(str(ws.cell(r, c).value or '') for c in range(1, ws.max_column + 1))
        if '发货通知单号' in line and '规格' in line:
            hdr = r
            break
    if not hdr:
        return None, '认不出表头'
    col = {}
    for c in range(1, ws.max_column + 1):
        k = str(ws.cell(hdr, c).value or '').replace('\n', '').strip()
        if k and k not in col:
            col[k] = c
    # 「标准单价（元）」下面还压着「含税/不含税」两个子表头，含税那列就是表头列本身
    kp = next((k for k in col if '标准单价' in k), None)
    ka = next((k for k in col if k.startswith('金额')), None)
    if '发货通知单号' not in col or '数量' not in col:
        return None, '缺发货通知单号或数量列'
    rows = []
    for r in range(hdr + 2, ws.max_row + 1):
        sfn = str(ws.cell(r, col['发货通知单号']).value or '').strip().upper()
        q = num(ws.cell(r, col['数量']).value)
        if not sfn or q is None:
            continue
        rows.append({
            'sfn': sfn, 'weight': q,
            'spec': norm_spec(ws.cell(r, col.get('规格', 0)).value) if col.get('规格') else '',
            'price': num(ws.cell(r, col[kp]).value) if kp else None,
            'amount': num(ws.cell(r, col[ka]).value) if ka else None,
        })
    return {'code': '', 'rows': rows}, ''


def parse_invoice(path):
    """建投物贸「开票数据」xlsx。一张票一行，中间夹空行。
    核的是整票的价税合计，跟结算单那一期的含税合计对。"""
    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb[wb.sheetnames[0]]
    col = {str(ws.cell(1, c).value or '').strip(): c for c in range(1, ws.max_column + 1)}
    for k in ['价税合计', '金额合计', '税额合计']:
        if k not in col:
            return None, '缺列 ' + k
    rows = []
    for r in range(2, ws.max_row + 1):
        g = num(ws.cell(r, col['价税合计']).value)
        if g is None:
            continue
        rows.append({
            'no': str(ws.cell(r, col.get('发票号码', 0)).value or '').strip() if col.get('发票号码') else '',
            'net': num(ws.cell(r, col['金额合计']).value),
            'tax': num(ws.cell(r, col['税额合计']).value),
            'gross': g,
            'buyer': str(ws.cell(r, col.get('购买方名称', 0)).value or '') if col.get('购买方名称') else '',
        })
    return {'code': '', 'rows': rows}, ''


# ── 客户那一头：提货计划单 / 我方定价单 / 出货审批通知 ────────────────
def parse_plan(path):
    """客户《物资需用周计划表-钢材》。第 2 行中文表头、第 3 行英文字段名，数据从第 4 行起。
    末尾有一行只填合计吨数、别的列全空——那是合计行，不是货。"""
    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb[wb.sheetnames[0]]
    hdr = 0
    for r in range(1, min(ws.max_row, 8) + 1):
        line = ' '.join(str(ws.cell(r, c).value or '') for c in range(1, ws.max_column + 1))
        if '规格' in line and '数量' in line:
            hdr = r
            break
    if not hdr:
        return None, '认不出表头'
    col = {str(ws.cell(hdr, c).value or '').replace('\n', '').strip(): c
           for c in range(1, ws.max_column + 1)}
    if '规格' not in col or '数量' not in col:
        return None, '缺规格或数量列'
    rows, party, total = [], '', None
    for r in range(hdr + 1, ws.max_row + 1):
        spec = norm_spec(ws.cell(r, col['规格']).value)
        w = num(ws.cell(r, col['数量']).value)
        if w is None:
            continue
        if not spec:                      # 规格空、只有数量 = 合计行
            total = w
            continue
        if str(ws.cell(r, col['规格']).value or '').strip() in ('spec', '规格'):
            continue
        # 计划单的规格只写直径（Φ28），定尺在「米数」列（12）。
        # 不拼成 Φ28×12000，跟大表一行都对不上。
        mi = num(ws.cell(r, col['米数']).value) if col.get('米数') else None
        if mi and not re.search(r'×', spec):
            spec = '%s×%d' % (spec, int(mi * 1000))
        rows.append({'spec': spec, 'weight': w})
        if not party and col.get('分公司名称'):
            party = ' '.join(str(ws.cell(r, col['分公司名称']).value or '').split())
    return {'code': '', 'party': party, 'rows': rows, 'total': total}, ''


def parse_quote(path):
    """我方定价单。乙方＝客户；表头「品名/材质/规格/含税单价」。
    规格印的是 Φ12*9m（米），大表存 Φ12×9000（毫米），要换算过去才比得了。"""
    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb[wb.sheetnames[0]]
    party, hdr = '', 0
    for r in range(1, min(ws.max_row, 10) + 1):
        line = ' '.join(str(ws.cell(r, c).value or '') for c in range(1, ws.max_column + 1))
        # 2026-09-19 审核修：定价单抬头有两种写法——老的「甲方/乙方」、新的「供货方/采购方」
        # （2026-09-06 超跃那张就是后者）。只认「乙方」的话新格式认不出客户，
        # 退回按文件名猜，客户名一变就对不上。两种都认。
        for kw in ('乙方', '采购方'):
            if kw + '：' in line and not party:
                party = line.split(kw + '：')[-1].strip()
                break
        if '规格' in line and '单价' in line:
            hdr = r
            break
    if not hdr:
        return None, '认不出表头'
    col = {str(ws.cell(hdr, c).value or '').replace('\n', '').strip(): c
           for c in range(1, ws.max_column + 1)}
    kspec = next((k for k in col if '规格' in k), None)
    kp = next((k for k in col if '单价' in k), None)
    if not (kspec and kp):
        return None, '缺规格或单价列'
    rows = []
    for r in range(hdr + 1, ws.max_row + 1):
        raw = str(ws.cell(r, col[kspec]).value or '').strip()
        p = num(ws.cell(r, col[kp]).value)
        if not raw or p is None:
            continue
        rows.append({'spec': spec_from_meter(raw), 'raw': raw, 'price': p})
    return {'code': '', 'party': party, 'rows': rows}, ''


def quote_date(name):
    """从文件名里取定价单的日期：我方定价单-超跃-20260830.xlsx → 2026-08-30。
    定价单没有单号，日期就是它的生效日，拿来圈它管哪一段的货。"""
    m = re.search(r'(20\d{6})', str(name))
    return '%s-%s-%s' % (m.group(1)[:4], m.group(1)[4:6], m.group(1)[6:]) if m else ''


def quote_dates_of(files, key):
    """同一个客户所有定价单的日期。用来找「下一张」，好圈出当前这张的生效区间。"""
    out = []
    for f in files:
        b = os.path.basename(f)
        if key and key in short_party(b):
            d = quote_date(b)
            if d:
                out.append(d)
    return out


def later_quote_by_spec(parse, files, key, d0):
    """同一个客户里，比 d0 更晚的定价单各自改了哪些规格、哪天改的。
    某规格只有被更晚的定价单重新定过，本张对它才失效——不能整张一刀切：
    9/10 那张只定了 Φ32/Φ28，Φ12 仍归 8/30 那张管（2026-09-19 审核定）。"""
    out = {}
    for f in files:
        b = os.path.basename(f)
        d = quote_date(b)
        if not d or d <= d0:
            continue
        try:
            rr, ee = parse(f)
        except Exception:
            continue
        if ee or not rr:
            continue
        if key and key not in short_party(rr.get('party') or b):
            continue
        for x in rr['rows']:
            if x['spec'] not in out or d < out[x['spec']]:
                out[x['spec']] = d
    return out


def closed_by_note(notes):
    """这张单的凭证是不是走了别的路、已经闭环？只认大表备注里**写明**的两类，
    不猜、不放宽——没写明的照旧报缺凭证。
      · 盖章件未留存 + 已与库管表/系统外凭证核对（业务负责人 2026-09-10 定：照片不补）
      · 凭证是盖章提货申请单（不是出库单）
    返回 (是否已闭, 依据原文的一句话)。"""
    blob = ' '.join(notes)
    if '盖章件未留存' in blob and ('核对即闭' in blob or '逐项核对吻合' in blob):
        return True, '盖章件未留存、与库管表核对即闭（业务负责人 2026-09-10 定，代码线 09-11 已逐项核对）'
    if '依盖章提货申请单' in blob:
        return True, '凭证是盖章提货申请单，不是出库单'
    if '盖章出库单未归档' in blob and ('倒推核实' in blob or '核实' in blob):
        return True, '盖章出库单未归档，吨数已按计划单与当月出库合计倒推核实'
    return False, ''


def dia_only(s):
    """Φ12×9000 → Φ12。计划单只写直径时按直径比，别报一条并不存在的「缺规格」。"""
    return str(s).split('\u00d7')[0].strip()


def spec_from_meter(s):
    """Φ12*9m → Φ12×9000。定尺写米的表不少，不换算就一行都对不上。"""
    t = norm_spec(s)
    # 2026-09-19 审核修：定尺的 m 是可有可无的——2026-08-30 那张写 Ф12*9m，
    # 2026-09-06、09-10 那几张写 Ф12*9（不带 m）。原来只认带 m 的，不带 m 的
    # 换算不出来（Ф12*9 → Φ12×9），大表里根本没这个规格，于是**一档都没比上
    # 却报「全对」**——假通过比报错危险，所以 m 改成可选。
    # 定尺 ≤30 当米（×1000），>30 当毫米（已是 9000/12000 这种）。
    m = re.match(r'^(Φ\d+(?:\.\d+)?)×(\d+(?:\.\d+)?)m?$', t, re.I)
    if m:
        v = float(m.group(2))
        return '%s×%d' % (m.group(1), int(v * 1000) if v <= 30 else int(v))
    # 销售结算单印的是「HRB400E/Φ12/9」＝牌号/直径/定尺(米)，大表存 Φ12×9000。
    # 不归一的话规格集合永远对不上，天天报一条并不存在的差异。
    m = re.search(r'(Φ\d+(?:\.\d+)?)\s*[/／]\s*(\d+(?:\.\d+)?)\s*m?$', t, re.I)
    if m:
        v = float(m.group(2))
        return '%s×%d' % (m.group(1), int(v * 1000) if v <= 30 else int(v))
    return t


def parse_approve(path):
    """小程序出货审批通知（用户粘过来存成 txt 的那段）。
    它是**实际出库量**，权威性高于计划单——两者打架以它为准（2026-08-26 用户定）。"""
    txt = open(path, encoding='utf-8', errors='ignore').read()
    party = ''
    m = re.search(r'提货企业[：:]\s*(\S+)', txt)
    if m:
        party = m.group(1).strip()
    rows = []
    for mm in re.finditer(r'(Φ[\d.]+[×*x][\d.]+)[^、\n]*?([\d.]+)\s*吨', norm_spec(txt).replace('、', '、')):
        rows.append({'spec': norm_spec(mm.group(1)), 'weight': float(mm.group(2))})
    return {'code': '', 'party': party, 'rows': rows}, ''


# ── 大表侧：把出库表读成 {单号: {rows, plates, ...}} ─────────────────────
def read_ledger_out(ws):
    """出库表按单号归集。

    大表是**一车一规格一行**（2026-08-30 用户定：多车同规格由大表拆行），
    而提货单号只在一张单的首行填、续行留空——所以要沿用上一个非空单号。
    """
    col = {}
    for c in range(1, ws.max_column + 1):
        k = str(ws.cell(1, c).value or '').replace('\n', '').strip()
        if k:
            col[k] = c
    need = ['提货单号', '日期', '类型', '车牌', '购货单位', '规格', '件数', '理论重量(吨)']
    miss = [k for k in need if k not in col]
    if miss:
        return None, '出库表缺列：' + '、'.join(miss)

    docs, cur = {}, ''
    for r in range(2, ws.max_row + 1):
        code = norm_code(ws.cell(r, col['提货单号']).value)
        if code:
            cur = code
        w = num(ws.cell(r, col['理论重量(吨)']).value)
        spec = norm_spec(ws.cell(r, col['规格']).value)
        if not cur or w is None or not spec:
            continue
        d = docs.setdefault(cur, {'rows': [], 'plates': set(), 'party': '', 'dates': set(),
                                  'notes': []})   # 2026-09-19：备注里记着凭证走哪条路、谁定的闭环
        truck = str(ws.cell(r, col['车牌']).value or '').strip()
        d['rows'].append({
            'spec': spec, 'truck': truck,
            'pieces': num(ws.cell(r, col['件数']).value),
            'weight': w,
            'price': num(ws.cell(r, col['销售单价(元/吨)']).value) if '销售单价(元/吨)' in col else None,
            'amount': num(ws.cell(r, col['销售金额(元)']).value) if '销售金额(元)' in col else None,
            'settle': str(ws.cell(r, col['结算状态']).value or '').strip() if '结算状态' in col else '',
        })
        d['plates'] |= plates(truck)
        d['dates'].add(str(ws.cell(r, col['日期']).value or '')[:10])
        if '备注' in col:
            nt = str(ws.cell(r, col['备注']).value or '').strip()
            if nt:
                d['notes'].append(nt)
        if not d['party']:
            d['party'] = str(ws.cell(r, col['购货单位']).value or '').strip()
    return docs, ''


# ── 各张表的解析 ────────────────────────────────────────────────────
def parse_pickup(path):
    """提货申请单（小程序导出，发给库房备货的那张纸）。

    版式：第 2 行「编号：SJTH-…」，第 5 行表头，数据到「合计」行为止。
    **它印的是计划数**，不是实发——实发以库房盖章出库单为准，所以吨数对不上是正常的，
    要单独报出来看差多少，不能当成错。
    """
    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb[wb.sheetnames[0]]
    code = ''
    hdr = 0
    for r in range(1, min(ws.max_row, 12) + 1):
        line = ' '.join(str(ws.cell(r, c).value or '') for c in range(1, ws.max_column + 1))
        if not code:
            code = norm_code(line)
        if '规格' in line and '重量' in line:
            hdr = r
            break
    if not hdr:
        return None, '认不出表头'
    col = {str(ws.cell(hdr, c).value or '').replace('\n', '').strip(): c
           for c in range(1, ws.max_column + 1)}
    for k in ['规格', '重量(吨)', '车号']:
        if k not in col:
            return None, '缺列 ' + k
    rows = []
    for r in range(hdr + 1, ws.max_row + 1):
        first = str(ws.cell(r, 1).value or '').strip()
        if first.startswith('合计'):
            break
        spec = norm_spec(ws.cell(r, col['规格']).value)
        w = num(ws.cell(r, col['重量(吨)']).value)
        if not spec or w is None:
            continue
        rows.append({
            'spec': spec, 'weight': w,
            'pieces': num(ws.cell(r, col.get('数量(件/盘)', 0)).value) if col.get('数量(件/盘)') else None,
            'truck': str(ws.cell(r, col['车号']).value or '').strip(),
            'driver': str(ws.cell(r, col.get('司机姓名', 0)).value or '').strip() if col.get('司机姓名') else '',
        })
    return {'code': code, 'rows': rows}, ''


def parse_salebill(path):
    """销售结算单（小程序导出，开给客户的那张）。开单即结算，所以它一出来大表就该置已结算。"""
    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb[wb.sheetnames[0]]
    code, hdr = '', 0
    for r in range(1, min(ws.max_row, 12) + 1):
        line = ' '.join(str(ws.cell(r, c).value or '') for c in range(1, ws.max_column + 1))
        if not code:
            code = norm_code(line)
        if '规格' in line and ('数量' in line or '重量' in line):
            hdr = r
            break
    if not hdr:
        return None, '认不出表头'
    col = {str(ws.cell(hdr, c).value or '').replace('\n', '').strip(): c
           for c in range(1, ws.max_column + 1)}
    kspec = next((k for k in col if '规格' in k), None)
    kw = next((k for k in col if k in ('数量', '重量', '数量(吨)', '重量(吨)')), None)
    kp = next((k for k in col if '单价' in k and '不含税' not in k), None)
    ka = next((k for k in col if '金额' in k and '不含税' not in k), None)
    if not (kspec and kw):
        return None, '缺规格或吨数列'
    rows = []
    for r in range(hdr + 1, ws.max_row + 1):
        if str(ws.cell(r, 1).value or '').strip().startswith(('合计', '小计')):
            break
        spec = spec_from_meter(ws.cell(r, col[kspec]).value)
        w = num(ws.cell(r, col[kw]).value)
        if not spec or w is None:
            continue
        rows.append({'spec': spec, 'weight': w,
                     'price': num(ws.cell(r, col[kp]).value) if kp else None,
                     'amount': num(ws.cell(r, col[ka]).value) if ka else None})
    return {'code': code, 'rows': rows}, ''


def parse_outbill_photo(path):
    """库房盖章出库单（拍照归档的实物凭证）。

    图片读不出吨数，但**文件名里有单号和车牌**——归档规范就是这么定的：
      出库单-客户简称-YYYYMMDD-SJTH-YYYYMM-NNN[-序号]-车牌.jpg
    所以这一项核的是「凭证齐不齐」：大表上每张出库单的每一辆车，是不是都有一张盖章单。
    吨数对不对由小程序那边的 warehouseBill 保证（库管上传时逐行核过），
    再经流水表跟大表比（recon_daily 第五节）。
    """
    base = os.path.basename(path)
    return {'code': norm_code(base), 'plates': plates(base), 'file': base}, ''


# ── 配置表：加一张表就加一行 ─────────────────────────────────────────
TABLES = [
    {
        'key': 'pickup', 'name': '提货申请单', 'dir': '导出',
        'glob': '09-我方销售结算单/*/提货申请单-*.xlsx',
        'parse': parse_pickup, 'check': 'pickup',
        'about': '发给库房备货的纸。印的是计划数，吨数跟大表（实发）对不上属正常，但单号、车牌、规格必须一致',
    },
    {
        'key': 'salebill', 'name': '销售结算单', 'dir': '导出',
        'glob': '09-我方销售结算单/*/销售结算单-*.xlsx',
        'parse': parse_salebill, 'check': 'salebill',
        'about': '开给客户的纸。开单即结算，吨数单价金额必须跟大表分毫不差，且大表要已置「已结算」',
    },
    {
        'key': 'outbill', 'name': '库房盖章出库单', 'dir': '导入',
        'glob': '09-我方销售结算单/*/出库单-*.jpg',
        'parse': parse_outbill_photo, 'check': 'outbill',
        'about': '实发吨数的唯一凭证。核的是齐不齐：大表每张单的每辆车都得有一张',
    },

    # ── 建龙那一头（导入）：错了，采购成本 / 库存 / 预付额度一起错 ──
    {
        'key': 'shipment', 'name': '建龙发货表', 'dir': '导入',
        'glob': '07-建龙发货表/*/建龙发货表-*.xlsx',
        'parse': parse_shipment, 'check': 'shipment',
        'about': '入库的源头。每一车按发货通知单号对到大表入库表，规格/吨数/件数/车牌逐项比',
    },
    {
        'key': 'millsettle', 'name': '建龙结算单', 'dir': '导入',
        'glob': '02-钢厂结算单/*/建龙结算单-*.xlsx',
        'parse': parse_millsettle, 'check': 'millsettle',
        'about': '采购的最终价。我方暂估价与钢厂结算价逐车比，价差绝不自动覆盖；对上的要已置「已结算」',
    },
    {
        'key': 'invoice', 'name': '进项发票', 'dir': '导入',
        'glob': '10-发票/*/建投物贸开票数据-*.xlsx',
        'parse': parse_invoice, 'check': 'invoice',
        'about': '价税合计要等于大表该结算期的采购金额合计；购买方必须是山晋；该期的车要已置「已开票」',
    },
    {
        'key': 'price', 'name': '采购指导价原件', 'dir': '导入',
        'glob': '08-钢厂指导价/*/太原建筑钢材工程采购指导价-*',
        'parse': None, 'check': 'price',
        'about': '图片读不出价，核的是齐不齐：归档的每一天都得登进「每日报价」，工作日不许缺原件',
    },

    # ── 客户那一头（导入）──────────────────────────────────────
    {
        'key': 'plan', 'name': '客户提货计划单', 'dir': '导入',
        'glob': '09-我方销售结算单/*/提货计划单-*.xlsx',
        'parse': parse_plan, 'check': 'plan',
        'about': '客户报的需求。计划≠实发属正常，但规格必须是大表的子集，差多少要看得见',
    },
    {
        'key': 'approve', 'name': '出货审批通知', 'dir': '导入',
        'glob': '09-我方销售结算单/*/出货审批通知-*.txt',
        'parse': parse_approve, 'check': 'approve',
        'about': '实际出库量，权威性高于计划单。跟大表出库吨数必须分毫不差',
    },
    {
        'key': 'quote', 'name': '我方定价单', 'dir': '导入',
        # 2026-09-19 审核修：归档里定价单有两种命名——「我方定价单-超跃-20260830」和
        # 「定价单-立昂-20260904-LA1」。原来只收带「我方」的，另外几张**整张被跳过**：
        # 既没有被检查，也没能在比价时充当「更晚的那张」，结果拿 8/31 的老价去比 9 月的货，
        # 报一堆并不存在的「档对不上」。两种命名都收。
        'glob': '09-我方销售结算单/*/*定价单-*.xlsx',
        'parse': parse_quote, 'check': 'quote',
        'about': '给客户的报价。已出货的规格，大表销售单价必须等于定价单上的价（价由人填，系统不编价）',
    },

    # ── 已登记、归档里还没有文件的（等它出现的那天，闸门就在这儿）──
    {
        'key': 'flow', 'name': '出入库流水表', 'dir': '导出',
        'glob': '03-导出对账表/*/*出入库流水表*.xlsx',
        'parse': None, 'check': 'todo',
        'about': '这张由 recon_daily.py 第五节逐行核（同一份算法不写两遍），不在这里重复',
    },
    {
        'key': 'inbill', 'name': '入库单', 'dir': '导出',
        'glob': '09-我方销售结算单/*/入库单-*.xlsx',
        'parse': None, 'check': 'todo',
        'about': '归档里还没有这张。小程序能导，导出来存进 09 目录之后这条就自动开始核',
    },
    {
        'key': 'arrival', 'name': '到货通知单', 'dir': '导出',
        'glob': '09-我方销售结算单/*/到货通知单-*.xlsx',
        'parse': None, 'check': 'todo',
        'about': '归档里还没有这张。导出后存进 09 目录即自动纳入',
    },
    {
        'key': 'settlesheet', 'name': '期间结算表', 'dir': '导出',
        'glob': '03-导出对账表/*/*结算表*.xlsx',
        'parse': None, 'check': 'todo',
        'about': '归档里还没有这张。导出后存进 03 目录即自动纳入',
    },
    {
        'key': 'report', 'name': '经营报告', 'dir': '导出',
        'glob': '11-文稿/*经营*',
        'parse': None, 'check': 'todo',
        'about': '归档里还没有这张。它是 docx，核的是汇总数（进货吨/出库吨/销售额）跟大表算出来的一致',
    },
]


def run_checks(ledger, only=None, emit=None, head=True):
    """核对主体。命令行和 recon_daily.py 都调它——**同一份算法，不写两遍**。

    emit: 输出一行的回调（recon_daily 要把行收进它自己的报告里）。
    返回不通过的项数，0 = 全对得上。
    """
    bad = 0
    def P(s=''):
        (emit or print)(s)
    def ok(c, m):
        nonlocal bad
        P(('  通过   ' if c else '  不通过 ') + m)
        if not c:
            bad += 1
    def note(m):
        P('  注意   ' + m)

    if head:
        P('=' * 72)
        P('  小程序进出的表 ↔ 大表      ' + datetime.datetime.now().strftime('%Y-%m-%d %H:%M'))
        P('  大表：' + os.path.relpath(ledger, ARCHIVE))
        P('=' * 72)

    a_only = only or []
    wb = openpyxl.load_workbook(ledger, data_only=True)
    if '出库表' not in wb.sheetnames:
        P('  不通过 总表里没有「出库表」这个 sheet')
        return bad + 1
    docs, err = read_ledger_out(wb['出库表'])
    if err:
        P('  不通过 ' + err)
        return bad + 1
    ins = {}
    if '入库表' in wb.sheetnames:
        ins, e2 = read_ledger_in(wb['入库表'])
        if e2:
            P('  不通过 ' + e2)
            return bad + 1
    else:
        P('  注意   总表里没有「入库表」，采购那一侧的四张核不了')
    P('\n  大表出库表：%d 张单、%d 行　入库表：%d 车'
      % (len(docs), sum(len(d['rows']) for d in docs.values()), len(ins)))

    todo = [t for t in TABLES if not a_only or t['key'] in a_only]
    if not todo:
        P('  注意   没有这几张表，用 --list 看有哪些')
        return bad

    for t in todo:
        P('\n【%s】%s' % (t['name'], t['dir']))
        files = sorted(f for f in glob.glob(os.path.join(ARCHIVE, t['glob']))
                       if not os.path.basename(f).startswith('~$')
                       and '_to_delete' not in f and '_改名前' not in f)
        if not files:
            note('归档里还没有这张表（%s），跳过' % t['glob'])
            continue

        if t['check'] == 'outbill':
            # 凭证齐不齐：大表每张单的每辆车都要有一张盖章出库单
            have = {}
            for f in files:
                r, e = t['parse'](f)
                if e or not r['code']:
                    note('文件名里认不出单号，核不了：' + os.path.basename(f))
                    continue
                have.setdefault(r['code'], set()).update(r['plates'])
            for code in sorted(docs):
                want = docs[code]['plates']
                got = have.get(code, set())
                # 2026-09-19 审核加：有的单子凭证**本来就不走盖章出库单**，大表备注里写着走哪条：
                #   · 「盖章件未留存…与库管表核对即闭」（承岳库出入库明细表，业务负责人 2026-09-10 定）
                #   · 「依盖章提货申请单 SJTH-… 更正吨数」（凭证是提货申请单）
                # 脚本只会找盖章出库单 jpg，读不懂这些，于是把已经闭环的单子天天报成「缺凭证」。
                # 报一条永远修不掉的错，比不报更坏——人会开始整块跳过这一节。
                missing = want - got
                extra = got - want
                # 闭环判定只在**本来会报缺**的时候才用——盖章单齐的照常走正常校验，
                # 别因为备注里有句话就把一张本来能验的单子跳过去（改过一版犯过这个错）。
                if not got or missing:
                    closed, why = closed_by_note(docs[code].get('notes') or [])
                    if closed:
                        note('%s 凭证不走盖章出库单，已按另一条路闭环：%s%s'
                             % (code, why,
                                ('；盖章单另有 %d 张' % len(got)) if got else ''))
                        continue
                if not got:
                    ok(False, '%s 一张盖章出库单都没有（大表 %d 车：%s）'
                       % (code, len(want), '、'.join(sorted(want))))
                    continue
                tail = ('，缺 ' + '、'.join(sorted(missing))) if missing else ''
                ok(not missing, '%s 盖章单 %d 张 / 大表 %d 车%s'
                   % (code, len(got), len(want), tail))
                if extra:
                    note('%s 盖章单上有大表没有的车：%s' % (code, '、'.join(sorted(extra))))
            continue

        # ── 建龙发货表 → 大表入库表 ──────────────────────────────
        if t['check'] == 'shipment':
            for f in files:
                r, e = t['parse'](f)
                base = os.path.basename(f)
                if e:
                    ok(False, base + '：' + e)
                    continue
                miss, diff = [], []
                for x in r['rows']:
                    g = ins.get(x['sfn'])
                    if not g:
                        miss.append(x['sfn'])
                        continue
                    if abs(g['weight'] - x['weight']) >= 0.001:
                        diff.append('%s 吨数 表 %.3f / 大表 %.3f' % (x['sfn'], x['weight'], g['weight']))
                    if g['spec'] != x['spec']:
                        diff.append('%s 规格 表 %s / 大表 %s' % (x['sfn'], x['spec'], g['spec']))
                    if x['truck'] and plates(x['truck']) != plates(g['truck']):
                        diff.append('%s 车牌 表 %s / 大表 %s' % (x['sfn'], x['truck'], g['truck']))
                    if x['pieces'] is not None and g['pieces'] is not None and abs(g['pieces'] - x['pieces']) >= 0.5:
                        diff.append('%s 件数 表 %s / 大表 %s' % (x['sfn'], x['pieces'], g['pieces']))
                ok(not miss, '%s：%d 车，大表%s' % (base, len(r['rows']),
                   '全都有' if not miss else '缺 %d 车 %s' % (len(miss), '、'.join(miss[:6]))))
                for d2 in diff:
                    ok(False, '　　' + d2)
            continue

        # ── 建龙结算单 → 大表入库表的采购单价 ────────────────────
        if t['check'] == 'millsettle':
            for f in files:
                r, e = t['parse'](f)
                base = os.path.basename(f)
                if e:
                    ok(False, base + '：' + e)
                    continue
                miss, badp, unset, amt = [], [], [], 0.0
                for x in r['rows']:
                    g = ins.get(x['sfn'])
                    amt += x['amount'] or 0
                    if not g:
                        miss.append(x['sfn'])
                        continue
                    if x['price'] is not None and g['price'] is not None \
                       and abs(g['price'] - x['price']) >= 0.005:
                        badp.append('%s 我方 %.2f / 钢厂 %.2f（差 %+.2f）'
                                    % (x['sfn'], g['price'], x['price'], x['price'] - g['price']))
                    if g['settle'] != '已结算':
                        unset.append(x['sfn'])
                ok(not miss, '%s：%d 车，大表%s' % (base, len(r['rows']),
                   '全都有' if not miss else '缺 %d 车 %s' % (len(miss), '、'.join(miss[:6]))))
                ok(not badp, '采购单价与钢厂结算价一致' if not badp
                   else '有 %d 车价格对不上（价差绝不许自动覆盖，要你拍板）' % len(badp))
                for b in badp[:8]:
                    P('         ' + b)
                ok(not unset, '大表结算状态全部「已结算」' if not unset
                   else '%d 车还没置已结算：%s' % (len(unset), '、'.join(unset[:6])))
                P('         结算单含税合计 %.2f 元' % amt)
            continue

        # ── 进项发票 → 大表入库表该期采购金额 ────────────────────
        if t['check'] == 'invoice':
            for f in files:
                r, e = t['parse'](f)
                base = os.path.basename(f)
                if e:
                    ok(False, base + '：' + e)
                    continue
                m = re.search(r'(\d{8})[至到-](\d{8})', base)
                if not m:
                    note(base + '：文件名里没有结算周期，核不了金额')
                    continue
                d1 = '%s-%s-%s' % (m.group(1)[:4], m.group(1)[4:6], m.group(1)[6:])
                d2 = '%s-%s-%s' % (m.group(2)[:4], m.group(2)[4:6], m.group(2)[6:])
                gross = round(sum(x['gross'] or 0 for x in r['rows']), 2)
                cars = [g for g in ins.values() if d1 <= g['date'] <= d2]
                lamt = round(sum((g['price'] or 0) * g['weight'] for g in cars), 2)
                bad_buyer = [x for x in r['rows'] if x['buyer'] and '山晋' not in x['buyer']]
                ok(not bad_buyer, '购买方是山晋' if not bad_buyer
                   else '购买方不是山晋：' + '、'.join(x['buyer'] for x in bad_buyer[:3]))
                if not cars:
                    note('%s：%s 至 %s 这一期，大表入库表里一车都没有——'
                         '发票比入账先到是常事，先把这期发货表入账再回来核' % (base, d1, d2))
                    continue
                ok(abs(gross - lamt) < 1.0,
                   '%s：发票价税合计 %.2f　大表该期采购金额 %.2f（%d 车）差 %+.2f'
                   % (base, gross, lamt, len(cars), lamt - gross))
                nope = [g['sfn'] for g in cars if g['invoiced'] != '已开票']
                ok(not nope, '大表该期全部「已开票」' if not nope
                   else '%d 车还没置已开票：%s' % (len(nope), '、'.join(nope[:6])))
            continue

        # ── 采购指导价原件 → 每日报价 sheet ──────────────────────
        if t['check'] == 'price':
            days = read_sheet_dates(wb, '每日报价', '日期') | read_sheet_dates(wb, '每日报价', '生效日期')
            calc = read_sheet_dates(wb, '指导价', '生效日期')
            got = set()
            for f in files:
                m = re.search(r'(\d{8})', os.path.basename(f))
                if m:
                    s = m.group(1)
                    got.add('%s-%s-%s' % (s[:4], s[4:6], s[6:]))
            miss = sorted(d for d in got if d not in days and d not in calc)
            ok(not miss, '归档的 %d 份原件全都登进表了' % len(got) if not miss
               else '%d 天有原件但表里没登：%s' % (len(miss), '、'.join(miss)))
            # 反向：表里有、归档里没原件（凭证缺失）
            # 周末要排掉：建投物贸周六日不发报价（周五那期管到周日），
            # 而「每日报价」是天天登的——不排掉，每个周末都会被报成「凭证缺失」。
            def wd(d):
                return datetime.date(*map(int, d.split('-'))).weekday()
            rng = [d for d in sorted(days | calc) if got and min(got) <= d <= max(got)]
            noorig = [d for d in rng if d not in got and wd(d) < 5]
            if noorig:
                note('工作日表里登了但归档里没原件：%s（凭证缺失，补一张图进 08 目录）'
                     % '、'.join(noorig[:8]))
            continue

        # ── 客户提货计划单 / 出货审批通知 → 大表出库表 ───────────
        if t['check'] in ('plan', 'approve'):
            for f in files:
                r, e = t['parse'](f)
                base = os.path.basename(f)
                if e:
                    ok(False, base + '：' + e)
                    continue
                if not r['rows']:
                    note(base + '：一行货都认不出来')
                    continue
                key = short_party(r.get('party') or base)
                cand = [d for d in docs.values() if key and key in d['party']]
                w1 = round(sum(x['weight'] for x in r['rows']), 3)
                if not cand:
                    note('%s：%s 这个客户在大表出库表里还没有单（%s %.3f 吨还没落库）'
                         % (base, r.get('party') or '（认不出）', '计划' if t['check'] == 'plan' else '实发', w1))
                    continue
                # 计划单和审批通知上都**没有我方单号**，对不到具体哪一张出库单。
                # 拿它跟这个客户的全部单据比总吨，比出来的差额没有意义
                # （一份计划 36.965 吨 vs 客户累计 181.878 吨，差 144.913 是废话）。
                # 所以按吨数就近认一张：差最小的那张单当作它对应的那张。
                near = min(cand, key=lambda d: abs(round(sum(x['weight'] for x in d['rows']), 3) - w1))
                w2 = round(sum(x['weight'] for x in near['rows']), 3)
                tag = sorted(near['dates'])[0] if near['dates'] else ''
                if t['check'] == 'approve':
                    if abs(w1 - w2) < 0.002:
                        ok(True, '%s：审批通知 %.3f 吨 = 大表 %.3f 吨' % (base, w1, w2))
                    else:
                        note('%s：审批通知 %.3f 吨　最接近的出库单（%s）%.3f 吨　差 %+.3f。'
                             '盖章出库单是实发的唯一凭证，三者不一致时以盖章单为准'
                             % (base, w1, tag, w2, w2 - w1))
                else:
                    if abs(w1 - w2) < 0.002:
                        ok(True, '%s：计划 %.3f 吨 = 大表 %.3f 吨' % (base, w1, w2))
                    else:
                        note('%s：计划 %.3f 吨　最接近的出库单（%s）%.3f 吨　差 %+.3f'
                             '（计划≠实发属正常，以库房盖章单为准）' % (base, w1, tag, w2, w2 - w1))
                s1 = sorted({x['spec'] for x in r['rows']})
                s2 = sorted({x['spec'] for d in cand for x in d['rows']})
                # 2026-09-19 审核修：计划单常常只写直径（Φ12），大表存全规格（Φ12×9000）。
                # 原来拿字符串精确比，凡是没写定尺的计划单永远报「大表缺 Φ12」——大表明明有。
                # 改成：表上那条带定尺就精确比，不带定尺就按直径比（大表有任一定尺即算有）。
                dia2 = {dia_only(x) for x in s2}
                missing = sorted(x for x in s1
                                 if ((x not in s2) if '×' in x
                                     else (dia_only(x) not in dia2)))
                ok(not missing,
                   '规格：表上 %s，大表这个客户%s' % (s1, '都有' if not missing else '缺 %s' % missing))
            continue

        # ── 我方定价单 → 大表出库表的销售单价 ────────────────────
        if t['check'] == 'quote':
            for f in files:
                r, e = t['parse'](f)
                base = os.path.basename(f)
                if e:
                    ok(False, base + '：' + e)
                    continue
                key = short_party(r.get('party') or base)
                cand = [d for d in docs.values() if key and key in d['party']]
                # 2026-09-19 审核修：定价单有生效期，而且**是按规格逐档生效的**。
                # 原来拿一张定价单去比这个客户的所有出库单、不分日期，8/30 的单去比 9/6 的货，
                # 天天报一条「档对不上」。但也不能简单按「下一张定价单」截断——9/10 那张只
                # 定了 Φ32/Φ28，它管不着 Φ12；Φ12 到今天仍以 8/30 那张 3160 为准。
                # 规矩：某规格的有效价 = 日期 ≤ 出货日、且**含这个规格**的最近一张定价单。
                d0 = quote_date(base)
                if d0:
                    cand = [d for d in cand if d.get('dates') and min(d['dates']) >= d0]
                if not cand:
                    note('%s：%s 在这张定价单生效之后还没有出库单，等出货后再核'
                         % (base, r.get('party') or '（认不出客户）'))
                    continue
                # 同客户更晚的定价单里，各规格分别是哪天被改的（只有被改的那档才失效）
                later = later_quote_by_spec(t['parse'], files, key, d0)
                q = {x['spec']: x['price'] for x in r['rows']}
                bad2 = []
                for d in cand:
                    dt = min(d['dates'])
                    for x in d['rows']:
                        if x['spec'] not in q or x['price'] is None:
                            continue
                        # 这一档在出货之前已经被更晚的定价单改过 → 那张才是权威，本张不管
                        if later.get(x['spec']) and later[x['spec']] <= dt:
                            continue
                        if abs(x['price'] - q[x['spec']]) >= 0.005:
                            bad2.append('%s（%s 出货）定价单 %.2f / 大表 %.2f　差 %+.2f'
                                        % (x['spec'], dt, q[x['spec']], x['price'],
                                           x['price'] - q[x['spec']]))
                # 2026-09-19 审核加：防「假通过」。规格写法一变（Ф12*9 vs Ф12*9m）就一档
                # 都匹配不上，bad2 空 → 报「全对」，其实什么都没比。凡是一档都没对上的，
                # 一律当不通过报出来，让人去看是写法问题还是真没出这些货。
                hit = sum(1 for d in cand for x in d['rows'] if x['spec'] in q)
                if not bad2 and hit == 0:
                    ok(False, '%s：%d 档一条都没跟大表对上（多半是规格写法对不齐，'
                              '不是"全对"）表上 %s'
                       % (base, len(q), sorted(q)[:6]))
                elif not bad2:
                    ok(True, '%s：%d 档定价与系统成交价一致（比中 %d 行）'
                       % (base, len(q), hit))
                else:
                    # 2026-09-19 审核改口径（用户本人定）：**成交价的权威是小程序，不是这张纸**。
                    # 价格由业务经理在小程序里填、大表从小程序同步（那些行备注写着「由小程序
                    # 流水表同步补录」），而且已经封账。归档里的定价单是合同附件，调价之后常常
                    # 没补新的一张，纸面天然滞后。
                    # 所以两边不一致**不是账错**，报「不通过」会逼人去改一个没错的数——危险。
                    # 它真正的意义是：**纸面合同附件跟实际成交价不符**，是合同口的事，
                    # 该补一张定价单，不是改账。降成「注意」，措辞说清是哪一头该动。
                    note('%s：%d 档纸面价与系统成交价不同（系统封账为准，账不用动；'
                         '多半是调价后没补新定价单，该补一张纸）' % (base, len(bad2)))
                for b in bad2[:8]:
                    P('         ' + b)
            continue

        # ── 已登记、但归档里还没有文件的表 ───────────────────────
        if t['check'] == 'todo':
            note(t['about'])
            continue

        for f in files:
            r, e = t['parse'](f)
            base = os.path.basename(f)
            if e:
                ok(False, base + '：' + e)
                continue
            code = r['code']
            if not code:
                ok(False, base + '：认不出单据编号，没法对单')
                continue
            if code not in docs:
                # 提货申请单开出来、货还没发，是正常在途，不是漏记一整车。
                # 3 天内按在途提醒；超过 3 天还没入账才算问题——单一开就得盯着落库。
                if t.get('check') == 'pickup':
                    dm = re.search(r'(20\d{2})-?(\d{2})-?(\d{2})', base)
                    age = None
                    if dm:
                        try:
                            age = (datetime.date.today() - datetime.date(
                                int(dm.group(1)), int(dm.group(2)), int(dm.group(3)))).days
                        except ValueError:
                            age = None
                    if age is not None and 0 <= age <= 3:
                        note('%s（%s）大表还没有这个单号：申请单开出 %d 天，货还没出库，'
                             '属在途。发了货当天就要补录大表。' % (code, base, age))
                        continue
                ok(False, '%s（%s）大表里没有这个单号' % (code, base))
                continue
            d = docs[code]
            P('  ── %s　%s' % (code, base))

            # 规格：集合必须一致
            s1 = sorted({x['spec'] for x in r['rows']})
            s2 = sorted({x['spec'] for x in d['rows']})
            ok(s1 == s2, '规格：表上 %s　大表 %s' % (s1, s2))

            # 车牌：提货申请单逐行印车号，大表也逐行存
            if t['check'] == 'pickup':
                p1 = plates(*[x['truck'] for x in r['rows']])
                ok(p1 == d['plates'], '车牌：表上 %s　大表 %s'
                   % (sorted(p1), sorted(d['plates'])))

            w1 = round(sum(x['weight'] for x in r['rows']), 3)
            w2 = round(sum(x['weight'] for x in d['rows']), 3)

            if t['check'] == 'pickup':
                # 计划 vs 实发：差异是正常业务，但要报出来看得见
                if abs(w1 - w2) < 0.002:
                    ok(True, '吨数：%.3f（计划与实发一致）' % w1)
                else:
                    note('吨数：申请单（计划）%.3f　大表（实发）%.3f　差 %+.3f。'
                         '实发以库房盖章出库单为准，差额应当能在盖章单上对上。' % (w1, w2, w2 - w1))
                    # 逐规格摊开，看差在哪一档
                    m1 = {}
                    for x in r['rows']:
                        m1[x['spec']] = m1.get(x['spec'], 0) + x['weight']
                    m2 = {}
                    for x in d['rows']:
                        m2[x['spec']] = m2.get(x['spec'], 0) + x['weight']
                    for sp in sorted(set(m1) | set(m2)):
                        a1, a2 = m1.get(sp, 0), m2.get(sp, 0)
                        if abs(a1 - a2) >= 0.002:
                            P('         %s 计划 %.3f → 实发 %.3f（%+.3f）' % (sp, a1, a2, a2 - a1))
            else:
                # 销售结算单：开单即结算，一分不能差
                ok(abs(w1 - w2) < 0.002, '吨数：表上 %.3f　大表 %.3f' % (w1, w2))
                p1 = sorted({x['price'] for x in r['rows'] if x['price']})
                p2 = sorted({x['price'] for x in d['rows'] if x['price']})
                if p1 or p2:
                    ok(p1 == p2, '销售单价：表上 %s　大表 %s' % (p1, p2))
                st = {x['settle'] for x in d['rows'] if x['settle']}
                ok(st == {'已结算'} if st else False,
                   '大表结算状态：%s（开单即结算，这里必须是「已结算」）'
                   % ('、'.join(sorted(st)) if st else '空'))

    return bad


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('only', nargs='*', help='只核这几张（key），不填就全核')
    ap.add_argument('--list', action='store_true')
    ap.add_argument('--ledger')
    a = ap.parse_args()

    if a.list:
        for t in TABLES:
            print('  %-10s %s（%s）\n             %s' % (t['key'], t['name'], t['dir'], t['about']))
        return 0

    ledger = a.ledger or find_ledger()
    if not ledger or not os.path.exists(ledger):
        sys.exit('找不到总表（山晋…出入库总表.xlsx）：' + str(ledger))

    bad = run_checks(ledger, a.only)
    print('\n' + '=' * 72)
    print('  ' + ('全部对得上' if not bad else str(bad) + ' 项对不上，逐条查明后才算完'))
    print('=' * 72)
    return 0 if not bad else 1


if __name__ == '__main__':
    sys.exit(main())
