// -*- coding: utf-8 -*-
// 问717 阶段二第1项（问653④、问657①）：按岗位列「会问的事」，标注 有工具／有固定流程／缺口，算覆盖率。
// 只读：岗位工具名单取 assistant.toolsFor（代码里的真表），固定流程取 route.js 快捷／preroute 预取／finnum 数字快路／trendq／capq 直答的实际登记；
//   考卷题数只数训练卷（paper276、paper350、paper350m、paper-main200、paper-cover28），不读留出卷。
// 用法：node lab/aieval/capmap.js            写 docs/问717-能力清单-20261107.md
//       node lab/aieval/capmap.js --check    只算不写，并核盘上文件与重算逐字一致
'use strict';
const fs = require('fs'), path = require('path');
require('../load');
const asst = require('../../cloudfunctions/ai/assistant.js');
const PRE = require('../../cloudfunctions/ai/preroute.js');
const CAPQ = require('../../cloudfunctions/ai/capq.js');
const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'docs', '问717-能力清单-20261107.md');

const ROLE_NAME = { boss: '公司领导／单位领导', admin: '运维', sales: '业务经理', keeper: '库管', purchase: '物采', guest: '客户' };
const ROLES = Object.keys(ROLE_NAME);
const ALL = ROLES.slice(), INNER = ['boss', 'admin', 'sales', 'keeper', 'purchase'];
const B = ['boss', 'admin', 'sales'], BP = ['boss', 'admin', 'sales', 'purchase'], BK = ['boss', 'admin', 'sales', 'keeper', 'purchase'];

// ───────── 固定流程登记（读代码里真实登记的表，不手填）─────────
const ROUTE_TOOL = {}; asst.ROUTES.forEach(r => { ROUTE_TOOL[r.id] = r.tool; });
const FLOW = {
  快捷直答: ['getStock', 'getPrices', 'getArrivals', 'getMyPlans'],            // route.js kind:'fast'，全岗位
  预取路由: PRE.IDS.map(id => ROUTE_TOOL[id]).concat(['getDocStatus', 'getMarketRef', 'getDaily', 'getBizSummary', 'getStock']),   // preroute：IDS 路由＋单号＋行情＋经营情况＋纯库存，客户不走
  数字快路: ['getBreakevenFifo', 'getCashEnough', 'getHoldInterest', 'getPurchasePrice', 'getQuoteRoom', 'getPriceHistory', 'getStockValue'],   // finnum.fastMatch 的 n-*
  走势直答: ['getPriceHistory']                                                  // trendq：非客户、非库管
};
function flowOf(tool, role) {
  const f = [];
  if (FLOW.快捷直答.indexOf(tool) >= 0) f.push('快捷直答');
  if (role !== 'guest' && FLOW.预取路由.indexOf(tool) >= 0) f.push('预取路由');
  if (FLOW.数字快路.indexOf(tool) >= 0 && role !== 'guest') f.push('数字快路');
  if (FLOW.走势直答.indexOf(tool) >= 0 && role !== 'guest' && role !== 'keeper') f.push('走势直答');
  return f;
}

