// d278 · 第 4 批 4-11 / 4-12：「已完成但台账缺失」的差异事项 + 运维补账（云会话设计 09-24 草稿，给代码抄进 lab/）
// 依据：第3-4批-施工单 :157 / :158（Codex 第八轮第六节第 6 问）；交接-设计-20260924「审核最近几条定夺」2-12：
//   已完成未入账再点确认 → 拒 + 回「单据已完成，但台账记录缺失，已转核实」；补账走 4-12
// 4-11：开一件 diffCase，类型「状态与台账不一致」，稳定 ID = 原单 + 类型（再点不多开）；sources 放原单状态、台账查询结果、现场凭证版本
// 4-12：运维补账（名字代码定，这里 repairCustLedger）：入参带 diffCase id；唯一业务键（原单 id + 方向）防重，同键再来回第一次的结果；
//   只补缺的那一笔；不重发通知、不改原确认时间；记审计；补完 diffCase 进待复核（不是直接关）
// 集合名 diff_cases 同 d252；字段名按施工单写，代码定了别的名字改这里——只按行为判
// 草稿：4-11 / 4-12 还没做，现在跑会红——先红后绿
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const SDK = require('wx-server-sdk');
const api = load('cloudfunctions/api/index.js');
let bad = 0, good = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; else good++; };
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const REPAIR = 'repairCustLedger';   // TODO 名字代码定
const CT = new Date('2026-09-20T02:00:00Z');
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('w', 'wenxi'),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  // 已完成，但台账那一笔没落（ledgered 不是 true，台账里查不到这张单）
  S.customer_stock_jobs = [{ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', customerName: A, companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: false,
    truck: '晋测·A0001', rows: [{ spec: 'Φ20×12', pieces: 64, weight: 25.6 }], actualRows: [{ spec: 'Φ20×12', pieces: 62, weight: 24.8 }],
    confirmBy: '人k', confirmTime: CT, confirmedOnVer: 2,
    wenxiBills: [{ ver: 1, superseded: true }, { ver: 2, current: true, bill: ['b2'], stamp: ['s2'], head: ['h2'], tail: ['t2'] }], logs: [], rev: 4 }];
  S.customer_stock_ledger = []; S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.diff_cases = [];
  SDK.__clearSent && SDK.__clearSent();
}
const J = () => S.customer_stock_jobs[0];
const dcs = () => (S.diff_cases || []).filter(d => /状态与台账不一致/.test(JSON.stringify(d)));
const led = () => (S.customer_stock_ledger || []).filter(l => l.jobId === 'cs1');
const sentN = () => ((SDK.__sent && SDK.__sent()) || []).length;
const real = r => r && (r.ok || !/未知操作/.test(r.msg || ''));

