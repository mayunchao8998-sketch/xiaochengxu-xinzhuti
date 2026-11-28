# -*- coding: utf-8 -*-
# 问907：逐格比对「入库单」「实提出库单」导出件与表2 模板（cloudfunctions/settle/iobill-tpl907.xlsx，用户给的原件）。
# 用法：python3 lab/d7907_q907_tplcmp.py 入库单.xlsx 实提出库单.xlsx [模板.xlsx]
# 规矩：数据区（第 5～14 行、表头第 2～3 行的填写格）之外，所有格的值／公式／样式／合并／列宽行高必须与模板一致；
#       数据区税额公式必须是价内拆分（入库 N =L*M/(1+M)、出库 Q =O*P/(1+P)），金额、不含税金额公式照模板同列行式；
#       数据区没填的行必须全空；样式（字体、边框、填充、对齐、数字格式）每格仍与模板同格一致；合计行公式与模板一致。
# 黄项：数据行里税率或品牌为空（取不到、留空不编，不算错，但要人看见）——逐行列出「黄 表名 第 n 行 缺 税率、品牌」。
# 末行「红项数 N　黄项数 M」（中间是全角空格）；红项数是判过不过的唯一条件（退出码只看红项），黄项数只是提示。
import io
import os
import sys

import openpyxl

HERE = os.path.dirname(os.path.abspath(__file__))
TPL = sys.argv[3] if len(sys.argv) > 3 else os.path.join(HERE, '..', 'cloudfunctions', 'settle', 'iobill-tpl907.xlsx')
bad = 0
yellow = 0


def rep(m):
    global bad
    bad += 1
    print('红', m)


def ylw(m):
    global yellow
    yellow += 1
    print('黄', m)


# 每种单：模板里的工作表名、头部填写格（标签前缀照模板）、数据列、公式（第 n 行）、合计行公式格
KINDS = {
    '入库单': dict(
        heads=['A2', 'H2', 'A3', 'H3'], cols='BCDEFGHIJKLMNOP', last='P',
        fm={'L': '=I{n}*K{n}', 'N': '=L{n}*M{n}/(1+M{n})', 'O': '=L{n}-N{n}'}, total={}, rate='M', brand='F'),
    '出库单': dict(
        heads=['A2', 'I2', 'K2', 'A3', 'I3', 'K3'], cols='BCDEFGHIJKLMNOPQRST', last='T',
        fm={'O': '=N{n}*L{n}', 'Q': '=O{n}*P{n}/(1+P{n})', 'R': '=O{n}-Q{n}'},
        total={'K15': '=SUM(K5:K14)', 'L15': '=SUM(L5:L14)', 'O15': '=SUM(O5:O14)'}, rate='P', brand='I'),
}


def sty(c):
    return tuple(repr(getattr(c, n)) for n in ('font', 'border', 'fill', 'alignment', 'number_format', 'protection'))


