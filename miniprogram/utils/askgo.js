// 问566＋569：页面里的「问 AI」入口——带着本卡数据生成一句问题，进 AI 页后自动发出并自动答。
// 问题由调用方按卡上的数现拼（不写死答案）；暂存走本机存储，不走链接参数（别人拼链接不能替人耗额度，d2032 5b 口径不变）。
const KEY = 'x566_ask';
// 一组数格 → 「标签 数字」串，最多 n 格
// 问583：报告页 AI 卡的数格是 {l, n}（aicards.js），半屏、任务页数格是 {k, v}；两种都认，否则卡上问题拼不进数（问566「带卡上数据」落空）；单位照旧不拼（标签里已带）
function cellsText(cells, n) {
  return (Array.isArray(cells) ? cells : []).slice(0, n || 4).map(function (c) {
    c = c || {};
    const lab = c.k !== undefined && c.k !== null ? c.k : c.l, raw = c.v !== undefined && c.v !== null ? c.v : c.n;
    const k = String(lab || '').trim(), v = String(raw !== undefined && raw !== null ? raw : '').trim();
    return k && v && v !== '—' ? k + ' ' + v : '';
  }).filter(Boolean).join('，');
}
function go(q, what) {
  q = String(q || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  let ok = false;
  if (q) { try { wx.setStorageSync(KEY, { q: q, t: Date.now() }); ok = true; } catch (e) {} }
  require('./go.js').go('navigateTo', '/pages/aiask/index' + (ok ? '?ask566=1' : ''), { what: what || '问 AI', hard: true });
  return ok;
}
// AI 页进页取走（取完即清；超过 60 秒的旧暂存不认）
function take() {
  let d = null;
  try { d = wx.getStorageSync(KEY); wx.removeStorageSync(KEY); } catch (e) {}
  if (!d || typeof d.q !== 'string' || !d.q || !(Date.now() - Number(d.t) <= 60000)) return null;
  return { req: { question: d.q }, q: d.q };
}
module.exports = { go: go, take: take, cellsText: cellsText, KEY: KEY };
