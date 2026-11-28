// d1765 · 2026-10-11 老板终定（依 09-29 原话「在库成本改先进先出，全小程序含 AI」）：在库货值、库存均价改先进先出（FIFO）。
//   口径：在库货值＝未耗尽入库层 Σ（剩余吨×该层进价）；均价＝货值÷有价吨；卖光后均价＝最后耗尽层的进价；
//         未来入库不算；超卖→待核（over 含义不变）；无价吨不进货值、列 unpricedW；同日进出记 dayAssumedW；订正记 corrPendW。
//   八个消费面同数：看板 js、库存页、台账页（pages/list 同一 stockRemain）、每日简报、周报、导出库存台账、导出 exportCore 口径、AI core。
//   反证：把 stockRemain 换回移动加权，案例 1、2、6 必须红。
// 用法：node lab/d1765_inventory_fifo.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D1763_MUT ? JSON.parse(process.env.D1763_MUT) : null;
if (MUT) {
  const M = require('module'), js = M._extensions['.js'];
  M._extensions['.js'] = function (mod, filename) {
    const fp = filename.replace(/\\/g, '/');
    const hit = MUT.list.filter(m => fp.endsWith(m.file));
    if (!hit.length) return js(mod, filename);
    let t = fs.readFileSync(filename, 'utf8');
    for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file + ' ' + m.from.slice(0, 60)); process.exit(3); } t = t.split(m.from).join(m.to); }
    mod._compile(t, filename);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const XLSX = require('xlsx-js-style');
