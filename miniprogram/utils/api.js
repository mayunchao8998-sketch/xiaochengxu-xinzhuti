// ---- 查询结果短时缓存 ----
// 五个页签每次 onShow 都要重新拉一遍全量单据和报价，来回切页签就是来回等云函数，
// 页面在数据回来之前一直是空的——这是「整体卡顿」的主因。
// 这里把纯查询的结果在内存里存 12 秒：同一份数据在几秒内被多个页面要走时直接给上次结果，
// 页面立刻出内容。任何写操作一成功就把缓存全清掉，所以看不到过期数据；
// 下拉刷新走 dropCache() 强制重取。缓存只在本次启动的内存里，退出小程序即消失。
const PROBE = require('./probe.js');
const CURBOOK = require('./curbook.js');   // 问550：看板选了集采／本部账，流水、我的等读接口跟着那本账
const READ_TTL = 12000;
// 缓存时间按数据变化的快慢分开（2026-08-30 查卡顿时加的）。
// 原来一律 12 秒：指导价一天才录一次、预付额度几个月改一次，却跟单据一个待遇，
// 切个页签超过 12 秒就全部重拉，每重拉一次就是一次云函数往返（热两三百毫秒、冷一到三秒）。
// 任何写操作照旧一次性清空全部缓存，所以拉长不会看到过期数据。
const SLOW_TTL = 300000;   // 五分钟
const SLOW_READS = {
  qPrices: 1,      // 指导价，一天录一次
  getConfig: 1,    // 预付额度等配置，几个月改一次
  qMillStock: 1,   // 建龙厂库存，一天录一次
  qLedger: 1       // 台账口径，随单据变，但写操作会清缓存
};
function ttlOf(a) { return SLOW_READS[a] === 1 ? SLOW_TTL : READ_TTL; }
// 名字不以 q/list 开头、但确实是只读的几个
const EXTRA_READS = { pendingUsers: 1, activeUsers: 1, getConfig: 1, myPlans: 1, resolveBiz: 1 };
const memo = {};
const inflight = {};   // 2026-10-17 加载提速：同一读动作（同参数）在途时共用同一个请求（开屏预发的 qBoot 和看板 load 只打一次）；写成功／dropCache 时一并作废
function isRead(a) { return /^(q[A-Z]|list[A-Z])/.test(a) || EXTRA_READS[a] === 1; }
function keyOf(action, data) { return action + '|' + JSON.stringify(data || {}); }
// 写操作的缓存清除范围（2026-09-10 性能优化）
// 用户管理和配置这两类写操作不影响单据/计划缓存，只清自己的。
// 其他所有写操作（单据、计划、结算、闻喜库）仍清全部——它们之间交叉太多，分不干净。
var NARROW_CLEAR = {   // 2026-10-04 L-13：人员四个写动作连带清「已处理注册申请」（qReviewedUsers）
  approveUser:  ['pendingUsers|', 'activeUsers|', 'qPageBoot|', 'qReviewedUsers|'],
  setUserRole:  ['pendingUsers|', 'activeUsers|', 'qPageBoot|', 'qReviewedUsers|'],
  deleteUser:   ['pendingUsers|', 'activeUsers|', 'qPageBoot|', 'qReviewedUsers|'],
  retireUsers:  ['pendingUsers|', 'activeUsers|', 'qPageBoot|', 'qReviewedUsers|'],
  resetPwd:     [],
  setConfig:    ['getConfig|', 'qPageBoot|'],
  setPrice:     ['qPrices|'],
  setPrices:    ['qPrices|'],
  markNoticeRead: ['qNotices|', 'qNoticeCount|']   // 2026-10-05 E14：标已读只影响通知自己的两份
};
let cacheGen = 0;   // 问909：缓存世代。每次清缓存（写成功、下拉、换身份）加一；读请求发出时记世代，回来时世代变了＝回的是写之前的库，不许落缓存
function dropCache(prefixes) {
  cacheGen++;
  if (!prefixes) { Object.keys(memo).forEach(k => { delete memo[k]; }); Object.keys(inflight).forEach(k => { delete inflight[k]; }); return; }
  if (prefixes.length === 0) return;
  [memo, inflight].forEach(m => Object.keys(m).forEach(k => {
    for (var i = 0; i < prefixes.length; i++) {
      if (k.indexOf(prefixes[i]) === 0) { delete m[k]; break; }
    }
  }));
}

