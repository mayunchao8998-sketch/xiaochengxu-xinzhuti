// -*- coding: utf-8 -*-
// 问085 乙3 核图：G02 提计划价格底线、G04 先处理哪个规格 落地实渲（真 wxml/wxss）。用法：node lab/render_g0204.js 输出目录
const fs = require('fs'), path = require('path'), cp = require('child_process');
process.env.UNITSTOCK_LEGACY_NEW = '1';
const OUT = process.argv[2] || '/tmp/g0204'; fs.mkdirSync(OUT, { recursive: true });
const log0 = console.log; console.log = () => {};
const { pageHtml } = require('./e5b_expand'); const { mkPage } = require('./mpload');
console.log = log0;
const me = { _openid: 'o-b', name: '李主管', role: 'boss', status: 'active', orgUnit: '公司领导' };
const wait = ms => new Promise(r => setTimeout(r, ms));
const jobs = [];
const W = (n, route, data) => { const h = path.join(OUT, n + '.html'); fs.writeFileSync(h, pageHtml(route, data, false)); jobs.push(h, path.join(OUT, n + '.png')); };
(async () => {
  for (const lite of [false, true]) {
    const sfx = lite ? '-lite' : '';
    let p = mkPage('pages/plan/index.js', { me: Object.assign({}, me, { role: 'sales' }), call: async () => ({}), modal() {}, alert() {} }); await wait(60);
    const base = { mode: 'single', carCount: 1, cars: [], carTally: [], stockErr: '', deliver: '1', region: '太原', freightLabels: ['太原'], fri: 0, loading: false, isStaff: true, lite };
    const cards = { none: [{ key: 'a', disp: '12×9', na: false, evenText: '998.9', minText: '1,010.9', saleText: '—', lvl: '', pill: '' }],
      low: [{ key: 'a', disp: '12×9', na: false, evenText: '998.9', minText: '1,010.9', saleText: '910', lvl: 'low', pill: '低于保本价 88.9 元/吨' }],
      ok: [{ key: 'a', disp: '12×9', na: false, evenText: '998.9', minText: '1,010.9', saleText: '1,020', lvl: 'ok', pill: '' }] };
    for (const k of Object.keys(cards)) { if (lite && k !== 'none') continue; W('G02-' + k + sfx, 'pages/plan/index', Object.assign({}, p.data, base, { floorCards: cards[k] })); }
    let q = mkPage('pages/aiprio/index.js', { me, call: async () => ({}), modal() {}, alert() {} }); await wait(60);
    const rows = [{ i: 0, spec: '12×9', tons: '30.000', band: '31-60 天', daily: '56.30', quoted: true, layers: [{ k: '层 1', id: 'RK-1', price: '1,000.00', tons: '40.000' }, { k: '层 2', id: 'RK-2', price: '900.00', tons: '25.000' }, { k: '层 3', id: 'RK-3', price: '1,010.00', tons: '60.000' }] }, { i: 1, spec: '14×9', tons: '20.000', band: '61-90 天', daily: '36.00', quoted: true, layers: [] }, { i: 2, spec: '16×9', tons: '10.000', band: '0-30 天', daily: '20.30', quoted: true, layers: [] }];
    W('G04-leader' + sfx, 'pages/aiprio/index', Object.assign({}, q.data, { lite, loading: false, ok: true, rows, unit: false, layerLabel: '账面成本层，不是实物批次', open: 0, hasQuote: true }));
    W('G04-branch' + sfx, 'pages/aiprio/index', Object.assign({}, q.data, { lite, loading: false, ok: true, rows: rows.map(r => Object.assign({}, r, { layers: [] })), unit: false, layerLabel: '', open: 0, hasQuote: true }));
  }
  cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1300' }) });
  console.log('ok'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
