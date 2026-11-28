// 演练 d6952 · 问894（并问941 遗留）：导出 n3 没数不当 0（空着不显示）；decorate 万元列 3 位、元列 2 位千分位、吨列 3 位
const fs = require('fs'), path = require('path');
const XLSX = require('xlsx-js-style');
const { load } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + '：' + JSON.stringify(a));
(async () => {
  console.log('\n【d6952】导出：没数留空／万元列格式');
  const ex = load('cloudfunctions/export/index.js');
  const ws = XLSX.utils.aoa_to_sheet([['预付额度（万元）', '金额（元）', '吨数', '单价（元/吨）'], [12.3456, 1234567.891, 9.87654, 3016.5]]);
  ex._t.decorate(ws, { hr: 0 });
  eq(['A2', 'B2', 'C2', 'D2'].map(a => ws[a].z), ['#,##0.000', '#,##0.00', '#,##0.000', '#,##0.00'], '万元列 3 位、元列 2 位千分位、吨列 3 位、元/吨按钱判');
  // n3：经 listx 的「待销售结算」表取，吨数缺省时必须是空串，不是 0
  const lx = require(path.join(__dirname, '..', 'cloudfunctions/export/listx.js'));
  const api = async () => [{ code: 'X1', date: '2026-11-01', party: '甲', items: [{ spec: 'Φ12', weight: null, quote: 3000 }, { spec: 'Φ14', weight: 'abc', quote: 3000 }, { spec: 'Φ16', weight: 2.00049, quote: 3000 }, { spec: 'Φ18', weight: 0, quote: 3000 }] }];
  const r = await lx.build('settle_todo', {}, { api, role: 'boss' });
  eq(r.rows.map(x => x[4]), ['', '', 2, 0], '吨数 null／非数字留空、真 0 仍是 0、2.00049 取三位');
  console.log('\n' + (bad ? '❌ d6952 有 ' + bad + ' 处不对' : '✅ d6952 全部通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ 演练崩了：', e); process.exit(1); });
