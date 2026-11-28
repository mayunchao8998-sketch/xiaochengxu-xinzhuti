// d1190 · 2026-10-10 K 路 K-2（Codex 0003 §一 K-2，P1）：周报单位口径不再把「本单位出库负流量」当在库超卖
//   口径（Codex 建议）：公共入库是全库实物／成本的权威源；单位筛选只作用于销售、毛利、人员（含本单位出库吨）。
//   单位领导的库存区显示全库库存（按现有授权，金额照单位周快照千元裁剪），另列「本单位出库 X 吨」；不得出现本单位在库负数；本版不造货权台账。
//   手算 A（Codex 样本）：公共入库 Φ32 20 吨@3000；公司领导出 3、集采分公司出 5 → 全库在库 12、超卖 0、货值 36,000 元；集采本单位出库 5
//   手算 B（真实全库超卖）：入 10@3000；公司领导出 8、集采出 5 → 全库净 −3、超卖 3；集采本单位出库 5（超卖标的是全库，不是本单位）
//   手算 C（本单位独占出库、无超卖）：入 20；集采出 5 → 全库 15、超卖 0；本单位出库 5
//   链路：build（inScope＝封存任务同一把 o.orgUnit===unit）→ sealLastFullWeek 真封存 → serve 单位领导读快照 → pages/report 真渲染行
//   反证：子进程把实现改回「先按单位过滤再算在库」（丢掉公共入库）必须红；把超卖吨夹零必须红（B 组）；去掉本单位出库吨必须红
// 用法：node lab/d1190_k2_unit_stock_public_in.js
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D1190_MUT ? JSON.parse(process.env.D1190_MUT) : null;
if (MUT) {   // 只改内存里的临时副本，不碰磁盘
  const M = require('module'), js = M._extensions['.js'], orig = fs.readFileSync;
  M._extensions['.js'] = function (mod, filename) {
    const fp = filename.replace(/\\/g, '/'), hit = MUT.list.filter(m => fp.endsWith(m.file));
    if (!hit.length) return js(mod, filename);
    let t = orig.call(fs, filename, 'utf8');
    for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file + ' ' + m.from.slice(0, 60)); process.exit(3); } t = t.split(m.from).join(m.to); }
    mod._compile(t, filename);
  };
}
const { mkPage } = require('./mpload.js');
const W = Object.assign({}, require('../cloudfunctions/api/weeklyreport'), require('../cloudfunctions/api/weeklyseal'));
const R = {}; let bad = 0;
const ok = (id, c, m) => { if (R[id] === undefined) R[id] = true; R[id] = R[id] && !!c; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const E = '集采分公司', K = 'Φ32×9000', TODAY = '2026-10-07';   // 上周＝09-28～10-04
const src = rows => ({ complete: true, stable: true, rows });
const inn = (id, d, w) => ({ _id: id, code: 'RK-' + id, mode: 'in', date: d, items: [{ spec: K, weight: w, settled: true, costPrice: 3000, costAmount: w * 3000 }] });
const out = (id, d, w, unit) => ({ _id: id, code: 'CK-' + id, mode: 'out', wbConfirmed: true, date: d, orgUnit: unit, salesOpenid: unit === E ? 'o-sE' : 'o-s', payStatus: 'paid', saleSettleStatus: 'settled',
  items: [{ spec: K, weight: w, salePrice: 4000, saleAmount: w * 4000 }] });
const USERS = [
  { _id: 'b', _openid: 'o-b', role: 'boss', status: 'active', orgUnit: '公司领导', name: '总经理' },
  { _id: 'bE', _openid: 'o-bE', role: 'boss', status: 'active', orgUnit: E, name: '集采领导' },
  { _id: 's', _openid: 'o-s', role: 'sales', status: 'active', orgUnit: '公司领导', name: '业务甲' },
  { _id: 'sE', _openid: 'o-sE', role: 'sales', status: 'active', orgUnit: E, name: '业务乙' }];
// 2026-11-14 问1081-26：问1004-115（编号核实账 230 行已结）——全库口径 stockScope:'all' 白名单只给运维、公司领导、贸易分公司领导；集采分公司（夹具里的非全单位领导）不在白名单，一律取本账 stockScope:'book'，
//   页面库存区标签随之是「本单位在库（吨）」（reports/index.js：scope=unit 且 stockScope≠all）。三组吨数、货值、本单位出库的手算（A 12／B −3／C 15）不变：夹具入库单无货主、都在同一本账里，本账数＝全库数。
//   原「不得出现本单位在库」只针对全库口径，本账口径改为恰好 1 个「本单位在库」格（negUnit 取反即该格存在）。
// 问1085-08：集采分公司读封存快照走本账（bookSources 取 consignRows＝货主为集采分公司的单，货主标记再抹掉），公司领导出库不在它那本账里。
//   所以 ②③（快照、页面）改用本账夹具 book，手算逐格重来：
//   A'：入 20@3000，集采出 3＋5＝8 → 在库 12、超卖 0、货值 12×3000＝36,000 元（3600000 分）、本单位出库 8（净/货值与原 A 同数，出库吨＝本账全部出库）；
//   B'：入 10@3000，集采出 13 → 净 −3、正库存 0、超卖 3、货值 0、本单位出库 13（保留原 B 的超卖 3 场景）；
//   C'：入 20@3000，集采出 5 → 在库 15、超卖 0、货值 15×3000＝45,000 元（4500000 分）、本单位出库 5（同原 C）。
//   ①（build 直接算单位范围）与 ④（公司领导页）仍用上面 orders 的全库手算，不动。
const own = o => Object.assign({}, o, { stockOwner: E });
const BOOK = {
  A: { orders: [inn('a1', '2026-09-20', 20), out('a3', '2026-09-30', 3, E), out('a4', '2026-09-30', 5, E)].map(own), net: 12, pos: 12, over: 0, fen: 3600000, uout: 8 },
  B: { orders: [inn('b1', '2026-09-20', 10), out('b3', '2026-09-30', 13, E)].map(own), net: -3, pos: 0, over: 3, fen: 0, uout: 13 },
  C: { orders: [inn('c1', '2026-09-20', 20), out('c2', '2026-09-30', 5, E)].map(own), net: 15, pos: 15, over: 0, fen: 4500000, uout: 5 }
};
const GROUPS = {
  A: { orders: [inn('a1', '2026-09-20', 20), out('a2', '2026-09-30', 3, '公司领导'), out('a3', '2026-09-30', 5, E)], net: 12, pos: 12, over: 0, fen: 3600000, uout: 5 },
  B: { orders: [inn('b1', '2026-09-20', 10), out('b2', '2026-09-29', 8, '公司领导'), out('b3', '2026-09-30', 5, E)], net: -3, pos: 0, over: 3, fen: 0, uout: 5 },
  C: { orders: [inn('c1', '2026-09-20', 20), out('c2', '2026-09-30', 5, E)], net: 15, pos: 15, over: 0, fen: 4500000, uout: 5 }
};
const sources = (orders, book) => ({ orders: Object.assign(src(orders), book ? { consignRows: book } : {}), prices: src([]), plans: src([]), users: src(USERS), millstock: src([{ _id: 'CONFIG', fundLimit: 1000000 }]) });
const tick = () => new Promise(r => setTimeout(r, 0));
async function page(me, reply) {
  wx._store = { user_role: me.role };
  wx.getDeviceInfo = () => ({ benchmarkLevel: 50 });
  const P = mkPage('pages/report/index.js', { me, fetchMe: async () => me, call: (a) => a === 'qWeeklyReport' ? Promise.resolve(JSON.parse(JSON.stringify(reply))) : Promise.resolve(a === 'qTrace' ? { people: [], pending: [] } : null) });
  P.onLoad({}); for (let i = 0; i < 10; i++) await tick();
  return P;
}
async function main() {
  for (const g of Object.keys(GROUPS)) {
    const G = GROUPS[g];
    // ① build 直接算：单位范围（同 sealLastFullWeek 的 inScope），也核全公司范围同一个在库数
    const r = W.build({ sources: sources(G.orders), today: TODAY, asOfMs: Date.parse(TODAY + 'T02:00:00Z'), period: { kind: 'lastWeek' }, scopeKey: 'unit:' + E, inScope: o => o.orgUnit === E });
    const F = W.build({ sources: sources(G.orders), today: TODAY, asOfMs: Date.parse(TODAY + 'T02:00:00Z'), period: { kind: 'lastWeek' } });
    const I = (r && r.inventory) || {}, IF = (F && F.inventory) || {};
    ok(g + '.build', r.ready && I.quantityMilli === G.net * 1000 && I.positiveMilli === G.pos * 1000 && I.overMilli === G.over * 1000 && I.bookValueFen === G.fen &&
      I.quantityMilli === IF.quantityMilli && I.overMilli === IF.overMilli && I.stockScope === 'book' && I.unitOutMilli === G.uout * 1000,
      '单位范围在库 ' + I.quantityMilli / 1000 + '／正 ' + I.positiveMilli / 1000 + '／超卖 ' + I.overMilli / 1000 + '／货值 ' + I.bookValueFen / 100 + '／stockScope=' + I.stockScope + '／本单位出库 ' + (I.unitOutMilli / 1000) +
      '；全公司在库 ' + IF.quantityMilli / 1000 + '（手算 ' + JSON.stringify({ net: G.net, over: G.over, yuan: G.fen / 100, uout: G.uout }) + '）');
    // 销售仍只按单位（已核实＋待核两桶合计＝本单位出库吨；超卖那部分照旧进待核，不因库存改全库而变）
    const so = x => x.outQuantityMilli + x.pendingMilli;
    ok(g + '.销售仍按单位', r.ready && so(r.summary) === G.uout * 1000 && so(F.summary) === G.orders.filter(o => o.mode === 'out').reduce((a, o) => a + o.items[0].weight, 0) * 1000,
      '单位销量(核实＋待核) ' + (r.summary && so(r.summary) / 1000) + '、全公司 ' + (F.summary && so(F.summary) / 1000));
    // ② 真封存 → 单位领导读快照
    const store = {};
    const db = { collection: () => ({ add: async ({ data }) => { if (store[data._id]) { const e = Error('dup'); e.errCode = -502001; throw e; } store[data._id] = data; }, doc: id => ({ get: async () => ({ data: store[id] }) }) }) };
    const readSnapshot = async (scope, week) => Object.values(store).find(d => d.scopeKey === scope && d.period.current.join('|') === week.join('|')) || null;
    const deps = { today: TODAY, asOfMs: Date.parse(TODAY + 'T02:00:00Z'), loadSources: async () => sources(G.orders, BOOK[g].orders), readSnapshot, approvalHours: 24 };
    const sr = await W.sealLastFullWeek(db, deps);
    // 问1085-08：在用单位改集采分公司（现行单位，周报闸白名单内的非全库单位取本账），直接用夹具里的集采领导读封存快照，不再需要单位名垫片。
    const BK = BOOK[g];
    const S = await W.serve(USERS[1], { period: { kind: 'lastWeek' } }, deps), SI = (S && S.inventory) || {};
    ok(g + '.快照', sr.ready && S.ready && SI.quantityMilli === BK.net * 1000 && SI.overMilli === BK.over * 1000 && SI.unitOutMilli === BK.uout * 1000 && SI.stockScope === 'book' &&
      SI.bookValueFen === Math.round(BK.fen / 100000) * 100000 && SI.fundUsedFen === undefined,
      '单位领导读封存：在库 ' + SI.quantityMilli / 1000 + '／超卖 ' + SI.overMilli / 1000 + '／本单位出库 ' + SI.unitOutMilli / 1000 + '／货值(千元裁剪) ' + SI.bookValueFen / 100 + '／额度字段 ' + SI.fundUsedFen);
    // ③ 页面真渲染：库存区「全库在库吨」＋「本单位出库」，不出现本单位在库负数
    const P = await page(USERS[1], S), inv = (P.data.v && P.data.v.inv) || [];
    const cl = inv.find(x => x.k === 'stock') ? inv.find(x => x.k === 'stock').cells : [];
    const st = (cl[0] || {}), uo = cl.find(c => /本单位出库/.test(c.k)) || {};
    const negUnit = cl.some(c => /本单位在库/.test(c.k || ''));
    ok(g + '.页面', st.k === '本单位在库（吨）' && st.v === (BK.net < 0 ? '−' : '') + Math.abs(BK.net).toFixed(3) && uo.k === '本单位出库（吨）' && uo.v === BK.uout.toFixed(3) && cl.filter(c => /本单位在库/.test(c.k || '')).length === 1 && negUnit,
      '库存区：「' + st.k + ' ' + st.v + '」「' + uo.k + ' ' + uo.v + '」' + (negUnit ? '（还出现本单位在库）' : ''));
    // ④ 全公司领导页面不多出本单位出库行
    const SB = await W.serve(USERS[0], { period: { kind: 'lastWeek' } }, deps);
    const PB = await page(USERS[0], SB), invB = (PB.data.v && PB.data.v.inv) || [];
    ok(g + '.公司领导页', !JSON.stringify(invB).includes('本单位出库') && ((invB.find(x => x.k === 'stock') || {cells:[{}]}).cells[0] || {}).k === '在库（吨）', '公司领导库存区：' + JSON.stringify(invB.map(x => x.cells.map(c => c.k))));
  }
  console.log('RESULT ' + JSON.stringify(R));
  if (MUT) process.exit(0);
  const WR = 'cloudfunctions/api/weeklyreport.js';
  const CASES = [
    { id: 'X1 丢公共入库', file: WR, from: 'const pool = PRICE.stockLayers(orders, prices, cutDay, bk), values = PRICE.stockShape(pool);', to: 'const pool = PRICE.stockLayers(scoped, prices, cutDay, bk), values = PRICE.stockShape(pool);', want: ['A.build', 'A.快照', 'A.页面'] },
    { id: 'X2 超卖夹零', file: WR, from: 'quantityMilli = sum(quantityMilli, sum(q, -ov));', to: 'quantityMilli = sum(quantityMilli, q);', want: ['B.build', 'B.快照', 'B.页面'] },
    { id: 'X3 无本单位出库吨', file: WR, from: "unitOutMilli: inScope ? unitOut : undefined", to: 'unitOutMilli: undefined', want: ['A.build', 'A.页面', 'C.页面'] },
    { id: 'X4 快照不带本单位出库', file: WR, from: "'scope', 'stockScope', 'unitOutMilli'", to: "'scope', 'stockScope'", want: ['A.快照', 'A.页面'] }
  ];
  for (const c of CASES) {
    const env = Object.assign({}, process.env, { D1190_MUT: JSON.stringify({ list: [{ file: c.file, from: c.from, to: c.to }] }) });
    const o = cp.spawnSync(process.execPath, [__filename], { env, encoding: 'utf8', maxBuffer: 64 << 20 });
    const m = /RESULT (\{.*\})/.exec(o.stdout || ''), got = m ? JSON.parse(m[1]) : null, red = got ? Object.keys(got).filter(k => !got[k]) : [];
    ok(c.id, got && c.want.every(k => red.indexOf(k) >= 0), '反证应红 ' + c.want.join('、') + '，实红 ' + (red.join('、') || (got ? '无' : '子进程没跑完：' + String(o.stdout || o.stderr).slice(-200))));
  }
  console.log(bad ? '❌ d1190 ' + bad + ' 项不过' : '✅ d1190 全过（三组×五项＋反证 ' + CASES.length + ' 条）');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); console.log('RESULT ' + JSON.stringify(Object.assign(R, { crash: false }))); process.exit(1); });