const L = require('./load');
const { load, stub, S, as } = L;
const { mkPage } = require('./mpload');
const ROOTP = path.join(__dirname, '..');
const R = {}; let bad = 0;
const ok = (id, c, m) => { if (R[id] === undefined) R[id] = true; R[id] = R[id] && !!c; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const sh = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const U = { b: { _id: 'b', _openid: 'o-b', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' } };
const K = { A: 'Φ12×9000', B: 'Φ14×9000', C: 'Φ16×9000', D: 'Φ18×9000', E: 'Φ20×9000', F: 'Φ22×9000', G: 'Φ25×9000' };
function seed() {
  const T0 = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [Object.assign({}, U.b)];
  const base = { voided: false, party: '建龙供应商甲', truck: '晋M12345', createTime: T0, warehouse: '一号库' };
  const inn = (id, d, spec, w, c, extra) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: d, totalWeight: w, totalPieces: 1,
    items: [Object.assign({ spec: spec, weight: w, pieces: 1 }, c ? { settled: true, costPrice: c, costAmount: c * w } : {})] }, base, extra || {});
  const out = (id, d, spec, w) => ({ _id: id, code: 'CK-' + id, mode: 'out', voided: false, wbConfirmed: true, date: d, party: '客户甲', customerName: '客户甲', truck: '晋A00001', salesOpenid: 'o-s', orgUnit: '公司领导',
    totalWeight: w, exported: true, payStatus: 'paid', items: [{ spec: spec, weight: w, pieces: 1, salePrice: 5000, saleAmount: w * 5000 }], wenxiBills: [], logs: [], createTime: T0 });
  S.orders = [
    // A 案例 1：进 10@3000、进 10@4000、出 10 → 40000／4000
    inn('a1', sh(-12), K.A, 10, 3000), inn('a2', sh(-9), K.A, 10, 4000), out('a3', sh(-6), K.A, 10),
    // B 案例 3：卖光 → 均价＝最后耗尽层（4000），货值 0
    inn('b1', sh(-12), K.B, 10, 3000), inn('b2', sh(-9), K.B, 10, 4000), out('b3', sh(-6), K.B, 20),
    // C 案例 4：未来入库不算
    inn('c1', sh(-10), K.C, 10, 3000), inn('c2', sh(5), K.C, 10, 9000),
    // D 超卖
    inn('d1', sh(-8), K.D, 10, 3000), out('d2', sh(-4), K.D, 15),
    // E 无价
    inn('e1', sh(-8), K.E, 10, 3000), inn('e2', sh(-7), K.E, 10),
    // F 同日进出
    inn('f1', sh(-3), K.F, 10, 3000), out('f2', sh(-3), K.F, 4),
    // G 订正
    inn('g1', sh(-10), K.G, 10, 3000), inn('g2', sh(-2), K.G, -4, 3000, { correctsCode: 'RK-g1' })];
  S.prices = [];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['requests', 'counters', 'oplogs', 'exports', 'plans', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'uc_week_snap', 'weekly_reports'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
// 手算：net 净结存、cost 在库货值（元）、avg 均价（null＝待核或无）、uw 无价吨、over 超卖吨、day 同日假设、corr 订正待核
const HAND = {
  A: { net: 10, cost: 40000, avg: 4000, uw: 0, over: 0 },
  B: { net: 0, cost: 0, avg: 4000, uw: 0, over: 0 },
  C: { net: 10, cost: 30000, avg: 3000, uw: 0, over: 0 },
  D: { net: -5, cost: 0, avg: null, uw: 0, over: 5 },
  E: { net: 20, cost: 30000, avg: 3000, uw: 10, over: 0 },
  F: { net: 6, cost: 18000, avg: 3000, uw: 0, over: 0, day: 4 },
  G: { net: 6, cost: 18000, avg: 3000, uw: 0, over: 0 }
};
const api = load('cloudfunctions/api/index.js');
const exFn = load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF] });
const files = {};
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const callAs = who => async (a, d) => { as(U[who]._openid); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x || !x.ok) throw new Error((x && x.msg) || '失败'); return x.data; };
const W = globalThis.wx;
W.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }), fields: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }) }), in: function () { return this; } });
W.pageScrollTo = () => {};
W.getDeviceInfo = () => ({ platform: 'ios', benchmarkLevel: 50 });
async function page(rel) {
  seed();
  W._store = { user_role: 'boss' };
  let pending = 0;
  const c0 = callAs('b');
  const call = async (a, d) => { pending++; try { return await c0(a, d); } finally { pending--; } };
  const pg = mkPage(rel, { call: call, alert: () => {}, askNotice: async () => true, me: Object.assign({}, U.b), fetchMe: async () => Object.assign({}, U.b) });
  pg.onLoad && pg.onLoad({}); pg.onShow && pg.onShow();
  const end = Date.now() + 8000; let idle = 0;
  while (idle < 3) { await new Promise(r => setImmediate(r)); idle = pending === 0 ? idle + 1 : 0; if (Date.now() > end) throw Error('页面云调用没排空：' + rel); }
  pg.onHide && pg.onHide();
  return pg;
}
const findKey = (o, key, seen) => { if (!o || typeof o !== 'object') return undefined; seen = seen || new Set(); if (seen.has(o)) return undefined; seen.add(o); if (Array.isArray(o[key])) return o[key]; for (const v of Object.values(o)) { const r = findKey(v, key, seen); if (r) return r; } return undefined; };
const n = v => Number(String(v === undefined || v === null ? '' : v).replace(/,/g, '')) || 0;
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 0.0015;
const nearM = (a, b) => Math.abs(Number(a) - Number(b)) < 0.006;
const surf = {};   // 面 → { 规格组: {cost, avg} }
const put = (face, g, cost, avg) => { (surf[face] = surf[face] || {})[g] = { cost: cost, avg: avg }; };

