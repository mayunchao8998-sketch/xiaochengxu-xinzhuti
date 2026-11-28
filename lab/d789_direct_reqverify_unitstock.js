// d789 · 2026-10-05 wr1（本版五优先·直达）：结果未明核实件（reqverify）、单位寄存货（unitstock）直达那一件、返回恢复
// 甲：核实件——真服务端（h83 的 api.main）＋真页面（mpload）＋navsim 最终栈；按「角色×对象×状态」做反例，不拿路径表当权限证明
// 乙：单位寄存货——真服务端单位寄存服务（借 d660 的人工夹具与内存库，不自造回包）＋真列表 / 详情页；qUnitStockDoc 走原 scopeJob
// 兼容（只报不改）：未知类型回本岗首页（d787-6f 实跑）；单位寄存货没有待办、通知来源（只有列表点进），不造入口
// 名字一律 FAKE_ / 人工夹具，不造手机号、车牌。
const H = require('./h83_common');
const { S, call } = H;
const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload');
const sim = require('./navsim').install(globalThis.wx);
const ok = H.mkOk();
const MP = path.join(__dirname, '..', 'miniprogram');
const toasts = [];
globalThis.wx.showToast = o => { toasts.push(o && o.title); };
globalThis.wx.pageScrollTo = () => {};
globalThis.wx.setNavigationBarTitle = () => {};
globalThis.wx.stopPullDownRefresh = () => {};
const setRole = r => globalThis.wx.setStorageSync('user_role', r);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const show = () => '[' + sim.routes().join(', ') + '] ← ' + (sim.log.map(r => r.fn + (r.ok ? '' : '✗')).join(' → ') || '没跳');
const topUrl = () => { const p = sim.stack[sim.stack.length - 1]; return p ? p.url : ''; };
const qOf = u => { const q = {}; String(u).split('?')[1] && String(u).split('?')[1].split('&').forEach(kv => { const [k, v] = kv.split('='); q[k] = decodeURIComponent(v || ''); }); return q; };
const later = ms => new Promise(r => setTimeout(r, ms || 20));
const flush = async () => { for (let i = 0; i < 8; i++) { await sim.settle(); await later(15); } };
const MINE = '/pages/mine/index', RV = '/pages/reqverify/index', DET = '/pages/detail/index';
const NOPE = '无权限或不存在';
let CUR = 'o-a';
globalThis.wx.cloud.callFunction = async o => ({ result: await call(CUR, Object.assign({}, o && o.data)) });
const bridge = who => (a, d) => call(who, Object.assign({ action: a, _fv: 2 }, d)).then(r => r.ok ? r.data : Promise.reject(Object.assign(new Error(r.msg || '操作失败'), { code: r.code })));
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const pageOpts = who => (CUR = who, { me: S.users.filter(u => u._openid === who)[0], call: bridge(who), alert() {}, modal() { return Promise.resolve({ confirm: false }); } });
const T0 = Date.now() - 3600e3;
const CASE = (id, st) => ({ _id: id, status: st || 'open', action: 'FAKE_act', actName: 'FAKE_一次提交', rootReqId: 'root_' + id, openid: 'o-k', byLabel: 'FAKE_人k', summary: 'FAKE_摘要', atMs: T0, at: new Date(T0), submitAt: new Date(T0) });
const ROOT = id => ({ _id: 'root_' + id, openid: 'o-k', action: 'FAKE_act', obj: '', digest: 'x', seenRev: null, code: 'verify', at: new Date(T0), atMs: T0, dv: 2 });
function seed(cases) {
  H.seed();
  S.users = [U('a', 'admin'), U('a2', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper', { orgUnit: '公司领导' })];
  S.reqVerify = cases.map(c => CASE(c[0], c[1]));
  S.reqResults = cases.map(c => ROOT(c[0]));
  toasts.length = 0; globalThis.wx._store = {};
}
async function openRv(role, who, q) {
  setRole(role);
  const p = mkPage('pages/reqverify/index.js', pageOpts(who));
  p.onLoad(q || {}); await flush();
  return p;
}
// 亮不亮照 wxml 的判法：外包 todofocus-wrap 的条件是 focusId === item.id（下面先核 wxml 里确是这一句）
const RVX = fs.readFileSync(path.join(MP, 'pages/reqverify/index.wxml'), 'utf8');
// 终版合并：wf2 28 号页 reqverify 改成单张玻璃组（.card.grp > .it，.it:last-child 去分隔线），柔光类挂在 .it 本身而不另包一层，正则放宽可带 it 前缀
const litRv = p => /class="(?:it )?\{\{focusId === item\.id \? 'todofocus-wrap' : ''\}\}" wx:for="\{\{list\}\}"/.test(RVX) ? (p.data.list || []).filter(x => p.data.focusId && p.data.focusId === x.id).map(x => x.id) : [];
const todo = async who => { const r = await call(who, { action: 'qTodo', _fv: 2 }); return (r.data && r.data.mine) || []; };
const tapTodo = (role, who, card) => { setRole(role); const pg = mkPage('pages/mine/index.js', pageOpts(who)); pg.goTodo({ currentTarget: { dataset: card } }); return pg; };
const resolve = async (who, t, id) => (await call(who, { action: 'resolveBiz', bizType: t, bizId: id, _fv: 2 })).data || {};


(async () => {
  console.log('\n【d789】核实件、单位寄存货：直达、返回、无权同一句、已被办完、栈满、登录后重进');

  // ══ 甲、核实件 reqverify（只运维；件号 rv:<件 _id>）
  console.log('\n甲、结果未明核实件（运维待办 → 核实页）');
  seed([['rv_1']]);
  let card = (await todo('o-a')).filter(c => c.go === 'reqverify')[0] || {};
  ok(card.n === 1 && same((card.items || []).map(x => x.code), ['rv:rv_1']), '★ 789-rv-1a 服务端待办卡带上那一件的件号 rv:rv_1（实得 ' + JSON.stringify((card.items || []).map(x => x.code)) + '）');
  sim.set([MINE]); tapTodo('admin', 'o-a', card); await flush();
  const uidMine = sim.stack[0].uid;
  let rv = await openRv('admin', 'o-a', qOf(topUrl()));
  ok(same(sim.routes(), [MINE, RV]) && same(litRv(rv), ['rv_1']), '★ 789-rv-1b 直达：栈 [我的, 核实]，亮的是 rv_1 ' + show() + ' 亮：' + JSON.stringify(litRv(rv)));
  // 两件时不直达（n≠1 不亮），对照
  seed([['rv_1'], ['rv_2']]);
  card = (await todo('o-a')).filter(c => c.go === 'reqverify')[0] || {};
  sim.set([MINE]); tapTodo('admin', 'o-a', card); await flush();
  rv = await openRv('admin', 'o-a', qOf(topUrl()));
  ok(card.n === 2 && !litRv(rv).length && (rv.data.list || []).length === 2, '789-rv-1c 对照：两件时只落核实页、不挑一件亮（n=' + card.n + '）');
  // 返回恢复：核实页 → 返回 → 「我的」同一实例
  seed([['rv_1']]);
  card = (await todo('o-a')).filter(c => c.go === 'reqverify')[0] || {};
  sim.set([MINE]); const uid0 = sim.stack[0].uid; tapTodo('admin', 'o-a', card); await flush();
  rv = await openRv('admin', 'o-a', qOf(topUrl()));
  globalThis.wx.navigateBack({}); await flush();
  ok(same(sim.routes(), [MINE]) && sim.stack[0].uid === uid0, '789-rv-2 返回：回「我的」同一实例 ' + show());
  // 无权与不存在同一句：非运维（领导、库管）看 rv_1、运维看不存在的件号
  const rb = await resolve('o-bt', 'reqverify', 'rv_1'), rk = await resolve('o-k', 'reqverify', 'rv_1'), rn = await resolve('o-a', 'reqverify', 'rv_none');
  toasts.length = 0; globalThis.wx.setStorageSync('todoLocate', { go: 'reqverify', codes: ['rv:rv_none'], n: 1 });
  sim.set([MINE, RV]); rv = await openRv('admin', 'o-a', {});
  ok(!rb.ok && !rk.ok && !rn.ok && rb.reason === NOPE && rk.reason === NOPE && rn.reason === NOPE && same(toasts, [NOPE]) && !litRv(rv).length,
    '★ 789-rv-3 角色×对象：领导、库管看 rv_1 与运维看不存在的件同一句「' + rb.reason + '」/「' + rk.reason + '」/「' + rn.reason + '」；页面 toast ' + JSON.stringify(toasts));
  const qb = await call('o-bt', { action: 'qReqVerify', _fv: 2 });
  ok(!qb.ok && qb.msg === NOPE, '789-rv-3b 非运维读核实列表：同一句（原 qReqVerify 闸，未改）');
  // 已被别人办完：另一位运维已判定（件 closed）→ 不在列表 → 「这件事已办理」；旧判定按钮服务端拒、件一字不动
  seed([['rv_1'], ['rv_2']]);
  S.reqVerify[0].status = 'closed'; S.reqVerify[0].verdict = 'done'; S.reqResults[0].code = 'ok'; S.reqResults[0].done = true;
  globalThis.wx.setStorageSync('todoLocate', { go: 'reqverify', codes: ['rv:rv_1'], n: 1 });
  sim.set([MINE, RV]); rv = await openRv('admin', 'o-a', {});
  const before = JSON.stringify(S.reqVerify[0]);
  const rr = await call('o-a', { action: 'reqVerifyDecide', caseId: 'rv_1', verdict: 'void', why: 'FAKE_依据', reqId: 'rq789rv0000000001', _fv: 2 });
  ok(!litRv(rv).length && !(rv.data.list || []).some(x => x.id === 'rv_1') && same(toasts, ['这件事已办理']) && !rr.ok && JSON.stringify(S.reqVerify[0]) === before,
    '★ 789-rv-4 已被另一位运维判完：列表里没有它、不乱亮别的、说「这件事已办理」；旧判定服务端拒「' + rr.msg + '」、件一字不动（toast ' + JSON.stringify(toasts) + '）');
  // 断网：问不到 resolveBiz 说网络不通
  seed([['rv_2']]);
  globalThis.wx.setStorageSync('todoLocate', { go: 'reqverify', codes: ['rv:rv_1'], n: 1 });
  setRole('admin'); sim.set([MINE, RV]);
  const pn = mkPage('pages/reqverify/index.js', { me: S.users[0], call: (a, d) => a === 'resolveBiz' ? Promise.reject(new Error('cloud.callFunction:fail')) : bridge('o-a')(a, d), alert() {}, modal() {} });
  pn.onLoad({}); await flush();
  ok(same(toasts, ['网络不通，请重试']), '789-rv-4b 断网：说「网络不通，请重试」，不当成已办 / 无权（' + JSON.stringify(toasts) + '）');
  // 栈满：从 10 层的「我的」点待办 → navigateTo 失败 → redirectTo 核实页，仍亮 rv_1
  seed([['rv_1']]);
  card = (await todo('o-a')).filter(c => c.go === 'reqverify')[0] || {};
  sim.set(Array.from({ length: 9 }, (_, i) => '/pages/list/index?x=' + i).concat([MINE])); tapTodo('admin', 'o-a', card); await flush();
  rv = await openRv('admin', 'o-a', qOf(topUrl()));
  ok(sim.stack.length === 10 && sim.routes()[9] === RV && /navigateTo✗ → redirectTo/.test(show()) && same(litRv(rv), ['rv_1']), '★ 789-rv-5 栈满：navigateTo 失败 → redirectTo 核实页、仍亮 rv_1 ' + show());
  // 父页白名单：运维从详情退回核实件父页，落核实页（不是第一个页签）
  setRole('admin'); sim.set([MINE, DET]);
  require(path.join(MP, 'utils/go.js')).backToParent('reqverify', { parent: RV }); await flush();
  ok(same(sim.routes(), [MINE, RV]), '★ 789-rv-6 退回父页：运维落核实页（go.js EXTRA_PARENT 补登），不落第一个页签 ' + show());
  // 核实页已在栈里（审核 10-05 定）：栈下退回那一层、栈顶就地重定位、「审计没写上」分组的实例不算——栈深和实例都不变
  const mount = (i, pg) => { const e = sim.stack[i]; e.relocate = () => pg.relocate(); Object.defineProperty(e, 'data', { get: () => pg.data, configurable: true }); };
  const uids = () => sim.stack.map(e => e.uid);
  seed([['rv_1']]); card = (await todo('o-a')).filter(c => c.go === 'reqverify')[0] || {};
  sim.set([RV, MINE]); rv = await openRv('admin', 'o-a', {}); mount(0, rv);
  let u0 = uids(); sim.log.length = 0;
  tapTodo('admin', 'o-a', card); await flush();
  ok(same(sim.routes(), [RV]) && same(uids(), u0.slice(0, 1)) && /^\[[^\]]*\] ← navigateBack$/.test(show()) && same(litRv(rv), ['rv_1']), '★ 789-rv-8 核实页在栈下：navigateBack 退回那一层、原实例亮 rv_1 ' + show() + ' 亮 ' + JSON.stringify(litRv(rv)));
  seed([['rv_1']]); sim.set([MINE, RV]); rv = await openRv('admin', 'o-a', {}); mount(1, rv);
  u0 = uids(); sim.log.length = 0;
  tapTodo('admin', 'o-a', card); await flush();
  ok(same(uids(), u0) && !sim.log.length && same(litRv(rv), ['rv_1']), '★ 789-rv-9 核实页在栈顶：不导航、原实例亮 rv_1 ' + show());
  seed([['rv_1']]); sim.set([RV + '?kind=auditMiss', MINE]); const am = await openRv('admin', 'o-a', { kind: 'auditMiss' }); mount(0, am);
  u0 = uids(); sim.log.length = 0;
  tapTodo('admin', 'o-a', card); await flush();
  ok(same(sim.routes(), [RV, MINE, RV]) && same(uids().slice(0, 2), u0) && /navigateTo/.test(show()), '789-rv-9b 对照：栈下是「审计没写上」分组的核实页不算同一页，照常压栈 ' + show());
  // 登录后重进：核实件没有通知、深链来源（不进 intent），钥匙一次性——重进后要从待办卡再点
  const IT = fs.readFileSync(path.join(MP, 'utils/intent.js'), 'utf8');
  ok(!/reqverify/.test(IT), '789-rv-7 登录后重进：核实件无深链来源（intent 不认 reqverify），只能从待办卡进——列「未接入」，不造入口');

  // ══ 乙、单位寄存货 unitstock 已于问1184-02 删除（寄存货取消），原 789-us-1～7 退役，原文见 docs/问1184-03-演练退役清单-A组.md；仅留 789-us-8 反证（不得有任何待办/通知/深链来源）
  // 登录后重进 / 待办、通知来源：单位寄存货没有（intent、qTodo、notify 都不认）——列「未接入」
  const API = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  ok(!/unitstock|unit_stock/.test(IT) && !/go:\s*'unitstock'/.test(API), '789-us-8 单位寄存货没有待办卡、通知、深链来源（intent / qTodo 都不认）——登录后重进只能从「我的」入口再点，列「未接入」');

  ok.end('d789');
})().catch(e => { console.error(e); process.exit(1); });
