const path = require('path'), fs = require('fs'), cp = require('child_process');
const { pageHtml } = require('./e5b_expand');
const AT = require('../miniprogram/pages/aiask/aitoday.js');
const aiText = require('../miniprogram/pages/aiask/aiText.js');
const OUT = process.argv[2] || '/tmp/q233_r'; fs.mkdirSync(OUT, { recursive: true });
const js = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/index.js'), 'utf8');
const cut = (from) => { const i = js.indexOf(from); return js.slice(i, js.indexOf('\n}\n', i) + 3); };
const shape = new Function('aiText', cut('function shapeSell') + cut('function mkWk') + cut('function shapePc') + cut('function shape(d)') + '; return shape;')(aiText);
const SEG = { today: '今天先办', mine: '我的数', ask: '问 AI' };
const base = role => ({ seg: 'ask', segs: AT.segsOf(role).map(k => ({ k, t: SEG[k] })), sbH: 44, navH: 88, capR: 100, narrow: false, ready: true, on: true, msgs: [], chips: [], quicks: [], deck: [], deckN: 0,
  tv: { greet: { title: '', sub: '' }, entries: [], cards: [], empty: true }, mv: { cards: [], big: null }, mHide: false, mOpen: '', say: '', note: '', lite: false, live: false, incog: false, input: '', snaps: [], hello: '' });
const zOf = new Function(js.slice(js.indexOf('const zOf = blocks'), js.indexOf('\n};', js.indexOf('const zOf = blocks')) + 3) + '; return zOf;')();   // 用页面真 zOf
const ask = (lite, msgs, extra) => Object.assign(base('sales'), { seg: 'ask', lite, msgs, actsId: '', quicks: [], hello: '王经理，今天想先看什么' }, extra || {});
const QUICKS = [{ key: 'myPlans', label: '提计划' }, { key: 'stock', label: '查库存' }, { key: 'week', label: '拍单据' }, { key: 'arrivals', label: '待开票' }];
const msg = (text, d, extra) => { const pr = aiText.parse(text); const s = shape(d || {}); return Object.assign({ id: 'm2', who: 'ai', kind: 'answer', nl: true, text, blocks: pr.blocks, z: zOf(pr.blocks), options: [], cands: [], lim: '', long: false, tbl: d && d.table || [], files: [], pick: null, cfm: null, links: [], fups: [], rmd: [], used: '库存、计划单', usedL: ['库存', '计划单'], usedR: [], readAt: '09:41', origin: { text: '库存页', url: '/pages/inventory/index' }, grid: s.grid, rows: s.rows, tbv: s.tbv, sh: s.sh, cashSh: s.cashSh, cash: s.cash, done: true, foot: false, usedOpen: false }, extra || {}); };

// 问310：输入条里 @ 引用胶囊挤窄输入框 → 胶囊移到输入条上方一行。用法：node lab/render_q310.js 输出目录；改前树得「改前」，现树得「改后」
const ME = { id: 'm1', who: 'me', text: '本月毛利多少' };
const REFS = ['山西翔恒商贸有限公司', '提计划 P20261030-07'];
const F = {};
for (const lite of [false, true]) {
  const s = lite ? '-lite' : '';
  F['refs2' + s] = ask(lite, [ME, msg('本月毛利按先进先出算，合计 4.3%。', {})], { cdRefs: REFS });
  F['refs5' + s] = ask(lite, [ME, msg('本月毛利按先进先出算，合计 4.3%。', {})], { cdRefs: ['山西翔恒商贸有限公司', '太原市晋阳钢材贸易有限公司', '提计划 P20261030-07', '提计划 P20261029-12', '临汾市鑫源物资有限公司', '出库单 C20261028-03'] });
  F['refs1' + s] = ask(lite, [ME, msg('本月毛利按先进先出算，合计 4.3%。', {})], { cdRefs: [REFS[0]] });
  F['refs0' + s] = ask(lite, [ME, msg('本月毛利按先进先出算，合计 4.3%。', {})], { cdRefs: [] });
}
const jobs = [];
for (const k of Object.keys(F)) {
  const f = path.join(OUT, k + '.html');
  fs.writeFileSync(f, pageHtml('pages/aiask/index', F[k], false, { tpl: true, tplSh: true }).replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"'));
  jobs.push(f + '@750', path.join(OUT, k + '.png'));
}
for (let i = 0; i < jobs.length; i += 12) { const r = cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs.slice(i, i + 12)], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1400' }), timeout: 150000, killSignal: 'SIGKILL' }); }
jobs.filter((x, j) => j % 2).filter(x => !fs.existsSync(x)).forEach(x => console.log('未出图', x));
console.log('done', OUT, jobs.length / 2);
