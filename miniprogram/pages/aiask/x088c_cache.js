// -*- coding: utf-8 -*-
// 2026-10-25 问088补 L319：重开「今天先办」先显示上次的卡，再静默刷新。纯函数＋本机存取（try 包住，读写失败当没有）。
// 缓存只按「岗位＋本人身份指纹」分开存：换岗、换人读不到别人的；只存待办条目（服务端本来就按本人隔开），24 小时过期。
const TTL = 24 * 3600 * 1000;
const keyOf = (role, idk) => (role && idk) ? 'aiask_today_' + String(role).replace(/[^A-Za-z0-9_]/g, '') + '_' + String(idk).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) : '';
// 只留渲染要用的字段，条数、单据数封顶，免得缓存膨胀
function slim(mine) {
  return (Array.isArray(mine) ? mine : []).slice(0, 20).map(t => Object.assign({}, t, { items: Array.isArray(t && t.items) ? t.items.slice(0, 3) : [] }));
}
function read(role, idk, now) {
  const k = keyOf(role, idk);
  if (!k) return null;
  try {
    const c = wx.getStorageSync(k);
    if (!c || !Array.isArray(c.mine) || !c.mine.length || !(now - Number(c.at) < TTL) || c.at > now) return null;
    return c;
  } catch (e) { return null; }
}
function write(role, idk, mine, now) {
  const k = keyOf(role, idk);
  if (!k) return;
  try { wx.setStorageSync(k, { at: now, mine: slim(mine) }); } catch (e) {}
}
module.exports = { TTL, keyOf, slim, read, write };
