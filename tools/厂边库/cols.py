"""《山晋国贸出入库总表》的列位置与关键单元格，唯一定义处。

表结构一旦调整，只改这一个文件，parse/import/check 三个脚本自动跟上。
不要在其他脚本里硬编码列号。

本文件对应的表版本：2026-08-14 起（含当日库存、票据索引、选项三页，
流水台账带出库成本/毛利/小票列）。
"""

IN_SHEET = '入库表'
OUT_SHEET = '出库表'
INQ = f"'{IN_SHEET}'"
OUTQ = f"'{OUT_SHEET}'"
STOCK = '库存台账（按规格）'
STOCKQ = f"'{STOCK}'"
CAP = '资金与额度'
PRICES = '指导价'
TODAY = '当日库存'
TICKET = '票据索引'
OPTIONS = '选项'
DAILY = '每日报价'

# 每日报价宽表：一天一行，14 档建龙价横排。按 (品类, 规格材质) 定位到列，顺序固定。
# 8-10mm 一档同价，只占一列（不像计价表拆 8 和 10）。
DAILY_ARCHETYPES = [
    ('高线', '6mmHPB300', '高线Φ6'),
    ('高线', '8-10mmHPB300', '高线Φ8-10'),
    ('盘螺', '6mm', '盘螺Φ6'),
    ('盘螺', '8-10mm', '盘螺Φ8-10'),
    ('盘螺', '12mm', '盘螺Φ12'),
    ('螺纹钢', '12mmHRB400E', '螺纹Φ12'),
    ('螺纹钢', '14mmHRB400E', '螺纹Φ14'),
    ('螺纹钢', '16mmHRB400E', '螺纹Φ16'),
    ('螺纹钢', '18mmHRB400E', '螺纹Φ18'),
    ('螺纹钢', '20mmHRB400E', '螺纹Φ20'),
    ('螺纹钢', '22mmHRB400E', '螺纹Φ22'),
    ('螺纹钢', '25mmHRB400E', '螺纹Φ25'),
    ('螺纹钢', '28mmHRB400E', '螺纹Φ28'),
    ('螺纹钢', '32mmHRB400E', '螺纹Φ32'),
]
DAILY_HEADER_ROW = 4
DAILY_FIRST_ROW = 5

# ---- 入库表列（1-indexed）----
# 2026-08-16 拆表 + 2026-08-16 增本方单号：A 本方入库单号（RK…，公式自动生成、唯一），
# 建龙发货单号(SFN) 单列一格用于对账去重与小票匹配。入库表只登采购入库，无类型/渠道/销售列。
I_SELFNO = 1     # A 本方入库单号 RK+日期+当日序（公式）
I_TICKET = 2     # B 建龙发货单号 SFN…（去重键、小票匹配键）
I_DATE = 3       # C 业务日期 YYYY-MM-DD    [格式校验]
I_TRUCK = 4      # D 车牌号
I_SUPPLIER = 5   # E 供货单位（默认 FAKE_供货单位）
I_SPEC = 6       # F 规格                   [下拉，强制]
I_GRADE = 7      # G 牌号                   [下拉，默认 HRB400E]
I_CONTRACT = 8   # H 合同项次
I_PIECES = 9     # I 件数                   [>0]
I_WEIGHT = 10    # J 理论重量(吨)           [>0]
I_BUYPRICE = 11  # K 采购单价（公式，取指导价）
I_BUYAMT = 12    # L 采购金额（公式）
I_SETTLE = 13    # M 结算状态               [下拉，默认 未结算]
I_STATUS = 14    # N 单据状态 正常/作废      [下拉，默认 正常]
I_REMARK = 15    # O 备注
I_RECEIPT = 16   # P 小票 有票/缺票（公式，按建龙单号 B 匹配）
I_DIA = 17       # Q 直径（辅助，公式，隐藏）
I_CAT = 18       # R 品类（辅助，公式，隐藏）
I_DATENUM = 19   # S 日期序号（辅助，公式，隐藏）
I_INVOICE = 20   # T 开票状态 未开票/已开票（对发票时置，末尾追加不动前列）
IN_LAST_COL = 20
IN_INPUT_COLS = list(range(I_TICKET, I_WEIGHT + 1))   # B–J 手填（A 本方单号是公式）

