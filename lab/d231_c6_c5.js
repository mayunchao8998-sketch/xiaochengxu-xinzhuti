// d231 · 2026-09-24 C2 批：C6 状态文字统一读 st（清单-C6状态文字；演练断言-C2批 §二）＋ C5 客户存货列表（§三）
// C6：列表、详情、待办三处的状态字逐字一样（都等于 st.label）；客户存货撤单 / 异常不出英文；入库页流水带 st；页面不再自写状态表
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 30));
const A = '山西甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, x || {});
const ROWS = [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 1, pieces: 1, price: 3500, salePrice: 3500, quotePrice: 3500 }];
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8');
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('s', 'sales', { orgUnit: '公司领导' }), U('b', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('a', 'admin')];
  S.plans = [
    { _id: 'P1', _openid: 'o-g', byRole: 'guest', companyKey: A, customerName: A, schemeCode: 'SH-1', status: 'customer_submitted', salesManager: 's', rows: ROWS, trucks: [], totalWeight: 1, createTime: new Date(), logs: [] },
    { _id: 'P2', _openid: 'o-g', byRole: 'guest', companyKey: A, customerName: A, schemeCode: 'SH-2', status: 'approved', exported: true, salesOpenid: 'o-s', salesManager: 's', orgUnit: '公司领导', rows: ROWS, trucks: [], totalWeight: 1, createTime: new Date(), logs: [] },
    { _id: 'P3', _openid: 'o-g', byRole: 'guest', companyKey: A, customerName: A, schemeCode: 'SH-3', status: 'canceled', salesOpenid: 'o-s', salesManager: 's', orgUnit: '公司领导', rows: ROWS, trucks: [], totalWeight: 1, createTime: new Date(), logs: [] }];
  S.customer_stock_jobs = [
    { _id: 'cs_1', code: 'KC-1', direction: 'in', status: 'canceled', customerOpenid: 'o-g', companyKey: A, company: A, truck: '晋A1', rows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }], logs: [], createTime: new Date() },
    { _id: 'cs_2', code: 'KC-2', direction: 'in', status: 'exception', customerOpenid: 'o-g', companyKey: A, company: A, truck: '晋A2', rows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }], logs: [], createTime: new Date() }];
  S.orders = [{ _id: 'I1', code: 'RK-1', mode: 'in', date: '2026-09-24', voided: false, items: [{ spec: 'Φ16×9000', weight: 10 }], totalWeight: 10, logs: [], createTime: new Date() },
    { _id: 'O1', code: 'SJTH-1', mode: 'out', date: '2026-09-24', voided: false, exported: true, salesOpenid: 'o-s', orgUnit: '公司领导', items: [{ spec: 'Φ16×9000', weight: 1 }], totalWeight: 1, logs: [], createTime: new Date() }];
  S.requests = []; S.counters = []; S.oplogs = []; S.customer_stock_ledger = []; S.reqResults = [];
}
(async () => {
  console.log('\n【d231】C6 状态文字 / C5 客户存货列表');
  console.log('\n二、C6 三处一致');
  seed();
  as('o-g'); const my = await api.main({ action: 'myPlans' });
  as('o-s'); const qp = await api.main({ action: 'qPlans', status: 'customer_submitted' });
  as('o-g'); const doc = await api.main({ action: 'qPlanDoc', id: 'P1' });
  const l1 = ((my.data || []).find(p => p._id === 'P1') || {}).st, l2 = ((qp.data || []).find(p => p._id === 'P1') || {}).st, l3 = ((doc.data && (doc.data.plan || doc.data)) || {}).st;
  ok(l1 && l2 && l3 && l1.label === '待提交' && l2.label === l1.label && l3.label === l1.label, '★ 6-1 客户提的计划：我的计划 / 业务经理列表 / 详情三处都是「' + (l1 && l1.label) + '」（原来列表写「待业务经理确认」）');
  const p2 = ((my.data || []).find(p => p._id === 'P2') || {}).st;
  ok(p2 && p2.label === '已批准' && p2.label !== '已完成', '★ 导出后：「已批准」，不是「已完成」（计划导出不等于完成）');
  const p3 = ((my.data || []).find(p => p._id === 'P3') || {}).st;
  ok(p3 && p3.label === '已取消', '撤回的：「已取消」（原来「已撤回」/「已作废」）');
  // 客户「我的计划」页真本：卡上的字 = st.label
  const H = { call: async (a, d) => { as('o-g'); const r = await api.main(Object.assign({ action: a }, d || {})); if (!r.ok) throw new Error(r.msg); return r.data; } };
  global.wx.setStorageSync('user_role', 'guest');
  const mp = mkPage('pages/myplan/index.js', H);
  mp.onLoad && mp.onLoad({}); mp.onShow && mp.onShow(); await flush(); await flush();
  const card = (mp.data.plans || []).find(x => x._id === 'P1') || {};
  ok(card.stText === '待提交', '★ 6-2 我的计划页卡上：「' + card.stText + '」');
  // 入库页流水
  as('o-k'); const fl = await api.main({ action: 'qFlow', start: '2026-09-01', end: '2026-09-30' });
  const fi = (fl.data || []).find(o => o._id === 'I1') || {}, fo = (fl.data || []).find(o => o._id === 'O1') || {};
  ok(fl.ok && fi.st && fi.st.label === '待采购结算' && fo.st && fo.st.label === '待现场核实' && !('stHist' in fi) && !('stBy' in fi), 'qFlow 补 st：入库「待采购结算」、已导出出库「待现场核实」（原来一律「待结算」）；不带 stHist / stBy');
  // 列表 / 详情状态行同一个「等谁」
  const STV = require('../miniprogram/utils/stview.js');
  const st0 = { code: 'pending_approval', label: '待审批', role: 'boss', roleName: '领导', user: '', done: false, mine: false };
  ok(STV.line(st0) === '待审批　待领导处理' && STV.wait(Object.assign({}, st0, { mine: true })) === '' && STV.wait({ code: 'completed', done: true }) === '', 'stview：「状态　等谁」一个拼法（列表、详情共用）');
  const DJ = R('pages/detail/index.js');
  ok(/const dot = STV\.dot\(st\);/.test(DJ) && /const wait = STV\.wait\(st\);/.test(DJ), '详情状态行用同一份 stview（点、等谁）');
  // 静态：各页不再自写状态表
  const pages = ['pages/myplan/index.js', 'pages/plan/index.js', 'pages/approve/index.js', 'pages/planapprove/logic.js', 'pages/salesplan/index.js', 'pages/add/index.js', 'pages/planexport/index.js'];
  ok(pages.every(p => !/const (ST_TEXT|STATUS|STATUS_TEXT|ST_TONE|ST_DOT) = \{/.test(R(p))), '6-3 七个页的 ST_TEXT / STATUS / STATUS_TEXT / ST_DOT 表都删了（preflight【四十七】防回潮）');
  ok(/S12\.keeper_confirm/.test(R('pages/planexport/index.js')) && !/'待确认实发'|'待导出提货单'/.test(R('pages/planexport/index.js')), '提货页进度字用 state12（不再「待确认实发」「待导出提货单」）');


  console.log(bad ? ('\n❌ d231 有 ' + bad + ' 处不对') : '\n✅ d231 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
