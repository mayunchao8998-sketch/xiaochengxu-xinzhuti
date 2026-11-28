// 问088补 A 组（L312 L339 L355 L398 L354 L315）：问 AI 本机草稿、暂存、登录失效保草稿、清理本机缓存、偏好按入口分设。
// 全部只存本机，不碰服务端；key 走 draft.js 的 keyOf（带身份与视角哈希），换人时 purgeOthers 一并清。
// 放主包 utils 里，是因为 api.js（主包）在登录失效时要调 onKick，不能 require 分包页面。
const D = require('./draft.js');
const PARK_CAP = 20;
const SHOW_KEY = 'aiqsShow';   // 落地页用：登录失效那一刻没有身份，只能存一份不带身份的显示用副本（30 分钟内有效，purgeOthers 会清）
const SHOW_AGE = 30 * 60 * 1000;

function rd(name) { try { const k = D.keyOf(name); return k ? (wx.getStorageSync(k) || null) : null; } catch (e) { return null; } }
function wr(name, v) { try { const k = D.keyOf(name); if (k) wx.setStorageSync(k, v); } catch (e) {} }
function rm(name) { try { const k = D.keyOf(name); if (k) wx.removeStorageSync(k); } catch (e) {} }

// ── L312 输入草稿
function draftSave(text) { const t = String(text || '').trim(); if (t) D.save('qaDraft', { text: t.slice(0, 1000) }); }
function draftLoad() { const d = D.load('qaDraft'); return d && d.text ? String(d.text) : ''; }
function draftClear() { D.clear('qaDraft'); }

// ── L398 暂存（不过期，最多 20 条，新的在前）
function parkList() { const r = rd('qaPark'); return r && Array.isArray(r.list) ? r.list : []; }
function parkAdd(text) {
  const t = String(text || '').trim(); if (!t) return parkList();
  const list = parkList().filter(x => x.text !== t);
  list.unshift({ id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: t.slice(0, 1000), at: Date.now() });
  wr('qaPark', { list: list.slice(0, PARK_CAP) });
  return list.slice(0, PARK_CAP);
}
function parkDel(id) { const list = parkList().filter(x => x.id !== id); wr('qaPark', { list }); return list; }
function parkTake(id) { const hit = parkList().filter(x => x.id === id)[0]; if (!hit) return ''; parkDel(id); return hit.text; }
function dayLabel(ms, now) {
  const b = x => { const d = new Date(x + 8 * 3600000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
  const p2 = n => (n < 10 ? '0' : '') + n, d = new Date(ms + 8 * 3600000);
  const hm = p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()), gap = Math.round((b(now || Date.now()) - b(ms)) / 86400000);
  return (gap <= 0 ? '今天' : gap === 1 ? '昨天' : (d.getUTCMonth() + 1) + '月' + d.getUTCDate() + '日') + ' ' + hm;
}
function parkView() { return parkList().map(x => ({ id: x.id, text: x.text, at: dayLabel(x.at) })); }

// ── L355 登录失效：aiask 页还开着时存下对话 sid 与未发的字
function onKick() {
  try {
    const pages = getCurrentPages(), pg = pages[pages.length - 1];
    if (!pg || pg.route !== 'pages/aiask/index' || typeof pg.qaSnap !== 'function') return;
    const s = pg.qaSnap() || {};
    if (!s.sid && !s.text) return;
    if (s.text) draftSave(s.text);
    D.save('qaStash', { sid: s.sid || '', text: s.text || '' });
    wx.setStorageSync(SHOW_KEY, { t: Date.now(), text: String(s.text || '').slice(0, 40) });
  } catch (e) {}
}
function showPeek() {
  try { const r = wx.getStorageSync(SHOW_KEY); if (r && Date.now() - Number(r.t || 0) < SHOW_AGE) return { text: String(r.text || '') }; } catch (e) {}
  return null;
}
// 登录后：有存下的就给出要回去的页；没有返回 null
function resume() {
  try { wx.removeStorageSync(SHOW_KEY); } catch (e) {}
  const s = D.load('qaStash'); if (!s || (!s.sid && !s.text)) return null;
  return { url: '/pages/aiask/index?qr=1' + (s.sid && /^[A-Za-z0-9_-]{8,40}$/.test(s.sid) ? '&sid=' + s.sid : '') };
}
function takeStash() { const s = D.load('qaStash'); D.clear('qaStash'); return s ? { sid: String(s.sid || ''), text: String(s.text || '') } : null; }

// ── L354 清理本机缓存
function counts() { return { d: draftLoad() ? 1 : 0, p: parkList().length }; }
function clearAll() { draftClear(); D.clear('qaStash'); rm('qaPark'); try { wx.removeStorageSync(SHOW_KEY); } catch (e) {} }

// ── L315 偏好按入口分设：问 AI 页的默认仓库、导出页的默认格式各存各的，互不覆盖
// 10-25 Fable 裁：库名不再用示例数据，选项存键不存名，显示名走 labels；旧存值不在白名单，prefGet 兜底回默认，不会再显示
const PREF = { ask: { k: 'stock', def: 'own', opts: ['own', 'mill'], labels: { own: '闻喜承岳库', mill: '建龙厂库' } }, exp: { k: 'fmt', def: 'Excel', opts: ['Excel'] } };
function prefGet(entry) { const c = PREF[entry]; if (!c) return ''; const r = rd('qaPref'); const v = r && r[entry]; return c.opts.indexOf(v) >= 0 ? v : c.def; }
function prefSet(entry, v) { const c = PREF[entry]; if (!c || c.opts.indexOf(v) < 0) return false; const r = Object.assign({}, rd('qaPref') || {}); r[entry] = v; wr('qaPref', r); return true; }

// ── L348 导入超限报具体数字：本次几 MB、上限几 MB（各一位小数，单位写进标签）
function overView(kind, o) {
  const f1 = n => (Math.round(Number(n) * 10) / 10).toFixed(1);
  return { head: kind + '超过上限', cells: [{ k: '本次' + kind + '（MB）', v: f1(o && o.mb) }, { k: '上限（MB）', v: f1(o && o.max) }] };
}

module.exports = { overView, draftSave, draftLoad, draftClear, parkList, parkAdd, parkDel, parkTake, parkView, dayLabel, onKick, showPeek, resume, takeStash, counts, clearAll, PREF, prefGet, prefSet, SHOW_KEY };
