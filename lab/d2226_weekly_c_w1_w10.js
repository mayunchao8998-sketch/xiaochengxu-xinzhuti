// d2226 · 2026-10-16 C 组 周报 W1～W10（W4 本组不做）
//   W1 订正单记批准当天；W2 坏单隔开、单号只交运维、不进返回值；W3 封存周的「暂估／结算没核／等审批」读现在的数；
//   W5 规格行余数落最后一行；W6 万元三位小数（页面、走势）；W7 不再有「未结清订单金额」；W8 结算没核只数本期；
//   W9 来源读取：短缓存、去掉照片日志、不再两万条硬顶；W10 周一周二默认上周。
//   反证：本文件不带环境变量跑完全过后，会逐条把修复内存里撤掉再跑自己，必须全红（退出码非 0 且不是 3＝锚点没找到）。
// 用法：node lab/d2226_weekly_c_w1_w10.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2226_MUT ? JSON.parse(process.env.D2226_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  const patch = (fp, t) => {
    const hit = MUT.list.filter(m => fp.endsWith(m.file));
    for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file); process.exit(3); } t = t.split(m.from).join(m.to); }
    return t;
  };
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments);
    const fp = typeof f === 'string' ? f.replace(/\\/g, '/') : '';
    if (!fp || !MUT.list.some(m => fp.endsWith(m.file))) return s;
    const t = patch(fp, String(s));
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t);
  };
  const M = require('module'), js = M._extensions['.js'];
  M._extensions['.js'] = function (mod, filename) {
    const fp = filename.replace(/\\/g, '/');
    if (!MUT.list.some(m => fp.endsWith(m.file))) return js(mod, filename);
    mod._compile(patch(fp, orig.call(fs, filename, 'utf8')), filename);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const log0 = console.log; console.log = () => {};
const base = require('./d600_weeklyreport_math.js');
console.log = log0;
const W = require('../cloudfunctions/api/weeklyreport');
const WS = require('../cloudfunctions/api/weekly_sources');
const clone = x => JSON.parse(JSON.stringify(x));
const BOSS = { _id: 'u1', role: 'boss', status: 'active', orgUnit: '公司领导' };
const fxIn = (mut) => { const i = clone(base.input); i.approvalHours = 24; i.sources.plans.rows = [{ _id: 'p1', status: 'pending', createTime: '2026-09-30T00:00:00Z' }]; return Object.assign(i, mut || {}); };
const stuck = (r, c) => (r.bottlenecks || []).filter(b => b.code === c)[0];

async function main() {
  // ---------- W5：规格行相加＝合计 ----------
  {
    const cur = { A: { quantityMilli: 2872, saleFen: 9362720, cogsFen: 8122016, grossFen: 1240704 }, B: { quantityMilli: 2056, saleFen: 6702560, cogsFen: 6307808, grossFen: 394752 }, C: { quantityMilli: 7904, saleFen: 27063296, cogsFen: 23617152, grossFen: 3446144 } };
    const prev = { A: { quantityMilli: 984, saleFen: 3192096, cogsFen: 2963808, grossFen: 228288 }, B: { quantityMilli: 6248, saleFen: 20268512, cogsFen: 18494080, grossFen: 1774432 }, C: { quantityMilli: 6712, saleFen: 22176448, cogsFen: 20216544, grossFen: 1959904 } };
    const r = W.decompose(cur, prev);
    ['volume', 'price', 'cost'].forEach(k => ok(r.rows.reduce((a, x) => a + x.displayYuan[k], 0) === r.displayYuan[k], 'W5 ' + k + ' 各规格行相加＝合计 ' + r.displayYuan[k]));
  }
  // ---------- W7：没有「未结清订单金额」 ----------
  const rep = W.build(fxIn());
  ok(rep.ready && !('receivableFen' in rep.inventory) && !('receivableBasis' in rep.inventory) && !rep.missing.includes('RECEIVABLE_AMOUNT_UNKNOWN'), 'W7 周报在库块没有未结清订单金额，也不再报「金额未知」');
  // ---------- W8：结算没核只数本期（本周 9-28～10-03；o1 在 9-20 不算）----------
  ok(JSON.stringify((stuck(rep, 'SALE_SETTLEMENT_PENDING') || {}).ref && stuck(rep, 'SALE_SETTLEMENT_PENDING').ref.ids) === '["o2"]' && stuck(rep, 'SALE_SETTLEMENT_PENDING').count === 1, 'W8 本周结算没核 1 张（o2），9-20 的 o1 不进本期');
  // ---------- W2：坏单隔开 ----------
  {
    const i = fxIn(); i.sources.orders.rows.push({ _id: 'bad1', code: 'BAD-1', mode: 'out', date: 'oops', items: [] });
    i.sources.orders.rows.push({ _id: 'bad2', code: 'BAD-2', mode: 'out', date: '2026/09/29', items: [] });
    const r = W.build(i);
    ok(r.ready === true && JSON.stringify(r.badOrders) === '["BAD-1","BAD-2"]', 'W2 两张坏单（坏日期两种写法）被隔开，周报照出，单号 BAD-1／BAD-2');
    ok(r.summary.quantityMilli === W.build(fxIn()).summary.quantityMilli, 'W2 隔开后数字与没有坏单时一致');
    let got = null;
    const sv = await W.serve(BOSS, { period: { kind: 'week' } }, { today: i.today, asOfMs: i.asOfMs, approvalHours: 24, loadSources: async () => i.sources, readSnapshot: async () => null, reportBad: async c => { got = c; } });
    ok(sv.ready === true && !/badOrders|BAD-1|BAD-2/.test(JSON.stringify(sv)), 'W2 返回给领导的周报里没有坏单号');
    ok(JSON.stringify(got) === '["BAD-1","BAD-2"]', 'W2 坏单号交给了运维通道 reportBad');
    const many = fxIn(); for (let k = 0; k < 21; k++) many.sources.orders.rows.push({ _id: 'z' + k, code: 'Z' + k, mode: 'out', date: 'oops', items: [] });
    ok(W.build(many).code === 'SOURCE_INCOMPLETE', 'W2 坏单成片（超 20 张）仍整份不出');
  }
  // ---------- W3：封存周读现在的数 ----------
  {
    const today = '2026-10-05', mkSrc = (f) => { const s = clone(fxIn().sources); f(s); return s; };
    const oldSrc = mkSrc(s => { s.orders.rows[1].items[0].settled = false; s.orders.rows[1].items[0].costPrice = 0; delete s.orders.rows[1].items[0].costAmount; });
    const sealedR = W.build({ sources: oldSrc, today, asOfMs: base.input.asOfMs, period: { kind: 'lastWeek' }, scopeKey: 'role:boss', approvalHours: 24 });
    const doc = clone(sealedR); doc.snapshotStatus = 'sealed'; delete doc.badOrders;
    const codes = r => (r.bottlenecks || []).map(b => b.code);
    ok(sealedR.ready && codes(sealedR).includes('ESTIMATE_NOT_SETTLED') && codes(sealedR).includes('SALE_SETTLEMENT_PENDING') && codes(sealedR).includes('APPROVAL_DELAYED'), 'W3 前提：封存那一刻三条都在');
    const live = mkSrc(s => { s.orders.rows[1].items[0].settled = true; s.orders.rows[1].items[0].costPrice = 3200; s.orders.rows[1].items[0].costAmount = 48000; s.orders.rows.filter(o => o.mode === 'out').forEach(o => { o.saleSettleStatus = 'settled'; }); s.plans.rows = []; });
    const readSnapshot = async (scope, week) => (scope === 'role:boss' && week.join('|') === sealedR.period.current.join('|') ? clone(doc) : null);
    const deps = (src) => ({ today, asOfMs: base.input.asOfMs, approvalHours: 24, readSnapshot, loadSources: src });
    let r = await W.serve(BOSS, { period: { kind: 'lastWeek' } }, deps(async () => live));
    ok(r.ready && !codes(r).includes('ESTIMATE_NOT_SETTLED') && !codes(r).includes('SALE_SETTLEMENT_PENDING') && !codes(r).includes('APPROVAL_DELAYED'), 'W3 现在都办完了：封存周里这三条不再显示');
    ok(r.sealedFlag === undefined && r.snapshotStatus === 'sealed', 'W3 其余内容仍是封存快照，不重写');
    const live2 = mkSrc(s => { s.plans.rows = [{ _id: 'pz', status: 'pending', createTime: '2026-09-01T00:00:00Z' }]; });
    r = await W.serve(BOSS, { period: { kind: 'lastWeek' } }, deps(async () => live2));
    ok(codes(r).includes('APPROVAL_DELAYED') && stuck(r, 'APPROVAL_DELAYED').count === 1, 'W3 现在有一张超 24 小时没批的：显示 1 张');
    r = await W.serve(BOSS, { period: { kind: 'lastWeek' } }, deps(async () => { throw new Error('down'); }));
    ok(!codes(r).includes('APPROVAL_DELAYED') && !codes(r).includes('SALE_SETTLEMENT_PENDING') && r.missing.includes('LIVE_STUCK_UNAVAILABLE'), 'W3 现在的数读不到：旧结论不冒充，标 LIVE_STUCK_UNAVAILABLE');
  }
  // ---------- W9：来源读取 ----------
  {
    const calls = [];
    const mk = (extra) => Object.assign({ db: { collection: n => ({ where: () => ({ count: async () => ({ total: 1 }) }) }) }, stableJson: JSON.stringify,
      readAll: async (n, w, o) => { calls.push([n, o]); return { data: [{ _id: n + '1' }] }; } }, extra || {});
    WS.dropCache();
    await WS.load(mk({ cacheMs: 60000 }));
    const n1 = calls.length;
    ok(calls.filter(c => c[0] === 'orders').every(c => c[1] && c[1].field && c[1].field.photos === false && c[1].field.logs === false), 'W9 订单读取去掉照片和日志');
    ok(calls.filter(c => c[0] === 'users').every(c => c[1] && c[1].field && c[1].field.role === true && !c[1].field.phone), 'W9 用户只读岗位、姓名、单位等周报要的字段');
    ok(calls.every(c => !(c[1] && c[1].pages === 200 && c[1].size === 100)), 'W9 不再用 100×200 的两万条上限');
    await WS.load(mk({ cacheMs: 60000 }));
    ok(calls.length === n1, 'W9 缓存期内第二次不再读库');
    await WS.load(mk());
    ok(calls.length > n1, 'W9 不要缓存的调用（定时封存）每次现读');
    WS.dropCache();
  }
  // ---------- W1：订正单记批准当天 ----------
  {
    const { load, S, as } = require('./load');
    const api = load('cloudfunctions/api/index.js');
    const call = async (who, ev) => { as(who); return await api.main(ev); };
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.users = [{ _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active' }, { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active' }];
    S.requests = []; S.counters = []; S.oplogs = []; S.prices = [];
    S.orders = [{ _id: 'O1', mode: 'out', voided: false, date: '2026-09-10', code: 'SJTH-202609-010', party: '山西立昂钢铁有限公司', salesOpenid: 'o-s', salesManager: '李杰', truck: '晋M·A3721', channel: 'external', payStatus: 'paid',
      totalWeight: 38.42, totalPieces: 16, totalSale: 126786, items: [{ spec: 'Φ16×9000', weight: 38.42, pieces: 16, salePrice: 3300, saleAmount: 126786, settled: true }], logs: [] }];
    let r = await call('o-s', { action: 'applyRequest', orderId: 'O1', type: 'correct', reason: '少记 2 吨', correct: { items: [{ spec: 'Φ16×9000', weight: -2, pieces: 0, salePrice: 3300 }] } });
    r = await call('o-b', { action: 'reviewRequest', id: S.requests[0]._id, pass: true });
    const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10), cs = S.orders.find(o => o.correctsOrderId === 'O1');
    ok(r.ok && cs && cs.date === today, 'W1 订正单业务日＝批准当天 ' + today + '（实得 ' + (cs && cs.date) + '）');
    ok(cs && cs.code.indexOf(today.slice(0, 4) + today.slice(5, 7)) > 0, 'W1 订正单号按批准月取号（' + (cs && cs.code) + '）');
    ok(S.orders.find(o => o._id === 'O1').date === '2026-09-10', 'W1 原单业务日不动');
  }
  // ---------- 页面：W6 W7 W10 ----------
  {
    const { mkPage } = require('./mpload.js');
    const tick = () => new Promise(r => setTimeout(r, 0)), settle = async () => { for (let i = 0; i < 8; i++) await tick(); };
    const full = W.build(base.input);
    const open = async (q) => {
      wx._store = { user_role: 'boss' }; wx.getDeviceInfo = () => ({ benchmarkLevel: 50 });
      const calls = [];
      const P = mkPage('pages/report/index.js', { me: BOSS, fetchMe: async () => BOSS, call: (a, d) => { calls.push([a, d]); return Promise.resolve(a === 'qWeeklyReport' ? clone(full) : null); } });
      P.onLoad(q || {}); await settle(); P._calls = calls; return P;
    };
    const P = await open({ kind: 'week' });
    const v = P.data.v, sale = v.cards.filter(c => c.key === 'sale')[0];
    ok(sale.val === '6.800', 'W6 销售额万元三位小数（' + sale.val + '）');
    ok(v.inv.every(x => x.k !== 'recv') && v.inv.map(x => x.k).join(',') === 'stock,value,aged,fund' && v.inv[0].cells[1].k === '批完后（吨）', 'W7 页面没有「未结清订单金额」行（问965 C 起批完后进在库组数格）');
    const valRow = v.inv.filter(x => x.k === 'value')[0];
    ok(/^\d[\d,]*\.\d{3}$/.test(valRow.cells[0].v) || valRow.cells[0].v === '0.000', 'W6 在库货值万元三位小数（' + valRow.cells[0].v + '）');
    const WT = require('../miniprogram/pages/report/weeklytrend.js');
    const L = WT.layout({ points: [{ week: ['2026-09-28', '2026-10-04'], sealed: true, profit: { grossFen: 12345678, quantityMilli: 1000 }, inv: null }] }, 'gross');
    ok(L.cells[0].v === '12.346', 'W6 走势万元三位小数（' + L.cells[0].v + '）');
    // W10：冻结时钟到周一、周二、周三（北京时间）
    const RealDate = Date;
    const at = async (iso, q) => { global.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(RealDate.parse(iso)); } static now() { return RealDate.parse(iso); } }; try { const p = await open(q); return p._calls[0][1].period.kind; } finally { global.Date = RealDate; } };
    ok(await at('2026-10-12T02:00:00Z') === 'lastWeek', 'W10 周一默认上周');
    ok(await at('2026-10-13T02:00:00Z') === 'lastWeek', 'W10 周二默认上周');
    ok(await at('2026-10-14T02:00:00Z') === 'week', 'W10 周三默认本周');
    ok(await at('2026-10-12T02:00:00Z', { kind: 'month' }) === 'month', 'W10 带了期间进来的不改');
  }
  console.log(bad ? '\n❌ d2226 ' + bad + ' 处不对' : '\n✅ d2226 全部通过');
  process.exitCode = bad ? 1 : 0;
}

