const path = require('path'), fs = require('fs'), cp = require('child_process');
const { pageHtml } = require('./e5b_expand');
const AT = require('../miniprogram/pages/aiask/aitoday.js');
const aiText = require('../miniprogram/pages/aiask/aiText.js');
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

// 问316 夹具（渲染脚本与 d4001 共用）
const ME = { id: 'm1', who: 'me', text: '本月毛利多少' };
const AI = msg('本月毛利按先进先出算，合计 4.3%。', {});
const LONG = '帮我把山西翔恒商贸这周的提货计划按先进先出核一遍，\n再看看库存够不够，\n最后列出要补的规格';
module.exports = { ask, msg, ME, AI, LONG };
