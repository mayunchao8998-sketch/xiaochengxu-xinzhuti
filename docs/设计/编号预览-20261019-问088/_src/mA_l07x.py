# -*- coding: utf-8 -*-
from mA_common import *
Q = '某某钢构 本月结算多少'
def cs(t): return '<span class=cs>%s</span>' % t
def csg(t):
    a, b = t.split(' ', 1)
    return '<span class=cs style="height:auto;flex-direction:column;padding:3px 6px;line-height:1.3;text-align:center">%s<br>%s</span>' % (a, b)
def l072():
    ask = lambda chips: TOP() + '<div style="padding:40px 16px 0">' + AN(TX('你好，要查什么？') + prow(*chips)) + '</div>'
    b = ask(['今天库存多少', '本月毛利多少', '某某钢构 往来摘要'])
    a = ask(['查《销售结算规则》', '《价差口径》怎么算', '某某钢构 往来摘要'])
    rows = [pair('改前　欢迎页建议胶囊：只有问题', '改后　知识类建议胶囊带文档名', b, a), pair('改前　.lite 降级', '改后　.lite 降级', b, a, True)]
    mk('L072-建议胶囊带文档名', 'L072 欢迎页建议胶囊带文档名，缩小检索范围', '落点：欢迎页建议胶囊。知识库文档命名规范后，胶囊直接写文档名。左改前、右改后；第二排为 .lite 降级。', rows)
def l075():
    ob = '<div class=xl style="width:470px"><div class=xt><b>结算明细.xlsx</b></div><table><tr><th>单号</th><th>客户</th><th class=n>吨位</th><th class=n>金额（元）</th></tr><tr><td>JS-1012-02</td><td>某某钢构</td><td class=n>40.000</td><td class=n>138,000.00</td></tr><tr><td>JS-1012-05</td><td>某某钢构</td><td class=n>46.400</td><td class=n>160,080.00</td></tr><tr class=ft><td>合计</td><td></td><td class=n>86.400</td><td class=n>298,080.00</td></tr></table></div>'
    nb = '<div class=xl style="width:470px"><div class=xt><b>结算明细.xlsx</b></div><table><tr><th>单号</th><th>客户</th><th class=n>吨位</th><th class=n>金额（元）</th><th class=nw>出处</th></tr><tr><td>JS-1012-02</td><td>某某钢构</td><td class=n>40.000</td><td class=n>138,000.00</td><td class=nw>销售结算 JS-1012-02</td></tr><tr><td>JS-1012-05</td><td>某某钢构</td><td class=n>46.400</td><td class=n>160,080.00</td><td class=nw>销售结算 JS-1012-05</td></tr><tr class=ft><td>合计</td><td></td><td class=n>86.400</td><td class=n>298,080.00</td><td class=nw></td></tr><tr><td colspan=2 class=nw>数据截至</td><td colspan=3 class=nw>2026-10-19 09:41</td></tr></table></div>'
    pad = lambda x: '<div style="padding:12px 0">%s</div>' % x
    # 手机内：导出卡
    def ph(xl): return TOP() + UM('导出某某钢构本月结算') + AN(TX('已生成 1 个文件') + '<div style="margin:12px 0;transform-origin:0 0;transform:scale(.52);width:470px;height:110px">%s</div>' % xl + prow(('导出 Excel', True)), '查了：销售单')
    rows = [pair('改前　导出文件：无出处列、无截止时间', '改后　加出处列和「数据截至」', ph(ob), ph(nb)),
            pair('改前　.lite 降级', '改后　.lite 降级', ph(ob), ph(nb), True)]
    mk('L075-导出带出处列', 'L075 导出文件带出处列和「数据截至」', '落点：E05 表格卡导出、E01 一句话导出，Excel 离开小程序后仍可追溯。左改前、右改后（Excel 内容缩小示意）；第二排为 .lite 降级。', rows, h=2 * 890 + 130)
def l076():
    base = TOP() + UM('这张采购单能批吗')
    b = AN(TX('采购单 CG-1012-03 已审批，供应商某某钢铁已出库，价格比上周低，建议通过。'), '查了：采购单')
    a = AN(TX('采购单 CG-1012-03 已审批，<span class=mk>已撤回一句</span>价格比上周低，建议通过。'), '查了：采购单')
    b2 = AN(TX('三级螺纹 25 本周涨价 80 元。原因是钢厂检修。客户某某钢构已确认。'), '查了：周报')
    a2 = AN(TX('三级螺纹 25 本周涨价 80 元。<span class=mk>已撤回 2 句</span>'), '查了：周报')
    rows = [pair('改前　审批风险：状态词、原因类断言无据也照发', '改后　无据的整句删掉，原位留小标记', base + b, base + a),
            pair('改前　周报研判：原因类断言无据', '改后　撤句，原位留小标记', TOP() + UM('本周价格研判') + b2, TOP() + UM('本周价格研判') + a2),
            pair('改前　.lite 降级', '改后　.lite 降级', base + b, base + a, True)]
    mk('L076-无据句撤回', 'L076 非数字事实逐句找据，找不到就撤句并留小标记', '落点：全部有 AI 的岗位（闻喜库除外）。程序对状态词、客户名、单号、原因类断言逐条在工具结果里找依据，删句不由模型重写。左改前、右改后；第三排为 .lite 降级。', rows)
