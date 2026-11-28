// render_ga · G10 实渲：详情页提醒条（触发／未触发／lite）与提醒门槛页。用法：node lab/render_ga.js [输出目录=/tmp/gar]
const path = require('path'), fs = require('fs'), cp = require('child_process'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const { pageHtml } = require('./e5b_expand');
const OUT = process.argv[2] || '/tmp/gar'; fs.mkdirSync(OUT, { recursive: true });
const SPEC = 'Φ20×12000';
const api = load('cloudfunctions/api/index.js');
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const ago = d => bj(Date.now() - d * 86400e3), TODAY = bj(Date.now());
const U = [{ _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }];
const IN = (id, w, pr, d) => ({ _id: id, code: id, mode: 'in', date: ago(d), voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] });
const plan = pr => ({ _id: 'P1', schemeCode: 'FA-P1', status: 'pending', _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '物资贸易总部', customerName: '演练客户', projectName: '项目', address: '山西省运城市', planDate: TODAY, delivery: 'self', payMode: 'credit',
  rows: [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: 30, quotePrice: pr }], totalWeight: 30, logs: [], createTime: new Date() });
function seed(pr) { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.users = JSON.parse(JSON.stringify(U)); S.orders = [IN('A', 40, 1000, 30), IN('B', 25, 900, 20), IN('C', 60, 1010, 10)]; S.plans = [plan(pr)]; S.prices = []; S.requests = []; S.counters = []; S.oplogs = []; }
const callAs = async (who, action, data) => { as(who); const r = await api.main(Object.assign({ action }, data || {})); if (!r.ok) throw new Error(r.msg); return r.data; };
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const jobs = [];
  for (const [nm, pr] of [['strip', 990], ['none', 1040]]) {
    seed(pr);
    const pg = mkPage('pages/detail/index.js', { me: Object.assign({}, U[0]), call: callAs.bind(null, 'o-b'), modal() {}, alert() {} });
    global.wx.navigateBack = () => {}; global.wx.navigateTo = () => {}; global.wx.reLaunch = () => {};
    pg.okSign = () => {}; pg._role = 'boss'; pg.onLoad({ plan: 'P1' }); pg._guest = false; await pg.load(); await wait(60);
    for (const lite of [false, true]) { const f = path.join(OUT, nm + (lite ? '-lite' : '')); fs.writeFileSync(f + '.html', pageHtml('pages/detail/index', Object.assign({}, pg.data, { lite }), true)); jobs.push(f + '.html', f + '.png'); }
  }
  seed(990);
  const cfgPg = mkPage('pages/remindcfg/index.js', { call: callAs.bind(null, 'o-b'), modal() {} });
  cfgPg.onLoad(); await cfgPg.load(); await wait(60);
  for (const lite of [false, true]) { const f = path.join(OUT, 'cfg' + (lite ? '-lite' : '')); fs.writeFileSync(f + '.html', pageHtml('pages/remindcfg/index', Object.assign({}, cfgPg.data, { lite }), true)); jobs.push(f + '.html', f + '.png'); }
  console.log('plan remind=', JSON.stringify(((S.plans[0] || {}).review || {}).remind || 'n/a').slice(0, 80), 'cfg rows=', cfgPg.data.rows.length);
  cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1500' }) });
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
