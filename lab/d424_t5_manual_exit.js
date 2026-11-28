// d424 · 2026-09-27 代码：T5④ 人工异常出口（规格-T5④人工异常出口 §5 七条反证）+ E-4 半成品补丁（规格-E4-最小入口 §三、§九）——
// 转人工：别家 / 没登录 / 低权限拒、不留记录；同一件重试回同一编号；处置只「维持暂停」「已线下处理」、依据必填、线下处理要凭据、处置人不能自己复核；
// 结案不解禁：关了以后原单、台账一字不动，T1 闸照旧拦；客户看不到内部备注和人名；集合不在 / 写失败不回成功、页面留着填的；
// 前端：只客户存货、只客户 / 库管 / 运维给「转人工」；E-4：库管待办「闻喜库申请重拍」、结束重拍只在有在办重拍时、业务经理「补不了」
const H = require('./h83_common');
const { S, A, RID, seed, call, say, stub } = H;
const path = require('path');
const ok = H.mkOk();
const S20 = 'Φ20×12000', S22 = 'Φ22×12000';
const R = (spec, p) => ({ spec: spec, pieces: p, weight: p * 2 });
const LD = (id, spec, p, x) => Object.assign({ _id: id, companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: spec, pieces: p, weight: p * 2 }, x || {});
// 同 d411：一张已完成入库单，Φ20 原单 10 件、台账 12 件（未核清）
const JIN = { _id: 'jin', code: 'KH-RK-20260927-001', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: true, truck: '晋测A0009',
  rows: [R(S20, 10), R(S22, 10)], actualRows: [R(S20, 10), R(S22, 10)], wenxiBills: [{ ver: 1 }], logs: [], rev: 5 };
