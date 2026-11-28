// d1820 · 2026-10-15 用户令：「把业务经理的库存功能开了，仅限于贸易分公司的业务经理」
//   a 看板：贸易分公司业务经理看得到「库存」入口（salesInv），格子里进货价、经营周报仍不给；电商分公司业务经理、没填单位的业务经理、其他岗位该怎样还怎样
//   b 库存页：贸易分公司业务经理打开出数（houses 有货、seeMoney、无额度块、无读取失败条）
//   c 服务端：qCustHeld 只对贸易分公司业务经理放开；电商分公司业务经理仍拒；qBoot 对业务经理仍无额度数
//   d 其他岗位 qCustHeld 不变（库管、物采、领导过；客户、闻喜库拒）
//   反证：D1820_REVERT=1 把三处改动在内存里换回原文，必须红
// 用法：node lab/d1820_sales_trade_inventory.js
const fs = require('fs'), path = require('path');
const REVERT = process.env.D1820_REVERT === '1';
const UNDO = [
  ['miniprogram/pages/stock/index.js', "salesInv: r === 'sales' && !!_me && _me.role === 'sales' && String(_me.orgUnit || '') === '贸易分公司',", "salesInv: false,"],
  ['cloudfunctions/api/index.js', " && !(me.role === 'sales' && String(me.orgUnit || '') === '贸易分公司')) return fail('当前岗位看不了仓库占用')", ") return fail('当前岗位看不了仓库占用')"]
];
if (REVERT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments), fp = typeof f === 'string' ? f.replace(/\\/g, '/') : '';
    const us = fp ? UNDO.filter(u => fp.endsWith(u[0])) : [];
    if (!us.length) return s;
    let t = String(s);
    for (const u of us) { if (t.indexOf(u[1]) < 0) { console.log('撤修锚点没找到：' + u[0]); process.exit(3); } t = t.split(u[1]).join(u[2]); }
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t);
  };
  const Module = require('module'), js = Module._extensions['.js'];
  Module._extensions['.js'] = function (mod, filename) {
    const fp = filename.replace(/\\/g, '/'), us = UNDO.filter(u => fp.endsWith(u[0]));
    if (!us.length) return js(mod, filename);
    let t = orig.call(fs, filename, 'utf8');
    for (const u of us) { if (t.indexOf(u[1]) < 0) { console.log('撤修锚点没找到：' + u[0]); process.exit(3); } t = t.split(u[1]).join(u[2]); }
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
const SPEC = 'Φ16×9000';
const mk = (id, role, unit, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, unit === undefined ? {} : { orgUnit: unit }, extra || {});
const U = {
  st: mk('st', 'sales', '贸易分公司'),
  se: mk('se', 'sales', '电商分公司'),
  s0: mk('s0', 'sales', ''),
  b: mk('b', 'boss', '公司领导'), bt: mk('bt', 'boss', '贸易分公司'),
  k: mk('k', 'keeper'), p: mk('p', 'purchase'), a: mk('a', 'admin'),
  g: mk('g', 'guest', undefined, { companyName: '客户甲公司', companyKey: 'kehujia' }), w: mk('w', 'wenxi')
};
function seed() {
  const T0 = new Date(Date.now() - 3600000);
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  S.orders = [
    { _id: 'i1', code: 'RK-T1', mode: 'in', voided: false, date: sh(-5), party: '建龙供应商甲', truck: '晋M88990', createTime: T0, totalWeight: 30, totalPieces: 7,
      settleStatus: 'settled', items: [{ spec: SPEC, weight: 30, pieces: 7, settled: true, costPrice: 3122, costAmount: 93660 }] },
    { _id: 'o1', code: 'TH-T1', mode: 'out', voided: false, date: sh(-1), party: '客户甲', customerName: '客户甲', truck: '晋A77660', salesOpenid: 'o-st', salesManager: 'st', orgUnit: '贸易分公司',
      createTime: T0, totalWeight: 10, totalPieces: 3, exported: true, payStatus: 'paid', totalSale: 40000, items: [{ spec: SPEC, weight: 10, pieces: 3, salePrice: 4000, saleAmount: 40000, truck: '晋A77660' }], wenxiBills: [], logs: [] }];
  S.prices = [{ _id: 'pr1', date: sh(-10), spread: 10, items: [{ diameter: 16, category: '螺纹钢', mill: 3911, price: 3901 }], createTime: T0 }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['plans', 'requests', 'counters', 'oplogs', 'exports', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'customer_stock_jobs', 'customer_stock_ledger', 'notices', 'uc_week_snap', 'weekly_reports', 'recon_exceptions'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
const api = load('cloudfunctions/api/index.js');
const raw = async (who, a, d) => { as(U[who]._openid); return api.main(Object.assign({ action: a }, d || {})); };
const W = globalThis.wx;
W.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }), fields: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }) }), in: function () { return this; } });
W.pageScrollTo = () => {};
W.getDeviceInfo = () => ({ platform: 'ios', benchmarkLevel: 50 });
async function page(who, rel) {
  seed();
  W._store = { user_role: U[who].role };
  let pending = 0;
  const call = async (a, d) => { pending++; try { const x = await raw(who, a, d); if (!x || !x.ok) throw new Error((x && x.msg) || '失败'); return x.data; } finally { pending--; } };
  const pg = mkPage(rel, { call: call, alert: () => {}, askNotice: async () => true, me: Object.assign({}, U[who]), fetchMe: async () => Object.assign({}, U[who]) });
  pg.onLoad && pg.onLoad({});
  pg.onShow && pg.onShow();
  const end = Date.now() + 5000; let idle = 0;
  while (idle < 3) { await new Promise(r => setImmediate(r)); idle = pending === 0 ? idle + 1 : 0; if (Date.now() > end) throw Error('页面云调用没排空：' + rel); }
  pg.onHide && pg.onHide();
  return pg;
}
(async () => {
  console.log('\n【d1820】贸易分公司业务经理开库存');
  // a 看板
  const wxml = fs.readFileSync(path.join(ROOTP, 'miniprogram/pages/stock/index.wxml'), 'utf8');
  // 10-25 问108-15（Fable 裁，8651d34b）：进货价格格撤 !bossOnly（公司领导也能看）；改钉新写法，!isKeeperV、!isSalesV 仍钉，另加「条件里不得再有 bossOnly」
  // 2026-11-01 问361（登记没跟上，只收严）：进货价格子 wx:if 现行写法多了 && !noMoney（问202-服1 集采去钱），锚点跟到现行文，仍要求 !isSalesV 在前
  // 2026-11-05 问583：问564（694f45689，台账 1075 行，用户令三本账领导看板同一套；问577 审核认可同改动）进货价格子去 !noMoney。锚点改为整条 wx:if 恰好等于现行写法，!isKeeperV、!isSalesV 仍钉，bossOnly 不得回头
  ok('a0', /<view class="grid" wx:if="\{\{!isSalesV \|\| salesInv\}\}">/.test(wxml) && /wx:if="\{\{priceReady && !isKeeperV && !isSalesV\}\}" bindtap="togglePrice"/.test(wxml) && !/priceReady[^"]*bossOnly[^"]*"\s+bindtap="togglePrice"/.test(wxml) && /wx:if="\{\{canReport\}\}" bindtap="goReport"/.test(wxml), '模板：grid 条件为 !isSalesV || salesInv；进货价格子加 !isSalesV；周报仍认 canReport');
  const BD = 'pages/stock/index.js';
  const dv = {};
  for (const w of ['st', 'se', 's0', 'b', 'bt', 'k', 'p', 'a']) { seed(); W._store = { user_role: U[w].role }; const pg = mkPage(BD, { call: async () => [], alert: () => {}, askNotice: async () => true, me: Object.assign({}, U[w]), fetchMe: async () => Object.assign({}, U[w]) }); pg.onLoad && pg.onLoad({}); pg.onShow && pg.onShow(); await new Promise(r => setTimeout(r, 60)); dv[w] = pg.data; }
  ok('a1', dv.st.isSalesV === true && dv.st.salesInv === true, '贸易分公司业务经理：salesInv=true（grid 显示「库存」）');
  ok('a2', dv.st.canReport === false && dv.st.isSalesV === true, '贸易分公司业务经理：经营周报仍不给（canReport=false），进货价格子被 isSalesV 挡');
  ok('a3', dv.se.salesInv === false && dv.s0.salesInv === false, '电商分公司业务经理、没填单位的业务经理：salesInv=false（看板仍不出库存入口）');
  ok('a4', ['b', 'bt', 'k', 'p', 'a'].every(w => dv[w].salesInv === false && dv[w].isSalesV === false), '其他岗位：salesInv=false、isSalesV=false（grid 条件 !isSalesV 照旧为真）');
  // b 库存页
  const pt = await page('st', 'pages/inventory/index.js');
  const specs = [].concat.apply([], (pt.data.houses || []).map(h => h.specs || []));
  const s16 = specs.filter(s => s.spec === SPEC)[0];
  ok('b1', !pt.data.error && pt.data.loading === false && !!s16 && JSON.stringify(s16).indexOf('20.000') >= 0, '贸易分公司业务经理库存页出数：Φ16 在库 20.000 吨（error=' + JSON.stringify(pt.data.error) + '）');
  ok('b2', pt.data.seeMoney === true && pt.data.custHeldErr === false, '库存页 seeMoney=true、无「读取失败」条（custHeldErr=' + pt.data.custHeldErr + '）');
  ok('b3', pt.data._capHas !== true && !pt.data.capHas, '库存页不出预付额度块');
  // c 服务端
  seed();
  let r = await raw('st', 'qCustHeld');
  ok('c1', r.ok === true && r.data && r.data.weight === 0, '贸易分公司业务经理 qCustHeld 放行（仓库占用吨，无钱）');
  r = await raw('se', 'qCustHeld');
  ok('c2', r.ok === false, '电商分公司业务经理 qCustHeld 仍拒（' + r.msg + '）');
  r = await raw('s0', 'qCustHeld');
  ok('c3', r.ok === false, '没填单位的业务经理 qCustHeld 仍拒（' + r.msg + '）');
  r = await raw('st', 'qBoot', { today: today });
  const js = JSON.stringify(r);
  // 2026-11-14 问1081-26：问736（11-07 用户令「所有金额对业务经理全部开放」）额度只「看」放开业务经理（非寄存单位）。夹具 millstock.CONFIG.fundLimit=1500000，手算：额度数 1500000；无充值批次时期初批 1 条、金额=额度 1500000；业务经理可看批次 canSeeBatch=true
  ok('c4', r.ok && r.data.config.fundLimit === 1500000 && (r.data.config.fundBatches || []).length === 1 && r.data.config.fundBatches[0].amount === 1500000 && r.data.config.canSeeBatch === true, '贸易分公司业务经理 qBoot 可看额度数 1500000、期初批 1 条金额 1500000、canSeeBatch=true（问736）');
  ok('c5', r.ok && js.indexOf('3122') >= 0 && (r.data.orders || []).some(o => o.mode === 'in'), '贸易分公司业务经理 qBoot 带入库采购价 3122（10-05、10-10 口径）');
  r = await raw('se', 'qBoot', { today: today });
  ok('c6', r.ok && !(r.data.orders || []).some(o => o.mode === 'in') && JSON.stringify(r).indexOf('3122') < 0 && r.data.config.fundLimit === 1500000, '电商分公司（已撤单位）业务经理 qBoot 仍无入库单（夹具入库单无单位、被单位范围挡掉）、无 3122；额度数按问736 可看 1500000（非寄存单位业务经理）');
  // d 其他岗位 qCustHeld 不变
  const exp = { k: true, p: true, b: true, a: true, g: false, w: false };
  for (const w of Object.keys(exp)) { r = await raw(w, 'qCustHeld'); ok('d1', (r.ok === true) === exp[w], w + ' qCustHeld ' + (exp[w] ? '过' : '拒') + '（实得 ' + (r.ok ? '过' : '拒') + '）'); }
  console.log(bad ? '\n❌ d1820 失败 ' + bad + ' 项' : '\n✅ d1820 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
