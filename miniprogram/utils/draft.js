// 草稿暂存（2026-09-18 马超反馈：切到微信主页面再回来，小程序被系统回收重进，填过的内容全没了）。
// 只存在这台手机本地，不上云；用户提交成功或主动清空后立刻删掉。
// 存的是页面 data 里挑出来的几项，别整个 data 往里塞（图片临时路径、列表数据存了也没用）。
const PREFIX = 'draft_';
const MAX_AGE = 24 * 3600 * 1000;   // 隔夜的草稿不再恢复：那多半是另一单了

// 2026-09-23 F4 先修（隐私，Codex §4.1 / 设计 F4 规格查出）：原来 key 只有页名（draft_plan），同一台手机换账号登录，
// 下一个人会看到上一个人填了一半的计划。现在 key 带身份（openid + 公司键，哈希后拼在后面）；
// 身份一确定（启动取到身份、登录、退出）就清掉不属于当前身份的全部草稿（purgeOthers）；身份认不出时不存不取
function ownerOf(me) { return me && me._openid ? String(me._openid) + '|' + String(me.companyKey || me.company || '') : ''; }
function hash(s) { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) >>> 0; return x.toString(36); }
// 返修 4（口径审查员）：只认当前登录身份；认不出就不存不取——原来拿「上次存草稿的人」（draft_owner）兜底，冷启动身份还没取到时会读到上一家公司的草稿
function owner() {
  try { const me = require('./user.js').peekMe(); if (me && me._openid) return ownerOf(me); } catch (e) {}   // 懒 require：user.js 也引本文件
  return '';
}
// 页面恢复草稿用：身份已在就直接恢复；还没取到（冷启动）就等取到身份再恢复，取不到不恢复
function ready(cb) {
  if (owner()) { cb(); return; }
  try { require('./user.js').fetchMe().then(function (me) { if (me && me._openid) cb(); }); } catch (e) {}
}
// 返修 9（隔离审查员）：客户页快照（我的计划 / 现货，秒开用）同样按身份分开存，和草稿一起清
function snapKey(name) { const o = owner(); return o ? 'snap_' + name + '_' + hash(o) : ''; }
// 2026-09-24 第 1-2 批 F4 3-1（审核 09-24：切预览不串）：key 再带「当前视角」——运维预览客户时存取的是「运维 × 客户视角」那一格，
// 看不到运维自己视角的草稿，切回来还在。视角放在身份哈希前面：purgeOthers 按身份哈希后缀认，切视角不会误删自己别的视角的草稿。
// 视角：me.viewRole（有就用）→ 本机当前岗位（role.getRole，运维预览时是预览岗位）→ 账号岗位。改版前不带视角的老 key 不读（24 小时本来就过期）
function viewOf(me) {
  if (me && me.viewRole) return String(me.viewRole);
  try { const r = require('./role.js').getRole(); if (r) return String(r); } catch (e) {}
  return String((me && me.role) || '');
}
function keyFor(me, key) { const o = ownerOf(me); return o ? PREFIX + key + '_' + viewOf(me) + '_' + hash(o) : ''; }
const OWNER_KEY = 'draft_owner';
function keyOf(key) {
  const o = owner(); if (!o) return '';
  let me = null; try { me = require('./user.js').peekMe(); } catch (e) {}
  return PREFIX + key + '_' + viewOf(me) + '_' + hash(o);
}
function save(key, obj) {
  try {
    if (!obj || !Object.keys(obj).length) return;
    const k = keyOf(key); if (!k) return;
    wx.setStorageSync(k, { t: Date.now(), d: obj });
  } catch (e) { /* 存储满了或被禁用：草稿是锦上添花，不能因此影响填单 */ }
}
// 取回草稿；超过一天的当作过期，顺手删掉
function load(key) {
  try {
    const k = keyOf(key); if (!k) return null;
    const r = wx.getStorageSync(k);
    if (!r || !r.d) return null;
    if (Date.now() - Number(r.t || 0) > MAX_AGE) { clear(key); return null; }
    return r.d;
  } catch (e) { return null; }
}
function clear(key) {
  try { const k = keyOf(key); if (k) wx.removeStorageSync(k); } catch (e) {}
}
// 身份确定 / 变了：记下当前身份，清掉不属于他的全部草稿（含改版前不带身份的老草稿——认不出是谁的，一律清）。me 为空 = 退出登录，全清
function purgeOthers(me) {
  const o = ownerOf(me);
  try { wx.setStorageSync(OWNER_KEY, o); } catch (e) {}
  const mine = o ? '_' + hash(o) : null;
  let keys = [];
  try { keys = (wx.getStorageInfoSync().keys) || []; } catch (e) { keys = []; }
  keys.forEach(function (k) {
    // 返修 9：客户页快照（snap_…）和改版前不带身份的老快照（guestPlanSnap / guestSpotSnap）同一套清法
    if (k === 'guestPlanSnap' || k === 'guestSpotSnap') { try { wx.removeStorageSync(k); } catch (e) {} return; }
    if ((k.indexOf(PREFIX) !== 0 && k.indexOf('snap_') !== 0) || k === OWNER_KEY) return;
    if (!mine || k.slice(-mine.length) !== mine) { try { wx.removeStorageSync(k); } catch (e) {} }
  });
}
// 页面用：把 data 里这几项挑出来存。空值一律不存，免得把「什么都没填」也当成草稿恢复
function pick(data, keys) {
  const o = {};
  (keys || []).forEach(function (k) {
    const v = data[k];
    if (v === '' || v === null || v === undefined) return;
    if (Array.isArray(v) && !v.length) return;
    o[k] = v;
  });
  return o;
}
// 第 1-2 批 F4：存的时刻（恢复条上「HH:MM 存的」）
function savedAt(key) {
  try { const k = keyOf(key); if (!k) return 0; const r = wx.getStorageSync(k); return (r && r.t) || 0; } catch (e) { return 0; }
}
// 第 1-2 批 F4 3-2：页面 data 里这几项一变就通知（onEdit）——停 1 秒自动存、收起恢复条、开离开提醒都挂在这上面。
// 做法是包一层 setData（Page 和 pagecomp 模块都是实例上的方法）；恢复 / 清掉 / 撤销时页面自己写的那几次，用 pg.__draftMute 挡住，不算「动手改了」
function watch(pg, keys, onEdit) {
  if (!pg || pg.__draftWatch || typeof pg.setData !== 'function') return;
  pg.__draftWatch = true;
  const sd = pg.setData;
  pg.setData = function (o, cb) {
    const r = sd.call(this, o, cb);
    if (!this.__draftMute && o && typeof o === 'object' && Object.keys(o).some(function (k) { return keys.indexOf(String(k).split(/[.[]/)[0]) >= 0; })) onEdit.call(this);
    return r;
  };
}
module.exports = { savedAt: savedAt, watch: watch, viewOf: viewOf, save: save, load: load, clear: clear, pick: pick, purgeOthers: purgeOthers, ownerOf: ownerOf, keyOf: keyOf, keyFor: keyFor, ready: ready, snapKey: snapKey };
