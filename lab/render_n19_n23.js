// render_n19_n23 · N19～N23 实渲（真 serve → 真页面 JS → 真 wxml/wxss），只读核对用，不进 runall。
// 用法：node lab/render_n19_n23.js [输出目录]    只写输出目录，不碰业务代码
const fs = require('fs'), path = require('path'), cp = require('child_process'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const OUT = process.argv[2] || '/tmp/n19n23_render'; fs.mkdirSync(OUT, { recursive: true });
const log0 = console.log; console.log = () => {};
const { pageHtml } = require('./e5b_expand');
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const base = require('./d600_weeklyreport_math.js');
console.log = log0;
const W = require('../cloudfunctions/api/weeklyreport');
const AC = require('../miniprogram/pages/report/aicards.js');
const clone = x => JSON.parse(JSON.stringify(x));
const jobs = []; const fail = [];
const emit = (name, route, data) => {
  try { fs.writeFileSync(path.join(OUT, name + '.html'), pageHtml(route, data, true).replace(/<div class="alert"[^>]*><div class="adot"[^>]*><\/div><span[^>]*>示例文字<\/span><\/div>/g, ''));  /* 周报 v.alerts 无数据，宽松模式造「示例文字」，去掉 */ jobs.push(path.join(OUT, name + '.html'), path.join(OUT, name + '.png')); }
  catch (e) { fail.push(name + '：' + (e && e.message)); }
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ───────── 库存页（N19、N23）：假数据取自 d2260/d2281
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const sh = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const U = {
  a: { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  s: { _id: 's', _openid: 'o-s', name: '贸易经理', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  p: { _id: 'p', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  k: { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '公司领导' }
};
let LIMIT = 1500000, WITH_N23 = false;
function seed() {
  const T0 = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  const b = { voided: false, party: '建龙供应商甲', truck: '晋M12345', createTime: T0, warehouse: '一号库', orgUnit: '公司领导' };
  const inn = (id, d, spec, w, p, c) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: d, totalWeight: w, totalPieces: p, items: [{ spec, weight: w, pieces: p, settled: true, costPrice: c, costAmount: c * w }] }, b);
  const out = (id, d, spec, w, p, who, unit) => ({ _id: id, code: 'CK-' + id, mode: 'out', voided: false, date: d, party: 'FAKE_客户甲', customerName: 'FAKE_客户甲', truck: '晋A00001', salesOpenid: who, orgUnit: unit, totalWeight: w, exported: true, payStatus: 'paid', warehouse: '一号库', items: [{ spec, weight: w, pieces: p, salePrice: 4000, saleAmount: w * 4000 }], wenxiBills: [], logs: [], createTime: T0 });
  S.orders = [
    inn('i1', sh(-100), 'Φ12×9000', 8, 80, 3000), inn('i2', sh(-70), 'Φ12×9000', 6, 60, 3000), inn('i3', sh(-30), 'Φ12×9000', 6, 60, 3000),
    inn('i4', sh(-90), 'Φ8盘螺', 10, 2, 3000), inn('i5', sh(-45), 'Φ16×9000', 4, 40, 3000),
    out('o1', sh(3), 'Φ12×9000', 5, 50, 'o-s', '贸易分公司'), out('o2', sh(5), 'Φ12×9000', 2, 20, 'o-a', '公司领导'),
    out('o3', sh(2), 'Φ16×9000', 6, 60, 'o-a', '公司领导'), out('o4', today, 'Φ8盘螺', 1, 0, 'o-a', '公司领导')];
  if (WITH_N23) S.orders.push(inn('i6', sh(-60), 'Φ20×9000', 3, 30, 3000), inn('i7', sh(-60), 'Φ25×9000', 1, 10, 3000), out('o5', sh(-10), 'Φ20×9000', 6.2, 62, 'o-a', '公司领导'), out('o6', sh(-9), 'Φ25×9000', 2, 20, 'o-a', '公司领导'));
  S.prices = []; S.millstock = [{ _id: 'CONFIG', fundLimit: LIMIT }];
  ['requests', 'counters', 'oplogs', 'exports', 'plans', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'uc_week_snap', 'weekly_reports', 'customer_stock_ledger'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
const api = load('cloudfunctions/api/index.js');
const WX = globalThis.wx;
WX.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }), fields: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }) }), in: function () { return this; } });
WX.pageScrollTo = () => {}; WX.getDeviceInfo = () => ({ platform: 'ios', benchmarkLevel: 50 });
async function invPage(key, role) {
  seed();
  const openid = U[key]._openid; WX._store = { user_role: role };
  const me = Object.assign({}, U[key]); let pending = 0;
  const call = async (a, d) => { pending++; try { as(openid); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x || !x.ok) throw new Error((x && x.msg) || '失败'); return x.data; } finally { pending--; } };
  const pg = mkPage('pages/inventory/index.js', { call, alert: () => {}, askNotice: async () => true, me, fetchMe: async () => me });
  pg.onLoad && pg.onLoad({}); pg.onShow && pg.onShow();
  const end = Date.now() + 8000; let idle = 0;
  while (idle < 4) { await sleep(5); idle = pending === 0 ? idle + 1 : 0; if (Date.now() > end) throw Error('页面云调用没排空'); }
  return pg;
}
const dump = (name, pg, extra) => { emit(name, 'pages/inventory/index', Object.assign({}, clone(pg.data), extra || {})); };

