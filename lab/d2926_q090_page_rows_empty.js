// d2926 · 2026-10-19 问090：每日指导价页——rows 为空不再整卡消失；老批次（只有 bands）退回旧行；AI 关闭才不显示；点组开半屏、关半屏
const path = require('path'), fs = require('fs'), cp = require('child_process');
const F = require('./g090_fix');
const PB = require(path.join(F.A, 'priceband.js')), BC = require(path.join(F.A, 'bandcard.js'));
const AIU = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'ai.js'));
const BANDU = require(path.join(__dirname, '..', 'miniprogram', 'pages', 'prices', 'band.js'));
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const bands = () => [F.S8, F.S12, F.S16].map(s => PB.priceBand(F.prices(), s, F.DAY, 5));
const card = () => BC.build({ bands: bands(), stock: F.stock(), orders: F.orders(), prices: F.prices(), day: F.DAY });
const done = () => { console.log(bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（共 ' + n + ' 项）'); process.exit(bad ? 1 : 0); };


global.Page = o => { global.__P = o; }; global.Component = () => {}; global.getApp = () => ({ globalData: {} }); global.getCurrentPages = () => [];
global.wx = { getStorageSync: () => '', setStorageSync() {}, getSystemInfoSync: () => ({}), getAccountInfoSync: () => ({ miniProgram: {} }), cloud: { callFunction() { return Promise.reject(new Error('x')); } }, showToast() {}, showModal() {}, navigateTo() {}, stopPullDownRefresh() {}, getStorage() {}, canIUse: () => true, getWindowInfo: () => ({}), getDeviceInfo: () => ({}), getAppBaseInfo: () => ({}) };
require(path.join(__dirname, '..', 'miniprogram', 'pages', 'prices', 'index.js'));
const P = global.__P;
const mkThis = () => { const t = { data: JSON.parse(JSON.stringify(P.data)), setData(o) { Object.assign(this.data, o); } }; Object.keys(P).forEach(k => { if (typeof P[k] === 'function') t[k] = P[k]; }); return t; };
const run = async d => { AIU.daily = () => Promise.resolve(d); const t = mkThis(); t.loadAi(); await new Promise(r => setTimeout(r, 20)); return t; };
(async () => {
  const full = Object.assign({ genText: '10-17 06:30', stale: false }, { bandCard: card(), bands: [] });
  let t = await run(full);
  ok(t.data.bd && t.data.bd.groups.length === 3 && !t.data.aiBand, '1 有预判卡：三组都出，旧行不出');
  ok(t.data.bd.groups[2].insuf.length === 1 && t.data.bd.groups[2].insuf[0].cells[0].v === '2' && t.data.bd.groups[2].insuf[0].cells[1].v === '3', '2 数据不足帧：Φ16 写「已有发布日 2 期、出区间至少 3 期」');
  t = await run({ genText: '10-17 06:30', bandCard: { day: F.DAY, head: '暂无挂牌价', groups: [] }, bands: [] });
  ok(t.data.bd && t.data.bd.groups.length === 0 && t.data.bd.head === '暂无挂牌价', '3 rows 为空（没有任何组）：卡不消失，结论照出');
  const allIns = BC.build({ bands: [PB.priceBand(F.prices(), F.S16, F.DAY, 5)], stock: F.stock(), orders: [], prices: F.prices(), day: F.DAY });
  t = await run({ genText: 'x', bandCard: allIns, bands: [] });
  ok(t.data.bd && t.data.bd.groups.length === 1 && !t.data.bd.groups[0].hasBar && t.data.bd.groups[0].insuf.length === 1, '4 全部不足 3 期：卡不消失，只出「数据不足」行（原来整卡消失）');
  t = await run({ genText: 'x', bands: [{ spec: 'Φ12×9000', low: 3210, high: 3280, trend: '震荡', n: 20 }] });
  ok(!t.data.bd && t.data.aiBand && t.data.aiBand.rows.length === 1, '5 老批次只有 bands：退回旧行');
  t = await run(null);
  ok(!t.data.bd && !t.data.aiBand, '6 AI 关闭（取不到）：不显示');
  // 半屏
  t = await run(full);
  t.openBd({ currentTarget: { dataset: { i: 0 } } });
  ok(t.data.bdSheet && t.data.bdSheet.title === '高线 Φ8 mm' && t.data.bdSheet.px.length === 3 && t.data.bdSheet.cells.length === 6 && /^data:image\/svg\+xml;base64,/.test(t.data.bdSheet.chart), '7 点高线组：开半屏，标题「高线 Φ8 mm」、三情形加三命中共六格、折线图');
  // 六格逐个钉死（问1081-38-13；band.js 第 123 行起）：前三格＝预判三项（近5期平均变动、预计变动、把握），后三格＝三项命中（近20期区间命中、方向命中、同向期数）；本夹具下的值：
  //   近5期平均变动「—」（夹具无 drift，不是 0）；预计变动「+25.00」pos；把握「1.12」；近20期区间命中「18/18」；方向命中「18/18」；同向期数「5/5」
  { const c = t.data.bdSheet.cells.map(x => [x.k, x.u, x.v, x.cls].join('|')); const want = ['近5期平均变动|（元/吨）|—|', '预计变动|（元/吨）|+25.00|pos', '把握|（z值）|1.12|', '近20期区间命中|（次）|18/18|', '方向命中|（次）|18/18|', '同向期数|（期）|5/5|'];
    ok(JSON.stringify(c) === JSON.stringify(want), '7b 半屏六格逐个钉死：' + c.join(' ； ')); }
  t.closeBd();
  ok(t.data.bdSheet === null, '8 关半屏');
  t.openBd({ currentTarget: { dataset: { i: 9 } } });
  ok(!t.data.bdSheet, '9 点到不存在的组不开半屏');
  // 反证：旧写法（rows 为空就置空）在第 4 项场景下会让卡消失
  const oldRows = BANDU.bandRows([]).slice(0, 6);
  ok(oldRows.length === 0, '10 反证：旧逻辑 rows 为空 → aiBand=null 整卡消失，第 3、4 项正是防它');
  done();
})();
