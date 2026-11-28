// render_g22 · G22～G29 实渲：周报页五节（真 serve → 真 view → 真 wxml/wxss）＋ aiask 主动提醒卡。用法：node lab/render_g22.js [输出目录=/tmp/g22r]
const path = require('path'), fs = require('fs'), cp = require('child_process'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
process.env.FIXED_NOW = '2026-10-12T02:00:00Z'; require('./clock_fixed');
const { pageHtml } = require('./e5b_expand');
const F = require('./g22_fixture'), RT = require('../cloudfunctions/ai/remind_trend.js'), V = require('../miniprogram/pages/report/remindtrend.js');
const OUT = process.argv[2] || '/tmp/g22r'; fs.mkdirSync(OUT, { recursive: true });
const cr = [{ name: '甲客户', prepaidFen: 1000000, occupiedFen: 900000, state: 'ok' }];
const frames = {
  normal: RT.serve(F.sealed(), { orders: F.orders(), today: '2026-10-12', credit: cr, hour: 10, sentToday: 0 }),
  quiet: RT.serve(F.sealed(), { orders: F.orders(), today: '2026-10-12', credit: cr, hour: 10, sentToday: 0, cfg: { g22_undercutGapYuan: 10000, g22_lossTrades: 50, marginDropPt: 20, g22_flowNetTons: 10000, g22_voidCount: 100, g22_staleDays: 365, creditUsedPct: 100, g22_unbilledCount: 100 } })
};
const jobs = [];
for (const k of Object.keys(frames)) for (const lite of [false, true]) {
  const r = frames[k], sfx = k + (lite ? '-lite' : '');
  fs.writeFileSync(path.join(OUT, 'report-' + sfx + '.html'), pageHtml('pages/report/index', { loading: false, v: { stamps: {} }, rt: V.view(r), full: true, lite, kind: 'week' }, true));
  fs.writeFileSync(path.join(OUT, 'aiask-' + sfx + '.html'), pageHtml('pages/aiask/index', { ready: true, on: true, msgs: [], chips: [{ key: 'a', label: '先处理哪个规格' }], quicks: [], rtCard: (r.proactive.cards || [])[0] || null, lite, hello: '我是山晋国贸智能体' }, true));
  jobs.push(path.join(OUT, 'report-' + sfx + '.html'), path.join(OUT, 'report-' + sfx + '.png'), path.join(OUT, 'aiask-' + sfx + '.html'), path.join(OUT, 'aiask-' + sfx + '.png'));
}
cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1400' }) });
console.log('done', OUT);
