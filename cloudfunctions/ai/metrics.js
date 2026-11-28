// 2026-10-18 问089-6-01/02：经营指标表。一行一个「程序直接给成品」的数，AI 通用工具 queryMetric 照表查。
// 铁律：
//   1. 本表不建集合、不重写算法——每行只登「调哪个现有意图（assistant.answer）、从结果里取哪个数」，取数口径与原工具逐字节一致；
//   2. 能看的岗位 roles 必须与原工具的岗位表完全一致（INTENTS／finnum.ROLES）：额度给 boss、admin、sales（问736，业务经理金额全开）；业务经理可看入库采购价；库管不看成本毛利金额；客户只看自己能看的；
//   3. 同名不同数用不同 id 分开并写清口径，拿不准的不自己定口径（见各行 caliber 与末尾 SAME_NAME）；
//   4. 单位小数位：吨、万元 3 位；元 2 位加千分位；天取整；百分比 1 位。
//   新加一行：照下面的行格式登进 ROWS，lab/d2700_metric_table.js 自动出题覆盖，lab/d2701_query_metric.js 要求同时登独立对照。
const { normSpec } = require('./specs.js');

const num = v => { if (v === undefined || v === null || String(v).trim() === '') return NaN; const n = Number(String(v).replace(/,/g, '')); return Number.isFinite(n) ? n : NaN; };   // 列缺失＝没有这个数，不当 0
const R3 = v => Math.round(v * 1000) / 1000;
const R2 = v => Math.round(v * 100) / 100;
const R1 = v => Math.round(v * 10) / 10;
// 单位表：key → { 标签, 小数位, 取整函数, 展示函数 }
const UNITS = {
  ton:  { label: '吨', decimals: 3, round: R3, show: v => R3(v).toFixed(3) },
  wan:  { label: '万元', decimals: 3, round: R3, show: v => R3(v).toFixed(3) },
  yuan: { label: '元', decimals: 2, round: R2, show: v => R2(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
  yuanTon: { label: '元/吨', decimals: 2, round: R2, show: v => R2(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
  yuanDay: { label: '元/天', decimals: 2, round: R2, show: v => R2(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
  day:  { label: '天', decimals: 0, round: v => Math.round(v), show: v => String(Math.round(v)) },
  pct:  { label: '%', decimals: 1, round: R1, show: v => R1(v).toFixed(1) },
  car:  { label: '车', decimals: 0, round: v => Math.round(v), show: v => String(Math.round(v)) }   // 问089-6-01：到货车数
};
const ALL6 = ['boss', 'admin', 'keeper', 'purchase', 'sales', 'guest'];
const MONEY4 = ['boss', 'admin', 'purchase', 'sales'];   // 同 guidePrice／fnPurchase 的岗位表
// 2026-10-19 问089-6-07：经营汇总只认 period=custom 才按起止日算；此前只传 start/end，给了日期也悄悄回本周的数。有起止日就走 custom，没给仍是本周
const bizArgs = A => (A.start || A.end ? { period: 'custom', start: A.start, end: A.end } : {});
const NOKEEPER = ['boss', 'admin', 'keeper', 'purchase', 'sales'];

// ---- 取数小工具（只读原工具返回结构）----
const rowsOf = r => (r && Array.isArray(r.table) ? r.table : []);
function sumCol(r, col) {
  const t = rowsOf(r); let s = 0;
  for (let i = 0; i < t.length; i++) { const n = num(t[i][col]); if (!Number.isFinite(n)) return null; s += n; }
  return s;
}
function maxCol(r, col) {
  const t = rowsOf(r); let m = null;
  for (let i = 0; i < t.length; i++) { const n = num(t[i][col]); if (!Number.isFinite(n)) return null; m = m === null || n > m ? n : m; }
  return m === null ? 0 : m;
}
function colGroups(r, keyCol, col, k) {
  return rowsOf(r).map(x => ({ key: String(x[keyCol]), value: num(x[col]) / (k || 1) })).filter(g => Number.isFinite(g.value));
}
const dd = (r, f) => { const d = r && r.data; if (!d) return null; const v = f(d); return Number.isFinite(Number(v)) && v !== null && v !== undefined && v !== '' ? Number(v) : null; };
const cashOf = (r, k) => (r && r.cash && Number.isFinite(Number(r.cash[k])) ? Number(r.cash[k]) / 10000 : null);
const grp = (r, f) => ((r && r.data && r.data.groups) || []).map(g => ({ key: String(g.key), value: f(g) })).filter(g => Number.isFinite(g.value));

// 毛利页表格按「项目」取值；「待核」「—」这类非数字＝没有这个数
const myCell = (r, name) => { const x = rowsOf(r).filter(t => t['项目'] === name)[0]; if (!x) return null; const n = num(x['值']); return Number.isFinite(n) ? n : null; };
// 问089-5-04：月末试结只读结果登表。三口径 × 销售收入、采购成本、运费 = 9 行，再加差异合计、迟到发票张数。岗位同 api actQMonthTrial（运维，或不挂单位的公司领导；分公司领导由 fnMonthTrial 再拒）。金额口径，没有毛利
function monthTrialRows() {
  const kinds = [['sale', '销售收入'], ['buy', '采购成本'], ['freight', '运费']], cal = [['occ', '发生日', '按单据发生日（出库、入库日）计入当月'], ['recv', '收到日', '按发票或结算收到日计入当月'], ['adj', '调整后入账', '发生日、收到日取较晚者后计入当月']];
  const out = [];
  kinds.forEach(k => cal.forEach(c => {
    out.push({ id: 'mt_' + k[0] + '_' + c[0], name: '月末试结 ' + k[1] + '（' + c[1] + '）', unit: 'wan', roles: ['boss', 'admin'], month: true,
      alias: { boss: ['试结' + k[1] + c[1]], admin: ['试结' + k[1] + c[1]] },
      caliber: '月末试结只读结果（不写库、金额口径、不含毛利）：' + k[1] + '，' + c[2] + '；month 不填取当月；只算山晋国贸这本账',
      intent: 'fnMonthTrial', args: A => ({ month: A.month }),
      pick: r => { const x = r && r.data && Array.isArray(r.data.rows) ? r.data.rows.filter(t => t.name === k[1])[0] : null; return x && Number.isFinite(Number(x[c[0]])) ? Number(x[c[0]]) / 10000 : null; } });
  }));
  out.push({ id: 'mt_diff_wan', name: '月末试结 差异合计', unit: 'wan', roles: ['boss', 'admin'], month: true,
    alias: { boss: ['试结差异', '迟到发票差异'], admin: ['试结差异'] },
    caliber: '月末试结差异单（迟到发票、迟到结算、采购入库未收票、销售出库未结算、跨月结算）金额合计（万元）；month 不填取当月',
    intent: 'fnMonthTrial', args: A => ({ month: A.month }), pick: r => dd(r, d => d.diffAmount / 10000) });
  out.push({ id: 'mt_late_invoices', name: '月末试结 迟到发票张数', unit: 'car', roles: ['boss', 'admin'], month: true,
    alias: { boss: ['迟到发票'], admin: ['迟到发票'] },
    caliber: '以前月入库、本月才收到发票的单数；month 不填取当月', intent: 'fnMonthTrial', args: A => ({ month: A.month }), pick: r => dd(r, d => d.lateInvoices) });
  return out;
}

// ---- 指标表 ----
// 行格式：
//   id 英文标识；name 中文名；alias 各岗位叫法（只登能看的岗位）；caliber 口径；dims 可拆维度（只登原算法真支持的）；aggs 拆维度时允许的汇总方式
//   unit 单位键；roles 能看的岗位；intent／args(A) 背后调用的现有意图和参数；need 必填参数；range 'start,end'／'from,to' 的日期参数名（可缺省 opt、必填 need）
//   pick(r,A) 从原工具结果取数（单位换算后，null＝原工具没给数）；groups(r,A) 按维度拆的明细
const ROWS = [
  { id: 'stock_tons', name: '在库吨', unit: 'ton', roles: NOKEEPER,
    alias: { boss: ['在库吨数', '库存吨', '现有库存'], admin: ['在库吨数', '库存吨'], keeper: ['库存', '在库多少吨'], purchase: ['库存吨', '在库吨数'], sales: ['库存吨', '在库吨数', '我能卖多少'] },
    caliber: '本公司在库结存（库存在领导审批完才核减；未来单不算在库），按规格列；业务经理只算自己名下，分公司领导只算本单位',
    dims: ['spec'], aggs: ['sum', 'max', 'min', 'avg'], intent: 'stock', args: A => ({ spec: A.spec }),
    pick: r => sumCol(r, '在库吨'), groups: r => colGroups(r, '规格', '在库吨') },
  { id: 'stock_spot_guest', name: '现货吨（可售）', unit: 'ton', roles: ['guest'],
    alias: { guest: ['现货', '库存', '有多少货', '现货吨'] },
    caliber: '客户可见的现货吨数（客户版现货，与内部「在库吨」是两个数：这里只给客户能买的现货，不含内部库龄、成本）',
    dims: ['spec'], aggs: ['sum', 'max', 'min', 'avg'], intent: 'stock', args: A => ({ spec: A.spec }),
    pick: r => sumCol(r, '现货吨'), groups: r => colGroups(r, '规格', '现货吨') },
  { id: 'hold_age_days', name: '库龄（最久）', unit: 'day', roles: NOKEEPER,
    alias: { boss: ['压了多久', '最老库龄'], admin: ['压了多久', '最老库龄'], keeper: ['压了多久', '库龄'], purchase: ['压了多久', '库龄'], sales: ['压了多久', '库龄'] },
    caliber: '在库货按先进先出的最老一批算库龄（天）；多个规格取最大',
    dims: ['spec'], aggs: ['max', 'min', 'avg'], intent: 'holding', args: A => ({ spec: A.spec }),
    pick: r => maxCol(r, '最久库龄天'), groups: r => colGroups(r, '规格', '最久库龄天') },
  { id: 'hold_amount_wan', name: '在库压款', unit: 'wan', roles: MONEY4,
    alias: { boss: ['压款', '资金占用', '压了多少钱'], admin: ['压款', '资金占用'], purchase: ['压款', '库存资金占用'], sales: ['压款', '库存资金占用'] },
    caliber: '在库货按先进先出成本合计（万元），分公司／科室领导只认周快照的压款；与「库存货值 stock_value_wan」同取数 stockBySpec.cost，拆分后应相等',
    dims: ['spec'], aggs: ['sum', 'max', 'min', 'avg'], intent: 'holding', args: A => ({ spec: A.spec }),
    pick: r => sumCol(r, '压款万元'), groups: r => colGroups(r, '规格', '压款万元') },
  { id: 'hold_perday_yuan', name: '库存每天多花（库龄成本）', unit: 'yuanDay', roles: MONEY4,
    alias: { boss: ['每天多花多少', '压库每天成本'], admin: ['每天多花多少'], purchase: ['每天多花多少', '压库每天成本'], sales: ['每天多花多少'] },
    caliber: '在库吨 × 库龄成本日率（0.45 元/吨/天），按规格列；合计为各规格之和',
    dims: ['spec'], aggs: ['sum', 'max', 'min', 'avg'], intent: 'holding', args: A => ({ spec: A.spec }),
    pick: r => sumCol(r, '每天多花元'), groups: r => colGroups(r, '规格', '每天多花元') },
  { id: 'guide_price', name: '指导价（建龙价）', unit: 'yuanTon', roles: MONEY4, need: ['spec'],
    alias: { boss: ['建龙价', '今天指导价'], admin: ['建龙价', '今天指导价'], purchase: ['建龙价', '今天指导价', '报价'], sales: ['建龙价', '今天指导价', '挂牌价'] },
    caliber: '建龙每日报价（给我们的价）；客户、库管不给。采购价 = 指导价 − 价差（价差 103 = 93 到太原运费 + 10 让价）',
    intent: 'guidePrice', args: A => ({ spec: A.spec }),
    pick: r => { const t = rowsOf(r); return t.length ? num(t[0]['指导价（元/吨）']) : null; } },
  { id: 'purchase_price', name: '采购价', unit: 'yuanTon', roles: MONEY4, need: ['spec'],
    alias: { boss: ['进价', '今天采购价'], admin: ['进价', '今天采购价'], purchase: ['进价', '今天采购价'], sales: ['进价', '今天采购价', '入库采购价'] },
    caliber: '今天价格库当日采购价 = 指导价 − 当期价差（一般 103）；业务经理可看入库采购价；成品工具 fnPurchase 的数，与 guidePrice 表里的「采购价」列同源',
    intent: 'fnPurchase', args: A => ({ spec: A.spec }), pick: r => dd(r, d => d.purchase) },
  { id: 'breakeven_fifo', name: '保本价（先进先出）', unit: 'yuanTon', roles: MONEY4, need: ['spec'],
    alias: { boss: ['保本价', '保本'], admin: ['保本价', '保本'], purchase: ['保本价', '保本'], sales: ['保本价', '保本'] },
    caliber: '先进先出最老一批成本 + 库龄成本（带运费时加运费）；该岗位无分批成本时不给保本价（问770，成品工具 fnBreakevenFifo）',
    intent: 'fnBreakevenFifo', args: A => ({ spec: A.spec, freight: A.freight }), pick: r => dd(r, d => d.cost) },
  { id: 'quote_room', name: '报价每吨空间', unit: 'yuanTon', roles: MONEY4, need: ['spec', 'quote'],
    alias: { boss: ['报价空间', '这个价赚多少'], admin: ['报价空间'], purchase: ['报价空间', '这个价赚多少'], sales: ['报价空间', '这个价赚多少'] },
    caliber: '报价 − 先进先出保本价（含运费），每吨；负数＝亏本，亏本单事前可以拦、须领导确认，成交后只能记账（成品工具 fnQuoteRoom）',
    intent: 'fnQuoteRoom', args: A => ({ spec: A.spec, quote: A.quote, concede: A.concede, tons: A.tons, freight: A.freight }), pick: r => dd(r, d => d.room) },
  { id: 'hold_interest', name: '压库利息', unit: 'yuan', roles: MONEY4, need: ['days'],
    alias: { boss: ['压 N 天利息', '库存利息'], admin: ['压 N 天利息'], purchase: ['压 N 天利息', '库存利息'], sales: ['压 N 天利息', '库存利息'] },
    caliber: '吨数 × 0.45 元/吨/天 × 天数；吨数用您给的或该规格在库吨（成品工具 fnHoldInterest）；须给 tons 或 spec',
    intent: 'fnHoldInterest', args: A => ({ spec: A.spec, tons: A.tons, days: A.days }), pick: r => dd(r, d => d.interest) },
  { id: 'loss_pnl', name: '现在卖的盈亏', unit: 'yuan', roles: ['boss', 'admin', 'purchase', 'sales'], need: ['spec', 'tons', 'quote'],
    alias: { boss: ['亏不亏', '这单赚亏'], admin: ['亏不亏', '这单赚亏'], purchase: ['亏不亏', '这单赚亏'], sales: ['亏不亏', '这单赚亏'] },
    caliber: '按先进先出成本，现在按报价卖出的合计盈亏（负数＝亏本，须领导确认）；库管、客户不给（业务经理问736 起可看）（成品工具 fnLossJudge）',
    intent: 'fnLossJudge', args: A => ({ spec: A.spec, tons: A.tons, quote: A.quote, freight: A.freight }), pick: r => dd(r, d => d.pnl) },
  { id: 'credit_limit', name: '公司预付额度', unit: 'wan', roles: ['boss', 'admin', 'sales'],
    alias: { boss: ['额度', '预付额度'], admin: ['额度', '预付额度'], sales: ['额度', '预付额度'] },
    caliber: '公司在建龙的预付额度（万元）；给两类领导、运维和业务经理（问736，只读），物采、库管、客户不给；分公司／科室领导由原工具拒答；业务经理同领导的单位判据',
    intent: 'credit', args: () => ({}), pick: r => cashOf(r, 'limit') },
  { id: 'credit_used', name: '预付额度已用', unit: 'wan', roles: ['boss', 'admin', 'sales'],
    alias: { boss: ['额度已用', '用了多少额度'], admin: ['额度已用'], sales: ['额度已用', '用了多少额度'] },
    caliber: '预付额度已占用的万元数（预付给建龙的占用，不含客户应收款）；岗位同 credit_limit',
    intent: 'credit', args: () => ({}), pick: r => cashOf(r, 'used') },
  { id: 'cash_left', name: '可用现金（预付额度剩余）', unit: 'wan', roles: ['boss', 'admin', 'sales'],
    alias: { boss: ['可用现金', '还能付多少'], admin: ['可用现金', '还能付多少'], sales: ['可用现金', '还能付多少'] },
    caliber: '可用 = 额度 − 已用（万元，成品工具 fnCash）；这里只取剩余数，不做「够不够」判断',
    intent: 'fnCash', args: () => ({ amountWan: 1 }), pick: r => cashOf(r, 'left') },
  { id: 'biz_sale_tons', name: '销售吨（经营汇总）', unit: 'ton', roles: ['boss', 'admin', 'sales'], range: 'start,end',   // 问737：业务经理只算本人名下
    alias: { boss: ['卖了多少吨', '本周销售吨'], admin: ['卖了多少吨', '本周销售吨'], sales: ['名下本周销售吨'] },
    caliber: '经营汇总（与看板同口径）窗口内出库销售吨；不给日期取本周；与 margin_tons（毛利窗口的销售吨）是两个入口，窗口不同数可不同',
    intent: 'bizSummary', args: bizArgs, pick: r => dd(r, d => d.saleW) },
  { id: 'biz_sale_wan', name: '销售额（经营汇总）', unit: 'wan', roles: ['boss', 'admin', 'sales'], range: 'start,end',
    alias: { boss: ['卖了多少钱', '本周销售额'], admin: ['卖了多少钱', '本周销售额'], sales: ['名下本周销售额'] },
    caliber: '经营汇总窗口内销售额（万元）；默认本周',
    intent: 'bizSummary', args: bizArgs, pick: r => dd(r, d => d.sale / 10000) },
  { id: 'biz_gross_wan', name: '毛利（经营汇总）', unit: 'wan', roles: ['boss', 'admin', 'sales'], range: 'start,end',
    alias: { boss: ['本周毛利', '周报毛利'], admin: ['本周毛利', '周报毛利'], sales: ['名下本周毛利'] },
    caliber: '经营汇总窗口内毛利（万元），看板毛利口径 FIFO；与 margin_gross_wan 同名不同数（窗口默认不同：这里本周，那里本月 1 日到今天），问毛利多少优先用 margin_gross_wan',
    intent: 'bizSummary', args: bizArgs, pick: r => dd(r, d => d.gross / 10000) },
  { id: 'biz_in_tons', name: '进货吨（经营汇总）', unit: 'ton', roles: ['boss', 'admin'], range: 'start,end',
    alias: { boss: ['进了多少吨', '本周进货吨'], admin: ['进了多少吨', '本周进货吨'] },
    caliber: '经营汇总窗口内采购入库吨',
    intent: 'bizSummary', args: bizArgs, pick: r => dd(r, d => d.inW) },
  { id: 'biz_gross_diff_wan', name: '毛利比上期多（少）', unit: 'wan', roles: ['boss', 'admin', 'sales'], range: 'start,end',
    alias: { boss: ['毛利差额', '比上期毛利多少'], admin: ['毛利差额'], sales: ['名下毛利差额'] },
    caliber: '本期毛利 − 上期同长度毛利（万元，正＝多，负＝少），同口径同窗口（成品工具 fnWeekDiff）',
    intent: 'fnWeekDiff', args: A => ({ start: A.start, end: A.end }), pick: r => dd(r, d => d.diff && d.diff.gross && d.diff.gross.d / 10000) },
  { id: 'margin_tons', name: '销售吨（毛利窗口）', unit: 'ton', roles: ['boss', 'admin', 'sales'], range: 'from,to',
    alias: { boss: ['毛利窗口销售吨'], admin: ['毛利窗口销售吨'], sales: ['我卖了多少吨', '毛利窗口销售吨'] },
    caliber: '毛利窗口内销售吨（FIFO）；业务经理只算自己名下；不给日期取本月 1 日到今天',
    dims: ['spec', 'party'], aggs: ['sum', 'max', 'min', 'avg'], intent: 'margin', args: A => ({ groupBy: A.by, from: A.from, to: A.to, spec: A.spec }),
    pick: r => dd(r, d => d.tons), groups: r => grp(r, g => g.tons) },
  { id: 'margin_sale_wan', name: '销售额（毛利窗口）', unit: 'wan', roles: ['boss', 'admin', 'sales'], range: 'from,to',
    alias: { boss: ['毛利窗口销售额'], admin: ['毛利窗口销售额'], sales: ['我卖了多少钱', '毛利窗口销售额'] },
    caliber: '毛利窗口内销售额（万元，FIFO 口径同窗口）；岗位范围同 margin_tons',
    dims: ['spec', 'party'], aggs: ['sum', 'max', 'min', 'avg'], intent: 'margin', args: A => ({ groupBy: A.by, from: A.from, to: A.to, spec: A.spec }),
    pick: r => dd(r, d => d.sale / 10000), groups: r => grp(r, g => g.sale / 10000) },
  { id: 'margin_gross_wan', name: '毛利（FIFO）', unit: 'wan', roles: ['boss', 'admin', 'sales'], range: 'from,to',
    alias: { boss: ['毛利', '赚了多少', '利润'], admin: ['毛利', '赚了多少', '利润'], sales: ['我的毛利', '毛利', '赚了多少'] },
    caliber: '看板毛利一律 FIFO（万元），负数＝亏；业务经理只算自己名下；与 biz_gross_wan 窗口默认不同',
    dims: ['spec', 'party'], aggs: ['sum', 'max', 'min', 'avg'], intent: 'margin', args: A => ({ groupBy: A.by, from: A.from, to: A.to, spec: A.spec }),
    pick: r => dd(r, d => d.gross / 10000), groups: r => grp(r, g => g.gross / 10000) },
  { id: 'margin_rate', name: '毛利率（FIFO）', unit: 'pct', roles: ['boss', 'admin', 'sales'], range: 'from,to',
    alias: { boss: ['毛利率'], admin: ['毛利率'], sales: ['毛利率', '我的毛利率'] },
    caliber: '毛利 ÷ 销售额（FIFO 口径），百分数；拆维度时明细也是各组自己的毛利率，合计取总体',
    dims: ['spec', 'party'], aggs: [], intent: 'margin', args: A => ({ groupBy: A.by, from: A.from, to: A.to, spec: A.spec }),
    pick: r => dd(r, d => d.rate), groups: r => grp(r, g => (g.sale > 0 ? g.gross / g.sale * 100 : NaN)) },
  { id: 'margin_cmp_diff_wan', name: '毛利两段对比（差额）', unit: 'wan', roles: ['boss', 'admin', 'sales'], range: 'start,end', rangeNeed: true,
    alias: { boss: ['毛利比前一段', '两段毛利对比'], admin: ['毛利比前一段'], sales: ['毛利比前一段', '两段毛利对比'] },
    caliber: '起止日期内毛利 − 紧邻前一段同长度毛利（万元，FIFO；规格可指定 spec，多个规格用逗号隔开，成品工具 fnMarginCmp）',
    intent: 'fnMarginCmp', args: A => ({ start: A.start, end: A.end, specs: A.spec }), pick: r => dd(r, d => d.diff / 10000) },
  { id: 'stock_value_wan', name: '库存货值（FIFO）', unit: 'wan', roles: MONEY4,
    alias: { boss: ['库存货值', '库存值多少钱'], admin: ['库存货值'], purchase: ['库存货值', '库存值多少钱'], sales: ['库存货值'] },
    caliber: '在库货按先进先出成本合计（万元，同看板压款取数 stockBySpec.cost）；分公司／科室领导只认周快照压款；与 hold_amount_wan 同源',
    intent: 'fnStockValue', args: A => ({ spec: A.spec }),
    pick: r => { const v = dd(r, d => d.value / 10000); return v !== null ? v : sumCol(r, '压款万元'); } },
  { id: 'price_change', name: '价格涨跌', unit: 'yuanTon', roles: ALL6, need: ['spec'], range: 'from,to',
    alias: { boss: ['涨了多少', '涨跌'], admin: ['涨了多少', '涨跌'], keeper: ['涨了多少', '涨跌'], purchase: ['涨了多少', '涨跌'], sales: ['涨了多少', '涨跌'], guest: ['涨了多少', '涨跌', '价格变化'] },
    caliber: '区间内指导价涨跌额（元/吨，正＝涨）；库管、客户只给涨跌额，不给任何一天的绝对价；不给日期取近 30 天',
    intent: 'priceHistory', args: A => ({ spec: A.spec, from: A.from, to: A.to }), pick: r => dd(r, d => d.chg) },
  // ---- 问089-6-01 补登（方案列的经营数里表中漏的；同名不同数分 id，口径写明）----
  { id: 'runout_days', name: '预计可撑天', unit: 'day', roles: ['boss', 'admin', 'keeper', 'purchase', 'sales'], need: ['spec'],
    alias: { boss: ['能撑几天', '撑几天'], admin: ['能撑几天'], keeper: ['能撑几天', '撑几天'], purchase: ['能撑几天', '撑几天'], sales: ['能撑几天', '撑几天'] },
    caliber: '在库吨 ÷ 近 14 天（含今天）日均出库吨；近 14 天没有出库或在库为 0 时算不出，不给 0 天',
    intent: 'runout', args: A => ({ spec: A.spec }),
    pick: r => { const t = rowsOf(r)[0]; return t && num(t['在库吨']) > 0 && num(t['近14天日均出库吨']) > 0 ? num(t['预计可撑天']) : null; } },
  { id: 'runout_daily_tons', name: '近14天日均出库吨', unit: 'ton', roles: ['boss', 'admin', 'keeper', 'purchase', 'sales'], need: ['spec'],
    alias: { boss: ['日均出库'], admin: ['日均出库'], keeper: ['日均出库'], purchase: ['日均出库'], sales: ['日均出库'] },
    caliber: '近 14 天（今天往前数 14 个自然日，含今天）该规格出库、直发吨数合计 ÷ 14',
    intent: 'runout', args: A => ({ spec: A.spec }), pick: r => { const t = rowsOf(r)[0]; return t ? num(t['近14天日均出库吨']) : null; } },
  { id: 'price_spread', name: '价差', unit: 'yuanTon', roles: MONEY4, need: ['spec'],
    alias: { boss: ['价差', '当期价差'], admin: ['价差', '当期价差'], purchase: ['价差', '当期价差'], sales: ['价差', '当期价差'] },
    caliber: '指导价（建龙价）− 采购价；一般 103（93 到太原运费 + 10 让价），以价格库当期为准',
    intent: 'guidePrice', args: A => ({ spec: A.spec }),
    pick: r => { const t = rowsOf(r)[0]; if (!t) return null; const g = num(t['指导价（元/吨）']), p = num(t['采购价（元/吨）']); return Number.isFinite(g) && Number.isFinite(p) ? R2(g - p) : null; } },
  { id: 'arrive_cars', name: '到货车数', unit: 'car', roles: ['boss', 'admin', 'keeper', 'purchase'], range: 'from,to',
    alias: { boss: ['到了几车', '到货车数'], admin: ['到了几车'], keeper: ['到了几车', '到货车数'], purchase: ['到了几车', '到货车数'] },
    caliber: '某一天（取止日，不给取今天）入库单的车数；分公司／科室领导由原工具拒答',
    intent: 'arrivals', args: A => ({ date: A.to || A.from }), pick: r => dd(r, d => d.cars) },
  { id: 'arrive_tons', name: '到货吨', unit: 'ton', roles: ['boss', 'admin', 'keeper', 'purchase'], range: 'from,to',
    alias: { boss: ['到货吨', '今天到了多少吨'], admin: ['到货吨'], keeper: ['到货吨'], purchase: ['到货吨'] },
    caliber: '某一天（取止日，不给取今天）入库单的吨数合计；与 biz_in_tons（经营汇总窗口进货吨）窗口不同，数可不同',
    intent: 'arrivals', args: A => ({ date: A.to || A.from }), pick: r => dd(r, d => d.tons) },
  { id: 'my_sale_tons', name: '名下销售吨', unit: 'ton', roles: ['boss', 'admin', 'sales'], range: 'start,end',
    alias: { boss: ['名下销售吨'], admin: ['名下销售吨'], sales: ['我的销售吨', '名下销售吨'] },
    caliber: '毛利页（myProfit）窗口内名下销售吨，业务经理只算自己；默认本周；与 margin_tons（毛利窗口）窗口默认不同',
    intent: 'myProfit', args: bizArgs, pick: r => myCell(r, '销售吨') },
  { id: 'my_sale_wan', name: '名下销售额', unit: 'wan', roles: ['boss', 'admin', 'sales'], range: 'start,end',
    alias: { boss: ['名下销售额'], admin: ['名下销售额'], sales: ['我的销售额', '名下销售额'] },
    caliber: '毛利页窗口内名下销售额（万元）；成本核算未就绪时不报（给不出数）',
    intent: 'myProfit', args: bizArgs, pick: r => myCell(r, '销售额万元') },
  { id: 'my_cost_wan', name: '名下成本', unit: 'wan', roles: ['boss', 'admin', 'sales'], range: 'start,end',
    alias: { boss: ['名下成本'], admin: ['名下成本'], sales: ['我的成本', '名下成本'] },
    caliber: '毛利页窗口内名下销售的先进先出成本（万元）；成本核算未就绪时给不出数',
    intent: 'myProfit', args: bizArgs, pick: r => myCell(r, '成本万元') },
  { id: 'my_gross_wan', name: '名下毛利（FIFO）', unit: 'wan', roles: ['boss', 'admin', 'sales'], range: 'start,end',
    alias: { boss: ['名下毛利'], admin: ['名下毛利'], sales: ['我的毛利', '名下毛利'] },
    caliber: '毛利页窗口内名下毛利（万元，先进先出）；成本核算未就绪时给不出数；与 margin_gross_wan 同名不同入口',
    intent: 'myProfit', args: bizArgs, pick: r => myCell(r, '毛利万元') }
].concat(monthTrialRows());
const BY_ID = {};
ROWS.forEach(x => { BY_ID[x.id] = x; });

// 同名不同数登记（只记录，口径由用户定）
const SAME_NAME = [
  { name: '毛利', ids: ['biz_gross_wan', 'margin_gross_wan', 'margin_cmp_diff_wan'], note: '经营汇总默认本周，毛利工具默认本月 1 日到今天；窗口相同时是否应相等，待审核核' },
  { name: '压款／货值', ids: ['hold_amount_wan', 'stock_value_wan'], note: '同取数 stockBySpec.cost；分公司领导路径都落到周快照压款' },
  { name: '销售吨／销售额', ids: ['biz_sale_tons', 'margin_tons', 'my_sale_tons', 'biz_sale_wan', 'margin_sale_wan', 'my_sale_wan'], note: '经营汇总（默认本周）、毛利窗口（默认本月 1 日到今天）、毛利页名下（默认本周），窗口默认不同；问销售多少先看问句的时间窗' },
  { name: '进货吨／到货吨', ids: ['biz_in_tons', 'arrive_tons'], note: '经营汇总窗口进货吨 vs 某一天到货入库吨' },
  { name: '在库吨／现货吨', ids: ['stock_tons', 'stock_spot_guest'], note: '内部结存 vs 客户版可售现货' }
];

const visible = role => ROWS.filter(x => x.roles.indexOf(role) >= 0);
function aliasOf(row, role) { return [row.name].concat((row.alias && row.alias[role]) || []); }

function bigrams(s) { const t = String(s || '').replace(/\s+/g, ''); const o = {}; for (let i = 0; i < t.length - 1; i++) o[t.slice(i, i + 2)] = 1; if (t.length === 1) o[t] = 1; return o; }
function nearOf(q, role, n) {
  const qb = bigrams(q), vis = visible(role);
  const sc = vis.map((row, i) => {
    let best = 0;
    aliasOf(row, role).concat([row.id]).forEach(a => { const ab = bigrams(a); let h = 0; Object.keys(qb).forEach(k => { if (ab[k]) h++; }); const s = h / (Math.max(1, Object.keys(ab).length) + Object.keys(qb).length - h); if (s > best) best = s; });
    return { row, s: best, i };
  });
  sc.sort((a, b) => b.s - a.s || a.i - b.i);
  return sc.slice(0, n).map(x => ({ id: x.row.id, name: x.row.name }));
}
function findRow(q, role) {
  const s = String(q || '').trim();
  if (BY_ID[s]) return BY_ID[s];
  const vis = visible(role);
  for (let i = 0; i < vis.length; i++) if (aliasOf(vis[i], role).indexOf(s) >= 0) return vis[i];
  return null;
}

const REFUSE = () => ({ text: '这一项看不了。', table: [], refused: true });
const BAD = (code, text) => ({ text, table: [], error: code });
const AGG = { sum: a => a.reduce((s, x) => s + x, 0), max: a => Math.max.apply(null, a), min: a => Math.min.apply(null, a), avg: a => a.reduce((s, x) => s + x, 0) / a.length };

// 2026-10-19 问089-6-07：毛利三个入口（经营汇总／毛利窗口／两段对比）窗口默认不同、分 id 保留；回答必带窗口，由程序在出口补（不进守则、不加示范）
const WIN_IDS = ['biz_gross_wan', 'margin_gross_wan', 'margin_cmp_diff_wan'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function windowOf(row, A, r, today) {
  const d = (r && r.data) || {};
  let f = '', t = '', pf = '', pt = '';
  if (DATE_RE.test(String(d.from || '')) && DATE_RE.test(String(d.to || ''))) { f = d.from; t = d.to; if (row.id === 'margin_cmp_diff_wan' && DATE_RE.test(String(d.pf || '')) && DATE_RE.test(String(d.pt || ''))) { pf = d.pf; pt = d.pt; } }
  else {
    const m = String((r && r.text) || '').match(/(\d{4}-\d{2}-\d{2}) 至 (\d{4}-\d{2}-\d{2})/);
    if (m) { f = m[1]; t = m[2]; }
    else if (row.range) { const ks = row.range.split(','); f = A[ks[0]] || ''; t = A[ks[1]] || ''; }   // 审核 10-19：回包和问句都没有起止日就不补窗口句，不按「本月 1 日」去猜（经营汇总默认是本周）
  }
  if (!DATE_RE.test(f) || !DATE_RE.test(t)) return null;
  return pf ? { from: f, to: t, prevFrom: pf, prevTo: pt } : { from: f, to: t };
}
const dayCN = (s, yr) => { const p = String(s).split('-'); return (p[0] !== yr ? Number(p[0]) + '年' : '') + Number(p[1]) + '月' + Number(p[2]) + '日'; };
// 出口句：只认本轮真查到的毛利窗口（从调用记录取，不是新数）；同一窗口不重复
function windowNote(me, outs, today, text) {
  if (!me || !me.role || me.role === 'guest') return '';
  const yr = String(today || '').slice(0, 4), seen = {}, parts = [];
  (outs || []).forEach(x => {
    const r = x && x.tool === 'queryMetric' && !x.denied && x.result;
    if (!r || r.noData === true || r.value === null || r.value === undefined || !r.window || WIN_IDS.indexOf(r.metric) < 0 || BY_ID[r.metric].roles.indexOf(me.role) < 0) return;
    const w = r.window, k = r.metric + '|' + w.from + '|' + w.to;
    if (seen[k]) return; seen[k] = 1;
    const tx = String(text || '');
    if ((tx.indexOf(dayCN(w.from, yr)) >= 0 || tx.indexOf(w.from) >= 0) && (tx.indexOf(dayCN(w.to, yr)) >= 0 || tx.indexOf(w.to) >= 0)) return;   // 回答里已经写明这个窗口的起止日
    parts.push(r.name + ' ' + dayCN(w.from, yr) + '至' + dayCN(w.to, yr) + (w.prevFrom ? '，对比 ' + dayCN(w.prevFrom, yr) + '至' + dayCN(w.prevTo, yr) : ''));
  });
  return parts.length ? '（统计窗口：' + parts.join('；') + '）' : '';
}

// 入口：queryMetric。H = { answer, normDate, INTENTS }
async function query(me, args, today, env, H) {
  args = args || {};
  if (!me || me.role === 'wenxi' || !me.role) return REFUSE();
  const m = typeof args.metric === 'string' ? args.metric.trim() : '';
  if (!m || m.length > 60) return BAD('metric', '请说清要查哪个指标。');
  const row = findRow(m, me.role);
  if (!row) {
    // 不在表里、或不是本岗位能看的叫法：只回本岗位能看的最接近的 2～3 个
    if (BY_ID[m] && BY_ID[m].roles.indexOf(me.role) < 0) return REFUSE();
    return { notFound: true, near: nearOf(m, me.role, 3), text: '表里没有这个指标。', table: [] };
  }
  if (row.roles.indexOf(me.role) < 0) return REFUSE();
  // 再按原工具自己的岗位表挡一次（INTENTS 以后收紧，这里自动跟着收；两道都过才调原算法）
  if (H.INTENTS && H.INTENTS[row.intent] && H.INTENTS[row.intent].roles.indexOf(me.role) < 0) return REFUSE();
  const A = {};
  // 问089-6 第六节：返回两档，brief（默认）只给名称、数、单位、截至日、窗口；full 才带口径全文与小数位
  const detailRaw = args.detail === undefined || args.detail === null || args.detail === '' ? 'brief' : String(args.detail);
  if (detailRaw !== 'brief' && detailRaw !== 'full') return BAD('detail', '详细程度只能是 brief（简要）或 full（详细）。');
  const full = detailRaw === 'full';
  // 维度
  const by = args.by === undefined || args.by === null || args.by === '' ? '' : String(args.by);
  if (by && (row.dims || []).indexOf(by) < 0) return BAD('by', '这个指标不能按「' + by.slice(0, 12) + '」拆。可拆：' + ((row.dims || []).join('、') || '无') + '。');
  const agg = args.agg === undefined || args.agg === null || args.agg === '' ? '' : String(args.agg);
  if (agg && (!by || (row.aggs || []).indexOf(agg) < 0)) return BAD('agg', '这个指标不支持这种汇总方式。');
  A.by = by;
  // 日期
  const rg = args.range && typeof args.range === 'object' ? args.range : null;
  if (rg && !row.range) return BAD('range', '这个指标不按日期区间查。');
  if (row.range) {
    const ks = row.range.split(',');
    const f = rg ? (rg.from || rg.start || '') : '', t = rg ? (rg.to || rg.end || '') : '';
    const f1 = f ? H.normDate(f, today, 'start') : '', t1 = t ? H.normDate(t, today, 'end') : '';
    if ((f && !f1) || (t && !t1) || (f1 && t1 && f1 > t1)) return BAD('range', '日期区间不对（要真实日期，起日不晚于止日）。');
    if (row.rangeNeed && !(f1 && t1)) return { text: '请给起止日期。', table: [], needParams: ['range'] };
    if ((f1 && !t1) || (!f1 && t1)) return BAD('range', '日期区间要同时给起止。');
    if (f1) { A[ks[0]] = f1; A[ks[1]] = t1; }
  }
  // 普通参数（先过类型）
  if (args.spec !== undefined && args.spec !== null && args.spec !== '') { const s = normSpec(String(args.spec).slice(0, 60)); if (!s) return BAD('spec', '规格没认出来。'); A.spec = s; }
  if (args.month !== undefined && args.month !== null && args.month !== '') {
    if (!row.month) return BAD('month', '这个指标不按月份查。');
    const mo = String(args.month).trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mo)) return BAD('month', '月份格式不对（要 2026-10 这样）。');
    A.month = mo;
  }
  ['quote', 'tons', 'days', 'freight', 'concede'].forEach(k => { if (args[k] !== undefined && args[k] !== null && args[k] !== '') { const n = Number(args[k]); A[k] = Number.isFinite(n) && n >= 0 ? n : NaN; } });
  for (const k of ['quote', 'tons', 'days', 'freight', 'concede']) if (k in A && !Number.isFinite(A[k])) return BAD(k, '「' + k + '」要给正数。');
  const miss = (row.need || []).filter(k => !(A[k] > 0 || (k === 'spec' && A.spec)));
  if (row.id === 'hold_interest' && !(A.tons > 0 || A.spec)) miss.push('tons或spec');
  if (miss.length) return { text: '还缺参数：' + miss.join('、') + '。', table: [], needParams: miss };
  // 调原算法（走 assistant.answer，含岗位闸、范围裁剪、先进先出口径）
  const ia = row.args(A);
  Object.keys(ia).forEach(k => { if (ia[k] === undefined || ia[k] === '' || ia[k] === null) delete ia[k]; });
  if (by && row.groups && (row.intent === 'margin')) ia.groupBy = by; else if (row.intent === 'margin') delete ia.groupBy;
  const r = await H.answer(me, row.intent, ia, today, env);
  if (!r || r.refused) return r && r.refused ? r : REFUSE();
  const U = UNITS[row.unit];
  let v = row.pick(r, A);
  let groups = null;
  if (by && row.groups) {
    const g = row.groups(r, A);
    groups = g.map(x => ({ key: x.key, value: U.round(x.value), display: U.show(x.value) }));
    if (agg && g.length) v = AGG[agg](g.map(x => x.value));
  }
  const asOf = env && typeof env.asOf === 'function' ? String(env.asOf() || '') : '';
  // 问1300-20：口径串按账写——集采、本部账下不出「山晋国贸」「本公司」自营说法，改写成本账；山晋账照旧
  const calOf = (() => { const bk = (() => { try { return require('./data.js').ledgerUnit(me) || ''; } catch (e) { return ''; } })(); const c = String(row.caliber || ''); return bk ? c.replace(/只算山晋国贸这本账/g, '只算' + bk + '这本账').replace(/本公司在库结存/g, '本账在库结存').replace(/公司在建龙的预付额度/g, '本账在建龙的预付额度').replace(/；分公司领导只算本单位/g, '') : c; })();
  const base = Object.assign({ metric: row.id, name: row.name, unit: U.label, asOf: asOf, by: by || undefined, agg: agg || undefined, detail: full ? 'full' : 'brief' }, full ? { decimals: U.decimals, caliber: calOf } : {});
  if (v === null || v === undefined || !Number.isFinite(Number(v))) {
    return Object.assign(base, { value: null, noData: true, text: (typeof r.text === 'string' && r.text) || (row.name + '现在取不到数。'), table: [] });
  }
  const val = U.round(Number(v)), disp = U.show(Number(v));
  if (WIN_IDS.indexOf(row.id) >= 0) { const w = windowOf(row, A, r, today); if (w) base.window = w; }   // 2026-10-19 问089-6-07：毛利三入口各带自己实际用的窗口
  const out = Object.assign(base, { value: val, display: disp, text: row.name + ' ' + disp + ' ' + U.label + '。' + (full ? '口径：' + calOf + '。' : '') + (asOf ? '取数截至 ' + asOf + '。' : ''), table: [] });
  if (groups) { out.groups = groups; out.table = groups.map(x => ({ 维度: x.key, 值: x.display })); }
  return out;
}

// 2026-10-19 问089-6-05：回包里不经模型的两样东西，只由程序从本轮 queryMetric 的调用记录里取
//  mcands：最后一次查指标是「表里没有」时，把本岗位能看的最接近的 2～3 个指标名交给前端排胶囊（点了用指标名重问）
//  mcal：带数回答并进出处行的口径短词；只认口径里写明「先进先出」的指标，客户岗不给内部口径
function provenance(me, outs) {
  const o = { mcands: undefined, mcal: undefined };
  if (!me || !me.role || me.role === 'guest') return o;
  const qs = (outs || []).filter(x => x && x.tool === 'queryMetric' && !x.denied && x.result);
  if (!qs.length) return o;
  const last = qs[qs.length - 1].result;
  if (last.notFound && Array.isArray(last.near)) {
    const ok = {}; visible(me.role).forEach(r => { ok[r.id] = r.name; });
    const names = []; last.near.forEach(n => { if (n && ok[n.id] && names.indexOf(ok[n.id]) < 0) names.push(ok[n.id]); });
    if (names.length >= 2) o.mcands = names.slice(0, 3);
    return o;
  }
  if (qs.some(x => x.result.metric && BY_ID[x.result.metric] && x.result.noData !== true && x.result.value !== null && /先进先出/.test(String(BY_ID[x.result.metric].caliber || '')) && BY_ID[x.result.metric].roles.indexOf(me.role) >= 0)) o.mcal = '先进先出';
  return o;
}

module.exports = { ROWS, BY_ID, UNITS, SAME_NAME, WIN_IDS, visible, findRow, nearOf, query, provenance, windowNote };
