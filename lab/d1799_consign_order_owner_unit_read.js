// d1799 · 2026-10-15 审核退回（寄存货收口补）：审批建出的出库单，货主单位（B）的领导要能看到
//   出库单读范围＝录入人单位（orgUnit，A）或货主单位（stockOwner，B）；其它单位看不到；知道单号直接调接口也拿不到；自营单不变。
//   不改已存字段、不迁数据。反证：把 inUnit／下推条件撤回成原判定，B 单位看不到（断言必须红）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const SPEC = 'Φ20×12000', A = '贸易分公司', B = '物资贸易总部', C = '集采分公司';
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const outO = (id, owner, extra) => Object.assign({ _id: id, code: 'CK-' + id, mode: 'out', date: '2026-10-10', voided: false, orgUnit: A, createTime: new Date('2026-10-10T08:00:00Z'), todoSealed: false,
  items: [{ spec: SPEC, weight: 5, pieces: 0, salePrice: 3300 }], totalWeight: 5 }, owner ? { stockOwner: owner } : {}, extra || {});
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__throwNth = null; S.__sent = [];
  S.users = [U('bt', 'boss', { name: '总领导', orgUnit: '公司领导' }), U('ba', 'boss', { name: 'A领导', orgUnit: A }), U('bb', 'boss', { name: 'B领导', orgUnit: B }), U('bc', 'boss', { name: 'C领导', orgUnit: C })];
  S.orders = [outO('Oc', B, { editCount: 1, lastEdit: { at: new Date('2026-10-11T08:00:00Z') }, unsealed: true }), outO('Os', '', { editCount: 1, lastEdit: { at: new Date('2026-10-11T08:00:00Z') }, unsealed: true })];
  S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = [];
}
const flowIds = async (api, who) => { as(who); const r = await api.main({ action: 'qFlow', start: '2026-10-01', end: '2026-10-31' }); return r.ok ? (r.data.rows || r.data.list || r.data || []).map(x => x.code || x._id).sort().join(',') : 'ERR:' + r.msg; };
const edited = async (api, who) => { as(who); const r = await api.main({ action: 'qEditedSince', from: '2026-10-01' }); return r.ok ? JSON.stringify((r.data.list || r.data.rows || r.data || []).map(x => x.code).sort()) : 'ERR:' + r.msg; };
const byId = async (api, who, id) => { as(who); const r = await api.main({ action: 'resealOrder', id: id }); return r.ok ? 'ok' : r.msg; };
const search = async (api, who) => { as(who); const r = await api.main({ action: 'search', kind: 'no', q: 'CK-' }); return JSON.stringify(r.ok ? (r.data.hits || r.data.list || r.data.rows || r.data || []).map(h => h.title || h.code).sort() : 'ERR:' + r.msg); };
async function suite(api, tag) {
  reset();
  const o = {};
  o.flow = { a: await flowIds(api, 'o-ba'), b: await flowIds(api, 'o-bb'), c: await flowIds(api, 'o-bc'), t: await flowIds(api, 'o-bt') };
  o.ed = { a: await edited(api, 'o-ba'), b: await edited(api, 'o-bb'), c: await edited(api, 'o-bc') };
  o.id = { bC: await byId(api, 'o-bb', 'Oc'), cC: await byId(api, 'o-bc', 'Oc'), aC: await byId(api, 'o-ba', 'Oc'), bS: await byId(api, 'o-bb', 'Os'), cS: await byId(api, 'o-bc', 'Os') };
  return o;
}
(async () => {
  console.log('\n【d1799】寄存货出库单：货主单位领导可读，其它单位不可');
  const api = load('cloudfunctions/api/index.js');
  const g = await suite(api, '现判');
  console.log('   现判：' + JSON.stringify(g));
  ok(g.flow.b === 'CK-Oc', '1 流水：B 单位（货主）领导看到寄存出库单 Oc、看不到 A 单位自营单 Os（' + g.flow.b + '）');
  ok(g.flow.a === 'CK-Oc,CK-Os', '2 流水：A 单位（录入人）领导两张都看得到，自营不变（' + g.flow.a + '）');
  ok(g.flow.c === '', '3 流水：既非 A 也非 B 的 C 单位领导一张都看不到（' + g.flow.c + '）');
  ok(g.flow.t === 'CK-Oc,CK-Os', '4 流水：公司领导全看（' + g.flow.t + '）');
  ok(/CK-Oc/.test(g.ed.b) && !/CK-Os/.test(g.ed.b), '5 改过的单：B 领导只见 Oc（' + g.ed.b + '）');
  ok(!/CK-/.test(g.ed.c), '6 改过的单：C 领导什么都见不到（' + g.ed.c + '）');
  ok(g.id.bC !== '无权限或不存在', '7 知道单号直接调：B 领导对 Oc 不被当成无权（' + g.id.bC + '）');
  ok(g.id.cC === '无权限或不存在', '8 知道单号直接调：C 领导对 Oc 拿不到（' + g.id.cC + '）');
  ok(g.id.bS === '无权限或不存在' && g.id.cS === '无权限或不存在', '9 知道单号直接调：B、C 对 A 单位自营单 Os 都拿不到（' + g.id.bS + '／' + g.id.cS + '）');
  ok(g.id.aC !== '无权限或不存在', '10 A 领导对 Oc 仍可调（录入单位不丢）');
  // 反证：撤回成原判定（inUnit 只认 orgUnit；下推只按 orgUnit）
  // 2026-11-03 问499 全量新红：api/index.js 的 inUnit 被问499 修补三拆成多行并加了空单位与贸易自营两道，反证锚点换成现行原文（撤回目标不变：只认录入单位 orgUnit）
  const IN_NEW = ["function inUnit(me, d) {", "  const sc = unitScope(me);", "  if (!sc) return true;", "  if (sc === OD.EMPTY_SCOPE) return false;   // 2026-11-03 问499 修补三：没填单位的领导什么单都不归", "  if (docUnit(d) === sc || (!!d && !!d.code && d.mode === 'out' && String(d.stockOwner || '') === sc)) return true;", "  // 2026-11-03 问499 修补三：贸易分公司领导（无 bookAll）看自营账——货主空或内部公司的出库／直发单归贸易（入库单仍归公司，不给）", "  return sc === '贸易分公司' && !!d && d.mode !== 'in' && (!String(d.stockOwner || '') || String(d.stockOwner) === OU.INTERNAL_COMPANY);", "}"].join('\n');
  const IN_OLD = "function inUnit(me, d) { const sc = unitScope(me); return !sc || docUnit(d) === sc; }";
  const Q_NEW = "function orderUnitQ(sc) { return _.and([{ mode: _.neq('in') }, _.or([{ orgUnit: sc }, { stockOwner: sc }])]); }";
  const Q_OLD = "function orderUnitQ(sc) { return _.and([{ mode: _.neq('in') }, { orgUnit: sc }]); }";
  // 2026-11-21 问1169-3（审核裁）：去掉对 CS_OFF 的依赖。集采／本部的领导读流水另有「按货主直取」的 csuF 路（问202-服2），与 inUnit／下推并行，
  //   所以流水一栏撤了 inUnit／下推也读得到（那是 csuF 的功劳，下面 11a 钉住）；真正只靠 inUnit／下推的是「改过的单」（qEditedSince）与「知道单号直调」，
  //   反证改看这两栏，撤回即红，不用再把 csuF 关掉。三条反证的判据只增不减
  const r1 = await suite(load('cloudfunctions/api/index.js', { replace: [{ from: IN_NEW, to: IN_OLD }, { from: Q_NEW, to: Q_OLD }] }), '撤回');
  ok(r1.ed.b === '[]' && r1.id.bC === '无权限或不存在', '11 反证：撤回成原判定，B 领导看不到寄存出库单（改过的单「' + r1.ed.b + '」、直调「' + r1.id.bC + '」）→ 断言 5／7 会红');
  ok(r1.flow.b === 'CK-Oc', '11a 钉住：流水一栏 B 领导仍读得到是 csuF 按货主直取的路，不是 inUnit／下推（' + r1.flow.b + '）');
  const r2 = await suite(load('cloudfunctions/api/index.js', { replace: [{ from: IN_NEW, to: IN_OLD }] }), '只撤inUnit');
  ok(r2.ed.b === '[]' && r2.id.bC === '无权限或不存在', '12 反证：只撤 inUnit 判定（下推还在），读出后逐条仍被筛掉（改过的单「' + r2.ed.b + '」、直调「' + r2.id.bC + '」）→ 断言 5／7 会红');
  const r3 = await suite(load('cloudfunctions/api/index.js', { replace: [{ from: Q_NEW, to: Q_OLD }] }), '只撤下推');
  ok(r3.ed.b === '[]' && r3.id.bC !== '无权限或不存在', '13 反证：只撤查询下推（逐条判定还在），列表读不到而直调仍通（改过的单「' + r3.ed.b + '」、直调「' + r3.id.bC + '」）→ 断言 5 会红');
  console.log(bad ? '\n❌ d1799 有 ' + bad + ' 处不对' : '\n✅ d1799 全部通过');
  process.exit(bad ? 1 : 0);
})();
