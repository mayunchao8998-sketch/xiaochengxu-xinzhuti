// d1155 · 2026-10-09 K 路追加令（Codex 10-10 §一、P1-2）：八组样本 × 五个入口对数
//   八组：G1 全有价、G2 多批、G3 部分无价、G4 全无价、G5 负吨（超卖）、G6 同日进出、G7 原单冲回、G8 跨单位
//   五入口：库存页（mkPage 真本）、看板对账行 costRows（mkPage 真本）、周报 inventory（weeklyreport.build 真本，按组单独建）、
//           AI stockBySpec（ai/core.js 真本）、导出库存台账（export 云函数真本生成 xlsx 再读回）
//   口径（手算）：账面净结存＝入−出（超卖为负）；正库存吨＝max(0,净)；超卖吨＝max(0,−净)；在库成本＝先进先出剩余层（2026-10-11 起，原移动加权）；均价＝在库成本÷有价吨；无价吨＝正本 unpricedW
//   每个入口带「把实现改坏」的子进程反证（必须红在点名的组上）
// 用法：node lab/d1155_inventory_five_entries.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D1155_MUT ? JSON.parse(process.env.D1155_MUT) : null;
{
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments);
    const fp = typeof f === 'string' ? f.replace(/\\/g, '/') : '';
    const hit = fp && MUT ? MUT.list.filter(m => fp.endsWith(m.file)) : [];
    if (!hit.length) return s;
    let t = String(s);
    for (const m of hit) {
      if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file + ' ' + m.from.slice(0, 60)); process.exit(3); }
      t = t.split(m.from).join(m.to);
    }
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t);
  };
  if (MUT) {   // require 走 Module._extensions 读源，同样替换
    const M = require('module'), js = M._extensions['.js'];
    M._extensions['.js'] = function (mod, filename) {
      const fp = filename.replace(/\\/g, '/');
      const hit = MUT.list.filter(m => fp.endsWith(m.file));
      if (!hit.length) return js(mod, filename);
      let t = orig.call(fs, filename, 'utf8');
      for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file); process.exit(3); } t = t.split(m.from).join(m.to); }
      mod._compile(t, filename);
    };
  }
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
const E = '集采分公司';
const U = {
  b: { _id: 'b', _openid: 'o-b', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  bE: { _id: 'bE', _openid: 'o-bE', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  s: { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  sE: { _id: 'sE', _openid: 'o-sE', name: '业务乙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E }
};
const G = {
  G1: { k: 'Φ12×9000', name: '全有价' }, G2: { k: 'Φ14×9000', name: '多批' }, G3: { k: 'Φ22×9000', name: '部分无价' }, G4: { k: 'Φ18×9000', name: '全无价' },
  G5: { k: 'Φ20×9000', name: '负吨' }, G6: { k: 'Φ25×9000', name: '同日' }, G7: { k: 'Φ28×9000', name: '原单冲回' }, G8: { k: 'Φ32×9000', name: '跨单位' }
};
// 手算：net 账面净结存、pos 正库存、over 超卖、uw 无价吨、cost 在库成本（先进先出）、avg 均价（成本÷有价吨，无有价吨＝待核）
const HAND = {
  G1: { net: 15, pos: 15, over: 0, uw: 0, cost: 45000, avg: 3000 },     // 进 20@3000，出 5
  G2: { net: 15, pos: 15, over: 0, uw: 0, cost: 51000, avg: 3400 },     // 进 10@3000、10@3600，出 5 → 先进先出剩 5×3000＋10×3600＝51,000，均价 3400（2026-10-11 改先进先出，原移动加权 15×3300＝49,500／3300）
  G3: { net: 20, pos: 20, over: 0, uw: 10, cost: 30000, avg: 3000 },    // 10@3000 ＋ 10 无价；吨×均价＝60,000 会把无价吨摊进去
  G4: { net: 30, pos: 30, over: 0, uw: 30, cost: 0, avg: null },        // 30 无价
  G5: { net: -5, pos: 0, over: 5, uw: 0, cost: 0, avg: null },          // 进 10@3000，出 15 → 超卖 5
  G6: { net: 6, pos: 6, over: 0, uw: 0, cost: 18000, avg: 3000, day: 4 },   // 同日进 10@3000 出 4（同日先入后出，4 吨记顺序假设）
  G7: { net: 6, pos: 6, over: 0, uw: 0, cost: 18000, avg: 3000 },       // 进 10@3000，追加订正 −4 指回原单 → 原单只剩 6 吨
  G8: { net: 12, pos: 12, over: 0, uw: 0, cost: 36000, avg: 3000 }      // 进 20@3000，公司领导出 3、集采分公司出 5
};
// 跨单位手算（2026-10-10 K-2 改，Codex 0003 §一 K-2）：公共入库 20 吨是全库实物／成本权威源，不因入库不归单位就丢掉。
//   集采分公司周报库存区＝本账口径（stockScope 'book'）数：20 − 3（公司领导出）− 5（集采出）＝ 12 吨、超卖 0、货值 12×3000＝36,000 元（数与全库口径同；贸易分公司另验 stockScope 'all'）；
//   本单位只另给「本单位出库」5 吨（unitOutMilli）。旧手算「本单位在库 −5、超卖 5」是把本单位出库负流量当在库，作废。
const HAND_E = { net: 12, over: 0, fen: 3600000, uout: 5 };
function seed() {
  const T0 = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  const base = { voided: false, party: '建龙供应商甲', truck: '晋M12345', createTime: T0, warehouse: '一号库' };
  const pr = c => c ? { settled: true, costPrice: c } : {};
  const inn = (id, code, d, spec, w, c, extra) => Object.assign({ _id: id, code: code, mode: 'in', date: d, totalWeight: w, totalPieces: 1,
    items: [Object.assign({ spec: spec, weight: w, pieces: 1 }, pr(c), c ? { costAmount: c * w } : {})] }, base, extra || {});
  const out = (id, code, d, spec, w, unit, so) => ({ _id: id, code: code, mode: 'out', wbConfirmed: true, voided: false, date: d, party: '客户甲', customerName: '客户甲', truck: '晋A00001',
    salesOpenid: so || 'o-s', orgUnit: unit || '公司领导', totalWeight: w, exported: true, payStatus: 'paid',
    items: [{ spec: spec, weight: w, pieces: 1, salePrice: 4000, saleAmount: w * 4000 }], wenxiBills: [], logs: [], createTime: T0 });
  S.orders = [
    inn('g1i', 'RK-G1', sh(-12), G.G1.k, 20, 3000), out('g1o', 'CK-G1', sh(-6), G.G1.k, 5),
    inn('g2a', 'RK-G2A', sh(-12), G.G2.k, 10, 3000), inn('g2b', 'RK-G2B', sh(-9), G.G2.k, 10, 3600), out('g2o', 'CK-G2', sh(-6), G.G2.k, 5),
    inn('g3a', 'RK-G3A', sh(-8), G.G3.k, 10, 3000), inn('g3b', 'RK-G3B', sh(-7), G.G3.k, 10),
    inn('g4', 'RK-G4', sh(-8), G.G4.k, 30),
    inn('g5i', 'RK-G5', sh(-8), G.G5.k, 10, 3000), out('g5o', 'CK-G5', sh(-4), G.G5.k, 15),
    inn('g6i', 'RK-G6', sh(-3), G.G6.k, 10, 3000), out('g6o', 'CK-G6', sh(-3), G.G6.k, 4),
    inn('g7i', 'RK-G7', sh(-10), G.G7.k, 10, 3000), inn('g7c', 'RK-G7C', sh(-2), G.G7.k, -4, 3000, { correctsCode: 'RK-G7' }),
    inn('g8i', 'RK-G8', sh(-10), G.G8.k, 20, 3000), out('g8a', 'CK-G8A', sh(-5), G.G8.k, 3), out('g8b', 'CK-G8B', sh(-5), G.G8.k, 5, E, 'o-sE')];
  S.prices = [];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['requests', 'counters', 'oplogs', 'exports', 'plans', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'uc_week_snap', 'weekly_reports'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
const api = load('cloudfunctions/api/index.js');
const exFn = load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF] });
const files = {};
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const callAs = who => async (a, d) => { as(U[who]._openid); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x || !x.ok) throw new Error((x && x.msg) || '失败'); return x.data; };
const W = globalThis.wx;
W.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }), fields: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }) }), in: function () { return this; } });
W.pageScrollTo = () => {};
W.getDeviceInfo = () => ({ platform: 'ios', benchmarkLevel: 50 });
async function page(who, rel) {
  seed();
  W._store = { user_role: U[who].role };
  let pending = 0;
  const c0 = callAs(who);
  const call = async (a, d) => { pending++; try { return await c0(a, d); } finally { pending--; } };
  const pg = mkPage(rel, { call: call, alert: () => {}, askNotice: async () => true, me: Object.assign({}, U[who]), fetchMe: async () => Object.assign({}, U[who]) });
  pg.onLoad && pg.onLoad({});
  pg.onShow && pg.onShow();
  const end = Date.now() + 8000; let idle = 0;
  while (idle < 3) { await new Promise(r => setImmediate(r)); idle = pending === 0 ? idle + 1 : 0; if (Date.now() > end) throw Error('页面云调用没排空：' + rel); }
  pg.onHide && pg.onHide();
  return pg;
}
const findKey = (o, key, seen) => { if (!o || typeof o !== 'object') return undefined; seen = seen || new Set(); if (seen.has(o)) return undefined; seen.add(o); if (Array.isArray(o[key])) return o[key]; for (const v of Object.values(o)) { const r = findKey(v, key, seen); if (r) return r; } return undefined; };
const n = v => Number(String(v === undefined || v === null ? '' : v).replace(/,/g, '')) || 0;
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 0.0015;
const nearM = (a, b) => Math.abs(Number(a) - Number(b)) < 0.6;   // 元
const avgTxt = h => h.avg === null ? null : h.avg;

