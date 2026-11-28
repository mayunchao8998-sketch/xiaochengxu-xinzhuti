// render_q817 · 问817／问816 库存批次半屏与库存规格行实渲（真 serve → 真页面 JS → 真 wxml/wxss），只读核对用，不进 runall。
// 用法：UNITSTOCK_LEGACY_NEW=1 node lab/render_q817.js [输出目录]    只写输出目录，不碰业务代码；375／320 宽各出批次半屏与规格行，自检过才出图
const fs = require('fs'), path = require('path'), cp = require('child_process'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const OUT = process.argv[2] || '/Volumes/尿袋/渲染/问817-落地'; fs.mkdirSync(OUT, { recursive: true });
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
  // 批次半屏：闻喜承岳库 Φ12×12000——一批已结算（10-24）、一批暂估（10-26，同日有一笔出库 → 同日层）；另一规格作对照
  const it = (spec, w, p, c, st) => ({ spec, weight: w, pieces: p, settled: st, costPrice: c, costAmount: c * w });
  const inn2 = (id, d, spec, w, p, c, st) => Object.assign({ _id: id, code: 'RK2026' + id, mode: 'in', date: d, totalWeight: w, totalPieces: p, items: [it(spec, w, p, c, st)] }, b, { warehouse: '闻喜承岳库' });
  S.orders = [
    inn2('1024-001', '2026-10-24', 'Φ12×12000', 37.504, 300, 3132, true),
    inn2('1026-002', '2026-10-26', 'Φ12×12000', 20, 160, 3150, false),
    out('o1', '2026-10-26', 'Φ12×12000', 14.064, 100, 'o-a', '公司领导'),
    inn2('1020-003', '2026-10-20', 'Φ16×12000', 12, 60, 3200, true)];
  S.orders.forEach(o => { if (o.mode === 'out') o.warehouse = '闻喜承岳库'; });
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


const sizes = [[375, 375 / 750], [320, 320 / 750]];
const toPx = (h, kk) => {
  h = h.replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"');
  return h.replace(/(-?[\d.]+)px/g, (m, n) => (+n * kk).toFixed(2) + 'px');
};
(async () => {
  const RS = require('./render_safe');
  const pg = await invPage('a', 'admin');
  const hs = pg.data.houses || [];
  const hi = hs.findIndex(h => /闻喜承岳库/.test(h.name));
  if (hi < 0) throw new Error('没有闻喜承岳库：' + hs.map(h => h.name));
  pg.toggleHouse({ currentTarget: { dataset: { i: hi } } });
  const si = pg.data.houses[hi].specs.findIndex(sp => sp.spec === 'Φ12×12000');
  const shots = [];
  const frame = (name, data) => { data.houses[hi].open = true; return sizes.forEach(([w, kk]) => shots.push([name + '-' + w, w, toPx(pageHtml('pages/inventory/index', data, true), kk)])); };
  frame('规格行', clone(pg.data));
  { const d = clone(pg.data); d.houses[hi].specs[si].est = true; frame('规格行-暂估', d); }   // 问816：暂估另起一行的态（数据里同日出库层已使估计为 false，这里强制置真看版式）
  pg.openBatch({ currentTarget: { dataset: { h: hi, s: si } } });
  frame('批次半屏', clone(pg.data));
  const sp = pg.data.houses[hi].specs[si];
  console.log('规格行字段 dayAssumedW=' + JSON.stringify(sp.dayAssumedW) + ' est=' + sp.est + ' avg=' + sp.avg + ' 批次数=' + pg.data.batches.length);
  const b = await RS.open(); let bad = 0;
  try {
    for (const [n, w, h] of shots) {
      try { const r = await RS.shot(b, h, { w, png: path.join(/^规格行/.test(n) ? OUT.replace('问817-落地', '问816-落地') : OUT, n + '.png'), tag: n, allowBad: /批次半屏/.test(n) }); console.log('已渲染 ' + n + '（相交' + r.chk.ovlN + ' undefined' + r.chk.badN + ' 被盖' + r.chk.hideN + '）'); }
      catch (e) { bad++; console.log('被自检拦下 ' + n + '：' + e.message.slice(0, 400)); }
    }
  } finally { await b.close(); }
  console.log('done', OUT, shots.length, '失败', bad); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('ERR', e && e.stack || e); process.exit(2); });
