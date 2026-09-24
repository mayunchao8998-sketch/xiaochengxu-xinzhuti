// 真实数据三方对账（2026-09-19）——运维导出 orders/plans/prices 集合后跑：
//   node reconcile.js <orders.json> [prices.json] [大表.xlsx]
// 核心：看板(stockBySpec) vs 收发存(sfcRows) 两条独立代码路径、同一批 orders → 应一致；
//       不一致 = "演练全绿但数不一致"的真 bug。另验收发存恒等式、毛利、保本价 sanity。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./load');
const fs = require('fs');
const core = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'core.js'));
const exp = require(path.join(__dirname, '..', 'cloudfunctions', 'export', 'index.js'))._t;

const ordersPath = process.argv[2], pricesPath = process.argv[3], xlsxPath = process.argv[4];
if (!ordersPath) { console.log('用法: node reconcile.js <orders.json> [prices.json] [大表.xlsx]'); process.exit(2); }
const rd = p => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { console.log('读不了 ' + p + '：' + e.message); return []; } };
// 云导出可能是 {data:[...]} 或 [...] 或 每行一个 JSON
function loadColl(p) {
  const raw = fs.readFileSync(p, 'utf8').trim();
  if (raw[0] === '[') return JSON.parse(raw);
  // 先按整体 JSON 试；失败=JSONL（云开发导出常是一行一个对象，含 {"$date":...}）
  try { const o = JSON.parse(raw); return Array.isArray(o) ? o : (o.data || o.list || [o]); }
  catch (e) { return raw.split('\n').filter(function (l) { return l.trim(); }).map(function (l) { return JSON.parse(l); }); }
}
const orders = loadColl(ordersPath);
const prices = pricesPath ? loadColl(pricesPath) : [];
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
console.log('orders 条数:', orders.length, '| prices 条数:', prices.length, '| 截止:', today);

// ① 看板(stockBySpec) vs 收发存(sfcRows) 期末 —— 两条独立路径同一数据
const st = core.stockBySpec(orders, prices, today);
const monthStart = today.slice(0, 8) + '01';
// sfcRows 全期(建库以来→今天)：期末结存应等于 stockBySpec 的 bal
let sfc; try { sfc = exp.sfcRows(orders, prices, '2000-01-01', today); } catch (e) { console.log('sfcRows 跑不了:', e.message); sfc = { rows: [] }; }
const NF = k => String(k).replace(/\u0424/g, '\u03A6').replace(/^(盘螺|高线)/, '');  // 归一：西里尔Ф→希腊Φ + 去盘螺/高线前缀(收发存放cat列)
const sfcBySpec = {};
(sfc.rows || []).forEach(r => { const k = NF(r.spec); sfcBySpec[k] = (sfcBySpec[k] || 0) + Number(r.closeW || 0); });
console.log('\n① 看板 vs 收发存 期末（两条独立代码路径，应一致）：');
let mism = 0;
const specs = Array.from(new Set(Object.keys(st).map(NF).concat(Object.keys(sfcBySpec))));
specs.forEach(k => {
  const stk = Object.keys(st).find(x => NF(x) === k); const a = stk ? st[stk].bal : 0, b = sfcBySpec[k] || 0;
  if (Math.abs(a - b) > 0.001) { console.log('  ❌ ' + k + '：看板 ' + a + ' 吨 vs 收发存 ' + b.toFixed(3) + ' 吨 —— 差 ' + (a - b).toFixed(3)); mism++; }
});
console.log(mism ? ('  ⚠ ' + mism + ' 个规格两路径对不上——要查') : '  ✅ 所有规格 看板=收发存，两条路径一致');

// ② 收发存恒等式：期初+入-出=期末 逐行
console.log('\n② 收发存恒等式（期初+入-出=期末）：');
let bad2 = 0;
(sfc.rows || []).forEach(r => {
  const lhs = Number(r.openW || 0) + Number(r.inW || 0) - Number(r.outW || 0);
  if (Math.abs(lhs - Number(r.closeW || 0)) > 0.001) { console.log('  ❌ ' + r.spec + '：' + r.openW + '+' + r.inW + '-' + r.outW + '=' + lhs.toFixed(3) + ' ≠ 期末 ' + r.closeW); bad2++; }
});
console.log(bad2 ? ('  ⚠ ' + bad2 + ' 行不平') : '  ✅ 逐行都平');

// ③ 保本价 sanity：avg>0 的规格 even 应 = avg + 0.45*age（就地复算）
console.log('\n③ 保本价 sanity（even = avg + 0.45×age）：');
let bad3 = 0;
Object.values(st).forEach(s => { if (s.avg > 0) { const chk = core.r2(s.avg + 0.45 * s.age); if (Math.abs(chk - s.even) > 0.02) { console.log('  ❌ ' + s.spec + '：even ' + s.even + ' ≠ avg ' + s.avg + '+0.45×' + s.age + '=' + chk); bad3++; } } });
console.log(bad3 ? ('  ⚠ ' + bad3 + ' 个对不上') : '  ✅ 保本价口径自洽');

// ④ 毛利 sanity：bizWindow 本月
const bw = core.bizWindow(orders, prices, monthStart, today);
console.log('\n④ 本月毛利（bizWindow）：销售 ' + (bw.sale / 10000).toFixed(2) + ' 万、成本 ' + (bw.cost / 10000).toFixed(2) + ' 万、毛利 ' + (bw.gross / 10000).toFixed(2) + ' 万' + (bw.rate === null ? '' : '、毛利率 ' + bw.rate.toFixed(1) + '%') + (bw.noAvgW ? '（其中 ' + bw.noAvgW.toFixed(3) + ' 吨无进价、成本按0）' : ''));
console.log('  （和经营报告页手工对一眼这三个数）');

// ⑤ 大表 xlsx（若给且有缓存值）
if (xlsxPath) {
  try {
    const X = require('xlsx'); const wb = X.readFile(xlsxPath);
    const ws = wb.Sheets['库存台账（按规格）'];
    const rows = X.utils.sheet_to_json(ws, { defval: '' });
    const withVal = rows.filter(r => r['期末结存(吨)'] !== '');
    if (!withVal.length) console.log('\n⑤ 大表：库存台账列是空的（xlsx 公式没缓存值）——请在 Excel 里打开重算保存后再比，或跳过');
    else { console.log('\n⑤ 大表 vs 看板 期末：'); withVal.forEach(r => { const k = r['规格'], a = st[k] ? st[k].bal : 0, b = Number(r['期末结存(吨)']) || 0; if (Math.abs(a - b) > 0.01) console.log('  ❌ ' + k + '：看板 ' + a + ' vs 大表 ' + b); }); }
  } catch (e) { console.log('\n⑤ 大表读不了:', e.message); }
}
console.log('\n对不上的立刻发审核，那是最后可能改代码的地方。');
process.exit((mism + bad2 + bad3) ? 1 : 0);
