// ---- 查询结果短时缓存 ----
// 五个页签每次 onShow 都要重新拉一遍全量单据和报价，来回切页签就是来回等云函数，
// 页面在数据回来之前一直是空的——这是「整体卡顿」的主因。
// 这里把纯查询的结果在内存里存 12 秒：同一份数据在几秒内被多个页面要走时直接给上次结果，
// 页面立刻出内容。任何写操作一成功就把缓存全清掉，所以看不到过期数据；
// 下拉刷新走 dropCache() 强制重取。缓存只在本次启动的内存里，退出小程序即消失。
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
function isRead(a) { return /^(q[A-Z]|list[A-Z])/.test(a) || EXTRA_READS[a] === 1; }
function keyOf(action, data) { return action + '|' + JSON.stringify(data || {}); }
// 写操作的缓存清除范围（2026-09-10 性能优化）
// 用户管理和配置这两类写操作不影响单据/计划缓存，只清自己的。
// 其他所有写操作（单据、计划、结算、闻喜库）仍清全部——它们之间交叉太多，分不干净。
var NARROW_CLEAR = {
  approveUser:  ['pendingUsers|', 'activeUsers|', 'qPageBoot|'],
  setUserRole:  ['pendingUsers|', 'activeUsers|', 'qPageBoot|'],
  deleteUser:   ['pendingUsers|', 'activeUsers|', 'qPageBoot|'],
  retireUsers:  ['pendingUsers|', 'activeUsers|', 'qPageBoot|'],
  resetPwd:     [],
  setConfig:    ['getConfig|', 'qPageBoot|'],
  setPrice:     ['qPrices|'],
  setPrices:    ['qPrices|']
};
function dropCache(prefixes) {
  if (!prefixes) { Object.keys(memo).forEach(k => { delete memo[k]; }); return; }
  if (prefixes.length === 0) return;
  Object.keys(memo).forEach(k => {
    for (var i = 0; i < prefixes.length; i++) {
      if (k.indexOf(prefixes[i]) === 0) { delete memo[k]; break; }
    }
  });
}

