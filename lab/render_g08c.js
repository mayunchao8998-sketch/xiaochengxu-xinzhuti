// -*- coding: utf-8 -*-
// 预览落地核对第三轮：G08 ② 待我确认页（单卡＋红条＋底栏，含 L366 加一句备注）与 ③ 二次确认弹层的实渲，含 .lite。
// 用法：node lab/render_g08c.js 输出目录
const path = require('path'), fs = require('fs'), cp = require('child_process'), Module = require('module');
process.env.UNITSTOCK_LEGACY_NEW = '1';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const OUT = process.argv[2] || '/tmp/g08c'; fs.mkdirSync(OUT, { recursive: true });
const log0 = console.log; console.log = () => {};
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const { pageHtml } = require('./e5b_expand');
console.log = log0;
const SPEC = 'Φ20×12000';
const api = load('cloudfunctions/api/index.js');
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const ago = d => bj(Date.now() - d * 86400e3);
const U = [{ _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }];
const IN = { _id: 'A', code: 'RK-A', mode: 'in', date: ago(30), voided: false, totalWeight: 40, orgUnit: '公司领导', items: [{ spec: SPEC, weight: 40, settled: true, costPrice: 1000 }] };
const OUTO = { _id: 'L', code: 'CK-L', mode: 'out', date: ago(1), voided: false, salesOpenid: 'o-s', salesManager: '业务甲', party: '客户甲', orgUnit: '物资贸易总部', channel: 'external', payStatus: 'unpaid',
  totalWeight: 10, totalPieces: 4, totalSale: 11000, items: [{ spec: SPEC, weight: 10, pieces: 4, salePrice: 1100, saleAmount: 11000 }], saleSettleStatus: 'none', saleInvoiceStatus: 'none', settleStatus: 'none', logs: [], createTime: new Date() };
const wait = ms => new Promise(r => setTimeout(r, ms));
function comp() {
  let def = null; global.Component = d => { def = d; };
  const f = path.join(__dirname, '..', 'miniprogram/components/loss-confirm/index.js'); delete require.cache[f]; require(f);
  return Object.assign({ data: Object.assign({}, def.data), setData(o) { Object.assign(this.data, o); } }, def.methods);
}
(async () => {
  const jobs = [];
  // ② 待我确认页：一张亏损单；另一帧带备注；另一帧开备注半屏
  const rows = [{ id: 'L', code: 'JS-FAKE-0412', party: 'FAKE_华澳', by: '张一', weight: 30, bookFen: -270000, minPrice: 998.9, text: '账面亏 2,700.00 元，整体亏 2,244.00 元，至少卖到 1,010.90 元/吨', kind: '' }];
  const me = { _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', orgUnit: '公司领导' };
  const src = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/losspending/index.js'), 'utf8');
  const view = new Function(src.slice(src.indexOf('function yuan'), src.indexOf('Page({')) + '; return view;')();
  for (const lite of [false, true]) for (const st of ['base', 'note', 'sheet']) {
    const p = mkPage('pages/losspending/index.js', { me, call: async () => rows, modal() {}, alert() {} }); await wait(60);
    const data = Object.assign({}, p.data, { lite, loading: false, list: rows.map(view), cur: 0, notes: st === 'base' ? {} : { L: '客户长期合作，先保量' } });
    const c = comp(); if (st === 'sheet') c.askNote('客户长期合作，先保量');
    globalThis.__COMPOV = st === 'sheet' ? { 'loss-confirm': Object.assign({}, c.data) } : null;
    const h = path.join(OUT, 'G08-2-' + st + (lite ? '-lite' : '') + '.html');
    fs.writeFileSync(h, pageHtml('pages/losspending/index', data, false)); globalThis.__COMPOV = null;
    jobs.push(h, h.replace(/\.html$/, '.png'));
  }
  // ③ 领导自己结算：真服务端 loss → 真组件 dialog 数据 → 详情页上叠弹层
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = JSON.parse(JSON.stringify(U.concat([{ _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' }]))); S.orders = [JSON.parse(JSON.stringify(IN)), JSON.parse(JSON.stringify(OUTO))]; S.plans = []; S.prices = []; S.requests = []; S.counters = []; S.oplogs = [];
  as('o-s'); const r0 = await api.main({ action: 'settleSale', id: 'L', price: 900, reqId: 'g08lab-req-009001' });
  const pend = S.orders.find(o => o._id === 'L').lossPending;
  if (!(r0.ok && pend)) throw new Error('没挂待确认：' + r0.msg);
  const r = { loss: { bookFen: pend.bookFen, text: pend.text } };
  const c3 = comp(); c3.open({ loss: r.loss, dialog: true, leftText: '取消' });
  const pg = mkPage('pages/detail/index.js', { me: Object.assign({}, S.users[0]), call: async (action, data) => { as('o-b'); const x = await api.main(Object.assign({ action }, data || {})); if (!x.ok) throw new Error(x.msg); return x.data; }, modal() {}, alert() {} });
  global.wx.navigateBack = () => {}; pg.okSign = () => {}; pg._role = 'boss'; pg.onLoad({ id: 'L' }); await pg.load(); await wait(60);
  for (const lite of [false, true]) {
    globalThis.__COMPOV = { 'loss-confirm': Object.assign({}, c3.data) };
    const h = path.join(OUT, 'G08-3' + (lite ? '-lite' : '') + '.html');
    fs.writeFileSync(h, pageHtml('pages/detail/index', Object.assign({}, pg.data, { lite }), true)); globalThis.__COMPOV = null;
    jobs.push(h, h.replace(/\.html$/, '.png'));
  }
  log0('③ 弹层数据：', c3.data.dTitle, '|', c3.data.dBody);
  cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1100' }) });
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
