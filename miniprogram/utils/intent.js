// 一次性路由意图（2026-09-24 C2 批 2-1，C2-开工前须知 §一-8；路由表 §一-⑥）
// 通知 / 深链 / 二维码进来时，不直接把人塞进详情页：先在本机记一条「要去哪一单」，等身份核准、落到父列表所在的槽，
// 父列表（或详情页）取走这条意图、先问服务端 resolveBiz 能不能看，能看才打开。
//
// ★ 意图只在本机生成（intentId 本机随机），外部链接带来的 intentId 一律不认——只按 bizType + bizId 重建（防别人拼链接冒用）；
// ★ 取了就删（take），10 分钟有效；两条先后点各存一条、不互相覆盖；
// ★ 登出、换账号、退出预览时 clearAll()；
// ★ 过期的意图 take 不回，但 lastExpired() 能说出「刚才那条过期了」——落点页据此出「这次定位已失效」，不许静默回第一个页签。
const KEY = 'routeIntent';
const TTL = 10 * 60 * 1000;
const TYPES = ['order', 'plan', 'cs', 'settle', 'request'];   // 2026-10-04 乙组 E10（X-08）：审批申请也能记意图，落父页

function list_() { try { const v = wx.getStorageSync(KEY); return Array.isArray(v) ? v : (v && typeof v === 'object' ? [v] : []); } catch (e) { return []; } }
function save_(a) { try { wx.setStorageSync(KEY, a); } catch (e) {} }
function rid_() { return 'it' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
let expiredAt = 0, expiredOne = null;

// 记一条：{ bizType, bizId, from }。bizType 不认的、没有 bizId 的不记
function make(o) {
  const t = String((o && o.bizType) || ''), id = String((o && o.bizId) || '').trim();
  if (TYPES.indexOf(t) < 0 || !id) return null;
  const it = { intentId: rid_(), bizType: t, bizId: id, from: String((o && o.from) || ''), at: Date.now() };
  const a = list_().filter(x => x && Date.now() - (x.at || 0) <= TTL);
  a.push(it); save_(a);
  return it;
}
// 取最早一条没过期的（取了就删）；可按类型取。过期的顺手清掉，并记下「刚过期了一条」
function take(bizType) {
  const now = Date.now(), a = list_(), keep = [];
  let got = null;
  a.forEach(x => {
    if (!x) return;
    if (now - (x.at || 0) > TTL) { expiredAt = now; expiredOne = x; return; }
    if (!got && (!bizType || x.bizType === bizType)) { got = x; return; }
    keep.push(x);
  });
  save_(keep);
  return got;
}
// 刚才有一条过期（2 分钟内判出来的）——落点页出「这次定位已失效」
function lastExpired() { return expiredAt && Date.now() - expiredAt < 2 * 60 * 1000 ? expiredOne : null; }
// 只看不取：本机还有没有这类意图（过期的也会在这一步清掉、记下）
function peek() { const got = take(); if (got) { const a = list_(); a.unshift(got); save_(a); } return got; }
function clearAll() { save_([]); expiredAt = 0; expiredOne = null; }
// 外部链接带来的参数：intentId 一律不认，只按业务标识重建
function fromQuery(q) {
  q = q || {};
  if (q.plan) return { bizType: 'plan', bizId: q.plan };
  if (q.cs) return { bizType: 'cs', bizId: q.cs };
  if (q.settle) return { bizType: 'settle', bizId: decodeURIComponent(String(q.settle)) };
  if (q.req) return { bizType: 'request', bizId: q.req };   // 2026-10-04 乙组 E10
  if (q.id) return { bizType: 'order', bizId: q.id };
  if (q.bizType && q.bizId) return { bizType: String(q.bizType), bizId: String(q.bizId) };
  return null;
}

module.exports = { KEY: KEY, TTL: TTL, make: make, take: take, peek: peek, lastExpired: lastExpired, clearAll: clearAll, fromQuery: fromQuery };
