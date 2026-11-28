// d312 · 50b 结果未明转核实（审核 5ac 派设计；规格 docs/规格-50b-结果未明转核实-20260925.md）
// Codex 第九轮第 3 项原文：「保持结果未明，交给有权限的人核实，不自动换号执行」。
// 只看行为：结果未明 → 提交人「转运维核实」→ 一件运维待办（字段齐、号码打码）→ 运维判「已办成」或「没办」→ 提交人看到结果 / 可重交。
// 接口名、字段名照规格 §7 建议（代码定名不同时改这里的 ACT 表）。未实现的先红，照实报。
// 用法：拷进 lab/ 后 `node d312_unknown_verify.js`。只用假数据，不连线上。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ACT = { open: 'reqVerifyOpen', list: 'qReqVerify', decide: 'reqVerifyDecide' };   // 规格 §7 建议名
let bad = 0, good = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (c) good++; else bad++; };
const flush = () => new Promise(r => setTimeout(r, 20));
const RID = s => 'r' + require('crypto').createHash('sha1').update(String(s)).digest('hex').slice(0, 32);
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, x || {});
const ADMIN_NAME = '张运维';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('boss', 'boss', { name: '王领导', orgUnit: '公司领导' }), U('keeper', 'keeper', { name: '李库管' }), U('admin', 'admin', { name: ADMIN_NAME }),
    U('guest', 'guest', { name: '赵客户', company: A, companyKey: A, companyRole: 'owner' }), U('wenxi', 'wenxi', { name: '闻喜师傅' })];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.reqResults = [];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1000000, fundBatches: [{ id: 'FB0', date: '2026-09-01', amount: 1000000, note: '', byName: 'x', at: new Date() }] }];
  S.__crashAfterWrite = null; S.__throwOn = null; S.__sent = [];
}
const rec = k => (S.reqResults || []).find(x => x._id === k) || {};
const nb = () => (S.millstock[0].fundBatches || []).length;
const FUND = { date: '2026-09-24', amount: 500000, note: '司机电话 13812345678' };
const call = async (who, ev) => { as('o-' + who); return api.main(ev); };
const todoRow = async () => { const r = await call('admin', { action: 'qTodo' }); const d = (r && r.data) || {}; return (d.mine || []).filter(x => x && x.go === 'reqverify')[0] || null; };
const openList = async () => { const r = await call('admin', { action: ACT.list }); const d = r && r.ok ? r.data : null; const l = Array.isArray(d) ? d : (d && d.list) || []; return { r, l: l.filter(x => !x.status || x.status === 'open') }; };
const known = r => !(r && /^未知操作/.test(r.msg || ''));   // 接口还没有时，拒绝类断言不算过（防空过）
const auditHits = s => (S.oplogs || []).filter(x => JSON.stringify(x).indexOf(s) >= 0);
const sentTo = (openid, word) => (S.__sent || []).filter(x => /subscribeMessage/.test(x.api) && x.arg && x.arg.touser === openid && JSON.stringify(x.arg.data || {}).indexOf(word) >= 0);
// 造一条「一点痕迹没有、占位超过 60 秒」的结果未明（同 d297 1-5 的造法：真跑一次拿摘要，再抹掉痕迹）
async function unknownNoTrace(who, key, ev) {
  await call(who, Object.assign({ reqId: key }, ev));
  const dg = rec(key).digest, obj = rec(key).obj, act = rec(key).action;
  S.reqResults = S.reqResults.filter(x => x._id !== key);
  S.millstock[0].fundBatches.length = 1; ['reqId', 'lastReqId', 'doneReqId', 'reqTrail', 'doneReqs'].forEach(f => delete S.millstock[0][f]);   // 2026-09-25 代码抄进 lab：58 以后单上多了 reqTrail / doneReqs，造「一点痕迹没有」也要抹掉（只改造数，断言没动）
  S.reqResults.push({ _id: key, openid: 'o-' + who, action: act, obj: obj, digest: dg, seenRev: null, code: 'pending', at: new Date(Date.now() - 61000), atMs: Date.now() - 61000, dv: 2 });
}

