// 10-04 待办 T07：退出登录 purge 清 aitrade_unk_ 键
// 山晋智能体建议：「结果未明」本地记录（审核 10-04 裁定，不加后端）。
// 详情页写动作遇到 completion:'unknown' 时按「本人＋任务」记一条（只记 reqId、任务版本、时间）；列表读到就出琥珀胶囊「结果未明」。
// 下次 tradeDetail 读到任务版本变了或已结束、或用户在共用层里处理完，就清掉。身份认不出不存不取；存储读写一律 try/catch。
const KEY = 'aitrade_unk_';
const MAX = 50;
function hash(s) { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) >>> 0; return x.toString(36); }
function keyOf() {
  try { const d = require('./draft.js'), me = require('./user.js').peekMe(), o = d.ownerOf(me); return o ? KEY + hash(o + '|' + String(me.role || '') + '|' + String(me.orgUnit || '')) : ''; } catch (e) { return ''; }
}
function readAll() { const k = keyOf(); if (!k) return null; try { const o = wx.getStorageSync(k); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
function writeAll(o) { const k = keyOf(); if (!k) return; try { const ids = Object.keys(o); if (ids.length > MAX) ids.sort(function (a, b) { return o[a].at - o[b].at; }).slice(0, ids.length - MAX).forEach(function (i) { delete o[i]; }); wx.setStorageSync(k, o); } catch (e) { /* 存不了就算了：只是少一个提示 */ } }
function mark(taskId, ver, reqId, action) { const o = readAll(); if (!o || !taskId) return; o[taskId] = { v: ver, rq: reqId || '', ac: typeof action === 'string' ? action : '', at: Date.now() }; writeAll(o); }   // 2026-10-09 §三：另记原动作（转运维核实要带），不存提交体
function get(taskId) { const o = readAll(); return o && o[taskId] ? o[taskId] : null; }
function has(taskId) { return !!get(taskId); }
function clear(taskId) { const o = readAll(); if (!o || !o[taskId]) return; delete o[taskId]; writeAll(o); }
// 详情读回来后对一下：版本变了或已结束 → 清
function sync(taskId, ver, finished) { const r = get(taskId); if (r && (finished || r.v !== ver)) clear(taskId); }
// 退出登录：整类键一并清（键里是身份哈希，退出后认不出是谁的，一律清）
function purge() {
  let ks = [];
  try { ks = (wx.getStorageInfoSync().keys) || []; } catch (e) { ks = []; }
  ks.forEach(function (k) { if (k.indexOf(KEY) === 0) { try { wx.removeStorageSync(k); } catch (e) {} } });
}
module.exports = { purge: purge, mark: mark, get: get, has: has, clear: clear, sync: sync };
