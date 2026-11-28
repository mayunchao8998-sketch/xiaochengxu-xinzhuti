// render_int · 2026-10-16 审查补口 B：问 AI 欢迎区「今天的 3 条」三线合一组实渲（三帧：正常／三线都超额／lite）。用法：node lab/render_int.js [输出目录=/tmp/intr]
// 数据全走真实函数：G10～G14＝api qRemind、G15～G20＝remind_stock.build、G22～G29＝remind_trend.serve；页面＝真 aiask/index.js + 真 wxml/wxss。
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path'), fs = require('fs'), cp = require('child_process'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const { pageHtml } = require('./e5b_expand');
const OUT = process.argv[2] || '/tmp/intr'; fs.mkdirSync(OUT, { recursive: true });
const SPEC = 'Φ20×12000';
const api = load('cloudfunctions/api/index.js');
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const ago = d => bj(Date.now() - d * 86400e3), TODAY = bj(Date.now());
const U = [{ _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }];
const IN = (id, w, pr, d) => ({ _id: id, code: id, mode: 'in', date: ago(d), voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] });
const OD = (id, party, d, w, pr, x) => Object.assign({ _id: id, code: 'CK-' + id, mode: 'out', date: ago(d), voided: false, party, salesManager: '业务甲', salesOpenid: 'o-s', totalWeight: w, orgUnit: '物资贸易总部', channel: 'external', items: [{ spec: SPEC, weight: w, pieces: 4, salePrice: pr, saleAmount: w * pr }], saleSettleStatus: 'settled', logs: [] }, x || {});
const plan = (id, st, w, pr, x) => { const rows = [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: w, quotePrice: pr }];
  return Object.assign({ _id: id, schemeCode: 'FA-' + id, status: st, _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '物资贸易总部', customerName: '演练客户', projectName: '项目', address: '山西省运城市', planDate: TODAY, delivery: 'self', payMode: 'prepaid',
    rows, trucks: [{ truckNo: '晋A12345', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows }], totalWeight: w, logs: [], createTime: new Date() }, x || {}); };
