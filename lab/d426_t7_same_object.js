// d426 · 2026-09-27 代码：T7 第 62 条「同一对象能走通」（Codex 第十轮 §三：不许只断言调过 navigateTo 或目标页存在；审计待办误跳是反例）
// 全部按 lab/navsim.js 的最终页面栈断言，页面用真本（mpload），数据走真服务端（h83 的 api.main）。跳转失败栈就不动，演练自然变红（Codex 103 行）。
// 一、服务端每个待办 go 值 × 各岗：从「我的」点下去，最终栈顶是该去的那页、带的是那一张的单号；navigateTo 出去的按返回回原页（同一实例，筛选、滚动在）；
//     注入跳转失败 → 出「没能打开…」、栈不动（不是没反应）
// 二、审计待办（误跳的那一条）：服务端造 am_X → 运维待办 go:auditMiss → 落「审计没写上」分组、列表里有 am_X → 点已补记 → 服务端 am_X 关件、oplog 补上 → 返回「我的」同一实例、待办没了
// 三、补资料：库管退回 O1 → 业务经理待办 → 修改申请页开的是 O1 → 补不了 → 服务端 O1.salesFix=cannot → 回「我的」→ 库管待办 fixcannot → 详情开的是 O1
// 四、冷启动深链 detail?id=O1（栈深 1）→ 意图 → 启动页 → [父列表, 详情] → 详情取到的还是 O1；返回回父列表
// 五、失效落点：单作废后点旧待办 → 修改申请页出「该单据已作废」、返回回原页；已交回的再点「补不了」→ 服务端拒、页面出话、栈不动
const H = require('./h83_common');
const { S, call } = H;
const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload');
const sim = require('./navsim').install(globalThis.wx);
const ok = H.mkOk();
const MP = path.join(__dirname, '..', 'miniprogram');
const PAGES = require('./apppages.js')(JSON.parse(fs.readFileSync(path.join(MP, 'app.json'), 'utf8'))).map(p => '/' + p);   // 含分包（09-28）
const R = require('../miniprogram/utils/role.js'), SL = require('../miniprogram/utils/slot.js');
const setRole = r => globalThis.wx.setStorageSync('user_role', r);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const show = () => '[' + sim.routes().join(', ') + '] ← ' + (sim.fns().join(' → ') || '没跳');
const topUrl = () => { const p = sim.stack[sim.stack.length - 1]; return p ? p.url : ''; };
const qOf = u => { const q = {}; String(u).split('?')[1] && String(u).split('?')[1].split('&').forEach(kv => { const [k, v] = kv.split('='); q[k] = decodeURIComponent(v || ''); }); return q; };
const MINE = '/pages/mine/index', STOCK = '/pages/stock/index', PX = '/pages/planexport/index';
const later = () => new Promise(r => setTimeout(r, 20));
// 真服务端桥：按 openid 调 api.main，带新前端版本号
function bridge(who, log) {
  return (a, d) => { if (log) log.push(a); return call(who, Object.assign({ action: a, _fv: 2 }, d)).then(r => r.ok ? r.data : Promise.reject(Object.assign(new Error(r.msg || '操作失败'), { code: r.code }))); };
}
const todo = async who => { const r = await call(who, { action: 'qTodo', _fv: 2 }); return (r.data && r.data.mine) || []; };
function mine(role, who) { setRole(role); return mkPage('pages/mine/index.js', { me: { role: role, _openid: who }, call: bridge(who) }); }
const tap = (pg, card) => pg.goTodo({ currentTarget: { dataset: card } });

