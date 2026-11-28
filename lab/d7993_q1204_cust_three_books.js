// -*- coding: utf-8 -*-
// 演练 d7993 · 问1204：客户按三家（自营＝贸易分公司、集采分公司、物资贸易总部）隔离、跟随。
// 同一客户「共同客户」在三家各有一张出库单；各家业务经理按单号读别家的单必须拒，流水、订单列表、搜索只出本家那张；
// 反证：撤掉详情闸后别家的单读得到（演练必须变红）。只读，不碰线上。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const SPEC = 'Φ20×12000', CU = '共同客户';
const A = '贸易分公司', B = '集采分公司', C = '物资贸易总部';
const TODAY = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10), TM = TODAY.slice(0, 7);
const U = (id, role, unit) => ({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true, orgUnit: unit });
const ORD = { A: 'CKBKA1', B: 'CKBKB1', C: 'CKBKC1' };
const mk = (id, owner, unit, sales) => ({ _id: id, code: id, mode: 'out', date: TODAY, voided: false, customerName: CU, items: [{ spec: SPEC, weight: 3, pieces: 0 }], totalWeight: 3, createTime: 1760000000000 + id.length, orgUnit: unit, salesOpenid: 'o-' + sales, salesManager: '人' + sales, stockOwner: owner, wxStatus: 'done' });
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('sa', 'sales', A), U('sb', 'sales', B), U('sc', 'sales', C), U('ba', 'boss', A), U('bb', 'boss', B), U('bc', 'boss', C), U('ad', 'admin', '')];
  S.orders = [mk(ORD.A, '', A, 'sa'), mk(ORD.B, B, B, 'sb'), mk(ORD.C, C, C, 'sc')];
  S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.notices = []; S.reqResults = []; S.reqVerify = []; S.switches = [];
}
let seq = 0;
const call = async (api, who, ev) => { as(who); return api.main(Object.assign({ reqId: 'rq-d7993-' + String(++seq).padStart(8, '0') }, ev)); };
const has = (r, codes) => { const s = JSON.stringify(r); return codes.filter(c => s.indexOf(c) >= 0); };
async function run(api) {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  const mine = { 'o-sa': ORD.A, 'o-sb': ORD.B, 'o-sc': ORD.C, 'o-ba': ORD.A, 'o-bb': ORD.B, 'o-bc': ORD.C };
  const all = [ORD.A, ORD.B, ORD.C];
  seed();
  for (const who of Object.keys(mine)) {
    const own = mine[who];
    let r = await call(api, who, { action: 'qOrderDoc', id: own });
    ok(r.ok, who + ' 读本家的单（' + own + '）：放行');
    for (const other of all.filter(x => x !== own)) {
      r = await call(api, who, { action: 'qOrderDoc', id: other });
      ok(!r.ok, who + ' 按单号读别家的单（' + other + '）：拒（同一客户挂在两家也不例外）');
    }
    r = await call(api, who, { action: 'qFlow', start: TM + '-01', end: TM + '-31' });
    ok(r.ok && has(r, [own]).length === 1 && has(r, all.filter(x => x !== own)).length === 0, who + ' 流水：只有本家这张（' + JSON.stringify(has(r, all)) + '）');
    r = await call(api, who, { action: 'qOrders' });
    ok(r.ok && has(r, all.filter(x => x !== own)).length === 0, who + ' 订单列表：不含别家的单（' + JSON.stringify(has(r, all)) + '）');
    r = await call(api, who, { action: 'qSearch', kind: 'no', q: 'CKBK' });
    ok(r.ok && has(r, all.filter(x => x !== own)).length === 0, who + ' 搜索：不含别家的单（' + JSON.stringify(has(r, all)) + '）');
  }
  // 存在性不变量：拿掉别家的单，各人读到的一字不差（别家的客户交易对本家完全不可见）
  const norm = r => JSON.stringify(r, (k, v) => (/^(asOf|now|ts|at|time|t|createdAt|updatedAt|serverTime|today|stamp|reqId|sealedAt)$/.test(k) ? undefined : v));
  for (const who of ['o-sa', 'o-sb', 'o-sc']) {
    for (const ev of [{ action: 'qFlow', start: TM + '-01', end: TM + '-31' }, { action: 'qOrders' }, { action: 'qMonthStats' }]) {
      seed(); const a = norm(await call(api, who, ev));
      seed(); const keepId = mine[who]; S.orders = S.orders.filter(o => o._id === keepId); const b = norm(await call(api, who, ev));
      ok(a === b, who + ' ' + ev.action + '：拿掉别家的单前后一字不差');
    }
  }
  // 问1193：运维三家全可用——按单号三家的单都读得到；切到哪本账，流水就是哪本账那张（三本账不相加）
  seed();
  for (const id of all) { const r = await call(api, 'o-ad', { action: 'qOrderDoc', id: id }); ok(r.ok, '运维读 ' + id + '：放行（最高权限，三家全可用）'); }
  const BK = { 'self': ORD.A }; BK[B] = ORD.B; BK[C] = ORD.C;
  for (const k of Object.keys(BK)) {
    const r = await call(api, 'o-ad', { action: 'qFlow', start: TM + '-01', end: TM + '-31', book: k });
    ok(r.ok && has(r, [BK[k]]).length === 1 && has(r, all.filter(x => x !== BK[k])).length === 0, '运维切到「' + k + '」账：流水只有这本账的单（' + JSON.stringify(has(r, all)) + '）');
  }
  return res;
}
const MUT = { doc_gate: ["if (!canSeeOrder(me, r.data) || keeperBookDenied(me, r.data)) return fail(nopeFor(me, '无权查看该单据'));", ''], doc_owner: ["if (!(await ownerDocOk(me, r.data))) return fail(nopeFor(me, '无权查看该单据'));", ''] };
(async () => {
  console.log('\n【d7993】客户三家隔离、跟随');
  const API = fs.readFileSync(path.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
  let bad = 0;
  const out = a => a.forEach(x => { console.log((x.c ? '  ✅ ' : '  ❌ ') + x.m); if (!x.c) bad++; });
  out(await run(load('cloudfunctions/api/index.js')));
  const [a1, b1] = MUT.doc_gate, [a2, b2] = MUT.doc_owner;
  if (API.indexOf(a1) < 0 || API.indexOf(a2) < 0) { console.log('  ❌ 反证锚点没找到'); bad++; }
  else {
    const red = (await run(load('cloudfunctions/api/index.js', { replace: [{ from: a1, to: b1 }, { from: a2, to: b2 }] }))).filter(x => !x.c).length;
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 doc_gate：撤掉详情两道闸后 ' + (red ? red + ' 条变红' : '没变红')); if (!red) bad++;
  }
  const sg = "if (e.book === 'self' && bookCanOf(me) && !consignUnitOf(me)) {";
  if (API.indexOf(sg) < 0) { console.log('  ❌ 反证 self_gate：锚点没找到'); bad++; } else {
    const red = (await run(load('cloudfunctions/api/index.js', { replace: [{ from: sg, to: 'if (false) {' }] }))).filter(x => !x.c).length;
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 self_gate：撤掉自营账闸后 ' + (red ? red + ' 条变红' : '没变红')); if (!red) bad++;
  }
  console.log(bad ? '\n❌ d7993 有 ' + bad + ' 处不对' : '\n✅ d7993 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