def cmp_sheet(tag, a, b, k):
    """a＝模板表，b＝导出表（一张页）。返回这一页填了几行数据。"""
    if sorted(map(str, a.merged_cells.ranges)) != sorted(map(str, b.merged_cells.ranges)):
        rep('%s 合并区域不同' % tag)
    if a.dimensions != b.dimensions:
        rep('%s 范围 %s≠%s' % (tag, a.dimensions, b.dimensions))
    for key, v in a.column_dimensions.items():
        if v.width != b.column_dimensions[key].width:
            rep('%s 列宽 %s' % (tag, key))
    for key, v in a.row_dimensions.items():
        if v.height != b.row_dimensions[key].height:
            rep('%s 行高 %s' % (tag, key))
    if repr(a.page_setup.__dict__) != repr(b.page_setup.__dict__) or repr(a.print_options.__dict__) != repr(b.print_options.__dict__):
        rep('%s 页面设置不同' % tag)
    kk = KINDS[k]
    data_rows = list(range(5, 15))
    filled = 0
    for row in a.iter_rows():
        for c in row:
            d = b[c.coordinate]
            r = c.row
            if sty(c) != sty(d):
                rep('%s %s 样式与模板不一致' % (tag, c.coordinate))
            in_data = (5 <= r <= 14 and c.column_letter != 'A') or c.coordinate in kk['heads']
            if in_data:
                continue
            if r in data_rows and c.column_letter == 'A':
                continue   # 序号：续页接着数，不比
            if r == 15 and c.coordinate in kk['total']:
                if d.value != kk['total'][c.coordinate] or c.value != kk['total'][c.coordinate]:
                    rep('%s 合计行 %s 公式 %r（模板 %r）' % (tag, c.coordinate, d.value, c.value))
                continue
            if c.value != d.value:
                rep('%s %s 非数据格被改：%r→%r' % (tag, c.coordinate, c.value, d.value))
    # 头部填写格：标签前缀照模板
    for h in kk['heads']:
        tv, dv = a[h].value or '', b[h].value or ''
        lab = tv.split('：')[0] + '：'
        if not isinstance(dv, str) or not dv.startswith(lab):
            rep('%s 头部 %s 标签不对：%r（模板 %r）' % (tag, h, dv, tv))
    # 数据行
    for n in data_rows:
        vals = [b['%s%d' % (c, n)].value for c in kk['cols']]
        if all(v is None or v == '' for v in vals):
            continue
        filled += 1
        lack = [nm for nm, col in (('税率', kk['rate']), ('品牌', kk['brand'])) if b['%s%d' % (col, n)].value in (None, '')]
        if lack:
            ylw('%s 第 %d 行 缺 %s' % (tag, n, '、'.join(lack)))
        for col, f in kk['fm'].items():
            if b['%s%d' % (col, n)].value != f.format(n=n):
                rep('%s %s%d 公式 %r 不合规矩 %r' % (tag, col, n, b['%s%d' % (col, n)].value, f.format(n=n)))
    # 模板第 5 行的例子数据（日期串、重量）不许漏进导出件
    for n in data_rows:
        for c in kk['cols']:
            if b['%s%d' % (c, n)].value in ('20226/10/1', '20226/10/5', 35.235, 20.322):
                rep('%s %s%d 漏进模板例子数据 %r' % (tag, c, n, b['%s%d' % (c, n)].value))
    return filled


def run(path, k):
    T = openpyxl.load_workbook(TPL)
    W = openpyxl.load_workbook(path)
    names = W.sheetnames
    pages = [n for n in names if n != 'Sheet3']
    if not names or names[-1] != 'Sheet3':
        rep('%s 末张应是模板里的 Sheet3：%s' % (k, names))
    if not pages or pages[0] != k or any(n != k and n != '%s（%d）' % (k, i + 1) for i, n in enumerate(pages)):
        rep('%s 工作表名不对：%s' % (k, names))
    tot = 0
    for n in pages:
        tot += cmp_sheet('%s/%s' % (os.path.basename(path), n), T[k], W[n], k)
    # Sheet3 与模板同
    if T['Sheet3'].dimensions != W['Sheet3'].dimensions:
        rep('%s Sheet3 被改' % k)
    print('%s：%d 页，数据 %d 行' % (os.path.basename(path), len(pages), tot))


if len(sys.argv) < 3:
    print('用法：d7907_q907_tplcmp.py 入库单.xlsx 实提出库单.xlsx [模板.xlsx]')
    sys.exit(2)
# 模板自身的公式要与「照模板」的断言一致：税额公式在模板里是 M*L／P*O（旧式），导出必须改成价内拆分——这是唯一允许的公式改动
T0 = openpyxl.load_workbook(TPL)
if T0['入库单']['N5'].value != '=M5*L5' or T0['出库单']['Q5'].value != '=P5*O5':
    rep('模板不是用户给的原件（税额公式应为 =M5*L5／=P5*O5）')
run(sys.argv[1], '入库单')
run(sys.argv[2], '出库单')
print('红项数 %d　黄项数 %d' % (bad, yellow))
sys.exit(1 if bad else 0)
