// E8 批 1.5 · 最小止血包 旧前端契约测试（2026-09-24，代码）
// 线上现行版前端没有备份可跑，所以做「差分契约」：底版 api（_备份/api-index.js.before-20260921-代码2修复003，旧前端就是按它写的）
// 和止血包，在**同一份数据**上、七个岗位、底版分发表里的**每一个动作**各调一遍，比「返回」和「数据库变化」逐字一致——
// 一致就说明旧前端拿到的入参 / 出参 / 提示文字都没变。只在设计好的越权场景（下面 ②③）里允许不同，且只许回「无权限或不存在」。
// 用法：cd lab && node e8/contract.js
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, '..', 'node_modules'), path.join(__dirname, '..', 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('../load');
const BASE = load('lab/e8/_base/api/index.js');
const PKG = load('_E8止血包/api/index.js');
let bad = 0, n = 0;
const ok = (c, m, quiet) => { n++; if (!c) { bad++; console.log('  ❌ ' + m); } else if (!quiet) console.log('  ✅ ' + m); };
const PHONE_MAP = {};
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async (arg) => { const p = PHONE_MAP[arg.code]; if (!p) throw new Error('invalid'); return { phoneInfo: { purePhoneNumber: p, countryCode: '86' } }; } };
  return new Proxy({}, { get() { return async () => ({ errCode: 0 }); } });
} });
const A = '山西甲钢铁有限公司', B = '山西乙建材有限公司';
const U = (id, role, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true, phone: '139' + String(10000000 + id.length * 1111).slice(0, 8) }, extra || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('boss', 'boss'), U('keeper', 'keeper'), U('purchase', 'purchase'), U('sales', 'sales'), U('admin', 'admin'),
    U('guest', 'guest', { company: A, companyKey: A }), U('wenxi', 'wenxi')];
  S.orders = [{ _id: 'O1', code: 'SJTH-202609-001', mode: 'out', date: '2026-09-20', voided: false, exported: true, wxStatus: 'pending', party: A, salesOpenid: 'o-sales', salesManager: 'sales',
    truck: '晋A12345', items: [{ spec: 'Φ16×9000', weight: 20, pieces: 10, salePrice: 3300, truck: '晋A12345' }], totalWeight: 20, logs: [] },
    { _id: 'I1', code: 'RK-1', mode: 'in', date: '2026-09-18', voided: false, items: [{ spec: 'Φ16×9000', weight: 100, pieces: 50 }], totalWeight: 100, logs: [] }];
  // 底版建计划时第一条操作记录带 byRole（logOf）——造数照真样子写
  S.plans = [{ _id: 'P1', _openid: 'o-guest', customerName: A, schemeCode: 'SH-1', status: 'customer_submitted', rows: [{ spec: 'Φ16×9000', weight: 10 }], totalWeight: 10, createTime: new Date('2026-09-20T00:00:00Z'), logs: [{ byRole: 'guest', act: '客户提交计划' }] },
    { _id: 'P2', _openid: 'o-sales', customerName: A, schemeCode: 'SH-2', status: 'pending', salesOpenid: 'o-sales', rows: [{ spec: 'Φ16×9000', weight: 5 }], totalWeight: 5, createTime: new Date('2026-09-20T00:00:00Z'), logs: [{ byRole: 'sales', act: '录入计划' }] }];
  S.requests = []; S.counters = []; S.oplogs = []; S.prices = []; S.binder_marks = []; S.exports = []; S.millstock = [];
}
const clone = v => structuredClone(v);
function norm(x) {
  return JSON.stringify(x, (k, v) => {
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(v)) return 'T';
    if (typeof v === 'string' && /^[0-9a-f]{16,}$/i.test(v)) return 'H';
    if (typeof v === 'string' && /^id[a-z0-9]{10}$/.test(v)) return 'ID';   // 桩 add 自动生成的随机 _id（回执里的 id / orderIds 也是它）
    return v;
  });
}
async function runBoth(who, ev, pre) {
  seed(); if (pre) pre();
  const snap = clone(Object.fromEntries(Object.keys(S).filter(k => !/^__/.test(k)).map(k => [k, S[k]])));
  const restore = () => { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); Object.assign(S, clone(snap)); };
  restore(); as(who); const rb = await BASE.main(clone(ev)).catch(e => ({ threw: String(e && e.message) })); const sb = norm(Object.fromEntries(Object.keys(S).filter(k => !/^__/.test(k) && !(Array.isArray(S[k]) && !S[k].length)).sort().map(k => [k, S[k]])));
  restore(); as(who); const rp = await PKG.main(clone(ev)).catch(e => ({ threw: String(e && e.message) })); const sp = norm(Object.fromEntries(Object.keys(S).filter(k => !/^__/.test(k) && !(Array.isArray(S[k]) && !S[k].length)).sort().map(k => [k, S[k]])));   // 桩读不存在的集合会顺手建个空数组——空集合不算库变化
  if (process.env.E8DBG && sb !== sp) { let i = 0; while (i < sb.length && sb[i] === sp[i]) i++; console.log('   库差异 @' + i + '：底版 …' + sb.slice(Math.max(0, i - 80), i + 60) + '\n            止血包 …' + sp.slice(Math.max(0, i - 80), i + 60)); }
  return { rb, rp, same: norm(rb) === norm(rp) && sb === sp };
}