// 2026-09-24 F11（规格-F11F12 §3）：写操作的请求键 reqId——用户每次明确提交时生成一个不可猜的随机 ID（wx.getRandomValues），
// 同一轮断网重试由页面把同一个 reqId 传回来复用；内容改了或服务端已明确回了结果，下一次就是新 ID（页面不传就每次新生成）。
// 服务端按 reqId 记结果：同键同内容回原结果、不重复建；同键不同内容拒。
// F11 二次返修（审核定）原来是：基础库太老没有 getRandomValues 时不发 reqId、不许退回 Math.random 拼——2026-09-25 审核 5as 50d 定甲改掉（见下面 fallbackReqId：退到时间 + 随机 + 计数器，照常发，不裸发）
function hex_(b) { let s = ''; for (let i = 0; i < b.length; i++) s += ('0' + b[i].toString(16)).slice(-2); return s; }
// 2026-09-25 审核 5as 50d 定甲：老基础库没有 wx.getRandomValues（或调失败）时不裸发——退到 时间 + 两次 Math.random + 计数器 生成（编号绑提交人，别人拿到也回放不出东西）
let reqSeq = 0;
function fallbackReqId() {
  reqSeq = (reqSeq + 1) % 1679616;
  const h = n => Math.floor(n).toString(16);
  const s = (h(Date.now()) + h(Math.random() * 0xffffffff) + h(Math.random() * 0xffffffff) + h(reqSeq + 1679616)).replace(/[^0-9a-f]/g, '');
  return 'r' + (s + '0'.repeat(32)).slice(0, 32);
}
function newReqId() {
  return new Promise(resolve => {
    const fb = () => resolve(fallbackReqId());
    try {
      if (typeof wx === 'undefined' || typeof wx.getRandomValues !== 'function') { fb(); return; }
      wx.getRandomValues({ length: 16, success: r => { try { resolve('r' + hex_(new Uint8Array(r.randomValues))); } catch (e) { fb(); } }, fail: fb });
    } catch (e) { fb(); }
  });
}
// 查询不走缓存的（F11：确认提交结果要拿当下的）
const NO_MEMO = { qReqResult: 1, resolveBiz: 1 };   // resolveBiz：C2 进详情前核权，权限可能刚变，不缓存
// 结果未明（F11）：请求可能已经到了服务端、单子可能已经建了——不许说成「失败」。
// 网络层失败、云函数执行出错（cloud.callFunction:fail 且不是 -404011 没部署）、服务端回「上一次还在处理」都算
function unknownErr(reqId) {
  const e = new Error('还没确认是否提交上');
  e.unknown = true; e.reqId = reqId;
  return e;
}

// 2026-10-24 F2-06：网络层 / 云端原始报错换人话的判据和说法放这一处；humanErr 给不经 call 的页面用（页面直接显示 err.message 前先过它）
const NET_RE = /timeout|timed out|网络|network|offline|ERR_|ECONN|socket/i;
const TECH_RE = /cloud\.callFunction|errCode|errMsg|-404011|\bat\s|Error\b|undefined|\bnull\b/;
function humanErr(err, fallback) {
  const msg = String((err && (err.errMsg || err.message)) || err || '');
  if (msg && /[\u4e00-\u9fff]/.test(msg) && !TECH_RE.test(msg)) return msg;   // 业务提示 / 已换过人话的：原样
  if (!msg) return fallback || '服务暂不可用，请稍后再试或联系管理员';
  return NET_RE.test(msg) ? '网络不太好，请稍后再试' : '服务暂不可用，请稍后再试或联系管理员';
}