const DIRTY = () => [LD('l20', S20, 12, { jobId: 'jin' }), LD('l22', S22, 10, { jobId: 'jin' })];
function base() {
  seed('open');
  S.customer_stock_jobs = [JSON.parse(JSON.stringify(JIN))];
  S.customer_stock_ledger = DIRTY();
}
const HOLD20 = S20 + ' 的存货在核对，暂不能出库';
const OPEN = (k, x) => Object.assign({ action: 'openManual', reqId: RID('d424-' + k), id: 'jin', act: '差异结案' }, x || {});
const man = () => (S.diff_cases || []).filter(d => d.kind === '转人工');
// 业务副作用快照（同 d411：reqResults 的「已拒」回执不算）；另数通知条数
const biz = () => JSON.stringify(['customer_stock_jobs', 'cust_stock_applies', 'customer_stock_ledger', 'diff_cases', 'counters', 'oplogs', 'orders'].map(c => S[c] || [])) + '|sent=' + stub.__sent().length;
const facts = () => JSON.stringify([S.customer_stock_jobs, S.customer_stock_ledger]);
const sub = k => ({ action: 'submitCustStock', reqId: RID('d424-sub-' + k), direction: 'out', truck: '晋测C0001', driver: '司机', driverPhone: '13800000002', rows: [R(S20, 1)] });
(async () => {
  console.log('\n【d424】T5④ 转人工出口 + E-4 补丁');

  // ── 一、谁能开：别家、没登录、低权限、乱写动作 → 拒，不留记录（反证 1）
  base();
  for (const [who, ev, m] of [['o-h', OPEN('h'), '别家客户'], ['o-nobody', OPEN('n'), '没登录'], ['o-s', OPEN('s'), '业务经理'], ['o-w', OPEN('w'), '闻喜库'], ['o-bt', OPEN('bt'), '公司领导'],
    ['o-g', OPEN('bad', { act: '随便写' }), '动作不在清单'], ['o-g', OPEN('nojob', { id: 'nope' }), '原单不在']]) {
    const s0 = biz(); const r = await call(who, ev);
    ok(!r.ok && biz() === s0, (m === '别家客户' ? '★ ' : '') + 'T5④-1 ' + m + '开转人工：拒、不留记录（' + say(r) + '）');
  }

  // ── 二、开：客户开、重试回同一件、库管用 cs_ 前缀也落到同一件；只一条通知；不冻结（反证 2）
  base(); stub.__clearSent();
  const f0 = facts();
  let r = await call('o-g', OPEN('g1'));
  const sent1 = stub.__sent().length;
  const code1 = r.ok && r.data.code, id1 = r.ok && r.data.id;
  ok(r.ok && !!code1 && !r.data.again && man().length === 1, '★ T5④-2 客户开本公司单的转人工：回编号（' + say(r) + ' ' + code1 + '）');
  const d1 = man()[0] || {};
  ok(d1.bizType === 'custstock' && d1.bizId === 'jin' && d1.spec === '差异结案' && d1.freeze == null && d1.status === 'open', 'T5④-2b 记录：客户存货、原单号、动作、不冻结、待处理');
  r = await call('o-g', OPEN('g2'));
  ok(r.ok && r.data.code === code1 && r.data.again === true && man().length === 1, '★ T5④-2c 同一动作再开：回同一编号、不多开（' + say(r) + '）');
  r = await call('o-k', OPEN('k1', { id: 'cs_jin' }));
  ok(r.ok && r.data.id === id1 && man().length === 1, 'T5④-2d 库管拿 cs_ 前缀开：同一件');
  ok(sent1 > 0 && stub.__sent().length === sent1, 'T5④-2e 通知只在第一次开时发，重试不再发（' + sent1 + ' / ' + stub.__sent().length + ' 条）');
  ok(facts() === f0, 'T5④-2f 开转人工：原单、台账一字不动');

  // ── 三、处置：只两种、依据必填、线下处理要凭据；处置即结案、reviewDiff 已删（反证 4；2026-10-04 C21 删复核）
  const RES = (k, x) => Object.assign({ action: 'resolveDiff', reqId: RID('d424-res-' + k), id: id1 }, x);
  r = await call('o-k', RES('bad', { result: '退库', reason: '现场说好' }));
  ok(!r.ok && r.msg === '选一种处置', 'T5④-3 处置选四选一里的「退库」：拒（' + say(r) + '）');
  r = await call('o-k', RES('nowhy', { result: '维持暂停', reason: '' }));
  ok(!r.ok && r.msg === '写一句依据', 'T5④-3b 不写依据：拒（' + say(r) + '）');
  r = await call('o-k', RES('noproof', { result: '已线下处理', reason: '线下放了' }));
  ok(!r.ok && r.msg === '附一张照片或写线下单号', 'T5④-3c 已线下处理不带凭据：拒（' + say(r) + '）');
  r = await call('o-g', RES('guest', { result: '维持暂停', reason: '我说的' }));
  ok(!r.ok && man()[0].status === 'open', 'T5④-3d 客户不能处置（' + say(r) + '）');
  r = await call('o-k', RES('ok', { result: '已线下处理', reason: '线下放了', refNo: 'XX-001' }));
  // 2026-10-04 C21：删差异复核——处置即结案（原断言「进待复核」改成 closed、写 closedAt / closedBy）
  ok(r.ok && man()[0].status === 'closed' && !!man()[0].closedAt && man()[0].closedByOpenid === 'o-k' && man()[0].proof && man()[0].proof.refNo === 'XX-001', '★ T5④-3e 已线下处理带线下单号：处置即结案（' + say(r) + '）');
  // 2026-10-04 C21：reviewDiff 已删——处置人调复核回未知操作、状态不变（原断言「处置人自己复核：拒」）
  r = await call('o-k', { action: 'reviewDiff', reqId: RID('d424-rv-self'), id: id1, pass: true });
  ok(!r.ok && /未知操作/.test(r.msg || '') && man()[0].status === 'closed', '★ T5④-4 处置人调 reviewDiff：未知操作，状态不变（' + say(r) + '）');
  // 2026-10-04 C21：运维调复核同样未知操作；运维再处置拒「这件已关闭」，凭据不变（原断言「运维复核通过：关闭」）
  r = await call('o-a', { action: 'reviewDiff', reqId: RID('d424-rv-a'), id: id1, pass: true });
  const r4b = await call('o-a', RES('again', { result: '维持暂停', reason: '再处置一次' }));
  ok(!r.ok && /未知操作/.test(r.msg || '') && !r4b.ok && r4b.msg === '这件已关闭' && man()[0].status === 'closed' && man()[0].result === '已线下处理', 'T5④-4b 运维调 reviewDiff：未知操作；再处置：拒（' + say(r4b) + '），仍 closed');

  // ── 四、结案不解禁（反证 3、7）：原单状态、已入账、台账、占用一字不动；T1 闸照旧拦
  ok(facts() === f0, '★ T5④-5 已线下处理结案后：原单、台账一字不动（不解禁、不写台账、不放占用）');
  let s0 = biz();
  r = await call('o-g', sub('after'));
  ok(!r.ok && r.msg === HOLD20 && biz() === s0, '★ T5④-5b 结案后客户再出 Φ20：T1 闸照旧拒「在核对」（' + say(r) + '）');
  r = await call('o-g', { action: 'custStockList' });
  const b20 = (r.data && r.data.balance || {})[S20] || {};
  ok(r.ok && b20.held === true, 'T5④-5c 结案后客户页 Φ20 仍是核对中');

  // ── 五、客户看这件：没有内部依据、凭据、人名（反证 5）
  r = await call('o-g', { action: 'qDiffCase', id: id1 });
  const gv = JSON.stringify(r.data || {});
  ok(r.ok && !/线下放了|XX-001|人k|人a|resultNote|proof|resolvedBy|handler|openid/i.test(gv), '★ T5④-6 客户看转人工：不带依据、凭据、人名（' + gv.slice(0, 120) + '）');
  r = await call('o-h', { action: 'qDiffCase', id: id1 });
  ok(!r.ok, 'T5④-6b 别家客户看这件：拒');

  // ── 六、集合不在 / 写失败：不回成功（反证 6，服务端半）
  base(); S.__missing = ['diff_cases'];
  r = await call('o-g', OPEN('miss'));
  ok(!r.ok && /差异事项还没开通/.test(r.msg), '★ T5④-7 差异集合不在：不回成功（' + say(r) + '）');
  base(); S.__addThrowOn = { diff_cases: 'database request timeout (模拟)' };
  r = await call('o-g', OPEN('throw'));
  ok(!r.ok && !r.data && man().length === 0, '★ T5④-7b 写差异超时：不回成功、没留记录（' + say(r) + '）');
  S.__addThrowOn = null;

  // ── 七、前端（真 api.js）：只客户存货、只客户 / 库管 / 运维给「转人工」；转了回编号
  const MP = path.join(__dirname, '..', 'miniprogram');
  require('./mpload');
  let reply = null, modals = [];
  global.wx.cloud.callFunction = async o => ({ result: reply(o) });
  global.wx.getRandomValues = o => { const b = new Uint8Array(o.length); for (let i = 0; i < b.length; i++) b[i] = i + 3; o.success({ randomValues: b.buffer }); };
  global.getCurrentPages = () => [];
  global.wx.showModal = o => { modals.push(o); if (o.success) o.success({ confirm: true }); };
  const API = require(path.join(MP, 'utils/api.js')), USER = require(path.join(MP, 'utils/user.js'));
  const asRole = async role => { reply = () => ({ ok: true, data: { user: { _openid: 'o-x', role: role, status: 'active', name: '人x' } } }); await USER.fetchMe(true); };
  const MERR = biz => Object.assign(new Error('客户存货出库暂停办理，请联系库管'), { manual: true, act: '放货确认', manualId: 'jin', manualBiz: biz });
  const tick = () => new Promise(r => setTimeout(r, 20));
  await asRole('guest');
  reply = o => o.data.action === 'openManual' ? { ok: true, data: { id: 'dc1', code: 'CY-1', again: false } } : { ok: false, msg: '?' };
  modals = []; API.alert('没办成', MERR('custstock')); await tick();
  ok(modals[0] && modals[0].confirmText === '转人工' && modals[0].cancelText === '知道了' && modals[1] && modals[1].title === '已转人工' && /CY-1/.test(modals[1].content), '★ T5④-8 客户存货暂停拦下：弹「转人工」，点了回编号（' + JSON.stringify(modals.map(m => m.title)) + '）');
  modals = []; API.alert('没办成', MERR('order')); await tick();
  ok(modals.length === 1 && modals[0].showCancel === false && modals[0].confirmText !== '转人工', 'T5④-8b 出库单（biz=order）被拦：只原话，不给转人工');
  await asRole('wenxi');
  modals = []; API.alert('没办成', MERR('custstock')); await tick();
  ok(modals.length === 1 && modals[0].confirmText !== '转人工', 'T5④-8c 闻喜库被拦：只原话，不给转人工');
  await asRole('keeper');
  reply = () => ({ ok: false, msg: '差异事项还没开通，请联系运维' });
  modals = []; API.alert('没办成', MERR('custstock')); await tick();
  ok(modals[1] && modals[1].title === '没有办成' && /还没开通/.test(modals[1].content), 'T5④-8d 库管转人工没转上：说原话，不回编号');

  // 详情页：处置没办成，半屏留着、填的都在（反证 6，页面半）
  const { mkPage } = require('./mpload');
  const pg = mkPage('pages/detail/index.js', { me: { role: 'keeper', _openid: 'o-k', status: 'active' }, alert() {}, modal() {},
    call: async () => { throw new Error('系统忙，请重试'); } });
  pg.setData({ dfOpen: true, dfId: 'dc1', dfManual: true, dfRes: '已线下处理', dfWhy: '线下放了', dfRef: 'XX-001', dfPh: [], csBusy: false });
  pg.dfSubmit(); await tick();
  ok(pg.data.dfOpen === true && pg.data.dfWhy === '线下放了' && pg.data.dfRef === 'XX-001' && pg.data.dfRes === '已线下处理' && pg.data.csBusy === false, '★ T5④-9 处置没办成：半屏不关、依据和单号都留着');

  // ── 八、E-4 补丁
  // ① 库管待办「闻喜库申请重拍」
  base();
  S.customer_stock_jobs.push({ _id: 'rt1', code: 'KH-CK-20260927-009', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: 'keeper_confirm', truck: '晋测B0009', rows: [R(S22, 1)], logs: [], rev: 2,
    retakes: [{ status: 'pending', truck: '晋测B0009', reason: '看不清', at: new Date() }] });
  const todo = async who => { const t = await call(who, { action: 'qTodo' }); return (t.data && t.data.mine) || []; };
  let rows = (await todo('o-k')).filter(x => x.label === '闻喜库申请重拍');
  ok(rows.length === 1 && rows[0].n === 1 && rows[0].items[0]._id === 'rt1' && /看不清/.test(rows[0].items[0].party), '★ E4-1 库管待办有「闻喜库申请重拍」一行（' + JSON.stringify(rows.map(x => x.n)) + '）');
  const PT = require(path.join(MP, 'utils/permtable.js')), kme = { role: 'keeper', _openid: 'o-k', status: 'active' };
  const rv0 = PT.can(kme, 'custstock', S.customer_stock_jobs[1], 'reviewRetake', {});
  S.customer_stock_jobs[1].retakes[0].status = 'agreed';
  const rv1 = PT.can(kme, 'custstock', S.customer_stock_jobs[1], 'reviewRetake', {});
  ok(rv0 && !rv1, 'E4-1d 权限表：有待处理申请才给「处理重拍申请」（' + rv0 + ' / ' + rv1 + '）');
  rows = (await todo('o-k')).filter(x => x.label === '闻喜库申请重拍');
  ok(rows.length === 0, 'E4-1b 申请处理过了：这一行没了');
  ok(!(await todo('o-w')).some(x => x.label === '闻喜库申请重拍') && !(await todo('o-a')).some(x => x.label === '闻喜库申请重拍'), 'E4-1c 只库管有这一行');
  // ② 结束重拍：没有在办重拍 → 拒；权限表同判
  const SP = 'Φ20×12', TR = '晋测·A0001';
  const O1 = () => ({ _id: 'O1', code: 'SJTH-T-1', mode: 'out', date: '2026-09-20', party: A, truck: TR, driver: '张三', driverPhone: '', exported: true, wbRequired: true, voided: false,
    salesOpenid: 'o-s', orgUnit: '公司领导', items: [{ spec: SP, weight: 25.6, pieces: 64, truck: TR, salePrice: 3500 }], logs: [], rev: 1, createTime: new Date() });
  base(); S.orders = [O1()];
  await call('o-w', { action: 'uploadWenxiBill', reqId: RID('d424-wx'), id: 'O1', truck: TR, bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], pieces: [{ spec: SP, pieces: 64 }] });
  s0 = biz();
  r = await call('o-k', { action: 'endRetake', reqId: RID('d424-er0'), docKind: 'order', id: 'O1', reason: '补不上了' });
  ok(!r.ok && r.msg === '这张单没有在办的重拍' && biz() === s0, '★ E4-2 没有在办重拍就结束重拍：拒、不动单（' + say(r) + '）');
  const can0 = PT.can(kme, 'order', S.orders[0], 'endRetake', {});
  S.orders[0].retakes = [{ status: 'agreed', truck: TR, reason: '看不清', at: new Date() }];
  const can1 = PT.can(kme, 'order', S.orders[0], 'endRetake', {});
  ok(!can0 && can1, 'E4-2b 权限表：没有在办重拍不给「结束重拍」、有了才给（' + can0 + ' / ' + can1 + '）');
  r = await call('o-k', { action: 'endRetake', reqId: RID('d424-er1'), docKind: 'order', id: 'O1', reason: '补不上了' });
  ok(r.ok && S.orders[0].gapPending === true, 'E4-2c 有在办重拍：结束重拍办得成（' + say(r) + '）');
  // ③ 业务经理「补不了」：退回业务经理补资料之后，详情 acts 带 cannotFixSales
  base(); S.orders = [O1()];
  await call('o-w', { action: 'uploadWenxiBill', reqId: RID('d424-wx2'), id: 'O1', truck: TR, bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], pieces: [{ spec: SP, pieces: 64 }] });
  r = await call('o-k', { action: 'returnForMore', reqId: RID('d424-back'), docKind: 'order', to: 'sales', id: 'O1', type: '资料缺失', note: '司机电话没填', fields: ['driverPhone'], seenRev: S.orders[0].rev });
  const q = await call('o-s', { action: 'qOrderDoc', id: 'O1' });
  const acts = (q.data && q.data.order && q.data.order.acts) || [];
  ok(r.ok && q.ok && acts.indexOf('cannotFixSales') >= 0, '★ E4-3 退回业务经理补资料后：业务经理详情有「补不了」（' + say(r) + ' ' + JSON.stringify(acts) + '）');
  const q2 = await call('o-k', { action: 'qOrderDoc', id: 'O1' });
  ok(q2.ok && ((q2.data.order && q2.data.order.acts) || []).indexOf('cannotFixSales') < 0, 'E4-3b 库管详情不带「补不了」');

  ok.end('d424');
})().catch(e => { console.error(e); process.exit(1); });
