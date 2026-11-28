// d787 · 2026-10-05 wr1（本版五优先·直达）：改单申请（request）、人员注册审批（user）直达那一件，返回恢复
// 真服务端（h83 的 api.main）＋真页面（mpload）＋navsim 最终栈断言；不看「调没调过」，看落在哪一页、亮的是哪一条、栈是什么。
// 四个来源分节：一、待办卡（「我的」goTodo）；二、服务通知落页 approve?bizType=request&bizId=；三、详情 ?req=；四、启动页意图（登录后重进）
// 每节按六类反例：直达对象正确｜返回恢复｜无权和不存在同一句｜已被别人办完（显示最新结果、旧按钮不能提交）｜栈满走 go.js 降级｜登录后重进
// 名字一律 FAKE_，不造手机号。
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
const setRole = r => globalThis.wx.setStorageSync('user_role', r);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const show = () => '[' + sim.routes().join(', ') + '] ← ' + (sim.fns().join(' → ') || '没跳');
const topUrl = () => { const p = sim.stack[sim.stack.length - 1]; return p ? p.url : ''; };
const qOf = u => { const q = {}; String(u).split('?')[1] && String(u).split('?')[1].split('&').forEach(kv => { const [k, v] = kv.split('='); q[k] = decodeURIComponent(v || ''); }); return q; };
const later = ms => new Promise(r => setTimeout(r, ms || 20));
const flush = async () => { for (let i = 0; i < 6; i++) { await sim.settle(); await later(15); } };
const MINE = '/pages/mine/index', APV = '/pages/approve/index', DET = '/pages/detail/index';
function bridge(who) {
  return (a, d) => call(who, Object.assign({ action: a, _fv: 2 }, d)).then(r => r.ok ? r.data : Promise.reject(Object.assign(new Error(r.msg || '操作失败'), { code: r.code })));
}
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const REQ = (id, type, st) => ({ _id: id, kind: 'order', type: type, orderId: 'O1', orderCode: 'FAKE-CK-787', orgUnit: '公司领导', status: st || 'pending', rev: 1,
  _openid: 'o-k', signers: [{ openid: 'o-bt', name: 'FAKE_人bt' }], applicant: 'FAKE_人k', reason: 'FAKE_原因', changes: {}, createTime: new Date('2026-10-05T01:00:00Z') });
function seed(o) {
  H.seed();
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('bx', 'boss', { orgUnit: '集采分公司' }), U('k', 'keeper', { orgUnit: '公司领导' })];
  if (o.user) S.users.push(U('p1', 'sales', { status: 'pending', orgUnit: '公司领导', applyTime: new Date('2026-10-05T01:00:00Z') }));
  S.orders = [{ _id: 'O1', code: 'FAKE-CK-787', mode: 'out', status: 'normal', orgUnit: '公司领导', rev: 1, rows: [], trucks: [] }];
  S.requests = (o.reqs || []).map(x => REQ.apply(null, x));
  S.plans = []; S.reqVerify = [];
  toasts.length = 0; globalThis.wx._store = {};
}
// utils/user.js 的 fetchMe 直接走 wx.cloud.callFunction（不经页面 call）：按当前这位转给真服务端
let CUR = 'o-bt';
globalThis.wx.cloud.callFunction = async o => ({ result: await call(CUR, Object.assign({}, o && o.data)) });
const pageOpts = (role, who) => (CUR = who, { me: S.users.filter(u => u._openid === who)[0], call: bridge(who), alert() {}, modal() { return Promise.resolve({ confirm: false }); } });
// 审批页按真生命周期：onLoad(query) → onShow → 等取数、定位、350ms 定时
async function openApprove(role, who, query) {
  setRole(role);
  const p = mkPage('pages/approve/index.js', pageOpts(role, who));
  p.selectComponent = () => null;
  p.onLoad(query || {}); p.onShow(); await flush(); await later(420); await flush();
  return p;
}
// 与 approve/index.wxml 同一判法（wyi-a 0086 起 reqs 卡：有 focusId 按 _id，否则按单号；注册人、已处理按 focusId）
const litReqs = p => (p.data.reqs || []).filter(r => p.data.focusId ? p.data.focusId === r._id : (p.data.focusCode && p.data.focusCode === r.code)).map(r => r._id);
const litUsers = p => (p.data.users || []).filter(u => p.data.focusId && p.data.focusId === u._id).map(u => u._id);
const litHist = p => (p.data.history || []).filter(h => p.data.focusId && p.data.focusId === h._id).map(h => h._id);
const NOPE = '无权限或不存在';
const todo = async who => { const r = await call(who, { action: 'qTodo', _fv: 2 }); return (r.data && r.data.mine) || []; };
const tapTodo = (role, who, card) => { setRole(role); const pg = mkPage('pages/mine/index.js', pageOpts(role, who)); pg.goTodo({ currentTarget: { dataset: card } }); return pg; };

