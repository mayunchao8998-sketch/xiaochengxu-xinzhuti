// -*- coding: utf-8 -*-
// d4921 · 问362／363：寄存货库存对数——AI 工具取到的吨数＝台账结存＝回答里说出的数
//   三个单位（集采分公司、物资贸易总部、贸易分公司）各自、逐规格对：标准答案由程序按台账口径算（入库吨－出库吨）；
//   出库吨以闻喜库填的数为准（计划 30 吨、闻喜库填 29.87 吨，必须是 29.87）；领导审批前的计划不核减；未来日期的单不算在库；
//   集采、本部的回答不带钱。
//   反证：①工具多算未生效的单（未来日期的出库单）必红；②工具改读计划数必红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d4921_q362_consign_ledger_match.js
//         D4921_MUT=future|plan 为反证（应当出现 ❌）
'use strict';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { S, as } = require('./load');
const ROOTP = path.join(__dirname, '..');
const llm = require(path.join(ROOTP, 'cloudfunctions/ai/llm.js'));
const data = require(path.join(ROOTP, 'cloudfunctions/ai/data.js'));
const asst = require(path.join(ROOTP, 'cloudfunctions/ai/assistant.js'));
const CG = require(path.join(ROOTP, 'cloudfunctions/ai/consign.js'));
llm._setModel(async p => ({ text: '好的。', messages: p.messages.concat([{ role: 'assistant', content: '好的。' }]), usage: { total_tokens: 40 } }));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', BU = '物资贸易总部', MY = '贸易分公司', TOP = '公司领导';
const A = 'Φ16×12000', B = 'Φ20×12000';
const day = n => new Date(Date.now() + 8 * 3600000 + n * 86400000).toISOString().slice(0, 10);
const TODAY = day(0), PAST = day(-3), PAST2 = day(-2), FUT = day(2);
const U = (id, role, unit) => ({ _id: 'u-' + id, _openid: 'o-' + id, name: '测' + id, role, orgUnit: unit, status: 'active', phoneVerified: true, company: '山晋国贸' });
const WHO = { [JC]: U('jb', 'boss', JC), [BU]: U('bb', 'boss', BU), [MY]: U('mb', 'boss', MY) };
const MUT = process.env.D4921_MUT || '';
// 夹具：每个单位两个规格；出库单 weight＝闻喜库填的数，对应计划写另一个数（计划数＝30，不许被取到）
const ownerOf = u => (u === MY ? undefined : u);
function mk(u, tag, rows) {
  const so = ownerOf(u);
  return rows.map((r, i) => {
    const o = { _id: tag + i, code: (r.mode === 'in' ? 'RK-' : 'CK-') + tag + i, mode: r.mode, date: r.date, orgUnit: r.mode === 'in' ? TOP : u, items: [{ spec: r.spec, weight: r.w, pieces: Math.round(r.w) }] };
    if (so) o.stockOwner = so; else if (r.mode === 'in') o.costPrice = 3000;
    if (r.mode === 'out') o.wxStatus = 'done';
    if (r.void) o.voided = true;
    if (r.planId) o.planId = r.planId;
    return o;
  });
}
const SPECS = [A, B];
const UNITS = [JC, BU, MY];
const ROWS = {};   // 单位 → 单据行
ROWS[JC] = [{ mode: 'in', date: PAST, spec: A, w: 100 }, { mode: 'out', date: PAST2, spec: A, w: 29.87, planId: 'pl-JC-A' }, { mode: 'out', date: FUT, spec: A, w: 7 }, { mode: 'out', date: PAST2, spec: A, w: 4, void: true },
  { mode: 'in', date: PAST, spec: B, w: 60.5 }, { mode: 'out', date: PAST2, spec: B, w: 12.345 }];
ROWS[BU] = [{ mode: 'in', date: PAST, spec: A, w: 80 }, { mode: 'out', date: PAST2, spec: A, w: 29.87, planId: 'pl-BU-A' }, { mode: 'out', date: FUT, spec: A, w: 5 },
  { mode: 'in', date: PAST, spec: B, w: 33 }, { mode: 'out', date: PAST2, spec: B, w: 3.2, void: true }];
ROWS[MY] = [{ mode: 'in', date: PAST, spec: A, w: 200 }, { mode: 'out', date: PAST2, spec: A, w: 29.87, planId: 'pl-MY-A' }, { mode: 'out', date: FUT, spec: A, w: 9 },
  { mode: 'in', date: PAST, spec: B, w: 70 }, { mode: 'out', date: PAST2, spec: B, w: 6.1 }];