const FN_OK = ['settle'];   // 2026-10-04 夜（D28）：前端能指定的云函数只有 settle（四个写动作），别的 __fn 不发
let kickedAt = 0;
// 问1120：当前页是不是登录入口页（落地页、注册页）；传了 only 就只认那一页
function onAuthPage(only) {
  try { const ps = getCurrentPages(), r = ps && ps.length ? String(ps[ps.length - 1].route || '') : '';
    return only ? r === only : (r === 'pages/browse/index' || r === 'pages/register/index'); } catch (e) { return false; }
}
// 2026-09-24 返修 13（审核 5c-2、5d-13）：结果未明的出路在共用层——「再交一次」= 新一轮：记一张「页面传来的旧编号 → 新编号」，
// 之后页面再用旧编号提交（submitFlow 留着的、wxtask 自己留着的都一样），这里自动换成新编号发出去、内容不动，并带上 renewOf（服务端据此先核旧的那次）。
// 只在内存里（D18）；lastUnknown 记最近一次结果未明的编号，给不带 err 的弹窗（wxtask 冻结页传的是字串）用
const renewed = {};      // 旧编号 → true（等下一次提交时生成新编号）｜ 新编号
let lastUnknown = '';
// 2026-09-25 返修 33（审核 5k，更正 5j 第 2 条）：点「再交一次」共用层当场替人重发——按编号在内存里留「动作 + 请求体」（只在内存，不落本地存储，D18），
// 点了就用新编号 + renewOf、原内容发出去，结果照三态弹出来；页面之后再点原来的提交按钮，照旧换成那个新编号，服务端只回放结果、不重复办。
// 没留请求体的（老基础库没发编号）照旧：等页面下一次提交时换新编号
const sentReq = {};
function renewReq(rid) {
  if (!rid) return;
  const k = String(rid), s0 = sentReq[k];
  renewed[k] = true;
  if (!s0) return;
  call(s0.action, Object.assign({}, s0.data, { reqId: k })).then(d => {
    // 2026-09-25 5m D28：撞上「已办成」时 orig 可能没有，弹窗下面至少给单号
    dropCache(); modal({ title: '已提交上', content: origText(d && d.orig) || (d && (d.code || d.schemeCode) ? '单号 ' + (d.code || d.schemeCode) : ''), showCancel: false });
  }, err => alert('没有办成', err));
}
// 2026-09-25 返修 44：renewOf 始终带本地链的根（最早那个编号），服务端顺链查到的是同一处，中间哪一环没落上记录也不会被当成新的
const rootOf = {};   // 新编号 → 它那条链的根（重发的那一次又没回音、再从新编号点「再交一次」时用）
function resolveRenew(rid) {
  let cur = String(rid || ''), prev = '', root = rootOf[String(rid || '')] || String(rid || '');
  for (let i = 0; i < 20 && cur && Object.prototype.hasOwnProperty.call(renewed, cur); i++) {
    if (renewed[cur] === true) return { pending: cur, root: root };
    prev = cur; cur = renewed[cur];
  }
  return { id: cur, prev: prev ? root : '' };
}
// 所有写操作走这一个云函数，前端只管调
function call(action, data) {
  const read = isRead(action);
  if (read) return call_(action, CURBOOK.withBook(action, data), '');
  data = CURBOOK.withBook(action, data);   // 问578：写操作里跟账的（提计划草稿存／删）同样带 book；其余写操作 FOLLOW 里没有，原样
  // F11：写操作一律带 reqId（页面传了就用页面的——同一轮重试复用）
  const rid = data && data.reqId ? String(data.reqId) : '';
  if (rid) {
    // 返修 13：旧编号点过「再交一次」→ 换成新编号（第一次用到时生成），带 renewOf
    const rv = resolveRenew(rid);
    if (rv.pending) {
      return newReqId().then(nid => {
        if (!nid) return Promise.reject(new Error('没有生成提交编号，请重试'));   // 2026-09-25 5as 50d：不裸发
        renewed[rv.pending] = nid; rootOf[nid] = rv.root;
        return call_(action, Object.assign({}, data || {}, { reqId: nid, renewOf: rv.root }), nid);
      });
    }
    if (rv.prev) return call_(action, Object.assign({}, data || {}, { reqId: rv.id, renewOf: rv.prev }), rv.id);
  }
  // 2026-09-25 审核 5ad / 5as 50d：写操作拿不到编号就不发（原来裸发，服务端当新的办）
  return (rid ? Promise.resolve(rid) : newReqId()).then(id => id ? call_(action, Object.assign({}, data || {}, { reqId: id }), id) : Promise.reject(new Error('没有生成提交编号，请重试')));
}
// 2026-10-18 问084-⑪：首屏 qBoot 在途时，afterBoot 的回调排到它回来（成功或失败）之后再跑；BOOT_WAIT_MAX 兜底，绝不饿死
const BOOT_WAIT_MAX = 4000;
let bootPending = null;
function bootTrack(p) {
  bootPending = p;
  const done = () => { if (bootPending === p) bootPending = null; };
  p.then(done, done);
}
function afterBoot(fn) {
  const bp = bootPending;
  if (!bp) { fn(); return; }
  let fired = false;
  const go = () => { if (fired) return; fired = true; fn(); };
  bp.then(go, go);
  setTimeout(go, BOOT_WAIT_MAX);
}
// 2026-10-19 问088 L321：只有读、且只有网络层失败（kind==='net'）才自动重发一次，间隔 600ms；写操作一律不自动重发（结果未明走「再交一次」）；业务报错、没部署都不重发
const READ_RETRY_MS = 600;
function netRead_(action, data, reqId, key, read, again) {
  const go = () => callNet_(action, data, reqId, key, read);
  if (!read) return go();
  const gen0 = cacheGen;
  // 问909：读在路上时有写操作成功（缓存世代变了），回来的是写之前的库——重取一次，页面拿到的就是写之后的数（旧数不再被页面当新数、也不落缓存）
  return go().catch(e => (e && e.kind === 'net') ? new Promise(r => setTimeout(r, READ_RETRY_MS)).then(go) : Promise.reject(e))
    .then(d => (gen0 !== cacheGen && !again && NO_MEMO[action] !== 1) ? netRead_(action, data, reqId, key, read, true) : d);
}
function call_(action, data, reqId) {
  const key = keyOf(action, data);
  const read = isRead(action);
  if (read && NO_MEMO[action] !== 1) {
    const fl = inflight[key];
    if (fl) return fl.then(d => Array.isArray(d) ? d.slice() : d);   // 同一读在途：共用，数组给副本（同缓存命中的规矩）
    const p = netRead_(action, data, reqId, key, read);
    inflight[key] = p;
    const clr = () => { if (inflight[key] === p) delete inflight[key]; };
    p.then(clr, clr);
    if (action === 'qBoot') bootTrack(p);   // 2026-10-18 问084-⑪：首屏 qBoot 在途，页签条的红点请求等它回来再发（错峰）
    return p;
  }
  return netRead_(action, data, reqId, key, read);
}
function callNet_(action, data, reqId, key, read) {
  const gen0 = cacheGen;
  if (!read && reqId) { const b = Object.assign({}, data || {}); delete b.reqId; delete b.renewOf; sentReq[String(reqId)] = { action: action, data: b }; }   // 返修 33：留请求体给「再交一次」
  if (read && NO_MEMO[action] !== 1) {
    const c = memo[key];
    // 返回浅拷贝：命中缓存时若直接把同一个数组给两个页面，
    // 某一页就地排序就会把另一页的数据也搅乱
    if (c && Date.now() - c.t < ttlOf(action)) {
      return Promise.resolve(Array.isArray(c.data) ? c.data.slice() : c.data);
    }
  }
  // E8 §十五：_fv 标明是新前端——服务端新门槛开关开着时，没带它的按旧前端回「请更新小程序后再试」
  // 2026-09-27 第 74 条（规格-74 §4）：事件里带 __fn 的发到那个云函数（settle 的四个写动作）——sentReq 连它一起留，「再交一次」发回同一个云函数；
  // settle 的回话是平铺的（没有 data 那一层），整份当 data 交给页面
  // 2026-10-04 夜（D28）：__fn 只许 settle 白名单；别的值一律不发（没发出去＝明确没成，不算结果未明）
  if (data && data.__fn !== undefined && FN_OK.indexOf(data.__fn) < 0) return Promise.reject(new Error('暂时办不了，请稍后再试'));
  const fn = data && data.__fn ? String(data.__fn) : 'api';
  const body = Object.assign({ action: action }, data || {}, { _fv: 2 });
  // 问353：运维代办中，每个请求带 asUid（服务端只认真运维传的；缓存键不带它，换人时 proxy.js 会 dropCache）
  if (fn === 'api' && body.asUid === undefined) { try { const as_ = require('./proxy.js').asUid(); if (as_) body.asUid = as_; } catch (e) {} }
  delete body.__fn;
  const pt = PROBE.start(action);   // 2026-10-18 问084-⑫：耗时探针（只读计时，关着时是空操作）
  const cf = wx.cloud.callFunction({
    name: fn,
    data: body
  });
  if (pt) cf.then(r => PROBE.end(pt, r), () => PROBE.end(pt, null));
  return cf
  .then(r => {
    const res = r.result || {};
    if (fn !== 'api' && res.ok && res.data === undefined) res.data = Object.assign({}, res);
    if (!res.ok) {
      // 别的设备上退出了（服务端账号已标记退出）：这台也回落地页，不留着旧数据在屏幕上
      // 问1120：人已经在落地页／注册页（退出后正要重新登录），后台轮询回来的「已退出」不再把他踢回落地页，也不清缓存
      if (res.msg === '已退出登录，请重新登录' && !onAuthPage() && Date.now() - kickedAt > 3000) {
        kickedAt = Date.now();   // 一屏并发好几个请求，只跳一次
        try { require('./x088a_local.js').onKick(); } catch (e) {}   // 问088补 L355：清身份前先把未发的字和会话 sid 存本机
        dropCache();
        try { require('./user.js').clearCache(); } catch (e) {}
        wx.reLaunch({ url: '/pages/browse/index' });
      }
      // 手机号还没补验：送去注册页验证（同一屏并发请求只跳一次）
      if (res.msg === '请先验证手机号' && !onAuthPage('pages/register/index') && Date.now() - kickedAt > 3000) {
        kickedAt = Date.now();
        dropCache();
        try { require('./user.js').clearCache(); } catch (e) {}
        wx.reLaunch({ url: '/pages/register/index' });
      }
      if (!read && (res.pending || res.unknown)) { const ue = unknownErr(reqId); if (res.pending) { ue.pending = true; ue.pendingMsg = res.msg || ''; } return Promise.reject(ue); }   // 2026-09-25 5bh 50e ②：带上「还在处理」   // F11：同键上一次还在处理 / 服务端执行出错 → 结果未明
      // 2026-09-27 第 64 条：近似提示 / 凭证重复被拦要带着「相近那一张 / 撞上那一笔」给页面（弹「仍要新建」「去看那一笔」）
      const fe = new Error(res.msg || '操作失败');
      ['nearDup', 'similar', 'dup', 'hit', 'needLossConfirm', 'lossChanged', 'loss'].forEach(k => { if (res[k] !== undefined) fe[k] = res[k]; });
      if (res.verify) fe.verify = true;   // 2026-10-10 Pa 路（Codex 0003 二-5）：在等运维核实不是没办成——带出标记，页面据此弹「已转运维核实」
      if (res.manual) { fe.manual = true; fe.act = res.act || ''; fe.manualId = res.id || ''; fe.manualBiz = res.biz || ''; }   // 2026-09-27 T5④：暂停拦下的带「转人工」出口
      return Promise.reject(fe);
    }
    // 写操作会改动单据，缓存一律作废；查询结果落缓存。
    // 存的也得是副本：第一个拿到结果的页面若就地排序，存的是同一个引用就等于把缓存也排了
    if (read && NO_MEMO[action] !== 1) { if (gen0 === cacheGen) memo[key] = { t: Date.now(), data: Array.isArray(res.data) ? res.data.slice() : res.data }; }   // 问909：写之前发出的读，回来也不落缓存（否则旧数在缓存里再活 12 秒～5 分钟）
    else {
      var nc = NARROW_CLEAR[action]; dropCache(nc !== undefined ? nc : null);
      if (reqId) delete sentReq[String(reqId)];   // 2026-09-25 5m D28：办成了就不用再留请求体
      // 2026-09-23 D17 / I9 全站排查：办完一步，底栏红点 / 待办数要跟着变——原来底栏 loadTodo 有 8～30 秒节流，
      // 刚办完回到页签，角标还挂着旧数。任何写成功就记一笔「待办脏了」，底栏下次刷新绕过节流
      try { getApp().globalData.todoDirtyAt = Date.now(); } catch (e) {}
      // 审核定（用户原话「立马刷新」）：写成功当场叫当前页的底栏重数，不等 onShow——放在调用层统一做，
      // 不碰各页（闻喜库提货任务页冻结，D17 只许改分段判定那一句）。真页签页用 getTabBar()，假页签页挂的是 #tabbar
      try {
        var ps = getCurrentPages(), pg = ps && ps[ps.length - 1];
        var tb = pg && ((typeof pg.getTabBar === 'function' && pg.getTabBar()) || (typeof pg.selectComponent === 'function' && pg.selectComponent('#tabbar')));
        if (tb && typeof tb.loadTodo === 'function') tb.loadTodo(true);
      } catch (e) {}
    }
    return res.data;
  }, err => {
    // 云端/网络层的原始报错一律换成人话（2026-09-18 走查：十几个页面把
    // 「cloud.callFunction:fail errCode: -404011 …」「右键上传并部署」原样弹给了用户）。
    // 业务提示走上面那条 res.msg 的路，不经过这里，不受影响。
    const msg = String((err && (err.errMsg || err.message)) || err);
    console.error('[api]', action, msg);
    const NET = NET_RE.test(msg);
    // F11：写操作——网络层失败或云函数执行出错都是「结果未明」，不说成失败；没部署（-404011）照旧「服务暂不可用」
    if (!read && !/-404011/.test(msg) && (NET || /cloud\.callFunction:fail/.test(msg))) return Promise.reject(unknownErr(reqId));
    const e2 = new Error(NET ? '网络不太好，请稍后再试' : '服务暂不可用，请稍后再试或联系管理员');
    if (NET) e2.kind = 'net';   // 2026-09-27 T7（61 §五-4）：读接口网络层失败打标，详情页据此出「网络不通」+ 重试
    return Promise.reject(e2);
  });
}

