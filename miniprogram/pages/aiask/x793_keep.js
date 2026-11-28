// 问793：问AI 会话离开再回来接着显示。
// 根因：页面被销毁（返回、重定向、切走后被回收）后 onLoad 无条件从空白开始，本页没有任何地方存过对话；
//       只有服务端历史（sid）能找回，但进页并不会按 sid 取。这里把本人当前会话存本机，进页按身份键恢复，
//       新建会话只由「新对话」键清掉。无痕不存；换身份（idk 不符）不恢复；草稿卡不存（不能复活过期的确认）。
const KEY = 'aiaskSessKeep';
const MAX_MSG = 30, MAX_BYTES = 400000;

function clean(msgs) {
  return (Array.isArray(msgs) ? msgs : []).filter(m => m && m.kind !== 'draft').slice(-MAX_MSG);
}
// pend＝最后一条是自己的提问、回答还没回来（页面销毁时请求还在飞）
function snap(idk, sid, msgs) {
  const list = clean(msgs), last = list[list.length - 1];
  return { idk: String(idk || ''), sid: String(sid || ''), msgs: list, pend: !!(last && last.who === 'me'), at: Date.now() };
}
function put(s) {
  try { if (!s.msgs.length) { wx.removeStorageSync(KEY); return false; } const j = JSON.stringify(s); if (j.length > MAX_BYTES) return false; wx.setStorageSync(KEY, s); return true; } catch (e) { return false; }
}
function save(pg, msgs) {
  const d = pg && pg.data; if (!d || d.incog) return false;
  return put(snap(pg._idk, pg._sid, msgs || d.msgs));
}
function load(idk) {
  try {
    const s = wx.getStorageSync(KEY);
    if (!s || s.idk !== String(idk || '') || !Array.isArray(s.msgs) || !s.msgs.length) return null;
    return s;
  } catch (e) { return null; }
}
function clear() { try { wx.removeStorageSync(KEY); } catch (e) {} }
// 恢复成可显示的消息：打字机状态一律落定，旧消息不再打字
function shown(msgs) { return msgs.map(m => (m.who === 'ai' ? Object.assign({}, m, { done: true, foot: m.foot !== false }) : m)); }

module.exports = { KEY, snap, save, load, clear, shown, clean };
