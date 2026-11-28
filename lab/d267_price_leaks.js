// d267 · 定价规则摘录查出的三处越权（审核 09-24 派，周报批次涨跌之后修）
// ① actQSettleDoc：业务经理凭结算单号看别人客户的售价 / 报价 / 差额 → 只看自己名下，别人的「无权限或不存在」
// ② actUnsettleSale：分公司领导能撤别单位的销售结算 → 加单位范围；撤销时一并清 saleInvoiceTotal
// ③ ai qDaily：客户读每日提示拿到最新挂牌价绝对值（bands.last）→ 客户那一路只给涨跌额和方向
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ai = load('cloudfunctions/ai/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const E = '建投物贸用户', TJ = '物资贸易总部';
const U = (id, role, x) => Object.assign({ _id: 'u' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const O = (id, x) => Object.assign({ _id: id, code: 'SJTH-202609-0' + id.slice(-2), mode: 'out', voided: false, date: '2026-09-20', createTime: new Date(), logs: [{ act: '销售结算', t: new Date() }],
  items: [{ spec: 'Φ16×9000', weight: 10, salePrice: 3500, saleAmount: 35000, quotePrice: 3450 }], totalSale: 35000, saleQuoteTotal: 34500, saleDiffAmount: 500,
  saleSettleStatus: 'settled', saleSettleNo: 'XS-202609-001', saleSettleDate: '2026-09-21', saleInvoiceStatus: 'done', saleInvoiceNo: 'FP1', saleInvoiceDate: '2026-09-22', saleInvoiceTotal: 35000 }, x || {});

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('sA', 'sales', { orgUnit: E }), U('sB', 'sales', { orgUnit: E }), U('top', 'boss', { orgUnit: '公司领导' }), U('bE', 'boss', { orgUnit: E }), U('bJ', 'boss', { orgUnit: TJ }),
    U('k', 'keeper'), U('g', 'guest', { company: '山西测试甲', companyKey: '山西测试甲' })];
  S.orders = [O('oA01', { salesOpenid: 'o-sA', orgUnit: E, party: '甲客户' }), O('oB02', { salesOpenid: 'o-sB', orgUnit: E, party: '乙客户', saleSettleNo: 'XS-202609-002' }),
    O('oJ03', { salesOpenid: 'o-sJ', orgUnit: TJ, party: '丙客户', saleSettleNo: 'XS-202609-003' })];
  ['requests', 'counters', 'oplogs', 'plans', 'prices', 'reqResults'].forEach(c => { S[c] = []; });
}

(async () => {
  console.log('\n【d267】三处越权');

  console.log('\n① 结算单：业务经理只看自己名下');
  seed();
  as('o-sA'); let r = await api.main({ action: 'qSettleDoc', no: 'XS-202609-001' });
  ok(r.ok && r.data.rows.length === 1 && r.data.sale === 35000, '业务经理 A 看自己的结算单：照常');
  as('o-sA'); const r1 = await api.main({ action: 'qSettleDoc', no: 'XS-202609-002' });
  as('o-sA'); const r2 = await api.main({ action: 'qSettleDoc', no: 'XS-209909-999' });
  ok(!r1.ok && r1.msg === '无权限或不存在' && !/35000|乙客户|3500/.test(JSON.stringify(r1)), '★ 业务经理 A 凭 B 的结算单号：「无权限或不存在」，不带售价 / 客户');
  ok(!r2.ok && r2.msg === r1.msg, '别人的和不存在的同一句');
  as('o-top'); r = await api.main({ action: 'qSettleDoc', no: 'XS-202609-002' });
  ok(r.ok && r.data.rows.length === 1, '公司领导照看');
  as('o-k'); r = await api.main({ action: 'qSettleDoc', no: 'XS-202609-002' });
  ok(r.ok, '库管照旧（不在本次范围）');

  console.log('\n② 撤销销售结算：分公司领导只本单位；清 saleInvoiceTotal');
  seed();
  as('o-bE'); r = await api.main({ action: 'unsettleSale', id: 'oJ03' });
  const J = S.orders.find(o => o._id === 'oJ03');
  ok(!r.ok && r.msg === '无权限或不存在' && J.saleSettleStatus === 'settled' && J.saleInvoiceTotal === 35000, '★ 建投物贸用户单位领导撤本部单：「无权限或不存在」，单子一个字没动');
  as('o-bE'); const rn = await api.main({ action: 'unsettleSale', id: 'NOPE' });
  ok(!rn.ok && rn.msg === r.msg, '分公司领导：别单位的和不存在的同一句');
  as('o-bE'); r = await api.main({ action: 'unsettleSale', id: 'oA01' });
  const A = S.orders.find(o => o._id === 'oA01');
  ok(r.ok && A.saleSettleStatus === 'none' && A.saleInvoiceStatus === 'none' && A.saleInvoiceTotal === 0, '建投物贸用户单位领导撤本单位的：撤了，销项发票连价税合计一起清（saleInvoiceTotal ' + A.saleInvoiceTotal + '）');
  as('o-top'); r = await api.main({ action: 'unsettleSale', id: 'oJ03' });
  ok(r.ok, '公司领导撤任何单位的：照常');
  as('o-sA'); r = await api.main({ action: 'unsettleSale', id: 'oB02' });
  ok(!r.ok, '业务经理撤不了（原来就拦）');

  console.log('\n③ 客户每日提示：只给涨跌，不给绝对价');
  seed();
  ['ailogs', 'aichecks', 'aipredicts', 'aidocs'].forEach(c => { S[c] = []; });
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.aidaily = [{ _id: today(), day: today(), status: 'done', aiOk: true, market: '行情解读', bands: [{ spec: 'Φ14', last: 3217, low: 3190, high: 3240, chg5: 10, trend: 'up' }] }];
  as('o-g'); r = await ai.main({ action: 'qDaily' });
  const b = r.ok && r.data && r.data.bands && r.data.bands[0];
  ok(b && b.chg5 === 10 && b.trend === 'up' && b.last === undefined && !/3217|3190|3240/.test(JSON.stringify(r.data.bands)), '★ 客户：bands 只有涨跌额和方向，没有挂牌价绝对值');
  as('o-top'); r = await ai.main({ action: 'qDaily' });
  ok(r.ok && r.data.bands[0].last === 3217, '领导照旧拿到挂牌价');

  console.log('\n④ 隔离复核返修（§122–§126 审查）');
  seed();
  // 2026-09-27 T4：这里测 65 落地后复用的正式导出排版，去掉写死拒那一行再加载；真文件一律拒见 d421
  const ex = load('cloudfunctions/export/index.js', { drop: [require('./load').FORMAL_OFF] });
  // 1 看板「最近 5 车」：业务经理拿别人的出库单只剩实物；一律不下发 salesOpenid
  S.orders.forEach(o => { o.customer = o.party; o.createTime = new Date(); });
  as('o-sA'); r = await api.main({ action: 'qStock', start: '2026-09-01', end: '2026-09-24' });
  const rec = (r.ok && r.data.recent) || [];
  const oth = rec.filter(o => o._id === 'oB02')[0] || {}, mine = rec.filter(o => o._id === 'oA01')[0] || {};
  ok(r.ok && !rec.some(o => o._id === 'oB02' || o._id === 'oJ03') && rec.some(o => o._id === 'oA01'), '★ 业务经理看板最近 5 车：只留自己名下的出库（别人的整张不给，设计预跑 #208 清单 39）');
  ok(mine.party === '甲客户' && (mine.items || [])[0].saleAmount === 35000, '自己名下的照旧有客户、售价');
  ok(rec.every(o => o.salesOpenid === undefined), '最近 5 车一律不下发 salesOpenid');
  as('o-top'); r = await api.main({ action: 'qStock', start: '2026-09-01', end: '2026-09-24' });
  ok(r.ok && r.data.recent.every(o => o.salesOpenid === undefined) && r.data.recent.some(o => o.party === '乙客户'), '公司领导最近 5 车：客户照看，salesOpenid 也不下发');
  // 2 权限表第二道闸：READS 里 qBatchPnl / qTrace
  const PT = require('../cloudfunctions/api/permtable.js');
  ok(PT.READS.qBatchPnl && PT.READS.qBatchPnl.roles.boss === 'top' && PT.READS.qTrace && PT.READS.qTrace.roles.boss === 'top', '权限表登了 qBatchPnl、qTrace（boss:top、admin:any）');
  as('o-bE'); r = await api.main({ action: 'qTrace', start: '2026-09-01', end: '2026-09-24' });
  ok(!r.ok && r.msg === '无权限或不存在', '分公司领导查全公司工作量：表这道就拦（「无权限或不存在」）');
  // 3 Word：分公司领导只收已知节 key
  S.__uploads = [];
  as('o-bE'); let e = await ex.main({ type: 'report', report: { title: 't', sections: [
    { key: 'sum', h: '一、经营概况', lines: ['概况ZZ1'] }, { key: 'batchpnl', h: '二、批次价格涨跌', lines: ['批次ZZ2'] },
    { h: '三、批次 价格变动', lines: ['无键ZZ3'] }, { key: 'BatchPnl', h: '四、附', lines: ['怪键ZZ4'] }, { key: 'points', h: '五、重点事项与建议', lines: ['要点ZZ5'] }] } });
  const doc = (S.__uploads.pop() || {}).content;
  const txt = doc ? Buffer.from(doc).toString('utf8') : '';
  ok(e.ok && /ZZ1/.test(txt) && /ZZ5/.test(txt) && !/ZZ2|ZZ3|ZZ4/.test(txt), '★ 分公司领导 Word：只留已知节（概况、要点），批次、无键、怪键的节全丢');
  S.__uploads = [];
  // 2026-09-24 D25 ⑥（Codex 第七八轮）：公司领导那一节也不信前端内容——带凭证换成服务端算的，不带整节丢
  as('o-top'); e = await ex.main({ type: 'report', report: { title: 't', sections: [{ key: 'batchpnl', h: '批次价格涨跌', lines: ['批次ZZ2'] }] } });
  const tNo = Buffer.from((S.__uploads.pop() || {}).content || '').toString('utf8');
  as('o-top'); const vq = await api.main({ action: 'qBatchPnl', start: '2026-09-01', end: '2026-09-24' });
  S.__uploads = [];
  as('o-top'); e = await ex.main({ type: 'report', batchVoucher: vq.ok ? vq.data.voucher : '', report: { title: 't', sections: [{ key: 'batchpnl', h: '批次价格涨跌', lines: ['批次ZZ2'] }] } });
  const tV = Buffer.from((S.__uploads.pop() || {}).content || '').toString('utf8');
  ok(e.ok && !/ZZ2/.test(tNo) && !/ZZ2/.test(tV) && (!(vq.data && vq.data.specs && vq.data.specs.length) || /先进先出测算/.test(tV)), '公司领导 Word：批次那一节不收前端写的（不带凭证整节丢；带凭证换成服务端算的）');
  const RJ = require('fs').readFileSync(path.join(__dirname, '..', 'miniprogram/pages/report/index.js'), 'utf8');
  // 18 号定稿已撤掉前端组装九节 Word；不能恢复旧导出来满足旧断言。
  const RW = require('fs').readFileSync(path.join(__dirname, '..', 'miniprogram/pages/report/index.wxml'), 'utf8');
  ok(/call\('qWeeklyReport'/.test(RJ) && !/P\.push\(\{/.test(RJ)
    && !/bindtap=["'](?:exportWord|exportExcel|doc|xlsx)["']/.test(RW),
    '新版周报只取服务端结果，不恢复前端组装报告及正式导出入口');
  // 4 F11 回放：服务端按同一编号回原结果（外层 again 在 call_ 里丢了）→ submitFlow 认 data.orig 弹「已提交上」、补单号
  {
    global.wx = global.wx || {};
    const shown = [];
    const fake = { newReqId: async () => 'r' + '1'.repeat(32), modal: o => shown.push(o.title + ' ' + o.content),
      submit: async (a, d) => ({ ok: true, data: { id: 'X', orig: { no: 'KC-0924-07', stLabel: '待审批', nextRoleName: '领导' } } }) };
    const Mod = require('module'); const orig = Mod._load;
    Mod._load = function (req, parent, isMain) { if (/submitFlow\.js$/.test(parent && parent.filename || '') && /api(\.js)?$/.test(req)) return fake; return orig.apply(this, arguments); };
    delete require.cache[require.resolve('../miniprogram/utils/submitFlow.js')];
    const SF = require('../miniprogram/utils/submitFlow.js');
    Mod._load = orig;
    const d = await SF.submitFlow('reviewCustStock', { id: 'J1', pass: true });
    ok(shown.some(x => /已提交上 提交时：KC-0924-07\u3000待审批\u3000等 领导/.test(x)) && d.code === 'KC-0924-07', '★ 回放没有外层 again：认 data.orig，弹「已提交上」+ 提交时那一行（问113-A 起全角空格分隔，不再用「·」），单号用 orig.no 补');
  }
  // 5 登出、换身份、切预览清提交编号
  const src = f => require('fs').readFileSync(path.join(__dirname, '..', 'miniprogram', f), 'utf8');
  ok(/submitFlow\.js'\)\.clearFlow\(\)/.test(src('utils/user.js')) && /clearFlow\(\)/.test(src('pages/welcome/index.js')) && (src('pages/mine/index.js').match(/clearFlow\(\)/g) || []).length === 2, '登出（user.logout、启动页已退出）、换身份 / 切预览（我的两处）都清提交编号');
  ok(/clearFlow\(\)/.test(src('app.js')) && /function setPreview[\s\S]{0,300}clearFlow\(\)/.test(src('utils/role.js')), 'app.js 身份变了、role.setPreview 切 / 退预览也清（清单 43）');

  console.log('\n⑤ 隔离复核 09-24（qPlanSuggest 按单位、客户认领池按归属）');
  seed();
  S.plans = [
    { _id: 'PS1', schemeCode: 'JH-S1', status: 'customer_submitted', customerName: '本部客户', orgUnit: TJ, salesOpenid: 'o-sJ', _openid: 'o-g', truckNo: '晋J11111', driver: '本部司机', rows: [], createTime: new Date(), logs: [] },
    { _id: 'PS2', schemeCode: 'JH-S2', status: 'customer_submitted', customerName: '物贸用户客户', orgUnit: E, _openid: 'o-g', rows: [], createTime: new Date(), logs: [] },
    { _id: 'PS3', schemeCode: 'JH-S3', status: 'customer_submitted', customerName: '指给A的客户', orgUnit: E, salesOpenid: 'o-sA', _openid: 'o-g', rows: [], createTime: new Date(), logs: [] }];
  S.users.push(U('sJ', 'sales', { orgUnit: TJ }));
  as('o-bE'); r = await api.main({ action: 'qPlanSuggest' });
  ok(r.ok && !/本部客户|本部司机|晋J11111/.test(JSON.stringify(r.data)), '★ 分公司领导 qPlanSuggest：拿不到别单位的客户全称、车辆司机');
  as('o-sB'); r = await api.main({ action: 'qPlans', status: 'customer_submitted' });
  const pool = ((r.ok && (r.data.list || r.data)) || []).map(p => p.schemeCode || p._id);
  ok(r.ok && pool.indexOf('JH-S2') >= 0 && pool.indexOf('JH-S1') < 0 && pool.indexOf('JH-S3') < 0, '★ 业务经理 B 的认领池：只有未指定业务经理的，指定给别人的（含跨单位）不给（现在：' + pool.join('、') + '）');
  as('o-sB'); const c1 = await api.main({ action: 'confirmPlan', planId: 'PS3', rows: [] });
  as('o-sB'); const c2 = await api.main({ action: 'rejectCustomerPlan', planId: 'PS3', note: '不要' });
  ok(!c1.ok && c1.msg === '无权限或不存在' && !c2.ok && c2.msg === '无权限或不存在' && S.plans.find(p => p._id === 'PS3').status === 'customer_submitted', '★ 业务经理 B 确认 / 退回指定给 A 的客户计划：「无权限或不存在」，单子不动');

  // 2026-09-24 隔离审查第二轮：待办「客户提了计划，等你审核」（qTodo / qPageBoot salesTodo）同认领池口径
  as('o-sB'); const tq = await api.main({ action: 'qTodo' });
  as('o-sB'); const tb = await api.main({ action: 'qPageBoot', page: 'add' });
  const tj = JSON.stringify(tq.data || {}), bj = JSON.stringify((tb.data && tb.data.salesTodo) || {});
  ok(tq.ok && !/JH-S3|指给A的客户|JH-S1|本部客户/.test(tj) && /JH-S2|物贸用户客户/.test(tj) && /JH-S2|物贸用户客户/.test(bj) && !/JH-S3|指给A的客户/.test(bj), '★ 业务经理 B 的待办（qTodo、qPageBoot）：只算未指定的，指定给别人的客户全称、计划号不给');
  console.log(bad ? '\n❌ d267 有 ' + bad + ' 处不对' : '\n✅ d267 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