// 微信「一次性订阅」：授权一次只够推一条，所以每次提交/送审前都要再请求一次。
// 用户拒绝或没弹出来都不影响主流程——推送是锦上添花，绝不能卡住提交。
// 模板 ID 跟 appid 绑，两个主体各有一个（云函数那边 SUBSCRIBE_TMPLS 是同一张表，
// 两处必须同时对得上：前端拿一个 ID 去要授权、后端拿另一个去发，用户点了「允许」也收不到）。
// 按 appid 查表而不是写死，两个项目的代码才能逐字一致，交接那天不用记得回来改。
const NOTICE_TMPLS = {
  wx6522e339a13645ea: 'OkjyRpAkO5kCFnX-j7QWh4Yy_6aIUIZpeAfcEXM-Sjw',
  wx120bc68c9dac2928: 'PM1slg6kDSTVihewKuP8sxD4rfkSFkS5RyA_dboF7Ew'
};
const NOTICE_FALLBACK_APPID = 'wx6522e339a13645ea';
function noticeTmplId() {
  let appid = '';
  try { appid = (wx.getAccountInfoSync().miniProgram || {}).appId || ''; } catch (e) { appid = ''; }
  return NOTICE_TMPLS[appid] || NOTICE_TMPLS[NOTICE_FALLBACK_APPID] || '';
}
function askNotice() {
  return new Promise(resolve => {
    const id = noticeTmplId();
    if (!wx.requestSubscribeMessage || !id) { resolve(false); return; }
    wx.requestSubscribeMessage({
      tmplIds: [id],
      success: res => resolve(res[id] === 'accept'),
      fail: () => resolve(false)
    });
  });
}

