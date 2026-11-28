// render_g08 · G08 返修两处实渲：①计划批准遇亏的确认卡（真服务端 loss → 真组件 → 真 wxml/wxss）②详情页「已送领导确认」常驻标签。
// 用法：node lab/render_g08.js [输出目录=/tmp/g08r]   产出 card.html／card.png、chip.html／chip.png（lite 版加 -lite）；截图沿用 e5b_cdp（自起 headless Chrome，跑完自退）
const path = require('path'), fs = require('fs'), cp = require('child_process'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const { pageHtml } = require('./e5b_expand');
const OUT = process.argv[2] || '/tmp/g08r'; fs.mkdirSync(OUT, { recursive: true });
const SPEC = 'Φ20×12000';
const api = load('cloudfunctions/api/index.js');
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const TODAY = bj(Date.now()), ago = d => bj(Date.now() - d * 86400e3);
let rq = 9000;
const call = async (who, a) => { as(who); return api.main(Object.assign({ reqId: 'g08lab-req-' + String(++rq).padStart(6, '0') }, a)); };
const U = [
  { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }];
const IN = { _id: 'A', code: 'RK-A', mode: 'in', date: ago(30), voided: false, totalWeight: 40, orgUnit: '公司领导', items: [{ spec: SPEC, weight: 40, settled: true, costPrice: 1000 }] };
const OUTO = { _id: 'L', code: 'CK-L', mode: 'out', date: ago(1), voided: false, salesOpenid: 'o-s', salesManager: '业务甲', party: '客户甲', orgUnit: '物资贸易总部', channel: 'external', payStatus: 'unpaid',
  totalWeight: 10, totalPieces: 4, totalSale: 11000, items: [{ spec: SPEC, weight: 10, pieces: 4, salePrice: 1100, saleAmount: 11000 }], saleSettleStatus: 'none', saleInvoiceStatus: 'none', settleStatus: 'none', logs: [], createTime: new Date() };
const PLAN = { _id: 'P', schemeCode: 'FA-P', status: 'pending', _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '物资贸易总部', customerName: '演练客户', projectName: '项目', address: '山西省运城市', planDate: TODAY,
  delivery: 'self', payMode: 'credit', rows: [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: 10, quotePrice: 900 }], totalWeight: 10, logs: [], createTime: new Date(Date.parse('2026-10-15T01:00:00Z')) };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = JSON.parse(JSON.stringify(U)); S.orders = [JSON.parse(JSON.stringify(IN)), Object.assign(JSON.parse(JSON.stringify(OUTO)), { createTime: new Date() })];
  S.plans = [JSON.parse(JSON.stringify(PLAN))]; S.prices = []; S.requests = []; S.counters = []; S.oplogs = [];
}
function detailAs(who, q) {
  const me = S.users.find(u => u._openid === who);
  const pg = mkPage('pages/detail/index.js', { me: Object.assign({}, me),
    call: async (action, data) => { as(who); const r = await api.main(Object.assign({ action }, data || {})); if (!r.ok) throw new Error(r.msg); return r.data; },
    modal() {}, alert() {} });
  global.wx.navigateBack = () => {}; global.wx.navigateTo = () => {}; global.wx.reLaunch = () => {};
  pg.okSign = () => {}; pg._role = me.role; pg.onLoad(q); pg._guest = me.role === 'guest';
  return pg;
}
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  seed();
  // ① 计划批准遇亏：真服务端 loss → 真组件算出的 data
  const r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true });
  if (!r.needLossConfirm) throw new Error('没拦：' + r.msg);
  let def = null; global.Component = d => { def = d; }; require(path.join(__dirname, '..', 'miniprogram/components/loss-confirm/index.js'));
  const cm = Object.assign({ data: Object.assign({}, def.data), setData(o) { Object.assign(this.data, o); } }, def.methods);
  cm.open({ loss: r.loss, sec: 'FA-P · 演练客户 · 10.000 吨', leftText: '驳回' });
  const cov = { 'loss-confirm': Object.assign({}, cm.data) };
  const pgP = detailAs('o-b', { plan: 'P' }); await pgP.load(); await wait(60);
  // ② 业务经理结算亏的单：真送领导 → 详情页常驻标签
  seed();
  const s = await call('o-s', { action: 'settleSale', id: 'L', price: 900 });
  if (!(s.ok && s.data.lossPending)) throw new Error('没送领导：' + s.msg);
  const pgO = detailAs('o-s', { id: 'L' }); await pgO.load(); await wait(60);
  const jobs = [];
  for (const lite of [false, true]) {
    const sfx = lite ? '-lite' : '';
    globalThis.__COMPOV = cov;
    fs.writeFileSync(path.join(OUT, 'card' + sfx + '.html'), pageHtml('pages/detail/index', Object.assign({}, pgP.data, { lite }), true));
    globalThis.__COMPOV = null;
    fs.writeFileSync(path.join(OUT, 'chip' + sfx + '.html'), pageHtml('pages/detail/index', Object.assign({}, pgO.data, { lite }), true));
    jobs.push(path.join(OUT, 'card' + sfx + '.html'), path.join(OUT, 'card' + sfx + '.png'), path.join(OUT, 'chip' + sfx + '.html'), path.join(OUT, 'chip' + sfx + '.png'));
  }
  console.log('lossTag=', JSON.stringify(pgO.data.o && pgO.data.o.lossTag), ' cells=', cov['loss-confirm'].cells.map(c => c.l + ':' + c.n).join(' '));
  cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1500' }) });
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
