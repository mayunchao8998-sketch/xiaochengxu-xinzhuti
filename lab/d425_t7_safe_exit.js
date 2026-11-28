// d425 · 2026-09-27 代码：T7 第 61 条安全退出（规格-61-安全退出链 §二、§五、§七）——
// 全部按「最终页面栈」断言（lab/navsim.js 照微信真规则：switchTab 只认页签页、栈深 1 navigateBack 失败、navigateTo 页签页失败），
// 不断言「调过 navigateTo」。每条都注入真故障：该跳的没跳成，栈就不对，演练变红。
// 一、go.backToParent 六步 + 每步失败走下一步 + 最后一步失败出 hard 弹框；客户、闻喜库永不落「我的」
// 二、详情页：无权块「去所属列表」后栈里没有无权详情（真服务端 resolveBiz 桥接）；过期块；核权 / 取单断网只出「网络不通」；在屏刷新失败不动屏；me 回不来人回启动页
// 三、request 页：有没存的改动先问三选一；栈深 1 回不去落流水（「‹ 返回」「补不了」两处）
// 四、api.js 真本：读接口网络层失败打 kind='net'，别的错不打；服务端 BIZ_PARENT 领导 × 客户存货落「审批」
const H = require('./h83_common');
const { S, A, seed, call } = H;
const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload');
const sim = require('./navsim').install(globalThis.wx);
const ok = H.mkOk();
const ROOT = path.join(__dirname, '..', 'miniprogram');
const setRole = r => globalThis.wx.setStorageSync('user_role', r);
const G = require('../miniprogram/utils/go.js');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const show = () => '[' + sim.routes().join(', ') + '] ← ' + sim.fns().join(' → ');
const MINE = '/pages/mine/index', STOCK = '/pages/stock/index', LIST = '/pages/list/index', PX = '/pages/planexport/index', CSP = '/pages/approve/index', CUS = '/pages/customer/index', DT = '/pages/detail/index?id=x';
async function btp(role, stack, biz, parent) { setRole(role); sim.heal(); sim.set(stack); G.backToParent(biz, parent === undefined ? {} : { parent: parent }); await sim.settle(); }
// 详情页真本：call 桥到真服务端（按 openid），记每个接口调了几次；可按接口注入断网
function detail(role, who, opt) {
  const o = opt || {}, n = {};
  setRole(role);
  const pg = mkPage('pages/detail/index.js', {
    me: o.noMe ? undefined : { role: role, _openid: who },
    call: (a, d) => {
      n[a] = (n[a] || 0) + 1;
      if (o.net && o.net[a]) { const e = new Error('网络不太好，请稍后再试'); e.kind = 'net'; o.net[a]--; return Promise.reject(e); }
      if (o.fake && o.fake[a]) return Promise.resolve().then(() => o.fake[a](d));
      return call(who, Object.assign({ action: a }, d)).then(r => r.ok ? r.data : Promise.reject(new Error(r.msg || '操作失败')));
    } });
  pg.__n = n;
  return pg;
}
const JOB = { _id: 'jin', code: 'KH-RK-20260927-001', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: true,
  truck: '晋测A0009', rows: [{ spec: 'Φ20×12000', pieces: 10, weight: 20 }], actualRows: [{ spec: 'Φ20×12000', pieces: 10, weight: 20 }], logs: [], rev: 5 };
