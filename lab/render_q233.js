const path = require('path'), fs = require('fs'), cp = require('child_process');
const { pageHtml } = require('./e5b_expand');
const AT = require('../miniprogram/pages/aiask/aitoday.js');
const aiText = require('../miniprogram/pages/aiask/aiText.js');
const OUT = process.argv[2] || '/tmp/q233_r'; fs.mkdirSync(OUT, { recursive: true });
const js = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/index.js'), 'utf8');
const cut = (from) => { const i = js.indexOf(from); return js.slice(i, js.indexOf('\n}\n', i) + 3); };
const shape = new Function('aiText', cut('function fmtCell') + cut('function shapeSell') + cut('function mkWk') + cut('function shapePc') + cut('function shape(d)') + '; return shape;')(aiText);
const SEG = { today: '今天先办', mine: '我的数', ask: '问 AI' };
const base = role => ({ seg: 'ask', segs: AT.segsOf(role).map(k => ({ k, t: SEG[k] })), sbH: 44, navH: 88, capR: 100, narrow: false, ready: true, on: true, msgs: [], chips: [], quicks: [], deck: [], deckN: 0,
  tv: { greet: { title: '', sub: '' }, entries: [], cards: [], empty: true }, mv: { cards: [], big: null }, mHide: false, mOpen: '', say: '', note: '', lite: false, live: false, incog: false, input: '', snaps: [], hello: '' });
const zOf = new Function(js.slice(js.indexOf('const zOf = blocks'), js.indexOf('\n};', js.indexOf('const zOf = blocks')) + 3) + '; return zOf;')();   // 用页面真 zOf
const ask = (lite, msgs, extra) => Object.assign(base('sales'), { seg: 'ask', lite, msgs, actsId: '', quicks: [], hello: '王经理，今天想先看什么' }, extra || {});
const QUICKS = [{ key: 'myPlans', label: '提计划' }, { key: 'stock', label: '查库存' }, { key: 'week', label: '拍单据' }, { key: 'arrivals', label: '待开票' }];
const msg = (text, d, extra) => { const pr = aiText.parse(text); const s = shape(d || {}); return Object.assign({ id: 'm2', who: 'ai', kind: 'answer', nl: true, text, blocks: pr.blocks, z: zOf(pr.blocks), options: [], cands: [], lim: '', long: false, tbl: d && d.table || [], files: [], pick: null, cfm: null, links: [], fups: [], rmd: [], used: '库存、计划单', usedL: ['库存', '计划单'], usedR: [], readAt: '09:41', origin: { text: '库存页', url: '/pages/inventory/index' }, grid: s.grid, rows: s.rows, tbv: s.tbv, sh: s.sh, cashSh: s.cashSh, cash: s.cash, done: true, foot: false, usedOpen: false }, extra || {}); };

// 问233 同类：晨会数格七位金额压叠（四格＞两格一行）、横滚表吸顶首列盖邻列。用法：node lab/render_q233.js 输出目录；在改前树里跑得到「改前」，在现树里跑得到「改后」
const ME = { id: 'm1', who: 'me', text: '本月毛利多少' };
const R = (a, b) => ({ 项目: a, '': b });
const g4 = [R('销售吨（吨）', '812.300'), R('销售额（元）', '3,123,456.78'), R('成本（元）', '2,987,654.32'), R('毛利（元）', '135,802.46')];
const g3 = [R('在库（吨）', '812.300'), R('货值（元）', '3,123,456.78'), R('可用（元）', '2,987,654.32')];
const g4s = [R('销售吨（吨）', '812.300'), R('销售额（元）', '31,234.56'), R('成本（元）', '29,876.54'), R('毛利（元）', '1,358.02')];
const tbl = [['2026-10-28', '发车', '3,523.00', '114,497.50', '8,125.40', '山西翔恒商贸有限公司'], ['2026-10-29', '自提', '3,480.00', '97,579.20', '6,402.10', '太原晟泰建材有限公司'], ['2026-10-30', '发车', '3,610.50', '53,435.40', '3,118.60', '晋中保供项目部']].map(r => ({ 日期: r[0], 方式: r[1], '售价（元/吨）': r[2], '金额（元）': r[3], '毛利（元）': r[4], 客户: r[5] }));
const F = {};
for (const lite of [false, true]) {
  const s = lite ? '-lite' : '';
  F['grid4-long' + s] = ask(lite, [ME, msg('本月毛利按先进先出算，合计 4.3%。', { table: g4 })]);
  F['grid3-long' + s] = ask(lite, [ME, msg('库存货值如下。', { table: g3 })]);
  F['grid3-narrow' + s] = ask(lite, [ME, msg('库存货值如下。', { table: g3 })], { narrow: true });
  F['grid4-short' + s] = ask(lite, [ME, msg('本月毛利按先进先出算，合计 4.3%。', { table: g4s })]);
  F['tbl-end' + s] = ask(lite, [ME, msg('本月出库明细如下。', { table: tbl })]);
}
const jobs = [];
for (const k of Object.keys(F)) {
  const f = path.join(OUT, k + '.html');
  fs.writeFileSync(f, pageHtml('pages/aiask/index', F[k], false, { tpl: true }).replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"') + '<script>document.querySelectorAll(".tb").forEach(function(e){e.scrollLeft=1e5;});</script>');
  jobs.push(f + '@750', path.join(OUT, k + '.png'));
}
for (let i = 0; i < jobs.length; i += 12) { const r = cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs.slice(i, i + 12)], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1400' }), timeout: 150000, killSignal: 'SIGTERM' }); if (r.error || r.status) console.log('批异常', i / 12); }
jobs.filter((x, j) => j % 2).filter(x => !fs.existsSync(x)).forEach(x => console.log('未出图', x));
console.log('done', OUT, jobs.length / 2);
