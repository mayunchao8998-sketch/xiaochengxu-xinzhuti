// -*- coding: utf-8 -*-
// d7918 · 问1093-16 · 问AI「总结报告」：经营／库存／计划／客户／资金五节＋下一步，每节原文取自既有工具
//   断言：①集采领导／集采业务经理有总结，各节文字与单独问该工具逐字相同（不重算），没有别家账的独有串
//         ②库管、物采拒；子工具拒了的节整节不出（不漏「这一项看不了」）；
//         ③「写个本月总结」整句直出 n-sumrep（本周同），带日期、分析、对比的问法不直出；
//         ④下一步只收真有事的（空提醒、零待批不出）
//   反证：m1 去掉「拒了的节不出」→ ②红；m2 去掉下一步的真有事判断 → ④红；m3 去掉固定流程 → ③红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7918_q1093_16_sumreport.js
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const BASE = require('./_q677_base.js'); BASE.install();
const { S } = require('./load');
const R = path.join(__dirname, '..');
const data = require(path.join(R, 'cloudfunctions/ai/data.js'));
const asst = require(path.join(R, 'cloudfunctions/ai/assistant.js'));
const FN = require(path.join(R, 'cloudfunctions/ai/finnum.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', BU = '物资贸易总部', TOP = '公司领导', TODAY = '2026-10-30';
const seed = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.prices = [{ _id: 'p1', date: '2026-10-02', spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3200 }, { diameter: 32, category: '螺纹钢', mill: 3500 }] }];
  S.plans = [];
  S.orders = [
    { _id: 'j-in', code: 'JC-IN', mode: 'in', date: '2026-10-02', stockOwner: JC, orgUnit: JC, items: [{ spec: 'Φ16×9000', weight: 50, settled: true, costPrice: 3097, costAmount: 50 * 3097 }] },
    { _id: 'b-in', code: 'BB-IN', mode: 'in', date: '2026-10-02', stockOwner: BU, orgUnit: BU, items: [{ spec: 'Φ32×9000', weight: 555, settled: true, costPrice: 3111, costAmount: 555 * 3111 }] }
  ];
};
const me = (role, u) => ({ _openid: 'o-' + role + u, role, status: 'active', orgUnit: u, name: 't' });
const envOf = w => ({ orders: () => data.orders(), prices: () => data.prices(), plans: async () => [], ledgerOrders: () => data.ledgerOrders(w), asOf: () => '' });
const PER = { start: '2026-10-01', end: '2026-10-30' };
const rep = (w, a) => asst.answer(w, 'fnSumReport', Object.assign({}, PER, a || {}), TODAY, envOf(w)).catch(e => ({ text: 'ERR ' + e.message, table: [] }));
const sub = (w, i, a) => asst.answer(w, i, a || {}, TODAY, envOf(w));
const LEAK = /BB-IN|555|3,?111|Φ32/;
const SRC = path.join(R, 'cloudfunctions/ai/finnum.js');
(async () => {
  seed();
  const jb = me('boss', JC), js = me('sales', JC);
  for (const w of [jb, js]) {
    const r = await rep(w);
    ok(!r.refused && /【经营】/.test(r.text) && /【库存】/.test(r.text), w.role + ' 集采：有总结，含经营、库存节（实得「' + String(r.text).slice(0, 30) + '」）');
    ok(!LEAK.test(JSON.stringify([r.text, r.data])), w.role + ' 集采：没有本部独有串');
    ok(!/看不了/.test(r.text), w.role + ' 集采：不漏「这一项看不了」');
    const secs = (r.data && r.data.节) || [];
    let same = secs.length > 0;
    for (const x of secs) { const o = await sub(w, x.工具, x.工具 === 'bizSummary' ? Object.assign({ period: 'custom' }, PER) : {}); if (o.text !== x.文 || r.text.indexOf(x.文) < 0) same = false; }
    ok(same, w.role + ' 集采：每节与单独问该工具逐字相同（' + secs.map(x => x.节).join('、') + '）');
  }
  for (const w of [me('keeper', JC), me('purchase', JC), me('guest', JC)]) { const r = await rep(w); ok(r.refused === true, w.role + '：拒（实得「' + String(r.text).slice(0, 20) + '」）'); }
  const rj = await rep(jb);
  ok(!/【下一步】/.test(rj.text) && !/待我审批|盈利提醒/.test(rj.text), '空提醒、零待批：下一步不出');
  // 问1093-34：period＝month 又给了起止（季度复盘），回包期间须是给的起止，不能被 period 压成本月
  { const rq = await rep(jb, { period: 'month', start: '2026-07-01', end: '2026-10-30' }); ok(/2026-07-01/.test(rq.text) && /2026-10-30/.test(rq.text), 'month＋起止：经营节期间＝给的起止（实得「' + String(rq.text).slice(0, 40) + '」）'); }
  // 固定流程
  const allowed = ['getSummaryReport', 'getBizSummary'];
  const fm = q => FN.fastMatch(q, allowed, false, null, 'boss');
  const a1 = fm('写个本月总结'), a2 = fm('写个本周总结'), a3 = fm('本月总结报告');
  ok(a1 && a1.id === 'n-sumrep' && a1.args.period === 'month', '「写个本月总结」直出 n-sumrep（month）');
  ok(a2 && a2.id === 'n-sumrep' && !a2.args.period, '「写个本周总结」直出（周）');
  ok(a3 && a3.id === 'n-sumrep', '「本月总结报告」直出');
  for (const q of ['总结 10-20 到 11-05', '为什么这个月要总结', '帮我总结一下对比上月', '总结一下Φ16的价格']) { const h = fm(q); ok(!h || h.id !== 'n-sumrep', '「' + q + '」不直出，交模型'); }
  ok(!FN.fastMatch('写个本月总结', ['getBizSummary'], false, null, 'keeper'), '没有该工具的岗位不直出');
  // 反证
  const s0 = fs.readFileSync(SRC, 'utf8');
  const run = async src => { fs.writeFileSync(SRC + '.m', src); delete require.cache[require.resolve(SRC)]; const m = {}; return m; };
  const mut = (from, to) => { const t = s0.replace(from, to); return t !== s0 ? t : null; };
  const m1 = mut("!r.refused && r.text && !/^这一项看不了/.test(r.text) && ", "r && r.text && ");
  const m2 = mut(" && (!x[3] || x[3](r))", "");
  const m3 = mut("if (sm && can_('getSummaryReport', allowed))", "if (false)");
  const m4 = mut("period: st && en ? 'custom' : a.period", 'period: a.period');
  ok(m1 && m2 && m3 && m4, '反证四处改动都能落到源码上');
  const probe = async (src, fn) => { fs.writeFileSync(SRC, src); delete require.cache[SRC]; try { return await fn(); } finally { fs.writeFileSync(SRC, s0); delete require.cache[SRC]; } };
  if (m3) ok(await probe(m3, async () => { const h = require(SRC).fastMatch('写个本月总结', allowed, false, null, 'boss'); return !(h && h.id === 'n-sumrep'); }), '反证 m3：去掉固定流程 → ③红');
  if (m1) ok(await probe(m1, async () => /看不了/.test((await rep(jb)).text)), '反证 m1：去掉「拒了的节不出」→ ②红（漏出「这一项看不了」）');
  if (m2) ok(await probe(m2, async () => /下一步/.test((await rep(jb)).text)), '反证 m2：去掉下一步的真有事判断 → ④红（空提醒进了下一步）');
  if (m4) ok(await probe(m4, async () => !/2026-07-01/.test((await rep(jb, { period: 'month', start: '2026-07-01', end: '2026-10-30' })).text)), '反证 m4：period 压过起止 → ⑤红');
  ok(fs.readFileSync(SRC, 'utf8') === s0, '源码已还原');
  console.log(bad ? '❌ 失败 ' + bad : '✅ 全部通过（含反证）');
  process.exit(bad ? 1 : 0);
})();