// ── 切页静默攒订阅额度（2026-10-12）──────────────────────────────────────────
// 一次性订阅点一次「允许」只能收一条。用户在授权窗里勾过「总是保持以上选择」并选了允许，
// 之后 wx.requestSubscribeMessage 不再弹窗、每调一次静默加一条额度——但微信要求必须在点按手势里调。
// 所以：提前用 wx.getSetting({ withSubscriptions: true }) 读好缓存，点底部页签的处理函数里只看缓存、同步决定调不调。
// 没勾过 / 选了拒绝的人一律不调（调了就是切页弹窗）；任何失败静默吞掉，不阻塞切页。
let noticeItem;            // undefined＝还没读到 / 无记录；'accept' | 'reject' | 'ban'＝itemSettings 里该模板的值
let noticeReadAt = 0, noticeBusy = false;
function readNoticeSetting(force) {
  try {
    const now = Date.now();
    if (!wx.getSetting || (!force && noticeReadAt && now - noticeReadAt < 30000)) return;
    noticeReadAt = now;
    const id = noticeTmplId();
    wx.getSetting({
      withSubscriptions: true,
      success: res => { try { noticeItem = ((((res || {}).subscriptionsSetting || {}).itemSettings) || {})[id]; } catch (e) {} },
      fail: () => { noticeReadAt = 0; }
    });
  } catch (e) { noticeReadAt = 0; }
}
// 点底部页签时同步调用：缓存为 accept 才请求；返回是否发出了请求（演练用）
function quietNotice() {
  try {
    if (noticeItem !== 'accept' || noticeBusy) return false;
    const id = noticeTmplId();
    if (!wx.requestSubscribeMessage || !id) return false;
    noticeBusy = true;
    wx.requestSubscribeMessage({
      tmplIds: [id],
      success: res => { try { if (!res || res[id] !== 'accept') noticeItem = undefined; } catch (e) {} },
      fail: () => {},
      complete: () => { noticeBusy = false; readNoticeSetting(true); }
    });
    return true;
  } catch (e) { noticeBusy = false; return false; }
}

