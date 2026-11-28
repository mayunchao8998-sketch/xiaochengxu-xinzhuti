// J08 两帧（对账入口②、提计划入口②）＋J09「点后」帧：真 wxml/wxss 实渲，普通＋lite。产出到参数目录。
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { pageHtml } = require('./e5b_expand');
const OUT = process.argv[2] || '/tmp/j089'; fs.mkdirSync(OUT, { recursive: true });
const jobs = [];
const AT = require('../miniprogram/pages/aiask/aitoday.js');
for (const lite of [false, true]) {
  const sfx = lite ? '-lite' : '';
  const w = (n, p, d, h) => { const f = path.join(OUT, n + sfx + '.html'); fs.writeFileSync(f, pageHtml(p, Object.assign({ lite }, d), false, { tpl: true }).replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"')); jobs.push(f + '@750', path.join(OUT, n + sfx + '.png')); };
  const nc = (l, v, x) => ({ l, v, x });
  w('J08-1-invoice', 'pages/invoice/index', { canWrite: true, fileName: '示例建龙发票包.zip', head: { subject: '示例建龙钢铁有限公司', period: '2026-10-01 ~ 2026-10-15', invCount: 2, pdfCount: 2, totalInc: '120,000.00' }, checks: { ok: false }, verdict: 'warn', aiAsk: true, loading: false, error: '' });
  w('J08-2-plan', 'pages/plan/index', { mode: '', isStaff: true, aiDraftBtn: true, isSalesRole: false });
  const steps = [{ n: '取数', s: 'done' }, { n: '核对', s: 'done' }, { n: '研判', s: 'doing' }, { n: '成文', s: 'todo' }, { n: '交付', s: 'todo' }];
  const base = { seg: 'ask', segs: AT.segsOf('sales').map(k => ({ k, t: ({ today: '今天先办', mine: '我的数', ask: '问 AI' })[k] })), sbH: 44, navH: 88, capR: 100, narrow: false, ready: true, on: true, chips: [], quicks: [{ key: 'myPlans', label: '提计划' }, { key: 'stock', label: '查库存' }, { key: 'week', label: '拍单据' }, { key: 'arrivals', label: '待开票' }], deck: [], deckN: 0, tv: { greet: { title: '', sub: '' }, entries: [], cards: [], empty: true }, mv: { cards: [], big: null }, mHide: false, mOpen: '', say: '', note: '', live: false, incog: false, input: '', snaps: [], hello: '', actsId: '', msgs: [{ id: 'm1', who: 'me', text: '接着做' }], job: { title: '周报研判', step: 3, steps }, jobRun: true };
  w('J09-after-fold', 'pages/aiask/index', Object.assign({}, base, { jobFold: true }));
  w('J09-after-open', 'pages/aiask/index', Object.assign({}, base, { jobFold: false }));
}
for (let i = 0; i < jobs.length; i += 12) cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs.slice(i, i + 12)], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1400' }), timeout: 150000, killSignal: 'SIGTERM' });
jobs.filter((x, j) => j % 2).filter(x => !fs.existsSync(x)).forEach(x => console.log('未出图', x));
console.log('done', OUT, jobs.length / 2);
