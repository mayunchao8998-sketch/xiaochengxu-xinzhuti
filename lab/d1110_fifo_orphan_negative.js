// d1110 · 利润页裸负吨不再整页抛错（2026-10-09）
// Codex 口径：「找不到原交易则待核，不凭空生成成本」。负吨行没有 correctsCode（引擎 NEG_QTY）或原单不存在（CORR_ORPHAN）：
//   该行不进 FIFO 成本，计入待核（条数 / 吨数），其余照常算；别的异常（BAD_DATE 等）仍整页不出数。
// 手算样例：入 10 吨 @3000（已结算 30,000 元）、裸负 −2（无 correctsCode）、出 5 吨
//   → 不抛错；出库 cogs = 5 × 3000 = 15,000 元；在库层剩 5 吨；待核 1 条 2 吨。
// 变异：把页面兜底改回「有 issues 就 throw」，同样断言必须转红。
// 镜像：shared/fifo.js 的各份生成镜像去掉生成头后逐字一致；price.js 各份镜像逐字一致（aitrade 去生成头）。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 60));

const SPEC = 'Φ14×9000';
const ORDERS = [
  { _id: 'in1', code: 'RK-1', mode: 'in', voided: false, date: '2026-09-01', orgUnit: '公司领导',
    items: [{ spec: SPEC, weight: 10, settled: true, costPrice: 3000, costAmount: 30000 }] },
  { _id: 'neg1', code: 'RK-2', mode: 'in', voided: false, date: '2026-09-02', orgUnit: '公司领导',   // 裸负：无 correctsCode
    items: [{ spec: SPEC, weight: -2, settled: true, costPrice: 3000, costAmount: -6000 }] },
  { _id: 'out1', code: 'CK-1', mode: 'out', wxStatus: 'done', voided: false, date: '2026-09-05', orgUnit: '公司领导',
    items: [{ spec: SPEC, weight: 5, saleAmount: 17500 }] }
];
const ME = { _id: 'bT', _openid: 'o-bT', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' };

// 变异：读页面源码时把兜底换回「全部 issues 都 throw」
const PROFIT = path.join(ROOT, 'miniprogram/pages/profit/index.js');
const FALLBACK = '.filter(x => !ORPHAN[x && x.code])';
function withMutant(on, fn) {
  const orig = fs.readFileSync;
  if (on) fs.readFileSync = function (f, enc) {
    const s = orig.apply(fs, arguments);
    if (path.resolve(String(f)) !== PROFIT) return s;
    if (String(s).indexOf(FALLBACK) < 0) throw new Error('变异锚点没找到');
    return String(s).split(FALLBACK).join('.filter(x => true)');
  };
  return Promise.resolve().then(fn).finally(() => { fs.readFileSync = orig; });
}

async function run(orders) {
  globalThis.wx = globalThis.wx || {};
  globalThis.wx._store = { user_role: 'boss' };
  const call = async (a) => {
    if (a === 'qOrders') return JSON.parse(JSON.stringify(orders));
    if (a === 'qPrices') return [];
    return null;
  };
  const pg = mkPage('pages/profit/index.js', { call, alert: () => {}, me: Object.assign({}, ME), fetchMe: async () => Object.assign({}, ME) });
  pg.onLoad && pg.onLoad({});
  pg.onShow(); await flush();
  pg.onHide && pg.onHide();
  return pg;
}
function checks(pg, tag) {
  const FIFO = require(path.join(ROOT, 'miniprogram/utils/fifo.js'));
  const f = pg._stock && pg._stock.fifo;
  const s = f ? FIFO.fifoSum(f) : null;
  const bal = (pg._stock || []).reduce((n, x) => n + x.balMilli, 0);
  const r = [];
  r.push([!pg.data.error, tag + '不抛错（error=' + JSON.stringify(pg.data.error) + '）']);
  r.push([!!s && s.cogsFen === 1500000, tag + '出库 cogs = 15,000 元（' + (s ? s.cogsFen / 100 : '无') + '）']);
  r.push([bal === 5000, tag + '在库层剩 5 吨（' + bal / 1000 + '）']);
  r.push([pg.data.pendN === 1 && pg.data.pendW === '2.000', tag + '待核 1 条 2 吨（' + pg.data.pendN + ' 条 ' + pg.data.pendW + ' 吨）']);
  return r;
}

(async function () {
  console.log('\n【d1110】利润页裸负吨 → 待核，不整页抛错');

  console.log('\ns1 手算样例（入 10@3000、裸负 −2、出 5）');
  const pg = await run(ORDERS);
  checks(pg, '').forEach(x => ok(x[0], x[1]));

  console.log('\ns2 原单不存在的负吨订正（CORR_ORPHAN）同样待核');
  const o2 = JSON.parse(JSON.stringify(ORDERS));
  o2[1].correctsCode = 'RK-不存在';
  const pg2 = await run(o2);
  ok(!pg2.data.error && pg2.data.pendN === 1 && pg2.data.pendW === '2.000', 'CORR_ORPHAN 待核 1 条 2 吨、不抛错（' + JSON.stringify([pg2.data.error, pg2.data.pendN, pg2.data.pendW]) + '）');

  console.log('\ns3 别的异常照旧整页不出数（BAD_DATE）');
  const o3 = JSON.parse(JSON.stringify(ORDERS));
  o3.push({ _id: 'bd', code: 'RK-9', mode: 'in', voided: false, date: '2026-13-40', items: [{ spec: SPEC, weight: 1 }] });
  const pg3 = await run(o3);
  ok(/未能识别/.test(pg3.data.error) && /BAD_DATE/.test(pg3.data.error) && !/NEG_QTY/.test(pg3.data.error), 'BAD_DATE 仍拦且不把 NEG_QTY 列进原因（' + pg3.data.error + '）');

  console.log('\ns4 没有负吨：待核为 0、不显示');
  const pg4 = await run(ORDERS.filter(o => o._id !== 'neg1'));
  ok(!pg4.data.error && pg4.data.pendN === 0, '待核 0（' + pg4.data.pendN + '）');
  const wxml = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/profit/index.wxml'), 'utf8');
  // 问1166：标题由「待核」改「缺原单」（旧：/wx:if="\{\{pendN\}\}">待核</），并加不得出现「待核」
  ok(/wx:if="\{\{pendN\}\}"><text class="ic warn"><\/text>缺原单</.test(wxml) && !/>待核</.test(wxml) && /<text class="xk">条数<\/text><text class="xv">\{\{pendN\}\}<\/text>/.test(wxml) && /<text class="xk">吨数<\/text><text class="xv">\{\{pendW\}\}<\/text>/.test(wxml), 'wxml：待核用现有 glabel / 数格（条数、吨数），无「·」串');

  console.log('\ns5 变异：兜底改回 throw，应转红');
  await withMutant(true, async () => {
    const m = await run(ORDERS);
    const r = checks(m, '[变异] ');
    const red = r.filter(x => !x[0]).length;
    r.forEach(x => console.log('    ' + (x[0] ? '·' : '✗') + ' ' + x[1]));
    ok(red > 0, '变异下断言转红（' + red + ' 条红）');
  });

  console.log('\ns6 镜像一致');
  const strip = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/^\/\/ 生成文件，禁止手改：[^\n]*\n/, '');
  const fifoMir = ['miniprogram/utils/fifo.js', 'cloudfunctions/api/fifo.js', 'cloudfunctions/ai/fifo.js', 'cloudfunctions/dailyExportMail/fifo.js', 'cloudfunctions/settle/fifo.js', 'cloudfunctions/export/fifo.js', 'cloudfunctions/aitrade/runtime/fifo.js'];
  const base = strip('shared/fifo.js');
  ok(fifoMir.every(f => strip(f) === base), 'fifo.js 七份镜像与 shared 正本逐字一致（去生成头）');
  const priceMir = ['cloudfunctions/api/price.js', 'cloudfunctions/ai/price.js', 'cloudfunctions/dailyExportMail/price.js', 'cloudfunctions/settle/price.js', 'cloudfunctions/export/price.js', 'cloudfunctions/aitrade/runtime/price.js'];
  const pb = strip('miniprogram/utils/price.js');
  ok(priceMir.every(f => strip(f) === pb), 'price.js 六份镜像与正本逐字一致（去生成头）');
  const FIFO = require(path.join(ROOT, 'shared/fifo.js'));
  const lc = (it) => ({ amount: Number(it.costAmount || 0), priced: true, settled: true });
  const sums = ['shared/fifo.js'].concat(fifoMir).map(f => { const F = require(path.join(ROOT, f)); const R = F.fifoBuild(JSON.parse(JSON.stringify(ORDERS)), lc); return JSON.stringify([F.fifoSum(R).cogsFen, R.issues.map(x => x.code)]); });
  ok(sums.every(x => x === sums[0]) && sums[0] === JSON.stringify([1500000, ['NEG_QTY']]), '八份引擎跑同一样例结果一致（' + sums[0] + '）');
  void FIFO;

  console.log('\n' + (bad ? '❌ d1110 ' + bad + ' 条不过' : '✅ d1110 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