// 统一弹窗（2026-09-18 走查 E7）：按钮色统一——确认近黑、取消灰；危险操作传 danger:true 用红，通过类传 ok:true 用绿
// 2026-09-20 补第三档 warn（琥珀）：原来「覆盖保存」那种"要提醒但不危险"的，各页自己写死 '#96601F'
// —— 那就是**第三套颜色**。并进来一处定义，以后调色全项目跟着。
// ★ 判据（Apple《HIG · Buttons》）：**红只给"会让他失去已有东西"的**；
//   可撤销的、只是要他留神的，用琥珀。可撤销的标红＝把可撤销演成不可逆，他下次看见真红的就不当真了。
const MODAL_INK = '#1F1E1D', MODAL_GRAY = '#766F65',
      MODAL_DANGER = '#B24A38', MODAL_OK = '#436E4D', MODAL_WARN = '#96601F';
function modal(opt) {
  const o = Object.assign({ confirmColor: MODAL_INK, cancelColor: MODAL_GRAY }, opt || {});
  if (o.danger) o.confirmColor = MODAL_DANGER;
  if (o.ok) o.confirmColor = MODAL_OK;
  if (o.warn) o.confirmColor = MODAL_WARN;
  delete o.danger; delete o.ok; delete o.warn;
  return wx.showModal(o);
}
// 统一的报错弹窗，省得每处都写一遍
function alert(title, err, opt) {
  // 2026-09-24 F11（审核）：结果未明不许叫「提交失败」——各页传什么标题，碰到 unknown 一律换成「还没确认是否提交上」。
  // 返修 13（审核 5d-13）：结果未明给两条出路「查看这张单现在的状态」「再交一次」（共用层做；wxtask 冻结页传的是标题字串，同样接住）
  // 表单类（有输入要保留的）传 { form: true }，提示行多一句「填的内容都还在」；按钮类不带（审核定，一处定全站）
  if ((err && err.unknown) || title === '还没确认是否提交上') { unknownSheet((err && err.reqId) || lastUnknown, opt && opt.form); return; }
  if (err && err.manual && (err.manualBiz === 'custstock' || err.manualBiz === 'order') && err.manualId && manualRole(err.manualBiz)) { manualAsk(title, err); return; }   // 2026-09-27 T5④（规格 §4）：只客户存货、只客户 / 库管 / 运维；// 2026-09-27 U5（第十一轮落实单；Codex E8）：出库单也给（业务经理、库管、运维；客户在计划详情里报）
  modal({
    title: title,
    content: String((err && err.message) || err),
    showCancel: false
  });
}

