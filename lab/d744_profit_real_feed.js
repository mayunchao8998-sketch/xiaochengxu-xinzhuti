// d744 · O2 利润页（出库定价）最新数据 ＋ 四态（任务书乙节 O2/O4）
// d509 用的是假 call：给业务经理喂了入库单。这里把页面真本（mkPage）接到 api 真本上，同一份库各岗位跑一遍：
//   s1 公司领导：ready（在库 500 吨）——对照组
//   s2 业务经理：页面要算在库就得拿到入库单；服务端 qOrders 对业务经理不下发进货单（d55 定的口径）→ 看现状是不是「当前无在库货物」假空
//   s3 四态：loading（取数中）/ ready / empty（库里真没入库单）/ error（云调用失败：报错、不出空表、不当 0 成本）
//   s4 静默重取（live 轮询那一路 load(true)）：库里新入库，页面跟着变；正在填的价格、吨数不被冲掉
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
let bad = 0, warn = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
// 业务经理那条是口径缺口（要审核定：服务端出在库汇总，还是放开进货单），默认只报 ⚠️ 不判红；D744_STRICT=1 判红
const note = (c, m) => { if (process.env.D744_STRICT) return ok(c, m); console.log((c ? '  ✅ ' : '  ⚠️ ') + m + (c ? '' : '（缺口，待审核定）')); if (!c) warn++; };
const E = '电商分公司';
const U = {
  bT: { _id: 'bT', _openid: 'o-bTop', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导', company: '演练公司' },
  sE: { _id: 'sE', _openid: 'o-sE', name: '电商业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E, company: '演练公司' },
  a: { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '' }
};
function seed(withIn) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__throwNth = null; S.__sent = [];
  S.users = Object.values(U).map(u => Object.assign({}, u));
  S.orders = withIn ? [{ _id: 'in1', code: 'RK-1', mode: 'in', voided: false, date: '2026-09-20', party: '演练厂', orgUnit: E,
    items: [{ spec: 'Φ14×9000', weight: 500, pieces: 200, price: 3000 }], totalWeight: 500, settleStatus: 'none' }] : [];
  S.prices = []; S.requests = []; S.oplogs = []; S.counters = []; S.plans = [];
}
const callAs = who => async (a, d) => {
  as(U[who]._openid);
  const x = await api.main(Object.assign({ action: a }, d || {}));
  if (!x || !x.ok) { if (a === 'qOrders' || a === 'qPrices') throw new Error((x && x.msg) || '失败'); return null; }   // AI 等旁路不在本题里，取不到当没有
  return x.data;
};
const flush = () => new Promise(r => setTimeout(r, 60));
async function page(who, opt) {
  globalThis.wx = globalThis.wx || {};
  let gate = null, fail = false;
  const base = callAs(who);
  const call = async (a, d) => {
    if (gate) await gate.p;
    if (opt && opt.fail && (a === 'qOrders' || a === 'qPrices')) throw new Error('网络断了');
    return base(a, d);
  };
  const pg = mkPage('pages/profit/index.js', { call, alert: () => {}, askNotice: async () => true, me: Object.assign({}, U[who]), fetchMe: async () => Object.assign({}, U[who]) });
  globalThis.wx._store = { user_role: U[who].role };
  pg._hold = () => { let r; gate = { p: new Promise(x => { r = x; }) }; gate.go = () => { const g = gate; gate = null; r(); return g; }; return gate; };
  pg.onLoad && pg.onLoad({});
  return pg;
}
const bal = pg => (pg._stock || []).reduce((s, x) => s + Number(x.bal || 0), 0);
const stop = pg => { pg.onHide && pg.onHide(); };

(async function () {
  console.log('\n【d744】O2 利润页最新数据 · 四态（页面真本＋api 真本）');

  console.log('\ns1 公司领导（对照）');
  seed(true);
  let pg = await page('bT');
  pg.onShow(); await flush();
  ok(!pg.data.error && pg.data.hasStock && Math.abs(bal(pg) - 500) < 1e-6, 'ready：在库 500 吨（' + bal(pg) + '，error=' + JSON.stringify(pg.data.error) + '）');
  stop(pg);

  console.log('\ns2 业务经理（真服务端）');
  seed(true);
  as(U.sE._openid);
  const qo = await api.main({ action: 'qOrders' });
  const nIn = ((qo && qo.data) || []).filter(o => o.mode === 'in').length;
  console.log('    （服务端 qOrders 给业务经理的入库单：' + nIn + ' 张；库里 1 张）');
  pg = await page('sE');
  pg.onShow(); await flush();
  // 10-10 审核：业务经理走 qQuoteStock 专用路径（profit/index.js loadSales，只回规格／在库吨／指导价），不走 qOrders 算批次；判 qrows，不判 _stock
  { const qt = (pg.data.qrows || []).reduce((s, x) => s + Number(x.tons || 0), 0);
    ok(!pg.data.error && pg.data.hasStock && Math.abs(qt - 500) < 1e-6 && !(pg._stock || []).length, '业务经理经 qQuoteStock 看到在库 ' + qt + ' 吨（hasStock=' + pg.data.hasStock + '），不拿入库批次'); }
  stop(pg);

  console.log('\ns3 四态（公司领导）');
  seed(true);
  pg = await page('bT');
  const g = pg._hold();
  pg.onShow(); await flush();
  ok(pg.data.loading === true && !pg.data.error && !pg.data.hasStock, 'loading：取数中 loading=true、不出空态、不出报错');
  g.go(); await flush();
  ok(pg.data.loading === false && pg.data.hasStock && !pg.data.error, 'ready：取完 loading=false、有在库');
  stop(pg);
  seed(false);
  pg = await page('bT'); pg.onShow(); await flush();
  ok(pg.data.loading === false && !pg.data.error && pg.data.hasStock === false, 'empty：库里真没入库单→「当前无在库货物」空态（不是报错）');
  stop(pg);
  seed(true);
  pg = await page('bT', { fail: true }); pg.onShow(); await flush();
  ok(pg.data.loading === false && !!pg.data.error && pg.data.hasStock === false && pg.data.cost === null, 'error：取数失败→报错（' + String(pg.data.error).slice(0, 24) + '…），不出空态、成本不当 0');
  stop(pg);

  console.log('\ns4 静默重取：库变页面跟着变，填的不丢');
  seed(true);
  pg = await page('bT'); pg.onShow(); await flush();
  pg.onPrice({ detail: { value: '3300' } }); pg.onTons({ detail: { value: '12' } });
  S.orders.push({ _id: 'in2', code: 'RK-2', mode: 'in', voided: false, date: '2026-09-25', party: '演练厂', orgUnit: E,
    items: [{ spec: 'Φ14×9000', weight: 100, pieces: 40, price: 3050 }], totalWeight: 100, settleStatus: 'none' });
  require('../miniprogram/utils/api.js').dropCache && require('../miniprogram/utils/api.js').dropCache();
  const sets = []; const sd = pg.setData; pg.setData = function (o, cb) { sets.push(Object.assign({}, o)); return sd.call(pg, o, cb); };
  await pg.load(true); await flush();
  ok(Math.abs(bal(pg) - 600) < 1e-6, '新入库 100 吨：静默重取后在库 600（' + bal(pg) + '）');
  ok(String(pg.data.price) === '3300' && String(pg.data.tons) === '12', '填着的价格 / 吨数没被冲掉（' + pg.data.price + ' / ' + pg.data.tons + '）');
  ok(!sets.some(o => o.loading === true), '静默：整轮没铺载入页');
  stop(pg);

  console.log('\n【d744】' + (bad ? '❌ ' + bad + ' 条不过' : '✅ 全过') + (warn ? '；⚠️ ' + warn + ' 处缺口待审核定（D744_STRICT=1 判红）' : ''));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