def l077_078():
    g = [('结算（万元）', '29.808', cs('JS-1012-02')), ('提货（吨）', '86.400', cs('CK-1012-07')), ('回款（万元）', '29.808', cs('HK-1012-01'))]
    gb = [(a, b) for a, b, _ in g]
    old = AN(TX('某某钢构本月结算已确认，提货已完成，回款已到账。') + cells(gb) + '<div class=cashrow style="margin-top:10px;display:flex"><span class=cs style="margin:0">出处 ›</span></div>', '查了：销售结算、出库')
    new = AN(TX('某某钢构本月结算已确认%s，提货已完成%s，回款已到账%s。' % (cs('销售结算 JS-1012-02 10-12'), cs('出库单 CK-1012-07 10-12'), cs('回款 HK-1012-01 10-15'))) + cells(g), '查了：销售结算、出库')
    old2 = AN(cells(gb) + '<div style="margin-top:10px"><span class=cs style="margin:0">pages/settle/index</span></div>', '查了：销售结算')
    new2 = AN(cells([(a, b, csg(t)) for (a, b, _), t in zip(g, ['销售结算 JS-1012-02', '出库单 CK-1012-07', '回款 HK-1012-01'])]), '查了：销售结算')
    base = TOP() + UM(Q)
    return base, old, new, old2, new2
def sheet(body_rows, loc, note=''):
    return sheetb('出处', body_rows, '', True)
def l079_080(base, old):
    def sh(title, rows, loc):
        return sheetb(title + '<span class=tk style="margin-left:4px">%s</span>' % loc, rows)
    ex = lambda t: '<div class=tx2 style="margin:4px 0 8px">%s</div>' % t
    exc = '第 12 行：三级螺纹 25，40.000 吨，单价 3,450.00 元，提货日 10-12，车号 晋A·**** 已核。'
    exc = '第 12 行：三级螺纹 25，提货 40.000 吨，提货日 10-12，已核。'
    old_s = sheetb('销售结算 JS-1012-02', ex('摘录：三级螺纹 25，提货 40.000 吨，入库采购价 3,347.00 元，提货日 10-12，已核。……（原文整段 480 字未截）'))
    bm = sheetb('销售结算 JS-1012-02', '<div style="margin:0 0 8px">%s</div>' % tk('表格 第 12 行') + ex(exc) + cells([('提货（吨）', '40.000'), ('入库采购价（元）', '3,347.00')]))
    kg = sheetb('结算单 JS-1012-02', '<div style="margin:0 0 8px">%s</div>' % tk('PDF 第 3 页') + ex('三级螺纹 25，提货 40.000 吨，提货日 10-12，已核。') + cells([('提货（吨）', '40.000')]))
    tx = sheetb('合同 HT-2026-018', '<div style="margin:0 0 8px">%s</div>' % tk('字符 120 至 210') + ex('先款后货，款到后三个工作日内安排提货。'))
    return old_s, bm, kg, tx
def main():
    l072(); l075(); l076()
    base, old, new, old2, new2 = l077_078()
    old_s, bm, kg, tx = l079_080(base, old)
    # 出处合并一张：077/078 + 079/080
    rows = [pair('改前　出处堆在末尾；标题是页面路径', 'L078 出处挂在句子上，L077 标题写单据类型＋单号＋日期', base + old, base + new),
            pair('改前　数格只有一个出处入口', 'L078 数格每格挂各自的胶囊（单据类型＋单号）', TOP() + UM(Q) + old2, TOP() + UM(Q) + new2),
            pair('改前　L079 业务经理点开：摘录整段、不限长', 'L079、L080 业务经理：摘录 ≤150 字，可看入库采购价；表格行号定位', base + new, base + new, False, old_s, bm),
            pair('L080 库管：PDF 用页码；进价字段不显示', 'L080 纯文本用字符区间', base + new, base + new, False, kg, tx),
            pair('改前　.lite 降级', '改后　.lite 降级', base + old, base + new, True)]
    mk('L077-080-出处命名挂句与摘录定位', 'L077～L080 出处：命名、挂句挂格、摘录限长按岗位过滤、定位三种', '落点：AI 页回答渲染、出处胶囊及点开半屏。左改前、右改后；半屏中业务经理可见入库采购价，库管不显示进价。', rows)
main()
