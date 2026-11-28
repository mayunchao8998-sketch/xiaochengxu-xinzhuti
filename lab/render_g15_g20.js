// render_g15_g20 · G15～G20 实渲：每号 正常／没触发／.lite 三帧。G15/16/17/19/20 渲问 AI 页欢迎区提醒卡（真 remind_stock.build → 真 aiask 页 → 真 wxml/wxss）；
//   G17 另渲周报「滞销规格」一节；G18 渲计划详情（真 api 服务端 g18）。用法：node lab/render_g15_g20.js [输出目录]
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path'), fs = require('fs'), cp = require('child_process'), vm = require('vm'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
require('./clock_fixed');
const { F, day } = require('./remind_h');
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const { pageHtml } = require('./e5b_expand');
const R = load('cloudfunctions/ai/remind_stock.js');
const OUT = process.argv[2] || '/tmp/g1520r'; fs.mkdirSync(OUT, { recursive: true });
const jobs = [];
const HIDE = '<style>.fcd,.sugs2,.quick,.qp,.sugs,.sug,.log{display:none!important}.actbar{position:relative!important;bottom:auto!important}</style>';
const cutG17 = h => { const a = h.indexOf('<div class="stamps"'), m = /<div class="bh"[^>]*><span[^>]*>滞销规格/.exec(h); return a > 0 && m ? h.slice(0, a) + h.slice(m.index) : h; };
const w = (name, html0) => { const html = (/^G17w/.test(name) ? cutG17(html0) : html0).replace('<meta charset="utf-8">', '<meta charset="utf-8">' + HIDE); const h = path.join(OUT, name + '.html'); fs.writeFileSync(h, html); jobs.push(h, path.join(OUT, name + '.png')); };
// ---- 数据 ----
const CODES = ['FAKE_0830', 'FAKE_0815', 'FAKE_0911'];
const specs = () => require('./remind_h').specs().map(sp => Object.assign({}, sp, { layers: (sp.layers || []).map((l, i) => Object.assign({}, l, { code: l.code || CODES[i % 3] })) }));
const t = day('2026-10-31');
const inp = { specs: specs(), todayNo: t, lastOutDay: {}, lastOutDate: {}, inquiries: [{ spec: 'Φ18×9000', code: 'FAKE_询价-1015', n: 3, milli: 45000, availableMilli: 0, avgMarginFenPerTon: 4000 }],
  inbound: [{ code: 'FAKE_0911', spec: 'Φ20×12000', milli: 60000, priceFen: 101000, listFen: 96000 }, { code: 'B2', spec: 'Φ20×12000', milli: 40000, priceFen: 90000, listFen: 91000 }, { code: 'B3', spec: 'Φ20×12000', milli: 40000, priceFen: 95000, listFen: 95000 }] };
