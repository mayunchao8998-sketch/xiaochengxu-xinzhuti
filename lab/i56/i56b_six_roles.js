// 56b 隔离复核：六个内部身份 × qVehicle / qTruckHint / 同车牌提醒 / AI 车号查询 / 导出，看 applying 车（及撤回后的车）和司机
const path = require('path');
const T = require('./i56_common');
const { ok, seed, call, APP, H, carsOf, mst, say, S } = T;
const { load, as } = require('../load');
const AI = path.join(__dirname, '..', '..', 'cloudfunctions', 'ai');
const asst = require(path.join(AI, 'assistant.js'));
const data = require(path.join(AI, 'data.js'));
const aiMain = load('cloudfunctions/ai/index.js');
const ex = load('cloudfunctions/export/index.js');
const NOPE = '无权限或不存在';
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const E = '电商分公司';
const ROLES = { 'o-k 库管': 'o-k', 'o-a 运维': 'o-a', 'o-bt 公司领导': 'o-bt', 'o-bE 分公司领导': 'o-bE', 'o-s 业务经理': 'o-s', 'o-w 闻喜库': 'o-w' };
const extra = () => [T.U('bE', 'boss', { orgUnit: E }), T.U('s', 'sales', { orgUnit: E })];
async function half(who, K, trucks) {
  let fired = false;
  H.beforeAdd = async (name, d) => { if (name === 'customer_stock_jobs' && d && d.carSeq === 2 && !fired) { fired = true; const e = new Error('database request timeout (iso)'); e.errCode = -501001; throw e; } };
  const r = await call(who, Object.assign({ action: 'submitCustStock', reqId: K }, trucks || APP()));
  H.beforeAdd = null; return r;
}
const meOf = id => S.users.find(u => u._openid === id);
const envOf = me => ({ orders: data.orders, ownOrders: () => data.scopedOrders(me), prices: data.prices, plans: () => data.scopedPlans(me), priceDocs: () => data.all('prices', {}) });
// 泄露特征：车单号、jobId、司机名、全号、打码号尾四位
function leak(obj, j) {
  const s = JSON.stringify(obj || {}).split(String(j.truck || '#')).join('<车号>');
  const hits = [];
  if (j.code && s.includes(j.code)) hits.push('code');
  if (s.includes(String(j._id))) hits.push('id');
  if (j.driver && s.includes(j.driver)) hits.push('driver');
  const ph = String(j.driverPhone || '');
  if (ph && s.replace(/\s/g, '').includes(ph)) hits.push('phoneFull');
  else if (ph && /\*{2,}\s?\d{4}/.test(s) && s.includes(ph.slice(-4))) hits.push('phoneMasked');
  return hits;
}
async function probeAll(tag, j) {
  for (const [lab, o] of Object.entries(ROLES)) {
    const v = await call(o, { action: 'qVehicle', truck: j.truck });
    ok(leak(v.data, j).length === 0, tag + ' ' + lab + ' qVehicle → ' + (v.ok ? 'ok trips=' + (v.data.trips || []).length : '拒「' + v.msg + '」') + ' 命中 ' + JSON.stringify(leak(v.data, j)));
    const th = await call(o, { action: 'qTruckHint', truck: j.truck });
    ok(leak(th.data, j).length === 0, tag + ' ' + lab + ' qTruckHint → ' + JSON.stringify(th.ok ? th.data : th.msg) + ' 命中 ' + JSON.stringify(leak(th.data, j)));
    const me = meOf(o);
    let aiR;
    try { aiR = await asst.answer(me, 'vehicleTrips', { truck: j.truck, from: '2000-01-01', to: today() }, today(), envOf(me)); } catch (e) { aiR = { err: String(e.message) }; }
    ok(leak(aiR, j).length === 0, tag + ' ' + lab + ' AI vehicleTrips → ' + (aiR && aiR.data ? 'trips=' + aiR.data.trips : JSON.stringify(aiR).slice(0, 80)) + ' 命中 ' + JSON.stringify(leak(aiR, j)));
    let dt; try { dt = await data.vehicleTrips(me, j.truck.replace(/\s/g, ''), '2000-01-01', '2999-12-31'); } catch (e) { dt = { err: e.message }; }
    ok(leak(dt, j).length === 0, tag + ' ' + lab + ' ai/data.vehicleTrips 直调 命中 ' + JSON.stringify(leak(dt, j)));
    const l = await call(o, { action: 'custStockList' });
    ok(leak(l.data, j).length === 0, tag + ' ' + lab + ' custStockList 命中 ' + JSON.stringify(leak(l.data, j)) + (l.ok ? '' : ' 拒「' + l.msg + '」'));
    const d = await call(o, { action: 'qCustStockDoc', id: j._id });
    ok(!d.ok, tag + ' ' + lab + ' qCustStockDoc → ' + say(d));
  }
  // AI 入口：闻喜库调 assistant
  as('o-w'); const aw = await aiMain.main({ action: 'assistant', q: '晋测A0001 这辆车拉了几趟' });
  ok(!(aw && aw.ok), tag + ' o-w 闻喜库 ai.assistant → ' + JSON.stringify(aw).slice(0, 100));
  // 导出
  for (const o of ['o-k', 'o-a', 'o-bt', 'o-bE', 'o-s', 'o-w']) {
    as(o); const r1 = await ex.main({ type: 'custstocknotice', jobId: j._id, seenRev: Number(j.rev || 0) });
    as(o); const r0 = await ex.main({ type: 'custstocknotice', jobId: 'nx_' + Math.random(), seenRev: 0 });
    ok(!(r1 && r1.ok) && leak(r1, j).length === 0, tag + ' ' + o + ' export custstocknotice → 「' + (r1 && r1.msg) + '」；不存在的 id →「' + (r0 && r0.msg) + '」' + ((r1 && r1.msg) === (r0 && r0.msg) ? '' : '  [E4 话术不一致]'));
  }
  for (const o of ['o-k', 'o-a']) {
    const r1 = await call(o, { action: 'exportCustStock', id: j._id }), r0 = await call(o, { action: 'exportCustStock', id: 'nx_1' });
    ok(!r1.ok, tag + ' ' + o + ' api exportCustStock → 「' + r1.msg + '」；不存在 →「' + r0.msg + '」' + (r1.msg === r0.msg ? '' : '  [E4 话术不一致]'));
  }
}
async function plateNoteCheck(tag, j) {
  // 别家 B 用同一辆车提一张入库（applying / 撤回的不算在办，放行）
  T.clock.skew += 5000;
  const rb = await call('o-h', { action: 'submitCustStock', reqId: T.RID('pb'), direction: 'in', truck: j.truck, driver: '乙司机', driverPhone: '13911112222', rows: [{ spec: T.SPEC, pieces: 5, weight: Number((5 * T.PT).toFixed(3)) }] });
  const jb = S.customer_stock_jobs.find(x => x.companyKey === T.B && x.truck === j.truck);
  if (!jb) { ok(false, tag + ' (前提) 别家同车牌提交 ' + say(rb)); return; }
  for (const o of ['o-k', 'o-a', 'o-bt', 'o-bE', 'o-s']) {
    const d = await call(o, { action: 'qCustStockDoc', id: jb._id });
    const note = d.ok ? String(d.data.job.plateNote || '') : '';
    ok(!note, tag + ' ' + o + ' 看别家同车牌单 plateNote → ' + (d.ok ? JSON.stringify(note) : '拒「' + d.msg + '」') + (d.ok ? '' : ''));
  }
  // B 的单在 AI / qVehicle 里对库管出现是正常的；此处只看甲的车
  S.customer_stock_jobs = S.customer_stock_jobs.filter(x => x !== jb);
}
(async () => {
  console.log('\nA  applying 车（半张）');
  seed(extra());
  const K = T.RID('a');
  const r0 = await half('o-g', K);
  const j = carsOf(K)[0];
  ok(!!j && j.status === 'applying', '(前提) ' + say(r0) + ' 车 ' + (j && j.status));
  console.log('    半张时发出的订阅消息：' + JSON.stringify(T.sent.map(x => x.api + '→' + ((x.arg || {}).touser || ''))));
  const logHit = (S.oplogs || []).filter(x => JSON.stringify(x).includes(j.driverPhone));
  console.log('    oplogs 里含司机全号的条数：' + logHit.length);
  await probeAll('A', j);
  await plateNoteCheck('A', j);

  console.log('\nB  客户整张撤回后（applying → canceled）');
  const rw = await call('o-g', { action: 'withdrawCustApply', applyCode: mst(K).applyCode });
  const jw = carsOf(K)[0];
  ok(rw.ok && jw.status === 'canceled', '(前提) 撤回 ' + say(rw) + ' 车 ' + jw.status);
  await probeAll('B', jw);
  await plateNoteCheck('B', jw);

  console.log('\nC  运维核实页整张撤回后');
  seed(extra());
  const K2 = T.RID('c');
  await half('o-g', K2);
  T.clock.skew = 61000;
  await call('o-g', { action: 'reqVerifyOpen', id: K2 });
  const lv = await call('o-a', { action: 'qReqVerify' });
  const it = lv.ok ? (lv.data.list || [])[0] : null;
  const rv = it ? await call('o-a', { action: 'reqVerifyWithdraw', caseId: it._id, why: 'x' }) : { ok: false, msg: '无核实件' };
  const jc = carsOf(K2)[0];
  ok(rv.ok && jc.status === 'canceled', '(前提) 运维撤回 ' + say(rv) + ' 车 ' + (jc && jc.status));
  await probeAll('C', jc);

  console.log('\nD  客户 qVehicle / qTruckHint：别家客户看不到甲的 applying 车');
  seed(extra());
  const K3 = T.RID('d'); await half('o-g', K3); const jd = carsOf(K3)[0];
  const vh = await call('o-h', { action: 'qVehicle', truck: jd.truck }), th = await call('o-h', { action: 'qTruckHint', truck: jd.truck });
  ok(leak(vh.data, jd).length === 0 && leak(th.data, jd).length === 0, 'D o-h 别家客户 qVehicle/qTruckHint 命中 ' + JSON.stringify(leak(vh.data, jd).concat(leak(th.data, jd))));
  const vg = await call('o-g', { action: 'qVehicle', truck: jd.truck }), tg = await call('o-g', { action: 'qTruckHint', truck: jd.truck });
  console.log('    本公司客户 o-g qVehicle 命中 ' + JSON.stringify(leak(vg.data, jd)) + ' 键 ' + JSON.stringify([...T.keysDeep(vg.data)].filter(k => /phone|open|code/i.test(k))) + '；qTruckHint ' + JSON.stringify(tg.data));
  T.fin('i56b_six_roles');
})().catch(e => { console.error(e); process.exit(1); });
