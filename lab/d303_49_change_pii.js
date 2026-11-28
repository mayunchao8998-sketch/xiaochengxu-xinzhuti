// d303 · 2026-09-25 本机代码：审核 5z 49c～49g（隔离审查员核 49 查出，复现 iso49_a / iso49_b）
// 49c 改单记录打码（领导 versions 单头、对照、原因；客户白名单同样）；49d 回领导的改单只通知本部公司领导；
// 49e 待领导审的改单：公司领导列表、详情、能批三处一致；49f 客户回传打码电话 / 空电话按「没改」；49g versions 记同意 / 退回的岗位，客户只见岗位名
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', SP = 'Φ20×12', FULL = '13900000000', FULL2 = '13911112222';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const R0 = [{ spec: SP, pieces: 30, weight: 12 }];
const job = (id, status, x) => Object.assign({ _id: id, code: 'KH-' + id, customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status,
  truck: '晋测A0001', driver: '张三', driverPhone: FULL, rows: R0, wenxiBills: [], logs: [], rev: 1 }, x || {});
function seed(jobs) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('bt2', 'boss', { orgUnit: '公司领导' }), U('bE', 'boss', { orgUnit: '电商分公司' }), U('k', 'keeper'),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_jobs = jobs; S.customer_stock_ledger = []; S.diff_cases = []; S.oplogs = []; S.reqResults = []; S.counters = [];
}
const J = id => S.customer_stock_jobs.find(j => j._id === id);
const call = async (who, ev) => { as(who); return api.main(ev); };
const has = (o, re) => re.test(JSON.stringify(o || {}));
const FULLRE = new RegExp(FULL + '|' + FULL2);