(async () => {
  console.log('\n【d312】50b · 结果未明转运维核实');

  console.log('\n一 · 转核实：开一件运维待办，字段齐、号码打码、同一原请求只一件');
  seed();
  const K1 = RID('v-1'), K2 = RID('v-2');
  S.__crashAfterWrite = { action: 'addFundBatch' };
  let r = await call('boss', Object.assign({ action: 'addFundBatch', reqId: K1 }, FUND));
  S.__crashAfterWrite = null;
  ok(!r.ok && r.unknown && nb() === 2, '1-0 前提：预付写完崩了，结果未明（库里已多 1 批、单上有痕迹没完成点）');
  r = await call('boss', { action: ACT.open, id: K1, body: FUND });
  ok(!!(r && r.ok), '1-1 提交人对自己的结果未明点「转运维核实」能成——为什么：5ac「结果未明没有转有权人核实的出口」，这是那个出口（' + (r && r.msg) + '）');
  let row = await todoRow();
  ok(!!row && row.n === 1 && row.whoName === '运维', '1-2 运维「我的待办」多一行、1 件——为什么：落成运维待办，运维不用盯日志才知道');
  let L = await openList();
  const it = L.l[0] || {}, J = JSON.stringify(it);
  ok(L.l.length === 1 && J.indexOf('调整预付额度') >= 0 && J.indexOf('addFundBatch') < 0,
    '1-3 待办写动作中文名「调整预付额度」，不露接口名——为什么：运维要一眼知道是哪类事');
  ok(J.indexOf('138****5678') >= 0 && J.indexOf('13812345678') < 0 && J.indexOf('500000') >= 0,
    '1-4 内容摘要带金额，手机号打码（138****5678）、原号不落——为什么：待办存库久，照项目 pii 打码口径');
  ok(!!it.trace && it.trace.state === 'partial' && JSON.stringify(it.trace).indexOf('millstock') >= 0,
    '1-5 带这次查到的痕迹（有痕迹没完成点、在哪个集合）——为什么：运维判断的依据，不能让他再去翻库');
  ok(J.indexOf('王领导') >= 0 && !!it.at, '1-6 带提交人、提交时间——为什么：核实要找得到人、对得上时刻');
  r = await call('boss', { action: ACT.open, id: K1, body: FUND });
  L = await openList(); row = await todoRow();
  ok(r && r.ok && L.l.length === 1 && row && row.n === 1, '1-7 重复点「转运维核实」：还是 1 件——为什么：同一原请求只一件待办（幂等键 = 链的根编号）');
  r = await call('boss', Object.assign({ action: 'addFundBatch', reqId: K2, renewOf: K1 }, FUND));
  ok(!r.ok && /运维核实/.test(r.msg || '') && nb() === 2, '1-8 核实中点「再交一次」：不办、回「在等运维核实」——为什么：Codex「不自动换号执行」，也别让人绕圈（' + r.msg + '）');
  r = await call('boss', { action: ACT.open, id: K2, body: FUND });
  L = await openList();
  ok(r && r.ok && L.l.length === 1, '1-9 拿「再交一次」生出的新编号（别名）再转核实：仍是同一件——为什么：别名顺链到同一个根');
  r = await call('boss', Object.assign({ action: 'addFundBatch', reqId: K1 }, FUND));
  ok(!r.ok && /运维核实/.test(r.msg || '') && nb() === 2, '1-10 同编号迟到重试：不办、回「在等运维核实」——为什么：核实期间原编号不许自己跑');
  r = await call('boss', { action: 'qReqResult', id: K1 });
  const q1 = (r && r.data) || {};
  ok(q1.found && q1.status === 'verify' && q1.waitRoleName === '运维' && JSON.stringify(q1).indexOf(ADMIN_NAME) < 0,
    '1-11 提交人查状态：「等运维核实」，只见岗位名不见运维姓名——为什么：三段式「等谁」+ D13（' + JSON.stringify({ s: q1.status, w: q1.waitRoleName }) + '）');

  console.log('\n二 · 权限与隔离');
  r = await call('keeper', { action: ACT.open, id: K1, body: FUND });
  L = await openList();
  ok(!r.ok && L.l.length === 1, '2-1 别人拿他的编号转核实：拒，不多开——为什么：只能对自己的请求转（' + r.msg + '）');
  ok(!r.ok && r.msg === '无权限或不存在', '2-2 拒的话和「编号不存在」同一句——为什么：不让人借此探出别人的编号存不存在');
  const caseId = String(it._id || it.caseId || '');
  // 2026-09-25 审核 5bh 50e ④：换成不是提交人的领导去判（原来用的就是提交人自己），断言回同一句「无权限或不存在」
  S.users.push(U('boss2', 'boss', { name: '李领导', orgUnit: '公司领导' }));
  r = await call('boss2', { action: ACT.decide, caseId: caseId, verdict: 'done', why: '看过了' });
  ok(!!caseId && known(r) && !r.ok && r.msg === '无权限或不存在' && rec(K1).code !== 'ok', '2-3 领导（非运维、也不是提交人）处理：拒「无权限或不存在」——为什么：只有运维能核实（' + r.msg + '）');
  r = await call('keeper', { action: ACT.decide, caseId: caseId, verdict: 'void', why: '看过了' });
  ok(!!caseId && known(r) && !r.ok && rec(K1).code !== 'void', '2-4 库管处理：拒');
  r = await call('boss', { action: ACT.list });
  ok(known(r) && (!r.ok || JSON.stringify(r.data || '').indexOf(K1) < 0), '2-5 非运维读核实清单：拒——为什么：清单里是别人的提交内容');
  r = await call('boss', { action: ACT.open, id: RID('never-seen'), body: FUND });
  L = await openList();
  ok(known(r) && !r.ok && L.l.length === 1, '2-6 服务端没见过的编号转核实：拒，不开空待办');

  console.log('\n三 · 判「已办成」：回填唯一权威完成点，提交人看到成功，原编号回放成功');
  r = await call('admin', { action: ACT.decide, caseId: caseId, verdict: 'done', why: '' });
  ok(!r.ok && (await openList()).l.length === 1, '3-1 不写依据：拒——为什么：两种判定都要留「依据一句」');
  S.__sent = [];
  r = await call('admin', { action: ACT.decide, caseId: caseId, verdict: 'done', why: '预付台账里已有这一批' });
  ok(!!(r && r.ok), '3-2 运维判「已办成」+ 依据一句：成（' + (r && r.msg) + '）');
  r = await call('boss', { action: 'qReqResult', id: K1 });
  ok(r.ok && r.data && r.data.found && r.data.status === 'done', '3-3 提交人查原编号：已成功——为什么：写到唯一权威完成点，qReqResult 只读它');
  r = await call('boss', Object.assign({ action: 'addFundBatch', reqId: K1 }, FUND));
  ok(r.ok && r.again && nb() === 2, '3-4 原编号再来：回放成功，不再入账（仍 2 批）');
  r = await call('boss', Object.assign({ action: 'addFundBatch', reqId: RID('v-3'), renewOf: K1 }, FUND));
  ok(r.ok && r.again && nb() === 2, '3-5 从原编号「再交一次」：回放成功，不再入账');
  const d32 = rec(K1).code === 'ok';
  ok(d32 && !(await todoRow()) && (await openList()).l.length === 0, '3-6 核实完待办消失');
  ok(sentTo('o-boss', '已办成').length === 1, '3-7 提交人收到通知「已办成」——为什么：他可能早已离开那一页');
  const au1 = auditHits('预付台账里已有这一批');
  ok(au1.length === 1 && JSON.stringify(au1[0]).indexOf(ADMIN_NAME) >= 0, '3-8 留审计：谁（运维）、何时、依据一句');
  r = await call('admin', { action: ACT.decide, caseId: caseId, verdict: 'void', why: '改主意' });
  ok(!r.ok && rec(K1).code === 'ok' && auditHits('改主意').length === 0, '3-9 已处理的再判一次：拒，不改判、不多记——为什么：改判走容错三问的退路，不在这里翻');

  console.log('\n四 · 判「没办」：原编号作废，迟到不重办，提交人可重交');
  seed();
  const K5 = RID('v-5'), K6 = RID('v-6');
  await unknownNoTrace('boss', K5, Object.assign({ action: 'addFundBatch' }, FUND));
  r = await call('boss', Object.assign({ action: 'addFundBatch', reqId: K5 }, FUND));
  ok(!r.ok && r.unknown && nb() === 1, '4-0 前提：一点痕迹没有、超 60 秒，仍结果未明（不在 REQ_VOID_OK）');
  r = await call('boss', { action: ACT.open, id: K5, body: FUND });
  L = await openList();
  const it5 = L.l[0] || {};
  ok(r && r.ok && L.l.length === 1 && it5.trace && it5.trace.state === 'none', '4-1 转核实；痕迹一栏写「没查到」——为什么：运维要知道这是无痕迹那一类');
  S.__sent = [];
  r = await call('admin', { action: ACT.decide, caseId: String(it5._id || it5.caseId || ''), verdict: 'void', why: '预付台账和打款回单都没有这一笔' });
  ok(!!(r && r.ok), '4-2 运维判「没办」+ 依据：成（' + (r && r.msg) + '）');
  r = await call('boss', { action: 'qReqResult', id: K5 });
  ok(r.ok && r.data && r.data.found && r.data.status === 'rejected' && /没有受理/.test(r.data.msg || ''), '4-3 提交人查原编号：「没有受理，请重新提交」');
  r = await call('boss', Object.assign({ action: 'addFundBatch', reqId: K5 }, FUND));
  ok(!r.ok && r.notAccepted && nb() === 1, '4-4 同编号迟到重试：不重办（仍 1 批）——为什么：作废写墓碑，原编号以后再来也不办');
  ok(sentTo('o-boss', '没办成').length === 1, '4-5 提交人收到通知「没办成」');
  ok(rec(K5).code === 'void' && !(await todoRow()), '4-6 核实完待办消失');
  ok(auditHits('打款回单都没有这一笔').length === 1, '4-7 留审计（依据一句）');
  r = await call('boss', Object.assign({ action: 'addFundBatch', reqId: K6, renewOf: K5 }, FUND));
  ok(r.ok && nb() === 2, '4-8 提交人「再交一次」：这回真办（2 批）——为什么：有权人判了没办，才许换号');
  r = await call('boss', Object.assign({ action: 'addFundBatch', reqId: K5 }, FUND));
  ok(nb() === 2, '4-9 原编号再迟到：仍不多入账');

  console.log('\n四b · 审核 09-25 定 ⑦：有痕迹没完成的不给「没办」；查询出错的先重查，重查无痕迹才给');
  seed();
  const KP = RID('v-p1');
  S.__crashAfterWrite = { action: 'addFundBatch' };
  await call('boss', Object.assign({ action: 'addFundBatch', reqId: KP }, FUND));
  S.__crashAfterWrite = null;
  r = await call('boss', { action: ACT.open, id: KP, body: FUND });
  L = await openList();
  const itP = L.l[0] || {};
  ok(!!(r && r.ok) && itP.trace && itP.trace.state === 'partial' && itP.canVoid === false, '4b-1 有痕迹没完成：件上不给「没办」（canVoid 为假）——为什么：已经写进库一半，判没办再重交会重一份钱（审核 ⑦）');
  r = await call('admin', { action: ACT.decide, caseId: String(itP._id || itP.caseId || ''), verdict: 'void', why: '想作废' });
  ok(known(r) && !r.ok && rec(KP).code !== 'void' && nb() === 2, '4b-2 有痕迹没完成硬判「没办」：服务端拒，原编号不作废——为什么：按钮藏了还得服务端守，先走更正路（' + (r && r.msg) + '）');
  seed();
  const KU = RID('v-u1');
  await unknownNoTrace('boss', KU, Object.assign({ action: 'addFundBatch' }, FUND));
  await call('boss', { action: ACT.open, id: KU, body: FUND });
  L = await openList();
  const itU = L.l[0] || {}, cU = String(itU._id || itU.caseId || '');
  S.__throwOn = { millstock: 'database request timeout' };
  r = await call('admin', { action: ACT.decide, caseId: cU, verdict: 'void', why: '查不到' });
  S.__throwOn = null;
  ok(known(r) && !r.ok && rec(KU).code !== 'void', '4b-3 判「没办」时重查痕迹出错：拒，不作废——为什么：查询出错不等于没痕迹（审核 ⑦「先重查」）（' + (r && r.msg) + '）');
  r = await call('admin', { action: ACT.decide, caseId: cU, verdict: 'void', why: '重查确无这一笔' });
  ok(!!(r && r.ok) && rec(KU).code === 'void', '4b-4 重查正常、确无痕迹：「没办」可以判——为什么：重查结果是无痕迹才出「没办」，运维能结案');

  console.log('\n五 · 不是结果未明的，不开待办');
  seed();
  const K7 = RID('v-7');
  await call('boss', Object.assign({ action: 'addFundBatch', reqId: K7 }, FUND));
  r = await call('boss', { action: ACT.open, id: K7, body: FUND });
  ok((await openList()).l.length === 0 && r && r.ok && !(r.data && r.data.status === 'verify'), '5-1 其实已办成的：不开待办，直接回成功——为什么：服务端先重查一遍再决定');
  const K8 = RID('v-8');
  S.reqResults.push({ _id: K8, openid: 'o-boss', action: 'addFundBatch', obj: '', digest: 'x', seenRev: null, code: 'pending', at: new Date(), atMs: Date.now(), dv: 2 });
  r = await call('boss', { action: ACT.open, id: K8, body: FUND });
  ok(known(r) && (await openList()).l.length === 0, '5-2 还在处理（不到 60 秒）：不开待办');
  const K9 = RID('v-9');
  S.__crashAfterWrite = { action: 'addFundBatch' };
  // 2026-09-27 第 64 条（规格 §4.2）：同打款日同额先回近似提示——这一笔是造「写完崩掉」用的，照前端「仍要新建」带 dupOk（只改造数，断言不动）
  await call('boss', Object.assign({ action: 'addFundBatch', reqId: K9, dupOk: true }, FUND));
  S.__crashAfterWrite = null;
  r = await call('boss', { action: ACT.open, id: K9, body: Object.assign({}, FUND, { note: '改过 13999998888' }) });
  const J9 = JSON.stringify((await openList()).l);
  ok(r && r.ok && J9.indexOf('13999998888') < 0 && J9.indexOf('139****8888') < 0, '5-3 带来的内容和原请求摘要对不上：待办照开，但不收这份内容——为什么：客户端送的摘要不可信，只收核得上的');

  console.log('\n六 · 客户、闻喜库也能转；客户看不到运维姓名');
  seed();
  const KG = RID('v-g'), KW = RID('v-w');
  S.reqResults.push({ _id: KG, openid: 'o-guest', action: 'submitPlan', obj: '', digest: 'dg', seenRev: null, code: 'error', at: new Date(Date.now() - 61000), atMs: Date.now() - 61000, dv: 2 });
  S.reqResults.push({ _id: KW, openid: 'o-wenxi', action: 'uploadWenxiBill', obj: 'cs_1', digest: 'dw', seenRev: null, code: 'error', at: new Date(Date.now() - 61000), atMs: Date.now() - 61000, dv: 2 });
  r = await call('guest', { action: ACT.open, id: KG });
  ok(!!(r && r.ok), '6-1 客户对自己的结果未明能转核实（进客户白名单）（' + (r && r.msg) + '）');
  r = await call('wenxi', { action: ACT.open, id: KW });
  ok(!!(r && r.ok), '6-2 闻喜库对自己的结果未明能转核实（进闻喜库白名单）（' + (r && r.msg) + '）');
  r = await call('guest', { action: ACT.open, id: KW });
  ok(known(r) && !r.ok && !/白名单|无权进行此操作/.test(r.msg || ''), '6-3 客户拿闻喜库的编号：拒');
  r = await call('guest', { action: 'qReqResult', id: KG });
  ok(r.ok && r.data && r.data.status === 'verify' && JSON.stringify(r.data).indexOf(ADMIN_NAME) < 0, '6-4 客户查状态：等运维核实，不见运维姓名（D13）');
  row = await todoRow();
  ok(!!row && row.n === 2, '6-5 两件各自一行计数（2 件）');
  const LG = JSON.stringify((await openList()).l);
  ok(LG.indexOf('提交需用计划') >= 0 || LG.indexOf('需用计划') >= 0, '6-6 客户那件动作名是中文（需用计划类）');

  console.log('\n七 · 前端共用层：结果未明第三条出路「转运维核实」（闻喜库页零改动）');
  const sent = [];
  let mode = 'fail', vmode = 'ok', qmode = 'none';
  let sheet = null, modals = [], toasts = [];
  global.wx = Object.assign(global.wx || {}, {
    cloud: { init() {}, callFunction: async (o) => {
      const d = o.data || {};
      sent.push(JSON.parse(JSON.stringify(d)));
      if (d.action === 'qReqResult') return { result: { ok: true, data: qmode === 'verify' ? { found: true, code: 'verify', status: 'verify', waitRoleName: '运维' } : { found: false } } };
      if (d.action === ACT.open) { if (vmode === 'fail') throw Object.assign(new Error('cloud.callFunction:fail network'), { errCode: -1 }); return { result: { ok: true, data: { status: 'verify', actName: '调整预付额度', waitRoleName: '运维' } } }; }
      if (mode === 'fail') throw Object.assign(new Error('cloud.callFunction:fail network'), { errCode: -1 });
      return { result: { ok: true, data: { _id: 'FB9' } } };
    } },
    getRandomValues: o => o.success({ randomValues: require('crypto').randomBytes(o.length) }),
    showActionSheet: o => { sheet = o; }, showModal: o => { modals.push(o); }, showToast: o => { toasts.push(o); }, showLoading() {}, hideLoading() {},
    requestSubscribeMessage: o => o.success && o.success({}),
    getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, getAccountInfoSync: () => ({ miniProgram: { appId: 'x' } })
  });
  global.getApp = global.getApp || (() => ({ globalData: {} }));
  const MP = path.join(__dirname, '..', 'miniprogram');
  Object.keys(require.cache).forEach(k => { if (k.indexOf(path.join(MP, 'utils')) === 0) delete require.cache[k]; });
  const FA = require(path.join(MP, 'utils', 'api.js'));
  const { submitFlow } = require(path.join(MP, 'utils', 'submitFlow.js'));
  let e1 = null;
  await submitFlow('addFundBatch', FUND).catch(e => { e1 = e; });
  const first = sent.filter(x => x.action === 'addFundBatch').pop() || {};
  FA.alert('提交失败', e1);
  const items = (sheet && sheet.itemList) || [];
  ok(items.length === 3 && items[0] === '查看这张单现在的状态' && items[1] === '再交一次' && items[2] === '转运维核实',
    '7-1 结果未明三条出路：查看状态 / 再交一次 / 转运维核实（' + items.join('/') + '）——为什么：5ac 加出口，原两条保留');
  modals = []; const nSheet = sheet; sheet = null;
  nSheet.success({ tapIndex: 2 }); await flush(); await flush();
  const vo = sent.filter(x => x.action === ACT.open).pop() || {};
  ok(vo.id === first.reqId && vo.body && vo.body.amount === FUND.amount && vo.body.note === FUND.note && !vo.body.reqId,
    '7-2 点「转运维核实」：带原编号和原内容（内存里那份）发出——为什么：服务端拿内容核摘要后生成待办摘要');
  ok(modals.some(m => /等运维核实/.test((m.title || '') + (m.content || ''))) && !sheet, '7-3 转上后弹「等运维核实」，不再弹三条出路——为什么：别让人绕圈');
  qmode = 'verify'; modals = [];
  FA.alert('提交失败', e1); sheet.success({ tapIndex: 0 }); sheet = null; await flush(); await flush();
  ok(modals.some(m => /等运维核实/.test((m.title || '') + (m.content || ''))) && !sheet, '7-4 之后点「查看这张单现在的状态」：显示「等运维核实」，不回三条出路');
  vmode = 'fail'; modals = []; qmode = 'none';
  FA.alert('提交失败', e1); sheet.success({ tapIndex: 2 }); sheet = null; await flush(); await flush();
  // 2026-10-10 S 路（d1351）：转核实本身没回音也是结果未明，走共用三条出路（标题「还没确认是否提交上」），不再弹「没转上，再点一次」叫人直接再点
  ok(!!sheet && sheet.alertText === '还没确认是否提交上' && !modals.some(m => /没转上/.test((m.title || '') + (m.content || ''))), '7-5 转核实本身没回音：走共用三条出路「还没确认是否提交上」（幂等，可再转）');
  vmode = 'ok';
  // 闻喜库冻结页：传的是标题字串，共用层接住
  mode = 'fail'; sheet = null; modals = [];
  const OLD = RID('wx-v');
  await FA.submit('uploadWenxiBill', { reqId: OLD, id: 'cs_1', bill: ['b'] });
  FA.alert('还没确认是否提交上', '');
  ok(sheet && sheet.itemList[2] === '转运维核实', '7-6 闻喜库页（传标题字串）同样有「转运维核实」——共用层给，页面不改');
  sheet.success({ tapIndex: 2 }); await flush(); await flush();
  const wv = sent.filter(x => x.action === ACT.open).pop() || {};
  ok(wv.id === OLD, '7-7 闻喜库转核实带的是那一车的原编号');
  const WXJ = fs.readFileSync(path.join(MP, 'pages/wxtask/index.js'), 'utf8'), WXM = fs.readFileSync(path.join(MP, 'pages/wxtask/index.wxml'), 'utf8');
  ok(!/reqVerify|转运维核实|运维核实/.test(WXJ + WXM), '7-8 闻喜库 wxtask 页一字不改（不出现转核实相关字）——为什么：冻结页，例外做到零改动');

  console.log('\n【d312】' + good + ' 过 / ' + bad + ' 红');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('\n【d312】' + good + ' 过 / ' + bad + ' 红（中途抛错）'); process.exit(2); });