(async () => {
  console.log('\n【d425】T7 61 安全退出（按最终栈断言）');

  // ── 一、backToParent 六步
  console.log('\n一、go.backToParent');
  await btp('wenxi', ['/pages/wxtask/index', DT], 'cs', CSP);
  ok(same(sim.routes(), ['/pages/wxtask/index']), '★ 61-1 闻喜库（带父页也一样）→ 只剩提货任务 ' + show());
  await btp('keeper', [PX, DT], 'order', PX);
  const px0 = sim.stack[0].uid;
  await btp('keeper', [PX, DT], 'order', PX);
  ok(same(sim.routes(), [PX]) && same(sim.fns(), ['navigateBack']), '★ 61-2 栈 [提货, 详情]、父页就在下面 → navigateBack 一步 ' + show());
  sim.set([PX, DT]); const u0 = sim.stack[0].uid; G.backToParent('order', { parent: PX }); await sim.settle();
  ok(sim.stack.length === 1 && sim.stack[0].uid === u0, '61-2b 回到的是原来那一页（没重建，筛选、滚动在）');
  await btp('guest', [STOCK, LIST, DT], 'plan', '/pages/myplan/index');
  ok(same(sim.routes(), [STOCK, LIST]), '61-2c 客户：父页「我的计划」在 list 槽里，按逻辑页认出来 → 回 list 槽 ' + show());
  await btp('keeper', [PX, '/pages/request/index', DT], 'order', PX);
  ok(same(sim.routes(), [PX]) && sim.log[0].delta === 2, '61-2d 父页在下面两层 → navigateBack delta 2 ' + show());
  await btp('keeper', [LIST, DT], 'order', PX);
  ok(same(sim.routes(), [PX]) && same(sim.fns(), ['switchTab ' + PX]), '★ 61-3 父页是页签、不在栈里 → switchTab，无权详情被关掉 ' + show());
  globalThis.wx.navigateBack({}); await sim.settle();
  ok(same(sim.routes(), [PX]), '★ 61-3b 再按返回：回不到无权详情（栈深 1，navigateBack 失败）');
  await btp('boss', [LIST, DT], 'cs', '/pages/planapprove/index');
  ok(same(sim.routes(), [PX]), '61-3c 领导：父页「审批」→ planexport 槽 ' + show());
  await btp('boss', [STOCK, DT], 'cs', CSP);
  ok(same(sim.routes(), [STOCK, CSP]) && same(sim.fns(), ['redirectTo ' + CSP]), '★ 61-4 父页不是页签、下面还有页 → redirectTo 替掉无权详情（不压栈） ' + show());
  await btp('boss', [DT], 'cs', CSP);
  ok(same(sim.routes(), [MINE, CSP]), '★ 61-5 栈深 1（冷启动）、父页不是页签 → 先切「我的」、再开父页 ' + show());
  await btp('guest', [DT], 'cs', CSP);
  ok(same(sim.routes(), [STOCK]) && sim.routes().indexOf(MINE) < 0, '★ 61-5b 客户栈深 1 → 宿主是现货槽，不落「我的」，也不落单位寄存货（§八-13 客户入口已撤） ' + show());
  for (const [r, want] of [['sales', STOCK], ['keeper', STOCK], ['boss', PX], ['guest', STOCK], ['purchase', STOCK]]) {
    await btp(r, ['/pages/somewhere/index', DT], 'order', '');
    ok(same(sim.routes(), [want]), '61-6 没有父页（' + r + '）→ 本岗第一页签 ' + want + ' ' + show());
  }
  await btp('guest', [LIST, DT], 'plan', MINE);
  ok(same(sim.routes(), [STOCK]), '★ 61-6b 客户父页写成「我的」（不在客户页签里）→ 不许 switchTab 过去，落第一页签 ' + show());

  // 故障注入：每一步失败才走下一步；最后一步也失败 → hard 弹框（不是没反应）
  console.log('\n  故障注入');
  setRole('keeper'); sim.set([PX, DT]); sim.breakNext('navigateBack'); G.backToParent('order', { parent: PX }); await sim.settle();
  ok(same(sim.routes(), [PX]) && same(sim.fns(), ['navigateBack✗', 'switchTab ' + PX]), '★ 61-7 navigateBack 失败 → 改 switchTab 父页 ' + show());
  setRole('boss'); sim.set([STOCK, DT]); sim.breakNext('redirectTo'); G.backToParent('cs', { parent: CSP }); await sim.settle();
  ok(same(sim.routes(), [PX]) && sim.fns()[0] === 'redirectTo✗ ' + CSP, '61-7b redirectTo 失败 → 落第一页签 ' + show());
  setRole('keeper'); sim.set([LIST, DT]); sim.breakAll('switchTab'); G.backToParent('order', { parent: PX }); await sim.settle();
  const hm = sim.modals.filter(m => /没能打开所属列表/.test(m.title || ''));
  ok(same(sim.routes(), [LIST, '/pages/detail/index']) && hm.length === 1 && same(sim.fns(), ['switchTab✗ ' + PX, 'switchTab✗ ' + STOCK]), '★ 61-7c 页签全切不过去 → 出 hard 弹框「没能打开所属列表」（' + hm.length + ' 个） ' + show());
  setRole('boss'); sim.heal(); sim.set([DT]); sim.breakNext('navigateTo'); G.backToParent('cs', { parent: CSP }); await sim.settle();
  ok(same(sim.routes(), [MINE]) && sim.modals.some(m => /没能打开所属列表/.test(m.title || '')), '61-7d 栈深 1：宿主切过去了、父页开不了 → hard 弹框 ' + show());
  sim.heal();

  // 不许在 setTimeout 里跳（§七-11）：settle 只等微任务，上面每条都在 settle 后断最终栈；再静态看一遍函数体
  const goSrc = fs.readFileSync(path.join(ROOT, 'utils/go.js'), 'utf8');
  const body = goSrc.slice(goSrc.indexOf('function backToParent'), goSrc.indexOf('module.exports'));
  ok(body.length > 200 && !/setTimeout|setInterval/.test(body.replace(/\/\/.*$/mg, '')), '61-11 backToParent 函数体里没有定时器');

  // ── 二、详情页
  console.log('\n二、详情页（真服务端 resolveBiz）');
  seed('open'); S.customer_stock_jobs = [JSON.parse(JSON.stringify(JOB))];
  // §七-3：客户冷启动点别家存货单：栈 [现货槽, 我的存货, 详情]
  sim.set([STOCK, '/pages/detail/index?cs=jin']);
  const csU = sim.stack[1].uid;
  let p = detail('guest', 'o-h');
  p.onLoad({ cs: 'jin' }); p.onShow(); await sim.settle();
  ok(p.data.denied === true && !p.data.o && !p.data.cs && (p.__n.qCustStockDoc || 0) === 0 && p.__n.resolveBiz === 1,
    '★ 61-D3 别家客户：出「这一单你看不到」，详情接口 0 次（resolveBiz ' + p.__n.resolveBiz + ' 次）');
  ok(p.data.deniedParent === CUS, '61-D3b 服务端回的父页是客户首页「现货」（' + p.data.deniedParent + '）');
  sim.log = []; p.goParent(); await sim.settle();
  ok(same(sim.routes(), [STOCK]) && sim.routes().indexOf(CUS) < 0, '★ 61-D3c 点「去所属列表」→ [现货槽]（客户不进单位寄存货，该页已删），无权详情不在栈里 ' + show());
  // §七-4：领导点存货单
  let r = await call('o-bt', { action: 'resolveBiz', bizType: 'cs', bizId: 'jin' });
  ok(r.ok && r.data.parent === '/pages/planapprove/index', '★ 61-D4 服务端：领导 × 客户存货的父页是「审批」（' + (r.data && r.data.parent) + '），不是客户存货');
  r = await call('o-g', { action: 'resolveBiz', bizType: 'cs', bizId: 'jin' });
  ok(r.ok && r.data.ok && r.data.parent === CUS, '61-D4b 客户本人：照旧能看、父页客户首页「现货」');
  sim.set([LIST, '/pages/detail/index?cs=jin']);
  p = detail('boss', 'o-bt', { fake: { resolveBiz: () => ({ ok: false, reason: '无权限或不存在', parent: '/pages/planapprove/index' }) } });
  p.onLoad({ cs: 'jin' }); p.onShow(); await sim.settle(); p.goParent(); await sim.settle();
  ok(same(sim.routes(), [PX]), '★ 61-D4c 领导无权块点按钮 → 落审批槽 planexport，不进客户存货页 ' + show());
  // §七-1：库管订单无权，栈 [流水, 详情] → 切提货页签；再返回回不到
  sim.set([LIST, DT]);
  p = detail('keeper', 'o-k', { fake: { resolveBiz: () => ({ ok: false, reason: '无权限或不存在', parent: PX }) } });
  p.onLoad({ id: 'x' }); p.onShow(); await sim.settle(); p.goParent(); await sim.settle();
  globalThis.wx.navigateBack({}); await sim.settle();
  ok(same(sim.routes(), [PX]) && (p.__n.qOrderDoc || 0) === 0, '★ 61-D1 库管无权：落提货页签，再按返回也回不到无权详情 ' + show());
  // §七-6：没单号、没意图 → 过期块；去所属列表断网也能走（不发请求）
  sim.set([STOCK, '/pages/detail/index']);
  p = detail('guest', 'o-g');
  p.onLoad({}); p.onShow(); await sim.settle();
  ok(p.data.expired === true && p.data.ready === true && !p.data.error, '★ 61-D6 没单号：出「这次定位已失效」（不是两行灰字）');
  const nReq = Object.keys(p.__n).length;
  p.retryIntent(); await sim.settle();
  ok(same(sim.routes(), [STOCK]) && Object.keys(p.__n).length === nReq, '61-D6b 没有可重试的 → 去所属列表：客户落现货槽、一个请求没发 ' + show());
  // §七-7：核权断网 → 只出网络不通；重试再问一次
  sim.set([LIST, DT]);
  p = detail('keeper', 'o-k', { net: { resolveBiz: 1 }, fake: { resolveBiz: () => ({ ok: true, parent: PX }), qOrderDoc: () => ({ order: { _id: 'x', code: 'CK-1' } }), qReqOfOrder: () => [] } });
  p.onLoad({ id: 'x' }); p.onShow(); await sim.settle();
  ok(p.data.netFail === true && !p.data.denied && !p.data.error && (p.__n.qOrderDoc || 0) === 0, '★ 61-D7 核权断网：只出「网络不通」，没有无权块、不取单据');
  p.retryGate(); await sim.settle();
  ok(p.__n.resolveBiz === 2 && p.data.netFail === false && p.__n.qOrderDoc === 1, '61-D7b 点重试：再问一次核权（' + p.__n.resolveBiz + ' 次），过了取单据');
  // 取单断网（计划这一版）
  sim.set([LIST, '/pages/detail/index?plan=p1']);
  p = detail('keeper', 'o-k', { net: { qPlanDoc: 1 }, fake: { resolveBiz: () => ({ ok: true, parent: PX }) } });
  p.onLoad({ plan: 'p1' }); p.onShow(); await sim.settle();
  ok(p.data.netFail === true && !p.data.denied && !p.data.error, '★ 61-D7c 取单据断网：出「网络不通」+ 重试，不出无权、不出「暂无数据」');
  // 取单时才发现无权（服务端原句「无权限或不存在」）→ 无权块，父页用核权时回的那个
  p = detail('keeper', 'o-k', { fake: { resolveBiz: () => ({ ok: true, parent: PX }), qPlanDoc: () => Promise.reject(new Error('无权限或不存在')) } });
  p.onLoad({ plan: 'p1' }); p.onShow(); await sim.settle();
  ok(p.data.denied === true && p.data.deniedParent === PX && !p.data.error, '61-D7d 取单据回「无权限或不存在」→ 无权块，父页 ' + p.data.deniedParent);
  p = detail('keeper', 'o-k', { fake: { resolveBiz: () => ({ ok: true, parent: PX }), qPlanDoc: () => Promise.reject(new Error('计划已作废')) } });
  p.onLoad({ plan: 'p1' }); p.onShow(); await sim.settle();
  ok(p.data.error === '计划已作废' && !p.data.denied && !p.data.netFail, '61-D7e 其余出错：照现状出服务端原句（' + p.data.error + '）');
  // §七-8：在屏刷新断网：屏上不动
  p.setData({ plan: { code: 'JH-1', weight: '10.000' }, error: '', rpTxt: '半屏里填的' });
  const snap = JSON.stringify(p.data);
  const e = new Error('网络不太好，请稍后再试'); e.kind = 'net';
  p._loadFail(e); p._loadFail(new Error('无权限或不存在')); p._loadFail(new Error('别的'));
  ok(JSON.stringify(p.data) === snap, '★ 61-D8 详情在屏上、刷新失败（断网 / 无权 / 别的）：屏上、输入一个字不变');
  // §七-9：me 回不来人 → 清本机意图、回启动页，不出无权块
  sim.set([LIST, DT]);
  globalThis.wx.setStorageSync('biz_intent', [{ bizType: 'order', bizId: 'x', t: Date.now() }]);
  p = detail('keeper', 'o-k', { noMe: true, fake: { me: () => ({ user: null }) } });
  p.onLoad({ id: 'x' }); p.onShow(); await sim.settle();
  ok(same(sim.routes(), ['/pages/welcome/index']) && !p.data.denied && (p.__n.resolveBiz || 0) === 0, '★ 61-D9 me 回不来人：reLaunch 启动页、不出无权块、不核权 ' + show());
  const IK = require('../miniprogram/utils/intent.js').KEY;
  const left = globalThis.wx.getStorageSync(IK);
  ok(!left || (Array.isArray(left) && !left.length), '61-D9b 本机意图清掉了');
  // §七-12：闻喜库拿详情链接冷启动（栈深 1）→ 回启动页重建；落点见 61-1（只剩提货任务）
  sim.set(['/pages/detail/index?cs=jin']);
  p = detail('wenxi', 'o-w');
  p.onLoad({ cs: 'jin' }); p.onShow(); await sim.settle();
  ok(same(sim.routes(), ['/pages/welcome/index']) && Object.keys(p.__n).length === 0, '61-D12 闻喜库冷启动直进详情：回启动页重建，本页一个请求不发 ' + show());

  // ── 三、request 页
  console.log('\n三、request 页');
  const req = (role, dirty) => {
    setRole(role);
    const q = mkPage('pages/request/index.js', { me: { role: role }, call: async (a) => (a === 'cannotFixSales' ? { ok: true } : {}),
      modal: o => Promise.resolve().then(() => o.success && o.success({ confirm: true, content: '原件在客户那边' })) });
    q.__db = { dirty: !!dirty, key: 'd425' };
    q.setData({ id: 'o1' });
    return q;
  };
  sim.set([LIST, DT, '/pages/request/index?id=o1']);
  let q = req('sales', true); q.goBack(); await sim.settle();
  ok(sim.sheets.length === 1 && same(sim.sheets[0].itemList, ['保存草稿', '继续编辑', '放弃']) && sim.stack.length === 3, '★ 61-R1 有没存的改动按「‹ 返回」：先问三选一，不直接走');
  sim.set([LIST, DT, '/pages/request/index?id=o1']); sim.sheetPick = 1;
  q = req('sales', true); q.goBack(); await sim.settle();
  ok(sim.stack.length === 3, '61-R1b 选「继续编辑」：留在本页');
  sim.set([LIST, DT, '/pages/request/index?id=o1']); sim.sheetPick = 2;
  q = req('sales', true); q.goBack(); await sim.settle();
  ok(same(sim.routes(), [LIST, '/pages/detail/index']), '61-R1c 选「放弃」：回单据 ' + show());
  sim.set(['/pages/request/index?id=o1&fix=1']);
  q = req('sales', false); q.goBack(); await sim.settle();
  ok(same(sim.routes(), [LIST]), '★ 61-R2 业务经理冷启动进补资料页（栈深 1）按返回 → 落流水 ' + show());
  sim.set(['/pages/request/index?id=o1&fix=1']);
  q = req('sales', false); q.cannotFix(); await sim.settle(); await new Promise(r => setTimeout(r, 20)); await sim.settle();
  ok(same(sim.routes(), [LIST]), '★ 61-R3 栈深 1「补不了」交回库管 → 落流水（原来点了没反应） ' + show());
  sim.set([LIST, DT, '/pages/request/index?id=o1']);
  q = req('sales', false); q.cannotFix(); await sim.settle(); await new Promise(r => setTimeout(r, 20)); await sim.settle();
  ok(same(sim.routes(), [LIST, '/pages/detail/index']), '61-R3b 正常进来的「补不了」→ 回单据 ' + show());

  // ── 四、api.js 真本：读接口网络层失败打标
  console.log('\n四、api.js 真本');
  let mode = 'net';
  globalThis.wx.getAccountInfoSync = () => ({ miniProgram: {} });
  globalThis.wx.cloud = Object.assign({}, globalThis.wx.cloud, { callFunction: async () => {
    if (mode === 'net') throw { errMsg: 'cloud.callFunction:fail request:fail timeout' };
    throw { errMsg: 'cloud.callFunction:fail errCode: -404011 cloud function execution error' };
  } });
  delete require.cache[require.resolve('../miniprogram/utils/api.js')];
  const AP = require('../miniprogram/utils/api.js');
  let err = null; await AP.call('qPlanDoc', { id: 'n1' }).catch(x => { err = x; });
  ok(err && err.kind === 'net' && err.message === '网络不太好，请稍后再试', '★ 61-A1 读接口超时：kind=net（' + (err && err.kind) + '）');
  mode = 'nodeploy'; err = null; await AP.call('qPlanDoc', { id: 'n2' }).catch(x => { err = x; });
  ok(err && err.kind === undefined && /服务暂不可用/.test(err.message), '61-A1b 没部署：不打 net，照旧「服务暂不可用」');

  ok.end('d425');
})().catch(e => { console.error(e); process.exit(1); });