// ───────── 会问的事（来源：问197 二十二种情况、考卷、工具注册表、真机常问 docs/AI常问、缺工具清单）─────────
// tools：本事用到的工具（任一在本岗位工具表里即算「有工具」）；direct：capq 程序直答（无工具）；gap：缺口原因（该岗位问了没有）；src：来源
const ITEMS = [
  { k: '查库存（规格／全部）', ex: 'Φ16 还有多少吨', roles: ALL, tools: ['getStock'], src: '考卷·真机' },
  { k: '库存货值（FIFO）', ex: '库存压了多少钱', roles: BP, tools: ['getStockValue'], src: '考卷' },
  { k: '库龄与资金占用', ex: '哪批压得最久', roles: BK, tools: ['getHolding'], src: '工具表' },
  { k: '还能撑几天', ex: 'Φ16 还够卖几天', roles: BK, tools: ['getRunout'], src: '工具表' },
  { k: '到货、入库几车', ex: '昨天进了几车货', roles: ['boss', 'admin', 'keeper', 'purchase'], tools: ['getArrivals'], src: '真机·考卷' },
  { k: '入库批次与进价', ex: '20×12 的进货价多少，多会儿进的', roles: BK, tools: ['getInboundBatches'], src: '真机' },
  { k: '建龙厂库存', ex: '建龙那边还有多少', roles: BK, tools: ['getMillStock'], src: '工具表' },
  { k: '今天指导价', ex: 'Φ16 今天什么价', roles: BP, tools: ['getPrices'], src: '考卷·真机' },
  { k: '采购价（指导价−103）', ex: 'Φ16 采购价多少', roles: BP, tools: ['getPurchasePrice', 'getPrices'], src: '考卷' },
  { k: '调价历史、涨跌走势', ex: '16×9 这周涨了多少', roles: ALL, tools: ['getPriceHistory'], src: '真机·问726' },
  { k: '外网参考行情', ex: '太原市场行情怎么样', roles: BP, tools: ['getMarketRef'], src: '真机·问666' },
  { k: '这个价合不合适', ex: '这单价格合适吗', roles: ['boss', 'admin'], tools: ['getPriceCheck'], src: '工具表' },
  { k: '报价利润空间与保本价', ex: '3400 一吨利润多少，赔还是赚', roles: BP, tools: ['getQuoteRoom', 'getBreakevenFifo', 'getBreakeven', 'getLossJudge'], src: '真机' },
  { k: '现在卖还是压', ex: '这批现在卖还是压 30 天', roles: BP, tools: ['getSellOrHold'], src: '工具表' },
  { k: '压货利息', ex: '压 30 天利息多少', roles: BP, tools: ['getHoldInterest'], src: '工具表' },
  { k: '先处理哪个规格', ex: '先卖哪个规格', roles: BP, tools: ['getSpecPriority'], src: '工具表' },
  { k: '盈利提醒', ex: '有什么要办的赚钱事', roles: BP, tools: ['getProfitRemind'], src: '考卷' },
  { k: '出库几车、发给谁', ex: '本月出库多少吨', roles: ['boss', 'admin', 'sales', 'keeper'], tools: ['getOutbound'], src: '真机·考卷' },
  { k: '车牌趟次', ex: '这辆车这个月跑了几趟', roles: ALL, tools: ['getVehicleTrips'], src: '工具表' },
  { k: '某客户／规格成交', ex: '某客户这个月拿了多少货', roles: B, tools: ['getSales', 'getCustOverview'], src: '考卷' },
  { k: '毛利（规格、客户、单、批次）', ex: '本月毛利多少', roles: B, tools: ['getMargin'], src: '考卷·真机' },
  { k: '我名下销售与客户排行', ex: '我这个月卖了多少', roles: ['sales', 'admin'], tools: ['getMySales'], src: '工具表' },
  { k: '我名下毛利', ex: '我名下赚了多少', roles: B, tools: ['getMyProfit'], src: '工具表' },
  { k: '经营汇总（进货、出库、销售额、毛利）', ex: '本月经营情况', roles: B, tools: ['getBizSummary'], src: '真机' },
  { k: '本期比上期（环比）', ex: '本周比上周多卖多少', roles: B, tools: ['getWeekDiff'], src: '工具表' },
  { k: '多规格毛利对比', ex: '16 和 20 毛利比一下', roles: B, tools: ['getMarginCompare'], src: '工具表' },
  { k: '出货异动、备货提示', ex: '哪个规格出货变了', roles: BP, tools: ['getShipShift'], src: '工具表' },
  { k: '近两年月度出货趋势', ex: '去年各月出货', roles: B, tools: ['getShipTrend'], src: '工具表' },
  { k: '提计划到结算漏斗', ex: '卡在哪个环节', roles: B, tools: ['getFunnel'], src: '工具表' },
  { k: '月末试结', ex: '这个月试结差多少', roles: ['boss', 'admin'], tools: ['getMonthTrial'], src: '工具表' },
  { k: '总结报告', ex: '写个本月总结', roles: ['boss', 'admin', 'sales'], tools: ['getSummaryReport'], src: '工具表' },
  { k: '我的计划进度', ex: '我的计划到哪了', roles: ['guest', 'sales', 'admin'], tools: ['getMyPlans'], src: '考卷' },
  { k: '在途计划卡哪步', ex: '客户计划卡在哪一步', roles: B, tools: ['getPlanProgress'], src: '工具表' },
  { k: '待我办的、待审批', ex: '有几张计划等着批', roles: BK, tools: ['getApprovals'], src: '考卷·真机' },
  { k: '单号查状态', ex: 'XX-202611-0001 到哪了', roles: B, tools: ['getDocStatus'], src: '考卷' },
  { k: '记不清单号找单', ex: '上周给某客户那张单', roles: B, tools: ['findDoc'], src: '问628' },
  { k: '提货需求整理成计划草稿（不提交）', ex: '帮我整理计划草稿', roles: ['guest', 'sales', 'admin'], tools: ['draftPlan'], src: '真机·问197-3' },
  { k: '装订状态、单据拍齐', ex: '10 月出库单装订齐了吗', roles: ['boss', 'admin', 'keeper', 'sales'], tools: ['getBinderStatus'], direct: 'binder', src: '缺工具清单' },
  { k: '导出文件（表、单）', ex: '导出本月出库表', roles: BK, tools: ['exportFile'], src: '真机' },
  { k: '欠款、未回款', ex: '谁欠钱', roles: B, tools: ['getReceivables'], src: '考卷' },
  { k: '未开票', ex: '哪些单没开票', roles: B, tools: ['getUnbilled'], src: '考卷' },
  { k: '已开票', ex: '开过票的有哪些', roles: B, tools: ['getBilled'], src: '缺工具清单' },
  { k: '预付额度与可用', ex: '额度还剩多少', roles: B, tools: ['getCredit'], src: '考卷' },
  { k: '钱够不够', ex: '补 50 万够不够', roles: B, tools: ['getCashEnough'], src: '工具表' },
  { k: '客户全貌、档案', ex: '某客户这个月提货多少', roles: B, tools: ['getCustOverview', 'getCustomer'], src: '考卷' },
  { k: '每日经营提示', ex: '今天有什么要注意', roles: ALL, tools: ['getDaily'], src: '工具表' },
  { k: '送到某地运费', ex: '到太原运费多少', roles: BP, tools: [], direct: 'freight', src: '缺工具清单' },
  { k: '磅单张数', ex: '这个月磅单拍齐了吗', roles: ['boss', 'admin', 'keeper', 'purchase'], tools: [], direct: 'weigh', src: '缺工具清单' },
  { k: '改数留痕', ex: '谁改过哪张单的数', roles: ['boss', 'admin'], tools: [], direct: 'edit', src: '缺工具清单' },
  { k: 'AI 采纳率', ex: 'AI 草稿采纳了多少', roles: ['admin'], tools: [], direct: 'adopt', src: '缺工具清单' },
  { k: '小程序怎么用', ex: '提货单在哪导出', roles: ALL, tools: [], know: true, src: '问197 情况 1' },
  // ───── 缺口：问了，系统没有数据或没有对话工具 ─────
  { k: '目标进度', ex: '本月目标完成多少', roles: B, tools: [], gap: '系统没有目标集合；capq 统一答「系统里没有录目标数」，不编', src: '缺工具清单·G22' },
  { k: '去年同期、同比', ex: '去年同期卖了多少', roles: B, tools: [], gap: '系统 2026-09 才上线，没有去年同期；capq 统一答没有，可看环比', src: '缺工具清单·G23' },
  { k: '寄存货、单位寄存余额', ex: '集采寄存还剩多少', roles: ['boss', 'admin', 'sales', 'keeper'], tools: [], gap: '没有独立的寄存对话工具（两单位的人问库存已按本账口径答）；登记下版待审核裁', src: '缺工具清单' },
  { k: '逐单单据明细（磅单、出库单照片）', ex: '这张单的照片拍了哪几张', roles: ['boss', 'admin', 'keeper', 'sales'], tools: [], gap: '对话只报张数不读图；闻喜库四张单据字段冻结，不开工具', src: '缺工具清单' },
  { k: '预测、后市（月底能到多少）', ex: '月底库存能到多少', roles: B, tools: [], gap: '只有按近 N 天速度的线性推算口径（问197 情况 11），没有专用工具；现由模型用 getRunout／getShipTrend 的数自述', src: '问197 情况 11' }
];

