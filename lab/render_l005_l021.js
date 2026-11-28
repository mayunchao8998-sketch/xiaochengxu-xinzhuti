// 10-18 L005/L021 落地实渲：真 wxml/wxss，帧对照 编号预览-20261018-L点踩改口。
// 用法：node lab/render_l005_l021.js 输出目录
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { pageHtml } = require('./e5b_expand');
const AT = require('../miniprogram/pages/aiask/aitoday.js');
const aiText = require('../miniprogram/pages/aiask/aiText.js');
const OUT = process.argv[2] || '/tmp/l005_r'; fs.mkdirSync(OUT, { recursive: true });
const js = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/index.js'), 'utf8');
const cut = (from) => { const i = js.indexOf(from); return js.slice(i, js.indexOf('\n}\n', i) + 3); };
const shape = new Function('aiText', cut('function shapeSell') + cut('function mkWk') + cut('function shapePc') + cut('function shape(d)') + '; return shape;')(aiText);
const SEG = { today: '今天先办', mine: '我的数', ask: '问 AI' };
const base = role => ({ seg: 'ask', segs: AT.segsOf(role).map(k => ({ k, t: SEG[k] })), sbH: 44, navH: 88, capR: 100, narrow: false, ready: true, on: true, msgs: [], chips: [], quicks: [], deck: [], deckN: 0,
  tv: { greet: { title: '', sub: '' }, entries: [], cards: [], empty: true }, mv: { cards: [], big: null }, mHide: false, mOpen: '', say: '', note: '', lite: false, live: false, incog: false, input: '', snaps: [], hello: '' });
const zOf = new Function(js.slice(js.indexOf('const zOf = blocks'), js.indexOf('\n};', js.indexOf('const zOf = blocks')) + 3) + '; return zOf;')();   // 用页面真 zOf
const QUICKS = [{ key: 'myPlans', label: '提计划' }, { key: 'stock', label: '查库存' }, { key: 'week', label: '拍单据' }, { key: 'arrivals', label: '待开票' }];
const msg = (text, d, extra) => { const pr = aiText.parse(text); const s = shape(d || {}); return Object.assign({ id: 'm2', who: 'ai', kind: 'answer', nl: true, text, blocks: pr.blocks, z: zOf(pr.blocks), options: [], cands: [], lim: '', long: false, tbl: d && d.table || [], files: [], pick: null, cfm: null, links: [], fups: [], rmd: [], used: '库存、计划单', usedL: ['库存', '计划单'], usedR: [], readAt: '09:41', origin: { text: '库存页', url: '/pages/inventory/index' }, grid: s.grid, rows: s.rows, tbv: s.tbv, sh: s.sh, cashSh: s.cashSh, cash: s.cash, done: true, foot: false, usedOpen: false }, extra || {}); };
const ask = (lite, msgs, extra) => Object.assign(base('sales'), { seg: 'ask', lite, msgs, actsId: 'm2', quicks: QUICKS, hello: '王经理，今天想先看什么' }, extra || {});

const F = {};
const stockD = { table: [{ 项目: '在库', 吨: '86.400' }, { 项目: '已占用', 吨: '25.000' }, { 项目: '可用', 吨: '61.400' }] };
const q = { id: 'm1', who: 'me', text: '三级螺纹 25 还剩几吨' };
const a = (extra) => msg('三级螺纹 25 在库 86.400 吨。', stockD, Object.assign({ logId: 'L1' }, extra || {}));
const R = ['数不对', '不是我问的', '漏了东西', '太慢'];
// 抽屉态（L005-1 / L021-1）
const drw = (lite, fix) => ask(lite, [q, a({ bad: true })], { drawer: 'm2', drawerOn: { 0: true }, drawerPicked: true, drawerFix: fix, drawerOk: true, badReasons: R });
F['L005-drawer'] = drw(false, ''); F['L021-drawer'] = drw(false, '84.600'); F['L021-drawer-lite'] = drw(true, '84.600');
// L005-2 提交后：已进评测胶囊
F['L005-after'] = ask(false, [q, a({ bad: true, noted: true, evalIn: true })]); F['L005-after-lite'] = ask(true, [q, a({ bad: true, noted: true, evalIn: true })]);
F['L005-incog'] = ask(false, [q, a({ bad: true, noted: true, evalIn: false })], { incog: true });
// L021-2 原回答已改正＋重答
const redoD = { table: [{ 项目: '在库', 吨: '84.600' }, { 项目: '已占用', 吨: '25.000' }, { 项目: '可用', 吨: '59.600' }] };
const redo = Object.assign(msg('按您给的 84.600 吨重算：三级螺纹 25 在库 84.600 吨。', redoD), { id: 'm3', noted: true, evalIn: true });
const l21 = lite => ask(lite, [q, a({ bad: true, noted: true, evalIn: true, fixed: true }), { id: 'm2u', who: 'me', text: '正确值 84.600 吨' }, redo], { actsId: 'm3' });
F['L021-after'] = l21(false); F['L021-after-lite'] = l21(true);
const jobs = [];
for (const k of Object.keys(F)) {
  if (process.env.FRAMES && !process.env.FRAMES.split(',').includes(k)) continue;
  const f = path.join(OUT, k + '.html');
  fs.writeFileSync(f, pageHtml('pages/aiask/index', F[k], false, { tpl: true }).replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"'));
  jobs.push(f + '@750', path.join(OUT, k + '.png'));
}
for (let i = 0; i < jobs.length; i += 12) { const r = cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs.slice(i, i + 12)], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1400' }), timeout: 150000, killSignal: 'SIGTERM' }); if (r.error || r.status) console.log('批异常', i / 12); }
jobs.filter((x, j) => j % 2).filter(x => !fs.existsSync(x)).forEach(x => console.log('未出图', x));
console.log('done', OUT, jobs.length / 2);
