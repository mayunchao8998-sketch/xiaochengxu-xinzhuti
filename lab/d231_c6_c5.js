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
  // 客户存货：canceled / exception 不出英文
  const csp = mkPage('pages/custstock/index.js', H);
  csp.onLoad && csp.onLoad({}); csp.load(); await flush(); await flush();
  const t1 = ((csp.data.jobs || []).find(j => j._id === 'cs_1') || {}).statusText, t2 = ((csp.data.jobs || []).find(j => j._id === 'cs_2') || {}).statusText;
  ok(t1 === '已取消' && t2 === '异常', '★ 客户存货撤单 / 异常：「' + t1 + '」「' + t2 + '」，不出英文 canceled / exception');
  // 入库页流水
  as('o-k'); const fl = await api.main({ action: 'qFlow', start: '2026-09-01', end: '2026-09-30' });
  const fi = (fl.data || []).find(o => o._id === 'I1') || {}, fo = (fl.data || []).find(o => o._id === 'O1') || {};
  ok(fl.ok && fi.st && fi.st.label === '待采购结算' && fo.st && fo.st.label === '待现场核实' && !('stHist' in fi) && !('stBy' in fi), 'qFlow 补 st：入库「待采购结算」、已导出出库「待现场核实」（原来一律「待结算」）；不带 stHist / stBy');
  // 列表 / 详情状态行同一个「等谁」
  const STV = require('../miniprogram/utils/stview.js');
  const st0 = { code: 'pending_approval', label: '待审批', role: 'boss', roleName: '领导', user: '', done: false, mine: false };
  ok(STV.line(st0) === '待审批 · 等 领导' && STV.wait(Object.assign({}, st0, { mine: true })) === '轮到你了' && STV.wait({ code: 'completed', done: true }) === '', 'stview：「状态 · 等谁」一个拼法（列表、详情共用）');
  const DJ = R('pages/detail/index.js');
  ok(/const dot = STV\.dot\(st\);/.test(DJ) && /const wait = STV\.wait\(st\);/.test(DJ), '详情状态行用同一份 stview（点、等谁）');
  // 静态：各页不再自写状态表
  const pages = ['pages/myplan/index.js', 'pages/plan/index.js', 'pages/custstock/index.js', 'pages/approve/index.js', 'pages/planapprove/index.js', 'pages/salesplan/index.js', 'pages/add/index.js', 'pages/planexport/index.js'];
  ok(pages.every(p => !/const (ST_TEXT|STATUS|STATUS_TEXT|ST_TONE|ST_DOT) = \{/.test(R(p))), '6-3 八个页的 ST_TEXT / STATUS / STATUS_TEXT / ST_DOT 表都删了（preflight【四十七】防回潮）');
  ok(/S12\.keeper_confirm/.test(R('pages/planexport/index.js')) && !/'待确认实发'|'待导出提货单'/.test(R('pages/planexport/index.js')), '提货页进度字用 state12（不再「待确认实发」「待导出提货单」）');

  console.log('\n三、C5 客户存货列表：忙态、对勾、当场挪卡');
  {
    const jobs = [
      { _id: 'cs_a', code: 'KC-A', direction: 'in', status: 'pending_approval', acts: ['reviewCustStock'], st: { code: 'pending_approval', label: '待审批', role: 'boss', roleName: '领导', done: false }, rows: [], company: A },
      { _id: 'cs_b', code: 'KC-B', direction: 'in', status: 'pending_approval', acts: ['reviewCustStock'], st: { code: 'pending_approval', label: '待审批', role: 'boss', roleName: '领导', done: false }, rows: [], company: A },
      { _id: 'cs_c', code: 'KC-C', direction: 'in', status: 'completed', acts: [], st: { code: 'completed', label: '已完成', done: true }, rows: [], company: A }];
    const cnt = {}; let rel = null, fail = false, listHold = null;
    const played = [], alerts = [];
    const H = { call: (a, d) => { cnt[a] = (cnt[a] || 0) + 1;
        if (a === 'custStockList') return listHold ? listHold.then(() => ({ jobs: jobs })) : Promise.resolve({ jobs: jobs });
        if (a === 'reviewCustStock') return new Promise((res, rej) => { rel = () => (fail ? rej(new Error('这张已被别人处理')) : res({})); });
        return Promise.resolve({}); },
      alert: (t2, e) => alerts.push(t2 + '：' + ((e && e.message) || e)) };
    global.wx.setStorageSync('user_role', 'boss');
    const pg = mkPage('pages/custstock/index.js', H);
    pg.selectComponent = sel => sel === '#ok' ? { play: m => played.push(m) } : null;
    pg.onLoad({}); pg.load(); await flush();
    ok(pg.data.jobs[0]._id === 'cs_a' && pg.data.doneFrom === 2, '　列表：待办两张在前，已处理从第 3 张起');
    const tap = id => pg.review({ currentTarget: { dataset: { id: id, pass: '1' } } });
    tap('cs_a');
    ok(pg.data.busyId === 'cs_a' && pg.data.busyText === '批准中…', '5-1 点「批准」：当场置灰、「批准中…」');
    tap('cs_a'); tap('cs_a'); await flush();
    ok(cnt.reviewCustStock === 1, '★ 5-2 接口还没回，连点三下：只发 1 次（' + cnt.reviewCustStock + '）');
    let relList; listHold = new Promise(r => { relList = r; });
    rel(); await flush();
    const ids = pg.data.jobs.map(j => j._id).join(',');
    ok(played[0] === '已批准 · 已转到已处理', '★ 5-3 对勾动画 +「已批准 · 已转到已处理」');
    ok(ids === 'cs_b,cs_a,cs_c' && pg.data.doneFrom === 1 && !pg.data.jobs[1].canReview && pg.data.busyId === '', '★ 　这张卡当场挪到「已处理」段首、按钮收起（重取还没回：' + ids + '）');
    ok(pg.data.loading !== true, '　后台重取不闪「加载中」');
    relList(); await flush(); listHold = null;
    // 5-5 失败
    tap('cs_b'); await flush(); fail = true; rel(); await flush();
    ok(pg.data.busyId === '' && pg.data.jobs.some(j => j._id === 'cs_b') && alerts.some(x => /审批失败：这张已被别人处理/.test(x)), '5-5 失败：按钮恢复、卡不挪、弹服务端原话');
    const W = R('pages/custstock/index.wxml'), J = JSON.parse(R('pages/custstock/index.json'));
    ok(/bindtap="exportNotice" disabled="\{\{busyId === item\._id\}\}"/.test(W) && /bindtap="confirm" disabled="\{\{busyId === item\._id\}\}"/.test(W) && /<oksign id="ok" \/>/.test(W) && J.usingComponents.oksign, '5-6 导出、确认同样有忙态；oksign 注册了');
  }

  console.log(bad ? ('\n❌ d231 有 ' + bad + ' 处不对') : '\n✅ d231 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
