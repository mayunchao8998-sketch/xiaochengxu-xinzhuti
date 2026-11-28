// 问085 路1 aiask 页实渲：真 wxml/wxss ＋ 页面 index.js 里真 shape()/shapeSell() 整形。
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
const QUICKS = [{ key: 'myPlans', label: '提计划' }, { key: 'stock', label: '查库存' }, { key: 'week', label: '拍单据' }, { key: 'arrivals', label: '待开票' }];
const msg = (text, d, extra) => { const pr = aiText.parse(text); const s = shape(d || {}); return Object.assign({ id: 'm2', who: 'ai', kind: 'answer', nl: true, text, blocks: pr.blocks, z: zOf(pr.blocks), options: [], cands: [], lim: '', long: false, tbl: d && d.table || [], files: [], pick: null, cfm: null, links: [], fups: [], rmd: [], used: '库存、计划单', usedL: ['库存', '计划单'], usedR: [], readAt: '09:41', origin: { text: '库存页', url: '/pages/inventory/index' }, grid: s.grid, rows: s.rows, tbv: s.tbv, sh: s.sh, cashSh: s.cashSh, cash: s.cash, done: true, foot: false, usedOpen: false }, extra || {}); };
const ask = (lite, msgs, extra) => Object.assign(base('sales'), { seg: 'ask', lite, msgs, actsId: 'm2', quicks: QUICKS, hello: '王经理，今天想先看什么' }, extra || {});
const F = {};
const stockD = { table: [{ 项目: '在库', 吨: '86.400' }, { 项目: '已占用', 吨: '25.000' }, { 项目: '可用', 吨: '61.400' }] };
const stockText = '三级螺纹 25 在库 86.400 吨\n共 3 个批次，库龄最长 41 天。\n## 按批次\n0905 批 40.200 吨，库龄 41 天。\n0922 批 28.700 吨，库龄 24 天。\n1008 批 17.500 吨，库龄 8 天。\n## 占用情况\n2 张计划单占用，均待提货。';
const N14 = [{ id: 'm1', who: 'me', text: '三级螺纹 25 还剩几吨' }, msg(stockText, stockD, { links: [{ text: '看库存', url: '/x' }, { text: '看批次', url: '/y' }], fups: [{ t: '占用的计划单', q: 'a' }, { t: '哪个批次先提', q: 'b' }] })];
F['N14'] = ask(false, N14); F['N14-lite'] = ask(true, N14);
const cashD = { table: [{ 项目: '额度', 万元: '800.000' }, { 项目: '已用', 万元: '560.000' }, { 项目: '可用', 万元: '240.000' }], cash: { src: '可用现金 建龙 预付额度' } };
const N08 = [{ id: 'm1', who: 'me', text: '这周补 200 吨三级螺纹，钱够吗' }, msg('够。要 67.000 万元，在可用范围内。公司预付额度 800.000 万元，已用 560.000 万元，剩 240.000 万元（800.000 - 560.000）。', cashD)];
F['N08'] = ask(false, N08); F['N08-lite'] = ask(true, N08);
const shD = { sellhold: { status: 'ok', quote: 3860, tons: 12.5, cases: [{ pnl: 12345.6, interest: 0 }, { pnl: -8234.5, interest: 1234.5 }, { pnl: -21000, interest: 2469 }], range: { low: 3800, high: 3950 }, rangeLabel: '挂牌价统计', sources: [{ no: 1, id: 'RK-0905', tons: 12.5, price: 3520.5 }] } };
const G03 = [{ id: 'm1', who: 'me', text: '这批现在卖还是压' }, msg('现在卖更稳。', shD)];
F['G03'] = ask(false, G03); F['G03-lite'] = ask(true, G03);
F['ask-dock'] = ask(false, []); F['ask-dock-lite'] = ask(true, []);
F['ask-answer'] = ask(false, [{ id: 'm1', who: 'me', text: '三级螺纹 25 还剩几吨' }, msg('三级螺纹 25 现在这样：', stockD)]);
const mk = (tone, tag, src, title, main, btn, cells) => ({ key: tag, v: { tone, tag, src, title, main, btn, cells } });
const DECK = [mk('amber', '压库', '库龄表', '三级螺纹 18 压库 41 天，占用资金偏高', { k: '占用资金', n: '62.400', u: '万' }, '看建议', [{ k: '在库（吨）', v: '126.000' }, { k: '库龄（天）', v: '41' }]),
  mk('mist', '缺货', '采购到货', '盘螺 8 到货比计划晚 2 天', { k: '晚到', n: '2', u: '天' }, '看到货', [{ k: '计划到货', v: '10-14' }, { k: '预计到货', v: '10-16' }, { k: '待收（吨）', v: '60.000' }]),
  mk('rose', '跌价', '价格走势', '12×9 比上周跌价 40 元/吨', { k: '跌', n: '40', u: '元/吨' }, '看走势', [{ k: '今天（元）', v: '3,860.00' }, { k: '上周（元）', v: '3,900.00' }, { k: '在库（吨）', v: '38.500' }])];
const deckF = lite => Object.assign(base('sales'), { seg: 'today', lite, deck: DECK, deckN: 3, rmMore: 0, tv: AT.view('sales', [], '王经理', 3, 3), quicks: QUICKS });
F['N10'] = deckF(false); F['N10-lite'] = deckF(true);
const mine = [{ go: 'planapprove', label: '待批计划', n: 3, weight: 9, hint: '最早的一单等了 2 天', items: [{ party: '太原钢铁贸易有限公司' }] }, { go: 'saleinvoice', label: '待开票', n: 5, weight: 5, items: [] }];
F['y2-today'] = Object.assign(base('sales'), { seg: 'today', tv: AT.view('sales', mine, '王经理', 9, 0), quicks: QUICKS });
const jobs = [];
for (const k of Object.keys(F)) {
  if (process.env.FRAMES && !process.env.FRAMES.split(',').includes(k)) continue;
  const f = path.join(OUT, k + '.html');
  fs.writeFileSync(f, pageHtml('pages/aiask/index', F[k], /^(y2-today|N10)/.test(k), { tpl: true }).replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"'));
  jobs.push(f + '@750', path.join(OUT, k + '.png'));
}
for (let i = 0; i < jobs.length; i += 12) { const r = cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs.slice(i, i + 12)], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1400' }), timeout: 150000, killSignal: 'SIGTERM' }); if (r.error || r.status) console.log('批异常', i / 12); }
jobs.filter((x, j) => j % 2).filter(x => !fs.existsSync(x)).forEach(x => console.log('未出图', x));
console.log('done', OUT, jobs.length / 2);
