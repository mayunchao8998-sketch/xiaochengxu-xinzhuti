// d347 · 2026-09-27 代码：第 82 条 ②有条件放行 13 个——开关关、旧前端（_fv 缺省）、不带编号连发两次只写一次（审核 5ev）
// 每个动作两遍：先后连发两次、Promise.all 同时发两次；每遍都重新造数，按 S 里的前后差数写了几次。
// 第一次必须真成功（不是被拦下来的「只写一次」）；服务端回「系统维护中，稍后再试」单独报出来，不绕过去。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, good = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (c) good++; else bad++; };
const MAINT = '系统维护中，稍后再试';
const TAG = '开关关、旧前端、不带编号，连发两次只写一次';
// 旧前端：_fv 显式 undefined、reqId 显式 undefined（load.js 不再补），seenRev 显式 undefined（旧前端不带）
const OLD = ev => Object.assign({ _fv: undefined, reqId: undefined, seenRev: undefined }, ev);
const msgOf = r => r ? (r.ok ? 'ok' : r.msg) : 'undefined';
const maint = [];
const U = (id, role, x) => Object.assign({ _id: id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true, phone: '1390000' + String(1000 + id.length) }, x || {});
const O = id => (S.orders || []).find(o => o._id === id) || {};
const P = id => (S.plans || []).find(o => o._id === id) || {};
const logsN = (d, re) => (d.logs || []).filter(l => l && re.test(JSON.stringify(l))).length;
const opN = re => (S.oplogs || []).filter(l => re.test(JSON.stringify(l))).length;

function base() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin', { name: '运维' }), U('b', 'boss', { name: '领导', orgUnit: '公司领导' }), U('k', 'keeper', { name: '库管' }),
    U('w', 'wenxi', { name: '闻喜' }), U('s', 'sales', { name: '业务', orgUnit: '物资贸易总部' })];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = [];
  S.switches = [{ _id: 'newGate', open: false }];
  S.__sent = [];
}

// 跑一遍：mode 'seq' 先后两次，'par' 同时两次；返回两次的结果
async function twice(mode, who, ev) {
  const one = () => { as(who); return api.main(OLD(ev)); };
  let rs;
  if (mode === 'seq') { const r1 = await one(); const r2 = await one(); rs = [r1, r2]; }
  else rs = await Promise.all([one(), one()]);
  if (rs.some(r => r && r.msg === MAINT)) maint.push(ev.action + '（' + mode + '）');
  return rs;
}
const anyOk = rs => rs.some(r => r && r.ok);
const show = rs => rs.map(msgOf).join(' / ');