// ───────── 周报页（N20～N22）：假数据取自 d2261/d2262/d2280
const ADMIN = { _id: 'a1', role: 'admin', status: 'active' };
const BOSS = { _id: 'u1', role: 'boss', status: 'active', orgUnit: '公司领导' };
const deps = i => ({ today: i.today, asOfMs: i.asOfMs, approvalHours: 24, loadSources: async () => i.sources, readSnapshot: async () => null, reportBad: async () => {} });
const withBad = () => {
  const i = clone(base.input); i.approvalHours = 24; i.period = { kind: 'week' };
  i.sources.orders.rows.push({ _id: 'bad1', code: 'BAD-DATE', mode: 'out', date: 'oops', items: [] });
  i.sources.orders.rows.push({ _id: 'bad2', code: 'NOITEM', mode: 'out', date: '2026-09-12' });
  i.sources.orders.rows.push({ _id: 'bad3', code: 'RK-0912-3', mode: 'in', date: '2026-09-12', items: [{ spec: 'Φ16×9000', weight: -4.2, settled: true, costPrice: 3000, costAmount: -12600 }] });
  return i;
};
const clean = () => { const i = clone(base.input); i.approvalHours = 24; i.period = { kind: 'week' }; return i; };
const withLoss = () => {
  const i = clone(base.input); i.approvalHours = 24; i.period = { kind: 'week' };
  const mk = (id, date, w, amt, party) => ({ _id: id, code: id, mode: 'out', date, orgUnit: '电商分公司', salesOpenid: 'fake-sales-a', party, payStatus: 'unpaid', items: [{ spec: 'Φ16×9000', weight: w, pieces: 1, salePrice: amt / w, saleAmount: amt }] });
  i.sources.orders.rows.push({ _id: 'i3', code: 'IN-C', mode: 'in', date: '2026-09-22', items: [{ spec: 'Φ16×9000', weight: 2, settled: true, costPrice: 3200, costAmount: 6400 }] });
  i.sources.orders.rows.push(mk('LOSS-C', '2026-09-29', 5, 14000, 'FAKE_北辰'), mk('LOSS-B', '2026-09-30', 3, 8400, 'FAKE_通达'), mk('LOSS-A', '2026-10-01', 2, 6000, 'FAKE_华澳'));
  return i;
};
async function rptPage(role, rep, kind) {
  const me = { role, status: 'active', orgUnit: '公司领导' };
  const pg = mkPage('pages/report/index.js', { call: async a => (a === 'qWeeklyReport' ? rep : { ok: false }), alert: () => {}, askNotice: async () => true, me, fetchMe: async () => me });
  pg.data.kind = kind; pg.load(); await sleep(90); return pg;
}
const rdump = (name, pg, extra) => { const d = Object.assign({}, clone(pg.data), extra || {}); if (d.v && d.v.alerts === undefined) d.v.alerts = []; emit(name, 'pages/report/index', d); };

