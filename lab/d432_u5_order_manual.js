// d432 · 2026-09-27 代码：U5（第十一轮落实单；Codex E8）普通出库单的最低异常出口——T5④ 反证 1～7 换成 order：
// 谁能开（本单客户按计划 + 第几张、业务经理本人经手、库管、运维；闻喜库、领导、别家、别人经手的业务经理拒，不留记录）；重试回同一件、通知只一次；
// 处置只两种、依据必填、线下处理要凭据、处置人不能自己复核；结案不解禁（原单、计划一字不动）；客户看不到内部单号、依据和人名；
// 库管 / 运维首开落人；流水列表带「差异待处置」；待办两项；不算进客户存货；集合不在 / 写失败不回成功；前端给 order 转人工
const H = require('./h83_common');
const { S, A, RID, seed, call, say, stub } = H;
const path = require('path');
const ok = H.mkOk();
const SP = 'Φ20×12', TR1 = '晋A10001', TR2 = '晋A10002';
const OD = (id, x) => Object.assign({ _id: id, code: 'SJTH-T-' + id, mode: 'out', date: '2026-09-20', party: A, truck: TR1, driver: '张三', driverPhone: '', exported: true, voided: false,
  salesOpenid: 'o-other', orgUnit: '公司领导', planId: 'P1', items: [{ spec: SP, weight: 25.6, pieces: 64, truck: TR1, salePrice: 3500 }], logs: [], rev: 1, createTime: new Date() }, x || {});