(async () => {
  console.log('\n【d787】改单申请、人员注册审批：直达那一件、返回恢复（四个来源 × 六类反例）');

  // ── 一、待办卡
  console.log('\n一、待办卡（「我的」goTodo → 审批页）');
  seed({ reqs: [['q1', 'edit', 'approved'], ['q2', 'void']] });
  let card = (await todo('o-bt')).filter(c => c.go === 'approve' && /改单申请/.test(c.label))[0] || {};
  ok(card.n === 1 && same((card.items || []).map(x => x.code), ['req:q2']), '★ 787-1a 服务端待办卡带上那一条申请的件号 req:q2（实得 ' + JSON.stringify((card.items || []).map(x => x.code)) + '）');
  sim.set([MINE]); tapTodo('boss', 'o-bt', card); await flush();
  let ap = await openApprove('boss', 'o-bt', qOf(topUrl()));
  ok(same(sim.routes(), [MINE, APV]) && same(litReqs(ap), ['q2']), '★ 787-1b 直达：栈 [我的, 审批]，亮的是 q2 ' + show() + ' 亮：' + litReqs(ap));
  // 返回恢复：审批页 → 详情（openAfterFocus 只给通知；待办卡这里手点详情）→ 返回，同一实例、q2 还亮着
  const uidA = sim.stack[1].uid;
  globalThis.wx.navigateTo({ url: DET + '?id=O1&from=approve' }); await flush();
  globalThis.wx.navigateBack({}); ap.onShow(); await flush();
  ok(same(sim.routes(), [MINE, APV]) && sim.stack[1].uid === uidA && same(litReqs(ap), ['q2']), '787-1c 返回恢复：回同一实例、q2 仍亮（onShow 重载不清高亮）');
  // 栈满：我的 + 9 层 → goTodo navigateTo 失败 → go.js 降级 redirectTo，落审批页仍直达 q2
  sim.set([MINE].concat(Array.from({ length: 9 }, (_, i) => '/pages/list/index?x=' + i)));
  tapTodo('boss', 'o-bt', card); await flush();
  ap = await openApprove('boss', 'o-bt', qOf(topUrl()));
  ok(sim.stack.length === 10 && sim.routes()[9] === APV && sim.log.map(r => r.fn + (r.ok ? '' : '✗')).join() === 'navigateTo✗,redirectTo' && same(litReqs(ap), ['q2']), '★ 787-1d 栈满：navigateTo 失败 → redirectTo 审批页，亮 q2 ' + sim.fns().join(' → '));
  // 人员注册卡
  seed({ user: true });
  card = (await todo('o-bt')).filter(c => c.go === 'approve' && /注册/.test(c.label))[0] || {};
  ok(card.n === 1 && same((card.items || []).map(x => x.code), ['user:u-p1']), '★ 787-1e 注册待办卡带上那一位的件号 user:u-p1（实得 ' + JSON.stringify((card.items || []).map(x => x.code)) + '）');
  sim.set([MINE]); tapTodo('boss', 'o-bt', card); await flush();
  ap = await openApprove('boss', 'o-bt', qOf(topUrl()));
  ok(same(sim.routes(), [MINE, APV]) && same(litUsers(ap), ['u-p1']), '★ 787-1f 直达：注册那一位亮着 ' + show());
  // 已被别人办完：点卡后到落页之间那一位已被通过 → 不静默落列表顶部，说已办理
  sim.set([MINE]); tapTodo('boss', 'o-bt', card); await flush();
  S.users.filter(u => u._id === 'u-p1')[0].status = 'active';
  toasts.length = 0;
  ap = await openApprove('boss', 'o-bt', qOf(topUrl()));
  // 2026-10-05 隔离审查（低）收窄后：resolveBiz user 只认待审名单范围，已通过的与不存在同一句（不再说「已办理」，免得拿 _id 探测）
  ok(!litUsers(ap).length && same(toasts, [NOPE]), '★ 787-1g 注册人已被别人通过：不静默落顶部，与不存在同一句「' + NOPE + '」（实得 ' + JSON.stringify(toasts) + '）');
  // 无权 / 不存在同一句：跨单位分公司领导拿到 user:u-p1 钥匙；不存在的 user:u-none
  seed({ user: true });
  const say1 = async (who, code) => { toasts.length = 0; sim.set([MINE]); globalThis.wx.setStorageSync('todoLocate', { go: 'approve', codes: [code], n: 1 }); globalThis.wx.navigateTo({ url: APV }); await flush(); const p = await openApprove('boss', who, {}); return { t: toasts.slice(), lit: litUsers(p).concat(litReqs(p)) }; };
  const ux = await say1('o-bx', 'user:u-p1'), un = await say1('o-bt', 'user:u-none');
  ok(same(ux.t, [NOPE]) && same(un.t, [NOPE]) && !ux.lit.length && !un.lit.length, '★ 787-1h 注册人：跨单位分公司领导与不存在同一句「' + NOPE + '」（' + JSON.stringify(ux.t) + ' / ' + JSON.stringify(un.t) + '）');

  // ── 二、服务通知落页
  console.log('\n二、服务通知（approve?locate=单号&bizType=request&bizId=）');
  seed({ reqs: [['q1', 'edit'], ['q2', 'void']] });
  const NQ = { locate: 'FAKE-CK-787', bizType: 'request', bizId: 'q2' };
  sim.set([APV + '?locate=FAKE-CK-787&bizType=request&bizId=q2']);
  ap = await openApprove('boss', 'o-bt', NQ);
  ok(same(litReqs(ap), ['q2']), '★ 787-2a 同一张单挂两条申请（q1 修改、q2 作废），只亮通知说的那条 q2（实亮 ' + JSON.stringify(litReqs(ap)) + '）');
  ok(same(sim.routes(), [APV, DET]) && qOf(topUrl()).id === 'O1', '787-2b 高亮后进它挂的那张单详情 ' + show());
  globalThis.wx.navigateBack({}); ap.onShow(); await flush();
  ok(same(sim.routes(), [APV]) && same(litReqs(ap), ['q2']), '★ 787-2c 返回恢复：回审批页、q2 仍亮（回程钥匙是 req:q2 不是单号）');
  // 无权 / 不存在同一句
  const say2 = async (who, id) => { toasts.length = 0; sim.set([APV]); const p = await openApprove('boss', who, { locate: 'FAKE-CK-787', bizType: 'request', bizId: id }); return { t: toasts.slice(), lit: litReqs(p), st: sim.routes() }; };
  const nx = await say2('o-bx', 'q2'), nn = await say2('o-bt', 'q-none');
  ok(same(nx.t, [NOPE]) && same(nn.t, [NOPE]) && !nx.lit.length && !nn.lit.length && same(nx.st, [APV]) && same(nn.st, [APV]), '★ 787-2d 跨单位分公司领导与不存在的申请同一句「' + NOPE + '」、不进详情（' + JSON.stringify(nx.t) + ' / ' + JSON.stringify(nn.t) + '）');
  // 已被别人办完：q2 已由另一位领导批准 → 切「已处理」亮 q2，没有批准 / 驳回；服务端再批被拒
  const q2 = S.requests.filter(x => x._id === 'q2')[0];
  Object.assign(q2, { status: 'approved', reviewBy: 'FAKE_人a', reviewTime: new Date('2026-10-05T02:00:00Z') });
  toasts.length = 0; sim.set([APV]);
  ap = await openApprove('boss', 'o-bt', NQ);
  ok(ap.data.tab === 'done' && same(litHist(ap), ['q2']) && !litReqs(ap).length && toasts.indexOf('这条申请已不在待审批') >= 0 && same(sim.routes(), [APV]), '★ 787-2e 已被别人批完：切「已处理」亮 q2、说「这条申请已不在待审批」、不进详情（tab=' + ap.data.tab + ' 亮 ' + JSON.stringify(litHist(ap)) + ' ' + JSON.stringify(toasts) + '）');
  const wx = fs.readFileSync(path.join(MP, 'pages/approve/index.wxml'), 'utf8');
  const hb = wx.slice(wx.indexOf('wx:for="{{history}}"'), wx.indexOf('</view>', wx.indexOf('wx:for="{{history}}"') + 400) + 400);
  ok(!/passReq|rejectReq|bindtap="(pass|reject)/.test(hb), '787-2f 「已处理」卡上没有批准 / 驳回按钮（wxml 原文）');
  const before = JSON.stringify(q2);
  const rr = await call('o-bt', { action: 'reviewRequest', id: 'q2', pass: false, note: 'FAKE', reqId: 'rq787gFAKE00000001', _fv: 2 });
  const q1r = await call('o-bt', { action: 'reviewRequest', id: 'q1', pass: false, note: 'FAKE', reqId: 'rq787gFAKE00000002', _fv: 2 });
  ok(!rr.ok && JSON.stringify(q2) === before && q1r.ok, '★ 787-2g 旧按钮提交被服务端拒、q2 一字不动（拒：「' + rr.msg + '」；同样调用对还在待办的 q1 能过：' + (q1r.ok ? 'ok' : q1r.msg) + '）');
  // 栈满：通知落页后进详情，栈满走 redirectTo
  seed({ reqs: [['q2', 'void']] });
  sim.set(Array.from({ length: 9 }, (_, i) => '/pages/list/index?x=' + i).concat([APV]));
  ap = await openApprove('boss', 'o-bt', NQ);
  ok(sim.stack.length === 10 && sim.routes()[9] === DET && /navigateTo✗,redirectTo$/.test(sim.log.map(r => r.fn + (r.ok ? '' : '✗')).join()) && same(litReqs(ap), ['q2']), '787-2h 栈满：亮 q2 后进详情 navigateTo 失败 → redirectTo ' + sim.fns().join(' → '));

  // ── 三、详情 ?req=
  console.log('\n三、详情 ?req=（能看只落父页、不展开）');
  seed({ reqs: [['q1', 'edit'], ['q2', 'void']] });
  setRole('boss'); sim.set([MINE, DET + '?req=q2']);
  let dt = mkPage('pages/detail/index.js', pageOpts('boss', 'o-bt'));
  dt.onLoad({ req: 'q2' }); dt.onShow(); await flush();
  ok(same(sim.routes(), [MINE, APV]), '★ 787-3a 领导：落父页审批页、栈 [我的, 审批]（不是第一个页签）' + show());
  ap = await openApprove('boss', 'o-bt', qOf(topUrl()));
  ok(same(litReqs(ap), ['q2']), '★ 787-3b 落页亮的是 q2（同单 q1 不亮；实亮 ' + JSON.stringify(litReqs(ap)) + '）');
  setRole('admin'); sim.set([MINE, DET + '?req=q2']);
  dt = mkPage('pages/detail/index.js', pageOpts('admin', 'o-a'));
  dt.onLoad({ req: 'q2' }); dt.onShow(); await flush();
  ok(same(sim.routes(), [MINE, APV]), '787-3c 运维同样落审批页 ' + show());
  setRole('boss'); sim.set([MINE, DET + '?req=q2']);
  dt = mkPage('pages/detail/index.js', pageOpts('boss', 'o-bx'));
  dt.onLoad({ req: 'q2' }); dt.onShow(); await flush();
  const dx = dt.data.denied;
  sim.set([MINE, DET + '?req=q-none']);
  dt = mkPage('pages/detail/index.js', pageOpts('boss', 'o-bt'));
  dt.onLoad({ req: 'q-none' }); dt.onShow(); await flush();
  ok(dx === true && dt.data.denied === true && same(sim.routes(), [MINE, DET]), '787-3d 跨单位与不存在：同一无权块、不跳走');
  // 栈满（第 4 步 redirectTo 本来就不加层）
  setRole('boss'); sim.set([MINE].concat(Array.from({ length: 8 }, (_, i) => '/pages/list/index?x=' + i)).concat([DET + '?req=q2']));
  dt = mkPage('pages/detail/index.js', pageOpts('boss', 'o-bt'));
  dt.onLoad({ req: 'q2' }); dt.onShow(); await flush();
  ok(sim.stack.length === 10 && sim.routes()[9] === APV && sim.log.map(r => r.fn + (r.ok ? '' : '✗')).join() === 'redirectTo', '787-3e 栈满：redirectTo 替掉详情、落审批页 ' + sim.fns().join(' → '));

  // ── 四、启动页意图（登录后重进）
  console.log('\n四、启动页意图（冷启动 / 登录后重进）');
  seed({ reqs: [['q1', 'edit'], ['q2', 'void']] });
  setRole('boss'); sim.set(['/pages/welcome/index']);
  const wl = mkPage('pages/welcome/index.js', pageOpts('boss', 'o-bt'));
  const KEY = (fs.readFileSync(path.join(MP, 'utils/intent.js'), 'utf8').match(/const KEY = '([^']+)'/) || [])[1];
  globalThis.wx.setStorageSync(KEY, [{ intentId: 'itFAKE', bizType: 'request', bizId: 'q2', from: 'notice', at: Date.now() }]);
  ok(wl.routeIntent('boss') === true, '787-4a 启动页认出意图');
  await flush();
  ok(same(sim.routes(), [MINE, APV]), '★ 787-4b 重进落 [我的, 审批] ' + show());
  ap = await openApprove('boss', 'o-bt', qOf(topUrl()));
  ok(same(litReqs(ap), ['q2']), '★ 787-4c 重进后亮的仍是 q2（实亮 ' + JSON.stringify(litReqs(ap)) + '）');

  // ── 五、中央路由 route.js（wyi-a 0086 通知那一路 + 本件 request 分支 / 出错反馈）
  console.log('\n五、中央路由：通知压栈与 backToParent 两条路不冲突；已接入类型出错明说、未知类型回首页（兼容）');
  const NOTI = '/pages/notices/index';
  const RT = require(path.join(MP, 'utils/route.js'));
  const lands = [];
  for (const how of ['route', 'request']) {
    seed({ reqs: [['q1', 'edit'], ['q2', 'void']] }); setRole('boss'); CUR = 'o-bt'; await later(900);
    sim.set([MINE, NOTI]);
    // route：wyi-a 通知页对没挂单的申请落钥匙后按 { route: 审批页 } 压栈；request：本件 route.js request 分支（resolveBiz → 落钥匙 → 按已知父页压栈）
    if (how === 'route') require(path.join(MP, 'utils/todolocate.js')).dropLocate('approve', [{ code: 'q2' }], 1);
    const r = await RT.open(how === 'route' ? { route: APV, from: 'notice' } : { bizType: 'request', bizId: 'q2', from: 'notice' }); await flush();
    const rs = sim.routes().slice(), lg = sim.fns().join(' → ');
    ap = await openApprove('boss', 'o-bt', qOf(topUrl()));
    lands.push({ how: how, routes: rs, lit: litReqs(ap), ok: r && r.ok });
    ok(same(rs, [MINE, NOTI, APV]) && same(litReqs(ap), ['q2']), '★ 787-6' + (how === 'route' ? 'a' : 'b') + ' 领导 ' + (how === 'route' ? '通知压栈 {route}' : 'route.open request 分支') + '：栈 [我的, 通知, 审批]、亮 q2（' + lg + '；实亮 ' + JSON.stringify(litReqs(ap)) + '）');
  }
  ok(same(lands[0].routes, lands[1].routes) && same(lands[0].lit, lands[1].lit), '787-6c 两条路落同一页、亮同一条（EXTRA_PARENT 补 boss 后不再落计划审批页签，也不和通知压栈打架）');
  await later(900); toasts.length = 0; sim.set([MINE, NOTI]);
  let rr6 = await RT.open({ bizType: 'order', bizId: '', from: 'notice' }); await flush();
  ok(rr6.ok === false && rr6.how === 'noid' && same(sim.routes(), [MINE, NOTI]) && toasts.indexOf('没能打开这一条') >= 0, '★ 787-6d 已接入类型缺号：明说「没能打开这一条」、留在原页，不静默回首页（how=' + rr6.how + ' ' + show() + '）');
  await later(900); toasts.length = 0; sim.set([MINE, NOTI]);
  const nt = globalThis.wx.navigateTo; globalThis.wx.navigateTo = () => { throw new Error('FAKE_nav'); };
  const ce = console.error; console.error = () => {};
  rr6 = await RT.open({ bizType: 'plan', bizId: 'P1', from: 'notice' }); await flush();
  globalThis.wx.navigateTo = nt; console.error = ce;
  ok(rr6.ok === false && rr6.how === 'error' && same(sim.routes(), [MINE, NOTI]) && toasts.indexOf('没能打开这一条') >= 0, '★ 787-6e 已接入类型跳转抛错：明说「没能打开这一条」、留在原页，不静默回首页（how=' + rr6.how + ' ' + show() + '）');
  await later(900); toasts.length = 0; sim.set([MINE, NOTI]);
  rr6 = await RT.open({ bizType: 'FAKE_unknown', bizId: 'x1', from: 'notice' }); await flush();
  ok(rr6.how === 'home' && sim.routes().length === 1 && sim.routes()[0] !== NOTI, '787-6f 兼容：未知类型照旧回本岗首页（未改，单列）' + show());

  // ── 六、目标页已在栈里（审核 10-05 定）：栈顶就地重定位、栈下退回那一层、都没有才压栈——栈深和已有实例都不变
  console.log('\n六、审批页已在栈里：不重复压栈');
  // navsim 的栈项只是 {route,url,uid}：把真页面实例的 relocate / data 挂上去，等同 getCurrentPages() 拿到的那个实例
  const mount = (i, pg) => { const e = sim.stack[i]; e.relocate = () => pg.relocate(); Object.defineProperty(e, 'data', { get: () => pg.data, configurable: true }); return e.uid; };
  const uids = () => sim.stack.map(e => e.uid);
  // 7a 栈顶：[我的, 审批] 上 route.open request → 不导航，当前实例亮 q2
  seed({ reqs: [['q1', 'edit'], ['q2', 'void']] }); await later(900);
  sim.set([MINE, APV]); ap = await openApprove('boss', 'o-bt', {}); mount(1, ap);
  let u0 = uids(); sim.log.length = 0;
  let r7 = await RT.open({ bizType: 'request', bizId: 'q2', from: 'notice' }); await flush(); await later(420); await flush();
  ok(same(uids(), u0) && sim.stack.length === 2 && !sim.log.length && same(litReqs(ap), ['q2']) && r7.how === 'here', '★ 787-7a 审批页在栈顶：不导航（栈深 ' + sim.stack.length + '、实例不变），当前实例亮 q2（how=' + r7.how + ' ' + show() + ' 亮 ' + JSON.stringify(litReqs(ap)) + '）');
  // 7b 栈下：[我的, 审批, 通知] → 退回审批那一层，亮 q2；审批、我的仍是原实例
  seed({ reqs: [['q1', 'edit'], ['q2', 'void']] }); await later(900);
  sim.set([MINE, APV, NOTI]); ap = await openApprove('boss', 'o-bt', {}); mount(1, ap);
  u0 = uids(); sim.log.length = 0;
  r7 = await RT.open({ bizType: 'request', bizId: 'q2', from: 'notice' }); await flush(); ap.onShow(); await flush(); await later(420); await flush();
  ok(same(sim.routes(), [MINE, APV]) && same(uids(), u0.slice(0, 2)) && same(sim.fns(), ['navigateBack']) && same(litReqs(ap), ['q2']) && r7.how === 'back', '★ 787-7b 审批页在栈下：navigateBack 退回那一层（不再压一层），原实例亮 q2（how=' + r7.how + ' ' + show() + '）');
  // 7c 都没有：[我的, 通知] → 才压栈，下面两层实例不变
  // 终版合并 10-05：seed 清本机存储后岗位默认回 keeper；V1-4 第 2 件（ws e37bb64）起钥匙记落下时的岗位视角、换身份作废，
  //   这里先把当前身份设成领导（在通知页点的就是领导本人），钥匙才不会被当成别的身份落的
  seed({ reqs: [['q1', 'edit'], ['q2', 'void']] }); setRole('boss'); await later(900);
  sim.set([MINE, NOTI]); u0 = uids(); sim.log.length = 0;
  r7 = await RT.open({ bizType: 'request', bizId: 'q2', from: 'notice' }); await flush();
  ap = await openApprove('boss', 'o-bt', qOf(topUrl()));
  ok(same(sim.routes(), [MINE, NOTI, APV]) && same(uids().slice(0, 2), u0) && same(litReqs(ap), ['q2']), '★ 787-7c 栈里没有审批页：才压栈 [我的, 通知, 审批]，下面两层实例不变，亮 q2 ' + show());
  // 7d 注册人（待办卡）同一规则：审批页在栈下 → 退回那一层，亮那一位
  seed({ user: true }); setRole('admin');
  card = (await todo('o-a')).filter(c => c.go === 'approve' && (c.items || []).some(x => /^user:/.test(x.code)))[0] || {};
  sim.set([APV, MINE]); ap = await openApprove('admin', 'o-a', {}); mount(0, ap);
  u0 = uids(); sim.log.length = 0;
  tapTodo('admin', 'o-a', card); await flush(); ap.onShow(); await flush(); await later(420); await flush();
  ok(same(sim.routes(), [APV]) && same(uids(), u0.slice(0, 1)) && same(sim.fns(), ['navigateBack']) && same(litUsers(ap), ['u-p1']), '★ 787-7d 注册待办、审批页在栈下：退回那一层、原实例亮 u-p1 ' + show() + ' 亮 ' + JSON.stringify(litUsers(ap)));
  // 7e 注册人：审批页在栈顶 → 不导航，就地亮
  seed({ user: true }); setRole('admin');
  sim.set([MINE, APV]); ap = await openApprove('admin', 'o-a', {}); mount(1, ap);
  u0 = uids(); sim.log.length = 0;
  tapTodo('admin', 'o-a', card); await flush(); await later(420); await flush();
  ok(same(uids(), u0) && !sim.log.length && same(litUsers(ap), ['u-p1']), '★ 787-7e 注册待办、审批页在栈顶：不导航、原实例亮 u-p1 ' + show() + ' 亮 ' + JSON.stringify(litUsers(ap)));

  // ── 兼容行为（只报不改）
  console.log('\n兼容');
  const tl = fs.readFileSync(path.join(MP, 'utils/todolocate.js'), 'utf8');
  ok(/if \(!codes\.length\) return;/.test(tl), '787-5 没带件号的待办卡（旧版服务端）照旧不落钥匙、落审批页顶部（兼容，不改）');

  ok.end('d787');
})().catch(e => { console.error(e); process.exit(1); });