async function main() {
  // 面 1：库存页
  { const pg = await page('pages/inventory/index.js');
    const specs = [].concat.apply([], (pg.data.houses || []).map(h => h.specs || []));
    Object.keys(K).forEach(g => { const s = specs.find(x => x.spec === K[g]); if (s) put('库存页', g, n(s.amt), s.avg === '' || s.avg === '待核' ? null : n(s.avg)); }); }
  // 面 2：看板 js
  { const pg = await page('pages/stock/index.js');
    const rows = findKey(pg.data, 'costRows') || [];
    Object.keys(K).forEach(g => { const r = rows.find(x => x.spec === K[g]); if (r) put('看板', g, n(r.amt) * 10000, r.avg === '待定价' ? null : n(r.avg)); }); }
  seed();
  const P = require(path.join(ROOTP, 'miniprogram/utils/price.js'));
  const KP = require(path.join(ROOTP, 'miniprogram/utils/kpi.js'));
  // 面 3：台账页（pages/list 直接用 utils/price.js 的 stockRemain，无自己的算法）
  { const rem = P.stockRemain(S.orders, []); Object.keys(K).forEach(g => { const r = rem[P.specKey(K[g])]; if (r) put('台账页', g, r.cost, r.pricedW > 0 ? r.cost / r.pricedW : null); }); }
  // 面 4：每日简报（只对 A 单规格汇总：把其余规格单据剔掉）
  { const B = require(path.join(ROOTP, 'miniprogram/utils/brief.js'));
    const b = B.buildBrief(S.orders.filter(o => (o.items || []).some(it => it.spec === K.A)), [], {}, today);
    put('简报', 'A', b.stock.cost, null); }
  // 面 5：周报
  { const WR = require(path.join(ROOTP, 'cloudfunctions/api/weeklyreport.js'));
    const src = rows => ({ complete: true, stable: true, rows });
    Object.keys(K).forEach(g => {
      const os = S.orders.filter(o => (o.items || []).some(it => it.spec === K[g]));
      const r = WR.build({ sources: { orders: src(os), prices: src([]), plans: src([]), users: src(S.users), millstock: src([]) }, today: today, asOfMs: Date.now(), period: { kind: 'custom', start: sh(-6), end: today } });
      if (r && r.ready) put('周报', g, r.inventory.bookValueFen / 100, null);
      if (r && r.ready && g === 'F') { const I = r.inventory; ok('C5.周报同日', I.dayAssumedMilli === 4000 && I.bookValueFen === 1800000, '周报同日假设 ' + I.dayAssumedMilli / 1000 + ' 吨、货值 ' + I.bookValueFen / 100); } }); }
  // 面 6：导出库存台账
  { as(U.b._openid);
    const r = await exFn.main({ type: 'ledger', start: sh(-30), end: today });
    if (r && r.ok) { const wb = XLSX.read(files[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' }); const aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
      const hd = aoa[3] || [], ci = nm => hd.indexOf(nm);
      // 问448：台账没有均价列了，按先进先出批次行取数：货值＝批次成本之和，进价＝各批同价时的那个价
      ok(hd.join('|').indexOf('均价') < 0, 'C7.导出台账表头没有均价列');
      Object.keys(K).forEach(g => { const ri = aoa.findIndex(x => x[1] === K[g]); if (ri >= 0) { const lots = []; for (let q = ri + 1; q < aoa.length && /^　第\d+批/.test(String(aoa[q][1])); q++) lots.push(aoa[q]);
        const ps = lots.map(x => x[ci('该批进价（元/吨）')]).filter((v, i, ar) => ar.indexOf(v) === i);
        put('导出台账', g, lots.reduce((t, x) => t + Number(x[ci('在库成本（元）')] || 0), 0), ps.length === 1 && ps[0] !== '待核' ? n(ps[0]) : null); } }); } }
  // 面 7：exportCore 同口径（dailyExportMail 里的 price.js／kpi.js 副本）
  { const P2 = require(path.join(ROOTP, 'cloudfunctions/dailyExportMail/price.js'));
    const rem = P2.stockRemain(S.orders, []); Object.keys(K).forEach(g => { const r = rem[P2.specKey(K[g])]; if (r) put('exportCore', g, r.cost, r.pricedW > 0 ? r.cost / r.pricedW : null); }); }
  // 面 8：AI core
  { const PA = require(path.join(ROOTP, 'cloudfunctions/ai/price.js')); const core = require(path.join(ROOTP, 'cloudfunctions/ai/core.js'));
    const st = core.stockBySpec(S.orders, PA.expandPrices(S.prices), today);
    Object.keys(K).forEach(g => { const x = st[K[g]]; if (x) put('AI', g, x.cost, x.avg > 0 ? x.avg : null); }); }

  // 案例 1、3、4、5：逐面对手算
  const FACES = ['库存页', '看板', '台账页', '周报', 'exportCore', 'AI'];
  for (const g of Object.keys(HAND)) {
    const h = HAND[g];
    FACES.forEach(f => { const x = surf[f] && surf[f][g]; if (!x) { ok('C1.' + g + '.' + f, h.net === 0, '无此规格行（卖光的规格不出行才对：' + (h.net === 0) + '）'); return; }
      ok('C1.' + g + '.' + f, x.cost === null || nearM(x.cost, h.cost), f + ' ' + K[g] + ' 货值 ' + x.cost + '（手算 ' + h.cost + '）'); });
  }
  ok('C1.A.均价', ['库存页', '看板', '台账页', 'exportCore', 'AI', '导出台账'].every(f => surf[f] && surf[f].A && surf[f].A.avg === 4000), 'A 均价 4000：' + ['库存页', '看板', '台账页', 'exportCore', 'AI', '导出台账'].map(f => f + '=' + (surf[f] && surf[f].A && surf[f].A.avg)).join('／'));
  { const av = P.stockAvg(S.orders.filter(o => o.items[0].spec === K.B), []);
    const kv = KP.avgAsOf(S.orders.filter(o => o.items[0].spec === K.B), [], '9999-12-31');
    ok('C3.B.卖光均价', av[P.specKey(K.B)] === 4000 && kv[P.specKey(K.B)] === 4000, 'B 卖光后均价＝最后耗尽层进价 4000：stockAvg=' + JSON.stringify(av) + '／kpi.avgAsOf=' + JSON.stringify(kv)); }
  ok('C4.C.未来入库', ['库存页', '看板', '台账页', '周报', 'exportCore', 'AI'].every(f => surf[f].C && (surf[f].C.cost === null || nearM(surf[f].C.cost, 30000))), '未来 5 天后的 10 吨@9000 不计入：全部面 C 货值 30000');
  { const r = P.stockRemain(S.orders, []);
    const d = r[P.specKey(K.D)], e = r[P.specKey(K.E)], f = r[P.specKey(K.F)], gg = r[P.specKey(K.G)];
    ok('C5.超卖', d && near(d.over, 5) && nearM(d.cost, 0), '超卖 over=' + (d && d.over) + ' cost=' + (d && d.cost));
    ok('C5.无价', e && near(e.unpricedW, 10) && nearM(e.cost, 30000), '无价 unpricedW=' + (e && e.unpricedW) + ' cost=' + (e && e.cost));
    ok('C5.同日', f && near(f.dayAssumedW, 4) && nearM(f.cost, 18000), '同日 dayAssumedW=' + (f && f.dayAssumedW) + ' cost=' + (f && f.cost));
    ok('C5.订正', gg && nearM(gg.cost, 18000) && near(gg.weight, 6), '订正后 weight=' + (gg && gg.weight) + ' cost=' + (gg && gg.cost)); }
  // 案例 6：八面同数（A 规格货值、均价）
  { const costs = ['库存页', '看板', '台账页', '简报', '周报', 'exportCore', 'AI'].map(f => surf[f] && surf[f].A && surf[f].A.cost);
    ok('C6.八面同数', costs.every(c => c !== null && c !== undefined && nearM(c, 40000)) && surf['导出台账'].A.avg === 4000 && nearM(surf['导出台账'].A.cost, 40000), 'A 货值各面：' + ['库存页', '看板', '台账页', '简报', '周报', 'exportCore', 'AI'].map((f, i) => f + '=' + costs[i]).join('／') + '；导出台账均价 ' + surf['导出台账'].A.avg); }
  // 案例 2：恒等式（同规格、无待核、无无价）累计采购 − 先进先出已结转成本 = 在库货值
  { const os = S.orders.filter(o => (o.items || []).some(it => it.spec === K.A));
    const purchase = os.filter(o => o.mode === 'in').reduce((t, o) => t + o.items[0].costAmount, 0);
    const F = require(path.join(ROOTP, 'shared/fifo.js'));
    const rem = P.stockRemain(os, [])[P.specKey(K.A)];
    const carried = 3000 * 10;   // 出 10 吨先耗尽 10@3000
    ok('C2.恒等式', Math.round((purchase - carried) * 100) === Math.round(rem.cost * 100) && Math.round(rem.cost * 100) === 4000000, '累计采购 ' + purchase + ' − 结转成本 ' + carried + ' = ' + (purchase - carried) + '，在库货值 ' + rem.cost + '（精确到分）'); }
  // 案例 7：账龄>30 天货值按层
  { const WR = require(path.join(ROOTP, 'cloudfunctions/api/weeklyreport.js'));
    const os = [
      { _id: 'x1', code: 'RK-x1', mode: 'in', date: sh(-40), voided: false, items: [{ spec: K.A, weight: 10, settled: true, costPrice: 3000, costAmount: 30000 }] },
      { _id: 'x2', code: 'RK-x2', mode: 'in', date: sh(-5), voided: false, items: [{ spec: K.A, weight: 10, settled: true, costPrice: 4000, costAmount: 40000 }] },
      { _id: 'x3', code: 'CK-x3', mode: 'out', wbConfirmed: true, date: sh(-2), voided: false, items: [{ spec: K.A, weight: 5, salePrice: 5000, saleAmount: 25000 }] }];
    const src = rows => ({ complete: true, stable: true, rows });
    const r = WR.build({ sources: { orders: src(os), prices: src([]), plans: src([]), users: src(S.users), millstock: src([]) }, today: today, asOfMs: Date.now(), period: { kind: 'custom', start: sh(-6), end: today } });
    const I = r && r.inventory || {};
    ok('C7.账龄按层', r && r.ready && I.aged30Milli === 5000 && I.aged30ValueFen === 1500000 && I.bookValueFen === 5500000, '>30 天 ' + I.aged30Milli / 1000 + ' 吨／' + I.aged30ValueFen / 100 + ' 元（手算：旧层剩 5 吨×3000＝15000），货值 ' + I.bookValueFen / 100 + '（手算 55000）'); }

  console.log('RESULT ' + JSON.stringify(R));
  if (MUT) process.exit(0);
  // 案例 8：反证——stockRemain 换回移动加权
  const PF = ['miniprogram/utils/price.js', 'cloudfunctions/api/price.js', 'cloudfunctions/ai/price.js', 'cloudfunctions/export/price.js', 'cloudfunctions/dailyExportMail/price.js'];
  const sr = fs.readFileSync(path.join(ROOTP, 'miniprogram/utils/price.js'), 'utf8');
  const m = sr.indexOf('function stockRemain(orders, prices, asOf, book) { return stockShape(stockLayers(orders, prices, asOf, book)); }') >= 0;
  ok('C8.锚点', m, 'price.js 里 stockRemain 单行定义可定位');
  if (m) {
    const from = 'function stockRemain(orders, prices, asOf, book) { return stockShape(stockLayers(orders, prices, asOf, book)); }';
    const to = 'function stockRemain(orders, prices, asOf) { const s = stockShape(stockLayers(orders, prices, asOf)), mv = require(' + JSON.stringify(path.join(__dirname, 'legacy_moving_pool.js')) + ').movingPool(orders, prices, asOf); Object.keys(s).forEach(k => { if (mv[k]) { s[k].cost = Math.max(0, mv[k].amt); s[k].pricedW = Math.max(0, mv[k].pw); } }); return s; }';
    const env = Object.assign({}, process.env, { D1763_MUT: JSON.stringify({ list: PF.map(f => ({ file: f, from: from, to: to })) }) });
    const o = cp.spawnSync(process.execPath, [__filename], { env: env, encoding: 'utf8', maxBuffer: 64 << 20 });
    const mm = /RESULT (\{.*\})/.exec(o.stdout || '');
    const got = mm ? JSON.parse(mm[1]) : null;
    const red = got ? Object.keys(got).filter(k => !got[k]) : [];
    ok('C8.反证', got && ['C1.A', 'C2', 'C6'].every(p => red.some(k => k.indexOf(p) === 0)), '反证（stockRemain→移动加权）应红 案例 1／2／6，实红 ' + (red.join('、') || (got ? '无' : '子进程没跑完：' + String(o.stdout || '').slice(-200) + String(o.stderr || '').slice(-200))));
  }
  console.log(bad ? '❌ d1765 ' + bad + ' 项不过' : '✅ d1765 全过（八面同数＋恒等式＋账龄按层＋反证）');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