(async () => {
  console.log('\n【E8 止血包 · 旧前端契约】');
  const SRC = fs.readFileSync(path.join(__dirname, '_base/api/index.js'), 'utf8');
  const acts = Array.from(new Set((SRC.match(/case '([a-zA-Z]+)':/g) || []).map(s => s.slice(6, -2)))).concat(['me', 'login', 'logout', 'qPublicStock']);
  const EV = { id: 'P1', planId: 'P1', orderId: 'O1', truck: '晋A12345', reason: '测试', note: '测试', pass: true, company: A, rows: [{ spec: 'Φ16×9000', weight: 1 }], days: 90 };
  console.log('\n① 七个岗位 × 底版全部 ' + acts.length + ' 个动作：返回和数据库变化逐字一致');
  let diff = [];
  for (const role of ['boss', 'keeper', 'purchase', 'sales', 'admin', 'guest', 'wenxi']) {
    for (const a of acts) {
      const r = await runBoth('o-' + role, Object.assign({ action: a }, EV));
      n++; if (!r.same && process.env.E8DBG) { console.log(role, a, JSON.stringify(r.rb).slice(0,200)); }
      if (!r.same) diff.push(role + '·' + a + '：底版 ' + norm(r.rb).slice(0, 80) + ' ｜ 止血包 ' + norm(r.rp).slice(0, 80));
    }
  }
  ok(diff.length === 0, '正常数据上 7 × ' + acts.length + ' = ' + (7 * acts.length) + ' 次调用，止血包和底版逐字一致' + (diff.length ? '；不一致 ' + diff.length + ' 处：\n     ' + diff.slice(0, 12).join('\n     ') : ''));

  console.log('\n①b 旧前端真实参数（隔离审查 6）：七个客户动作在底版上真调通，止血包逐字一致');
  const ROWS = [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 5, price: 3500, salePrice: 3500, quotePrice: 3500 }];
  const real = () => {
    S.users.push(U('g0', 'guest', { company: '' }));
    S.orders.push({ _id: 'I2', code: 'RK-2', mode: 'in', date: '2026-09-18', voided: false, items: [{ spec: 'Φ16×9000', weight: 100, pieces: 50, cat: '螺纹钢' }], totalWeight: 100, logs: [] });
    S.prices = [{ _id: 'PR', date: '2026-09-18', spread: 100, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
    S.plans.push({ _id: 'PL', _openid: 'o-guest', customerName: A, schemeCode: 'SH-L', status: 'locked', lockMode: true, salesOpenid: 'o-sales', rows: ROWS.map(x => Object.assign({}, x)), totalWeight: 5, trucks: [], createTime: new Date('2026-09-20T00:00:00Z'), logs: [{ byRole: 'guest', act: '提交' }], lockAt: new Date('2026-09-23T00:00:00Z') },
      { _id: 'PA', _openid: 'o-guest', customerName: A, schemeCode: 'SH-A', status: 'approved', salesOpenid: 'o-sales', orderId: '', rows: ROWS, totalWeight: 5, createTime: new Date('2026-09-20T00:00:00Z'), logs: [{ byRole: 'guest' }] });
    S.plans.push({ _id: 'PR2', _openid: 'o-guest', customerName: A, schemeCode: 'SH-R', status: 'approved', salesOpenid: 'o-sales', orderId: '', rows: ROWS, totalWeight: 5, createTime: new Date('2026-09-20T00:00:00Z'), logs: [{ byRole: 'guest' }], withdrawPending: true });
    S.requests.push({ _id: 'RQ', kind: 'plan', type: 'withdraw', planId: 'PR2', status: 'pending', _openid: 'o-guest', reason: '不要了' });
  };
  // 补过司机的锁货计划长这样：底版 fillLockTrucks 把计划的货物行挂到第一辆车上
  const LOCKED_TRUCKS = () => [{ truckNo: '晋A12345', driver: '老王', driverPhone: '13800000001', driverIdNo: '110101199003074514', rows: ROWS.map(x => Object.assign({}, x)) }];
  const TRUCKS = [{ truckNo: '晋A12345', driver: '老王', driverPhone: '13800000001', driverIdNo: '110101199003074514', rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 5, salePrice: 3500, price: 3500 }] }];
  for (const [label, who, ev] of [
    ['submitPlan', 'o-guest', { action: 'submitPlan', rows: ROWS, projectName: '项目', address: '闻喜', salesManager: 'sales', delivery: 'self' }],
    ['updateMyPlan', 'o-guest', { action: 'updateMyPlan', planId: 'P1', rows: ROWS, projectName: '项目2', address: '闻喜', salesManager: 'sales' }],
    ['fillLockTrucks', 'o-guest', { action: 'fillLockTrucks', planId: 'PL', trucks: TRUCKS }],
    ['issuePickup', 'o-guest', { action: 'issuePickup', id: 'PL' }],
    ['applyPlanWithdraw', 'o-guest', { action: 'applyPlanWithdraw', planId: 'PA', reason: '不要了' }],
    ['cancelRequest', 'o-guest', { action: 'cancelRequest', id: 'RQ' }],
    ['setCompany', 'o-g0', { action: 'setCompany', company: '山西丙钢铁有限公司' }]]) {
    const rr0 = await runBoth(who, ev, () => { real(); if (label === 'issuePickup') S.plans.find(p => p._id === 'PL').trucks = LOCKED_TRUCKS(); });
    ok(rr0.rb && rr0.rb.ok && rr0.same, label + '：底版真调通（' + (rr0.rb.ok ? '成功' : rr0.rb.msg) + '），止血包返回和库变化逐字一致' + (rr0.same ? '' : '（止血包：' + JSON.stringify(rr0.rp).slice(0, 80) + '）'));
  }

  console.log('\n② 闸一：被删 / 被驳回的人换公司、换岗重新注册');
  const reg = async (M, oid, ev) => { PHONE_MAP['c-' + oid] = '13911112222'; as(oid); const bp = await M.main({ action: 'bindPhone', code: 'c-' + oid }); as(oid); return M.main(Object.assign({ action: 'register', name: '重来的人', phone: '13911112222', phoneSig: bp.data && bp.data.phoneSig }, ev)); };
  for (const [label, ev] of [['换公司（客户 → 乙）', { role: 'guest', company: B }], ['换岗（客户 → 库管）', { role: 'keeper', orgUnit: '物资贸易总部' }]]) {
    seed(); S.users = S.users.filter(u => u._openid !== 'o-guest');   // 账号被物理删了，单还在
    const rb = await reg(BASE, 'o-guest', ev);
    seed(); S.users = S.users.filter(u => u._openid !== 'o-guest');
    const rp = await reg(PKG, 'o-guest', ev);
    ok(rb.ok && !rp.ok && rp.msg === '无权限或不存在', label + '：底版放行（' + (rb.ok ? '放行' : rb.msg) + '），止血包拒「' + rp.msg + '」');
  }
  seed(); S.users = S.users.filter(u => u._openid !== 'o-guest');
  const rsame = await reg(PKG, 'o-guest', { role: 'guest', company: A });
  ok(rsame.ok, '回原公司重新注册：止血包照样放行（' + (rsame.ok ? '放行' : rsame.msg) + '）');
  seed();
  as('o-admin'); let rr = await PKG.main({ action: 'setUserRole', id: 'u-guest', role: 'sales' });
  ok(!rr.ok && rr.msg === '无权限或不存在', '改岗：名下有单的客户改成业务经理，止血包拒（「' + rr.msg + '」）');

  console.log('\n③ 闸二：已经换了公司的账号（底版时期搬走的），读写不到原公司的单');
  const moved = () => { const g = S.users.find(u => u._openid === 'o-guest'); g.company = B; g.companyKey = B; };
  let r = await runBoth('o-guest', { action: 'myPlans' }, moved);
  const codes = x => ((x && x.data) || []).map(p => p.schemeCode).join(',');
  ok(/SH-1/.test(codes(r.rb)) && !/SH-1/.test(codes(r.rp)), 'myPlans：底版给了原公司的计划（' + codes(r.rb) + '），止血包不给（' + (codes(r.rp) || '无') + '）');
  for (const a of ['updateMyPlan', 'cancelMyPlan', 'fillLockTrucks', 'issuePickup', 'applyPlanWithdraw']) {
    r = await runBoth('o-guest', { action: a, planId: 'P1', id: 'P1', reason: '测试' }, moved);
    ok(!r.rp.ok && r.rp.msg === '无权限或不存在', a + '：止血包回「' + r.rp.msg + '」（底版：' + (r.rb.ok ? '放行' : r.rb.msg) + '）');
  }
  r = await runBoth('o-guest', { action: 'qPlanSuggest' }, () => { moved(); S.plans[0].driver = '老王'; S.plans[0].truckNo = '晋A99999'; });
  ok(!((r.rp.data || {}).drivers || []).some(d => d.driver === '老王'), 'qPlanSuggest：止血包不带出原公司计划里的司机');

  // 隔离审查 1：诱饵 planId——issuePickup 只认 id，原来只核 planId||id
  r = await runBoth('o-guest', { action: 'issuePickup', id: 'PL', planId: 'PMINE' }, () => { real(); S.plans.find(p => p._id === 'PL').trucks = LOCKED_TRUCKS(); moved(); S.plans.push({ _id: 'PMINE', _openid: 'o-guest', customerName: B, schemeCode: 'SH-M', status: 'customer_submitted', rows: [], createTime: new Date('2026-09-21T00:00:00Z'), logs: [] }); });
  ok(r.rb.ok && !r.rp.ok && r.rp.msg === '无权限或不存在', '★ 诱饵 planId（自己的）+ id（原公司锁货计划）：底版开出提货单，止血包拦（「' + r.rp.msg + '」）');
  // 隔离审查 4：cancelRequest 过闸二
  r = await runBoth('o-guest', { action: 'cancelRequest', id: 'RQ' }, () => { real(); moved(); });
  ok(r.rb.ok && !r.rp.ok && r.rp.msg === '无权限或不存在', '★ cancelRequest：原公司计划的撤回申请，底版让撤，止血包拦');
  // 隔离审查 2：companyKey 和 company 不一致的老账号，任一对上都算自己的
  r = await runBoth('o-guest', { action: 'myPlans' }, () => { const g = S.users.find(u => u._openid === 'o-guest'); g.companyKey = '旧写法的key'; });
  ok(/SH-1/.test(codes(r.rp)), 'companyKey 和 company 不一致的老账号：按 company 对上，照样看得到自己的单（' + codes(r.rp) + '）');
  // 隔离审查 3：被删的内部员工（没有 users 记录）
  const internalSeed = role0 => () => { S.users = S.users.filter(u => u._openid !== 'o-sales'); S.plans.forEach(p => { if (p._openid === 'o-sales') p.logs = [{ byRole: role0, act: '录入' }]; }); };
  seed(); internalSeed('sales')();
  let rq = await reg(PKG, 'o-sales', { role: 'sales', orgUnit: '物资贸易总部' });
  ok(rq.ok, '被删的业务经理按原岗位重新申请：照常放行（' + (rq.ok ? '放行' : rq.msg) + '）');
  seed(); internalSeed('sales')();
  rq = await reg(PKG, 'o-sales', { role: 'keeper', orgUnit: '物资贸易总部' });
  ok(!rq.ok && rq.msg === '请先走交接', '被删的业务经理换岗重新申请：「' + rq.msg + '」');
  seed(); internalSeed('sales')();
  rq = await reg(PKG, 'o-sales', { role: 'guest', company: '山西丁新公司有限公司' });
  ok(!rq.ok && rq.msg === '无权限或不存在', '被删的业务经理改注册客户：拒（「' + rq.msg + '」）');
  // 线上 30 张提交人查不到、单上没有岗位痕迹的：不当客户单（不按单上公司名推他以前是客户）
  seed(); S.users = S.users.filter(u => u._openid !== 'o-sales'); S.plans.forEach(p => { if (p._openid === 'o-sales') p.logs = []; });
  rq = await reg(PKG, 'o-sales', { role: 'sales', orgUnit: '物资贸易总部' });
  ok(rq.ok, '提交人查不到、单上没岗位痕迹：不当客户单，按内部岗重新申请放行（' + (rq.ok ? '放行' : rq.msg) + '）');

  console.log('\n④ 入口开关');
  const sw = () => { S.switches = [{ _id: 'entry', paused: true }]; };
  for (const [a, who] of [['submitPlan', 'o-guest'], ['addOrder', 'o-keeper'], ['setUserRole', 'o-admin']]) {
    seed(); sw(); as(who); const x = await PKG.main({ action: a, id: 'u-sales', role: 'keeper' });
    ok(!x.ok && x.msg === '系统维护中，稍后再试', a + '：开关关着 → 「' + x.msg + '」');
  }
  seed(); sw(); PHONE_MAP['c-o-new'] = '13922223333'; as('o-new'); let x = await PKG.main({ action: 'register', name: '新人', role: 'guest', company: '山西丙公司有限公司' });
  ok(!x.ok && x.msg === '系统维护中，稍后再试', 'register：开关关着 → 「' + x.msg + '」');
  for (const [a, who] of [['myPlans', 'o-guest'], ['qStock', 'o-keeper'], ['qFlow', 'o-boss'], ['qWenxiTasks', 'o-wenxi']]) {
    seed(); sw(); as(who); const y = await PKG.main({ action: a });
    ok(y.ok || y.msg !== '系统维护中，稍后再试', a + '：读照常（' + (y.ok ? '给了' : y.msg) + '）');
  }
  seed(); S.switches = [{ _id: 'entry', pause: { submitPlan: true } }]; as('o-keeper'); x = await PKG.main({ action: 'addOrder' });
  ok(x.msg !== '系统维护中，稍后再试', '单停 submitPlan 时 addOrder 照常（' + (x.ok ? '放行' : x.msg) + '）');
  seed(); delete S.switches; S.__missing = ['switches']; as('o-guest'); x = await PKG.main({ action: 'submitPlan' });
  ok(x.msg !== '系统维护中，稍后再试', 'switches 集合不存在：当作不停（' + (x.ok ? '放行' : x.msg) + '）'); S.__missing = [];

  seed(); S.switches = [{ _id: 'entry', pause: { issueSaleBill: true } }]; as('o-sales'); x = await PKG.main({ action: 'issueSaleBill' });
  ok(x.msg === '系统维护中，稍后再试', 'issueSaleBill 可停（审核 09-24 加）');
  const DEF = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '_E8止血包', 'switches-默认配置.json'), 'utf8'));
  seed(); S.switches = [DEF.entry, DEF.guestRead]; as('o-keeper'); x = await PKG.main({ action: 'addOrder' });
  ok(x.msg !== '系统维护中，稍后再试', '默认配置：addOrder 不停（入库是事后记录）（' + x.msg + '）');
  as('o-guest'); x = await PKG.main({ action: 'submitPlan' }); ok(x.msg === '系统维护中，稍后再试', '默认配置：客户提计划停');
  as('o-guest'); x = await PKG.main({ action: 'myPlans' }); ok(x.ok, '默认配置：客户读照常（guestRead 开着）');
  seed(); S.switches = [{ _id: 'guestRead', open: false }];
  for (const [a, who, blocked] of [['myPlans', 'o-guest', true], ['qGuestStock', 'o-guest', true], ['qPlanSuggest', 'o-guest', true], ['qStock', 'o-keeper', false], ['qFlow', 'o-boss', false]]) {
    as(who); const y = await PKG.main({ action: a }); ok((y.msg === '系统维护中，稍后再试') === blocked, '读开关关着：' + who + ' ' + a + (blocked ? ' 停' : ' 照常'));
  }

  // 隔离审查 5：开关读不到（超时 / 没权限）按停处理
  seed(); S.__throwOn = { switches: 'database request timeout' }; as('o-guest'); x = await PKG.main({ action: 'submitPlan' });
  ok(x.msg === '系统维护中，稍后再试', '开关读超时：写按停处理');
  as('o-guest'); x = await PKG.main({ action: 'myPlans' });
  ok(x.msg === '系统维护中，稍后再试', '开关读超时：客户读也按停处理');
  as('o-keeper'); x = await PKG.main({ action: 'qStock' });
  ok(x.msg !== '系统维护中，稍后再试', '　内部岗读照常'); S.__throwOn = null;

  console.log(bad ? ('\n❌ 契约有 ' + bad + ' 处不对（共核 ' + n + '）') : ('\n✅ 契约全部通过（共核 ' + n + '）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
