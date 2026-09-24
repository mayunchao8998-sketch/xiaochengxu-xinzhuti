// d230 · C2 三道交付门槛 + C3 消息直达（演练断言-C2批 §一、§八；规格-全站导航地图 R5；设计 09-24 草稿，给代码抄进 lab/）
// 2026-09-24 代码：审核定换成设计全本（多意图 8 条、重试再问一次），后接启动页意图入口、服务端 resolveBiz 两段。原注：先红后绿。09-24 补：resolveBiz 断网不放行（审核定，出「网络不通」+ 重试）、intent.js 真本 8 条。TODO（代码定名后改）：一次性路由意图的存法（这里假定 wx 本地存 key 'routeIntent'：{bizType, bizId, at}）、「这一单你看不到」「这次定位已失效」的 data 字段名 denied / expired
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 0));
const SB = { _id: 'u-sB', _openid: 'o-sB', role: 'sales', status: 'active', name: '业务经理 B', orgUnit: '电商分公司', phoneVerified: true };
const BIZ = /JH-T-A|运城中铁|10000000001|12\.000/;
function run(opts) {
  const calls = [], frames = [], switches = [], asked = [];
  let meResolve = null;
  const pg = mkPage('pages/detail/index.js', {
    me: opts.meReady ? SB : null,
    call: (a, d) => {
      calls.push(a);
      if (a === 'me') return new Promise(r => { meResolve = r; });
      // 2026-09-24 代码已落 resolveBiz（C2 批 1-1）：桩按有权 / 无权回，无权与不存在同一句
      if (a === 'resolveBiz') { asked.push(d && d.bizId); if (opts.netFail && opts.netFail()) return Promise.reject(Object.assign(new Error('还没确认是否提交上'), { errMsg: 'cloud.callFunction:fail request:fail timeout' })); }
      if (a === 'resolveBiz') return Promise.resolve(opts.docOk ? { ok: true, currentId: 'PA', parent: '/pages/planapprove/index' } : { ok: false, reason: '无权限或不存在', parent: '/pages/planapprove/index' });
      if (a === 'qPlanDoc') return opts.docOk ? Promise.resolve({ plan: { _id: 'PA', schemeCode: 'JH-T-A', customerName: '运城中铁', totalWeight: 12 } }) : Promise.reject(new Error('无权限或不存在'));
      return Promise.resolve({});
    }
  });
  const sd = pg.setData.bind(pg); pg.setData = (d, cb) => { frames.push(JSON.stringify(d)); return sd(d, cb); };
  wx.switchTab = o => switches.push(o.url); wx.reLaunch = o => switches.push('reLaunch:' + o.url);
  return { pg, calls, frames, switches, asked, resolveMe: u => meResolve && meResolve({ user: u }) };
}
(async () => {
  console.log('\n【d230】C2 门槛');

  console.log('\n门槛 1 · 无权时 0 次取数、0 帧业务内容（冷启动带意图，身份还没核准）');
  let t = run({ meReady: false, docOk: false });
  t.pg.onLoad({ plan: 'PA', from: 'notice' }); t.pg.onShow(); await flush();
  ok(t.calls.filter(a => a === 'qPlanDoc').length === 0, '1-1 身份没核准前：qPlanDoc 0 次（现在 ' + t.calls.filter(a => a === 'qPlanDoc').length + ' 次）');
  t.resolveMe(SB); await flush(); await flush();
  ok(!t.frames.some(f => BIZ.test(f)), '1-2 无权：setData 历史里没有一帧带单号 / 客户 / 吨数');
  ok(/看不到|denied/.test(JSON.stringify(t.pg.data)), '1-3 落在父列表 +「这一单你看不到」（字段 TODO）');

  console.log('\n门槛 2 · 意图过期不静默回首页签');
  wx.setStorageSync && wx.setStorageSync('routeIntent', { bizType: 'plan', bizId: '', at: Date.now() - 11 * 60 * 1000 });
  t = run({ meReady: true, docOk: false });
  t.pg.onLoad({}); t.pg.onShow(); await flush();
  ok(t.switches.length === 0, '2-2 意图过期、入口也没了：不 switchTab / reLaunch 回第一个页签（现在：' + (t.switches.join('、') || '没跳') + '）');
  ok(/定位已失效|expired/.test(JSON.stringify(t.pg.data)), '2-2 页面出「这次定位已失效」+「重试」「去所属列表」（字段 TODO）');

  console.log('\n门槛 1 · 有权的照常打开（不回归）');
  t = run({ meReady: true, docOk: true });
  t.pg.onLoad({ plan: 'PA', from: 'list' }); t.pg.onShow(); await flush(); await flush();
  ok(t.calls.filter(a => a === 'qPlanDoc').length >= 1, '1-6 有权：照常调 qPlanDoc 打开详情');

  // ── 审核 09-24 定：resolveBiz 网络失败不放行 ──
  console.log('\n门槛 1 · 问能不能看时断网：不放行（审核 09-24 定）');
  let net = true;
  t = run({ meReady: true, docOk: false, netFail: () => net });
  t.pg.onLoad({ plan: 'PA', from: 'notice' }); t.pg.onShow(); await flush(); await flush();
  ok(t.calls.filter(a => a === 'qPlanDoc').length === 0, '1-8 resolveBiz 断网：不调详情接口（现在 ' + t.calls.filter(a => a === 'qPlanDoc').length + ' 次）——原来断网就放行');
  ok(!t.frames.some(f => BIZ.test(f)), '1-8 断网：没有一帧业务内容');
  const WXML = require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram/pages/detail/index.wxml'), 'utf8');
  const dj = JSON.stringify(t.pg.data);
  ok(/网络不通/.test(WXML) && /net/i.test(Object.keys(t.pg.data).filter(k => t.pg.data[k] === true).join(',')), '1-8 断网：出「网络不通」+ 重试（字段 TODO，按 data 里名字带 net 的开关认）');
  ok(t.pg.data.expired !== true && !/定位已失效/.test(dj), '1-8 断网不说「这次定位已失效」（那句只给真过期）');
  ok(t.pg.data.denied !== true, '1-8 断网不说「这一单你看不到」（没问到，不等于无权）');
  net = false; const n0 = t.asked.length;
  if (typeof t.pg.retryGate === 'function') t.pg.retryGate(); else t.pg.onShow();   // TODO 重试方法名按代码定
  await flush(); await flush();
  ok(t.asked.length > n0, '1-8 点重试：再问一次 resolveBiz（' + n0 + ' → ' + t.asked.length + ' 次）');

  // ── 一次性路由意图（utils/intent.js 真本；C2 批 §一 门槛 2、施工单 2-1）──
  console.log('\n意图 · utils/intent.js');
  const IT = require('../miniprogram/utils/intent.js');
  const realNow = Date.now; let clock = realNow();
  Date.now = () => clock;
  IT.clearAll();
  const i1 = IT.make({ bizType: 'plan', bizId: 'PA', from: 'notice' }), i2 = IT.make({ bizType: 'cs', bizId: 'CS1', from: 'notice' });
  ok(i1 && i2 && i1.intentId !== i2.intentId && /^it/.test(i1.intentId), '2-3 两条先后点：各一条、各自的本机 intentId');
  const g1 = IT.take(), g2 = IT.take(), g3 = IT.take();
  ok(g1 && g1.bizId === 'PA' && g2 && g2.bizId === 'CS1' && g3 === null, '2-3 后一条不覆盖前一条；取了就删（' + [g1 && g1.bizId, g2 && g2.bizId, g3].join(' / ') + '）');
  IT.make({ bizType: 'plan', bizId: 'PB' });
  clock += 11 * 60 * 1000;
  ok(IT.take() === null && IT.lastExpired() && IT.lastExpired().bizId === 'PB', '2-1 本机意图 10 分钟过期：取不到，记下「刚过期了一条」');
  ok(IT.make({ bizType: 'xx', bizId: 'PA' }) === null && IT.make({ bizType: 'plan', bizId: '' }) === null, '认不出的类型、没有单号：不记');
  ok(IT.fromQuery({ intentId: 'itFAKE' }) === null, '2-5 外部链接只带 intentId：一律不认（fromQuery 回空）');
  const fq = IT.fromQuery({ intentId: IT.make({ bizType: 'plan', bizId: 'PA' }).intentId, plan: 'PB' });
  ok(fq && fq.bizId === 'PB', '2-5 外部带了本机一条的 intentId 也不认：按链接上的对象 PB 重建（现在 ' + (fq && fq.bizId) + '）');
  Date.now = realNow; IT.clearAll();
  // 2-1 过期但入口还带着对象：重建、重新核权
  IT.make({ bizType: 'plan', bizId: 'PA' }); Date.now = () => realNow() + 11 * 60 * 1000;
  t = run({ meReady: true, docOk: true });
  t.pg.onLoad({ plan: 'PA', from: 'notice' }); t.pg.onShow(); await flush(); await flush();
  Date.now = realNow;
  ok(t.asked.indexOf('PA') >= 0 && t.calls.filter(a => a === 'qPlanDoc').length >= 1 && t.pg.data.expired !== true, '2-1 意图过期、页面还带着 plan=PA：重建并重新核权，照常打开，不出「已失效」');
  // 静态：页面、app 不读外部 intentId；登出 / 换账号 / 退出预览清意图
  const fs2 = require('fs'), path2 = require('path'), MP2 = path2.join(__dirname, '..', 'miniprogram');
  const walk2 = (d, o) => { fs2.readdirSync(d).forEach(n => { const p = path2.join(d, n); if (fs2.statSync(p).isDirectory()) { if (n !== 'node_modules') walk2(p, o); } else if (/\.js$/.test(n)) o.push(p); }); return o; };
  const JS = walk2(MP2, []).filter(f => !/utils\/intent\.js$/.test(f));
  const rd = JS.filter(f => /(q|query|options|opts|e)\.intentId\b/.test(fs2.readFileSync(f, 'utf8'))).map(f => path2.relative(MP2, f));
  ok(!rd.length, '2-5 静态：没有页面从链接参数读 intentId（' + (rd.join('、') || '无') + '）');
  const clr = ['pages/welcome/index.js', 'pages/mine/index.js'].filter(f => fs2.existsSync(path2.join(MP2, f)) && /clearAll\(/.test(fs2.readFileSync(path2.join(MP2, f), 'utf8')));
  ok(clr.length === 2, '登出（welcome）、退出预览（运维「我的」）都清意图 clearAll（现在：' + (clr.join('、') || '都没有') + '）');

  // ── 2026-09-24 C2 意图入口：pages/welcome（施工单 welcome 行；d230 2-2 / 反证 2-a）──
  console.log('\n意图入口 · pages/welcome（深链 / 二维码 → 本机意图 → 父列表 → 详情）');
  {
    const st0 = global.setTimeout; global.setTimeout = (f, ms) => st0(f, ms > 500 ? 0 : ms);   // 启动页那 1.2 秒不真等
    const wel = (user, parent, q, netDown) => {
      const nav = [];
      wx.cloud.callFunction = async () => ({ result: { ok: true, data: { user: user } } });
      const pg = mkPage('pages/welcome/index.js', { call: (a, d) => { nav.push('call:' + a + ':' + (d && d.bizId)); if (a === 'resolveBiz') return netDown ? Promise.reject(new Error('网络')) : Promise.resolve({ ok: true, currentId: d.bizId, parent: parent }); return Promise.resolve({}); } });
      ['switchTab', 'reLaunch', 'navigateTo', 'redirectTo'].forEach(fn => { wx[fn] = o => { nav.push(fn + ':' + o.url); o.success && o.success(); }; });
      pg.onLoad(q);
      return { pg, nav };
    };
    const drain = async () => { for (let i = 0; i < 6; i++) { await new Promise(r => st0(r, 2)); } };
    const KP = Object.assign({}, SB, { _id: 'u-k', _openid: 'o-k', role: 'keeper' });
    wx._store.routeIntent = [];
    let w = wel(SB, '/pages/salesplan/index', { plan: 'PA', from: 'notice' }); await drain();
    ok(w.nav.indexOf('call:resolveBiz:PA') >= 0 && w.nav.some(x => /^switchTab:\/pages\/planexport\/index/.test(x))   /* 2026-09-24 C2 3-7：计划已落 planexport 槽，switchTab 进 */ && /^navigateTo:\/pages\/detail\/index\?from=salesplan/.test(w.nav[w.nav.length - 1]),
      '深链 ?plan=PA：记意图 → 问 resolveBiz 父列表 → 落「计划」→ 再开详情（' + w.nav.join(' → ') + '）');
    ok((wx._store.routeIntent || []).some(x => x.bizId === 'PA'), '意图留给详情页 take（welcome 只 peek 不取走）');
    wx._store.routeIntent = [];
    w = wel(KP, '/pages/custstock/index', { scene: encodeURIComponent('cs=c1') }); await drain();
    ok(w.nav.filter(x => !/^call:/.test(x)).join(' → ') === 'switchTab:/pages/mine/index → navigateTo:/pages/custstock/index → navigateTo:/pages/detail/index?from=custstock',
      '二维码 scene=cs=c1、父页不是页签：先到「我的」→ 客户存货 → 详情（' + w.nav.join(' → ') + '）');
    // 2026-09-24 C2 口径审核 4：客户没有「我的」页签——存货单先落客户首页签（现货，stock 槽）再进「我的存货」
    wx._store.routeIntent = [];
    const GP = Object.assign({}, SB, { _id: 'u-g', _openid: 'o-g', role: 'guest', company: '山西测试甲', companyKey: '山西测试甲' });
    wx._store.user_role = 'guest';
    w = wel(GP, '/pages/custstock/index', { cs: 'c1' }); await drain();
    ok(w.nav.filter(x => !/^call:/.test(x)).join(' → ') === 'switchTab:/pages/stock/index → navigateTo:/pages/custstock/index → navigateTo:/pages/detail/index?from=custstock',
      '客户通知进存货单：先到现货（stock 槽）→ 我的存货 → 详情，不 switchTab 客户没有的「我的」（' + w.nav.join(' → ') + '）');
    wx._store.user_role = '';
    wx._store.routeIntent = [];
    w = wel(KP, '/pages/custstock/index', { intentId: 'itFAKE' }); await drain();
    ok(w.nav.indexOf('call:resolveBiz:undefined') < 0 && !w.nav.some(x => /detail/.test(x)) && !(wx._store.routeIntent || []).length, '2-5 外部只带 intentId：不认、不记意图，照常进本岗第一个页签（' + w.nav.join(' → ') + '）');
    wx._store.routeIntent = [{ intentId: 'itOld', bizType: 'plan', bizId: 'PA', at: Date.now() - 11 * 60 * 1000 }];
    w = wel(SB, '/pages/salesplan/index', {}); await drain();
    ok(w.nav.join(' → ') === 'reLaunch:/pages/detail/index?from=welcome', '★ 2-2 意图过期、重建不了：去详情出「这次定位已失效」，不静默回第一个页签（' + w.nav.join(' → ') + '）');
    wx._store.routeIntent = [];
    w = wel(SB, '', { plan: 'PA' }, true); await drain();
    ok(/^switchTab:/.test(w.nav.filter(x => !/^call:/.test(x))[0] || '') && /detail\/index/.test(w.nav[w.nav.length - 1]), '问 resolveBiz 断网：落本岗第一个页签再开详情（详情页自己出「网络不通」+ 重试）（' + w.nav.join(' → ') + '）');
    wx._store.routeIntent = [];
    w = wel(Object.assign({}, SB, { role: 'wenxi' }), '', { plan: 'PA' }); await drain();
    ok(w.nav.join(' → ') === 'reLaunch:/pages/wxtask/index' && !(wx._store.routeIntent || []).length, '闻喜库不定位：清意图、照常进提货任务页（' + w.nav.join(' → ') + '）');
    wx._store.routeIntent = [{ intentId: 'itA', bizType: 'plan', bizId: 'PA', at: Date.now() }];
    w = wel(Object.assign({}, SB, { loggedOut: true }), '', {}); await drain();
    ok(!(wx._store.routeIntent || []).length && !w.nav.some(x => /detail/.test(x)), '2-1 已退出登录：旧身份的本机意图全清（剩 ' + (wx._store.routeIntent || []).length + ' 条）');
    global.setTimeout = st0; wx._store.routeIntent = [];
  }
  // 2026-09-24 C2：空栈深链（栈里只有详情自己）→ 记意图、reLaunch 启动页重建 [父列表, 详情]，本页不取数
  {
    const gcp = global.getCurrentPages; global.getCurrentPages = () => [{ route: 'pages/detail/index' }];
    wx._store.routeIntent = [];
    const t9 = run({ meReady: true, docOk: true });
    t9.pg.onLoad({ plan: 'PA', from: 'notice' }); t9.pg.onShow(); await flush(); await flush();
    global.getCurrentPages = gcp;
    ok(t9.switches.indexOf('reLaunch:/pages/welcome/index') >= 0 && t9.calls.indexOf('qPlanDoc') < 0 && (wx._store.routeIntent || []).some(x => x.bizId === 'PA'),
      '空栈深链：记本机意图、reLaunch 启动页重建，详情本身不取数（' + t9.switches.join('、') + '）');
    wx._store.routeIntent = [];
  }

  console.log('\n服务端 resolveBiz（只回能不能看、当前是哪张、父列表，不回单据内容）');
  {
    const path = require('path');
    process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
    require('module').Module._initPaths();
    const { load, S, as } = require('./load');
    const api = load('cloudfunctions/api/index.js');
    const A = '山西测试甲钢铁有限公司', B = '山西测试乙路桥有限公司';
    const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.users = [U('gA', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('gB', 'guest', { company: B, companyKey: B, companyRole: 'owner' }), U('br', 'boss', { orgUnit: '电商分公司' }), U('top', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper')];
    S.plans = [{ _id: 'PA', _openid: 'o-gA', byRole: 'guest', companyKey: A, customerName: A, schemeCode: 'JH-T-A', status: 'pending', orgUnit: '天津分公司', rows: [], trucks: [], totalWeight: 12, createTime: new Date(), logs: [] }];
    S.customer_stock_jobs = [{ _id: 'c1', code: 'KC-1', direction: 'in', status: 'rejected', customerOpenid: 'o-gA', companyKey: A, company: A, rows: [], logs: [], createTime: new Date() },
      { _id: 'c2', code: 'KC-2', direction: 'in', status: 'pending_approval', redoOf: 'c1', customerOpenid: 'o-gA', companyKey: A, company: A, rows: [], logs: [], createTime: new Date() }];
    S.orders = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = [];
    as('o-gA'); let r = await api.main({ action: 'resolveBiz', bizType: 'plan', bizId: 'PA' });
    ok(r.ok && r.data.ok && r.data.currentId === 'PA' && r.data.parent === '/pages/myplan/index' && !/JH-T-A|12/.test(JSON.stringify(r.data)), '1-6 客户甲看自己的：ok、父列表「我的计划」、不带单据内容');
    as('o-gB'); const r1 = await api.main({ action: 'resolveBiz', bizType: 'plan', bizId: 'PA' });
    as('o-gB'); const r2 = await api.main({ action: 'resolveBiz', bizType: 'plan', bizId: 'NOPE' });
    ok(!r1.data.ok && r1.data.reason === '无权限或不存在' && JSON.stringify(r1.data) === JSON.stringify(r2.data), '★ 1-5 客户乙看别家的 / 不存在的：同一个 reason，回的东西逐字一样');
    as('o-br'); r = await api.main({ action: 'resolveBiz', bizType: 'plan', bizId: 'PA' });
    ok(!r.data.ok && r.data.reason === '无权限或不存在' && r.data.parent === '/pages/planapprove/index', '1-4 分公司领导看别单位的：不行，父列表「审批」');
    as('o-gA'); r = await api.main({ action: 'resolveBiz', bizType: 'cs', bizId: 'c1' });
    ok(r.data.ok && r.data.currentId === 'c2', '改了重提：旧那张的 id 进来，落到重提后的那张（' + r.data.currentId + '）');
    as('o-k'); r = await api.main({ action: 'resolveBiz', bizType: 'cs', bizId: 'NOPE' });
    ok(!r.data.ok && r.data.reason === '无权限或不存在', '1-7 库管深链到不存在的客户存货：「无权限或不存在」（不说「不存在」）');
  }

  console.log(bad ? '\n❌ d230 有 ' + bad + ' 处不对' : '\n✅ d230 全部通过');
  process.exit(bad ? 1 : 0);
})();