const BASE = () => [IN('A', 40, 800, 30), IN('B', 25, 780, 20), IN('C', 60, 810, 10)];
const B13 = () => [IN('A', 40, 1000, 30), IN('B', 25, 900, 20), IN('C', 60, 1010, 10)];
const HIST = pr => [OD('X1', '甲公司', 10, 10, 960), OD('X2', '乙公司', 8, 10, 965), OD('X3', '演练客户', 3, 10, pr)];
function seed(orders, plans) { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.users = JSON.parse(JSON.stringify(U)); S.orders = JSON.parse(JSON.stringify(orders)); S.plans = plans; S.prices = []; S.requests = []; S.counters = []; S.oplogs = []; }
const callAs = async (who, action, data) => { as(who); const r = await api.main(Object.assign({ action }, data || {})); if (!r.ok) throw new Error(r.msg); return r.data; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const jobs = [];
const vm = require('vm');
const { F: RF, day } = require('./remind_h');
const R = load('cloudfunctions/ai/remind_stock.js');
const RT = require('../cloudfunctions/ai/remind_trend.js'), GF = require('./g22_fixture');
const CODES = ['FAKE_0830', 'FAKE_0815', 'FAKE_0911'];
const specs = () => require('./remind_h').specs().map(sp => Object.assign({}, sp, { layers: (sp.layers || []).map((l, i) => Object.assign({}, l, { code: l.code || CODES[i % 3] })) }));
const t = day('2026-10-31');
const inp = { specs: specs(), todayNo: t, lastOutDay: {}, lastOutDate: {}, inquiries: [{ spec: 'Φ18×9000', code: 'FAKE_询价-1015', n: 3, milli: 45000, availableMilli: 0, avgMarginFenPerTon: 4000 }],
  inbound: [{ code: 'FAKE_0911', spec: 'Φ20×12000', milli: 60000, priceFen: 98000, listFen: 96000 }, { code: 'B2', spec: 'Φ20×12000', milli: 40000, priceFen: 90000, listFen: 91000 }, { code: 'B3', spec: 'Φ20×12000', milli: 40000, priceFen: 95000, listFen: 95000 }] };
inp.lastOutDay[RF.P20] = day('2026-10-08'); inp.lastOutDate[RF.P20] = '2026-10-08'; inp.lastOutDay[RF.P16] = day('2026-10-25');
const full = R.build(inp, 'boss');
const cr = [{ name: '甲客户', prepaidFen: 1000000, occupiedFen: 900000, state: 'ok' }];
const rtAll = RT.serve(GF.sealed(), { orders: GF.orders(), today: '2026-10-12', credit: cr, hour: 10, sentToday: 0 }).proactive.cards || [];
const sd = (o, s) => ({ outT: o, setT: s, price: 910 });
const oo = (id, w, set) => OD(id, '演练客户', 1, w, 910, { scaleDiff: sd(w, set), planId: 'PL-' + id });
const wk = (id, mgr, pr) => OD(id, '演练客户', 3, 5, pr, { salesManager: mgr });
function page(role, lite, feed) {
  let p;
  const ctx = { Page: o => p = o, console, setTimeout, clearTimeout, setInterval, clearInterval, wx: { getDeviceInfo: () => ({ platform: lite ? 'android' : 'ios', benchmarkLevel: 50 }), getWindowInfo: () => ({ windowHeight: 800 }), getSystemInfoSync: () => ({}), getStorageSync: () => '', setStorageSync() {}, getAccessibilitySetting: () => ({}) },
    require: n => n.endsWith('/lite.js') ? require('./litestub')({ platform: lite ? 'android' : 'ios', benchmarkLevel: 50 })
      : n.endsWith('/ai.js') ? { config: async () => ({ on: true, leftCalls: 20 }), askFull: async a => a === 'qRemind' ? { ok: true, data: feed.rem } : a === 'qRemindTrend' ? { ok: true, data: { proactive: { cards: feed.rt } } } : { ok: true, data: { quicks: [{ key: 'q1', label: '库存盘点' }, { key: 'q2', label: '盈亏对照' }, { key: 'q3', label: '本周周报' }], suggest: [{ key: 'c1', label: '今天库存怎么样' }, { key: 'c2', label: '本周谁的价差大' }, { key: 'c3', label: '哪几单要先批' }], hello: '', greeting: { title: '我是山晋国贸智能体' } } } }
      : n.endsWith('/api.js') ? { call: async () => ({ data: feed.rm }), modal() {} }
      : n.endsWith('/aiTrade.js') ? { read: async () => ({ ok: true, data: { notes: [] } }) }
      : n.endsWith('/user.js') ? { fetchMe: async () => ({}) } : n.endsWith('/role.js') ? { getRole: () => role } : n.endsWith('/draft.js') ? { aiKey: () => 'k1' }
      : n.endsWith('/remindDeck.js') ? require('../miniprogram/pages/aiask/remindDeck.js') : n.endsWith('/aiText.js') ? require('../miniprogram/pages/aiask/aiText.js') : {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.js'), 'utf8'), ctx);
  p.data = JSON.parse(JSON.stringify(p.data)); p.setData = o => Object.assign(p.data, o);
  return p;
}
(async () => {
  const frames = [];
  // 正常：每线至多 1 条，合计 3 条，没有溢出
  seed(B13().concat([oo('S1', 30, 29.4)]), [plan('P2', 'pending', 30, 990)]);
  const rmSmall = await callAs('o-b', 'qRemind');
  frames.push(['int-normal', false, { rem: { ver: full.ver, items: full.items.filter(x => x.id === 'G15').slice(0, 1), na: [] }, rm: { items: rmSmall.items.slice(0, 1), more: 0 }, rt: rtAll.slice(0, 1) }]);
  // 三线都超额：每线 ≥3 条，只取 3，其余进「另 N 条在周报」
  seed(B13().concat([oo('S1', 120, 114), oo('S2', 30, 28), wk('X1', 'FAKE_张一', 960), wk('X2', 'FAKE_张二', 910)]), [plan('P1', 'pending', 30, 1050, { delivery: 'ship', freight: 30 }), plan('P2', 'pending', 30, 990), plan('P3', 'pending', 60, 900)]);
  const rmBig = await callAs('o-b', 'qRemind');
  const over = { rem: { ver: full.ver, items: full.items, na: [], slow: full.slow }, rm: rmBig, rt: rtAll };
  console.log('over: rem', full.items.map(x => x.id).join(), '| api', rmBig.items.map(x => x.id).join(), 'more', rmBig.more, '| rt', rtAll.map(x => x.id).join());
  frames.push(['int-over', false, over], ['int-over-lite', true, over]);
  const HIDE = '<style>.sugs2,.quick,.qp,.sugs,.sug,.log{display:none!important}</style>';
  for (const [nm, lite, feed] of frames) {
    const p = page('boss', lite, feed); p.onLoad && p.onLoad(); p.onShow(); await wait(80);
    console.log(nm, 'deck=', p.data.deck.map(x => x.k + ':' + (x.card ? x.card.id : x.items[0].id)).join(), 'more=', p.data.rmMore);
    const f = path.join(OUT, nm); fs.writeFileSync(f + '.html', pageHtml('pages/aiask/index', Object.assign({}, p.data, { lite, ready: true, on: true, role: 'boss', msgs: [], chips: [{ key: 'c1', label: '今天库存怎么样' }, { key: 'c2', label: '本周谁的价差大' }], quicks: [] }), true).replace('<meta charset="utf-8">', '<meta charset="utf-8">' + HIDE)); jobs.push(f + '.html', f + '.png');
  }
  cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1500', E5C_MAX: '6000' }) });
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
