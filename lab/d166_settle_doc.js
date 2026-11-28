// d166 · 详情页第四类：销售结算单（2026-09-23 待办 3.3，规格-统一详情页模板 §八「结算：① 结算单号、⑤ 逐单对账表」）
// 一张结算单 = 同一 saleSettleNo 的一批出库 / 直发单。谁能看、按单位过滤、合计、逐单点进、从单据点回结算单。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const flush = () => new Promise(res => setTimeout(res, 40));

(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司', unitStockSubmitUnits: ['集采分公司'] },
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-bE', _openid: 'o-bE', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-p', _openid: 'o-p', name: '物采甲', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
    { _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司' }
  ];
  const mk = (id, code, date, unit, w, sale, quote) => ({ _id: id, code: code, mode: 'out', date: date, truck: '晋LA044' + id.slice(-1), party: '山西立昂钢铁有限公司',
    customerName: '山西立昂钢铁有限公司', orgUnit: unit, salesOpenid: 'o-s', salesManager: '杨晓锋', voided: false, exported: true, wbConfirmed: true, wxStatus: 'done',
    saleSettleStatus: 'settled', saleSettleNo: 'XS-202609-007', saleSettleDate: '2026-09-22', totalSale: sale, saleQuoteTotal: quote, saleDiffAmount: sale - quote,
    items: [{ spec: 'Φ14×9000', weight: w, pieces: 9, salePrice: 3250 }], logs: [] });
  S.orders = [mk('o1', 'SJTH-1', '2026-09-20', '贸易分公司', 23.427, 76137.75, 74966.4), mk('o2', 'SJTH-2', '2026-09-21', '贸易分公司', 10, 32500, 32000),
    Object.assign(mk('o3', 'SJTH-3', '2026-09-21', '集采分公司', 5, 16250, 16250), { stockOwner: '集采分公司' }), Object.assign(mk('o4', 'SJTH-4', '2026-09-21', '贸易分公司', 1, 3250, 3250), { voided: true })];
  S.plans = []; S.requests = []; S.oplogs = [];
  console.log('\n【d166】销售结算单（第四类）');

  console.log('\n① 谁能看');
  let r = await call('o-s', { action: 'qSettleDoc', no: 'XS-202609-007' });
  ok(r.ok && r.data.rows.length === 3 && r.data.rows.map(x => x.code).join() === 'SJTH-1,SJTH-2,SJTH-3', '业务经理：三张（作废的不列），按日期排');
  ok(r.data.weight === 38.427 && r.data.sale === 124887.75 && r.data.diff === 1671.35, '合计：38.427 吨、124887.75 元、较报价 +1671.35');
  r = await call('o-bE', { action: 'qSettleDoc', no: 'XS-202609-007' });
  ok(r.ok && r.data.rows.length === 2 && r.data.rows.every(x => x.code !== 'SJTH-3'), '贸易分公司领导：只列本单位两张（集采分公司的不列）');
  r = await call('o-b', { action: 'qSettleDoc', no: 'XS-202609-007' });
  ok(r.ok && r.data.rows.length === 3, '公司领导：全部');
  r = await call('o-k', { action: 'qSettleDoc', no: 'XS-202609-007' });
  ok(r.ok, '库管：能看（同流水口径）');
  r = await call('o-p', { action: 'qSettleDoc', no: 'XS-202609-007' });
  ok(!r.ok, '物采：不看客户售价，拒（' + (r.msg || '') + '）');
  r = await call('o-g', { action: 'qSettleDoc', no: 'XS-202609-007' });
  ok(!r.ok, '客户：拒（' + (r.msg || '') + '）');
  r = await call('o-s', { action: 'qSettleDoc', no: 'XS-不存在' });
  ok(!r.ok, '没有这张结算单：给一句话');

  console.log('\n② 页面：?settle= 结算单这一版');
  const me = (await call('o-s', { action: 'me' })).data.user;
  global.wx.setStorageSync('user_role', 'sales');
  const navs = []; global.wx.navigateTo = o => navs.push(o.url);
  const pg = mkPage('pages/detail/index.js', { me: me, modal() {}, alert() {},
    call: async (a, d) => { as('o-s'); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; } });
  pg.onLoad({ settle: encodeURIComponent('XS-202609-007') }); pg.onShow(); await flush(); await flush();
  ok(pg.data.settle && pg.data.settle.no === 'XS-202609-007' && pg.data.settle.n === 3 && pg.data.settle.sale === '124,887.75', '① 结算单号、3 张单、124,887.75 元');
  ok(pg.data.stRow.label === '已完成' && !pg.data.stPri, '② 已完成，无主按钮');
  ok(pg.data.settle.rows[0].diff === '+1,171.35' && pg.data.settle.rows[2].diff === '', '⑤ 逐单对账：较报价差额逐单列（没差的不写）');
  pg.openSettleOrder({ currentTarget: { dataset: { id: 'o2' } } });
  ok(navs[0] === '/pages/detail/index?id=o2&from=detail'   /* 2026-09-24 C13-2 带 from= */, '点一行进那张单的详情');

  console.log('\n③ 从单据点回结算单');
  const pg2 = mkPage('pages/detail/index.js', { me: me, modal() {}, alert() {},
    call: async (a, d) => { as('o-s'); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; } });
  pg2.onLoad({ id: 'o1' }); pg2.onShow(); await flush(); await flush();
  pg2.openSettle();
  ok(navs[1] === '/pages/detail/index?settle=' + encodeURIComponent('XS-202609-007') + '&from=detail'   /* 2026-09-24 C13-2 */, '单据上「结算单号 ›」点进这张结算单');
  const W = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'detail', 'index.wxml'), 'utf8');
  const sv0 = W.slice(W.indexOf('<view class="page" wx:if="{{ready && settle && !o}}">'));
  const sv = sv0.slice(0, sv0.indexOf('<view class="page"', 10) > 0 ? sv0.indexOf('<view class="page"', 10) : sv0.length);   // 只看结算单版这一段
  ok(sv.length > 0 && !/actbar|doPrimary|plate/.test(sv), '结算单版没有钉底栏、没有车辆块（⑥ 不适用）');

  console.log(bad ? ('\n❌ d166 有 ' + bad + ' 处不对') : '\n✅ d166 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
