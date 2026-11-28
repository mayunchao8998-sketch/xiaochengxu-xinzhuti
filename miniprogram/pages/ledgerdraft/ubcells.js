// 问160：出账稿「已出库未开票」数格——单位写进标签、数字里不带单位；吨 3 位、元 2 位加千分位（CLAUDE.md 界面规矩）
// 数只取 ai 云函数 qLedgerDraft 的 unbilled（封存快照），这里只排格子，不算钱、不补数
const grp = s => String(s).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const NA = '暂不可用';
function amt(u) {
  if (Number.isSafeInteger(u.amountFen) && u.amountFen >= 0) { const s = (u.amountFen / 100).toFixed(2).split('.'); return grp(s[0]) + '.' + s[1]; }
  if (u.count === 0) return '0.00';
  return u.amountYuan === null || u.amountYuan === undefined ? NA : grp(u.amountYuan);   // 旧云函数只回整元：照原样不补零
}
function ubView(u) {
  if (!u || u.status !== 'ok') return null;
  const n = String(u.count), t = String(u.tons || ''), a = amt(u);
  const cells = [{ k: '单数（单）', v: n }, { k: '吨数（吨）', v: t }, { k: '金额（元）', v: a }];
  const alert = u.alert ? { title: u.alert.title, source: u.alert.source, action: u.alert.action,
    cells: cells.map(c => Object.assign({}, c, { hot: c.k === '金额（元）' })).concat([{ k: '最久（天）', v: u.days === null || u.days === undefined ? NA : String(u.days) }]) } : null;
  return { cells, alert };
}
module.exports = { ubView };
