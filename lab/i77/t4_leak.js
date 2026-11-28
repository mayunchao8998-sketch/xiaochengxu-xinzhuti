// T4 客户现货 / AI：翻页读全后跨客户、跨单位不带出单家信息；失败回话白名单
// 2026-10-17 审核：aab144ed（B 组 S）qGuestStock 不再回逐规格 locked，只回已锁合计 lockedTotal；下面按合计核
const C = require('./common');
const { S, call, ok, seed, SPECS, EDGE, aiData, assistant, scan } = C;
const ALLOWED = { ok: 1, data: 1, msg: 1, specs: 1, lockedTotal: 1, spec: 1, left: 1, pieces: 1, weight: 1 };
function keysOK(r) { const bad = []; scan(r, (k, v, p) => { if (!/^\d+$/.test(k) && !ALLOWED[k]) bad.push(p); }); return bad; }
(async () => {
  seed(2500, 1200);
  // 单家独占一个规格：只有乙公司锁了 Φ32
  S.plans.push({ _id: 'solo', schemeCode: 'JH-SOLO', status: 'locked', mode: 'lock', customerName: '乙公司', companyKey: '乙公司', orgUnit: '分公司X', rows: [{ spec: 'Φ32×12000', weight: 13.37, pieces: 3 }] });
  S.orders[0].items.push({ spec: 'Φ32×12000', weight: 50, pieces: 10 });
  const gA = await call('o-g', { action: 'qGuestStock' });
  const gB = await call('o-g2', { action: 'qGuestStock' });
  ok(keysOK(gA).length === 0, '客户现货只含白名单字段（多出：' + keysOK(gA).slice(0, 5).join(',') + '）');
  const J = JSON.stringify(gA);
  ok(!/JH-|solo|p0\d{5}|甲公司|乙公司|分公司|orgUnit|_id|openid|price|cost/i.test(J), '客户现货递归无计划号 / 公司 / 单位 / openid / 价');
  ok(JSON.stringify(gA.data) === JSON.stringify(gB.data), '甲、乙两家看到的完全一样（占用按规格全局，不按公司分）');
  const solo = gA.data.lockedTotal;
  console.log('    甲看已锁合计：' + JSON.stringify(solo) + '（含乙一家锁的 Φ32，客户只见合计）');
  // AI 客户问现货：同一份
  const at = await assistant.answer(S.users[2], 'stock', {}, '2026-09-26', {});
  ok(!/JH-|solo|甲公司|乙公司|分公司/.test(JSON.stringify(at)), 'AI 客户现货答复无计划号 / 公司');
  ok(!('locked' in at) && !(at.table || []).some(r => Object.keys(r).some(k => /锁/.test(k))), 'AI 客户现货不下发已锁明细：' + Object.keys((at.table || [])[0] || {}).join('/'));
  // 失败时：回话只 ok/msg
  S.__aggThrowNth = { col: 'plans', skip: 0 };   // 2026-09-26 77b 收进 lab：占用改一次聚合，没有页了——读不全改成那一次聚合失败
  const gf = await call('o-g', { action: 'qGuestStock' });
  ok(JSON.stringify(Object.keys(gf).sort()) === '["msg","ok"]' && gf.msg === '暂时办不了，请稍后再试', '读不全：客户只拿到 ' + JSON.stringify(gf));
  S.__throwNth = null;
  // 客户提计划读不全：话术
  S.__aggThrowNth = { col: 'plans', skip: 0 };   // 同上
  as_ = null;
  const rs = await call('o-g', { action: 'submitPlan', salesManager: '业务', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-09-26',
    trucks: [{ truckNo: '晋A00002', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows: [{ cat: '螺纹钢', spec: SPECS[1], weight: 1 }] }] });
  ok(!rs.ok && JSON.stringify(Object.keys(rs).sort()) === '["msg","ok"]', '客户提计划读不全：' + JSON.stringify(rs));
  S.__throwNth = null;
  // 上限：客户只见话术
  seed(20000, 0, { noNoise: true });
  const gc = await call('o-g', { action: 'qGuestStock' });
  ok(!/20000|超过|没读全/.test(JSON.stringify(gc)), '上限：客户看不到「超过 20000」原话：' + JSON.stringify(gc));
  // 分公司领导看看板「已锁」：全公司的（内部，按规格）
  process.exit(C.done() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
var as_;
