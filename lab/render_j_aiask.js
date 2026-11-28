// 问085 J04～J09 复判补渲（J04 候选胶囊、J06 末尾局限、J07 无痕、J09 续做卡）：基于 render_f085b_aiask 的 msg/ask 整形；原：问085 路1 aiask 页实渲：真 wxml/wxss ＋ 页面 index.js 里真 shape()/shapeSell() 整形。
// 用法：node lab/render_f085b_aiask.js 输出目录   产出 d2 / N10 / N14 / N08 / G03 / y2 各帧 png
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { pageHtml } = require('./e5b_expand');
const AT = require('../miniprogram/pages/aiask/aitoday.js');
const aiText = require('../miniprogram/pages/aiask/aiText.js');
const OUT = process.argv[2] || '/tmp/f085b_r'; fs.mkdirSync(OUT, { recursive: true });
const js = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/index.js'), 'utf8');
const cut = (from) => { const i = js.indexOf(from); return js.slice(i, js.indexOf('\n}\n', i) + 3); };
const shape = new Function('aiText', cut('function shapeSell') + cut('function mkWk') + cut('function shapePc') + cut('function shape(d)') + '; return shape;')(aiText);
const SEG = { today: '今天先办', mine: '我的数', ask: '问 AI' };
const base = role => ({ seg: 'ask', segs: AT.segsOf(role).map(k => ({ k, t: SEG[k] })), sbH: 44, navH: 88, capR: 100, narrow: false, ready: true, on: true, msgs: [], chips: [], quicks: [], deck: [], deckN: 0,
  tv: { greet: { title: '', sub: '' }, entries: [], cards: [], empty: true }, mv: { cards: [], big: null }, mHide: false, mOpen: '', say: '', note: '', lite: false, live: false, incog: false, input: '', snaps: [], hello: '' });
const zOf = new Function(js.slice(js.indexOf('const zOf = blocks'), js.indexOf('\n};', js.indexOf('const zOf = blocks')) + 3) + '; return zOf;')();   // 用页面真 zOf
const msg = (text, d, extra) => { const pr = aiText.parse(text); const s = shape(d || {}); return Object.assign({ id: 'm2', who: 'ai', kind: 'answer', nl: true, text, blocks: pr.blocks, z: zOf(pr.blocks), options: [], cands: [], lim: '', long: false, tbl: d && d.table || [], files: [], pick: null, cfm: null, links: [], fups: [], rmd: [], used: '库存、计划单', usedL: ['库存', '计划单'], usedR: [], readAt: '09:41', origin: { text: '库存页', url: '/pages/inventory/index' }, grid: s.grid, rows: s.rows, tbv: s.tbv, sh: s.sh, cashSh: s.cashSh, cash: s.cash, done: true, foot: false, usedOpen: false }, extra || {}); };

const ask = (lite, msgs, extra) => Object.assign(base('sales'), { seg: 'ask', lite, msgs, actsId: '', quicks: QUICKS, hello: '王经理，今天想先看什么' }, extra || {});
const QUICKS = [{ key: 'myPlans', label: '提计划' }, { key: 'stock', label: '查库存' }, { key: 'week', label: '拍单据' }, { key: 'arrivals', label: '待开票' }];
const F = {};
const me1 = { id: 'm1', who: 'me', text: '张二三 这月提了多少' };
const cand = (picked) => Object.assign(msg('没找到「张二三」，你是不是指：', {}), { id: 'm2', cands: ['FAKE_张二', 'FAKE_章二', 'FAKE_张尔'], picked: picked || '' });
for (const lite of [false, true]) {
  const sfx = lite ? '-lite' : '';
  F['J04-1' + sfx] = ask(lite, [me1, cand('')]);
  F['J04-2' + sfx] = ask(lite, [me1, cand('FAKE_张二'), { id: 'm3', who: 'me', text: 'FAKE_张二' }, msg('FAKE_张二 10 月提货：', { table: [{ 项目: '车数', 数: '5' }, { 项目: '合计（吨）', 数: '62.500' }] }, { id: 'm4' })]);
  F['J06-1' + sfx] = ask(lite, [{ id: 'm1', who: 'me', text: '三级螺纹 25 还剩几吨' }, msg('三级螺纹 25 现在这样：', { table: [{ 项目: '在库', 吨: '86.400' }, { 项目: '待出', 吨: '28.000' }, { 项目: '可用', 吨: '58.400' }] }, { lim: '不含在途，不含未开票' })]);
  F['J07-on' + sfx] = ask(lite, [], { incog: true });
  F['J07-off' + sfx] = ask(lite, []);
  F['J09' + sfx] = ask(lite, [], { job: { title: '周报', step: 3, steps: [{ n: '读库存', s: 'done' }, { n: '读计划', s: 'done' }, { n: '算 FIFO', s: 'cur' }, { n: '出周报', s: 'todo' }] } });
}
const jobs = [];
for (const k of Object.keys(F)) {
  const f = path.join(OUT, k + '.html');
  fs.writeFileSync(f, pageHtml('pages/aiask/index', F[k], false, { tpl: true }).replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"'));
  jobs.push(f + '@750', path.join(OUT, k + '.png'));
}
for (let i = 0; i < jobs.length; i += 12) cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs.slice(i, i + 12)], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1400' }), timeout: 150000, killSignal: 'SIGTERM' });
jobs.filter((x, j) => j % 2).filter(x => !fs.existsSync(x)).forEach(x => console.log('未出图', x));
console.log('done', OUT, jobs.length / 2);