inp.lastOutDay[F.P20] = day('2026-10-08'); inp.lastOutDate[F.P20] = '2026-10-08'; inp.lastOutDay[F.P16] = day('2026-10-25');
const full = R.build(inp, 'boss');
const only = id => id === 'G17' ? { ver: full.ver, items: [], na: [], slow: full.slow, slowTop: full.slowTop } : { ver: full.ver, items: full.items.filter(x => x.id === id), na: [] };
const none = { ver: full.ver, items: [], na: [], slow: [], slowTop: full.slowTop };
// ---- 问 AI 页 ----
function aiask(data, lite) {
  let p;
  const ctx = { Page: o => p = o, console, setTimeout, clearTimeout, setInterval, clearInterval, wx: { getDeviceInfo: () => ({ platform: 'ios', benchmarkLevel: 50 }), getWindowInfo: () => ({ windowHeight: 800 }), getSystemInfoSync: () => ({}) },
    require: n => n.endsWith('/lite.js') ? require('./litestub')({ platform: lite ? 'android' : 'ios', benchmarkLevel: 50 }) : n.endsWith('/ai.js') ? { config: async () => ({ on: true, leftCalls: 20 }), askFull: async a => a === 'qRemind' ? { ok: true, data } : { ok: true, data: { quicks: [], welcome: [], suggest: [], greeting: null, hello: '' } } } : n.endsWith('/role.js') ? { getRole: () => 'boss' } : n.endsWith('/draft.js') ? { aiKey: () => 'k' } : {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.js'), 'utf8'), ctx);
  p.data = JSON.parse(JSON.stringify(p.data)); p.setData = o => Object.assign(p.data, o);
  return p;
}
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  // 回答卡：真 aiask 页 + 真 wxml，msgs 里放一条已答完的 answer（rmd 同 remCards 非精简口径）；今天先办位另渲欢迎态精简卡
  const card = x => ({ key: x.id + '|' + x.spec, id: x.id, calm: !!x.calm, title: x.title, cells: x.grid, src: x.source || '', btn: x.calm ? '' : (x.advice || ''), action: x.action || '' });
  const answerPage = (p, d, lite, role, text, q) => {
    const rmd = (d.items.length ? d.items.slice(0, 1) : (d.calm || [])).map(card);
    const msgs = [{ id: 'm1', who: 'me', text: q }, { id: 'm2', who: 'ai', kind: 'answer', blocks: [{ t: 'p', segs: [{ s: text }] }], options: [], tbl: [], files: [], grid: [], rows: [], pick: null, cfm: null, form: null, sh: null, sug: [], tsig: '', ttl: '', long: false, rmd, done: true, links: [] }];
    return Object.assign({}, p.data, { lite, ready: true, on: true, role, msgs, actsId: 'm2', welcomeOn: false, rems: [], remNone: false });
  };
  const uInp = Object.assign({}, inp, { specs: inp.specs }); const unitRes = R.build(uInp, 'unit');
  const noneInp = Object.assign({}, inp, { specs: specs().map(sp => Object.assign({}, sp, { markFen: 200000 })), inquiries: [{ spec: 'Φ18×9000', code: 'FAKE_询价-1015', n: 3, milli: 20000, availableMilli: 30000, avgMarginFenPerTon: 4000 }] });
  const fresh = Object.assign({}, noneInp, { inbound: [], lastOutDay: {}, specs: noneInp.specs.map(sp => Object.assign({}, sp, { layers: (sp.layers || []).map(l => Object.assign({}, l, { dayNo: t })) })) });
  const calmRes = R.build(fresh, 'boss'); if (!calmRes.calm) throw new Error('calm 空：' + JSON.stringify(calmRes.items.map(x => x.id)));
  const ansTxt = { G15: ['12x9 现在亏不亏', '按现挂牌算，在库已经浮亏。', '12x9 挂牌高于在库成本。'], G16: ['哪些规格压库吃利润', '库龄档利息已超过毛利。', '眼下没有压库吃利润的规格。'], G20: ['缺货丢了多少单', '询价缺口已出。', '询价都接得住。'] };
  for (const id of ['G15', 'G20']) {
    for (const [tag, d, lite, ti] of [['', only(id), false, 1], ['-none', calmRes, false, 2], ['-lite', only(id), true, 1]]) {
      const dd = tag === '-none' ? { items: [], calm: calmRes.calm.filter(x => x.id === id) } : d;
      const p = aiask(dd, lite); p.onLoad && p.onLoad(); p.boot(); await wait(50);
      w(id + tag, pageHtml('pages/aiask/index', answerPage(p, dd, lite, 'boss', ansTxt[id][ti], ansTxt[id][0]), true));
    }
    // 今天先办（精简卡）
    const p2 = aiask(only(id), false); p2.onLoad && p2.onLoad(); p2.boot(); await wait(50);
    w(id + 't', pageHtml('pages/aiask/index', Object.assign({}, p2.data, { lite: false, ready: true, on: true, role: 'boss', hello: '眼下 1 件要你办', rems: p2.data.rems.slice(0, 1) }), true));
  }
  for (const [tag, d, lite] of [['', unitRes, false], ['-none', { items: [], na: [], slow: [] }, false], ['-lite', unitRes, true]]) {
    const p = aiask(d, lite); p.onLoad && p.onLoad(); p.boot(); await wait(50);
    w('G16' + tag, pageHtml('pages/aiask/index', Object.assign({}, p.data, { lite, ready: true, on: true, role: 'unit', msgs: [] }), true));
  }
  { const p = aiask(only('G16'), false); p.onLoad && p.onLoad(); p.boot(); await wait(50);
    w('G16b', pageHtml('pages/aiask/index', answerPage(p, only('G16'), false, 'boss', ansTxt.G16[1], ansTxt.G16[0]), true)); }
  for (const id of ['G19']) for (const [tag, d, lite] of [['', only(id), false], ['-none', none, false], ['-lite', only(id), true]]) {
    const p = aiask(d, lite); p.onLoad && p.onLoad(); p.boot(); await wait(50);
    w(id + tag, pageHtml('pages/aiask/index', Object.assign({}, p.data, { lite, ready: true, on: true, role: 'boss' }), true));
  }
  for (const [tag, d, lite] of [['', only('G17'), false], ['-none', none, false], ['-lite', only('G17'), true]]) {
    const p = aiask(d, lite); p.onLoad && p.onLoad(); p.boot(); await wait(50);
    w('G17' + tag, pageHtml('pages/aiask/index', Object.assign({}, p.data, { lite, ready: true, on: true, role: 'boss' }), true));
  }
  // G17 周报一节
  const sl = tag => ({ cells: [{ k: '规格', v: full.slowTop.spec }, { k: '连续没出货', v: full.slowTop.idleDays + ' 天' }, { k: '在库', v: full.slowTop.tons + ' 吨' }], hit: tag === 'none' ? null : (h => ({ title: h.spec + ' 已 ' + h.idleDays + ' 天没出过一吨', cells: h.grid, src: h.source, btn: h.advice }))(full.slow[0]) });
  for (const [tag, lite] of [['', false], ['-none', false], ['-lite', true]]) w('G17w' + tag, pageHtml('pages/report/index', { loading: false, full: true, lite, kind: 'week', sl: sl(tag === '-none' ? 'none' : 'x'), v: { stamps: {} } }, true));
  // G18 详情（真服务端）
  const api = load('cloudfunctions/api/index.js');
  const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10); const TODAY = bj(Date.now());
  const SPEC = 'Φ20×12000'; let rq = 100;
  const seed = (quote, mill) => {
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.users = [{ _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }, { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' }];
    S.orders = [{ _id: 'A', code: 'RK-A', mode: 'in', date: bj(Date.now() - 30 * 864e5), voided: false, totalWeight: 40, orgUnit: '公司领导', items: [{ spec: SPEC, weight: 40, settled: true, costPrice: 900 }] }];
    S.prices = [{ _id: 'p1', diameter: 20, category: '螺纹钢', date: TODAY, mill: mill + 103, spread: 103, createTime: new Date(Date.parse(TODAY + 'T01:10:00Z')) }];
    S.plans = [{ _id: 'P', schemeCode: 'FAKE_华澳-P', status: 'pending', _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '物资贸易总部', customerName: 'FAKE_华澳', projectName: '提货计划 12x9', address: '山西省运城市', planDate: TODAY, delivery: 'self', payMode: 'credit',
      rows: [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: 30, quotePrice: quote }], totalWeight: 30, logs: [], createTime: new Date() }];
    S.requests = []; S.counters = []; S.oplogs = []; S.aiconfig = [];
  };
  const detail = async (who, q) => {
    const me = S.users.find(u => u._openid === who);
    const pg = mkPage('pages/detail/index.js', { me: Object.assign({}, me), call: async (action, data) => { as(who); const r = await api.main(Object.assign({ action }, data || {})); if (!r.ok) throw new Error(r.msg); return r.data; }, modal() {}, alert() {} });
    global.wx.navigateBack = () => {}; global.wx.navigateTo = () => {}; global.wx.reLaunch = () => {};
    pg.okSign = () => {}; pg._role = me.role; pg.onLoad(q); pg._guest = false; await pg.load(); await wait(60); return pg;
  };
  for (const who of ['o-b', 'o-s']) {
    for (const [tag, quote, mill, lite] of [['', 910, 940, false], ['-none', 940, 912, false], ['-lite', 910, 940, true]]) {
      seed(quote, mill); const pg = await detail(who, { plan: 'P' }); if (process.env.DBG) console.error(tag, who, JSON.stringify((pg.data.plan.review || {}).g18 || pg.data.plan.g18));
      w('G18' + (who === 'o-b' ? '' : 's') + tag, pageHtml('pages/detail/index', Object.assign({}, pg.data, { lite }), true));
    }
  }
  cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1100', E5C_MAX: '4600' }) });
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
