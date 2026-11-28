// d534 · 2026-10-12 用户真机（JH-202610-009）：闻喜库实发盘螺填 0 吨，提货页卡片仍显示计划 8 吨、合计 12.998
// 改令（只改服务端、线上前端不动）：qPlans 的 enrich 在盖章单已传（wbDone）且出库单 items 非空时，把**下发副本**的 rows[].weight 换成实发、totalWeight 换成实发合计。
// 本演练走真实入口 api.main('qPlans')，再让**未改动的**前端 planexport 页（pages/planexport/index.js 真本，mkPage 加载）吃这份下发，断言卡片行 / 合计 / saleRows。
//   ① wbDone＋盘螺实发 0 → 下发盘螺 weight 0、totalWeight 4.998；前端卡片盘螺行 0.000、卡头 4.998、saleRows 盘螺 planW 0
//   ② wbDone＋全部有实发 → 显示实发
//   ③ 未 wbDone → 下发 rows/totalWeight 与库里计划逐字节一致（深比较，无新增字段）
//   ④ saleRows 对实发 0 规格 planW 0（并列在 ① 里逐项）
//   ⑤ 同规格计划多行：合计只落第一行，前端按规格相加＝实发合计
//   ⑥ 计划有 items 无的规格→0；items 有计划无的规格→追加一行
//   ⑦ 多车摊卡：每张卡只算本车那张单；未传盖章的那车不变
//   ⑧ 只改下发副本：库里计划 / 出库单深比较不变
// 用法：node lab/d534_wb_actual_downlink.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load');
const { load, S, as } = L;
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = { s: { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' } };
const PAN = { cat: '盘螺', spec: 'Φ6', pieces: 0, weight: 8, quotePrice: 3300 };
const LW = { cat: '螺纹钢', spec: 'Φ32×12000', pieces: 40, weight: 4.998, quotePrice: 3150 };
const clone = x => JSON.parse(JSON.stringify(x));
const T = new Date(Date.now() - 3600000);
const ord = (id, items, extra) => Object.assign({ _id: id, code: 'TH-' + id, mode: 'out', voided: false, party: '客户甲', customerName: '客户甲', salesOpenid: 'o-s', orgUnit: '公司领导', createTime: T,
  exported: true, totalWeight: items.reduce((a, x) => a + x.weight, 0), items: items, wenxiBills: [], logs: [] }, extra || {});
const plan = (id, rows, extra) => Object.assign({ _id: id, code: 'JH-' + id, schemeCode: 'JH-' + id, status: 'approved', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '公司领导', customerName: '客户甲',
  rows: rows, totalWeight: Number(rows.reduce((a, x) => a + x.weight, 0).toFixed(3)), createTime: T }, extra || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [Object.assign({}, U.s)];
  S.orders = [
    ord('o1', [{ spec: 'Φ6', weight: 0, pieces: 0, quotePrice: 3300 }, { spec: 'Φ32×12000', weight: 4.998, pieces: 40, quotePrice: 3150 }], { wbConfirmed: true }),
    ord('o2', [{ spec: 'Φ6', weight: 7.9, pieces: 0, quotePrice: 3300 }, { spec: 'Φ32×12000', weight: 4.998, pieces: 40, quotePrice: 3150 }], { wbConfirmed: true }),
    ord('o3', [{ spec: 'Φ6', weight: 8, pieces: 0, quotePrice: 3300 }, { spec: 'Φ32×12000', weight: 4.998, pieces: 40, quotePrice: 3150 }], {}),
    ord('o4', [{ spec: 'Φ32×12000', weight: 4.5, pieces: 20, quotePrice: 3150 }], { wbConfirmed: true }),
    ord('o5', [{ spec: 'Φ32×12000', weight: 4.998, pieces: 40, quotePrice: 3150 }, { spec: 'Φ25×12000', weight: 3, pieces: 20, quotePrice: 3100 }], { wbConfirmed: true }),
    ord('m1', [{ spec: 'Φ6', weight: 0, pieces: 0, quotePrice: 3300 }], { wbConfirmed: true }),
    ord('m2', [{ spec: 'Φ32×12000', weight: 4.998, pieces: 40, quotePrice: 3150 }], {})
  ];
  const LW2 = Object.assign({}, LW, { weight: 2 }), LW3 = Object.assign({}, LW, { weight: 3 });
  S.plans = [
    plan('p1', [PAN, LW], { orderId: 'o1' }),
    plan('p2', [PAN, LW], { orderId: 'o2' }),
    plan('p3', [PAN, LW], { orderId: 'o3' }),
    plan('p4', [LW2, LW3], { orderId: 'o4' }),
    plan('p5', [PAN, LW], { orderId: 'o5' }),
    plan('p6', [PAN, LW], { orderIds: ['m1', 'm2'], trucks: [{ truckNo: '晋A00001', rows: [PAN] }, { truckNo: '晋A00002', rows: [LW] }] })
  ];
  ['requests', 'counters', 'oplogs', 'exports', 'notices', 'config', 'prices', 'millstock'].forEach(k => { S[k] = S[k] || []; });
}
const api = load('cloudfunctions/api/index.js');
async function downlink() {
  as(U.s._openid);
  const r = await api.main({ action: 'qPlans', status: 'approved' });
  if (!r.ok) throw new Error('qPlans 失败：' + JSON.stringify(r));
  return r.data;
}
async function pageOf(cards) {
  const pg = mkPage('pages/planexport/index.js', { me: U.s, call: async (a, d) => (a === 'qPlans' && d.status === 'approved') ? clone(cards) : [] });
  pg.load();
  await new Promise(r => setTimeout(r, 60));
  return pg.data.list || [];
}
const sumBySpec = (rows, sp) => Number(rows.filter(r => r.spec === sp).reduce((a, r) => a + Number(r.weight || 0), 0).toFixed(3));
(async () => {
  console.log('【d534】盖章单已传后 qPlans 下发实发量');
  seed();
  const before = clone({ plans: S.plans, orders: S.orders });
  const cards = await downlink();
  const by = id => cards.filter(c => c._id === id || c._planId === id || c.orderId === id)[0];
  const lst = await pageOf(cards);
  const card = id => lst.filter(c => c._id === id)[0];

  console.log('\n① wbDone＋盘螺实发 0（p1，用户真机那张）');
  const c1 = by('p1');
  ok(c1 && c1.wbDone === true, '服务端判 wbDone 为真');
  ok(sumBySpec(c1.rows, 'Φ6') === 0 && sumBySpec(c1.rows, 'Φ32×12000') === 4.998, '下发 rows：盘螺 0、螺纹钢 4.998（实际 ' + JSON.stringify(c1.rows.map(r => r.weight)) + '）');
  ok(Number(c1.totalWeight) === 4.998, '下发 totalWeight 4.998（实际 ' + c1.totalWeight + '）');
  ok(c1.rows.length === 1 && c1.rows[0].spec === 'Φ32×12000', '改令2：实发 0 的盘螺不在 rows 里（只剩螺纹钢一行）');
  ok(JSON.stringify(c1.zeroRows) === JSON.stringify([{ spec: 'Φ6', cat: '盘螺', planWeight: 8, quotePrice: 3300 }]) && c1.planTotalWeight === 12.998, '盘螺改放并列 zeroRows（planWeight 8、报价 3300），planTotalWeight 12.998');
  const f1 = card('p1');
  ok(f1 && f1.rows.length === 1 && f1.rows[0].wText === '4.998', '前端卡片行：只剩螺纹钢 4.998（实际 ' + (f1 && f1.rows.map(r => r.wText)) + '）');
  ok(f1 && f1.w === '4.998', '前端卡头合计 4.998（实际 ' + (f1 && f1.w) + '）');
  ok(f1 && f1.saleRows.length === 1 && f1.saleRows[0].planW === 4.998, '④ 前端 saleRows 只有螺纹钢一行 planW 4.998，没有 0 吨行（实际 ' + (f1 && JSON.stringify(f1.saleRows.map(r => r.planW))) + '）');
  ok(f1 && f1.cars && f1.rows.every(r => typeof r.car === 'number'), '装车 car 归属仍在');

  console.log('\n② wbDone＋全部有实发（p2：盘螺实发 7.9）');
  const f2 = card('p2');
  ok(f2 && f2.rows[0].wText === '7.900' && f2.rows[1].wText === '4.998' && f2.w === '12.898', '卡片行 7.900 / 4.998，合计 12.898（实际 ' + (f2 && [f2.rows.map(r => r.wText), f2.w]) + '）');
  ok(f2 && f2.saleRows[0].planW === 7.9, 'saleRows 盘螺 planW 7.9');

  console.log('\n③ 未 wbDone（p3）：下发与库里计划逐字节一致');
  const c3 = by('p3');
  const raw3 = before.plans.filter(p => p._id === 'p3')[0];
  ok(c3.wbDone === false, '服务端 wbDone 为假');
  ok(JSON.stringify(c3.rows) === JSON.stringify(raw3.rows), 'rows 逐字节一致');
  ok(c3.totalWeight === raw3.totalWeight && !('planTotalWeight' in c3) && c3.rows.every(r => !('planWeight' in r)), 'totalWeight 一致，且无任何新增字段');
  const f3 = card('p3');
  ok(f3 && f3.rows[0].wText === '8.000' && f3.w === '12.998' && f3.saleRows[0].planW === 8, '前端卡片 8.000 / 合计 12.998 / saleRows planW 8（与改前一致）');

  console.log('\n⑤ 同规格计划多行（p4：计划 螺纹钢 2.0 + 3.0，实发 4.5）');
  const c4 = by('p4');
  ok(c4.rows.length === 1 && c4.rows[0].weight === 4.5 && c4.rows[0].planWeight === 5, '改令2：同规格只留一行，合计 4.5，planWeight＝计划合计 5（实际 ' + JSON.stringify(c4.rows.map(r => r.weight)) + '）');
  ok(sumBySpec(c4.rows, 'Φ32×12000') === 4.5 && Number(c4.totalWeight) === 4.5, '按规格相加＝4.5，totalWeight 4.5');
  const f4 = card('p4');
  ok(f4 && f4.saleRows.length === 1 && f4.saleRows[0].planW === 4.5 && f4.w === '4.500', '前端 saleRows 一行 planW 4.5，卡头 4.500');

  console.log('\n⑥ 计划有 items 无 / items 有计划无（p5：计划 盘螺+螺纹钢；items 螺纹钢 4.998 + Φ25 3）');
  const c5 = by('p5');
  ok(sumBySpec(c5.rows, 'Φ6') === 0 && c5.rows.every(r => r.spec !== 'Φ6') && c5.zeroRows.some(r => r.spec === 'Φ6'), '计划有、items 没有的规格（盘螺）不在 rows，放 zeroRows');
  const ex = c5.rows.filter(r => r.spec === 'Φ25×12000')[0];
  ok(ex && ex.weight === 3 && ex.planWeight === 0 && ex.quotePrice === 3100, 'items 有、计划没有的规格追加一行（weight 3、报价取 items 3100）');
  ok(Number(c5.totalWeight) === 7.998, 'totalWeight＝items 合计 7.998（实际 ' + c5.totalWeight + '）');

  console.log('\n⑦ 多车摊卡（p6：车1 盘螺 m1 已传实发 0；车2 螺纹钢 m2 未传）');
  const m1 = cards.filter(c => c._id === 'm1')[0], m2 = cards.filter(c => c._id === 'm2')[0];
  ok(m1 && m1.multiCar && m1.rows.length === 0 && m1.zeroRows.length === 1 && Number(m1.totalWeight) === 0, '车1 卡只算本车那张单：盘螺 0、合计 0（实际 ' + (m1 && m1.totalWeight) + '）');
  ok(m2 && JSON.stringify(m2.rows) === JSON.stringify([LW]) && m2.totalWeight === 4.998 && !('planTotalWeight' in m2), '车2 卡（未传盖章）不变，不受车1 影响');
  const fm1 = card('m1');
  ok(fm1 && fm1.w === '0.000' && fm1.rows.length === 0 && fm1.saleRows.length === 0, '前端车1 卡头 0.000、无行、无 saleRows，不报错');

  console.log('\n⑧ 只改下发副本，不写库');
  ok(JSON.stringify(clone({ plans: S.plans, orders: S.orders })) === JSON.stringify(before), '库里计划 / 出库单深比较不变');

  console.log(bad ? '\n❌ d534 有 ' + bad + ' 处不对' : '\n✅ d534 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ 异常：' + (e && e.stack || e)); process.exit(1); });