// 服务端待办用到的全部 go 值（同 d63 的收法，再补上按版本分流的 auditMiss、弹层的 inboundHold）
const api = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8');
const gos = new Set();
const seg = api.slice(api.indexOf('function chainPending'), api.indexOf('async function actQTrace'));
seg.replace(/',\s*'([a-z]+)'\)/g, (_, g) => { gos.add(g); return _; });
api.replace(/go:\s*'([a-zA-Z]+)'/g, (_, g) => { gos.add(g); return _; });
api.replace(/\?\s*'([a-zA-Z]+)'\s*:\s*'([a-zA-Z]+)'/g, (m, a, b) => { if (/auditMiss|reqverify/.test(m)) { gos.add(a); gos.add(b); } return m; });
gos.delete('asc'); gos.delete('desc');
// 每个 go 的逻辑落点——手写，不从 todonav 抄（抄过来等于拿被测的证明被测的）
const WANT = {
  approve: '/pages/approve/index', losspending: '/pages/losspending/index', binder: '/pages/binder/index', custstock: '/pages/list-tool/index', list: '/pages/list-tool/index',   // 问837 改落点：待办落流水改 navigateTo 二级页 list-tool（不再 switchTab 到 list 页签）
 
  plan: '/pages/plan/index?pool=1', planapprove: '/pages/planapprove/index', planexport: PX, recon: '/pages/import/index?recon=1',
  reqverify: '/pages/reqverify/index', auditMiss: '/pages/reqverify/index?kind=auditMiss', settle: '/pages/settle/index',
  salesfix: '/pages/request/index?type=edit&fix=1&id=X1', fixcannot: '/pages/detail/index?id=X1', coverplan: '/pages/detail/index?plan=X1'
};
// 2026-10-05 wfc 一（审核派「其他环节待办乱跳」，用户原话「有的点进去，跳到待审批页面。乱跳」；依据 Codex 操作逻辑路径表-20260927:8「待办卡 → 详情页」）：
// 本岗办不了的落点改去只读详情（单张 ?id=，多张去流水页）。手写这三处，不从 todonav 抄：
//   领导 planexport —— 物理槽 /pages/planexport/index 在领导这里是「待审批」（slot.js），不是导提货单；
//   plan（客户提了计划，等业务经理审核）—— 只有业务经理 / 运维能办，其他岗位去详情；
//   客户 list —— 客户的物理 /pages/list/index 是「我的计划」（slot.js guest），不是流水页。
// 原断言要求这三处落到物理槽页本身，正是这次修掉的乱跳，故按新口径改期望；落点、单号、返回同一实例、失败出话四项检查一条不少。
const VIEW_ONLY = (g, role) => (g === 'plan' && role !== 'sales' && role !== 'admin') || (g === 'planexport' && role === 'boss') || ((g === 'list' || g === 'custstock') && role === 'guest');
const wantOf = (g, role) => VIEW_ONLY(g, role) ? '/pages/detail/index?id=X1' : WANT[g];
const SHEET = { arrival: 'arrOpen', invoice: 'ivOpen', saleinvoice: 'siOpen', verify: 'vfOpen', inboundHold: 'ihOpen' };
// 同一条 url：路径 + 目标参数都在（多带 from= 这类不算错）
const hasQ = (url, want) => { const a = qOf(url), b = qOf(want); return Object.keys(b).every(k => a[k] === b[k]); };

(async () => {
  console.log('\n【d426】T7 62 同一对象能走通（按最终栈 + 真服务端断言）');

  // ── 一、每个 go × 各岗
  console.log('\n一、服务端每个待办 go 值 × 各岗（从「我的」点）');
  ok(['auditMiss', 'inboundHold', 'salesfix', 'fixcannot', 'coverplan'].every(g => gos.has(g)), '62-0 收齐服务端 go 值 ' + gos.size + ' 个（含 auditMiss / inboundHold）：' + Array.from(gos).sort().join(' '));
  const unknown = Array.from(gos).filter(g => !WANT[g] && !SHEET[g]);
  ok(!unknown.length, '62-0b 每个 go 都写了该落哪（没写的：' + unknown.join(' ') + '）');
  H.seed();
  for (const role of ['admin', 'boss', 'keeper', 'sales', 'purchase', 'guest']) {
    const pg = mine(role, 'o-x');
    const home = role === 'guest' ? SL.slotOf('/pages/customer/index', 'guest') : MINE;
    const bad = [];
    for (const g of Array.from(gos).sort()) {
      const card = { go: g, items: [{ _id: 'X1' }], n: 1 };
      sim.heal(); sim.set([home]); const u0 = sim.stack[0].uid;
      tap(pg, card); await sim.settle();
      const why = [];
      if (SHEET[g]) {
        if (!same(sim.routes(), [home]) || pg.data[SHEET[g]] !== true) why.push('弹层没当场开 ' + show());
        pg.data[SHEET[g]] = false;
      } else {
        const want = wantOf(g, role), p = want.split('?')[0];
        const tabLogical = R.tabsOf(role).some(t => t.path === p);
        const phys = (p === PX && role === 'sales') ? '/pages/pickup-tool/index' : tabLogical ? SL.slotOf(p, role) : p;
        if (sim.top() !== phys) why.push('栈顶 ' + sim.top() + ' 该是 ' + phys);
        if (PAGES.indexOf(sim.top()) < 0) why.push('栈顶不在 app.json');
        if (!R.isTabBarPage(phys) && !hasQ(topUrl(), want)) why.push('带的参数不对 ' + topUrl());
        if (sim.fns().some(f => /✗/.test(f)) || sim.modals.length) why.push('有失败 / 弹框 ' + show());
        if (g === 'list' && !VIEW_ONLY(g, role)) {
          // 问837 改落点：流水必须是二级页——栈顶 list-tool、来源页仍在栈里（栈底同一实例）、只压一层、不得再落页签页 /pages/list/index
          if (sim.top() !== '/pages/list-tool/index') why.push('list 栈顶该是二级页 list-tool ' + show());
          if (R.isTabBarPage('/pages/list-tool/index')) why.push('list-tool 不该是页签页');
          if (sim.stack.length !== 2 || sim.stack[0].uid !== u0) why.push('list 该在来源页之上只压一层、来源页还在栈里 ' + show());
          if (sim.routes().indexOf('/pages/list/index') >= 0 && sim.top() === '/pages/list/index') why.push('list 不得落成页签页 ' + show());
        }
        if (!R.isTabBarPage(phys)) {
          if (sim.stack.length !== 2) why.push('navigateTo 该压一层 ' + show());
          globalThis.wx.navigateBack({}); await sim.settle();
          if (!(sim.stack.length === 1 && sim.stack[0].uid === u0)) why.push('返回没回到原来那一页 ' + show());
        } else if (sim.stack.length !== 1) why.push('页签页该只剩一格 ' + show());
        // 注入：这一跳失败 → 出「没能打开」、栈不动
        const fn = sim.log[0] && sim.log[0].fn;
        sim.set([home]); sim.breakAll(fn); tap(pg, card); await sim.settle(); sim.heal();
        if (!(same(sim.routes(), [home]) && sim.modals.length === 1 && /^没能打开/.test(sim.modals[0].title || ''))) why.push(fn + ' 失败时没出话或栈变了 ' + show() + ' 弹框 ' + sim.modals.length);
      }
      if (why.length) bad.push(g + '：' + why.join('；'));
    }
    ok(!bad.length, '★ 62-1 ' + role.padEnd(8) + gos.size + ' 个 go：落点、单号、返回同一实例、失败出话' + (bad.length ? '\n      ' + bad.join('\n      ') : ''));
  }
  // 栈满 10 层：navigateTo 真失败（不是注入）——2026-10-04 夜（V1-4 第 2 件）起 todonav 委托 go.js，降级 redirectTo 同一页（合法退路），不再只出「没能打开」
  { const pg = mine('admin', 'o-a'); sim.set(Array(10).fill(MINE)); tap(pg, { go: 'auditMiss', items: [], n: 1 }); await sim.settle();
    // 2026-10-04 乙组 E10（V14-P07）：todonav 改走 go.js，栈满降级 redirectTo——栈仍 10 层、栈顶换成落点、不出弹框
    ok(sim.stack.length === 10 && sim.top() === '/pages/reqverify/index' && sim.modals.length === 0, '62-1b 栈满 10 层点待办 → 降级 redirectTo 到目标页，栈仍 10 层、不弹框 ' + show()); }

  // ── 二、审计待办：同一件 am_X 走全程
  console.log('\n二、审计待办（误跳的那一条）');
  H.seed();
  S.auditMiss = [{ _id: 'am_K1', act: '核销', opKey: 'K1', reqId: 'K1', at: new Date(), ymd: '2026-09-27', by: '物采员', byRole: 'purchase', byOpenid: 'o-p', objs: { orders: ['O9'] } }];
  let card = (await todo('o-a')).find(x => x.go === 'auditMiss');
  ok(card && card.label === '审计没写上' && card.n === 1, '62-2 服务端：运维待办「审计没写上」1 笔，go:auditMiss（' + JSON.stringify(card && [card.label, card.n, card.go]) + '）');
  let pg = mine('admin', 'o-a'); sim.set([MINE]); const mineUid = sim.stack[0].uid;
  tap(pg, card); await sim.settle();
  ok(same(sim.routes(), [MINE, '/pages/reqverify/index']) && qOf(topUrl()).kind === 'auditMiss', '★ 62-2b 点下去落「审计没写上」分组（带 kind=auditMiss，不是结果未明那一组） ' + show() + ' ' + topUrl());
  const rvLog = [];
  const rv = mkPage('pages/reqverify/index.js', { me: { role: 'admin', _openid: 'o-a' }, call: bridge('o-a', rvLog), alert: (t, e) => { rv.__alert = t + '：' + (e && e.message); } });
  rv.onLoad(qOf(topUrl())); await sim.settle(); await later();
  ok(rv.data.am === true && rv.data.amList.length === 1 && rv.data.amList[0].id === 'am_K1' && rvLog.indexOf('qReqVerify') < 0, '★ 62-2c 页面列出的正是 am_K1（只列这一组，不查结果未明）' + JSON.stringify(rv.data.amList.map(x => x.id)) + ' 调了 ' + rvLog.join(','));
  rv.backfill({ currentTarget: { dataset: { id: 'am_K1' } } }); await sim.settle(); await later(); await sim.settle();
  const am = S.auditMiss.find(x => x._id === 'am_K1');
  ok(am && am.done === true && (S.oplogs || []).some(x => x._id === 'op_K1') && !rv.__alert, '★ 62-2d 点「已补记」→ 服务端这一件关件、op_K1 补上（' + JSON.stringify(am && [am.done, am.evidence]) + '）' + (rv.__alert || ''));
  ok(rv.data.amList.length === 0, '62-2e 页面就地刷新：这一件从列表里没了');
  globalThis.wx.navigateBack({}); await sim.settle();
  ok(same(sim.routes(), [MINE]) && sim.stack[0].uid === mineUid, '★ 62-2f 返回回到原来那一页「我的」（同一实例，没重建） ' + show());
  ok(!(await todo('o-a')).some(x => x.go === 'auditMiss'), '62-2g 服务端待办里这条没了');
  S.auditMiss.push({ _id: 'am_K2', act: '核销', opKey: 'K2', at: new Date(), ymd: '2026-09-27', by: '物采员' });
  const r2 = await call('o-bt', { action: 'auditMissDone', id: 'am_K2', _fv: 2 });
  ok(!r2.ok && S.auditMiss.find(x => x._id === 'am_K2').done !== true, '62-2h 该谁办：领导调「已补记」服务端拒，这一件不动（' + H.say(r2) + '）');

  // ── 三、补资料：同一张 O1
  console.log('\n三、补资料 → 补不了 → 库管（同一张 O1）');
  H.seed();
  const TR = '晋测·A0001', SPEC = H.SPEC;
  S.orders = [{ _id: 'O1', code: 'SJTH-T-426', mode: 'out', date: '2026-09-20', party: H.A, truck: TR, driver: '张三', driverPhone: '', exported: true, wbRequired: true, voided: false,
    salesOpenid: 'o-s', orgUnit: '公司领导', items: [{ spec: SPEC, weight: 25.6, pieces: 64, truck: TR, salePrice: 3500 }], logs: [], rev: 1, createTime: new Date() }];
  const O = () => S.orders[0];
  let r = await call('o-w', { action: 'uploadWenxiBill', id: 'O1', truck: TR, bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], pieces: [{ spec: SPEC, pieces: 64 }] });
  r = await call('o-k', { action: 'returnForMore', docKind: 'order', to: 'sales', id: 'O1', type: '资料缺失', note: '司机电话没填', fields: ['driverPhone'], seenRev: O().rev });
  ok(r.ok && O().salesFix && O().salesFix.status === 'pending', '62-3 造场：库管把 O1 退给业务经理补资料（' + H.say(r) + '）');
  card = (await todo('o-s')).find(x => x.go === 'salesfix');
  ok(card && card.items[0]._id === 'O1', '62-3b 服务端：业务经理待办「补资料」指着 O1');
  pg = mine('sales', 'o-s'); sim.set([MINE]); const sUid = sim.stack[0].uid;
  tap(pg, card); await sim.settle();
  ok(same(sim.routes(), [MINE, '/pages/request/index']) && qOf(topUrl()).id === 'O1' && qOf(topUrl()).fix === '1', '★ 62-3c 点下去开的是 O1 的修改申请页（只摆司机那几格） ' + topUrl());
  const rq = mkPage('pages/request/index.js', { me: { role: 'sales', _openid: 'o-s' }, call: bridge('o-s'),
    modal: o => Promise.resolve().then(() => o.success && o.success({ confirm: true, content: '司机联系不上' })), alert: (t, e) => { rq.__alert = t + '：' + (e && e.message); } });
  rq.onLoad(qOf(topUrl())); await sim.settle(); await later();
  ok(rq.data.id === 'O1' && rq.data.code === 'SJTH-T-426' && rq.data.fixOnly === true && !rq.data.error, '★ 62-3d 页面取到的正是 O1（单号 ' + rq.data.code + '）');
  rq.cannotFix(); await sim.settle(); await later(); await sim.settle();
  ok(O().salesFix.status === 'cannot' && !rq.__alert, '★ 62-3e 点「补不了」→ 服务端 O1.salesFix=cannot（' + O().salesFix.status + '）' + (rq.__alert || ''));
  ok(same(sim.routes(), [MINE]) && sim.stack[0].uid === sUid, '★ 62-3f 办完回到原来那一页「我的」（同一实例） ' + show());
  ok(!(await todo('o-s')).some(x => x.go === 'salesfix'), '62-3g 业务经理待办里这条没了');
  card = (await todo('o-k')).find(x => x.go === 'fixcannot');
  ok(card && card.items[0]._id === 'O1', '62-3h 服务端：库管待办「补不了」指着同一张 O1');
  pg = mine('keeper', 'o-k'); sim.set([MINE]); const kUid = sim.stack[0].uid;
  tap(pg, card); await sim.settle();
  ok(same(sim.routes(), [MINE, '/pages/detail/index']) && qOf(topUrl()).id === 'O1', '★ 62-3i 库管点下去开的是 O1 的详情 ' + topUrl());
  const dLog = [];
  const dt = mkPage('pages/detail/index.js', { me: { role: 'keeper', _openid: 'o-k' }, call: bridge('o-k', dLog) });
  dt.onLoad(qOf(topUrl())); dt.onShow(); await sim.settle(); await later(); await sim.settle(); dt.onHide();
  const dOrd = dt.data.o || {};
  ok(dt.data.id === 'O1' && dOrd.code === 'SJTH-T-426' && !dt.data.denied && !dt.data.error && dLog[0] === 'resolveBiz', '★ 62-3j 详情取到的正是 O1（先核权再取；' + dLog.slice(0, 3).join(',') + '，单号 ' + dOrd.code + '）');
  globalThis.wx.navigateBack({}); await sim.settle();
  ok(same(sim.routes(), [MINE]) && sim.stack[0].uid === kUid, '62-3k 返回回「我的」同一实例 ' + show());

  // ── 四、冷启动深链：同一张 O1
  console.log('\n四、冷启动深链（栈深 1）');
  setRole('keeper'); sim.set(['/pages/detail/index?id=O1']);
  const cold = mkPage('pages/detail/index.js', { me: { role: 'keeper', _openid: 'o-k' }, call: bridge('o-k') });
  cold.onLoad({ id: 'O1' }); await sim.settle();
  ok(same(sim.routes(), ['/pages/welcome/index']) && cold._rebuilding === true, '62-4 栈深 1 打开详情：记意图、回启动页重建 ' + show());
  const wl = mkPage('pages/welcome/index.js', { me: { role: 'keeper', _openid: 'o-k' }, call: bridge('o-k') });
  ok(wl.routeIntent('keeper') === true, '62-4b 启动页认出有意图');
  await sim.settle(); await later(); await sim.settle();
  ok(same(sim.routes(), [PX, '/pages/detail/index']), '★ 62-4c 重建成 [父列表（提货）, 详情] ' + show());
  const d2Log = [];
  const d2 = mkPage('pages/detail/index.js', { me: { role: 'keeper', _openid: 'o-k' }, call: bridge('o-k', d2Log) });
  d2.onLoad(qOf(topUrl())); d2.onShow(); await sim.settle(); await later(); await sim.settle(); d2.onHide();
  ok(d2.data.id === 'O1' && ((d2.data.o || {}).code === 'SJTH-T-426') && !d2.data.expired, '★ 62-4d 重建后的详情取到的还是 O1（' + (d2.data.o || {}).code + '）');
  globalThis.wx.navigateBack({}); await sim.settle();
  ok(same(sim.routes(), [PX]), '62-4e 返回回父列表 ' + show());

  // ── 五、失效落点
  console.log('\n五、失效落点');
  // 已交回的旧卡再点「补不了」：服务端拒，页面出话，栈不动
  setRole('sales'); sim.set([MINE, '/pages/request/index?type=edit&fix=1&id=O1']);
  const rq2 = mkPage('pages/request/index.js', { me: { role: 'sales', _openid: 'o-s' }, call: bridge('o-s'),
    modal: o => Promise.resolve().then(() => o.success && o.success({ confirm: true, content: '司机联系不上' })), alert: (t, e) => { rq2.__alert = t + '：' + (e && e.message); } });
  rq2.onLoad(qOf(topUrl())); await sim.settle(); await later();
  rq2.cannotFix(); await sim.settle(); await later(); await sim.settle();
  ok(!!rq2.__alert && sim.stack.length === 2 && O().salesFix.status === 'cannot', '★ 62-5 已交回过的再点「补不了」：服务端拒、页面出话「' + rq2.__alert + '」、不跳走');
  // 作废后点旧待办
  O().voided = true;
  pg = mine('sales', 'o-s'); sim.set([MINE]); const vUid = sim.stack[0].uid;
  tap(pg, { go: 'salesfix', items: [{ _id: 'O1' }], n: 1 }); await sim.settle();
  const rq3 = mkPage('pages/request/index.js', { me: { role: 'sales', _openid: 'o-s' }, call: bridge('o-s') });
  rq3.onLoad(qOf(topUrl())); await sim.settle(); await later();
  ok(rq3.data.error === '该单据已作废' && rq3.data.ready === true, '★ 62-5b 单已作废、点旧待办：页面出「该单据已作废」（' + rq3.data.error + '）');
  rq3.goBack(); await sim.settle();
  ok(same(sim.routes(), [MINE]) && sim.stack[0].uid === vUid, '62-5c 按返回回原页 ' + show());

  ok.end('d426');
})().catch(e => { console.error(e); process.exit(1); });
