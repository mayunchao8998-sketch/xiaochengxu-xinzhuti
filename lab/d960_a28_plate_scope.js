// d960 · A28 车辆提醒不露别家（任务书定稿 10-03 甲二 5「提醒里不露别家名称和记录」、_other 车牌行「只留授权单号、状态和数量摘要」）
// 断言：plateNote 只从本人按单号能看的单里找上一张，只出单号 / 状态 / 数量；别家公司名不出现在任何回包；本人看不到的单不出、也不提示「有别家用过」。
// 越权自测：客户知道别家车牌，直接调 qCustStockDoc / custStockList / qTruckHint / qVehicle / submitCustStock，拿不到别家的公司名、单号、司机。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = 'FAKE_甲钢铁有限公司', B = 'FAKE_乙路桥有限公司', BC = 'FAKE-KH-B-1';
const PA = 'FAKE·A0003', PB = 'FAKE·B0007';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const JOB = (id, x) => Object.assign({ _id: id, direction: 'in', status: 'completed', date: today, driver: 'FAKE_司机', driverPhone: '10000000000', rows: [{ spec: 'Φ20×12', pieces: 10, weight: 4 }], wenxiBills: [], logs: [] }, x);
function seed(bStatus) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('k', 'keeper'), U('b', 'boss'), U('bu', 'boss', { orgUnit: 'FAKE_分公司' }), U('s', 'sales'),
    U('gA', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('gB', 'guest', { company: B, companyKey: B, companyRole: 'owner' })];
  S.customer_stock_jobs = [
    JOB('jB', { code: BC, customerOpenid: 'o-gB', customerName: 'FAKE_乙经办', companyKey: B, company: B, status: bStatus || 'completed', truck: PA, driver: 'FAKE_乙司机', driverPhone: '10000000007', createTime: new Date(Date.now() - 86400e3) }),
    JOB('jA', { code: 'FAKE-KH-A-1', customerOpenid: 'o-gA', companyKey: A, company: A, status: 'pending_approval', truck: PA, createTime: new Date() }),
    JOB('jB2', { code: 'FAKE-KH-B-2', customerOpenid: 'o-gB', companyKey: B, company: B, truck: PB, driver: 'FAKE_乙司机二', driverPhone: '10000000008', createTime: new Date(Date.now() - 2 * 86400e3) })];
  S.customer_stock_ledger = [{ companyKey: A, customerOpenid: 'o-gA', direction: 'in', spec: 'Φ20×12', pieces: 100, weight: 40 }];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = [];
}
const call = async (o, ev) => { as(o); return api.main(ev); };
const J = x => JSON.stringify(x || {});
const noB = x => !J(x).includes(B) && !J(x).includes('FAKE_乙经办');
const notesOf = l => ((l.data && l.data.jobs) || []).map(j => j.plateNote || '').filter(Boolean);
(async () => {
  console.log('\n【d960】A28 车辆提醒只出授权单的单号 / 状态 / 数量');

  seed();
  let d = await call('o-k', { action: 'qCustStockDoc', id: 'jA' });
  const n = String((d.data && d.data.job && d.data.job.plateNote) || '');
  ok(d.ok && n === '这辆车上一单 ' + BC + ' 已完成 4 吨 10 件', 'd960-1 库管详情：提醒只出单号、状态、数量（' + n + '）');
  ok(d.ok && noB(d.data), 'd960-2 库管详情回包里没有别家公司名 / 经办名');
  let l = await call('o-k', { action: 'custStockList' });
  ok(l.ok && notesOf(l).length > 0 && notesOf(l).every(x => !x.includes(B) && !x.includes(A)), 'd960-3 库管列表卡片提醒：不出任何公司名（' + J(notesOf(l)) + '）');
  d = await call('o-a', { action: 'qCustStockDoc', id: 'jA' });
  ok(d.ok && /^这辆车上一单 /.test(d.data.job.plateNote || '') && noB(d.data), 'd960-4 运维详情同库管：只出单号、状态、数量，没有别家名');

  // 公司领导：上一张（别家、已完成）不在他能看的范围 → 不出、不暗示
  d = await call('o-b', { action: 'qCustStockDoc', id: 'jA' });
  ok(d.ok && !d.data.job.plateNote && noB(d.data) && !J(d.data).includes(BC), 'd960-5 公司领导：上一张别家单他看不到——提醒空、回包无别家名、无别家单号（' + J(d.data.job.plateNote) + '）');
  l = await call('o-b', { action: 'custStockList' });
  ok(l.ok && noB(l.data) && !J(l.data).includes(BC) && notesOf(l).length === 0, 'd960-6 公司领导列表：无别家名、无别家单号、无提醒');
  // 上一张别家单正待他审批（他按单号能看）→ 出单号 / 状态 / 数量，仍不出名字
  seed('pending_approval');
  d = await call('o-b', { action: 'qCustStockDoc', id: 'jA' });
  ok(d.ok && new RegExp('^这辆车上一单 ' + BC + ' ').test(d.data.job.plateNote || '') && !(d.data.job.plateNote || '').includes(B), 'd960-7 上一张正待他审批：公司领导看得到单号、状态、数量，不出别家名（' + d.data.job.plateNote + '）');

  // 分公司领导、业务经理：一概拿不到
  seed();
  for (const o of ['o-bu', 'o-s']) {
    const r1 = await call(o, { action: 'qCustStockDoc', id: 'jA' }), r2 = await call(o, { action: 'custStockList' });
    ok(noB(r1) && noB(r2) && !J(r1).includes(BC) && !J(r2).includes(BC), 'd960-8 ' + o + ' 详情 / 列表：无别家名、无别家单号（' + (r1.msg || 'ok') + ' / ' + (r2.msg || 'ok') + '）');
  }

  // 越权自测：客户甲知道别家车牌直接调
  seed();
  const probes = [
    ['qCustStockDoc 自己的单', { action: 'qCustStockDoc', id: 'jA' }], ['qCustStockDoc 别家单号', { action: 'qCustStockDoc', id: 'jB' }],
    ['custStockList', { action: 'custStockList' }], ['qTruckHint 别家车', { action: 'qTruckHint', truck: PB }], ['qTruckHint 同车', { action: 'qTruckHint', truck: PA }],
    ['qVehicle 别家车', { action: 'qVehicle', truck: PB }], ['qVehicle 同车', { action: 'qVehicle', truck: PA }],
    ['submitCustStock 用别家车', { action: 'submitCustStock', reqId: 'rfake' + Date.now().toString(16).padEnd(28, '0'), direction: 'out', truck: PB, driver: 'FAKE_司机', driverPhone: '10000000009', rows: [{ spec: 'Φ20×12', pieces: 5, weight: 2 }] }]];
  for (const [t, ev] of probes) {
    const r = await call('o-gA', ev);
    ok(noB(r) && !J(r).includes(BC) && !J(r).includes('FAKE-KH-B-2') && !J(r).includes('FAKE_乙司机') && !J(r).includes('1000000000') && !J(r).includes('plateNote'), 'd960-9 客户甲 ' + t + '：无别家名 / 单号 / 司机 / 电话、无 plateNote（' + (r.ok ? 'ok' : r.msg) + '）');
  }

  // 静态：提醒拼字不碰公司名 / 客户名字段，且只从 csInternalDocOk 放行的单里找
  const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  const body = (src.match(/function plateNoteOf\(me, j, list\) \{[\s\S]*?\n\}/) || [''])[0];
  ok(!!body && /csInternalDocOk\(me, x\)/.test(body) && !/\.company\b|customerName|companyName/.test(body), 'd960-10 静态：plateNoteOf 只从本人能看的单里找、不读 company / customerName');

  console.log(bad ? '\n❌ d960 有 ' + bad + ' 处不对' : '\n✅ d960 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