function base() {
  seed('open');
  S.plans = [{ _id: 'P1', code: 'JH-1', _openid: 'o-g', companyKey: A, company: A, byRole: 'guest', status: 'done', date: '2026-09-20', orderIds: ['O1', 'O2', 'OV'],
    rows: [{ spec: SP, weight: 25.6 }], trucks: [{ truck: TR1 }], logs: [], rev: 3 }];
  S.plans.push(Object.assign({}, S.plans[0], { _id: 'P2', code: 'JH-2', orderIds: ['O1'] }));   // 本公司的计划，但 O1 记的是 P1
  S.orders = [OD('O1'), OD('O2', { salesOpenid: 'o-s', truck: TR2, items: [{ spec: SP, weight: 10, pieces: 20, truck: TR2, salePrice: 3500 }] }), OD('OV', { voided: true }), OD('OIN', { mode: 'in', planId: '' })];
  S.diff_cases = [];
}
const OPEN = (k, x) => Object.assign({ action: 'openManual', reqId: RID('d432-' + k), biz: 'order', act: '其他' }, x || {});
const GOPEN = (k, i, x) => OPEN(k, Object.assign({ plan: 'P1', i: i }, x || {}));
const man = () => (S.diff_cases || []).filter(d => d.kind === '转人工');
const biz = () => JSON.stringify(['orders', 'plans', 'diff_cases', 'counters', 'oplogs', 'customer_stock_ledger', 'customer_stock_jobs'].map(c => S[c] || [])) + '|sent=' + stub.__sent().length;
const facts = () => JSON.stringify([S.orders, S.plans, S.customer_stock_ledger]);
(async () => {
  console.log('\n【d432】U5 出库单转人工');

  // ── 一、谁能开：拒、不留记录（反证 1）
  base();
  for (const [who, ev, m] of [['o-h', GOPEN('h', 0), '别家客户'], ['o-h', OPEN('h2', { id: 'O1' }), '别家客户直接给单号'], ['o-g', OPEN('gid', { id: 'O1' }), '客户直接给出库单号（不带计划）'],
    ['o-nobody', OPEN('n', { id: 'O1' }), '没登录'], ['o-w', OPEN('w', { id: 'O1' }), '闻喜库'], ['o-bt', OPEN('bt', { id: 'O1' }), '公司领导'],
    ['o-s', OPEN('s', { id: 'O1' }), '别人经手的业务经理'], ['o-k', OPEN('bad', { id: 'O1', act: '随便写' }), '动作不在清单'], ['o-k', OPEN('nope', { id: 'nope' }), '原单不在'],
    ['o-g', OPEN('p2', { plan: 'P2', i: 0 }), '客户拿本公司别的计划报不属于它的单'], ['o-k', OPEN('void', { id: 'OV' }), '作废单'], ['o-g', GOPEN('gv', 2), '客户报作废单'], ['o-k', OPEN('in', { id: 'OIN' }), '入库单'], ['o-g', GOPEN('g9', 9), '客户第几张越界']]) {
    const s0 = biz(); const r = await call(who, ev);
    ok(!r.ok && biz() === s0, (/别家|别人经手|闻喜库/.test(m) ? '★ ' : '') + 'U5-1 ' + m + '开转人工：拒、不留记录（' + say(r) + '）');
  }

  // ── 二、开：客户按计划 + 第几张；重试同一件；库管拿单号落同一件；通知只一次（反证 2）
  base(); stub.__clearSent();
  const f0 = facts();
  let r = await call('o-g', GOPEN('g1', 0));
  const sent1 = stub.__sent().length, code1 = r.ok && r.data.code, id1 = r.ok && r.data.id;
  ok(r.ok && !!code1 && !r.data.again && man().length === 1, '★ U5-2 客户报本计划第 1 张出库单：回编号（' + say(r) + '）');
  const d1 = man()[0] || {};
  ok(d1.bizType === 'order' && d1.bizId === 'O1' && d1.spec === '其他' && d1.freeze == null && d1.status === 'open' && d1.companyKey === A && d1.customerOpenid === 'o-g', 'U5-2b 记录：出库单、原单号、动作、不冻结、待处理、归本公司（' + JSON.stringify([d1.bizType, d1.bizId, d1.companyKey]) + '）');
  r = await call('o-g', GOPEN('g2', 0));
  ok(r.ok && r.data.code === code1 && r.data.again === true && man().length === 1, '★ U5-2c 同一张再报：回同一编号（' + say(r) + '）');
  r = await call('o-k', OPEN('k1', { id: 'O1' }));
  ok(r.ok && r.data.id === id1 && man().length === 1, 'U5-2d 库管拿单号开：同一件');
  ok(sent1 > 0 && stub.__sent().length === sent1, 'U5-2e 通知只在第一次开时发（' + sent1 + ' / ' + stub.__sent().length + '）');
  r = await call('o-s', OPEN('s2', { id: 'O2' }));
  ok(r.ok && man().length === 2 && man()[1].bizId === 'O2', '★ U5-2f 业务经理报本人经手的单：开得成（' + say(r) + '）');
  r = await call('o-a', OPEN('a1', { id: 'O2', act: '申请重拍' }));
  ok(r.ok && man().length === (r.data.again ? 2 : 3), 'U5-2g 运维能开（' + say(r) + '）');
  ok(facts() === f0, '★ U5-2h 开转人工：出库单、计划、台账一字不动');

  // ── 三、首开落人：库管打开出库单详情，没人接的件落到他（同 T5④ qDiffCase）
  ok(!man()[0].handlerOpenid, 'U5-3 开完还没人接');
  r = await call('o-k', { action: 'qOrderDoc', id: 'O1' });
  const od = r.data && r.data.order || {};
  ok(r.ok && man()[0].handlerOpenid === 'o-k' && od.diffs && od.diffs[0] && /人k|库管/.test(od.diffs[0].handler) && od.diffOpen === true, '★ U5-3b 库管首开详情：落人、详情差异区带处理人（' + JSON.stringify(od.diffs && od.diffs[0]) + '）');
  r = await call('o-a', { action: 'qOrderDoc', id: 'O1' });
  ok(man()[0].handlerOpenid === 'o-k', 'U5-3c 运维后开：不抢已接的');
  r = await call('o-s', { action: 'qOrderDoc', id: 'O2' });
  ok(r.ok && !man()[1].handlerOpenid, 'U5-3d 业务经理看详情：不落人');

  // ── 四、列表小签、待办、客户存货不算
  r = await call('o-k', { action: 'qFlow', start: '2026-09-01', end: '2026-09-30' });
  const row = id => (r.data || []).filter(x => x._id === id)[0] || {};
  const fl = id => ((row(id).st || {}).flags || []).map(f => typeof f === 'string' ? f : f.label);
  ok(r.ok && fl('O1').indexOf('差异待处置') >= 0 && fl('OV').indexOf('差异待处置') < 0, '★ U5-4 流水列表：有件的出库单带「差异待处置」（' + JSON.stringify(fl('O1')) + '）');
  const todo = async who => { const t = await call(who, { action: 'qTodo' }); return (t.data && t.data.mine) || []; };
  let tl = (await todo('o-k')).filter(x => x.label === '出库单转人工等处置');
  ok(tl.length === 1 && tl[0].n === man().length && tl[0].items[0]._id === 'O1', 'U5-4b 库管待办「出库单转人工等处置」（' + JSON.stringify(tl.map(x => x.n)) + '）');
  ok(!(await todo('o-k')).some(x => x.label === '差异事项等处置'), 'U5-4c 出库单的件不混进客户存货的「差异事项等处置」');
  r = await call('o-g', { action: 'custStockList' });
  ok(r.ok, 'U5-4d 客户存货页照常读（出库单的件不算进客户存货）（' + say(r) + '）');
  // 审核 5hr 补：同公司开着出库单的件，客户存货的可用、放行不受影响——出库单的件不算进 500 上限（算进去就整家按读不全锁住）
  { const CUST = require('../cloudfunctions/api/custstock.js');
    const kOrd = S.diff_cases.filter(d => d.bizType === 'order' && d.companyKey === A && ['open'].indexOf(d.status) >= 0).length;   // 2026-10-04 C21：未结只认 open
    const lg0 = S.customer_stock_ledger.length, dc0 = S.diff_cases.length;
    S.customer_stock_ledger.push({ companyKey: A, company: A, customerOpenid: 'o-g', ownerKey: 'o-g', direction: 'in', spec: SP, pieces: 10, weight: 25.97, batch: 'KC-1', date: '2026-09-18' });
    for (let i = 0; i < 500 - kOrd; i++) S.diff_cases.push({ _id: 'cs-pad-' + i, bizType: 'custstock', bizId: 'J-pad', kind: '其他', status: 'open', companyKey: A, customerOpenid: 'o-g', freeze: null });
    r = await call('o-g', { action: 'custStockList' });
    const b = r.ok && r.data.balance && r.data.balance[SP];
    ok(kOrd >= 1 && b && b.held !== true && b.avail === 25.97 && CUST.hasEnough(r.data.balance, [{ spec: SP, weight: 5, pieces: 2 }]), '★ U5-4e 同公司开着 ' + kOrd + ' 件出库单转人工、客户存货件 ' + (500 - kOrd) + ' 件：可用照算、放行照过（' + JSON.stringify(b) + '）');
    S.customer_stock_ledger.length = lg0; S.diff_cases.length = dc0; }

  // ── 五、处置：只两种、依据必填、线下要凭据；处置即结案、reviewDiff 已删（反证 4；2026-10-04 C21 删复核）
  const RES = (k, x) => Object.assign({ action: 'resolveDiff', reqId: RID('d432-res-' + k), id: id1 }, x);
  r = await call('o-k', RES('bad', { result: '退库', reason: '现场说好' }));
  ok(!r.ok && r.msg === '选一种处置', 'U5-5 处置选「退库」：拒（' + say(r) + '）');
  r = await call('o-k', RES('nowhy', { result: '维持暂停', reason: '' }));
  ok(!r.ok && r.msg === '写一句依据', 'U5-5b 不写依据：拒');
  r = await call('o-k', RES('noproof', { result: '已线下处理', reason: '线下改了' }));
  ok(!r.ok && r.msg === '附一张照片或写线下单号', 'U5-5c 线下处理不带凭据：拒');
  r = await call('o-g', RES('guest', { result: '维持暂停', reason: '我说的' }));
  ok(!r.ok && man()[0].status === 'open', 'U5-5d 客户不能处置');
  r = await call('o-s', RES('sales', { result: '维持暂停', reason: '我说的' }));
  ok(!r.ok && man()[0].status === 'open', 'U5-5e 业务经理不能处置（' + say(r) + '）');
  r = await call('o-k', RES('ok', { result: '已线下处理', reason: '线下改了', refNo: 'XX-001' }));
  // 2026-10-04 C21：删差异复核——处置即结案（原断言「进待复核」改成 closed、写 closedAt / closedBy）
  ok(r.ok && man()[0].status === 'closed' && !!man()[0].closedAt && man()[0].closedByOpenid === 'o-k', '★ U5-5f 已线下处理带单号：处置即结案（' + say(r) + '）');
  // 2026-10-04 C21：reviewDiff 已删——处置人调复核回未知操作、状态不变（原断言「处置人自己复核：拒」）
  r = await call('o-k', { action: 'reviewDiff', reqId: RID('d432-rv-self'), id: id1, pass: true });
  ok(!r.ok && /未知操作/.test(r.msg || '') && man()[0].status === 'closed', '★ U5-5g 处置人调 reviewDiff：未知操作，状态不变（' + say(r) + '）');
  // 2026-10-04 C21：待办「出库单转人工等复核」那行删了；结案的件也不再算进「等处置」（原断言「运维待办出库单转人工等复核」）
  { const ta = await todo('o-a'), nOpen = man().filter(d => d.status === 'open').length, tp = ta.filter(x => x.label === '出库单转人工等处置');
    ok(!ta.some(x => x.label === '出库单转人工等复核') && (nOpen ? tp.length === 1 && tp[0].n === nOpen : !tp.length), 'U5-5h 运维待办没有「出库单转人工等复核」，「等处置」只算开着的（' + nOpen + ' 件）'); }
  // 2026-10-04 C21：运维调复核同样未知操作；运维再处置拒「这件已关闭」（原断言「运维复核：关闭」）
  r = await call('o-a', { action: 'reviewDiff', reqId: RID('d432-rv-a'), id: id1, pass: true });
  const r5i = await call('o-a', RES('again', { result: '维持暂停', reason: '再处置一次' }));
  ok(!r.ok && /未知操作/.test(r.msg || '') && !r5i.ok && r5i.msg === '这件已关闭' && man()[0].status === 'closed' && man()[0].result === '已线下处理', 'U5-5i 运维调 reviewDiff：未知操作；再处置：拒（' + say(r5i) + '），仍 closed');

  // ── 六、结案不解禁（反证 3、7）
  ok(facts() === f0, '★ U5-6 结案后：出库单、计划、台账一字不动（不解禁、不改原单、不补账、不清照片）');

  // ── 七、客户看（反证 5）：计划详情里有件、按车号认，不带内部单号、依据、人名
  r = await call('o-g', { action: 'qPlanDoc', id: 'P1' });
  const gp = (r.data && r.data.plan) || {};
  const gv = JSON.stringify(gp.diffs || []);
  const g1 = (gp.diffs || []).filter(x => x.code === code1)[0] || {};
  ok(r.ok && (gp.diffs || []).length === man().length && g1.bizCode === TR1 && g1.status === 'closed' && !/SJTH|线下改了|XX-001|人k|人a|resultNote|proof|resolvedBy|handler|openid/i.test(gv), '★ U5-7 客户计划详情：看得到件、按车号认，不带内部单号 / 依据 / 人名（' + (gv.match(/SJTH|线下改了|XX-001|人k|人a|resultNote|proof|resolvedBy|handler|openid/i) || ['干净'])[0] + ' ' + gv.slice(0, 80) + '）');
  ok(JSON.stringify(gp.mo) === JSON.stringify([{ i: 0, t: TR1 }, { i: 1, t: TR2 }]), 'U5-7b 能报的只列没作废的（' + JSON.stringify(gp.mo) + '）');
  r = await call('o-g', { action: 'qDiffCase', id: id1 });
  ok(r.ok && !/SJTH|线下改了|XX-001|人k|人a|handler|openid/i.test(JSON.stringify(r.data || {})) && r.data.bizCode === TR1, 'U5-7c 客户按编号看：同样不带（' + JSON.stringify(r.data || {}).slice(0, 120) + '）');
  r = await call('o-h', { action: 'qDiffCase', id: id1 });
  ok(!r.ok, '★ U5-7d 别家客户按编号看：拒');
  r = await call('o-h', { action: 'qPlanDoc', id: 'P1' });
  ok(!r.ok || !JSON.stringify(r.data || {}).includes(code1), 'U5-7e 别家客户读计划：拿不到件');
  const s2 = man()[1]._id;
  r = await call('o-s', { action: 'qDiffCase', id: s2 });
  ok(r.ok, 'U5-7f 业务经理看本人单上的件：看得到（' + say(r) + '）');
  S.orders[1].salesOpenid = 'o-other';
  r = await call('o-s', { action: 'qDiffCase', id: s2 });
  ok(!r.ok, '★ U5-7g 单不归他了：看不到（' + say(r) + '）');
  r = await call('o-s', { action: 'qDiffCase', id: id1 });
  ok(!r.ok, 'U5-7h 别人经手单上的件：看不到');

  // ── 八、集合不在 / 写失败 / 读失败：不回成功（反证 6）
  base(); S.__missing = ['diff_cases'];
  r = await call('o-g', GOPEN('miss', 0));
  ok(!r.ok && /差异事项还没开通/.test(r.msg), '★ U5-8 差异集合不在：不回成功（' + say(r) + '）');
  S.__missing = [];
  base(); S.__addThrowOn = { diff_cases: 'database request timeout (模拟)' };
  r = await call('o-k', OPEN('throw', { id: 'O1' }));
  ok(!r.ok && !r.data && man().length === 0, '★ U5-8b 写差异超时：不回成功、没留记录（' + say(r) + '）');
  S.__addThrowOn = null;

  // ── 九、前端（真 api.js）：出库单被拦给「转人工」（客户 / 业务经理 / 库管 / 运维），闻喜库、领导不给
  const MP = path.join(__dirname, '..', 'miniprogram');
  require('./mpload');
  let reply = null, modals = [], sentEv = [];
  global.wx.cloud.callFunction = async o => { sentEv.push(o.data); return { result: reply(o) }; };
  global.wx.getRandomValues = o => { const b = new Uint8Array(o.length); for (let i = 0; i < b.length; i++) b[i] = i + 3; o.success({ randomValues: b.buffer }); };
  global.getCurrentPages = () => [];
  global.wx.showModal = o => { modals.push(o); if (o.success) o.success({ confirm: true }); };
  const API = require(path.join(MP, 'utils/api.js')), USER = require(path.join(MP, 'utils/user.js'));
  const asRole = async role => { reply = () => ({ ok: true, data: { user: { _openid: 'o-x', role: role, status: 'active', name: '人x' } } }); await USER.fetchMe(true); };
  const MERR = () => Object.assign(new Error('这张单暂停办理，请联系库管'), { manual: true, act: '其他', manualId: 'O1', manualBiz: 'order' });
  const tick = () => new Promise(r => setTimeout(r, 20));
  for (const role of ['sales', 'keeper', 'admin']) {
    await asRole(role);
    reply = o => o.data.action === 'openManual' ? { ok: true, data: { id: 'dc1', code: 'CY-1', again: false } } : { ok: false, msg: '?' };
    modals = []; sentEv = []; API.alert('没办成', MERR()); await tick();
    const ev = sentEv.filter(x => x.action === 'openManual')[0] || {};
    ok(modals[0] && modals[0].confirmText === '转人工' && modals[1] && /CY-1/.test(modals[1].content) && ev.biz === 'order', (role === 'sales' ? '★ ' : '') + 'U5-9 ' + role + ' 出库单被拦：给「转人工」、带 biz=order（' + JSON.stringify(modals.map(m => m.title)) + '）');
  }
  for (const role of ['wenxi', 'boss', 'guest']) {
    await asRole(role);
    modals = []; API.alert('没办成', MERR()); await tick();
    ok(modals.length === 1 && modals[0].confirmText !== '转人工', 'U5-9b ' + role + ' 被拦：只原话');
  }

  // ── 十、页面：客户在计划详情报出库单（带 plan + 第几张，不带出库单 id）；列表小签；出库单详情「更多」
  const { mkPage } = require('./mpload');
  let om = [];
  const pgp = mkPage('pages/detail/index.js', { me: { role: 'guest', _openid: 'o-g', status: 'active' }, alert() {}, modal() {}, call: async () => ({}),
    openManual: (id, act, ext) => { om.push({ id: id, act: act, ext: ext }); return Promise.resolve(null); } });
  pgp.setData({ planId: 'P1', csBusy: false, plan: { mo: [{ i: 1, t: TR2 }] } });
  pgp.planManual(); await tick();
  ok(om.length === 1 && om[0].id === '' && om[0].act === '其他' && om[0].ext && om[0].ext.biz === 'order' && om[0].ext.plan === 'P1' && om[0].ext.i === 1, '★ U5-10 计划详情单车：直接报，带 biz=order、plan、i（' + JSON.stringify(om) + '）');
  om = []; let sheet = null; global.wx.showActionSheet = o => { sheet = o; o.success({ tapIndex: 1 }); };
  pgp.setData({ plan: { mo: [{ i: 0, t: TR1 }, { i: 2, t: TR2 }] } });
  pgp.planManual(); await tick();
  ok(sheet && sheet.itemList.join() === [TR1, TR2].join() && om.length === 1 && om[0].ext.i === 2, 'U5-10b 多车先选车，按选中的那张报');
  om = []; pgp.setData({ plan: { mo: [] } }); pgp.planManual(); await tick();
  ok(om.length === 0, 'U5-10c 计划下没出库单：不报');
  const lsrc = require('fs').readFileSync(path.join(MP, 'pages/list/index.js'), 'utf8');
  ok(/dDiff: !!\(o\.st && \(o\.st\.flags \|\| \[\]\)\.indexOf\('差异待处置'\) >= 0\)/.test(lsrc) && /wx:if="\{\{sheet\.diff\}\}"[\s\S]{0,240}差异待处置/.test(require('fs').readFileSync(path.join(MP, 'pages/list/index.wxml'), 'utf8')) && /diff: row\.dDiff === true/.test(lsrc), 'U5-10d 差异待处置按状态行 flags 出（2026-10-10 Pa 路 P004：行内小签撤，挪到行详情半屏）');
  const dsrc = require('fs').readFileSync(path.join(MP, 'pages/detail/index.js'), 'utf8');
  ok(/canManual: !d\.voided && \(d\.mode === 'out' \|\| d\.mode === 'direct'\) && \(sr === 'keeper' \|\| sr === 'admin' \|\| \(sr === 'sales' && hands\)\)/.test(dsrc) && /if \(d\.canManual\) list\.push\(\{ key: 'manual'/.test(dsrc), 'U5-10e 出库单「更多」转人工：库管、运维、本人经手的业务经理，作废单不给');

  ok.end('d432');
})().catch(e => { console.error(e); process.exit(1); });