async function main() {
  // ① 库存页（公司领导）
  console.log('① 库存页');
  {
    const pg = await page('b', 'pages/inventory/index.js');
    const specs = [].concat.apply([], (pg.data.houses || []).map(h => h.specs || []));
    for (const g of Object.keys(G)) {
      const h = HAND[g], s = specs.find(x => x.spec === G[g].k);
      const bsum = s ? (s.batches || []).reduce((t, b) => t + n(b.remain), 0) : NaN;
      const avgOk = h.pos <= 0.0005 ? true : h.avg === null ? (s && (s.avg === '' || s.avg === '待核')) : (s && n(s.avg) === h.avg);
      const c = s && near(n(s.bal), h.pos) && near(n(s.over), h.over) && near(s.realNum, h.net) && near(n(s.unpricedW), h.uw) && nearM(n(s.amt), h.cost) && avgOk &&
        (h.pos <= 0.0005 || near(bsum, h.pos)) && (!h.day || near(n(s.dayAssumedW), h.day));
      ok(g + '.库存页', c, G[g].name + ' ' + G[g].k + '：正库存 ' + (s && s.bal) + '／超卖 ' + (s && s.over) + '／净 ' + (s && s.realNum) + '／无价 ' + (s && s.unpricedW) + '／金额 ' + (s && s.amt) + '／均价 ' + (s && s.avg) + '／批次余量和 ' + bsum +
        (h.day ? '／同日假设 ' + (s && s.dayAssumedW) : '') + '（手算 ' + JSON.stringify(h) + '）');
    }
  }
  // ② 看板对账行
  console.log('② 看板 costRows');
  {
    const pg = await page('b', 'pages/stock/index.js');
    const rows = findKey(pg.data, 'costRows') || [];
    for (const g of Object.keys(G)) {
      const h = HAND[g], r = rows.find(x => x.spec === G[g].k);
      // 看板一行＝「有价吨 × 均价 ＝ 金额」；超卖行 left 为负；全无价行均价「待定价」，无价吨另写
      const wantLeft = h.net < 0 ? h.net : h.pos - h.uw;
      const c = r && near(n(r.left), wantLeft) && near(n(r.uw), h.net > 0 ? h.uw : 0) && nearM(n(r.amt) * 10000, h.cost) &&
        (h.avg === null ? r.avg === '待定价' : n(r.avg) === h.avg);
      ok(g + '.看板', c, G[g].name + '：' + (r ? r.left + ' 吨 × ' + r.avg + ' ＝ ' + r.amt + ' 万' + (r.uw ? '；无价 ' + r.uw + ' 吨' : '') : '无此行') + '（手算 有价吨 ' + wantLeft + '、均价 ' + avgTxt(h) + '、成本 ' + h.cost + '、无价 ' + h.uw + '）');
    }
  }
  // ③ 周报 inventory（每组单独建：在库吨＝净结存，正库存、超卖、无价、货值照正本）
  console.log('③ 周报 inventory');
  {
    seed();
    const WR = require(path.join(ROOTP, 'cloudfunctions/api/weeklyreport.js'));
    const src = rows => ({ complete: true, stable: true, rows });
    const mk = (orders, inScope, scopeKey) => WR.build({ scopeKey: scopeKey, sources: { orders: src(orders), prices: src([]), plans: src([]), users: src(S.users), millstock: src([]) },
      today: today, asOfMs: Date.now(), period: { kind: 'custom', start: sh(-6), end: today }, inScope: inScope });
    for (const g of Object.keys(G)) {
      const h = HAND[g];
      const os = S.orders.filter(o => (o.items || []).some(it => it.spec === G[g].k));
      const r = mk(os);
      const I = r && r.inventory || {};
      const c = r && r.ready && I.quantityMilli === Math.round(h.net * 1000) && I.positiveMilli === Math.round(h.pos * 1000) && I.overMilli === Math.round(h.over * 1000) &&
        I.unpricedMilli === Math.round(h.uw * 1000) && I.bookValueFen === Math.round(h.cost * 100) && (!h.day || I.dayAssumedMilli === h.day * 1000);
      ok(g + '.周报', c, G[g].name + '：' + (r && r.ready ? '在库 ' + I.quantityMilli / 1000 + '／正库存 ' + I.positiveMilli / 1000 + '／超卖 ' + I.overMilli / 1000 + '／无价 ' + I.unpricedMilli / 1000 + '／货值 ' + I.bookValueFen / 100 : '没出：' + JSON.stringify(r && (r.code || r.reasons || r))));
    }
    // 跨单位：集采分公司只算本单位单据（本单位经营范围），与库存入口的全库实物数量不是一个数
    const rE = mk(S.orders.filter(o => (o.items || []).some(it => it.spec === G.G8.k)), o => o.mode !== 'in' && String(o.orgUnit || '公司领导') === E, 'unit:' + E);
    const IE = rE && rE.inventory || {};
    ok('G8.周报', rE && rE.ready && IE.scope === 'unit' && IE.stockScope === 'book' && IE.quantityMilli === HAND_E.net * 1000 && IE.overMilli === HAND_E.over * 1000 &&
      IE.bookValueFen === HAND_E.fen && IE.unitOutMilli === HAND_E.uout * 1000,
      '跨单位：集采分公司库存区全库在库 ' + IE.quantityMilli / 1000 + '、超卖 ' + IE.overMilli / 1000 + '、货值 ' + IE.bookValueFen / 100 + '、本单位出库 ' + IE.unitOutMilli / 1000 + '、scope=' + IE.scope + '/' + IE.stockScope + '（手算 12／0／36000／5／unit/book）');
    // 问1085-08 新增一格：贸易分公司（全库口径白名单）——手算同上 12／0／36000／5，stockScope 为 'all'（问1004-115 白名单）
    const rT = mk(S.orders.filter(o => (o.items || []).some(it => it.spec === G.G8.k)), o => o.mode !== 'in' && String(o.orgUnit || '公司领导') === '贸易分公司', 'unit:贸易分公司');
    const IT = rT && rT.inventory || {};
    ok('G8.周报贸易', rT && rT.ready && IT.scope === 'unit' && IT.stockScope === 'all' && IT.quantityMilli === HAND_E.net * 1000 && IT.overMilli === HAND_E.over * 1000 &&
      IT.bookValueFen === HAND_E.fen,
      '跨单位：贸易分公司库存区全库在库 ' + IT.quantityMilli / 1000 + '、超卖 ' + IT.overMilli / 1000 + '、货值 ' + IT.bookValueFen / 100 + '、scope=' + IT.scope + '/' + IT.stockScope + '（手算 12／0／36000／unit/all）');
  }
  // ④ AI stockBySpec
  console.log('④ AI stockBySpec');
  {
    seed();
    const P = require(path.join(ROOTP, 'cloudfunctions/ai/price.js'));
    const core = require(path.join(ROOTP, 'cloudfunctions/ai/core.js'));
    const st = core.stockBySpec(S.orders, P.expandPrices(S.prices), today);
    for (const g of Object.keys(G)) {
      const h = HAND[g], x = st[G[g].k];
      const c = x && near(x.bal, h.pos) && near(x.over || 0, h.over) && nearM(x.cost, h.cost) && near(x.noPriceW || 0, h.uw) && (h.avg === null || h.pos <= 0 ? !(x.avg > 0) : Math.round(x.avg) === h.avg);
      ok(g + '.AI', c, G[g].name + '：' + (x ? '在库 ' + x.bal + '／超卖 ' + x.over + '／成本 ' + x.cost + '／无价 ' + x.noPriceW + '／均价 ' + x.avg : '无此规格'));
    }
  }
  // ⑤ 导出库存台账（公司领导）
  console.log('⑤ 导出库存台账');
  {
    seed();
    as(U.b._openid);
    const r = await exFn.main({ type: 'ledger', start: sh(-30), end: today });
    let aoa = [];
    if (r && r.ok) { const wb = XLSX.read(files[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' }); aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }); }
    const hd = aoa[3] || [], ci = name => hd.indexOf(name);
    for (const g of Object.keys(G)) {
      const h = HAND[g], row = aoa.find(x => x[1] === G[g].k);
      // 问1166 旧：X8 锚点 `: '待核'`（占位现为「—」）
      // 问448：台账不再有均价，期末结存拆成先进先出批次行：批次吨之和＝正库存、批次成本之和＝在库成本；全无价的批次进价印「待核」
      const ri = aoa.indexOf(row), lots = [];
      for (let q = ri + 1; row && q < aoa.length && /^　第\d+批/.test(String(aoa[q][1])); q++) lots.push(aoa[q]);
      const lotW = lots.reduce((t, x) => t + Number(x[ci('有价在库（吨）')] || 0) + Number(x[ci('无价在库（吨）')] || 0), 0), lotC = lots.reduce((t, x) => t + Number(x[ci('在库成本（元）')] || 0), 0);
      const avgCell = lots.length + ' 批 ' + lotW + ' 吨 ' + lotC + ' 元';
      // 问1166 旧：全无价批次进价 === '待核'（现改印「—」，且批次行任何格不得含 待核/磅差/‰）
      const noBan = !aoa.some(x => x.some(c => /待核|磅差|‰/.test(String(c))));
      const avgOk = noBan && hd.join('|').indexOf('均价') < 0 && near(lotW, h.pos) && nearM(lotC, h.cost) && (h.avg === null && h.pos > 0 ? lots.every(x => x[ci('该批进价（元/吨）')] === '—' || Number(x[ci('无价在库（吨）')]) > 0) && (h.uw < h.pos || lots.every(x => x[ci('该批进价（元/吨）')] === '—')) : true);
      const c = row && near(row[ci('期末结存（吨）')], h.net) && avgOk && near(n(row[ci('无价在库（吨）')]), h.uw) && near(n(row[ci('超卖（吨）')]), h.over);
      ok(g + '.导出', c, G[g].name + '：' + (row ? '期末 ' + row[ci('期末结存（吨）')] + '／批次 「' + avgCell + '」／无价在库吨 「' + row[ci('无价在库（吨）')] + '」／超卖吨 「' + row[ci('超卖（吨）')] + '」' : '无此行（' + (r && r.msg) + '）'));
    }
  }

  console.log('RESULT ' + JSON.stringify(R));
  if (MUT) process.exit(0);

  const CASES = [
    { id: 'X1', file: 'cloudfunctions/api/weeklyreport.js', from: 'quantityMilli = sum(quantityMilli, sum(q, -ov));', to: 'quantityMilli = sum(quantityMilli, q);', want: ['G5.周报'] },
    { id: 'X2', file: 'cloudfunctions/api/weeklyreport.js', from: "unpricedMilli = sum(unpricedMilli, v.unpricedW !== undefined ? (toMilli(v.unpricedW) || 0) : Math.max(0, q - pw));", to: 'unpricedMilli = sum(unpricedMilli, 0);', want: ['G3.周报', 'G4.周报'] },
    { id: 'X3', file: 'miniprogram/pages/stock/index.js', from: 'const avg = sealAvg !== null ? sealAvg : (pw > 0 ? cost / pw : 0);', to: 'const avg = left > 0 ? cost / left : 0;', want: ['G3.看板'] },
    { id: 'X4', file: 'miniprogram/pages/inventory/index.js', from: ': Number(Number(rr.over || 0).toFixed(3));', to: ': 0;', want: ['G5.库存页'] },
    { id: 'X6', file: 'miniprogram/pages/inventory/index.js', from: 'Object.keys(posIn).forEach(c => { used[c] = Math.max(0, posIn[c] - (lotLeft[c] || 0)); });', to: 'Object.keys(posIn).forEach(c => { used[c] = 0; });', want: ['G1.库存页', 'G2.库存页', 'G7.库存页'] },   // 批次余量不取成本层正本：卖掉的、冲回的吨都还挂在批上
    { id: 'X7', file: 'cloudfunctions/ai/core.js', from: 'if (over) out[k] = {', to: 'if (false) out[k] = {', want: ['G5.AI'] },
    { id: 'X8', file: 'cloudfunctions/export/index.js', from: "priced && unit > 0 ? n2(unit) : '—'", to: "priced && unit > 0 ? n2(unit) : ''", want: ['G4.导出'] },
    { id: 'X10', file: 'cloudfunctions/api/weeklyreport.js', from: 'const pool = PRICE.stockLayers(orders, prices, cutDay, bk), values = PRICE.stockShape(pool);', to: 'const pool = PRICE.stockLayers(scoped, prices, cutDay, bk), values = PRICE.stockShape(pool);', want: ['G8.周报'] },   // 丢掉公共入库（先按单位过滤再算在库）必须红
    { id: 'X9', file: 'cloudfunctions/export/index.js', from: 'uw > 0.0005 ? n3(uw) : \'\', ov > 0.0005 ? n3(ov) : \'\',', to: "'', '',", want: ['G3.导出', 'G5.导出'] }
  ];
  for (const c of CASES) {
    const env = Object.assign({}, process.env, { D1155_MUT: JSON.stringify({ id: c.id, list: [{ file: c.file, from: c.from, to: c.to }] }) });
    const o = cp.spawnSync(process.execPath, [__filename], { env: env, encoding: 'utf8', maxBuffer: 64 << 20 });
    const m = /RESULT (\{.*\})/.exec(o.stdout || '');
    const got = m ? JSON.parse(m[1]) : null;
    const red = got ? Object.keys(got).filter(k => !got[k]) : [];
    ok(c.id, got && c.want.every(k => red.indexOf(k) >= 0), '反证 ' + c.id + '（' + c.file.split('/').slice(-2).join('/') + '）应红 ' + c.want.join('、') + '，实红 ' + (red.join('、') || (got ? '无' : '子进程没跑完：' + String(o.stderr || o.stdout).slice(-300))));
  }
  console.log(bad ? '❌ d1155 ' + bad + ' 项不过' : '✅ d1155 全过（八组×五入口＋反证 ' + CASES.length + ' 条）');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); console.log('RESULT ' + JSON.stringify(Object.assign(R, { crash: false }))); process.exit(1); });