# ---- 出库表列（1-indexed）----
# A 本方出库单号（＝提货单号 SJTH-YYYYMM-NNN，由 B 列驱动的公式）。购货单位=客户。直发用「类型」列区分（不减结存）。
# 客户单号(可空) 单列，仅供对账；小票按本方单号 A 匹配。
O_SELFNO = 1     # A 本方出库单号 ＝ 提货单号 SJTH-YYYYMM-NNN（公式，跟 B 列走；旧的 CK+日期+当日序已停用）
O_TICKET = 2     # B 客户单号/提货单号（可空，对账用）
O_DATE = 3       # C 业务日期 YYYY-MM-DD
O_MODE = 4       # D 类型 出库/直发          [下拉，默认 出库]
O_CHANNEL = 5    # E 对内/对外              [下拉，默认 对外]
O_TRUCK = 6      # F 车牌号
O_BUYER = 7      # G 购货单位（客户）        [可手打]
O_SPEC = 8       # H 规格                   [下拉，强制]
O_GRADE = 9      # I 牌号                   [下拉，默认 HRB400E]
O_CONTRACT = 10  # J 合同项次
O_PIECES = 11    # K 件数                   [>0]
O_WEIGHT = 12    # L 理论重量(吨)           [>0]
O_SELLPRICE = 13  # M 销售单价             [>0]
O_SELLAMT = 14   # N 销售金额（公式）
O_OUTCOST = 15   # O 出库成本（公式，仅出库按加权均价结转）
O_PROFIT = 16    # P 毛利（公式）
O_SETTLE = 17    # Q 结算状态               [下拉，默认 未结算]
O_PAY = 18       # R 回款状态               [下拉]
O_STATUS = 19    # S 单据状态 正常/作废      [下拉，默认 正常]
O_REMARK = 20    # T 备注
O_RECEIPT = 21   # U 小票 有票/缺票（公式，按本方单号 A 匹配）
O_DIA = 22       # V 直径（辅助，公式，隐藏）
O_CAT = 23       # W 品类（辅助，公式，隐藏）
O_DATENUM = 24   # X 日期序号（辅助，公式，隐藏）
OUT_LAST_COL = 24
OUT_INPUT_COLS = list(range(O_TICKET, O_SELLPRICE + 1))   # B–M 手填（A 本方单号是公式）

# ---- 库存台账（按规格）列 ----
S_GRADE = 1      # A 牌号
S_SPEC = 2       # B 规格
S_IN = 3         # C 本期入库
S_OUT = 4        # D 本期出库
S_DIRECT = 5     # E 本期直发
S_BALANCE = 6    # F 期末结存
S_AVGPRICE = 7   # G 入库加权均价
S_STOCKAMT = 8   # H 库存占用金额
S_SALES = 9      # I 出库销售额
S_COST = 10      # J 出库成本
S_PROFIT = 11    # K 出库毛利
STOCK_TOTAL_ROW = 23   # 合计行（check 会自己找，这里只作默认）

# ---- 资金与额度关键单元格 ----
CAP_LIMIT = 'B4'       # 额度上限（黄底输入）
CAP_WARNPCT = 'B5'     # 预警线（黄底输入）
CAP_STOCKAMT = 'B7'    # 当前库存占用资金
CAP_LEFT = 'B8'        # 剩余可用额度
CAP_USEDPCT = 'B9'     # 额度占用率
CAP_STOCKWT = 'B10'    # 当前库存量
CAP_AVGPRICE = 'B11'   # 库存综合均价
CAP_STATE = 'B13'      # 额度状态
CAP_CANBUY = 'B15'     # 还可采购金额
CAP_CANBUYWT = 'B16'   # 还可采购量
CAP_UNPRICED = 'B18'   # 未计价单据数
CAP_SALES = 'B20'      # 累计销售额
CAP_COST = 'B21'       # 累计出库成本
CAP_PROFIT = 'B22'     # 累计毛利
CAP_MARGIN = 'B23'     # 毛利率
CAP_AR_IN = 'B25'      # 对内已发货未回款
CAP_AR_OUT = 'B26'     # 对外已发货未回款
CAP_TOTAL = 'B27'      # 资金总占用

# ---- 当日库存页 ----
T_ASOF = 'B2'          # 截止日期（黄底，默认 =TODAY()）
T_BASEDATE = 'B3'      # 价格基准日（黄底，默认 2026-08-13）
T_FIRST_ROW = 7
T_TOTAL_ROW = 29

