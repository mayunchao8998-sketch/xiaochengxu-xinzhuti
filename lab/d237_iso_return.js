// d237 · 2026-09-24 隔离返修单（§114～§117 复查，审核已定 1～9）
// 1 reviewCustStock 分公司领导读单前就拒（权限表 top）  2 updateMyPlan / fillLockTrucks 先判归属再代填
// 3 客户侧 / 分公司领导：别人的、别单位的、不存在的同一句「无权限或不存在」  4 盘螺 weights 只认数字、单车 60 吨上限
// 6 D9：qCustHeld 分公司领导不给；公司领导直查只放行待审批入库和他批过的；超时升级不推分公司领导
// 7 在途口径：老出库单已 wbConfirmed / 作废不算；本人登记没核实的入库算  8 users.companyKey 为 null 当缺  9 公司名去掉 Cc / Co / Me
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ex = load('cloudfunctions/export/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const NOPE = '无权限或不存在';
const A = '山西测试甲钢铁有限公司', B = '山西测试乙路桥有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const Uo = id => S.users.find(u => u._id === 'u-' + id);
const ROWS = [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 1, pieces: 1, price: 3500, salePrice: 3500, quotePrice: 3500 }];
const call = async (who, ev) => { as(who); return api.main(ev); };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('gA', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('gB', 'guest', { company: B, companyKey: B, companyRole: 'owner' }),
    U('top', 'boss', { orgUnit: '公司领导' }), U('br', 'boss', { orgUnit: '电商分公司' }), U('k', 'keeper'), U('a', 'admin'),
    U('s1', 'sales', { orgUnit: '公司领导' }), U('p', 'purchase', { orgUnit: '物资贸易总部' })];
  const P = (id, st, x) => Object.assign({ _id: id, _openid: 'o-gA', byRole: 'guest', companyKey: A, customerName: A, schemeCode: 'SH-' + id, status: st, rows: ROWS,
    trucks: [{ truckNo: '晋A12345', driver: '张三', driverPhone: '13812345678', rows: ROWS }], truckNo: '晋A12345', driver: '张三', driverPhone: '13812345678', totalWeight: 1, createTime: new Date(), logs: [] }, x || {});
  S.plans = [P('PC', 'customer_submitted'), P('PR', 'rejected'), P('PL', 'locked', { salesOpenid: 'o-s1' }), P('PP', 'pending', { salesOpenid: 'o-s1', orgUnit: '公司领导' })];
  S.orders = [{ _id: 'O1', code: 'SJTH-1', mode: 'out', date: '2026-09-24', voided: false, salesOpenid: 'o-s1', orgUnit: '公司领导', items: ROWS, logs: [] }];
  S.customer_stock_jobs = [
    { _id: 'cIn', code: 'KC-1', direction: 'in', status: 'pending_approval', customerOpenid: 'o-gA', companyKey: A, company: A, orgUnit: '电商分公司', rows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }], logs: [], createTime: new Date() },
    { _id: 'cDone', code: 'KC-2', direction: 'in', status: 'completed', customerOpenid: 'o-gA', companyKey: A, company: A, reviewByOpenid: 'o-top', reviewBy: '人top', rows: [], logs: [], createTime: new Date() },
    { _id: 'cOther', code: 'KC-3', direction: 'out', status: 'keeper_export', customerOpenid: 'o-gA', companyKey: A, company: A, rows: [], logs: [], createTime: new Date() }];
  S.customer_stock_ledger = [{ customerOpenid: 'o-gA', companyKey: A, direction: 'in', spec: 'Φ16×9000', pieces: 5, weight: 10 }];
  S.requests = [{ _id: 'RQ', kind: 'order', type: 'edit', orderId: 'O1', status: 'pending', orgUnit: '公司领导', _openid: 'o-s1', signers: [{ openid: 'o-top', name: '人top' }], signed: [], reason: 'x', changes: { fields: { remark: 'y' } } }];
  S.counters = []; S.oplogs = []; S.reqResults = []; S.__sent = [];
}
(async () => {
  console.log('\n【d237】隔离返修单 1～9');
  console.log('\n1 reviewCustStock：分公司领导读单前就拒');
  seed();
  let r = await call('o-br', { action: 'reviewCustStock', id: 'cIn', pass: true });
  ok(!r.ok && r.msg === NOPE && S.customer_stock_jobs[0].status === 'pending_approval', '★ 分公司领导批（单上写着本单位）：「' + r.msg + '」，状态不动');
  r = await call('o-br', { action: 'reviewCustStock', id: 'nope', pass: true });
  ok(!r.ok && r.msg === NOPE, '　不存在的：同一句');
  const PTJ = require('../miniprogram/utils/permtable.js');
  ok(PTJ.RULES.find(x => x.action === 'reviewCustStock').roles.boss === 'top' && !PTJ.scopeOk('top', { role: 'boss', orgUnit: '电商分公司' }) && PTJ.scopeOk('top', { role: 'boss', orgUnit: '公司领导' }) && PTJ.scopeOk('top', { role: 'boss', orgUnit: '' }), '　权限表 reviewCustStock 领导范围 top（公司领导 / 没填单位）');
  S.__throwOn = { customer_stock_jobs: 'database request timeout' };
  r = await call('o-br', { action: 'reviewCustStock', id: 'cIn', pass: true });
  S.__throwOn = null;
  ok(!r.ok && r.msg === NOPE, '★ 读单前就返回（读客户存货单会超时的情况下照样回同一句，说明根本没去读）');
  r = await call('o-top', { action: 'reviewCustStock', id: 'cIn', pass: true });
  ok(r.ok, '　公司领导照批');

  console.log('\n2 先判归属再代填（客户乙猜甲计划上的司机电话）');
  for (const [act, id] of [['updateMyPlan', 'PC'], ['fillLockTrucks', 'PL'], ['resubmitPlan', 'PR']]) {
    for (const guess of ['138****5678', '139****0000']) {
      seed();
      r = await call('o-gB', { action: act, id: id, planId: id, projectName: 'x', address: 'y', rows: ROWS, trucks: [{ truckNo: '晋A12345', driver: '张三', driverPhone: guess, rows: ROWS }] });
      ok(!r.ok && r.msg === NOPE, act + ' 带 ' + guess + '：「' + r.msg + '」（猜对猜错一个样，不漏号）');
    }
  }

  console.log('\n3 同一句');
  for (const [act, id] of [['applyPlanWithdraw', 'PP'], ['updateMyPlan', 'PC'], ['resubmitPlan', 'PR'], ['issuePickup', 'PL'], ['cancelMyPlan', 'PC'], ['fillLockTrucks', 'PL']]) {
    for (const x of [id, 'NOPE-ID']) {
      seed();
      r = await call('o-gB', { action: act, id: x, planId: x, reason: '不要了' });
      ok(!r.ok && r.msg === NOPE, '客户 ' + act + (x === id ? ' 别家的' : ' 不存在的') + '：「' + r.msg + '」');
    }
  }
  seed();
  r = await call('o-gA', { action: 'cancelMyPlan', id: 'PP', planId: 'PP' });
  ok(!r.ok && /已确认的请联系业务经理/.test(r.msg), '　自己公司的、只是已确认：照旧说清楚');
  S.orders.push({ _id: 'O2', code: 'SJTH-2', mode: 'out', date: '2026-09-24', voided: false, salesOpenid: 'o-x', orgUnit: '天津分公司', items: ROWS, logs: [] });
  S.plans.push({ _id: 'PT', _openid: 'o-x', byRole: 'sales', orgUnit: '天津分公司', status: 'pending', rows: ROWS, trucks: [], createTime: new Date(), logs: [] });
  S.requests.push({ _id: 'RT', kind: 'order', type: 'edit', orderId: 'O2', status: 'pending', orgUnit: '天津分公司', _openid: 'o-x', signers: [], signed: [], reason: 'x' });
  for (const [act, a, b] of [['qOrderDoc', { id: 'O2' }, { id: 'NOPE' }], ['reviewPlan', { id: 'PT', planId: 'PT', pass: true }, { id: 'NOPE', planId: 'NOPE', pass: true }], ['reviewRequest', { id: 'RT', pass: true }, { id: 'NOPE', pass: true }]]) {
    const r1 = await call('o-br', Object.assign({ action: act }, a)), r2 = await call('o-br', Object.assign({ action: act }, b));
    ok(!r1.ok && !r2.ok && r1.msg === NOPE && r2.msg === NOPE, '分公司领导 ' + act + '：别单位的「' + r1.msg + '」、不存在的「' + r2.msg + '」');
  }
  r = await call('o-br', { action: 'qSettleDoc', no: 'XS-NOPE-999' });
  ok(!r.ok && r.msg === NOPE, '分公司领导 qSettleDoc 不存在 / 别单位的：「' + r.msg + '」（设计预跑 3）');
  as('o-br'); const e1 = await ex.main({ type: 'salebill', orderId: 'O2' }); as('o-br'); const e2 = await ex.main({ type: 'salebill', orderId: 'NOPE' });
  ok(!e1.ok && !e2.ok && e1.msg === NOPE && e2.msg === NOPE, '分公司领导逐单导出：别单位的、不存在的同一句');
  r = await call('o-s1', { action: 'applyRequest', orderId: 'O2', type: 'edit', reason: '改备注', changes: { fields: { remark: 'x' } } });
  ok(!r.ok && r.msg === NOPE, '业务经理 applyRequest 别人名下的：也是同一句（' + r.msg + '）');   /* 2026-09-24 C7 批 E4：原来「维持现状」（其他业务经理的单），E4 定 nopeFor 一律同一句，翻过来 */

  console.log('\n4 盘螺 weights');
  const W = ['', null, false, [], {}, 'abc', -1, Infinity];
  const SRC = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  const fn = new Function(SRC.match(/function coilWeightNum\(v\) \{[\s\S]*?\n\}/)[0] + '\nreturn coilWeightNum;')();
  ok(W.every(v => !(isFinite(fn(v)) && fn(v) >= 0)) && fn('9.86') === 9.86 && fn(' 5 ') === 5 && fn(0) === 0 && fn(12.5) === 12.5, '★ 只认 number / 非空数字串（\'9.86\' 收；\'\'、null、false、[]、{}、非数、负数、Infinity 都算没填）');
  ok(/const COIL_MAX_T = 60;/.test(SRC) && /单车过磅超过 60 吨，请核对/.test(SRC), '　单行 / 单车合计 > 60 吨拒「单车过磅超过 60 吨，请核对」（出库单、客户存货两条都挂；只算盘螺行）');

  console.log('\n6 D9');
  seed();
  r = await call('o-br', { action: 'qCustHeld' });
  ok(r.ok && r.data.weight === 0, '★ qCustHeld：分公司领导不给（按空）');
  r = await call('o-top', { action: 'qCustHeld' });
  ok(r.ok && r.data.weight === 10, '　公司领导照看（10 吨）');
  for (const [id, want] of [['cIn', true], ['cDone', true], ['cOther', false]]) {
    r = await call('o-top', { action: 'qCustStockDoc', id: id });
    ok(want ? r.ok : (!r.ok && r.msg === NOPE), '公司领导直查 ' + id + '：' + (want ? '放行' : '「' + r.msg + '」') + (id === 'cDone' ? '（他批过的）' : ''));
  }
  const AJ = SRC;
  ok(/const bosses = kind === 'custstock' \? await informSigners\(\) : await bossSigners\('', docUnit\(doc\)\)/.test(AJ), '　客户存货超时升级：只推公司领导（没有就运维）+ 运维，不推分公司领导');
  const EJ = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/export/index.js'), 'utf8');
  ok(/custstocknotice: '库管'/.test(EJ), '　custstocknotice 被拒话术进 WHO 表（「该单据由库管导出」）');

  console.log('\n7 在途口径');
  seed();
  S.orders = [{ _id: 'Oold', mode: 'out', salesOpenid: 'o-s1', voided: false, wbConfirmed: true, items: [], logs: [] }];
  S.plans = []; S.requests = []; S.customer_stock_jobs = [];
  r = await call('o-a', { action: 'removeUser', id: 'u-s1' });
  // 2026-09-24 隔离复核 §119-1（审核定）：撤掉豁免——没有 saleSettleStatus 一律按未结算算在途（除非作废）
  ok(!r.ok && /进行中/.test(r.msg), '★ §119-1 没有 saleSettleStatus 的出库单、已 wbConfirmed（等开销售结算那段）：仍算在途（' + r.msg + '）');
  seed(); S.plans = []; S.requests = []; S.customer_stock_jobs = [];
  S.orders = [{ _id: 'Oold2', mode: 'out', salesOpenid: 'o-s1', voided: false, items: [], logs: [] }];
  r = await call('o-a', { action: 'removeUser', id: 'u-s1' });
  ok(!r.ok && /进行中/.test(r.msg), '　没 saleSettleStatus、也没确认过：仍算在途');
  seed(); S.plans = []; S.requests = []; S.customer_stock_jobs = [];
  S.orders = [{ _id: 'Oin', mode: 'in', _openid: 'o-p', voided: false, verified: false, items: [], logs: [] }];
  r = await call('o-a', { action: 'removeUser', id: 'u-p' });
  // 2026-09-29 审核（用户：「库管不需要再拍照核实到货」）：没核实的入库单不再算在途
  ok(!(!r.ok && /进行中/.test(r.msg || '')), '★ 物采名下没核实的入库单：不再算在途（09-29 撤核实到货）');

  seed(); S.plans = []; S.requests = []; S.customer_stock_jobs = [];
  S.orders = [{ _id: 'Ov', mode: 'out', salesOpenid: 'o-s1', voided: true, items: [], logs: [] }];
  r = await call('o-a', { action: 'removeUser', id: 'u-s1' });
  ok(r.ok, '　作废的：不算在途');
  // §119-4：按「谁名下」认——领导批出来的直发单 _openid 是领导，不算领导本人在途
  seed(); S.plans = []; S.requests = []; S.customer_stock_jobs = [];
  S.orders = [{ _id: 'Od', mode: 'direct', _openid: 'o-top', salesOpenid: 'o-s1', voided: false, verified: false, saleSettleStatus: 'none', items: [], logs: [] }];
  r = await call('o-a', { action: 'removeUser', id: 'u-top' });
  ok(r.ok, '★ §119-4 领导批出来的直发单（登记人是领导、名下是业务经理）：不算领导在途（' + (r.msg || 'ok') + '）');
  r = await call('o-a', { action: 'removeUser', id: 'u-s1' });
  ok(!r.ok && /进行中/.test(r.msg), '　算业务经理名下的在途');
  // §119-1：批准建单写上 saleSettleStatus:'none'
  seed();
  S.orders.push({ _id: 'IN0', code: 'RK-0', mode: 'in', date: '2026-09-01', voided: false, verified: true, items: [{ spec: 'Φ16×9000', cat: '螺纹钢', weight: 500, pieces: 250 }], totalWeight: 500, logs: [] });
  S.prices = [{ _id: 'PR', date: '2026-09-24', spread: 100, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
  r = await call('o-top', { action: 'reviewPlan', id: 'PP', planId: 'PP', pass: true });
  const oPP = S.orders.find(o => o.planId === 'PP') || {};
  ok(r.ok && oPP.saleSettleStatus === 'none', '§119-1 批准建出库单：写上 saleSettleStatus:\'none\'（' + (r.msg || oPP.saleSettleStatus) + '）');

  console.log('\n§119-2 / 3 领导不给客户存货趟次、提醒不推分公司');
  seed();
  S.customer_stock_jobs[0].truck = '晋A12345'; S.customer_stock_jobs[0].date = '2026-09-24';
  for (const who of ['o-top', 'o-br']) {
    const v = await call(who, { action: 'qVehicle', truck: '晋A12345' });
    const h = await call(who, { action: 'qTruckHint', truck: '晋A12345' });
    ok(v.ok && !(v.data.trips || []).some(x => x.kind === 'custstock') && !/KC-1|山西测试甲/.test(JSON.stringify(h.data || {})), '★ ' + (who === 'o-top' ? '公司' : '分公司') + '领导 qVehicle / qTruckHint：没有客户存货趟次');
  }
  const vk = await call('o-k', { action: 'qVehicle', truck: '晋A12345' });
  ok(vk.ok && (vk.data.trips || []).some(x => x.kind === 'custstock'), '　库管照看客户存货趟次');
  ok(/if \(role === 'boss'\) return kind === 'custstock' \? await informSigners\(\) : await bossSigners\('', docUnit\(doc\)\);/.test(SRC), '§119-3 客户存货超时提醒：只推公司领导（没有就运维），不推分公司领导');

  // 混单号：id 指自己的、planId 指别家的——权限表按 id、动作按 planId 办，等于绕过；直接拒
  seed();
  S.plans.push({ _id: 'PB', _openid: 'o-gB', byRole: 'guest', companyKey: B, customerName: B, status: 'locked', rows: ROWS, trucks: [], createTime: new Date(), logs: [] });
  for (const act of ['issuePickup', 'cancelMyPlan', 'updateMyPlan', 'applyPlanWithdraw']) {
    r = await call('o-gB', { action: act, id: 'PB', planId: 'PL', reason: '不要了' });
    ok(!r.ok && r.msg === NOPE, '★ 混单号 ' + act + '（id 自己的、planId 别家的）：「' + r.msg + '」');
  }
  r = await call('o-top', { action: 'reviewPlan', id: 'PP', planId: 'PC', pass: true });
  ok(!r.ok && r.msg === NOPE && S.plans.find(p => p._id === 'PP').status === 'pending', '　领导 reviewPlan 混单号：拒，两张都不动');

  console.log('\n8 / 9 companyKey');
  for (const k of [undefined, '', null]) {
    seed();
    S.users = S.users.filter(u => u._id !== 'u-gA'); S.users.push(U('gA', 'guest', Object.assign({ company: A, companyRole: 'owner' }, k === undefined ? {} : { companyKey: k })));
    S.users.push(U('gN', 'guest', { company: '', companyKey: '', orgProfileGate: true }));
    r = await call('o-gN', { action: 'applyOrgProfile', company: A, orgUnit: '物资贸易总部' });   // 2026-10-03 审核 1640 乙：客户补资料带单位（输入补全）
    ok(!r.ok && r.msg === '该公司已有历史记录，请联系运维', '8 老主账号 companyKey=' + JSON.stringify(k) + '：同名补资料拒（CO_HIST）');
  }
  const MIG = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/migrateCompanyKey0923/index.js'), 'utf8');
  ok(/\{ companyKey: null \}/.test(MIG) && /\{ companyKey: null \}/.test(SRC), '　迁移回写条件、guestsNoKey 都把 null 当缺');
  const norm = new Function(SRC.match(/function normCompanyKey\(str\) \{[\s\S]*?\n\}/)[0] + '\nreturn normCompanyKey;')();
  const base = norm(A);
  ok(['\u0085', '\u0007', '\u001F', '⃝', ''].every(c => norm(A + c) === base && norm(A.slice(0, 2) + c + A.slice(2)) === base), '★ 9 夹 NEL / BEL / U+001F / 包围符 U+20DD / 私用区 U+E000：都认成同一家');
  ok(norm('測試甲') !== norm('测试甲'), '　繁简不归一（审核定）');
  const MN = new Function(MIG.match(/function normCompanyKey\(str\) \{[\s\S]*?\n\}/)[0].replace(/\blet\b/g, 'var') + '\nreturn normCompanyKey;')();
  ok(['\u0085', '⃝', '', '️'].every(c => MN(A + c) === base), '　迁移函数那份逐字同步');

  console.log(bad ? ('\n❌ d237 有 ' + bad + ' 处不对') : '\n✅ d237 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
