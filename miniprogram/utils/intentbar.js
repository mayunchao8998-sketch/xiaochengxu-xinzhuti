// 2026-09-27 第 64 条（规格-U 预付计划防重 §3.4，审核 5aa ⑥）：换设备顶条——进页问服务端本人本类 24 小时内「交过但这台没见到结果」的意图，顶一条。
// 办成了：预付「已记上 · 09-25 ¥500,000.00」「知道了」；计划「已提交 · 单号 · N 吨」「看这一张」——点了记 seenAt，条不再出。
// 结果未明：「还没确认是否提交上」「查一下」——走共用层结果未明那三条出路（查结果 / 再交一次 / 转运维核实），用这个意图上次那次的编号
const { call, alert } = require('./api.js');
const { go } = require('./go.js');
function money(v) { const n = Math.abs(Number(v) || 0); return (Number(v) < 0 ? '-' : '') + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function load(page, kind) {
  return call('qMyIntents', { kind: kind }).then(d => {
    const it = ((d && d.list) || [])[0];
    if (!it) { page.setData({ intentBar: null }); return; }
    const done = it.state === 'done';
    const what = kind === 'fund' ? String(it.date || '').slice(5) + ' ¥' + money(it.amount) : String(it.no || '') + (it.tons ? '　' + it.tons + ' 吨' : '');
    page.setData({ intentBar: { text: (done ? (kind === 'fund' ? '已记上　' : '已提交　') : '还没确认是否提交上　') + what,
      btn: done ? (kind === 'fund' ? '知道了' : '看这一张') : '查一下', id: it.intentId, done: done, rid: it.activeReqId || '', bizId: it.bizId || '' } });
  }).catch(() => {});
}
function tap(page, kind) {
  const b = page.data.intentBar;
  if (!b) return;
  if (!b.done) { alert('', { unknown: true, reqId: b.rid }); return; }
  call('seenIntent', { intentId: b.id }).catch(() => {});
  page.setData({ intentBar: null });
  if (kind === 'plan' && b.bizId) go('navigateTo', '/pages/detail/index?plan=' + b.bizId + '&from=plan', { what: '这一张计划' });
}
module.exports = { load: load, tap: tap };
