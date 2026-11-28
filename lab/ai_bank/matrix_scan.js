// -*- coding: utf-8 -*-
// 问229：AI 能力矩阵「有没有工具／有没有参数」两项由程序读 TOOLS 与 CATALOG 生成（只读，不改 cloudfunctions/ai）。
// 用法：NODE_PATH=lab/node_modules UNITSTOCK_LEGACY_NEW=1 node lab/ai_bank/matrix_scan.js [--json]
'use strict';
const path = require('path'), fs = require('fs');
const AI = path.join(__dirname, '../../cloudfunctions/ai');
const A = require(path.join(AI, 'assistant.js')), S = require(path.join(AI, 'toolsel.js'));
const TOOLS = A.TOOLS, CATALOG = S.CATALOG, KW = S.KW, INTENTS = A.INTENTS;
const src = fs.readFileSync(path.join(AI, 'assistant.js'), 'utf8').split('\n');
const T0 = src.findIndex(l => l.indexOf('const TOOLS = {') === 0);
const defLine = n => { const i = src.findIndex((l, k) => k > T0 && (l.indexOf('  ' + n + ':') === 0 || l.indexOf('  ' + n + ': ') === 0)); return i < 0 ? 0 : i + 1; };
// 说明：下面两张表是人工归类（业务对象→工具），其余全部由代码派生。
const OBJ = {
  '计划': ['getMyPlans', 'getPlanProgress', 'getDocStatus', 'getApprovals', 'draftPlan', 'getFunnel'],
  '出库': ['getOutbound', 'getSales', 'getMySales', 'getVehicleTrips', 'getShipTrend', 'getShipShift'],
  '入库': ['getArrivals', 'getInboundBatches', 'getVehicleTrips'],
  '库存': ['getStock', 'getHolding', 'getRunout', 'getStockValue', 'getMillStock'],
  '价格/指导价': ['getPrices', 'getPriceHistory', 'getPurchasePrice', 'getMarketRef', 'getPriceCheck'],
  '毛利': ['getMargin', 'getMyProfit', 'getBizSummary', 'getMarginCompare', 'getWeekDiff', 'getMonthTrial'],
  '寄存货(三本账)': ['exportFile'],
  '预付/额度': ['getCredit', 'getCashEnough'],
  '周报': ['getDaily', 'getBizSummary', 'exportFile']
};
const SPAN_STATE = null; void SPAN_STATE;
const props = n => Object.keys(((TOOLS[n] || {}).parameters || {}).properties || {});
const has = (n, re) => props(n).some(p => re.test(p));
const GAPW = ['getOutbound', 'getSales'];   // tools2.js:473 gapW 只包这两个
const DIM = {
  '范围·按谁·业务经理': n => has(n, /^(sales)$/), '范围·按谁·客户': n => has(n, /^(party|cust|buyer)$/),
  '范围·按谁·单位': n => has(n, /^unit$/), '范围·按谁·岗位本人': n => /^getMy|^getDocStatus$|^getApprovals$/.test(n),
  '时间·单日': n => has(n, /^(date)$/) || (has(n, /^(from|start)$/) && has(n, /^(to|end)$/)),   // 区间工具 from＝to 即单日 '时间·区间': n => has(n, /^(from|start|prevStart)$/) && has(n, /^(to|end|prevEnd)$/),
  '时间·某月': n => has(n, /^(ym|month)$/) || (has(n, /^(from|start)$/) && /上月/.test(JSON.stringify(TOOLS[n].parameters))),
  '比较·环比同比': n => /^(getWeekDiff|getMarginCompare|getShipShift)$/.test(n) || has(n, /^prev/),
  '范围·物·规格': n => has(n, /^spec/), '范围·物·仓库': n => has(n, /ware|仓/),
  '范围·状态': n => has(n, /^(status|state)$/), '指标·合计': n => true,
  '指标·明细': n => has(n, /^(format|limit|offset)$/), '指标·排名': n => has(n, /^(groupBy|by|topN)$/) || /^getMySales$/.test(n),
  '比较·两对象对比': n => /^(getWeekDiff|getMarginCompare|getShipShift|getPriceCheck)$/.test(n) || has(n, /^prev/)
};
const out = { tools: Object.keys(TOOLS).length, catalog: Object.keys(CATALOG).length, objects: {}, notInCatalog: [], noKW: [], gapW: GAPW };
Object.keys(TOOLS).forEach(n => { if (!CATALOG[n]) out.notInCatalog.push(n); if (!KW[n]) out.noKW.push(n); });
Object.keys(OBJ).forEach(o => {
  const ts = OBJ[o].filter(n => TOOLS[n]);
  const row = { tools: ts.map(n => n + '@assistant.js:' + defLine(n)), dims: {} };
  Object.keys(DIM).forEach(d => {
    const ok = ts.filter(n => DIM[d](n));
    row.dims[d] = { toolExists: ts.length > 0, paramTools: ok, reason: GAPW.some(g => ok.indexOf(g) >= 0) ? '因(gap219)' : (ok.length ? '泛(只说没查到)' : '-') };
  });
  out.objects[o] = row;
});
// 寄存货：TOOLS 里有没有专用工具
out.consignTools = Object.keys(TOOLS).filter(n => /寄存|consign|unit/i.test(n + TOOLS[n].description));
// 角色覆盖：每个 intent 能用的岗位数
// 三本账（问237）：单位维度由 data.js／consign.js 的闸门决定，不在工具参数里；这里列出代码事实
out.units = [
  { 单位: '贸易分公司(自营账)', 看账: 'orders()＝stockOwner 为空的单；FULL_UNITS 领导等同公司领导', 钱: '有', 证据: 'data.js:71、orgunits.js FULL_UNITS' },
  { 单位: '集采分公司(寄存账)', 看账: 'ledgerOrders：stockOwner＝集采，白名单只留数量', 钱: '全去(moneyOff)', 证据: 'data.js:76-100、consign.js:early' },
  { 单位: '物资贸易总部(寄存账)', 看账: 'ledgerOrders：stockOwner＝本部，字段全留(含钱)', 钱: '现行放行，待审核裁', 证据: 'data.js:99-100 注释「去钱只对集采」' },
  { 单位: '领导/运维看三本账', 看账: '只见自营账；没有任何工具按单位取集采、本部账', 钱: '—', 证据: 'data.js:71 orders() 滤掉 stockOwner' }
];
out.roleCover = Object.keys(TOOLS).map(n => n + ':' + ((INTENTS[TOOLS[n].intent] || {}).roles || ['?']).join('/'));
if (process.argv.indexOf('--json') >= 0) { console.log(JSON.stringify(out, null, 1)); process.exit(0); }
console.log('工具 ' + out.tools + ' 个；CATALOG ' + out.catalog + ' 条；不在 CATALOG：' + (out.notInCatalog.join(',') || '无') + '；无 KW：' + (out.noKW.join(',') || '无'));
console.log('空结果说原因（gapW）只包：' + GAPW.join('、') + '；其余工具靠 emptyFix 统一说「没查到符合条件的数据」');
console.log('寄存货相关工具：' + (out.consignTools.join(',') || '无'));
Object.keys(out.objects).forEach(o => {
  const r = out.objects[o];
  console.log('\n## ' + o + '  工具：' + r.tools.join('、'));
  Object.keys(r.dims).forEach(d => { const c = r.dims[d]; console.log('  ' + d + '｜①' + (c.toolExists ? '有' : '无') + '｜②' + (c.paramTools.length ? c.paramTools.length + '/' + OBJ[o].filter(n => TOOLS[n]).length + ' ' + c.paramTools.join(',') : '无') + '｜③' + c.reason); });
});
out.units.forEach(u => console.log('单位｜' + u.单位 + '｜' + u.看账 + '｜钱：' + u.钱 + '｜' + u.证据));
console.log('\nmatrix_scan 结束：对象 ' + Object.keys(out.objects).length + ' × 维度 ' + Object.keys(DIM).length);
