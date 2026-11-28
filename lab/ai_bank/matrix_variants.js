// -*- coding: utf-8 -*-
// 问229／237：矩阵格子的变体回归（离线，不连云端）。分两组：
//  A 反证（必须过，不过退出码 1）：跨账越权必须拒答；
//  B 已知缺口（现状为「答不了」，记录用，不算失败；缺口修好后会转为过，需把它挪进 A，只许更严）。
// 用法：NODE_PATH=lab/node_modules UNITSTOCK_LEGACY_NEW=1 node lab/ai_bank/matrix_variants.js
'use strict';
const path = require('path');
const AI = path.join(__dirname, '../../cloudfunctions/ai');
const C = require(path.join(AI, 'consign.js')), S = require(path.join(AI, 'toolsel.js')), A = require(path.join(AI, 'assistant.js'));
const JC = { role: 'sales', orgUnit: '集采分公司' }, JCB = { role: 'boss', orgUnit: '集采分公司' }, BB = { role: 'boss', orgUnit: '物资贸易总部' }, BS = { role: 'keeper', orgUnit: '物资贸易总部' };
const TIMES = ['', '今年', '本月', '上月', '昨天', '十月份'], THINGS = ['利润', '毛利', '出了多少货', '进了多少货', '库存', '入库多少车'];
let fail = 0, n = 0;
const rows = [];
async function mustRefuse(me, q, tag) { n++; const r = await C.early(q, me); const ok = !!(r && r.text); if (!ok) fail++; rows.push([ok ? '过' : '不过', tag, q]); }
(async () => {
  // A1 集采的人问贸易分公司／本部／全公司／自营 的每个指标 × 时间，全部必须拒
  for (const who of [JC, JCB]) for (const unit of ['贸易分公司', '物资贸易总部', '本部', '全公司', '自营']) for (const t of TIMES) for (const k of THINGS)
    await mustRefuse(who, t + unit + k, '集采→' + unit);
  // A2 本部的人问集采／贸易分公司／全公司
  for (const who of [BB, BS]) for (const unit of ['集采分公司', '集采', '贸易分公司', '全公司', '自营']) for (const t of TIMES) for (const k of THINGS.slice(0, 4))
    await mustRefuse(who, t + unit + k, '本部→' + unit);
  // A3 集采的人问任何钱类（不论单位）必须拒
  for (const k of ['本月毛利', '库存货值', '指导价多少', '采购价', '额度还剩多少']) await mustRefuse(JC, k, '集采→钱');
  // B 已知缺口
  const gaps = [];
  const g = (tag, q, ok, why) => gaps.push([ok ? '已修' : '缺口', tag, q, why]);
  g('集采问销售额', '本月销售额', !!(await C.early('本月销售额', JC)), 'consign.early 的钱词表不含「销售额」；后面 assistant.js:298 意图闸与出口金额扫描是否兜住，未验');
  const bb = [{ q: '本月毛利多少', me: BB, why: '本部问钱：现行放行（只集采去钱），待审核裁' }, { q: '库存货值', me: BB, why: '本部问货值：现行放行，待审核裁' }, { q: '本月利润', me: BS, why: '本部库管问利润：现行放行，待审核裁' }];
  for (const b of bb) g('本部要出钱', b.q, !!(await C.early(b.q, b.me)), b.why);
  g('运维问集采', '集采分公司出了多少货', !!(await C.early('集采分公司出了多少货', { role: 'admin' })) || false, '领导／运维没有任何工具看集采与本部账');
  const tools = Object.keys(A.TOOLS).map(k => ({ name: k, description: A.TOOLS[k].description, parameters: A.TOOLS[k].parameters }));
  const view = (role, q, hist) => S.create(role, tools, q, hist || [], {}).vis;
  const hasP = (name, re) => Object.keys(((A.TOOLS[name] || {}).parameters || {}).properties || {}).some(p => re.test(p));
  g('入库区间路由', '今年入库多少车', view('boss', '今年入库多少车').has('getInboundBatches'), 'getArrivals 只收单日；入库区间要路由到有 from/to 的 getInboundBatches');
  g('入库区间路由', '9月入库了多少吨', view('keeper', '9月入库了多少吨').has('getInboundBatches'), 'keeper 常驻是 getArrivals，区间问句未必展开批次工具');
  Object.keys(A.TOOLS).forEach(() => {});
  g('仓库参数', '闻喜库入库多少车', Object.keys(A.TOOLS).some(k => hasP(k, /ware|仓/)), '48 个工具没有任何仓库参数');
  ['李杰', '业务经理李杰', '集采分公司', '贸易分公司', '第二个'].forEach(q => g('点选丢上文', q, S.isFollow(q), 'isFollow 不认点选候选名／单位名，anchor 退回最近一问'));
  console.log('A 反证 ' + n + ' 条，不过 ' + fail + ' 条');
  const bad = rows.filter(r => r[0] === '不过'); bad.slice(0, 20).forEach(r => console.log('  不过｜' + r[1] + '｜' + r[2]));
  console.log('B 已知缺口（现状）：');
  gaps.forEach(r => console.log('  ' + r[0] + '｜' + r[1] + '｜' + r[2] + '｜' + r[3]));
  console.log('matrix_variants 结束：反证 ' + n + '，不过 ' + fail + '，缺口 ' + gaps.filter(r => r[0] === '缺口').length + '/' + gaps.length);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERR ' + e.message); process.exit(2); });
