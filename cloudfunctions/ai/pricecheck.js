// 2026-10-16 G11 问 AI「这单价格合适吗」：数全由 api.qPriceCheck（remind_order.priceCheck）算，这里只取数、排一句话；读不到写「暂不可算」不编。
// 岗位：公司领导、运维、分公司／科室领导（分公司由 api 按本单位成交收窄、不给客户上次价）。
async function answer(me, args, today, env) {
  if (!me || (me.role !== 'boss' && me.role !== 'admin')) return { text: '这一项看不了。', table: [], refused: true };
  if (!env || typeof env.apiCall !== 'function') return { text: '现在读不到成交，这项暂不可算，请稍后再问。', table: [], pricecheck: { status: 'unavailable', label: '暂不可算' } };
  const a = args || {};
  let r;
  try { r = await env.apiCall({ action: 'qPriceCheck', code: a.code, spec: a.spec, quote: a.quote, party: a.party, tons: a.tons }); } catch (e) { r = null; }
  const d = r && (r.result || r);   // cloud.callFunction 包一层 result
  if (!d || !d.ok || !d.data) return { text: (d && d.msg) || '现在读不到成交，这项暂不可算，请稍后再问。', table: [], pricecheck: { status: 'unavailable', label: '暂不可算' } };
  const f = d.data;
  if (f.status !== 'ok') return { text: '近 30 天没有同规格成交可比，这项暂不可算。', table: [], pricecheck: { status: 'unavailable', label: '暂不可算', asOf: f.asOf } };
  const c = f.cells || [], who = f.party || '';
  const sale = c[0] ? c[0].n : '';
  let text = (who ? who + ' ' : '') + (f.spec || '') + ' 报 ' + sale + ' 元/吨。';
  text += f.strip ? f.strip.title + '。' : '价格在近 30 天成交区间内。';
  return { text: text, table: [], pricecheck: { status: 'ok', spec: f.spec, party: who, cells: c, strip: f.strip || null, planId: f.planId || '', n: f.n, lastDate: f.lastDate, th: f.th, asOf: f.asOf } };
}
module.exports = { answer };
