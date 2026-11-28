// 经营报告的下钻跳转（2026-10-09 周报 B/E）：只用服务端随 qWeeklyReport 回来的 ref（有权看的单据编号），客户端不自己拼链接。
//   · ref 只有一张单：进该单详情（详情页自己问权限，删了 / 没权明说）；
//   · 多张单：把筛选条件存一次性钥匙 rpFilter，目标页 onShow 取一次就删，按编号集合筛；
//   · 目标是页签页（switchTab 会把报告页弹出栈）：先把期间、滚动位置存 routeCtx，下次打开报告页原样恢复；非页签页 navigateTo，返回自然回原位。
const G = require('./go.js');
const KEY = 'rpFilter';
const TTL = 10 * 60 * 1000;
const REPORT = '/pages/report/index';
const TARGET = {
  est: { page: '/pages/list/index', bizType: 'order', what: '入库流水', tag: '暂估入库' },
  settle: { page: '/pages/settle/index', bizType: 'order', what: '结算对账', tag: '结算没核' },
  delay: { page: '/pages/planapprove/index', bizType: 'plan', what: '审批', tag: '等审批超时' }
};

function refOk(ref) { return !!ref && Array.isArray(ref.ids) && ref.ids.length > 0 && ref.ids.every(x => typeof x === 'string' && x); }
function canJump(kind, ref) { return !!TARGET[kind] && refOk(ref); }

// ctx：{ kind, cStart, cEnd, scrollTop }——报告页当前期间与滚动位置
function start(kind, b, ctx) {
  const T = TARGET[kind];
  if (!T || !refOk(b && b.ref)) return false;
  const ref = b.ref;
  if (ref.ids.length === 1 && ref.total === 1) {
    require('./route.js').open({ bizType: T.bizType, bizId: ref.ids[0], from: 'report', what: '这一单' });
    return true;
  }
  try { wx.setStorageSync(KEY, { to: T.page, kind: kind, ids: ref.ids.slice(), total: ref.total, capped: !!ref.capped, hours: b.hours || 0, at: Date.now() }); } catch (e) {}
  const R = require('./role.js'), S = require('./slot.js');
  const slot = S.slotOf(T.page, R.getRole());
  if (R.isTabBarPage(slot)) {
    require('./route.js').saveCtx(REPORT, { page: REPORT, filter: { kind: ctx && ctx.kind, cStart: ctx && ctx.cStart, cEnd: ctx && ctx.cEnd }, scrollTop: ctx && ctx.scrollTop });
    G.goTab(T.page);
  } else G.go('navigateTo', T.page, { what: T.what, hard: true });
  return true;
}

// 目标页 onShow 调：取一次就删；不是给本页的（to 不符）原样留着；过期丢弃
function take(page) {
  let v = null;
  try { v = wx.getStorageSync(KEY); } catch (e) { return null; }
  if (!v || typeof v !== 'object' || v.to !== page) return null;
  try { wx.removeStorageSync(KEY); } catch (e) {}
  if (Date.now() - (v.at || 0) > TTL || !Array.isArray(v.ids) || !v.ids.length) return null;
  return v;
}
function setOf(f) { const m = Object.create(null); (f && f.ids || []).forEach(id => { m[id] = true; }); return m; }
// 筛完一个都没剩：单据已删除或已无权查看——目标页用这句明说，不留空白
const GONE = '报告里的这些单据已不存在，或你已无权查看';

// 在库货值 › 点开库存页。库存页只显示现在的库存：历史期（截止日早于今天）进之前明说，并把截止日带在地址上
function inventoryUrl(cutoff) { return '/pages/inventory/index' + (cutoff ? '?asOf=' + encodeURIComponent(cutoff) : ''); }
function openInventory(cutoff, today) {
  const go = () => G.go('navigateTo', inventoryUrl(cutoff), { what: '库存', hard: true });
  if (cutoff && today && cutoff < today) {
    const md = Number(cutoff.slice(5, 7)) + '-' + Number(cutoff.slice(8, 10));
    wx.showModal({ title: '进入的是现在的库存', content: '库存页只显示当前库存，不是 ' + md + ' 当时的。', confirmText: '进入', cancelText: '取消', success: r => { if (r && r.confirm) go(); } });
    return 'modal';
  }
  go();
  return 'go';
}

module.exports = { start, take, setOf, canJump, inventoryUrl, openInventory, GONE, KEY, TARGET };