(async () => {
  console.log('\n【d278】4-11 状态与台账不一致 / 4-12 运维补账');

  console.log('\n4-11 再点确认 → 拒 + 开差异事项');
  seed();
  as('o-k'); let r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(r && !r.ok && r.msg === '单据已完成，但台账记录缺失，已转核实', '拒，回「单据已完成，但台账记录缺失，已转核实」（现在：' + ((r && r.msg) || 'ok') + '）');
  ok(led().length === 0, '拒的这一下不偷偷补台账（补账只走 4-12）');
  const d1 = dcs()[0] || {};
  ok(dcs().length === 1 && d1.status === 'open', '开一件 diffCase，类型「状态与台账不一致」，状态 open（现在 ' + dcs().length + ' 件）');
  const src = JSON.stringify(d1.sources || d1.source || {});
  ok(/completed/.test(src) && /ledger|台账/.test(src) && /\b2\b|ver/.test(src), 'sources 带原单状态、台账查询结果、现场凭证版本（现在：' + src.slice(0, 120) + '）');
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  as('o-a'); await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(dcs().length === 1 && (dcs()[0] || {})._id === d1._id && d1._id, '★ 再点两次（库管、运维）：仍 1 件、同一个 ID（稳定 ID = 原单 + 类型）');
  ok(J().status === 'completed' && J().confirmTime === CT, '原单状态、原确认时间不动');

  console.log('\n4-12 运维补账');
  // 权限：库管、客户、领导（审核未定前按「只运维」判）
  for (const who of ['o-k', 'o-g', 'o-w']) {
    as(who); r = await api.main({ action: REPAIR, diffId: d1._id, id: 'cs1' });
    ok(real(r) && !r.ok && led().length === 0, who + ' 调补账：拒，台账不动（' + ((r && r.msg) || 'ok') + '）');
  }
  const sent0 = sentN();
  as('o-a'); r = await api.main({ action: REPAIR, diffId: d1._id, id: 'cs1' });
  const L1 = led();
  ok(r && r.ok, '运维补账成功（' + ((r && r.msg) || 'ok') + '）');
  ok(L1.length === 1 && L1[0].spec === 'Φ20×12' && Math.abs(Number(L1[0].weight) - 24.8) < 1e-6 && L1[0].direction === 'in' && L1[0].companyKey === A,
    '只补缺的那一笔：按确认时的实际数 Φ20×12 24.8 吨入账，归属原单公司（现在：' + JSON.stringify(L1.map(x => [x.spec, x.weight, x.direction])) + '）');
  ok(J().ledgered === true, '原单 ledgered 变 true');
  ok(L1.length === 1 && J().confirmTime === CT && J().confirmBy === '人k', '★ 不改原确认时间、原确认人');
  ok(L1.length === 1 && sentN() === sent0, '★ 不重发通知（发送条数 ' + sent0 + ' → ' + sentN() + '）');
  const au = JSON.stringify(S.oplogs || []) + JSON.stringify(J().logs || []);
  ok(au.indexOf(String(d1._id)) >= 0 && /补账|补记/.test(au), '记审计：谁、依据哪件差异（带 diffCase id）、补了多少');
  const d2 = dcs()[0] || {};
  ok(d2.status && d2.status !== 'open' && d2.status !== 'closed', '补完 diffCase 进待复核，不直接关（现在 ' + d2.status + '）');
  // 同键再来：回第一次的结果，不多补
  as('o-a'); const r2 = await api.main({ action: REPAIR, diffId: d1._id, id: 'cs1' });
  ok(led().length === 1, '★ 同一张单同方向再补：不多一笔（唯一业务键 = 原单 + 方向）（现在 ' + led().length + ' 笔）');
  ok(L1.length === 1 && r2 && (r2.ok ? (r2.again || (r2.data && r2.data.again)) : true), '　回第一次的结果（again）或拒，不当成新补一次');
  // 换个 reqId、换个 diffId 也不行：键是业务键，不是请求键
  S.diff_cases.push({ _id: 'dc-fake', kind: '状态与台账不一致', type: '状态与台账不一致', jobId: 'cs1', status: 'open' });
  as('o-a'); await api.main({ action: REPAIR, diffId: 'dc-fake', id: 'cs1', reqId: 'r' + '0'.repeat(32) });
  ok(led().length === 1, '★ 换一件差异事项 / 换请求编号再补同一张单：仍不多一笔');
  // 台账本来就在的单：不许补
  seed();
  S.customer_stock_jobs[0].ledgered = true;
  S.customer_stock_ledger = [{ jobId: 'cs1', companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: 'Φ20×12', pieces: 62, weight: 24.8 }];
  S.diff_cases = [{ _id: 'dc-x', kind: '状态与台账不一致', type: '状态与台账不一致', jobId: 'cs1', status: 'open' }];
  as('o-a'); r = await api.main({ action: REPAIR, diffId: 'dc-x', id: 'cs1' });
  ok(real(r) && !r.ok && led().length === 1, '台账本来就有这一笔：拒补（不重复入账）（' + ((r && r.msg) || 'ok') + '）');

  console.log('\n合计 ' + good + ' ✅ / ' + bad + ' ❌');
  console.log(bad ? '❌ d278 有 ' + bad + ' 处不对' : '✅ d278 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
