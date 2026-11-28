// -*- coding: utf-8 -*-
// 问1264-17：作图渲染夹具——三家（山晋自营／集采分公司／物资贸易总部）各一本账，另含「空账」，
// 用真云函数（lab/load 桩库）按各账本跑出页面要的接口回包，落成 JSON；作图直接读 JSON 往页面 setData，不手写数。
// 用法：node lab/fixtures/q1264_book_fixtures.js [输出目录]   默认 lab/render_out/q1264/
// 每个账本目录：<接口名>.json（qSettled、qSaleUnsettled、qTriDiff、qTodo、qOrders、qMonthTrial）；空账＝该账本零单据。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, '..', 'node_modules'), path.join(__dirname, '..', 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('../load');
const OUT = process.argv[2] || path.join(__dirname, '..', 'render_out', 'q1264');
const BOOKS = [['山晋自营', ''], ['集采分公司', '集采分公司'], ['物资贸易总部', '物资贸易总部']];
const sit = (w, price) => ({ spec: 'Φ16×9000', weight: w, pieces: 0, salePrice: price, saleAmount: Math.round(w * price) });   // 问1264-28：销售行带吨数、售价（actQSaleUnsettled 读 items.weight／salePrice）
const it = (w, amt, inv) => Object.assign({ spec: 'Φ16×9000', weight: w, pieces: 0, settled: true, costPrice: amt / w, costAmount: amt }, inv ? { invoiced: true, invoiceNo: inv[0], invoiceDate: inv[1] } : {});
function seed(withData) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const u = (id, role, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, extra || {});
  S.users = [u('ad', 'admin'), u('tb', 'boss', { orgUnit: '贸易分公司' }), u('cb', 'boss')];   // cb：公司领导，自营账 qSettled 用（分公司领导读不到入库单）   // 运维点集采／本部两本；自营账用贸易分公司领导（无 bookAll＝只看自营），因为运维点 self 是全公司合并视图
  S.prices = []; S.plans = []; S.requests = []; S.oplogs = [];
  S.orders = [];
  if (!withData) return;
  BOOKS.forEach(([nm, so], i) => {
    const tag = ['', 'J', 'B'][i], o = so ? { stockOwner: so } : {};
    S.orders.push(
      Object.assign({ _id: tag + 'A', mode: 'in', date: '2026-10-28', items: [it(30 + i, 60000 + i * 1000, ['FP-' + tag + '0928', '2026-11-09'])] }, o),
      Object.assign({ _id: tag + 'C', mode: 'in', date: '2026-10-12', items: [it(3, 6000 + i * 100)] }, o),
      Object.assign({ _id: tag + 'D', mode: 'in', date: '2026-10-20', settleStatus: 'settled', settleDate: '2026-10-31', settleNo: tag + 'JS-IN-1', code: tag + 'RK1020', truck: '晋A8' + (i + 1) + '120', party: '建龙钢铁', totalCost: 16000 + i * 300, items: [it(8 + i, 16000 + i * 300)] }, o),   // 问1264-20：已结算未对账（settled、无发票）——qSettled 才有行
      Object.assign({ _id: tag + 'E', mode: 'out', date: '2026-10-10', code: tag + 'CK1010', truck: '晋A7' + (i + 1) + '010', party: '太原客户甲', items: [sit(10, 3000 + i * 50)], totalSale: 30000 + i * 500, totalWeight: 10, freight: 50, saleSettleStatus: 'settled', saleSettleDate: '2026-10-20', saleSettleNo: tag + 'JS-1' }, o),
      Object.assign({ _id: tag + 'F', mode: 'out', date: '2026-10-30', code: tag + 'CK1030', truck: '晋A7' + (i + 1) + '030', party: '太原客户乙', items: [sit(2, 2500 + i * 50)], totalSale: 5000 + i * 100, totalWeight: 2, freight: 0, saleSettleStatus: 'unsettled' }, o));
  });
}
const ACTIONS = [['qSettled', {}], ['qSaleUnsettled', {}], ['qTriDiff', {}], ['qTodo', {}], ['qOrders', { modeIn: ['in', 'direct'] }], ['qMonthTrial', { month: '2026-10' }]];
(async () => {
  const idx = {};
  for (const withData of [true, false]) for (const [nm, so] of BOOKS) {
    seed(withData);
    const dir = path.join(OUT, nm + (withData ? '' : '-空账')); fs.mkdirSync(dir, { recursive: true });
    idx[nm + (withData ? '' : '-空账')] = [];
    for (const [act, ev] of ACTIONS) {
      as(so ? 'o-ad' : act === 'qSettled' ? 'o-cb' : 'o-tb');
      let r; try { r = await load('cloudfunctions/api/index.js').main(Object.assign({ action: act, book: so || 'self' }, ev)); } catch (e) { r = { ok: false, msg: String(e.message || e) }; }
      fs.writeFileSync(path.join(dir, act + '.json'), JSON.stringify(r, null, 1), 'utf8');
      idx[nm + (withData ? '' : '-空账')].push(act + (r && r.ok ? '' : '（回包非 ok：' + (r && r.msg) + '）'));
    }
  }
  fs.writeFileSync(path.join(OUT, '索引.json'), JSON.stringify(idx, null, 1), 'utf8');
  console.log('已写 ' + OUT); console.log(JSON.stringify(idx, null, 1));
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
