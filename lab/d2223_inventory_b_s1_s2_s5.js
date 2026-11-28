// d2223 · 2026-10-16 B 组 S1/S2/S5
//   S1 贸易分公司业务经理库存页、库存导出：实物吨、件用服务端全库聚合 specAgg（自己单据里只有自己的出库，自算会虚高）
//      手算：Φ12×9000 入库 20 吨 200 件（公司领导）、公司领导出库 5 吨 50 件、该业务经理自己出库 3 吨 30 件 → 全库在库 12.000 吨 120 件；
//            业务经理自算只扣自己的 3 吨 → 17.000（虚高）；盘螺 Φ8 入库 10 吨：件数不显示（0）
//      页面 bal=12.000、pieces=120；成本按「均价不变」缩放（均价 3,000 → 在库成本 36,000 元，不是 51,000）；导出（listx inventory，角色 sales）在库吨 12.000
//      对照：公司领导（admin）页面不受影响（仍按自己手里全部单据算 12.000）
//   S2 qCustHeld 预聚合缓存 20 秒：第二次不再全表翻页读台账（只读取次数，不改口径）；岗位闸在缓存之前（非授权岗仍拒）
//   S5 库存页搜索后合计：筛出的行里有「待核」金额时合计写「待核」，不把它当 0 加进去还写成确数（页头 ¥ 前缀同时去掉）
//   反证（内存替换）：S1 页面不用 specAgg → 红；S1 导出不覆盖 → 红；S2 去缓存 → 红；S5 去 fMiss → 红
// 用法：node lab/d2223_inventory_b_s1_s2_s5.js
const fs = require('fs'), path = require('path');
const MUT = process.env.D2223_MUT ? JSON.parse(process.env.D2223_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments);
    const fp = typeof f === 'string' ? f.replace(/\\/g, '/') : '';
    const hit = fp ? MUT.list.filter(m => fp.endsWith(m.file)) : [];
    if (!hit.length) return s;
    let t = String(s);
    for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file); process.exit(3); } t = t.split(m.from).join(m.to); }
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t);
  };
  const M = require('module'), js = M._extensions['.js'];
  M._extensions['.js'] = function (mod, filename) {
    const fp = filename.replace(/\\/g, '/'), hit = MUT.list.filter(m => fp.endsWith(m.file));
    if (!hit.length) return js(mod, filename);
    let t = orig.call(fs, filename, 'utf8');
    for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file); process.exit(3); } t = t.split(m.from).join(m.to); }
    mod._compile(t, filename);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const ROOTP = path.join(__dirname, '..');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const sh = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const U = {
  a: { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  s: { _id: 's', _openid: 'o-s', name: '贸易经理', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  x: { _id: 'x', _openid: 'o-x', name: '别单位经理', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '电商分公司' }
};
function seed() {
  const T0 = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U.a, U.s, U.x].map(u => Object.assign({}, u));
  const base = { voided: false, party: '建龙供应商甲', truck: '晋M12345', createTime: T0, warehouse: '一号库', orgUnit: '公司领导' };
  const inn = (id, d, spec, w, p, c) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: d, totalWeight: w, totalPieces: p,
    items: [{ spec: spec, weight: w, pieces: p, settled: true, costPrice: c, costAmount: c * w }] }, base);
  const out = (id, d, spec, w, p, who, unit) => ({ _id: id, code: 'CK-' + id, mode: 'out', wxStatus: 'done', voided: false, date: d, party: '客户甲', customerName: '客户甲', truck: '晋A00001',
    salesOpenid: who, orgUnit: unit, totalWeight: w, exported: true, payStatus: 'paid',
    items: [{ spec: spec, weight: w, pieces: p, salePrice: 4000, saleAmount: w * 4000 }], wenxiBills: [], logs: [], createTime: T0 });
  S.orders = [inn('i1', sh(-30), 'Φ12×9000', 20, 200, 3000), out('o1', sh(-25), 'Φ12×9000', 5, 50, 'o-a', '公司领导'),
    out('o2', sh(-20), 'Φ12×9000', 3, 30, 'o-s', '贸易分公司'), inn('i2', sh(-30), 'Φ8盘螺', 10, 2, 3000)];
  S.prices = [];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['requests', 'counters', 'oplogs', 'exports', 'plans', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'uc_week_snap', 'weekly_reports', 'customer_stock_ledger'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
const api = load('cloudfunctions/api/index.js');
const W = globalThis.wx;
W.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }), fields: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }) }), in: function () { return this; } });
W.pageScrollTo = () => {};
W.getDeviceInfo = () => ({ platform: 'ios', benchmarkLevel: 50 });
async function page(openid, role) {
  seed();
  W._store = { user_role: role };
  const me = Object.assign({}, openid === 'o-a' ? U.a : U.s);
  let pending = 0;
  const call = async (a, d) => { pending++; try { as(openid); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x || !x.ok) throw new Error((x && x.msg) || '失败'); return x.data; } finally { pending--; } };
  const pg = mkPage('pages/inventory/index.js', { call: call, alert: () => {}, askNotice: async () => true, me: me, fetchMe: async () => me });
  pg.onLoad && pg.onLoad({}); pg.onShow && pg.onShow();
  const end = Date.now() + 8000; let idle = 0;
  while (idle < 4) { await new Promise(r => setTimeout(r, 5)); idle = pending === 0 ? idle + 1 : 0; if (Date.now() > end) throw Error('页面云调用没排空'); }
  return pg;
}
const rowOf = (pg, re) => { let r = null; (pg.data.houses || []).forEach(h => (h.specs || []).forEach(sp => { if (!r && re.test(sp.spec)) r = sp; })); return r; };
async function main() {
  // ── S2 缓存（放最前：缓存是进程内的，先于任何页面的读）
  seed();
  S.customer_stock_ledger = [{ _id: 'l1', spec: 'Φ12×9000', direction: 'in', weight: 7, pieces: 70, customerOpenid: 'o-g' }];
  as('o-a'); let r = await api.main({ action: 'qCustHeld' });
  ok('S2.首次', r.ok && r.data.weight === 7, '首次读台账：客户存货 ' + (r.data && r.data.weight) + ' 吨（手算 7.000）');
  S.customer_stock_ledger.push({ _id: 'l2', spec: 'Φ12×9000', direction: 'in', weight: 3, pieces: 30, customerOpenid: 'o-g' });
  as('o-k'); S.users.push({ _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true });
  r = await api.main({ action: 'qCustHeld' });
  ok('S2.缓存', r.ok && r.data.weight === 7, '20 秒内第二次读命中预聚合（台账刚加了 3 吨仍给 ' + (r.data && r.data.weight) + '，口径是「短缓存」）');
  as('o-x'); r = await api.main({ action: 'qCustHeld' });
  ok('S2.闸', !r.ok && /看不了仓库占用/.test(r.msg || ''), '岗位闸在缓存之前：别单位业务经理仍拒（' + (r.msg || r.ok) + '）');
  as('o-s'); r = await api.main({ action: 'qCustHeld' });
  ok('S2.贸易分公司', r.ok && r.data.weight === 7, '贸易分公司业务经理仍可读（' + (r.data && r.data.weight) + '）');
  // ── S1 页面
  const ps = await page('o-s', 'sales');
  const r12 = rowOf(ps, /Φ12/), r8 = rowOf(ps, /盘螺/);
  ok('S1.吨', r12 && r12.bal === '12.000', '贸易分公司业务经理 Φ12 在库 ' + (r12 && r12.bal) + ' 吨（全库手算 12.000，自算虚高是 17.000）');
  ok('S1.件', r12 && r12.pieces === 120, 'Φ12 件数 ' + (r12 && r12.pieces) + '（手算 120）');
  ok('S1.盘螺', r8 && r8.bal === '10.000' && (r8.pieces === 0 || r8.pieces === undefined), '盘螺 Φ8 在库 ' + (r8 && r8.bal) + ' 吨，件数 ' + (r8 && r8.pieces) + '（盘螺不记件，手算 0）');
  ok('S1.成本', r12 && String(r12.amt) === '36,000.00' && String(r12.avg) === '3,000.00', 'Φ12 在库成本 ' + (r12 && r12.amt) + '、均价 ' + (r12 && r12.avg) + '（均价不变 3,000，成本 12 吨×3,000＝36,000，不是 51,000）');
  // 对照：公司领导照旧
  const pa = await page('o-a', 'admin');
  const a12 = rowOf(pa, /Φ12/);
  ok('S1.对照', a12 && a12.bal === '12.000' && a12.pieces === 120, '运维（手里全部单据）Φ12 ' + (a12 && a12.bal) + ' 吨 ' + (a12 && a12.pieces) + ' 件，不受影响');
  // ── S1 导出
  const LX = require(path.join(ROOTP, 'cloudfunctions/export/listx.js'));
  const PRICE = require(path.join(ROOTP, 'cloudfunctions/export/price.js')), SPK = require(path.join(ROOTP, 'cloudfunctions/export/speckey.js')), SPC = require(path.join(ROOTP, 'cloudfunctions/export/specs.js'));
  const lxApi = who => async (a, d) => { as(who); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x || !x.ok) throw new Error((x && x.msg) || '失败'); return x.data; };
  seed();
  const ex = await LX.build('inventory', {}, { api: lxApi('o-s'), role: 'sales', PRICE: PRICE, specKey: SPK.specKey || SPK, normSpec: SPC.normSpec || SPC, today: today, bookRem: PRICE.stockRemain(S.orders.filter(o => !o.stockOwner), {}) });
  const e12 = (ex.rows || []).find(r => /Φ12/.test(String(r[0])));
  // 2026-11-21 问1169：导出表头已加批次列（入库日／单号／剩余吨／采购价／库龄），在库吨、在库成本列位置后移——按表头名取列，不再钉死下标
  const iW = (ex.head || []).indexOf('在库吨'), iC = (ex.head || []).indexOf('在库成本（元）');
  ok('S1.导出', iW >= 0 && iC >= 0 && e12 && Number(e12[iW]) === 12 && Number(e12[iC]) === 36000, '导出 Φ12 在库吨 ' + (e12 && e12[iW]) + '、在库成本 ' + (e12 && e12[iC]) + '（手算 12.000／36000）');
  // ── S5 搜索合计
  const p5 = await page('o-a', 'admin');
  const full = p5.fullHouses || p5.data.houses;
  const sp12 = full.map(h => (h.specs || []).find(x => /Φ12/.test(x.spec))).find(Boolean);
  // 问1166 旧：sp12.amt = '待核'; sp12.avg = '待核';（产品现状：缺价行金额写「—」，全站不出「待核」）
  sp12.remMiss = true; sp12.amt = '—'; sp12.avg = '—';
  p5.onSearch({ detail: { value: 'Φ12' } });
  // 问1166 旧：p5.data.total.amount === '待核'
  ok('S5.合计', p5.data.total.amount === '—' && !/待核|磅差|‰/.test(String(p5.data.total.amount)), '搜索后筛出行含缺价：页头合计 ' + p5.data.total.amount + '（不得是确数 0）');
  // 问1166 旧：amount === '待核'
  ok('S5.库房', (p5.data.houses[0] || {}).amount === '—' && !/待核|磅差|‰/.test(String((p5.data.houses[0] || {}).amount)), '库房行金额 ' + ((p5.data.houses[0] || {}).amount));
  sp12.remMiss = false; sp12.amt = '36,000';
  p5.onSearch({ detail: { value: 'Φ12' } });
  ok('S5.无待核', p5.data.total.amount === '36,000.00', '行无待核时合计照旧是确数（问343 元两位千分位；' + p5.data.total.amount + '）');
  const wxml = fs.readFileSync(path.join(ROOTP, 'miniprogram/pages/inventory/index.wxml'), 'utf8');
  // 问1166 旧：锚点 {{total.amount === '待核' ? '' : total.amount}}；现为 === '—'，且 wxml 去注释后不得再有 待核／磅差／‰
  ok('S5.前缀', wxml.indexOf("{{total.amount === '—' ? '' : total.amount}}") >= 0 && !/¥/.test(wxml.replace(/<!--[\s\S]*?-->/g, '')) && !/待核|磅差|‰/.test(wxml.replace(/<!--[\s\S]*?-->/g, '')), '页头「—」前不挂 ¥，wxml 无 待核／磅差／‰'); // 2026-10-31 问343：只换锚点，判据不变（¥ 前缀整体改标签带元，待核仍不出数）
  const js = fs.readFileSync(path.join(ROOTP, 'miniprogram/pages/inventory/index.js'), 'utf8');
  ok('S5.旧注释', js.indexOf('已于 2026-08-28 改回') < 0, '过时注释「已改回加权」已删');
  console.log(bad ? 'd2223 ❌ ' + bad + ' 项不过' : 'd2223 ✅ 全过');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(2); });