// 2026-09-24 F11（规格-F11F12 §3）：写操作的请求键 reqId——用户每次明确提交时生成一个不可猜的随机 ID（wx.getRandomValues），
// 同一轮断网重试由页面把同一个 reqId 传回来复用；内容改了或服务端已明确回了结果，下一次就是新 ID（页面不传就每次新生成）。
// 服务端按 reqId 记结果：同键同内容回原结果、不重复建；同键不同内容拒。
// F11 二次返修（审核定）：基础库太老没有 getRandomValues 时**不发 reqId**（服务端按老前端处理，走各动作自己的防重），不许退回 Math.random 拼
function hex_(b) { let s = ''; for (let i = 0; i < b.length; i++) s += ('0' + b[i].toString(16)).slice(-2); return s; }
function newReqId() {
  return new Promise(resolve => {
    const fb = () => resolve('');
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

let kickedAt = 0;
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
  if (read) return call_(action, data, '');
  // F11：写操作一律带 reqId（页面传了就用页面的——同一轮重试复用）
  const rid = data && data.reqId ? String(data.reqId) : '';
  if (rid) {
    // 返修 13：旧编号点过「再交一次」→ 换成新编号（第一次用到时生成），带 renewOf
    const rv = resolveRenew(rid);
    if (rv.pending) {
      return newReqId().then(nid => {
        if (!nid) return call_(action, Object.assign({}, data || {}), '');
        renewed[rv.pending] = nid; rootOf[nid] = rv.root;
        return call_(action, Object.assign({}, data || {}, { reqId: nid, renewOf: rv.root }), nid);
      });
    }
    if (rv.prev) return call_(action, Object.assign({}, data || {}, { reqId: rv.id, renewOf: rv.prev }), rv.id);
  }
  return (rid ? Promise.resolve(rid) : newReqId()).then(id => call_(action, id ? Object.assign({}, data || {}, { reqId: id }) : Object.assign({}, data || {}), id));
}
function call_(action, data, reqId) {
  const key = keyOf(action, data);
  const read = isRead(action);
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
  return wx.cloud.callFunction({
    name: 'api',
    data: Object.assign({ action: action }, data || {}, { _fv: 2 })
  })
  .then(r => {
    const res = r.result || {};
    if (!res.ok) {
      // 别的设备上退出了（服务端账号已标记退出）：这台也回落地页，不留着旧数据在屏幕上
      if (res.msg === '已退出登录，请重新登录' && Date.now() - kickedAt > 3000) {
        kickedAt = Date.now();   // 一屏并发好几个请求，只跳一次
        dropCache();
        try { require('./user.js').clearCache(); } catch (e) {}
        wx.reLaunch({ url: '/pages/browse/index' });
      }
      // 手机号还没补验：送去注册页验证（同一屏并发请求只跳一次）
      if (res.msg === '请先验证手机号' && Date.now() - kickedAt > 3000) {
        kickedAt = Date.now();
        dropCache();
        try { require('./user.js').clearCache(); } catch (e) {}
        wx.reLaunch({ url: '/pages/register/index' });
      }
      if (!read && (res.pending || res.unknown)) return Promise.reject(unknownErr(reqId));   // F11：同键上一次还在处理 / 服务端执行出错 → 结果未明
      return Promise.reject(new Error(res.msg || '操作失败'));
    }
    // 写操作会改动单据，缓存一律作废；查询结果落缓存。
    // 存的也得是副本：第一个拿到结果的页面若就地排序，存的是同一个引用就等于把缓存也排了
    if (read && NO_MEMO[action] !== 1) memo[key] = { t: Date.now(), data: Array.isArray(res.data) ? res.data.slice() : res.data };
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
    const NET = /timeout|timed out|网络|network|offline|ERR_|ECONN|socket/i.test(msg);
    // F11：写操作——网络层失败或云函数执行出错都是「结果未明」，不说成失败；没部署（-404011）照旧「服务暂不可用」
    if (!read && !/-404011/.test(msg) && (NET || /cloud\.callFunction:fail/.test(msg))) return Promise.reject(unknownErr(reqId));
    return Promise.reject(new Error(NET ? '网络不太好，请稍后再试' : '服务暂不可用，请稍后再试或联系管理员'));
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
  modal({
    title: title,
    content: String((err && err.message) || err),
    showCancel: false
  });
}

// F11：查自己那次提交的结果（只回本人）；found:false 不当失败
function queryReq(reqId) { return call('qReqResult', { id: reqId }); }
// 返修 13：结果未明的两条出路。查状态：查到办成了说「已提交上」+ 提交时那一行；明确没办成说原话；查不到再给这两条出路
function origText(o) { if (!o) return ''; const nx = o.nextRoleName || ''; return '提交时：' + [o.no, o.stLabel || '', nx ? '等 ' + nx : ''].filter(Boolean).join(' · '); }
function unknownSheet(rid, form) {
  wx.showActionSheet({ alertText: '还没确认是否提交上' + (form ? '，填的内容都还在' : ''), itemList: ['查看这张单现在的状态', '再交一次'], success: r => {
    if (r.tapIndex === 1) { renewReq(rid); return; }
    if (!rid) { unknownSheet(rid, form); return; }
    queryReq(rid).then(q => {
      if (q && q.found && q.code === 'ok') { dropCache(); modal({ title: '已提交上', content: origText(q.orig || (q.data && q.data.orig)), showCancel: false }); return; }
      if (q && q.found && (q.code === 'rejected' || q.code === 'void')) { modal({ title: '没有办成', content: String(q.msg || ''), showCancel: false }); return; }
      unknownSheet(rid, form);
    }, () => unknownSheet(rid, form));
  } });
}
// F11 三态：{ ok:true, data } 已成功 ｜ { ok:false, msg } 服务端明确拒绝 ｜ { unknown:true, reqId } 结果未明。
// 结果未明时自动用同一个 reqId 查一次：查到成功转成功；服务端记为拒绝才转未成功；查不到（或还断网）仍是结果未明。
// 页面「再交一次（同一个键）」把 reqId 放进 data 传回来即可
function submit(action, data) {
  return call(action, data).then(d => ({ ok: true, data: d }), err => {
    if (!(err && err.unknown)) return { ok: false, msg: (err && err.message) || '操作失败' };
    const rid = err.reqId;
    if (!rid) return { unknown: true, reqId: '' };   // 没发键（老基础库）：查不了，只能是结果未明
    return queryReq(rid).then(q => {
      if (q && q.found && q.code === 'ok') { dropCache(); return { ok: true, data: q.data, again: true }; }
      if (q && q.found && (q.code === 'rejected' || q.code === 'void')) return { ok: false, msg: q.msg || '操作失败', reqId: rid };
      lastUnknown = rid; return { unknown: true, reqId: rid };
    }, () => { lastUnknown = rid; return { unknown: true, reqId: rid }; });
  });
}

module.exports = { call, submit, queryReq, newReqId, dropCache, alert, askNotice, modal, renewReq, unknownSheet, MODAL_DANGER, MODAL_OK, MODAL_WARN };