const MUTS = [
  ['W1', 'cloudfunctions/api/index.js', "date: apprDay, opTime: ''", "date: o2.date, opTime: ''"],
  ['W2 隔开', 'cloudfunctions/api/weeklyreport.js', 'const BAD_MAX = 20;', 'const BAD_MAX = 0;'],
  ['W2 单号不外泄', 'cloudfunctions/api/weeklyreport.js', 'const b = r.badOrders; delete r.badOrders; return b;', 'const b = r.badOrders; return b;'],
  ['W3', 'cloudfunctions/api/weeklyreport.js', "if (typeof d.loadSources !== 'function') return { bottlenecks, missing: [] };", 'return { bottlenecks, missing: [] };'],
  ['W5', 'cloudfunctions/api/weeklyreport.js', 'if (gap) last.displayYuan[k] += gap;', ''],
  ['W7 服务端', 'cloudfunctions/api/weeklyreport.js', 'unpricedMilli, fundUsedFen: used,', 'unpricedMilli, receivableFen: 1, fundUsedFen: used,'],
  ['W7 页面', 'miniprogram/pages/report/index.js', "if (I.scope === 'unit' && num(I.unitOutMilli))", "inv.push({ k: 'recv', label: '未结清订单金额', v: '—', u: '' });\n    if (I.scope === 'unit' && num(I.unitOutMilli))"],
  ['W8', 'cloudfunctions/api/weeklyreport.js', "String(o.date) >= period.current[0] && String(o.date) <= period.current[1] && (!inScope", "(!inScope"],
  ['W9 缓存', 'cloudfunctions/api/weekly_sources.js', 'if (ttl && CACHE && now - CACHE.at < ttl) return CACHE.val;', ''],
  ['W9 去照片日志', 'cloudfunctions/api/weekly_sources.js', 'orders: { photos: false, logs: false }', 'orders: { _id: true }'],
  ['W6 页面', 'miniprogram/pages/report/index.js', 'wanOf(S.saleFen, 3)', 'wanOf(S.saleFen, 2)'],
  ['W6 走势', 'miniprogram/pages/report/weeklytrend.js', 'fixed(v / 1000000, 3)', 'fixed(v / 1000000, 1)'],
  ['W10', 'miniprogram/pages/report/index.js', "(wd <= 1 ? 'lastWeek' : 'week')", "'week'"]
];

(async () => {
  await main();
  if (MUT || bad) return;
  let red = 0;
  for (const [name, file, from, to] of MUTS) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2226_MUT: JSON.stringify({ list: [{ file, from, to }] }) }), encoding: 'utf8' });
    const isRed = r.status !== 0 && r.status !== 3;
    if (isRed) red++;
    log0('  ' + (isRed ? '✅' : '❌') + ' 反证 ' + name + '：撤掉修复后' + (isRed ? '变红' : (r.status === 3 ? '锚点没找到' : '仍然通过')));
  }
  log0(red === MUTS.length ? '✅ d2226 反证 ' + red + '/' + MUTS.length + ' 全红' : '❌ d2226 反证只红了 ' + red + '/' + MUTS.length);
  if (red !== MUTS.length) process.exitCode = 1;
})();