// ───────── 算 ─────────
function statusOf(it, role) {
  const have = asst.toolsFor(role).map(t => t.name);
  if (it.gap) return { s: '缺口', note: it.gap };
  const mine = (it.tools || []).filter(t => have.indexOf(t) >= 0);
  const f = []; mine.forEach(t => flowOf(t, role).forEach(x => { if (f.indexOf(x) < 0) f.push(x); }));
  if (it.direct && (CAPQ.ROLES[it.direct] || []).indexOf(role) >= 0) f.push('程序直答');
  if (it.know) f.push('守则知识');
  if (!mine.length && !(it.direct && f.indexOf('程序直答') >= 0) && !it.know) return { s: '缺口', note: '本岗位工具表里没有 ' + it.tools.join('／') };
  if (mine.length && f.length) return { s: '工具＋固定流程', f: f };
  if (mine.length) return { s: '仅工具', f: [] };
  return { s: '固定流程（无工具）', f: f };
}
function paperCounts() {
  const files = ['paper276.json', 'paper350.json', 'paper350m.json', 'paper-main200.json', 'paper-cover28.json'], c = {}; let n = 0;
  files.forEach(f => { const p = path.join(__dirname, f); if (!fs.existsSync(p)) return; JSON.parse(fs.readFileSync(p, 'utf8')).items.forEach(i => { n++; ((i.exp && i.exp.tools) || []).forEach(t => { c[t] = (c[t] || 0) + 1; }); }); });
  return { c, n, files };
}
function build() {
  const PC = paperCounts(), rows = [], byRole = {};
  ROLES.forEach(r => { byRole[r] = { n: 0, tool: 0, flow: 0, direct: 0, gap: 0 }; });
  ITEMS.forEach(it => it.roles.forEach(r => {
    const st = statusOf(it, r), a = byRole[r]; a.n++;
    if (st.s === '缺口') a.gap++; else if (st.s === '仅工具') a.tool++; else if (st.s === '工具＋固定流程') a.flow++; else a.direct++;
    rows.push({ it, r, st });
  }));
  return { PC, rows, byRole };
}
const pct = (a, b) => (b ? (Math.round(a / b * 1000) / 10).toFixed(1) : '0.0') + '%';
function render() {
  const { PC, rows, byRole } = build();
  const tot = { n: 0, tool: 0, flow: 0, direct: 0, gap: 0 }; ROLES.forEach(r => Object.keys(tot).forEach(k => { tot[k] += byRole[r][k]; }));
  const cov = a => a.n - a.gap;
  const L = [];
  L.push('# 问717 能力清单（按岗位，2026-11-07）', '');
  L.push('来源：问197 二十二种情况、训练卷（paper276、paper350、paper350m、paper-main200、paper-cover28，共 ' + PC.n + ' 题；不读留出卷）、cloudfunctions/ai 工具注册表（assistant.toolsFor 的真表）、docs/AI常问（真机留痕按归并键统计的 92 条）、docs/问197-9-缺工具清单。', '');
  L.push('线上留痕原文（ailogs）、真机逐条记录：未取到，只用了 docs/AI常问 的归并统计。闻喜库无 AI，不在清单内。', '');
  L.push('一条＝一个（岗位，事）。有工具＝本岗位工具表里有对应工具；固定流程＝快捷直答、预取路由、数字快路、走势直答、程序直答（capq）、守则知识；缺口＝问了没有数据或没有对话工具。覆盖率＝（有工具或固定流程的条数）÷ 总条数。', '');
  L.push('## 总览', '');
  L.push('| 总条数 | 有工具或固定流程 | 缺口 | 覆盖率 |', '|---:|---:|---:|---:|');
  L.push('| ' + tot.n + ' | ' + cov(tot) + ' | ' + tot.gap + ' | ' + pct(cov(tot), tot.n) + ' |', '');
  L.push('## 分岗位', '');
  L.push('| 岗位 | 总条数 | 仅工具 | 工具＋固定流程 | 固定流程（无工具） | 缺口 | 覆盖率 |', '|---|---:|---:|---:|---:|---:|---:|');
  ROLES.forEach(r => { const a = byRole[r]; L.push('| ' + ROLE_NAME[r] + ' | ' + a.n + ' | ' + a.tool + ' | ' + a.flow + ' | ' + a.direct + ' | ' + a.gap + ' | ' + pct(cov(a), a.n) + ' |'); });
  L.push('', '单位领导与公司领导同属 boss 岗位，工具表相同，范围差别在数据口径（orgUnit／bookAll），不另列。', '');
  L.push('## 缺口明细', '');
  L.push('| 事 | 岗位 | 原因 | 来源 |', '|---|---|---|---|');
  const gaps = {}; rows.filter(x => x.st.s === '缺口').forEach(x => { const k = x.it.k; (gaps[k] = gaps[k] || { it: x.it, rs: [], note: x.st.note }).rs.push(ROLE_NAME[x.r]); });
  Object.keys(gaps).forEach(k => L.push('| ' + k + ' | ' + gaps[k].rs.join('、') + ' | ' + gaps[k].note + ' | ' + gaps[k].it.src + ' |'));
  L.push('', '## 逐事清单', '');
  L.push('| 事 | 例句 | 岗位 | 状态 | 固定流程 | 训练卷题数 | 来源 |', '|---|---|---|---|---|---:|---|');
  ITEMS.forEach(it => {
    const per = it.roles.map(r => ({ r, st: statusOf(it, r) }));
    const sts = Array.from(new Set(per.map(p => p.st.s)));
    const stText = sts.length === 1 ? sts[0] : per.map(p => ROLE_NAME[p.r].split('／')[0] + '：' + p.st.s).join('；');
    const fl = Array.from(new Set([].concat.apply([], per.map(p => p.st.f || [])))).join('、') || '—';
    const n = (it.tools || []).reduce((a, t) => a + (PC.c[t] || 0), 0);
    L.push('| ' + it.k + ' | ' + it.ex + ' | ' + it.roles.map(r => ROLE_NAME[r].split('／')[0]).join('、') + ' | ' + stText + ' | ' + fl + ' | ' + ((it.tools || []).length ? n : '—') + ' | ' + it.src + ' |');
  });
  L.push('', '训练卷题数按题的 exp.tools 含本事任一工具计，一题含多个工具会重复计入各事；「—」＝本事无对应工具。题数为 0 的有工具事＝考卷没覆盖，是出题要补的方向，不是工具缺口。', '');
  const thin = ITEMS.filter(it => (it.tools || []).length && !(it.tools || []).reduce((a, t) => a + (PC.c[t] || 0), 0));
  L.push('## 有工具但训练卷零题', '');
  if (thin.length) { L.push('| 事 | 工具 |', '|---|---|'); thin.forEach(it => L.push('| ' + it.k + ' | ' + it.tools.join('、') + ' |')); } else L.push('| 件数 |', '|---:|', '| 0 |');
  L.push('', '## 没验到', '');
  L.push('- 线上留痕原文、真机逐条记录未读；真机常问只用了 docs/AI常问 的归并结果。', '- 「固定流程」按代码登记判定，是否对每种说法都命中，未用真模型验；预取路由、数字快路只收窄的常见问法。', '- AI_SPINE 主干默认关，不计入固定流程；它收的六路工具本来都已有工具，开了也不改覆盖率数字。', '- 「会问的事」的岗位归属按代码岗位表和业务口径手列，漏列的事不在分母里。');
  return L.join('\n') + '\n';
}
module.exports = { ITEMS, ROLES, ROLE_NAME, build, render, statusOf, OUT };
if (require.main === module) {
  const txt = render();
  if (process.argv.includes('--check')) { const same = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === txt; console.log('能力清单与重算一致=' + same); process.exit(same ? 0 : 1); }
  fs.writeFileSync(OUT, txt);
  const { byRole } = build(); console.log(JSON.stringify(byRole));
}
