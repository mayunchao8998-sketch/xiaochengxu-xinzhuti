// d3381 · 问088 L333 站内通知那一档：确认卡两格（收件人（人）／字数（字））＋三档确认方式＋标题「发站内通知」。
// 反证：撤掉任一处（不映射通知类、不按人去重、字数不数、算不出不回 null、卡上不出两格、标题丢），本演练变红。
const L = require('./lib_d313x');
L.mutate({
  map: ['miniprogram/pages/aiask/x088_tier.js', "pickup: 'plan', notice: 'notice' };", "pickup: 'plan' };"],
  hd: ['miniprogram/pages/aiask/x088_tier.js', "(c === 'notice' ? '发站内通知' : '')", "''"],
  dedup: ['cloudfunctions/ai/x088_budget.js', "const k = String(r || '').trim(); if (k) set[k] = 1;", "const k = String(r || '').trim() + Math.random(); if (k) set[k] = 1;"],
  chars: ['cloudfunctions/ai/x088_budget.js', "asNum(Array.from(text.trim()).length)", "asNum(text.trim().length * 2)"],
  nul: ['cloudfunctions/ai/x088_budget.js', "recips: Array.isArray(recips) ? asNum(n) : null", "recips: asNum(n)"],
  cells: ['miniprogram/pages/aiask/index.wxml', "wx:if=\"{{item.cfm.kind === 'notice'}}\"><view class=\"nmc\"><text class=\"nmk\">收件人（人）", "wx:if=\"{{false}}\"><view class=\"nmc\"><text class=\"nmk\">收件人（人）"]
});
(async () => {
const T = require('../miniprogram/pages/aiask/x088_tier.js');
const B = require('../cloudfunctions/ai/x088_budget.js');
const mem = {}, store = { get: k => mem[k], set: (k, v) => { mem[k] = v; } };
const c = B.noticeConfirm(['库管甲', '库管乙', '库管甲'], '明早到货，请备好');
L.ok(c.kind === 'notice' && c.recips === 2 && c.chars === 8, '1 通知确认卡：收件人去重 2 人、字数 8 字');
L.ok(B.noticeCount(null, '').recips === null && B.noticeCount(['a'], null).chars === null, '2 算不出：回 null，卡上写「—」');
const d = T.decorate(c, store, 'u1');
L.ok(d.hd === '发站内通知' && d.tv && !d.tv.two && d.tv.items.map(x => x.label).join() === '每次问,本类以后不再问,永远问' && d.tv.items[0].on, '3 三档：每次问／本类以后不再问／永远问，默认每次问；标题发站内通知');
L.ok(T.pick(store, 'u1', 'notice', 'never') && T.skipNow(store, 'u1', 'notice') === true && T.decorate(c, store, 'u1').auto === true, '4 选「本类以后不再问」后同类直接发');
L.ok(T.pick(store, 'u1', 'notice', 'always') && T.skipNow(store, 'u1', 'notice') === false, '5 「永远问」不跳卡');
L.ok(T.view(store, 'u2', 'notice').items[0].on && T.pick(store, 'u2', 'arrival', 'never') === false, '6 偏好按人隔开；到货表仍固定永远问');
const wx = L.src('miniprogram/pages/aiask/index.wxml');
L.ok(/item\.cfm\.kind === 'notice'[\s\S]{0,200}收件人（人）[\s\S]{0,260}字数（字）/.test(wx) && /'确认发送'/.test(wx), '7 卡上两格标签带单位、按钮「确认发送」');
L.done(__filename, { map: 1, hd: 1, dedup: 1, chars: 1, nul: 1, cells: 1 });
})().catch(e => { console.error(e); process.exit(2); });