(async () => {
  console.log('\n【d303】49c～49g 客户存货改单：打码、通知、领导三处一致、打码回传');

  console.log('\n49c · 改单记录打码');
  seed([job('ex', 'keeper_export', { reviewByOpenid: 'o-bt', reviewBy: '人bt' })]);
  await call('o-g', { action: 'applyCustChange', id: 'ex', rows: R0, reason: '换司机 电话' + FULL2, driver: '李四', driverPhone: FULL2, remark: '司机电话' + FULL2 });
  await call('o-k', { action: 'reviewCustChange', id: 'ex', pass: false, note: '电话' + FULL2 + '不对', seenRev: J('ex').rev });
  ok(has(J('ex').versions, FULLRE), '（前提）库里 versions 存着全号');
  const bd = await call('o-bt', { action: 'qCustStockDoc', id: 'ex' });
  ok(bd.ok && !has(bd.data.job.versions, FULLRE) && !has(bd.data.job.changeReturned, FULLRE), '★ 49c-1 领导详情：versions 单头电话、备注、对照、原因、退回原因都不带全号');
  seed([job('pa', 'pending_approval')]);
  await call('o-g', { action: 'applyCustChange', id: 'pa', rows: R0, reason: '换', driver: '李四', driverPhone: FULL2 });
  const bl = await call('o-bt', { action: 'custStockList' });
  ok(bl.ok && bl.data.jobs.length === 1 && !has(bl.data.jobs, FULLRE), '49c-2 领导列表：versions 不带全号');
  const kd = await call('o-k', { action: 'qCustStockDoc', id: 'pa' });
  ok(kd.ok && has(kd.data.job.versions, new RegExp(FULL2)), '49c-3 库管（能看全号）照旧全号');
  seed([job('rt', 'keeper_export')]);
  await call('o-g', { action: 'applyCustChange', id: 'rt', rows: R0, reason: '换 电话' + FULL2, driver: '李四', remark: '电话' + FULL2 });
  await call('o-k', { action: 'reviewCustChange', id: 'rt', pass: false, note: '已电话' + FULL2 + '联系', seenRev: J('rt').rev });
  const gd = await call('o-g', { action: 'qCustStockDoc', id: 'rt' });
  ok(gd.ok && !has(gd.data.job.versions, FULLRE) && !has(gd.data.job.changeReturned, FULLRE), '★ 49c-4 客户详情：改单原因、对照（备注）、退回原因都打码');

  console.log('\n49g · 同意 / 退回记岗位，客户只见岗位名');
  const v1 = J('rt').versions.slice(-1)[0], gv = (gd.data.job.versions || []).slice(-1)[0] || {};
  ok(v1.returnRole === 'keeper' && gv.returnWho === '库管' && !has(gd.data.job, /人k/), '49g-1 退回：versions 记 returnRole，客户看「库管」、不见人名');
  seed([job('ap', 'keeper_export')]);
  await call('o-g', { action: 'applyCustChange', id: 'ap', rows: R0, reason: '换', driver: '李四' });
  await call('o-k', { action: 'reviewCustChange', id: 'ap', pass: true, seenRev: J('ap').rev });
  const ga = await call('o-g', { action: 'qCustStockDoc', id: 'ap' });
  ok(J('ap').versions.slice(-1)[0].approveRole === 'keeper' && (ga.data.job.versions.slice(-1)[0] || {}).approveWho === '库管', '49g-2 同意：记 approveRole，客户看「库管」');

  console.log('\n49d · 回领导的改单只通知本部公司领导');
  seed([job('ex', 'wenxi_pending', { exported: true, reviewByOpenid: 'o-bt' })]);
  stub.__clearSent();
  await call('o-g', { action: 'requestCustChange', id: 'ex', rows: R0, reason: '换司机', driver: '李四' });
  const to = stub.__sent().map(x => (JSON.stringify(x.arg).match(/"touser":"([^"]+)"/) || [])[1]).sort().join(',');
  ok(J('ex').changePending.needBoss === true && to === 'o-bt,o-bt2', '★ 49d 通知只发 o-bt、o-bt2，分公司领导 o-bE 不收（' + to + '）');

  console.log('\n49e · 公司领导列表、详情、能批一致');
  const l2 = await call('o-bt2', { action: 'custStockList' }), d2 = await call('o-bt2', { action: 'qCustStockDoc', id: 'ex' });
  const lE = await call('o-bE', { action: 'custStockList' }), dE = await call('o-bE', { action: 'qCustStockDoc', id: 'ex' });
  ok(l2.ok && l2.data.jobs.some(j => j._id === 'ex') && d2.ok, '★ 49e-1 不是原审批人的公司领导：列表里有这张、详情能开');
  ok(lE.ok && !lE.data.jobs.length && !dE.ok, '49e-2 分公司领导：列表没有、详情拒');
  const rE = await call('o-bE', { action: 'reviewCustChange', id: 'ex', pass: true, seenRev: J('ex').rev });
  const r2 = await call('o-bt2', { action: 'reviewCustChange', id: 'ex', pass: true, seenRev: J('ex').rev });
  ok(!rE.ok && r2.ok && J('ex').driver === '李四', '49e-3 看得见的才能批：分公司领导拒、公司领导批成（' + rE.msg + ' / ' + (r2.msg || 'ok') + '）');
  seed([job('np', 'wenxi_pending', { exported: true })]);
  const l3 = await call('o-bt2', { action: 'custStockList' });
  ok(l3.ok && !l3.data.jobs.some(j => j._id === 'np'), '49e-4 没有待领导审的改单：已导出的单照旧不列');

  console.log('\n49f · 客户回传打码电话 / 空电话按「没改」');
  seed([job('in1', 'keeper_export')]);
  const gj = (await call('o-g', { action: 'qCustStockDoc', id: 'in1' })).data.job;
  let r = await call('o-g', { action: 'applyCustChange', id: 'in1', rows: R0, truck: gj.truck, driver: '李四', driverPhone: gj.driverPhone, reason: '只换司机' });
  const dv = J('in1').versions.slice(-1)[0];
  ok(/\*/.test(gj.driverPhone) && r.ok && !dv.diff.some(x => x.field === 'driverPhone') && dv.head.driverPhone === FULL, '★ 49f-1 回传打码电话：收，按没改（对照里没有电话、单头还是全号）（' + (r.msg || 'ok') + '）');
  await call('o-k', { action: 'reviewCustChange', id: 'in1', pass: true, seenRev: J('in1').rev });
  ok(J('in1').driverPhone === FULL && J('in1').driver === '李四', '49f-2 库管同意后：姓名生效，电话还是原来的全号，没写成打码值');
  seed([job('in2', 'keeper_export')]);
  // 2026-09-27 66：回传空电话从「按没改」改成拒——不静默清空，也不静默吞掉
  const v2 = JSON.stringify(J('in2').versions || []);
  r = await call('o-g', { action: 'applyCustChange', id: 'in2', rows: R0, driver: '李四', driverPhone: '', reason: '只换司机' });
  ok(!r.ok && r.msg === '司机电话不能直接删空，请走库管核对 / 异常' && J('in2').driverPhone === FULL && JSON.stringify(J('in2').versions || []) === v2 && !J('in2').changePending, '49f-3 回传空电话：拒，单头、版本、待审都不动（' + (r.msg || 'ok') + '）');
  const PG = require('fs').readFileSync(path.join(__dirname, '../miniprogram/pages/detail/index.js'), 'utf8');
  ok(/ph && ph !== this\._c8Phone0 && !\/\\\*\/\.test\(ph\) \? \{ driverPhone: ph \} : \{\}/.test(PG), '49f-4 改单页：电话没动、空、带 * 的不回传');

  // 2026-09-25 审核 5ah 49h（隔离审查员 iso49ab 3a / 3b / 3e）：拆两次改绕开领导——姓名、电话跟领导最后批过的单头累计比
  console.log('\n49h · 拆两次改：姓名、电话累计都变了回领导');
  const P1 = '13922223333';
  const mk = async id => { seed([job(id, 'pending_approval')]); await call('o-bt', { action: 'reviewCustStock', id: id, pass: true }); return J(id); };
  const kOK = async id => call('o-k', { action: 'reviewCustChange', id: id, pass: true, seenRev: J(id).rev });
  let jj = await mk('h1');
  ok(jj.status === 'keeper_export' && jj.approvedHead && jj.approvedHead.driver === '张三' && jj.approvedHead.driverPhone === FULL, '49h-0 建单审批通过：存 approvedHead（审批时的司机、电话）');
  await call('o-g', { action: 'applyCustChange', id: 'h1', rows: R0, driver: '李四', reason: '换人' });
  const nbA = J('h1').changePending.needBoss; await kOK('h1');
  await call('o-g', { action: 'applyCustChange', id: 'h1', rows: R0, driverPhone: P1, reason: '换号' });
  ok(nbA === false && J('h1').changePending.needBoss === true, '★ 49h-1 先改姓名（库管批）再只改电话：第二次回领导（' + nbA + ' → ' + J('h1').changePending.needBoss + '）');
  await mk('h2');
  await call('o-g', { action: 'applyCustChange', id: 'h2', rows: R0, driverPhone: P1, reason: '换号' }); const nbB = J('h2').changePending.needBoss; await kOK('h2');
  await call('o-g', { action: 'applyCustChange', id: 'h2', rows: R0, driver: '李四', reason: '换人' });
  ok(nbB === false && J('h2').changePending.needBoss === true, '★ 49h-2 反过来（先电话后姓名）：第二次回领导');
  await mk('h3');
  await call('o-g', { action: 'applyCustChange', id: 'h3', rows: R0, driver: '李四', reason: '换人' }); await kOK('h3');
  Object.assign(J('h3'), { status: 'wenxi_pending', exported: true });
  await call('o-g', { action: 'requestCustChange', id: 'h3', rows: R0, driverPhone: P1, reason: '换号' });
  ok(J('h3').changePending.needBoss === true, '★ 49h-3 导出前改姓名（库管）、导出后只改电话：回领导');
  await call('o-bt', { action: 'reviewCustChange', id: 'h3', pass: true, seenRev: J('h3').rev });
  ok(J('h3').approvedHead.driver === '李四' && J('h3').approvedHead.driverPhone === P1, '49h-4 领导批了：approvedHead 换成新单头');
  await mk('h5');
  await call('o-g', { action: 'applyCustChange', id: 'h5', rows: R0, driver: '李四', driverPhone: P1, reason: '换人换号' });
  const nb5 = J('h5').changePending.needBoss;
  await call('o-bt', { action: 'reviewCustChange', id: 'h5', pass: true, seenRev: J('h5').rev });
  await call('o-g', { action: 'applyCustChange', id: 'h5', rows: R0, driverPhone: '13944445555', reason: '又换号' });
  ok(nb5 === true && J('h5').approvedHead.driver === '李四' && J('h5').changePending.needBoss === false, '49h-5 领导批过姓名 + 电话以后，再只改电话：库管（累计从领导批过的新单头算）');
  seed([job('h6', 'keeper_export', { versions: [{ version: 1, byRole: 'guest', rows: R0, diff: [], status: 'base' }, { version: 2, byRole: 'guest', rows: R0, head: { driver: '李四' }, diff: [{ field: 'driver', from: '张三', to: '李四' }], status: 'applied' }], driver: '李四' })]);
  await call('o-g', { action: 'applyCustChange', id: 'h6', rows: R0, driverPhone: P1, reason: '换号' });
  ok(J('h6').changePending.needBoss === true, '49h-6 老单（没存 approvedHead）：改单记录里姓名改过已生效，再改电话回领导');

  // 2026-09-25 审核 5ai 49i / 5aj 49j、49k
  console.log('\n49i · 领导先按可见性回；批过的领导之后还能开');
  seed([job('np', 'keeper_export'), job('kp', 'keeper_export', { changePending: { kind: 'apply', version: 2, needBoss: false } })]);
  const i1 = await call('o-bt2', { action: 'reviewCustChange', id: 'nope', pass: true, seenRev: 1 });
  const i2 = await call('o-bt2', { action: 'reviewCustChange', id: 'np', pass: true, seenRev: 1 });
  const i3 = await call('o-bt2', { action: 'reviewCustChange', id: 'kp', pass: true, seenRev: 1 });
  ok(!i1.ok && i1.msg === '无权限或不存在' && i2.msg === i1.msg && i3.msg === i1.msg, '★ 49i-1 公司领导拿不存在 / 没改单 / 只等库管的单调：同一句「无权限或不存在」（' + [i1.msg, i2.msg, i3.msg].join(' / ') + '）');
  seed([job('ex', 'wenxi_pending', { exported: true, reviewByOpenid: 'o-bt' })]);
  await call('o-g', { action: 'requestCustChange', id: 'ex', rows: R0, reason: '换司机', driver: '李四' });
  await call('o-bt2', { action: 'reviewCustChange', id: 'ex', pass: true, seenRev: J('ex').rev });
  const i4 = await call('o-bt2', { action: 'qCustStockDoc', id: 'ex' }), i5 = await call('o-bE', { action: 'qCustStockDoc', id: 'ex' });
  ok(J('ex').driver === '李四' && i4.ok && !i5.ok, '49i-2 批完回领导的改单：批的那位领导之后详情照样能开（分公司领导照旧拒）（' + (i4.msg || 'ok') + '）');

  console.log('\n49j · approvedHead、changeBossBy 不下发');
  const hj = await mk('hj');
  const outs = [await call('o-bt', { action: 'qCustStockDoc', id: 'hj' }), await call('o-bt', { action: 'custStockList' }), await call('o-k', { action: 'qCustStockDoc', id: 'hj' }), await call('o-k', { action: 'custStockList' })];
  ok(hj.approvedHead && outs.every(r => r.ok && !/approvedHead|changeBossBy/.test(JSON.stringify(r.data))), '★ 49j 领导、库管的详情和列表都不带 approvedHead（全号单头）、changeBossBy（openid）');

  console.log('\n49k · 同一版姓名改回原值、同时改电话：照旧回领导');
  await mk('hk');
  await call('o-g', { action: 'applyCustChange', id: 'hk', rows: R0, driver: '李四', reason: '换人' }); await kOK('hk');
  await call('o-g', { action: 'applyCustChange', id: 'hk', rows: R0, driver: '张三', driverPhone: P1, reason: '人换回来、换号' });
  ok(J('hk').changePending.needBoss === true, '★ 49k 先改姓名（库管批）再同一版把姓名改回、同时改电话：回领导（49a 不被累计放松）');

  console.log(bad ? '\n❌ d303 有 ' + bad + ' 处不对' : '\n✅ d303 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