// 2026-09-27 T5④：暂停拦下的——原话 +「转人工」「知道了」；转了回编号，没转上说原话（重试回同一件）
function manualRole(biz) { let m = null; try { m = require('./user.js').peekMe(); } catch (e) {} return !!m && (biz === 'order' ? ['sales', 'keeper', 'admin'] : ['guest', 'keeper', 'admin']).indexOf(m.role) >= 0; }
function manualAsk(title, err) {
  modal({ title: title || '没有办成', content: String(err.message || ''), confirmText: '转人工', cancelText: '知道了', success: r => { if (r && r.confirm) openManual(err.manualId, err.act, err.manualBiz === 'order' ? { biz: 'order' } : null); } });
}
function openManual(id, act, ext) {   // 2026-09-27 U5（第十一轮落实单；Codex E8）：ext = { biz:'order' }，客户另带 { plan, i }（不拿出库单 id）
  return newReqId().then(rid => call('openManual', Object.assign({ id: String(id || ''), act: act || '其他', reqId: rid }, ext || {}))).then(d => {
    dropCache(); modal({ title: '已转人工', content: '编号 ' + ((d && d.code) || ''), showCancel: false }); return d;
  }, e => { if (e && e.unknown) { alert('', e); return null; } modal({ title: '没有办成', content: String((e && e.message) || ''), showCancel: false }); return null; });   // 结果未明走共用：标题「还没确认是否提交上」，不叫人直接再点
}

