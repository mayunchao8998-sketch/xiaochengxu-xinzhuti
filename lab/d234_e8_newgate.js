// ★ 本文件是 lab/d234 的 B 案改版草稿，代码照此改 lab 版（审核 09-26 定：返修 54 选 B——闻喜库在任何闸态都不认「退出」）
//   依据：用户 09-23 原话「闻喜库要彻底解决登录不上去的问题」（docs/改动文件清单-20260918.md §74）；闻喜库手机从不退出（B5）
//   只改了「7 闻喜库退出」那几条（组合 ① 三遍、组合 ② 补一遍）；别的断言与 lab 版逐字相同
// d234 · 2026-09-24 E8 §十五（Codex 第六轮第 1 条）：新门槛开关 switches.newGate + 旧前端双兼容
// 旧前端 = 请求不带 _fv（线上旧版前端）；新前端 = utils/api.js 带 _fv:2
// 组合 ①　旧前端 + 门槛关（含读不到 / 没记录）：7 项按旧办法走通（第 7 项闻喜库退出除外：审核 09-26 定 B，任何闸态都不记、不认）
// 组合 ②　新前端 + 门槛关：照旧流程能走（带了单位、公司的照新规则存）
// 组合 ③　旧前端 + 门槛开：碰到新门槛回「请更新小程序后再试」，不写半截数据；只读的照常
// 新前端 + 门槛开：新规则
// I8 闸不挂开关
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const OU = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'orgunits.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const UPD = '请更新小程序后再试';
const OLD = { _fv: undefined }, NEW = { _fv: 2 };
const PHONE_MAP = {};
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async (arg) => { const p = PHONE_MAP[arg.code]; if (!p) throw new Error('invalid'); return { phoneInfo: { purePhoneNumber: p, countryCode: '86' } }; } };
  return new Proxy({}, { get() { return async () => ({ errCode: 0 }); } });
} });
let seq = 0;
const call = async (who, ev) => { as(who); return api.main(ev); };
const Uo = oid => S.users.find(u => u._openid === oid);
async function reg(openid, ev, fe) {
  const phone = '1870000' + String(1000 + (++seq));
  PHONE_MAP['c-' + openid] = phone;
  const bp = await call(openid, Object.assign({ action: 'bindPhone', code: 'c-' + openid }, fe));
  return call(openid, Object.assign({ action: 'register', name: '新人' + seq, phone: phone, phoneSig: bp.data && bp.data.phoneSig }, ev, fe));
}
const CO = '山西立昂钢铁有限公司';
function seed(gate) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__newGate = undefined; S.__throwOn = null;
  S.users = [
    { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phone: '13900000001' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phone: '13900000002', company: OU.INTERNAL_COMPANY, orgUnit: '贸易分公司' },
    { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phone: '13900000005', company: OU.INTERNAL_COMPANY, orgUnit: '贸易分公司' },
    { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phone: '13900000003', company: CO, companyKey: CO, companyRole: 'owner', orgUnit: '贸易分公司' },   // 2026-10-03 审核 1640 乙：客户也有单位（输入补全，否则被资料闸锁）
    { _id: 'g0', _openid: 'o-g0', name: '老客户', role: 'guest', status: 'active', phone: '13900000006', company: '', companyKey: '', orgUnit: '贸易分公司' },   // 2026-10-03 审核 1640 乙：老客户补上单位（输入补全；否则缺单位的老客户会先被资料闸锁住、测不到本演练原意）
    { _id: 'w', _openid: 'o-w', name: '闻喜库', role: 'wenxi', status: 'active', phone: '13900000007' }
  ];
  S.requests = []; S.counters = []; S.oplogs = []; S.plans = []; S.orders = []; S.customer_stock_jobs = []; S.reqResults = [];
  S.recon_exceptions = [{ _id: 'rx1', status: 'open', date: '2026-09-20', note: '差 0.3 吨' }];
  S.plans.push({ _id: 'PX', _openid: 'o-x', byRole: 'guest', companyKey: '别家公司有限公司', customerName: '别家公司有限公司', status: 'pending', rows: [], trucks: [], logs: [], createTime: new Date() });
  if (gate === 'on') S.switches = [{ _id: 'newGate', open: true }];
  else if (gate === 'off') S.switches = [{ _id: 'newGate', open: false }];
  else if (gate === 'missing') { S.switches = []; S.__newGate = 'off'; }
  else if (gate === 'error') { S.switches = []; S.__newGate = 'error'; }   // 只让读新门槛那一条超时（入口开关读不到按停，是另一回事）
}
const hasRecon = r => ((r.data && (r.data.mine || r.data.items || r.data)) && JSON.stringify(r.data).indexOf('"go":"recon"') >= 0);
(async () => {
  console.log('\n【d234】E8 新门槛开关 · 旧前端双兼容');

  for (const g of ['off', 'missing', 'error']) {
    console.log('\n组合 ① 旧前端 + 门槛' + ({ off: '关', missing: '没记录', error: '读不到' })[g]);
    seed(g);
    let r = await reg('o-n1', { role: 'sales' }, OLD);
    ok(r.ok && Uo('o-n1') && Uo('o-n1').orgUnit === '', '1 注册内部岗不带所属单位：照旧收下（单位留空）（' + (r.msg || 'ok') + '）');
    Uo('o-n1').status = 'active';
    r = await call('o-n1', Object.assign({ action: 'qTodo' }, OLD));
    ok(r.ok, '　资料门槛不锁（按老账号只提醒）');
    r = await reg('o-n2', { role: 'guest', company: CO }, OLD);
    ok(!r.ok && r.msg === '该公司全称已被注册，如是贵公司请联系管理员' && !Uo('o-n2'), '6 撞已有公司：回旧话（不回 companyExists，旧前端会当成注册成功），不建记录');
    // 隔离审查 §110 越权 1（审核定）：setCompany 不管开关都不对客户开放
    r = await call('o-g0', Object.assign({ action: 'setCompany', company: '山西新补公司有限公司' }, OLD));
    ok(!r.ok && r.msg === '如需变更请联系管理员' && !Uo('o-g0').company, '★ 2 setCompany：开关关着也不对客户开放（' + r.msg + '）');
    r = await call('o-a', Object.assign({ action: 'setUserRole', id: 's', role: 'keeper' }, OLD));
    ok(r.ok && Uo('o-s').role === 'keeper' && Uo('o-s').orgUnit === '贸易分公司', '3 改岗不带单位：照旧只改岗位、单位不动');
    r = await call('o-k', Object.assign({ action: 'qTodo' }, OLD));
    ok(r.ok && !hasRecon(r), '4 库管待办：不下发旧前端认不得的 recon');
    // ~~7 闻喜库退出：按旧办法记 loggedOut / 退出后旧前端走登录页~~ —— 审核 09-26 定：B（闻喜库任何闸态都不认退出）
    Uo('o-w').phoneVerified = true;   // 只为下面能真取到任务（否则先撞手机号闸，测不到退出闸）
    r = await call('o-w', Object.assign({ action: 'logout' }, OLD));
    ok(r.ok && Uo('o-w').loggedOut !== true && !('logoutAt' in Uo('o-w')) && r.data && r.data.wenxi, '7 闻喜库退出：门槛关着也不记 loggedOut / logoutAt（B，审核 09-26）');
    r = await call('o-w', Object.assign({ action: 'qWenxiTasks' }, OLD));
    ok(r.ok, '　退出后再打开：提货任务照常取数，不走登录页（' + (r.msg || 'ok') + '）');
    Uo('o-w').loggedOut = true; Uo('o-w').logoutAt = new Date('2026-09-20');   // 库里残留的旧标记（线上郭凯利那一笔）
    r = await call('o-w', Object.assign({ action: 'me' }, OLD));
    const rq = await call('o-w', Object.assign({ action: 'qWenxiTasks' }, OLD));
    ok(r.ok && r.data.user && r.data.user.loggedOut === false && rq.ok, '★ 7 门槛关 + 残留 loggedOut:true：me 报没退出、提货任务放行——两边同一结论（' + (rq.msg || 'ok') + '）');
    r = await call('o-w', Object.assign({ action: 'login' }, OLD));
    ok(r.ok && Uo('o-w').loggedOut === false, '　老版本登录页手动点「登录」照旧能登，顺手清掉残留标记');
    r = await call('o-g', Object.assign({ action: 'qPlanDoc', id: 'PX' }, OLD));
    ok(!r.ok, 'I8 闸不挂开关：客户看别家计划照样拒（' + r.msg + '）');
  }

  console.log('\n组合 ② 新前端 + 门槛关');
  seed('off');
  let r = await reg('o-n3', { role: 'sales', orgUnit: '集采分公司' }, NEW);
  ok(r.ok && Uo('o-n3').orgUnit === '集采分公司', '带了单位的照新规则存');
  r = await call('o-a', Object.assign({ action: 'setUserRole', id: 's', role: 'keeper', orgUnit: '集采分公司' }, NEW));
  ok(r.ok && Uo('o-s').orgUnit === '集采分公司', '改岗带单位：照新规则改');
  r = await call('o-w', Object.assign({ action: 'logout' }, NEW));
  ok(r.ok && Uo('o-w').loggedOut !== true && r.data && r.data.wenxi, '7 闻喜库退出：新前端 + 门槛关也不记 loggedOut（B，审核 09-26）');

  console.log('\n组合 ③ 旧前端 + 门槛开：请更新，不写半截数据');
  seed('on');
  const n0 = S.users.length;
  r = await reg('o-n4', { role: 'sales' }, OLD);
  ok(!r.ok && r.msg === UPD && S.users.length === n0, '1 注册不带单位：「' + UPD + '」，不建记录');
  r = await reg('o-n5', { role: 'guest', company: CO }, OLD);
  ok(!r.ok && r.msg === UPD && !Uo('o-n5'), '6 撞已有公司：「' + UPD + '」（不回 companyExists）');
  r = await call('o-g0', Object.assign({ action: 'setCompany', company: '山西新补公司有限公司' }, OLD));
  // 2026-10-03 审核 1640 乙 口径变更：缺公司的老客户现在在资料闸前就被拦（旧前端回 UPD），到不了 setCompany 那句；公司仍没写
  ok(!r.ok && r.msg === UPD && !Uo('o-g0').company, '2 setCompany：旧前端被资料闸拦（' + UPD + '），公司没写');
  r = await call('o-a', Object.assign({ action: 'setUserRole', id: 's', role: 'keeper' }, OLD));
  ok(!r.ok && r.msg === UPD && Uo('o-s').role === 'sales', '3 改岗不带单位：「' + UPD + '」，岗位没改');
  r = await call('o-k', Object.assign({ action: 'qTodo' }, OLD));
  ok(r.ok && !hasRecon(r), '4 只读照常（待办照常出，不带 recon）');
  r = await call('o-g', Object.assign({ action: 'myPlans' }, OLD));
  ok(r.ok, '　客户只读照常');

  console.log('\n新前端 + 门槛开：新规则');
  seed('on');
  r = await reg('o-n6', { role: 'sales' }, NEW);
  ok(!r.ok && r.msg !== UPD && !Uo('o-n6'), '1 不带单位：拒（' + r.msg + '）');
  r = await reg('o-n7', { role: 'guest', company: CO }, NEW);
  ok(r.ok && r.data && r.data.companyExists === true, '6 撞已有公司：回 companyExists，让前端确认加入');
  r = await call('o-g0', Object.assign({ action: 'setCompany', company: '山西新补公司有限公司' }, NEW));
  // 2026-10-03 审核 1640 乙 口径变更：同上，新前端被资料闸拦（补资料那句），setCompany 仍不对客户开放
  ok(!r.ok && /补全/.test(r.msg), '2 setCompany 不对客户开放（资料闸先拦：' + r.msg + '）');
  r = await call('o-a', Object.assign({ action: 'setUserRole', id: 's', role: 'keeper' }, NEW));
  ok(!r.ok && r.msg !== UPD && Uo('o-s').role === 'sales', '3 改岗不带单位：拒（' + r.msg + '）');
  r = await call('o-k', Object.assign({ action: 'qTodo' }, NEW));
  ok(r.ok && hasRecon(r), '4 库管待办：有 recon');
  r = await call('o-w', Object.assign({ action: 'logout' }, NEW));
  ok(r.ok && Uo('o-w').loggedOut !== true && r.data && r.data.wenxi, '7 闻喜库退出：不记 loggedOut（B5）');
  Uo('o-g0').orgProfileGate = true;
  r = await call('o-g0', Object.assign({ action: 'myPlans' }, NEW));
  ok(!r.ok && /补全/.test(r.msg), '1 资料门槛：新注册缺资料的锁住（' + r.msg + '）');

  console.log('\n§110 复查');
  seed('off');
  r = await reg('o-n8', { role: 'sales' }, OLD);
  ok(r.ok && Uo('o-n8').orgProfileGate === false, '2 门槛关着、旧前端不带单位注册：按老账号（不打新注册标记）');
  Uo('o-n8').status = 'active';
  S.switches = [{ _id: 'newGate', open: true }];
  r = await call('o-n8', Object.assign({ action: 'qTodo' }, NEW));
  // 2026-10-03 审核 1640 乙 口径变更：原「开关打开以后也不锁老账号」；现在缺单位的老账号一律锁
  ok(!r.ok && /补全/.test(r.msg || ''), '　开关打开以后，缺单位的老账号也锁（1640 乙）：' + (r.msg || ''));
  seed('on');
  Uo('o-g0').orgProfileGate = true;
  r = await call('o-g0', Object.assign({ action: 'myPlans' }, OLD));
  ok(!r.ok && r.msg === UPD, '★ 1 开着 + 旧前端 + 缺资料：回「' + UPD + '」，不回补资料那句（旧前端没有那一页）');
  // 过渡①：applyRequest 代填
  seed('off');
  const PH = '13811112222';
  S.users.push({ _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phone: '13900000009', company: OU.INTERNAL_COMPANY, orgUnit: '贸易分公司' });
  S.orders = [{ _id: 'O1', code: 'SJTH-1', mode: 'out', date: '2026-09-20', voided: false, salesOpenid: 'o-s', salesManager: '业务', orgUnit: '贸易分公司', truck: '晋A1', driver: '老王', driverPhone: PH, driverIdNo: '110101199003074514',
    items: [{ spec: 'Φ16×9000', weight: 1, salePrice: 3500, driverPhone: PH }], logs: [] }];
  r = await call('o-s', Object.assign({ action: 'applyRequest', orderId: 'O1', type: 'edit', reason: '换备注', changes: { fields: { remark: '改', driverPhone: '138****2222' } } }, OLD));
  const q = S.requests[S.requests.length - 1] || {};
  // 2026-09-27 审核 5ev 第 82 条②：applyRequest 同时连发两下会建两条申请（d347），窗口期对旧前端停——开关关着回「系统维护中」、不建申请；代填打码号那段逻辑留着，修好放回白名单后本条改回原断言
  ok(!r.ok && r.msg === '系统维护中，稍后再试' && !S.requests.some(x => x.orderId === 'O1'), '★ 过渡① / 82 旧前端提改单申请：窗口期停，回「系统维护中」、不建申请（' + r.msg + '）');
  r = await call('o-s', Object.assign({ action: 'applyRequest', orderId: 'O1', type: 'edit', reason: '换号', changes: { fields: { driverPhone: '139****0000' } } }, OLD));
  ok(!r.ok && r.msg === '系统维护中，稍后再试', '　和原单对不上的打码号：同样停（' + r.msg + '）');
  // C2 批（设计预审 ②）：先判归属，再代填——别人名下的单，连代填那一步都走不到
  S.users.push({ _id: 's2', _openid: 'o-s2', name: '业务二', role: 'sales', status: 'active', phone: '13900000010', company: OU.INTERNAL_COMPANY, orgUnit: '贸易分公司' });
  S.requests = [];
  r = await call('o-s2', Object.assign({ action: 'applyRequest', orderId: 'O1', type: 'edit', reason: '换号', changes: { fields: { driverPhone: '139****0000' } } }, OLD));
  ok(!r.ok && !/填完整/.test(r.msg) && S.requests.length === 0, '★ 别人名下的单带打码号：先按归属拒（' + r.msg + '），不走代填');

  console.log('\n隔离审查 §110 越权 2 / 3 与存疑定夺（开关开、关各一遍）');
  for (const g of ['off', 'on']) {
    seed(g);
    const FE = g === 'off' ? OLD : NEW;
    // 越权 2：原主账号被移除（或被驳回）后，别人拿同名注册
    Uo('o-g').status = 'removed';
    const n1 = S.users.length;
    r = await reg('o-z1', { role: 'guest', company: CO }, FE);
    ok(!r.ok && r.msg === '该公司已有历史记录，请联系运维' && S.users.length === n1, '★ [' + g + '] 越权 2 原主账号已移除，别人拿同名注册：拒，转运维（' + r.msg + '）');
    Uo('o-g').status = 'rejected';
    r = await reg('o-z2', { role: 'guest', company: CO }, FE);
    ok(!r.ok && r.msg === '该公司已有历史记录，请联系运维', '　[' + g + '] 原主账号是 rejected：同样拒');
    S.users = S.users.filter(u => u._openid !== 'o-g');
    S.plans.push({ _id: 'PH', _openid: 'o-old', byRole: 'guest', companyKey: CO, customerName: CO, status: 'approved', rows: [], trucks: [], logs: [] });
    r = await reg('o-z3', { role: 'guest', company: CO }, FE);
    ok(!r.ok && r.msg === '该公司已有历史记录，请联系运维', '　[' + g + '] 没有账号、只有这家公司的单据：同样拒');
    r = await call('o-a', Object.assign({ action: 'setUserRole', id: 'k', role: 'guest', company: CO, orgUnit: '集采分公司' }, NEW));
    ok(!r.ok && r.msg === '该公司已有历史记录，请联系运维', '　[' + g + '] 运维把人改成这家公司的客户：同样拒');
    // 越权 3：客户端自己传 __oldAcct 没效果
    r = await reg('o-z4', { role: 'sales', orgUnit: '集采分公司', __oldAcct: true }, FE);
    ok(r.ok && Uo('o-z4').orgProfileGate === true, '★ [' + g + '] 越权 3 请求里带 __oldAcct:true：不认，照样打新注册标记');
    // 存疑定夺：领导不带单位一律拒
    r = await reg('o-z5', { role: 'boss' }, OLD);
    ok(!r.ok && r.msg === UPD && !Uo('o-z5'), '[' + g + '] 旧前端注册领导不带单位：拒「' + UPD + '」');
    r = await reg('o-z6', { role: 'boss' }, NEW);
    ok(!r.ok && r.msg !== UPD && !Uo('o-z6'), '[' + g + '] 新前端注册领导不带单位：拒（' + r.msg + '）');
  }
  seed('off');
  r = await call('o-a', Object.assign({ action: 'setUserRole', id: 's', role: 'boss' }, OLD));
  ok(!r.ok && r.msg === UPD && Uo('o-s').role === 'sales', '存疑定夺：开关关着，旧前端把人改成领导不带单位：拒「请更新小程序后再试」');
  r = await call('o-a', Object.assign({ action: 'setUserRole', id: 'k', role: 'guest' }, OLD));
  ok(!r.ok && r.msg === UPD && Uo('o-k').role === 'keeper', '　改成客户不带公司：同样拒');

  console.log('\n隔离复查（08:42 版）①～⑤ 与 lab ⑥');
  for (const g of ['off', 'on']) {
    const FE = g === 'off' ? OLD : NEW;
    // ① 老客户账号没有 companyKey 字段：同名新人不能注册成主账号
    seed(g);
    delete Uo('o-g').companyKey;
    r = await reg('o-y1', { role: 'guest', company: CO }, FE);
    ok(!(r.ok && Uo('o-y1') && Uo('o-y1').companyRole === 'owner'), '★ [' + g + '] ① 老主账号没 companyKey：同名新人不能成主账号（' + (r.ok ? (r.data && r.data.companyExists ? 'companyExists' : '建了 ' + (Uo('o-y1') || {}).companyRole) : r.msg) + '）');
    Uo('o-g').status = 'removed';
    r = await reg('o-y2', { role: 'guest', company: CO }, FE);
    ok(!r.ok && r.msg === '该公司已有历史记录，请联系运维', '　[' + g + '] 没 companyKey 的老主账号被移除后同名注册：CO_HIST');
    // ② 公司名全是零宽 / 格式字符
    seed(g);
    r = await call('o-a', Object.assign({ action: 'setUserRole', id: 'k', role: 'guest', company: '\u200B\u200B\u200B\u200B\u200B', orgUnit: '集采分公司' }, NEW));
    ok(!r.ok && /无效/.test(r.msg) && Uo('o-k').role === 'keeper', '[' + g + '] ② setUserRole 公司名全是零宽字符：拒「公司全称无效」（' + r.msg + '）');
    Uo('o-g0').orgProfileGate = true;
    r = await call('o-g0', Object.assign({ action: 'applyOrgProfile', company: '\u2060\u2060\u2060\u2060\u2060', orgUnit: '贸易分公司' }, NEW));
    ok(!r.ok && /无效/.test(r.msg) && !S.requests.length, '[' + g + '] ② applyOrgProfile 公司名全是零宽字符：拒「公司全称无效」（' + r.msg + '）');
    // ⑤ applyOrgProfile：原主账号 removed、员工还在 → CO_HIST
    Uo('o-g').status = 'removed';
    S.users.push({ _id: 'gs', _openid: 'o-gs', name: '员工', role: 'guest', status: 'active', phone: '13900000011', company: CO, companyKey: CO, companyRole: 'staff' });
    r = await call('o-g0', Object.assign({ action: 'applyOrgProfile', company: CO, orgUnit: '贸易分公司' }, NEW));
    ok(!r.ok && r.msg === '该公司已有历史记录，请联系运维', '[' + g + '] ⑤ applyOrgProfile 撞有历史的公司：统一回 CO_HIST（' + r.msg + '）');
  }
  // ③ 归一化：NFKC、组合附加符、变体选择符、半角韩文填充
  seed('on');
  for (const [nm, v] of [['变体选择符 U+FE0F', CO + '\uFE0F'], ['变体选择符 U+E0100', CO.slice(0, 2) + '\u{E0100}' + CO.slice(2)], ['组合重音 U+0301', CO.slice(0, 3) + '\u0301' + CO.slice(3)], ['半角韩文填充 U+FFA0', '\uFFA0' + CO], ['全角括号 NFKC', '山西立昂钢铁有限公司']]) {
    r = await reg('o-v' + nm.length + Math.random().toString(36).slice(2, 5), { role: 'guest', company: v }, NEW);
    ok(r.ok && r.data && r.data.companyExists === true, '③ ' + nm + '：认成同一家（' + (r.ok ? (r.data.companyExists ? 'companyExists' : '新主账号') : r.msg) + '）');
  }
  // lab ⑥：开关关着时，打了新注册标记、资料缺的账号也不锁（d127 / d148 关着那一面）
  seed('off');
  Object.assign(Uo('o-k'), { orgProfileGate: true, orgUnit: '' });
  r = await call('o-k', Object.assign({ action: 'qFlow', start: '2026-09-01', end: '2026-09-30' }, OLD));
  ok(r.ok, '⑥ [off] orgProfileGate 且缺单位的库管：不锁，照常取数（d148 关着那一面）');
  Object.assign(Uo('o-g0'), { orgProfileGate: true });
  r = await call('o-g0', Object.assign({ action: 'myPlans' }, NEW));
  ok(r.ok, '⑥ [off] 新前端、缺公司名的新注册客户：也不锁（开关关着一律按老账号）');
  // lab ⑥：d155 关着那两条
  r = await reg('o-y5', { role: 'sales' }, NEW);
  ok(r.ok && Uo('o-y5').orgUnit === '', '⑥ [off] 新前端注册内部岗不带单位：照收（d155 关着那一面）');
  Object.assign(Uo('o-g0'), { company: '山西零号公司有限公司', companyKey: '山西零号公司有限公司' });
  r = await call('o-a', Object.assign({ action: 'setUserRole', id: 'g0', role: 'sales' }, NEW));
  ok(r.ok && Uo('o-g0').role === 'sales', '⑥ [off] 客户改业务经理不带单位：只改岗位（' + (r.msg || 'ok') + '）');

  console.log('\n静态');
  const AI = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/index.js'), 'utf8');
  const AP = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/utils/api.js'), 'utf8');
  const UJ = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/utils/user.js'), 'utf8');
  const RJ = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/register/index.js'), 'utf8');
  ok(/u\.orgProfileGate === true && u\.role !== 'admin' && u\.role !== 'wenxi' && await newGateOn\(\)/.test(AI) && /catch \(e\) \{ return false; \}/.test(AI), '5 ai 资料门槛挂在同一个开关上，读不到按关');
  ok(/\{ _fv: 2 \}/.test(AP) && /action: 'logout', _fv: 2/.test(UJ) && /_fv: 2/.test(RJ), '新前端所有请求带 _fv（api.js、退出 / 登录 / me、注册页）');

  console.log(bad ? ('\n❌ d234 有 ' + bad + ' 处不对') : '\n✅ d234 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