# ---- 指导价 ----
PRICE_ROW_MIN, PRICE_ROW_MAX = 2, 1000   # 须和总表取价公式 指导价!$X$2:$X$1000 一致；改它必须同一次跑 expand_price_range.py
PRICE_DIFF_CELL = 'M2'                  # 价差，全表唯一输入口
P_DATE, P_CAT, P_SPEC, P_DIA = 1, 2, 3, 4
P_NET, P_MILL, P_CG, P_CHG = 5, 6, 7, 8
P_DIFF, P_OURS, P_DATENUM = 9, 10, 14


def in_formulas(ws, r):
    """入库表一行的联动公式。列：A 本方单号、B 建龙单号、C 日期、F 规格。加行必调。
    A 本方单号、K 采购单价、L 采购金额、P 小票、Q/R/S 三辅助列。"""
    P, MIN, MAX = PRICES, PRICE_ROW_MIN, PRICE_ROW_MAX
    # A 本方单号 RK+日期+当日序（有建龙单号的行才编；当日第几车用 SUMPRODUCT 数到本行）
    ws.cell(row=r, column=I_SELFNO, value=(
        f'=IF($B{r}="","",IFERROR("RK"&TEXT(DATEVALUE($C{r}),"YYYYMMDD")&"-"'
        f'&TEXT(SUMPRODUCT(($C$2:$C{r}=$C{r})*($B$2:$B{r}<>"")),"00"),""))'))
    ws.cell(row=r, column=I_DIA, value=(
        f'=IFERROR(VALUE(MID(F{r},2,FIND("×",F{r})-2)),'
        f'IFERROR(VALUE(MID(F{r},2,FIND("（",F{r})-2)),""))'))
    ws.cell(row=r, column=I_CAT, value=(
        f'=IF(ISNUMBER(SEARCH("盘螺",F{r})),"盘螺",'
        f'IF(ISNUMBER(SEARCH("高线",F{r})),"高线","螺纹钢"))'))
    ws.cell(row=r, column=I_DATENUM, value=(
        f'=IF(C{r}="","",IFERROR(DATEVALUE(C{r}),N(C{r})))'))
    # 入库表全是入库，取价不需类型判断；辅助列 直径 Q、品类 R、日期序号 S
    ws.cell(row=r, column=I_BUYPRICE, value=(
        f'=IFERROR(LOOKUP(2,1/(('
        f'{P}!$D${MIN}:$D${MAX}=Q{r})*({P}!$B${MIN}:$B${MAX}=R{r})'
        f'*({P}!$N${MIN}:$N${MAX}<=S{r})*({P}!$N${MIN}:$N${MAX}<>"")),'
        f'{P}!$J${MIN}:$J${MAX}),"")'))
    ws.cell(row=r, column=I_BUYAMT,
            value=f'=IF(N(K{r})=0,"",ROUND(J{r}*K{r},2))')
    # 小票按建龙发货单号 B 匹配（磅单/装车单文件名用 SFN 命名）
    ws.cell(row=r, column=I_RECEIPT, value=(
        f'=IF($B{r}="","",IF(COUNTIF({TICKET}!$A:$A,$B{r})=0,"缺票",'
        f'"有票("&INDEX({TICKET}!$D:$D,MATCH($B{r},{TICKET}!$A:$A,0))&"张)"))'))


def out_formulas(ws, r):
    """出库表一行的联动公式。列：A 本方单号、C 日期、D 类型、H 规格。加行必调。
    A 本方单号、N 销售金额、O 出库成本、P 毛利、U 小票、V/W/X 三辅助列。"""
    # A 本方单号 CK+日期+当日序（日期+规格都填了才编）
    ws.cell(row=r, column=O_SELFNO, value=(
        f'=IF(OR($C{r}="",$H{r}=""),"",IFERROR("CK"&TEXT(DATEVALUE($C{r}),"YYYYMMDD")&"-"'
        f'&TEXT(SUMPRODUCT(($C$2:$C{r}=$C{r})*($H$2:$H{r}<>"")),"00"),""))'))
    ws.cell(row=r, column=O_DIA, value=(
        f'=IFERROR(VALUE(MID(H{r},2,FIND("×",H{r})-2)),'
        f'IFERROR(VALUE(MID(H{r},2,FIND("（",H{r})-2)),""))'))
    ws.cell(row=r, column=O_CAT, value=(
        f'=IF(ISNUMBER(SEARCH("盘螺",H{r})),"盘螺",'
        f'IF(ISNUMBER(SEARCH("高线",H{r})),"高线","螺纹钢"))'))
    ws.cell(row=r, column=O_DATENUM, value=(
        f'=IF(C{r}="","",IFERROR(DATEVALUE(C{r}),N(C{r})))'))
    ws.cell(row=r, column=O_SELLAMT,
            value=f'=IF(N(M{r})=0,"",ROUND(L{r}*M{r},2))')
    # 问1303-12：出库成本改先进先出，O 列是 fifo_apply.py 写的数值（小程序同一套 FIFO 引擎逐单算），不再是公式；新行先留空，当天同步里补上。
    ws.cell(row=r, column=O_OUTCOST, value=None)
    ws.cell(row=r, column=O_PROFIT, value=(
        f'=IF(OR(N(N{r})=0,N(O{r})=0),"",ROUND(N{r}-O{r},2))'))
    # 小票按本方出库单号 A 匹配（出库磅单文件名用 CK 命名）
    ws.cell(row=r, column=O_RECEIPT, value=(
        f'=IF($A{r}="","",IF(COUNTIF({TICKET}!$A:$A,$A{r})=0,"缺票",'
        f'"有票("&INDEX({TICKET}!$D:$D,MATCH($A{r},{TICKET}!$A:$A,0))&"张)"))'))