// 每个动作一组：seed 造数；ev 请求；who 谁发；count 返回「写了几次」的计数对象；want 期望每项都是 1（或给定值）
const CASES = [
  { a: 'reviewUser', who: 'o-a', ev: { action: 'reviewUser', id: 'np', pass: true },
    seed() { S.users.push(U('np', 'keeper', { status: 'pending', name: '新人' })); },
    count() { const u = S.users.find(x => x._id === 'np'); return { 启用: u.status === 'active' ? 1 : 0, 审核历史: (u.reviewHistory || []).length, 留痕: opN(/审批通过人员注册/) }; } },
  { a: 'applyRequest', who: 'o-s', ev: { action: 'applyRequest', orderId: 'O1', type: 'edit', reason: '换备注', changes: { fields: { remark: '改' } } },
    seed() { S.orders.push({ _id: 'O1', code: 'SJTH-1', mode: 'out', date: '2026-09-20', voided: false, salesOpenid: 'o-s', salesManager: '业务', orgUnit: '物资贸易总部', truck: '晋A1', items: [{ spec: 'Φ16×9000', weight: 1, salePrice: 3500 }], logs: [] }); },
    count() { return { 申请单: (S.requests || []).filter(q => q.orderId === 'O1').length }; } },
  { a: 'applyRetake', who: 'o-w', ev: { action: 'applyRetake', id: 'O1', truck: '晋M12345', reason: '车尾照片糊了' },
    seed() { S.orders.push(retakeOrder()); },
    count() { return { 重传申请: (O('O1').retakes || []).filter(x => x.status === 'pending').length, 日志: logsN(O('O1'), /申请重传凭证/) }; } },
  { a: 'cancelRetake', who: 'o-w', ev: { action: 'cancelRetake', id: 'O1', truck: '晋M12345' },
    seed() { const o = retakeOrder(); o.retakes = [{ truck: '晋M12345', reason: '糊了', status: 'pending', by: '闻喜', at: new Date() }]; S.orders.push(o); },
    count() { return { 撤回: (O('O1').retakes || []).filter(x => x.status === 'canceled').length, 日志: logsN(O('O1'), /撤回重传申请/) }; },
    note: '第二次应回「已撤回」一类的话，不再写' },
  { a: 'ackActualAlert', who: 'o-b', ev: { action: 'ackActualAlert', id: 'O1' },
    seed() { S.orders.push({ _id: 'O1', code: 'SJTH-2', mode: 'out', date: '2026-09-20', voided: false, orgUnit: '物资贸易总部', actualAlert: true, items: [{ spec: 'Φ16×9000', weight: 1 }], logs: [] }); },
    count() { return { 知道了日志: logsN(O('O1'), /实发异常已知悉/) }; } },
  { a: 'resealOrder', who: 'o-b', ev: { action: 'resealOrder', id: 'O1' },
    seed() { S.orders.push({ _id: 'O1', code: 'SJTH-3', mode: 'out', date: '2026-09-20', voided: false, unsealed: true, saleSettleStatus: 'settled', items: [{ spec: 'Φ16×9000', weight: 1 }], logs: [] }); },
    count() { return { 封账日志: logsN(O('O1'), /重新封账/), 留痕: opN(/重新封账/) }; } },
  { a: 'waiveWb', who: 'o-b', ev: { action: 'waiveWb', id: 'O1', why: '客户不要章' },
    seed() { S.orders.push({ _id: 'O1', code: 'SJTH-4', mode: 'out', date: '2026-09-20', voided: false, wbRequired: true, items: [{ spec: 'Φ16×9000', weight: 1 }], logs: [] }); },
    count() { return { 放行日志: logsN(O('O1'), /放行：不再要求/), 留痕: opN(/"豁免盖章出库单|豁免盖章出库单/) - opN(/撤销豁免/) }; } },
  { a: 'unwaiveWb', who: 'o-b', ev: { action: 'unwaiveWb', id: 'O1', why: '还是要章' },
    seed() { S.orders.push({ _id: 'O1', code: 'SJTH-5', mode: 'out', date: '2026-09-20', voided: false, wbRequired: false, wbWaived: true, items: [{ spec: 'Φ16×9000', weight: 1 }], logs: [] }); },
    count() { return { 撤销日志: logsN(O('O1'), /撤销放行/), 留痕: opN(/撤销豁免盖章出库单/) }; } },
  { a: 'sealTodo', who: 'o-b', ev: { action: 'sealTodo', id: 'O1', why: '老账不再追' },
    seed() { S.orders.push({ _id: 'O1', code: 'SJTH-6', mode: 'out', date: '2026-09-20', voided: false, items: [{ spec: 'Φ16×9000', weight: 1 }], logs: [] }); },
    count() { return { 关闭日志: logsN(O('O1'), /封账关闭（不再出现/), 留痕: (S.oplogs || []).filter(l => /封账关闭/.test(JSON.stringify(l)) && !/重新打开/.test(JSON.stringify(l)) && /1 笔/.test(JSON.stringify(l))).length }; },
    note: 'sealTodo 第二次跳过时仍记一条「0 笔」留痕，只数「1 笔」那条' },
  { a: 'unsealTodo', who: 'o-b', ev: { action: 'unsealTodo', id: 'O1', why: '放回来' },
    seed() { S.orders.push({ _id: 'O1', code: 'SJTH-7', mode: 'out', date: '2026-09-20', voided: false, todoSealed: true, items: [{ spec: 'Φ16×9000', weight: 1 }], logs: [] }); },
    count() { return { 打开日志: logsN(O('O1'), /重新打开（放回待办）/), 留痕: opN(/重新打开封账关闭/) }; } },
  { a: 'savePlanTrucks', who: 'o-k', ev: { action: 'savePlanTrucks', id: 'out1', truck: '晋Z9999', driver: '赵师傅' },
    seed() { S.orders.push({ _id: 'out1', code: 'SJTH-8', mode: 'out', date: '2026-09-19', voided: false, salesOpenid: 'o-s', party: '甲', items: [{ spec: 'Φ16×9000', weight: 5, pieces: 2 }, { spec: 'Φ18×9000', weight: 5, pieces: 2 }], logs: [] }); },
    count() { const o = O('out1'); const plates = (o.items || []).map(x => x.truck); return { 补车日志: logsN(o, /补车辆信息/), 明细行数不变: (o.items || []).length === 2 ? 1 : 0, 每行一个车号: plates.every(t => t === '晋Z9999') ? 1 : 0 }; } },
  { a: 'relinkPlan', who: 'o-a', ev: { action: 'relinkPlan', plan: 'JH-202609-003', target: 'real007', apply: 'RELINK-GO' },
    seed() { S.orders.push(relinkOrder()); S.plans.push(relinkPlan()); },
    count() { return { 挂上: P('pl003').orderId === 'real007' ? 1 : 0, 计划日志: logsN(P('pl003'), /重挂/), 单日志: logsN(O('real007'), /重挂/), 留痕: opN(/计划重挂/) }; } },
  { a: 'auditDupCode', who: 'o-a', ev: { action: 'auditDupCode' },
    seed() { S.orders.push({ _id: 'X1', code: 'SJTH-9', mode: 'out', date: '2026-09-20', items: [] }, { _id: 'X2', code: 'SJTH-9', mode: 'out', date: '2026-09-20', items: [] }); },
    count() { return {}; }, readOnly: true }
];
function retakeOrder() {
  return { _id: 'O1', mode: 'out', voided: false, exported: true, wbRequired: true, wbDone: true, wbConfirmed: true, wxStatus: 'done',
    date: '2026-09-12', code: 'SJTH-202609-050', party: '西安五创', truck: '晋M12345', totalWeight: 20, totalPieces: 10,
    items: [{ spec: 'Φ12×9000', weight: 20, pieces: 10, truck: '晋M12345', salePrice: 3300 }],
    wenxiBills: [{ truck: '晋M12345', bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'], by: '闻喜', at: new Date() }], logs: [] };
}
const PARTY = '山西建邦集团有限公司';
function relinkOrder() {
  return { _id: 'real007', code: 'SJTH-202609-003', ticketNo: 'SJTH-202609-007', mode: 'out', date: '2026-09-04', voided: false, party: PARTY, truck: '晋L65338', totalWeight: 37.439,
    wbConfirmed: true, wxStatus: 'done', saleSettleStatus: 'settled', todoSealed: true,
    items: [{ spec: 'Φ16×12000', weight: 24.65, pieces: 10 }, { spec: 'Φ28×9000', weight: 2.565, pieces: 1 }, { spec: 'Φ20×9000', weight: 10.224, pieces: 4 }], logs: [] };
}
function relinkPlan() {
  return { _id: 'pl003', schemeCode: 'JH-202609-003', status: 'approved', exported: true, customerName: PARTY, planDate: '2026-09-04', totalWeight: 37.439,
    orderId: 'ghost-gone', codes: ['SJTH-202609-003'],
    rows: [{ spec: 'Φ16×12000', weight: 24.65, pieces: 10 }, { spec: 'Φ28×9000', weight: 2.565, pieces: 1 }, { spec: 'Φ20×9000', weight: 10.224, pieces: 4 }], logs: [] };
}

// 整库写入指纹：只读动作前后必须一模一样（排除 __ 开头的桩内部表；桩在读一个没建过的集合时会挂一个空数组，空表不算写；
// 入口每次调用给调用人记一下 seenYm（本月看过，和动作无关、同值只写一次），不计入）
const snap = () => JSON.stringify(Object.keys(S).filter(k => !/^__/.test(k) && !(Array.isArray(S[k]) && !S[k].length)).sort().map(k => [k, S[k]]), (k, v) => k === 'seenYm' ? undefined : (v instanceof Date ? +v : v));

// 2026-09-27 第 82 条：白名单从源码取。13 个里连发（先后、同时）都只写一次的才进——子演练实测 reviewUser、resealOrder、auditDupCode 三个；
// 其余 10 个先读后写、同时两下会写两遍（cancelRetake、ackActualAlert 先后两下都多一行日志），窗口期停（「系统维护中」），修好再进
const SRC = require('fs').readFileSync(require('path').join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
const OLD_OK = ((/\nconst OLD_OK = \[([^\]]*)\]/.exec(SRC) || [])[1] || '').match(/'(\w+)'/g).map(x => x.slice(1, -1));
(async () => {
  console.log('\n【d347】第 82 条 ② 有条件放行 13 个：' + TAG);
  ok(OLD_OK.slice().sort().join() === ['auditDupCode', 'resealOrder', 'reviewUser', 'submitPlan'].join(), '82-W0 OLD_OK 正好是连发证过只写一次的三个＋问395 H3 登记的 submitPlan（旧前端口径不变，不在本演练 13 例内；多一个少一个都红）（' + OLD_OK.join('、') + '）');
  for (const c of CASES) {
    console.log('\n── ' + c.a + (c.note ? '（' + c.note + '）' : ''));
    for (const mode of ['seq', 'par']) {
      base(); c.seed();
      // as() 先把演练桩的默认字段（已核验手机号、单位）补齐，再取指纹，免得把桩补的字段算成动作写的
      as(c.who);
      const before = c.readOnly ? snap() : null;
      const rs = await twice(mode, c.who, c.ev);
      const label = '82-W-' + c.a + ' [' + (mode === 'seq' ? '先后' : '同时') + '] ' + TAG;
      // 2026-09-27 第 82 条：不在 OLD_OK 的（连发证不了只写一次）——开关关着、旧前端一律「系统维护中」、库不动
      if (OLD_OK.indexOf(c.a) < 0) {
        const n0 = c.count();
        ok(rs.every(r => r && !r.ok && r.msg === MAINT) && Object.keys(n0).every(k => !n0[k] || k === '明细行数不变'), label.replace(TAG, '不在白名单：开关关、旧前端回「' + MAINT + '」、库不动') + '（' + show(rs) + '）');
        continue;
      }
      ok(anyOk(rs), label + ' · 第一次真成功（' + show(rs) + '）');
      if (c.readOnly) {
        const same = rs[0].ok && rs[1].ok && JSON.stringify(rs[0].data) === JSON.stringify(rs[1].data);
        ok(same, label + ' · 两次结果一样');
        ok(snap() === before, label + ' · 库里一个字没写');
        continue;
      }
      const n = c.count();
      const bads = Object.keys(n).filter(k => n[k] !== 1);
      ok(!bads.length, label + ' · ' + JSON.stringify(n));
      if (c.a === 'cancelRetake' && mode === 'seq') ok(!rs[1].ok || !!(rs[1].data && rs[1].data.already), label + ' · 第二次回「已撤回」一类（' + msgOf(rs[1]) + '）');
    }
  }
  if (maint.length) console.log('\n⚠️ 回「' + MAINT + '」的：' + maint.join('、'));
  console.log('\n' + (bad ? '❌ d347 有 ' + bad + ' 处不对（' + good + ' 过）' : '✅ d347 全部通过（' + good + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
