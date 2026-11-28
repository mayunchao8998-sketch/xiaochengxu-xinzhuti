// d8034 · 问869-15：待结算／已结算导出——没有明细行的单不出行（问1166：不凑空行、不印「待核」）。
// 用法：perl -e 'alarm 300; exec @ARGV' node lab/d8034_q869_15_listx_no_items.js
// 反证：D8034_REVERT=1 把「没明细凑一个空行」换回去，必须红。
const L = require('./load');
const ok = (id, c, m) => { console.log((c ? '  通过 ' : '  ❌ ') + id + ' ' + m); if (!c) process.exitCode = 1; };
const REVERT = process.env.D8034_REVERT === '1';
const lx = L.load('cloudfunctions/export/listx.js', REVERT ? { replace: [
  { from: "(Array.isArray(o.items) ? o.items : [])", to: "(o.items && o.items.length ? o.items : [{}])" }] } : {});
const todo = [
  { code: 'TH-A1', date: '2026-11-01', party: '甲', items: [{ spec: 'Φ25×9000', weight: 10, quote: 3100 }, { spec: 'Φ28×9000', weight: 5, quote: 3200 }] },
  { code: 'TH-A2', date: '2026-11-02', party: '乙', items: [] },
  { code: 'TH-A3', date: '2026-11-03', party: '丙' }
];
const done = [
  { code: 'RK-B1', date: '2026-11-01', party: '丁', settleStatus: 'settled', items: [{ spec: 'Φ25×9000', weight: 20 }] },
  { code: 'RK-B2', date: '2026-11-02', party: '戊', settleStatus: 'settled', items: [] }
];
(async () => {
  console.log('\n【d8034】问869-15 无明细不出行');
  const api = async (a) => (a === 'qSaleUnsettled' ? todo : a === 'qSettled' ? done : []);
  const t = await lx.build('settle_todo', {}, { api, role: 'boss' });
  const codes = t.rows.map(r => r[0]);
  ok('a1', t.rows.length === 2 && codes.every(c => c === 'TH-A1'), '待结算：有明细的单按明细行出（2 行），共 ' + t.rows.length + ' 行');
  ok('a2', codes.indexOf('TH-A2') < 0 && codes.indexOf('TH-A3') < 0, '待结算：空明细（items 为空数组、没有 items）的单都不出行');
  ok('a3', t.rows.every(r => r[3] !== '' && r[4] !== ''), '待结算：没有规格、吨数为空的残行');
  const d = await lx.build('settle_done', {}, { api, role: 'boss' });
  ok('a4', d.rows.length === 1 && d.rows[0][0] === 'RK-B1', '已结算：只出有明细的 RK-B1，共 ' + d.rows.length + ' 行');
  ok('a5', JSON.stringify(t.rows.concat(d.rows)).indexOf('待核') < 0, '两张表任何一格都没有「待核」');
  console.log(process.exitCode ? '❌ d8034 有不过项' : '✅ d8034 全过');
})();