# 加行时应写公式的列（check 用来判断有没有被写死）
IN_FORMULA_COLS = (I_SELFNO, I_BUYPRICE, I_BUYAMT, I_RECEIPT, I_DIA, I_CAT, I_DATENUM)
OUT_FORMULA_COLS = (O_SELFNO, O_SELLAMT, O_OUTCOST, O_PROFIT, O_RECEIPT,
                    O_DIA, O_CAT, O_DATENUM)

def copy_row_style(ws, src_row, dst_row, columns):
    """把 src_row 的单元格样式整套复制到 dst_row，保持斑马纹、字号、
    数字格式和**锁定属性**一致。新增行必须调这个，不要自己手搓字体边框——
    手搓出来的行和模板行对不上，而且会把锁定属性覆盖掉。"""
    from copy import copy as _copy
    for c in columns:
        ws.cell(row=dst_row, column=c)._style = _copy(
            ws.cell(row=src_row, column=c)._style)


def data_style_donors(first_data_row=2):
    """取两行**已填好的数据行**做样式母本，按奇偶返回 (偶数行母本, 奇数行母本)。

    比 donor_rows 稳：不依赖"下方有空行"。流水台账/指导价预置了待用公式行后，
    空行里 L/Y、I/J 等已是公式，donor_rows 找不到干净空行会失败；用真实数据行
    （2、3 行永远有数据、斑马纹正确）当母本就不受影响。"""
    a, b = first_data_row, first_data_row + 1
    return (a, b) if a % 2 == 0 else (b, a)


def price_formulas(ws, r):
    """写指导价一行的三个公式：I 价差=$M$2、J 我方单价=F-I、N 日期序号。
    预置待用行、手工加行都用它，保证联动。数据列 A–H 留空由人填。"""
    ws.cell(row=r, column=P_DIFF,
            value='=$%s$%s' % (PRICE_DIFF_CELL[0], PRICE_DIFF_CELL[1:]))
    ws.cell(row=r, column=P_OURS, value=f'=F{r}-I{r}')
    ws.cell(row=r, column=P_DATENUM,
            value=f'=IF(A{r}="","",IFERROR(DATEVALUE(A{r}),N(A{r})))')


def donor_rows(ws, after_row, columns):
    """取 after_row 下面两行干净的模板行做样式母本，返回 (偶数行母本, 奇数行母本)。
    模板预留了上千空行，正常都取得到；取不到就返回 (None, None)，
    调用方跳过重刷样式即可，不要拿脏行当母本。"""
    cand = []
    for r in (after_row + 1, after_row + 2):
        if all(ws.cell(row=r, column=c).value in (None, '') for c in columns):
            cand.append(r)
    if len(cand) < 2:
        return None, None
    a, b = cand[0], cand[1]
    return (a, b) if a % 2 == 0 else (b, a)


# ---- 每日报价宽表：建表与逐日登记 ----

