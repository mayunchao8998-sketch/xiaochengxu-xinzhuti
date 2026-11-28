// d535 · 2026-10-12 改令2（JH-202610-009）：闻喜库盘螺实发 0 吨的单，要能从「提货页下发」一路开到「销售结算单成功」
// 全程用**未改动的**线上前端真本（planexport 页 exportSale / doSale、utils/salebill 的 badCount / payload），服务端走真实入口 qPlans / issueSaleBill。
//   A 库管改定过（wbKeeperFixed=true）：盘螺 0、螺纹钢 4.998 → 前端不被 badCount 拦；落库盘螺 0 吨 0 元、螺纹钢 4.998 吨；合计金额＝4.998×3150
//   B 盖章单路径（wbKeeperFixed 假，盖章单明确写 盘螺 0）→ 同上
//   C 老前端按计划量（盘螺 8 吨×3300）直接调 issueSaleBill（盖章单路径，盘螺实发 0）→ 服务端仍落 0 吨，不采信 8 吨
//   反证 D 盖章单上根本没有盘螺这个规格 → 仍拦「库房盖章出库单上没有」
//   反证 E 实发>0 没填价 → 仍拦；F 整单全 0 → 仍报「没有可开单的明细」
// 用法：node lab/d535_wb_zero_settle.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load');
require('./lossfix').auto();   // 问055～057：亏损闸算不出即送领导，造数补带成本底货，断言不动
const { load, S, as } = L;
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' };
const clone = x => JSON.parse(JSON.stringify(x));
const T = new Date(Date.now() - 3600000);
const PAN = { cat: '盘螺', spec: 'Φ6', pieces: 0, weight: 8, quotePrice: 3300 };
const LW = { cat: '螺纹钢', spec: 'Φ32×12000', pieces: 40, weight: 4.998, quotePrice: 3150 };
const itemsAfterFold = (lw) => [
  { spec: 'Φ6', cat: '盘螺', weight: 0, planWeight: 8, pieces: 0, quotePrice: 3300, salePrice: 3300 },
  { spec: 'Φ32×12000', cat: '螺纹钢', weight: lw, planWeight: 4.998, pieces: 40, quotePrice: 3150, salePrice: 3150 }
];
function seed(orderExtra, items, planRows) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [Object.assign({}, U)];
  S.orders = [Object.assign({ _id: 'o1', code: 'TH-o1', mode: 'out', date: '2026-09-02', voided: false, party: '客户甲', customerName: '客户甲', salesOpenid: 'o-s', orgUnit: '公司领导', createTime: T,
    exported: true, totalWeight: items.reduce((a, x) => a + x.weight, 0), items: items, wenxiBills: [], logs: [], wbConfirmed: true }, orderExtra)];
  S.plans = [{ _id: 'p1', code: 'JH-p1', schemeCode: 'JH-p1', status: 'approved', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '公司领导', customerName: '客户甲',
    rows: planRows || [PAN, LW], totalWeight: 12.998, createTime: T, orderId: 'o1' }];
  ['requests', 'counters', 'oplogs', 'exports', 'notices', 'config', 'prices', 'millstock'].forEach(k => { S[k] = S[k] || []; });
}
const api = load('cloudfunctions/api/index.js');
const call = async (a, d) => { as(U._openid); return api.main(Object.assign({ action: a }, d || {})); };
// 用线上前端真本走：下发 → 展开开单面板 → 点开单；返回 { toast, sent, res }
async function viaFrontEnd() {
  const dialogs = [], toasts = [], sent = [];
  const pg = mkPage('pages/planexport/index.js', { me: U, modal: x => dialogs.push(x), alert: () => {},
    call: async (a, d) => {
      if (a === 'qPlans') { as(U._openid); const r = await api.main({ action: 'qPlans', status: d.status }); return r.ok ? r.data : []; }
      if (a === 'issueSaleBill') { sent.push(clone(d)); const r = await call('issueSaleBill', d); if (!r.ok) { const e = new Error(r.msg || '失败'); throw e; } return r.data || r; }
      return [];
    } });
  global.wx.showToast = o => toasts.push(o && o.title);
  pg.load();
  await new Promise(r => setTimeout(r, 80));
  const card = (pg.data.list || [])[0];
  if (!card) return { err: '没有卡片', toasts, sent };
  pg.exportSale({ currentTarget: { dataset: { i: 0 } } });
  const rowsShown = clone(pg.data.saleRows || []);
  pg.doSale({ currentTarget: { dataset: { f: 'xlsx' } } });
  if (dialogs[0] && dialogs[0].success) { dialogs[0].success({ confirm: true }); }
  await new Promise(r => setTimeout(r, 120));
  return { card, rowsShown, toasts, sent, dialog: dialogs[0] };
}
(async () => {
  console.log('【d535】实发 0 吨的单从下发开到结算');

  console.log('\nA 库管改定过（wbKeeperFixed=true）：盘螺 0、螺纹钢 4.998');
  seed({ wbKeeperFixed: true }, itemsAfterFold(4.998));
  let r = await viaFrontEnd();
  ok(r.card && r.rowsShown.length === 1 && r.rowsShown[0].spec === 'Φ32×12000' && r.rowsShown[0].wText === '4.998' && r.rowsShown[0].pText === '3150', '开单面板只有螺纹钢一行 4.998 × 3150（实际 ' + JSON.stringify(r.rowsShown && r.rowsShown.map(x => [x.spec, x.wText, x.pText])) + '）');
  ok(!(r.toasts || []).some(t => /没填/.test(t || '')), '前端 badCount 没拦（toast：' + JSON.stringify(r.toasts) + '）');
  ok(r.sent && r.sent.length === 1, '前端把开单请求发出去了');
  let o = S.orders[0];
  ok(o.saleSettleStatus === 'settled', '服务端开单成功（saleSettleStatus ' + o.saleSettleStatus + '）');
  let pan = o.items.filter(x => x.spec === 'Φ6')[0], lw = o.items.filter(x => x.spec === 'Φ32×12000')[0];
  ok(pan && pan.weight === 0 && pan.saleAmount === 0 && pan.priceDiff === 0 && pan.salePrice === 3300 && pan.quotePrice === 3300, '落库盘螺 weight 0 / saleAmount 0 / priceDiff 0 / 价取原报价 3300（' + JSON.stringify(pan) + '）');
  ok(lw && lw.weight === 4.998 && lw.saleAmount === 15743.7 && lw.salePrice === 3150, '落库螺纹钢 4.998 吨、金额 15743.7（' + (lw && lw.saleAmount) + '）');
  ok(o.totalWeight === 4.998 && o.totalSale === 15743.7, '合计吨 4.998、合计金额 15743.7（' + o.totalWeight + ' / ' + o.totalSale + '）');

  console.log('\nB 盖章单路径（wbKeeperFixed 假，盖章单明确写 盘螺 0）');
  seed({ warehouseBills: [{ truck: '', rows: [{ spec: 'Φ6', weight: 0, pieces: 0 }, { spec: 'Φ32×12000', weight: 4.998, pieces: 40 }] }] }, itemsAfterFold(4.998));
  r = await viaFrontEnd();
  o = S.orders[0];
  ok(r.rowsShown && r.rowsShown.length === 1 && !(r.toasts || []).some(t => /没填/.test(t || '')), '前端只一行、不被拦（toast：' + JSON.stringify(r.toasts) + '）');
  pan = o.items.filter(x => x.spec === 'Φ6')[0]; lw = o.items.filter(x => x.spec === 'Φ32×12000')[0];
  ok(o.saleSettleStatus === 'settled' && pan.weight === 0 && pan.saleAmount === 0 && lw.weight === 4.998 && o.totalSale === 15743.7 && o.totalWeight === 4.998, '开单成功：盘螺 0 吨 0 元、螺纹钢 4.998、合计 15743.7 / 4.998');

  console.log('\nC 老前端按计划量（盘螺 8×3300）直接调开单，盖章单盘螺实发 0');
  seed({ warehouseBills: [{ truck: '', rows: [{ spec: 'Φ6', weight: 0, pieces: 0 }, { spec: 'Φ32×12000', weight: 4.998, pieces: 40 }] }] }, itemsAfterFold(4.998));
  let x = await call('issueSaleBill', { id: 'o1', rows: [{ spec: 'Φ6', weight: 8, price: 3300 }, { spec: 'Φ32×12000', weight: 4.998, price: 3150 }] });
  o = S.orders[0]; pan = o.items.filter(y => y.spec === 'Φ6')[0];
  ok(x.ok && pan.weight === 0 && pan.saleAmount === 0 && o.totalWeight === 4.998 && o.totalSale === 15743.7, '开单成功且不采信 8 吨：盘螺仍 0 吨 0 元，合计 4.998 / 15743.7');

  console.log('\n反证 D 盖章单上根本没有盘螺这个规格（只写了螺纹钢）→ 仍拦');
  seed({ warehouseBills: [{ truck: '', rows: [{ spec: 'Φ32×12000', weight: 4.998, pieces: 40 }] }] }, itemsAfterFold(4.998));
  x = await call('issueSaleBill', { id: 'o1', rows: [{ spec: 'Φ6', weight: 8, price: 3300 }, { spec: 'Φ32×12000', weight: 4.998, price: 3150 }] });
  ok(!x.ok && /库房盖章出库单上没有：Φ6/.test(x.msg || ''), '仍报「库房盖章出库单上没有：Φ6」（' + x.msg + '）');
  ok(S.orders[0].saleSettleStatus !== 'settled', '没开成');

  console.log('\n反证 E 实发>0 没填价 → 仍拦');
  seed({ wbKeeperFixed: true }, itemsAfterFold(4.998));
  x = await call('issueSaleBill', { id: 'o1', rows: [{ spec: 'Φ32×12000', weight: 4.998, price: 0 }] });
  ok(!x.ok && S.orders[0].saleSettleStatus !== 'settled', '螺纹钢实发 4.998 吨不填价：被拦（' + x.msg + '）');
  seed({ wbKeeperFixed: true }, itemsAfterFold(4.998));
  x = await call('issueSaleBill', { id: 'o1', rows: [{ spec: 'Φ6', weight: 0, price: 3300 }] });
  ok(!x.ok && /没填吨数或单价|没有可开单的明细/.test(x.msg || '') && S.orders[0].saleSettleStatus !== 'settled', '只给盘螺 0 吨、螺纹钢（实发 4.998）没给：被拦（' + x.msg + '）');

  console.log('\n反证 F 整单全 0 → 仍报没有可开单的明细');
  seed({ wbKeeperFixed: true }, itemsAfterFold(0).map(i => i));
  x = await call('issueSaleBill', { id: 'o1', rows: [] });
  ok(!x.ok && /没有可开单的明细/.test(x.msg || ''), '空明细：' + x.msg);
  x = await call('issueSaleBill', { id: 'o1', rows: [{ spec: 'Φ6', weight: 0, price: 3300 }, { spec: 'Φ32×12000', weight: 0, price: 3150 }] });
  ok(!x.ok && /没有可开单的明细/.test(x.msg || '') && S.orders[0].saleSettleStatus !== 'settled', '全 0 行：' + x.msg);

  console.log(bad ? '\n❌ d535 有 ' + bad + ' 处不对' : '\n✅ d535 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ 异常：' + (e && e.stack || e)); process.exit(1); });