(async () => {
  // ═══ N19：1 业务经理（库龄↓）、2 公司领导/运维（库龄↓）、3 物采（默认序）、4 lite（业务经理）、附：库管
  let pg = await invPage('s', 'sales'); pg.setSort({ currentTarget: { dataset: { m: 'age' } } }); dump('N19-1-sales', pg); dump('N19-4-sales-lite', pg, { lite: true });
  pg = await invPage('a', 'admin'); pg.setSort({ currentTarget: { dataset: { m: 'age' } } }); dump('N19-2-admin', pg);
  pg = await invPage('p', 'purchase'); dump('N19-3-purchase', pg);
  pg = await invPage('k', 'keeper'); dump('N19-x-keeper', pg);
  // ═══ N23：1 额度快到红线（运维）、2 超卖、3 清单批量查半屏、4 lite；附：业务经理只有超卖
  WITH_N23 = true; LIMIT = 130000;
  pg = await invPage('a', 'admin');
  const cards = pg.data.n23Cards || [];
  const only = id => cards.filter(c => c.id === id);
  dump('N23-1-cap', pg, { n23Cards: only('cap') });
  dump('N23-2-over', pg, { n23Cards: only('over') });
  dump('N23-4-lite-cap', pg, { lite: true, n23Cards: only('cap') });
  dump('N23-x-admin-both', pg);
  const pgs = await invPage('s', 'sales'); dump('N23-x-sales', pgs);
  // 清单半屏：用真 lkRun 挂 lkCard，再把半屏打开
  LIMIT = 500000; pg = await invPage('a', 'admin');
  const cloud0 = WX.cloud;
  const LK = [['Φ12×9000', 18.6, 6.2], ['Φ14×9000', 40, 12.5], ['Φ18×9000', 15.4], ['Φ32×9000', 0, 3]].map(x => Object.assign({ label: x[0], has: x[1] > 0, stock: x[1], others: [], hasOther: false }, x[2] ? { qty: x[2] } : {}));
  // 假数据按云函数真实行形状（label/has/stock/others/hasOther，Excel 有吨数列时带 qty）；清单共 12 行，其中 3 行没认出规格（unknown:3）
  WX.cloud = { uploadFile: async () => ({ fileID: 'f1' }), callFunction: async () => ({ result: { ok: true, rows: LK, total: 4, hit: 3, unknown: 3, unknownRows: [{ row: 4 }, { row: 7 }, { row: 11 }] } }) };
  WX.showLoading = () => {}; WX.hideLoading = () => {};
  try { await pg.lkRun('p.xlsx', '清单-1016.xlsx', false); } catch (e) { fail.push('N23-3 lkRun：' + e.message); }
  WX.cloud = cloud0;
  dump('N23-3-lookup', pg, { lkShow: true, lookupShow: true, lkOpen: true, show: true });

  // ═══ N20：周报坏单
  const wb = withBad();
  const ra = await W.serve(ADMIN, { period: { kind: 'week' } }, deps(wb));
  const rb = await W.serve(BOSS, { period: { kind: 'week' } }, deps(wb));
  const rc = await W.serve(ADMIN, { period: { kind: 'week' } }, deps(clean()));
  let p = await rptPage('admin', clone(ra), 'week'); rdump('N20-1-admin', p); p.badOpen(); rdump('N20-2-admin-sheet', p); rdump('N20-4-admin-lite', p, { lite: true, badShow: false });
  p = await rptPage('boss', clone(rb), 'week'); rdump('N20-x-boss', p);
  p = await rptPage('admin', clone(rc), 'week'); rdump('N20-3-clean', p);

  // ═══ N21：周报期间标注 + 逐单亏损
  const wl = withLoss();
  const lb = await W.serve(BOSS, { period: { kind: 'week' } }, deps(wl)), lm = await W.serve(BOSS, { period: { kind: 'month' } }, deps(wl)), la = await W.serve(ADMIN, { period: { kind: 'month' } }, deps(wl));
  // 下面三块数据在真页由 ai 云函数异步补（出账稿／亏损风险／滞销／待确认亏损单）；这里按预览图的数造同形状的数注入
  const X_LD = { periodText: '9/21～9/27', basis: '先进先出', top: [{ k: '毛利', v: '12.468 万元' }, { k: '资金成本', v: '1.236 万元' }, { k: '收益', v: '11.232 万元', c: 'up' }] };
  const X_RK = { nRows: 2, asOf: '封存 v3 · 10-16 09:40', rows: [{ k: 'a', rank: 1, spec: '盘螺 8', tons: '15.400', band: '90 天以上', floatYuan: '−1,820.00', hasTest: false }, { k: 'b', rank: 2, spec: '螺纹 20', tons: '28.100', band: '61～90 天', floatYuan: '−960.50', hasTest: false }] };
  const X_SL = { cells: [{ k: '规格', v: 'Φ14×9000' }, { k: '连续没出货', v: '41 天' }, { k: '在库', v: '36.400 吨' }] };
  p = await rptPage('boss', clone(lb), 'week'); rdump('N21-1-boss-week', p, { ld: X_LD, rk: X_RK });
  p = await rptPage('boss', clone(lm), 'month'); rdump('N21-2-boss-month', p, { lossN: 2, rk: X_RK, sl: X_SL }); rdump('N21-3-boss-month-lossAll', p); rdump('N21-5-boss-month-lite', p, { lite: true });
  p = await rptPage('admin', clone(la), 'month'); rdump('N21-4-admin-month', p, { ld: X_LD, sl: X_SL });

  // ═══ N22：周报 AI 建议三段式（本周）
  const SL = { hit: { spec: 'Φ20', title: 'Φ20 已 23 天没出过一吨', cells: [{ label: '没出货', v: '23 天' }, { label: '在库', v: '18.600 吨' }, { label: '超门槛', v: '3 天' }], src: '出库单 最近一笔 10-08', btn: '看测算', calc: { costFen: 74400000, dayFen: 1610, accFen: 5000, markFen: 400000, perFen: 390000, diffFen: 10000, idleDays: 23, slowDays: 20, tons: '18.600', stockFen: 90000000, stockPct: 83 } } };
  const three = { line: '12×9 压价', full: '问题：12×9 这周被压价，少赚 0.866 万元\n依据：每吨比均价低 85 元，出库 101.882 吨，占降幅 71%\n下一步：①看 12×9 的出库；②问 AI 为什么降', can: true, stale: false };
  const RKSP = { sp: { strip: [{ title: '三级螺纹 25 报价比成本低 60.00 元/吨', cells: [{ l: '报价', n: '3,330.00 元/吨' }, { l: '成本', n: '3,390.00 元/吨' }, { l: '差', n: '−60.00 元/吨' }], label: '指导价、入库成本', act: '看测算' }] } };
  const stuck = [{ k: 'est', v: '35.784', u: '吨', n: 3, tap: true }];
  p = await rptPage('boss', clone(lb), 'week');
  const L = p.data.lossAll;
  const stack = (ai, v, focus) => { const all = AC.build({ sl: SL, rk: RKSP, ai, lossAll: L, v }); return all.filter(c => c.id === focus).concat(all.filter(c => c.id !== focus)); };
  rdump('N22-1-judge', p, { aiCards: stack(three, {}, 'ai') });
  rdump('N22-2-lossord', p, { aiCards: stack(three, {}, 'lossord') });
  rdump('N22-3-slow', p, { aiCards: stack(three, {}, 'slow') });
  // 2026-10-17 退回项 2：N22-4 走真正的取数不完整状态——周报回包 complete:false＋ESTIMATE_NOT_SETTLED（ref.total=3 张、35.784 吨），不再往完整周报里塞假卡
  { const inc = { ready: false, complete: false, code: 'SOURCE_INCOMPLETE', missing: [], summary: null, comparison: null, factors: null, blocks: [], period: clone(lb.period), asOfBJ: lb.asOfBJ, calculationVersion: lb.calculationVersion }; inc.bottlenecks = ([{ code: 'ESTIMATE_NOT_SETTLED', quantityMilli: 35784, ref: { ids: ['i1', 'i2', 'i3'], total: 3, capped: false } }]);
    const pi = await rptPage('boss', inc, 'week'); rdump('N22-4-incomplete', pi);
    fs.writeFileSync(path.join(OUT, 'n22_incomplete.json'), JSON.stringify({ stamps: pi.data.v.stamps, con: pi.data.v.con, ok: pi.data.v.ok, aiCards: pi.data.aiCards, cards: pi.data.v.cards }, null, 1)); }
  rdump('N22-5-lite', p, { lite: true, aiCards: stack(three, {}, 'lossord') });
  rdump('N22-x-natural', p, {});
  // 同时导出各帧的卡栈文字，便于文字比对
  fs.writeFileSync(path.join(OUT, 'n22_cards.json'), JSON.stringify({ natural: p.data.aiCards, judge: stack(three, {}, 'ai') }, null, 1));
  fs.writeFileSync(path.join(OUT, 'n23_cards.json'), JSON.stringify(cards, null, 1));

  let r = { status: 0 };
  for (let k = 0; k < jobs.length; k += 2) {
    const sheet = /N20-2|N23-3/.test(jobs[k]);   // 半屏是 fixed 贴底，视口固定 1500 才贴在手机屏底
    const env = Object.assign({}, process.env, sheet ? { E5C_H: '1500', E5C_MAX: '1500' } : { E5C_H: '1400', E5C_MAX: '4200' });
    for (let t = 0; t < 3 && !fs.existsSync(jobs[k + 1]); t++) r = cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), jobs[k], jobs[k + 1]], { stdio: 'inherit', env });
    if (!fs.existsSync(jobs[k + 1])) fail.push('截图失败 ' + jobs[k]);
  }
  console.log('渲染失败：', JSON.stringify(fail)); console.log('done', OUT, r.status);
  process.exit(0);
})().catch(e => { console.log('❌ 崩：' + (e && e.stack || e)); process.exit(1); });