def ensure_daily_sheet(wb):
    """确保存在「每日报价」宽表并建好表头；返回 worksheet。放在指导价后面。"""
    from openpyxl.styles import Font, Alignment, Border, Side, PatternFill
    from openpyxl.utils import get_column_letter
    if DAILY in wb.sheetnames:
        return wb[DAILY]
    ws = wb.create_sheet(DAILY)
    try:
        target = wb.sheetnames.index(PRICES) + 1
        wb.move_sheet(DAILY, offset=target - wb.sheetnames.index(DAILY))
    except Exception:
        pass
    HEAD = PatternFill('solid', fgColor='1F3864')
    thin = Side(style='thin', color='DDDDDD')
    border = Border(left=thin, right=thin, top=thin, bottom=thin)
    ws['A1'] = '每日报价（建龙价，元/吨）'
    ws['A1'].font = Font(name='Arial', size=13, bold=True, color='1F3864')
    ws['A2'] = ('建投物贸每日建龙价存档，一天一行，每天都登（含价格未变日）。'
                '我方采购单价＝建龙价−103（价差见「指导价」M2）。'
                '计价以「指导价」计价表为准，本页仅作每日留痕与趋势查看。')
    ws['A2'].font = Font(name='Arial', size=9, color='9C9C9C')
    headers = ['日期'] + [h for _, _, h in DAILY_ARCHETYPES] + ['备注']
    widths = [12] + [9] * len(DAILY_ARCHETYPES) + [16]
    for c, (h, w) in enumerate(zip(headers, widths), start=1):
        cell = ws.cell(row=DAILY_HEADER_ROW, column=c, value=h)
        cell.font = Font(name='Arial', size=10, bold=True, color='FFFFFF')
        cell.fill = HEAD
        cell.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
        cell.border = border
        ws.column_dimensions[get_column_letter(c)].width = w
    ws.row_dimensions[DAILY_HEADER_ROW].height = 26
    ws.freeze_panes = 'B5'
    ws.protection.sheet = True
    ws.protection.selectLockedCells = False
    ws.protection.formatColumns = False
    ws.protection.formatRows = False
    ws.protection.sort = False
    ws.protection.autoFilter = False
    return ws


def log_daily_quote(wb, date, raw_rows):
    """把一天的建龙价登进「每日报价」宽表。按日期幂等：同一天重复登就更新那一行。
    raw_rows 是未展开的 JSON 行（含 cat/spec/mill），按 (品类,规格) 取 mill 填到对应列。
    返回 (行号, 是否新增)。"""
    from openpyxl.styles import Font, Alignment, Border, Side, PatternFill
    ws = ensure_daily_sheet(wb)
    price = {(str(r['cat']), str(r['spec'])): r['mill'] for r in raw_rows}
    # 找该日期已有行，或下一空行
    row = None
    last = DAILY_HEADER_ROW
    for r in range(DAILY_FIRST_ROW, ws.max_row + 1):
        v = ws.cell(row=r, column=1).value
        if v in (None, ''):
            continue
        last = r
        if str(v)[:10] == date:
            row = r
    is_new = row is None
    if is_new:
        row = last + 1
    band = 'FFFFFF' if row % 2 else 'F4F6FA'
    thin = Side(style='thin', color='DDDDDD')
    border = Border(left=thin, right=thin, top=thin, bottom=thin)
    ws.cell(row=row, column=1, value=date).font = Font(name='Arial', size=10)
    ws.cell(row=row, column=1).alignment = Alignment(horizontal='center')
    for i, (cat, spec, _) in enumerate(DAILY_ARCHETYPES):
        cell = ws.cell(row=row, column=2 + i, value=price.get((cat, spec)))
        cell.font = Font(name='Arial', size=10, color='1F1E1D')
        cell.alignment = Alignment(horizontal='right')
        cell.number_format = '#,##0'
    for c in range(1, 2 + len(DAILY_ARCHETYPES) + 1):
        cell = ws.cell(row=row, column=c)
        cell.border = border
        cell.fill = PatternFill('solid', fgColor=band)
    return row, is_new


# ---- 全表保护密码（2026-08-15 用户设）----
LEDGER_PASSWORD = 'FAKE_PW'   # 副本打码：真值只在真目录 cols.py 里，不进仓库；cols.py 不在本次换入范围


def protect_all(wb, password=LEDGER_PASSWORD):
    """给所有 sheet 统一加"工作表保护 + 密码"，不改各单元格的锁定/解锁标记。
    任何会新建或重建 sheet 的脚本，保存前都要调一次——否则新页没密码、能被随意改。"""
    for ws in wb.worksheets:
        ws.protection.sheet = True
        ws.protection.password = password


