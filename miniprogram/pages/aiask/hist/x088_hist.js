// 2026-10-19 问088 L346／L347／L352：历史会话的星标、归类筛选、清空历史的三秒再点一次（纯函数，页面里只挂钩）
const STAR = 'star';
// 候选：规格取规格清单的短名（去掉定尺），客户取服务端给的本人可见名单，再并上已经用过的客户标签
function specOptions() {
  const out = [];
  try { require('../../../utils/specs.js').SPEC_NAMES.forEach(function (n) { const k = String(n).replace(/×\d+$/, ''); if (out.indexOf(k) < 0) out.push(k); }); } catch (e) {}
  return out;
}
function custOptions(rows, server) {
  const ps = [];
  (Array.isArray(server) ? server : []).forEach(function (n) { n = String(n || ''); if (n && ps.indexOf(n) < 0) ps.push(n); });
  (rows || []).forEach(function (r) { if (r.tag && r.tag.kind === 'cust' && ps.indexOf(r.tag.text) < 0) ps.push(r.tag.text); });
  return ps.slice(0, 40);
}
// 星标会话置顶成一组；筛选＝只留某个归类；筛选条＝全部＋现有的归类
function view(groups, filter) {
  const all = [];
  (groups || []).forEach(function (g) { g.rows.forEach(function (r) { all.push(r); }); });
  const chips = [];
  all.forEach(function (r) { if (r.tag && chips.indexOf(r.tag.text) < 0) chips.push(r.tag.text); });
  const keep = function (r) { return !filter || (r.tag && r.tag.text === filter); };
  // 另起的一支（sub）跟随父行：父行与它的子行成一块，整块按父行是否星标归到星标组或原分组
  const starRows = [], rest = [];
  (groups || []).forEach(function (g) {
    const blocks = [];
    g.rows.forEach(function (r) { if (r.sub && blocks.length) blocks[blocks.length - 1].push(r); else blocks.push([r]); });
    const mine = [];
    blocks.forEach(function (b) {
      const rows = b.filter(function (r, i) { return keep(r) || (i === 0 && b.some(keep)); });
      if (!rows.length) return;
      if (b[0].star) rows.forEach(function (r) { starRows.push(r); }); else rows.forEach(function (r) { mine.push(r); });
    });
    if (mine.length) rest.push({ key: g.key, label: g.label, rows: mine });
  });
  const out = starRows.length ? [{ key: STAR, label: '星标', rows: starRows }] : [];
  return { groups: out.concat(rest), chips: chips, nStar: all.filter(function (r) { return r.star; }).length };
}
// 三秒再点一次：第一次点进入待确认并开 3 秒倒计时，倒计时走完自动退回；待确认期间再点一次才执行。state 放在页面实例上
function armTap(page, key, run, ms) {
  const k = '_arm_' + key;
  if (page[k]) { clearTimeout(page[k]); page[k] = 0; page.setData({ [key]: false }); run(); return 'run'; }
  page.setData({ [key]: true });
  page[k] = setTimeout(function () { page[k] = 0; page.setData({ [key]: false }); }, ms || 3000);
  return 'arm';
}
module.exports = { view, armTap, specOptions, custOptions };
