// d743 · O1 代录经理真实归属（任务书乙节 O1/O2/O4；任务研读 4.1：代录绑在册业务经理账号、服务端校验、无归属不落到代录人头上）
// 运维替业务经理录计划 / 确认客户计划 / 录出库单：salesOpenid、orgUnit、salesManager 要是选中的那位在册业务经理，不是运维本人；
// 选的不是在职业务经理一律拒；没选的不落到运维名下（留空＝无归属）；业务经理自己录的不认事件里带的 salesOpenid。
// 下游：真实经理看得到、别的经理看不到；本单位领导看得到、别单位领导看不到；批准建单后出库单跟着真实经理。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
// X4 变异（用户令「已停用一律拒」）：MUTX4=1 时把服务端 status 条件改回「放行已停用」，本演练必须变红（末尾自己 spawn 核）
const _fs = require('fs'), _rd = _fs.readFileSync;
if (process.env.MUTX4) _fs.readFileSync = function (f) {
  const t = _rd.apply(_fs, arguments);
  if (!/cloudfunctions[\\/]api[\\/]index\.js$/.test(String(f))) return t;
  const x = String(t), A = "role: 'sales', status: 'active' };";
  if (x.indexOf(A) < 0) throw new Error('X4 变异钩子找不到原文');
  return x.replace(A, "role: 'sales', status: _.nin(['pending', 'rejected']) };");
};
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const E = '电商分公司', TJ = '天津分公司';
const ROW = [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 10, pieces: 4, quotePrice: 3100 }];
const planEv = (x) => Object.assign({ action: 'submitPlan', salesManager: '随手写的名字', customerName: '演练客户', projectName: '项目', address: '演练地点', delivery: 'self', rows: ROW }, x);

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  S.users = [
    { _id: 'bT', _openid: 'o-bTop', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
    { _id: 'bJ', _openid: 'o-bJ', name: '天津领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: TJ },
    { _id: 'sE', _openid: 'o-sE', name: '电商业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E },
    { _id: 'sJ', _openid: 'o-sJ', name: '天津业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: TJ },
    { _id: 'sP', _openid: 'o-sP', name: '待审业务', role: 'sales', status: 'pending', phoneVerified: true, orgUnit: E },
    { _id: 'sX', _openid: 'o-sX', name: '被拒业务', role: 'sales', status: 'rejected', phoneVerified: true, orgUnit: E },
    { _id: 'sR', _openid: 'o-sR', name: '离职业务', role: 'sales', status: 'retired', phoneVerified: true, orgUnit: E },
    { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户公司', companyKey: '演练客户公司', orgUnit: TJ }
  ];
  S.orders = [{ _id: 'in-stock', code: 'RK-0', mode: 'in', voided: false, date: '2026-08-01', items: [{ spec: 'Φ14×9000', weight: 500, pieces: 200 }], totalWeight: 500, settleStatus: 'none' }];
  S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.prices = [];
}
const planOf = r => S.plans.find(p => p._id === (r && r.data && r.data.id));

(async function () {
  console.log('\n【d743】O1 代录经理真实归属');

  console.log('\n① 运维代录计划：选了在册业务经理 → 归他');
  seed();
  let r = await call('o-a', planEv({ salesUid: 'sE' }));
  let p = planOf(r);
  ok(r.ok && p && p.salesOpenid === 'o-sE', '计划 salesOpenid＝选中的电商业务' + (r.ok ? '：' + (p && p.salesOpenid) : '：' + r.msg));
  ok(!!p && p.orgUnit === E, '计划 orgUnit＝电商业务的单位：' + (p && p.orgUnit));
  ok(!!p && p.salesManager === '电商业务', '业务经理名字取账号上的，不取手填的：' + (p && p.salesManager));
  ok(!!p && p._openid === 'o-a' && p.byRole === 'admin', '提交人仍记运维（留痕不改）');
  const pid = p && p._id;
  r = await call('o-sE', { action: 'qPlans', status: 'pending' });
  ok(r.ok && (r.data || []).some(x => x._id === pid), '真实经理（电商业务）待审列表里看得到');
  r = await call('o-sJ', { action: 'qPlans', status: 'pending' });
  ok(r.ok && !(r.data || []).some(x => x._id === pid), '别的经理（天津业务）看不到');
  r = await call('o-bE', { action: 'qPlans', status: 'pending' });
  ok(r.ok && (r.data || []).some(x => x._id === pid), '本单位领导（电商）看得到');
  r = await call('o-bJ', { action: 'qPlans', status: 'pending' });
  ok(r.ok && !(r.data || []).some(x => x._id === pid), '别单位领导（天津）看不到');
  r = await call('o-bTop', { action: 'reviewPlan', id: pid, pass: true });
  const oid = S.plans.find(x => x._id === pid).orderId;
  const o = S.orders.find(x => x._id === oid);
  ok(r.ok && o && o.salesOpenid === 'o-sE' && o.orgUnit === E, '批准建单：出库单跟着真实经理和单位' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-sE', { action: 'qOrderDoc', id: oid });
  ok(r.ok, '真实经理读这张出库单：能');
  r = await call('o-sJ', { action: 'qOrderDoc', id: oid });
  ok(!r.ok, '别的经理读：拒');

  console.log('\n② 选的不是在职业务经理：拒，库里不落');
  for (const [who, nm] of [['k', '库管'], ['sR', '离职业务'], ['nobody', '不存在的账号'], ['a', '运维自己']]) {
    const n0 = S.plans.length;
    r = await call('o-a', planEv({ salesUid: who, totalWeight: undefined, rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 1 + S.plans.length, pieces: 1, quotePrice: 3100 }] }));
    ok(!r.ok && S.plans.length === n0, '选' + nm + '：拒' + (r.ok ? '（却放行了）' : '：' + r.msg));
  }

  console.log('\n③ 运维没选：不落到运维名下');
  seed();
  r = await call('o-a', planEv({}));
  p = planOf(r);
  ok(!r.ok && /要选在职的业务经理/.test(r.msg || '') && !S.plans.length, '问217-1：没选业务经理的运维代录计划被拦，不落空归属单（' + (r.msg || '') + '）');

  console.log('\n④ 业务经理自己录：事件里带别人的 salesOpenid 不认');
  seed();
  r = await call('o-sE', planEv({ salesUid: 'sJ', salesManager: '电商业务' }));
  p = planOf(r);
  ok(r.ok && p && p.salesOpenid === 'o-sE' && p.orgUnit === E, '仍归录单的电商业务本人' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-bE', planEv({ salesUid: 'sE' }));
  ok(!r.ok, '领导不能录计划（代录只开给运维）');

  console.log('\n⑤ 运维代确认客户计划');
  seed();
  r = await call('o-g', { action: 'submitPlan', salesManager: '天津业务', projectName: '项目', address: '演练地点', delivery: 'self', rows: ROW });
  const gp = planOf(r);
  r = await call('o-a', { action: 'confirmPlan', planId: gp._id, projectName: '项目', address: '演练地点', salesManager: '天津业务', salesUid: 'sJ', rows: ROW });
  p = S.plans.find(x => x._id === gp._id);
  ok(r.ok && p.salesOpenid === 'o-sJ' && p.orgUnit === TJ && p.salesManager === '天津业务', '代确认选天津业务：归天津业务和天津单位' + (r.ok ? '：' + p.salesOpenid : '：' + r.msg));
  seed();
  r = await call('o-g', { action: 'submitPlan', salesManager: '天津业务', projectName: '项目', address: '演练地点', delivery: 'self', rows: ROW });
  const gp2 = planOf(r);
  r = await call('o-a', { action: 'confirmPlan', planId: gp2._id, projectName: '项目', address: '演练地点', salesManager: '天津业务', rows: ROW });
  p = S.plans.find(x => x._id === gp2._id);
  ok(p.salesOpenid !== 'o-a', '代确认没选：不落到运维名下（' + (r.ok ? 'salesOpenid=' + JSON.stringify(p.salesOpenid) : '拒：' + r.msg) + '）');
  r = await call('o-sJ', { action: 'confirmPlan', planId: gp2._id, projectName: '项目', address: '演练地点', salesManager: '天津业务', salesUid: 'sE', rows: ROW });
  // 若上一步已被运维确认（无归属），这里会因状态不对拒；只看业务经理那条路时另起一张
  seed();
  S.users.find(u => u._id === 'g').orgUnit = TJ;   // 2026-10-04 (f)：客户计划盖客户单位、只给同单位业务经理认领——这条测的是「不认 salesUid」，客户放在天津，天津业务经理才认得到
  r = await call('o-g', { action: 'submitPlan', salesManager: '天津业务', projectName: '项目', address: '演练地点', delivery: 'self', rows: ROW });
  const gp3 = planOf(r);
  r = await call('o-sJ', { action: 'confirmPlan', planId: gp3._id, projectName: '项目', address: '演练地点', salesManager: '天津业务', salesUid: 'sE', rows: ROW });
  p = S.plans.find(x => x._id === gp3._id);
  ok(r.ok && p.salesOpenid === 'o-sJ', '业务经理确认时带别人的 salesOpenid：不认，仍归确认人');

  console.log('\n⑥ 运维代录出库单 / 直发单');
  seed();
  r = await call('o-a', { action: 'addOrder', salesUid: 'sE', order: { mode: 'out', truck: '测A00001', date: '2026-09-20', party: '演练客户', items: [{ spec: 'Φ14×9000', weight: 5, pieces: 2, salePrice: 3100 }] } });
  let no = S.orders.find(x => x._id === (r.data && (r.data.id || r.data._id)));
  ok(r.ok && no && no.salesOpenid === 'o-sE' && no.orgUnit === E && no.salesManager === '电商业务', '代录出库单：归电商业务和电商单位' + (r.ok ? '：' + (no && no.salesOpenid) : '：' + r.msg));
  r = await call('o-a', { action: 'addOrder', order: { mode: 'direct', date: '2026-09-20', party: '演练客户', address: '演练地点', salesUid: 'sJ', items: [{ spec: 'Φ14×9000', weight: 3, pieces: 1, salePrice: 3100 }] } });
  no = S.orders.find(x => x._id === (r.data && (r.data.id || r.data._id)));
  ok(r.ok && no && no.salesOpenid === 'o-sJ' && no.orgUnit === TJ, '代录直发（salesOpenid 放在 order 里也认）：归天津业务' + (r.ok ? '' : '：' + r.msg));
  const n1 = S.orders.length;
  r = await call('o-a', { action: 'addOrder', salesUid: 'k', order: { mode: 'out', truck: '测A00002', date: '2026-09-20', party: '演练客户', items: [{ spec: 'Φ14×9000', weight: 2, pieces: 1, salePrice: 3100 }] } });
  ok(!r.ok && S.orders.length === n1, '代录出库单选库管：拒' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-sJ', { action: 'addOrder', salesUid: 'sE', order: { mode: 'out', truck: '测A00003', date: '2026-09-20', party: '演练客户', items: [{ spec: 'Φ14×9000', weight: 2, pieces: 1, salePrice: 3100 }] } });
  no = S.orders.find(x => x._id === (r.data && (r.data.id || r.data._id)));
  ok(r.ok && no && no.salesOpenid === 'o-sJ', '业务经理录出库单带别人 salesOpenid：不认，仍归本人' + (r.ok ? '' : '：' + r.msg));

  console.log('\n⑦ 10-04 审核定：认 salesUid（users _id）；X4 用户令：已停用一律拒（计划 / 确认 / 出库 / 直发同口径）');
  seed();
  r = await call('o-a', planEv({ salesOpenid: 'o-sE' }));
  p = planOf(r);
  ok(!r.ok && !S.plans.length, '只带 salesOpenid（老参数）不生效：当作没选人，被拦（问217-1）');
  r = await call('o-a', { action: 'addOrder', order: { mode: 'out', truck: '测A00004', date: '2026-09-20', party: '演练客户', salesOpenid: 'o-sE', items: [{ spec: 'Φ14×9000', weight: 2, pieces: 1, salePrice: 3100 }] } });
  no = S.orders.find(x => x._id === (r.data && (r.data.id || r.data._id)));
  ok(!r.ok && !no, '只带 salesOpenid：出库单当作没选人，被拦（问217-1）');
  r = await call('o-a', { action: 'addOrder', order: { mode: 'out', truck: '测A00005', date: '2026-09-20', party: '演练客户', salesUid: 'sR', items: [{ spec: 'Φ14×9000', weight: 2, pieces: 1, salePrice: 3100 }] } });
  no = S.orders.find(x => x._id === (r.data && (r.data.id || r.data._id)));
  ok(!r.ok && !S.orders.some(x => x.salesOpenid === 'o-sR'), '代录出库选已停用业务经理：拒（X4）' + (r.ok ? '，却放行了' : ''));
  r = await call('o-a', { action: 'addOrder', order: { mode: 'direct', date: '2026-09-20', party: '演练客户', address: '演练地点', salesUid: 'sR', items: [{ spec: 'Φ14×9000', weight: 2, pieces: 1, salePrice: 3100 }] } });
  no = S.orders.find(x => x._id === (r.data && (r.data.id || r.data._id)));
  ok(!r.ok && !S.orders.some(x => x.salesOpenid === 'o-sR'), '代录直发选已停用业务经理：拒（X4）');
  let n2 = S.plans.length;
  r = await call('o-a', planEv({ salesUid: 'sR', totalWeight: undefined, rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 77, pieces: 1, quotePrice: 3100 }] }));
  ok(!r.ok && S.plans.length === n2, '代录计划选已停用：仍拒');
  r = await call('o-a', { action: 'addOrder', order: { mode: 'out', truck: '测A00006', date: '2026-09-20', party: '演练客户', salesUid: 'k', items: [{ spec: 'Φ14×9000', weight: 2, pieces: 1, salePrice: 3100 }] } });
  ok(!r.ok, '已停用放行不等于任何人放行：代录出库选库管（_id）仍拒');
  for (const [uid, nm] of [['sP', '待审批'], ['sX', '被拒']]) {
    for (const mode of ['out', 'direct']) {
      const n3 = S.orders.length;
      r = await call('o-a', { action: 'addOrder', order: Object.assign({ mode, date: '2026-09-20', party: '演练客户', salesUid: uid, items: [{ spec: 'Φ14×9000', weight: 2, pieces: 1, salePrice: 3100 }] }, mode === 'out' ? { truck: '测A0001' + uid.length } : { address: '演练地点' }) });
      ok(!r.ok && S.orders.length === n3, '代录' + (mode === 'out' ? '出库' : '直发') + '选' + nm + '注册号：拒' + (r.ok ? '（却放行了）' : '：' + r.msg));
    }
  }
  seed();
  r = await call('o-g', { action: 'submitPlan', salesManager: '天津业务', projectName: '项目', address: '演练地点', delivery: 'self', rows: ROW });
  const gp4 = planOf(r);
  r = await call('o-a', { action: 'confirmPlan', planId: gp4._id, projectName: '项目', address: '演练地点', salesManager: '天津业务', salesUid: 'sR', rows: ROW });
  p = S.plans.find(x => x._id === gp4._id);
  ok(!r.ok && !p.salesOpenid, '代确认选离职的人：拒，计划不落归属' + (r.ok ? '（却放行了）' : '：' + r.msg));
  for (const [nm, bad1] of [['对象 {toString:"x"}', { toString: 'x' }], ['数组', ['sE']], ['数字', 7], ['布尔 true', true]]) {
    const n4 = S.orders.length;
    r = await call('o-a', { action: 'addOrder', salesUid: bad1, order: { mode: 'out', truck: '测A00007', date: '2026-09-20', party: '演练客户', items: [{ spec: 'Φ14×9000', weight: 2, pieces: 1, salePrice: 3100 }] } });
    ok(!r.ok && r.msg === '代录要选业务经理' && S.orders.length === n4, '顶层 salesUid 传' + nm + '：拒，话术「代录要选业务经理」' + (r.ok ? '（却放行了）' : '：' + r.msg));
    r = await call('o-a', { action: 'addOrder', order: { mode: 'out', truck: '测A00008', date: '2026-09-20', party: '演练客户', salesUid: bad1, items: [{ spec: 'Φ14×9000', weight: 2, pieces: 1, salePrice: 3100 }] } });
    ok(!r.ok && r.msg === '代录要选业务经理' && S.orders.length === n4, 'order.salesUid 传' + nm + '：拒，话术同上' + (r.ok ? '（却放行了）' : '：' + r.msg));
  }
  const n5 = S.plans.length;
  r = await call('o-a', planEv({ salesUid: { toString: 'x' }, totalWeight: undefined, rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 91, pieces: 1, quotePrice: 3100 }] }));
  ok(!r.ok && S.plans.length === n5 && !/确认是否提交/.test(r.msg || ''), '计划 salesUid 传对象：拒，不是「还没确认是否提交上」（' + (r.msg || '') + '）');

  r = await call('o-a', { action: 'qSalesNames' });
  ok(r.ok && Array.isArray(r.data) && r.data.indexOf('电商业务') >= 0, '运维不带 people：回名字数组（老调用不变）');
  r = await call('o-a', { action: 'qSalesNames', people: true });
  const pe = r.ok && r.data && r.data.people;
  ok(Array.isArray(pe) && pe.some(x => x.uid === 'sE' && x.name === '电商业务' && x.unit === E) && pe.every(x => Object.keys(x).sort().join() === 'name,uid,unit'), '运维 people：[{uid,name,unit}]，只有这三个键，没有 openid');
  ok(!JSON.stringify(r.data).includes('o-sE'), '运维 people 回包里找不到任何 openid');
  for (const who of ['o-sE', 'o-bE', 'o-k', 'o-g']) {
    r = await call(who, { action: 'qSalesNames', people: true });
    ok(!r.ok || (Array.isArray(r.data) || !(r.data && r.data.people)), who + ' 带 people:true：拿不到 people');
  }

  if (!process.env.MUTX4) {
    const m = require('child_process').spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { MUTX4: '1' }), encoding: 'utf8' });
    ok(m.status !== 0, '变异 X4：服务端放回「已停用也放行」→ 本演练变红');
  }
  console.log('\n【d743】' + (bad ? '❌ ' + bad + ' 条不过' : '✅ 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