# ---- 收尾美化：看板 + 隐藏只读辅助列（每次入账/重算后必须最后跑一次）----
# 为什么单列一步：这两样是"显示层"，recalc 会掉隐藏标记、重建当日库存会冲掉看板。
# 以前是手工补，别的对话跑 skill 时补不上就回退了。现在固化成函数，pipeline 最后必调。
IN_HIDE_COLS = ['Q', 'R', 'S']              # 入库表 辅助列 直径/品类/日期序号
OUT_HIDE_COLS = ['V', 'W', 'X']             # 出库表 辅助列 直径/品类/日期序号
TODAY_HIDE_COLS = ['F', 'G', 'H', 'I', 'K', 'L', 'O']             # 当日库存只读辅助列（B 不能藏，藏了截止日/基准日就没了）
# 顶部大字看板：(标签格, 值格, 标签, 值公式, 数字格式, 合并范围或None)
# 2026-08-28 用户定的口径与位置，改动过三处，别改回去：
#   一、措辞：「占用资金」→「存货占用」、「剩余额度」→「可用额度」、「占用率」→「使用率」。
#       全系统「授信」二字废弃，480 万是预付给建龙的货款，叫预付额度。
#   二、位置：使用率从 J 挪到 M、额度状态从 M 挪到 N。原来状态在 M、使用率在 J，
#       而状态是「接近红线，暂停新增采购」这种长文本，居中会向左溢出，把 J 列的使用率整个盖住——
#       用户反馈过「使用率看不见」，查了半天不是隐藏列，是被文本压住了。
#   三、额度状态左对齐（下面 align 参数），长文本从左往右铺，不再往左溢出。
# J4/J5 是老位置的残留，build_banner 里一并清掉。
BANNER_CARDS = [
    ('A4', 'A5', '库存量(吨)',   f'={CAP}!$B$10', '#,##0.0', None,              None),
    ('C4', 'C5', '存货占用(元)', f'={CAP}!$B$7',  '#,##0',   ('C4:D4', 'C5:D5'), None),
    ('E4', 'E5', '可用额度(元)', f'={CAP}!$B$8',  '#,##0',   None,              None),
    ('M4', 'M5', '使用率',       f'={CAP}!$B$9',  '0.0%',    None,              None),
    ('N4', 'N5', '额度状态',     f'={CAP}!$B$13', None,      None,              'left'),
]
# 重建看板时要一并清空的老位置
BANNER_CLEAR = ('A4', 'B4', 'J4', 'J5')


def build_banner(wb):
    """当日库存顶部大字看板（行4标签、行5大数字），幂等：清掉旧长注释再写。"""
    from openpyxl.styles import Font, Alignment
    t = wb[TODAY]
    for coord in BANNER_CLEAR:
        t[coord] = None
    t['C2'] = '← 可改：要看哪天的库存就填哪天；=TODAY() 表示当日'
    t['C3'] = '← 可改：第一期指导价生效日，右侧浮动以此为基准'
    lab = lambda: Font(name='Arial', size=10, color='9C9C9C')
    val = lambda: Font(name='Arial', size=18, bold=True, color='1F3864')
    cen = Alignment(horizontal='center', vertical='center')
    lft = Alignment(horizontal='left', vertical='center')
    for lc, vc, label, formula, fmt, merges, align in BANNER_CARDS:
        if merges:
            for mr in merges:
                try:
                    t.merge_cells(mr)
                except Exception:
                    pass
        al = lft if align == 'left' else cen
        t[lc] = label; t[lc].font = lab(); t[lc].alignment = al
        t[vc] = formula; t[vc].font = val(); t[vc].alignment = al
        if fmt:
            t[vc].number_format = fmt
    t.row_dimensions[4].height = 16
    t.row_dimensions[5].height = 30


def finalize_view(wb, password=LEDGER_PASSWORD):
    """入账/重算后的最后一步：建看板 + 藏只读列 + 打开即重算 + 统一保护。
    必须放在 recalc 之后、保存之前——recalc 会掉隐藏标记，所以这步不能被 recalc 覆盖。
    本步用 openpyxl 保存会清掉公式缓存，靠 fullCalcOnLoad 让 Excel/WPS 打开时自动重算。"""
    build_banner(wb)
    for col in IN_HIDE_COLS:
        wb[IN_SHEET].column_dimensions[col].hidden = True
    for col in OUT_HIDE_COLS:
        wb[OUT_SHEET].column_dimensions[col].hidden = True
    for col in TODAY_HIDE_COLS:
        wb[TODAY].column_dimensions[col].hidden = True
    wb.calculation.fullCalcOnLoad = True
    protect_all(wb, password)