// F11：查自己那次提交的结果（只回本人）；found:false 不当失败
function queryReq(reqId) { return call('qReqResult', { id: reqId }); }
// 返修 13：结果未明的两条出路。查状态：查到办成了说「已提交上」+ 提交时那一行；明确没办成说原话；查不到再给这两条出路
function origText(o) { if (!o) return ''; const nx = o.nextRoleName || ''; return '提交时：' + [o.no, o.stLabel || '', nx ? '等 ' + nx : ''].filter(Boolean).join('　'); }
// 2026-09-25 审核 5ak 50b：在等运维核实——一行三段「动作｜结果未明｜等运维核实」，只一个「知道了」，不再弹三条出路（别让人绕圈）
function verifyModal(actName) { modal({ title: '已转运维核实', content: (actName || '这一次提交') + '｜结果未明｜等运维核实', showCancel: false }); }
// 2026-09-25 审核 5ak 50b：第三条出路「转运维核实」——带原编号和内存里留的原请求体（服务端核摘要），转本身没回音说「没转上，再点一次」（幂等，不多开）
function verifyReq(rid) {
  if (!rid) return;
  const s0 = sentReq[String(rid)];
  askNotice().then(() => call('reqVerifyOpen', Object.assign({ id: String(rid) }, s0 ? { body: s0.data } : {}))).then(d => {
    if (d && d.status === 'verify') { verifyModal(d.actName); return; }
    dropCache(); modal({ title: '已提交上', content: origText(d && d.orig) || (d && (d.code || d.schemeCode) ? '单号 ' + (d.code || d.schemeCode) : ''), showCancel: false });
  }, err => {
    if (err && err.pending) { modal({ title: '正在处理，请稍候', content: '', showCancel: false }); return; }   // 2026-09-25 审核 5bh 50e ②（规格 §1.2）：服务端回还在处理，不说「没转上」
    if (err && err.unknown) { alert('', err); return; }   // 结果未明走共用：标题「还没确认是否提交上」
    modal({ title: '没有办成', content: String((err && err.message) || ''), showCancel: false });
  });
}
// 结果未明的提示语：表单类加「，填的内容都还在」，按钮类不加；api 与 AI贸易详情页共用这一处（10-04 待办 T07）
function unkAlertText(form) { return '还没确认是否提交上' + (form ? '，填的内容都还在' : ''); }
function unknownSheet(rid, form) {
  wx.showActionSheet({ alertText: unkAlertText(form), itemList: ['查看这张单现在的状态', '再交一次', '转运维核实'], success: r => {
    if (r.tapIndex === 1) { renewReq(rid); return; }
    if (r.tapIndex === 2) { verifyReq(rid); return; }
    if (!rid) { unknownSheet(rid, form); return; }
    queryReq(rid).then(q => {
      if (q && q.found && q.code === 'ok') { dropCache(); modal({ title: '已提交上', content: origText(q.orig || (q.data && q.data.orig)), showCancel: false }); return; }
      if (q && q.found && (q.code === 'rejected' || q.code === 'void')) { modal({ title: '没有办成', content: String(q.msg || ''), showCancel: false }); return; }
      if (q && q.found && q.code === 'verify') { verifyModal(q.actName); return; }
      unknownSheet(rid, form);
    }, () => unknownSheet(rid, form));
  } });
}
// F11 三态：{ ok:true, data } 已成功 ｜ { ok:false, msg } 服务端明确拒绝 ｜ { unknown:true, reqId } 结果未明。
// 结果未明时自动用同一个 reqId 查一次：查到成功转成功；服务端记为拒绝才转未成功；查不到（或还断网）仍是结果未明。
// 页面「再交一次（同一个键）」把 reqId 放进 data 传回来即可
function submit(action, data) {
  return call(action, data).then(d => ({ ok: true, data: d }), err => {
    if (!(err && err.unknown)) { const o = { ok: false, msg: (err && err.message) || '操作失败' }; ['nearDup', 'similar', 'dup', 'hit', 'manual', 'act', 'manualId', 'manualBiz', 'verify'].forEach(k => { if (err && err[k] !== undefined) o[k] = err[k]; }); return o; }   // 64：带上近似 / 重复；10-10 Pa 路：带上在等核实
    const rid = err.reqId;
    if (!rid) return { unknown: true, reqId: '' };   // 没发键（老基础库）：查不了，只能是结果未明
    return queryReq(rid).then(q => {
      if (q && q.found && q.code === 'ok') { dropCache(); return { ok: true, data: q.data, again: true }; }
      if (q && q.found && (q.code === 'rejected' || q.code === 'void')) return { ok: false, msg: q.msg || '操作失败', reqId: rid };
      if (q && q.found && q.code === 'verify') return { ok: false, msg: '这一次在等运维核实', reqId: rid, verify: true, actName: q.actName || '' };   // 2026-09-25 5ak 50b；10-10 Pa 路（Codex 0003 二-5）：带 verify 标记
      lastUnknown = rid; return { unknown: true, reqId: rid };
    }, () => { lastUnknown = rid; return { unknown: true, reqId: rid }; });
  });
}

module.exports = { humanErr, call, afterBoot, submit, queryReq, newReqId, dropCache, alert, askNotice, readNoticeSetting, quietNotice, modal, renewReq, unknownSheet, unkAlertText, openManual, verifyModal, MODAL_DANGER, MODAL_OK, MODAL_WARN };
