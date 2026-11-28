// render_g22cmp · G22～G29 逐编号对照实渲：每个编号各用自己的「正常」「没触发」数据（不复用别的帧），.lite 取正常数据。
// 周报节 → pages/report；提醒卡 → pages/aiask；G26 出账稿节 → pages/ledgerdraft。输出 <OUT>/<编号>-<页>-<normal|quiet|lite>.png。用法：node lab/render_g22cmp.js [输出目录=/tmp/g22c]
const path = require('path'), fs = require('fs'), cp = require('child_process'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
process.env.FIXED_NOW = '2026-10-12T02:00:00Z'; require('./clock_fixed');
const { pageHtml } = require('./e5b_expand');
const F = require('./g22_fixture'), RT = require('../cloudfunctions/ai/remind_trend.js'), V = require('../miniprogram/pages/report/remindtrend.js');
const LD = require('../cloudfunctions/ai/ledgerdraft.js'), LDV = require('../miniprogram/pages/report/ledgerdraft.js');
const OUT = process.argv[2] || '/tmp/g22c'; fs.mkdirSync(OUT, { recursive: true });
const clone = o => JSON.parse(JSON.stringify(o));
const extra = (ords, cust, price) => { for (let i = 1; i <= 3; i++) ords.push(F.OUT('Z' + i + cust, '2026-10-0' + (4 + i), F.P20, 10, price, cust)); return ords; };
const noVoid = ords => ords.filter(o => !o.voided);
const same = p => ({ 宏远: p, 恒基: p, 华澳: p });
const CR = (occ) => [{ name: '恒基', prepaidFen: 100000000, occupiedFen: occ, state: 'ok' }];
// 每个编号：n＝正常数据，q＝没触发数据（各自单独算，互不借用）
const SC = {
  G22: { n: { ords: extra(F.orders({ price: { 宏远: 880, 恒基: 940, 华澳: 960 } }), '鑫达', 1100) }, q: { ords: extra(F.orders({ price: { 宏远: 988, 恒基: 991, 华澳: 992 } }), '鑫达', 1020) } },
  G23: { n: { ords: F.orders() }, q: { ords: F.orders({ price: same(1000) }) } },
  G24: { n: { ords: F.orders() }, q: { ords: F.orders().concat([F.OUT('X4', '2026-10-09', F.P25, 5, 1000, '老客户X')]) } },
  G25: { n: { ords: F.orders(), credit: CR(86000000) }, q: { ords: F.orders(), credit: CR(40000000) } },
  G26: { n: { ords: F.orders() }, q: { ords: F.orders(), mut: d => { d.risk.unbilled = { count: 0, milli: 0, amountFen: 0, oldestDate: null, firstCode: null }; return d; } } },
  G27: { n: { ords: F.orders() }, q: { ords: noVoid(F.orders({ price: same(1001) })) } },
  G28: { n: { ords: F.orders() }, q: { ords: F.orders({ inWeek: 90 }) } },
  G29: { n: { ords: F.orders() }, q: { ords: noVoid(F.orders()) } }
};
const serve = s => {
  const doc = F.sealed({ orders: s.ords, mut: s.mut });
  return { doc, r: RT.serve(doc, { orders: s.ords, today: '2026-10-12', credit: s.credit || [], hour: 10, sentToday: 0 }) };
};
const TRIM_REPORT = '<script>(function(){var t=["压价排行","客户毛利","毛利率","进销（吨）","改单作废"],b=[].slice.call(document.querySelectorAll(".bh")).filter(function(e){return t.indexOf(e.textContent.trim())>=0})[0];if(!b)return;var p=b.parentElement;while(p.firstElementChild&&p.firstElementChild!==b&&!p.firstElementChild.contains(b))p.removeChild(p.firstElementChild);})()</script>';
const TRIM_LEDGER = '<script>[].slice.call(document.querySelectorAll(".gl")).forEach(function(e){if(e.textContent.indexOf("已出库未开票")<0)e.parentElement.removeChild(e)})</script>';
const CARD = { G23: r => r.sections.g23.card, G24: r => (r.g24.cards || [])[0], G25: r => (r.g25.cards || [])[0], G26: r => r.sections.g26.card, G29: r => r.sections.g29.card };
const SEC = { G22: 'g22', G23: 'g23', G27: 'g27', G28: 'g28', G29: 'g29' };
const jobs = [], put = (name, html) => { const f = path.join(OUT, name); fs.writeFileSync(f + '.html', html); jobs.push(f + '.html', f + '.png'); };
for (const id of Object.keys(SC).filter(k => !process.env.ONLY || k === process.env.ONLY)) for (const st of ['normal', 'quiet', 'lite']) {
  const lite = st === 'lite', { doc, r } = serve(SC[id][st === 'quiet' ? 'q' : 'n']), v = V.view(r);
  if (SEC[id]) {
    const sec = v && v.secs.filter(x => x.id === SEC[id])[0];
    put(id + '-rep-' + st, pageHtml('pages/report/index', { loading: false, v: { stamps: {} }, rt: sec ? { asOf: v.asOf, secs: [sec] } : null, full: true, lite, kind: 'week' }, true) + TRIM_REPORT);
  }
  if (CARD[id]) put(id + '-ai-' + st, pageHtml('pages/aiask/index', { ready: true, on: true, msgs: [], chips: [], quicks: [], rtCard: CARD[id](r) || null, lite, hello: '我是山晋国贸智能体' }, true));
  if (id === 'G26') put(id + '-led-' + st, pageHtml('pages/ledgerdraft/index', { loading: false, error: '', v: LDV.view(LD.draft(doc, null, {})), lite, srcOpen: '', diffOpen: false }, true) + TRIM_LEDGER);
}
fs.writeFileSync(path.join(OUT, 'jobs.json'), JSON.stringify(jobs));
for (let i = 0; i < jobs.length; i += 12) cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs.slice(i, i + 12)], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1400' }) });
console.log('done', OUT);