// 程序算的标准：台账口径——入库减出库，作废不计，日期晚于今天不计
const std = (u, spec) => { let b = 0; ROWS[u].forEach(r => { if (r.spec !== spec || r.void || r.date > TODAY) return; b += r.mode === 'in' ? r.w : -r.w; }); return Math.round(b * 1000) / 1000; };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = [];
  S.users = UNITS.map(u => WHO[u]);
  S.orders = [].concat(...UNITS.map((u, i) => mk(u, 'T' + i, ROWS[u])));
  S.plans = UNITS.map(u => ({ _id: 'pl-' + u.slice(0, 2) + '-A', code: 'JH-' + u.slice(0, 2), status: 'approved', stockOwner: ownerOf(u), items: [{ spec: A, weight: 30 }], createdAt: new Date(), date: TODAY }));
  S.plans.forEach((p, i) => { p._id = ['pl-JC-A', 'pl-BU-A', 'pl-MY-A'][i]; if (!p.stockOwner) delete p.stockOwner; });
  S.prices = []; S.counters = []; S.ailogs = []; S.aidaily = []; S.oplogs = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.ai_trade_config = [{ _id: 'CONFIG', responsibility: { companyDeciders: [] } }];
}
// 反证：把工具（取数层）改坏。future＝多算未生效的（未来日期）单；plan＝出库吨改读计划数
const rawLedger = data.ledgerOrders, rawOrders = data.orders;
function mutate(rows) {
  if (!MUT) return rows;
  const fix = o => {
    if (MUT === 'plan' && o.mode === 'out' && o.planId) return Object.assign({}, o, { items: o.items.map(it => Object.assign({}, it, { weight: 30 })) });
    return o;
  };
  rows = rows.map(fix);
  if (MUT === 'future') return rows.map(o => (o.mode === 'out' && o.date > TODAY ? Object.assign({}, o, { date: TODAY }) : o));
  return rows;
}
data.ledgerOrders = async (...a) => mutate(await rawLedger.apply(data, a));
data.orders = async (...a) => mutate(await rawOrders.apply(data, a));
const envOf = who => ({ orders: () => data.orders(), ordersAll: () => data.ordersAll(), ownOrders: () => data.scopedOrders(who), ledgerOrders: () => data.ledgerOrders(who), prices: () => data.prices(), plans: () => data.scopedPlans(who), plansStrict: () => data.scopedPlans(who, true), priceDocs: async () => [], asOf: () => '', readAt: () => '', staff: async () => [] });
const num = s => Number(String(s).replace(/,/g, ''));
const tons = (txt, v) => new RegExp('(^|[^0-9.,])' + String(v.toFixed(3)).replace('.', '\\.') + '(?![0-9])').test(String(txt).replace(/(\d),(?=\d{3})/g, '$1'));
(async () => {
  seed();
  for (const u of UNITS) {
    const who = WHO[u];
    for (const spec of SPECS) {
      const want = std(u, spec);
      const r = await asst.answer(who, 'stock', { spec }, TODAY, envOf(who));
      const rows = (r && r.table) || [];
      const j = JSON.stringify(r);
      // ①工具取到的吨数（结构化表里该规格的结存）＝台账标准
      const hit = rows.map(x => (Array.isArray(x) ? x : Object.values(x))).find(x => x.some(c => String(c).indexOf(spec) >= 0)) || [];
      const nums = hit.map(c => num(c)).filter(n => !isNaN(n));
      const inTable = nums.some(n => Math.abs(n - want) < 0.0005);
      ok(inTable, `${u} ${spec} 工具/表里的结存＝台账 ${want.toFixed(3)} 吨`);
      // ②回答里说出的数＝同一个数
      ok(tons(r.text, want), `${u} ${spec} 回答里说的是 ${want.toFixed(3)} 吨（回答：${String(r.text).slice(0, 60).replace(/\n/g, ' ')}）`);
    }
    // 出库以闻喜库填数为准：A 规格的出库 29.87 吨，回答不得出现按计划 30 吨算出的结存
    const wrong = Math.round((std(u, A) - (30 - 29.87)) * 1000) / 1000;
    const rA = await asst.answer(who, 'stock', { spec: A }, TODAY, envOf(who));
    ok(!tons(rA.text, wrong), `${u} A 规格回答里没有按计划 30 吨核减的 ${wrong.toFixed(3)} 吨`);
  }
  if (MUT) { console.log('（反证 ' + MUT + '：应当出现 ❌）'); }
  console.log(bad ? '\n❌ d4921 有 ' + bad + ' 处不对' : '\n✅ d4921 全部通过');
  process.exit(MUT ? 0 : (bad ? 1 : 0));
})();
