// 2026-11-08 问770：G01 不再下发保本价、最低能卖到、high（加权均价口径不可显示）；原 2／5／6／7／8／11b 里对这些数的期望改为「必须不存在」，low 判断与规格行售价照旧（判据只严不松）。
// d1860 · 2026-10-15 G01 审批详情「盈亏对照」：qPlanDoc review.g01（派生自 G00 pl4）＋低于保本价只提醒不拦批准
// 样本同 d1831：A 40 吨@1000（30 天）、B 25 吨@900（20 天）、C 60 吨@1010（10 天），预订口径（无同单号），整规格保本价 993.08（手算：均价 123100/125＝984.8，资金 0.45×18.4＝8.28）。
//   P1 待审 50 吨 @910（我方送货、运费 12 元/吨）：取 A40＋B10，采购 40000+9000＝49000，销售 45500，毛利 −3500，资金 0.45×(40×30+10×20)＝630，扣后 −4130；
//   最低能卖到 ＝ 993.08＋12 ＝ 1005.08；910 < 993.08 → low。
//   P1 改 @1100：销售 55000，毛利 +6000，扣后 5370；1100 ≥ 1005.08 → high，无 low。@1000：介于两线之间，既不 low 也不 high。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', E = '电商分公司';
const api = load('cloudfunctions/api/index.js');
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const TODAY = bj(Date.now());
const ago = d => bj(Date.now() - d * 86400e3);
const IN = (id, code, date, w, pr, x, spec) => Object.assign({ _id: id, code, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [Object.assign({ spec: spec || SPEC, weight: w, settled: true }, pr ? { costPrice: pr } : {})] }, x || {});
const BASE = () => [IN('A', 'A', ago(30), 40, 1000), IN('B', 'B', ago(20), 25, 900), IN('C', 'C', ago(10), 60, 1010)];
const DUP = () => IN('D', 'A', ago(9), 1, 500, null, 'Φ16×9000');   // 同单号 → 逐单口径
const near = (a, b) => Math.abs(a - b) < 1e-6;
const seedUsers = () => [
  { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'be', _openid: 'o-be', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 'se', _openid: 'o-se', name: '电商业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E },
  { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }];
const plan = (id, status, w, pr, t, x) => {
  const rows = [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: w, quotePrice: pr }];
  return Object.assign({ _id: id, schemeCode: 'FA-' + id, status, _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '物资贸易总部',
    customerName: '演练客户', projectName: '项目', address: '山西省运城市', planDate: TODAY, delivery: 'self', payMode: 'credit',
    rows, trucks: [{ truckNo: '晋A12345', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows }], totalWeight: w, logs: [],
    createTime: t === undefined ? new Date(Date.parse('2026-10-15T01:00:00Z') + 0) : t }, x || {});
};
const T = m => new Date(Date.parse('2026-10-15T01:00:00Z') + m * 60000);
const seed = (orders, plans, prices) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = seedUsers(); S.orders = JSON.parse(JSON.stringify(orders)); S.plans = plans; S.prices = prices || []; S.requests = []; S.counters = []; S.oplogs = [];
};
const doc = async (who, id) => { as(who); const r = await api.main({ action: 'qPlanDoc', id }); return r.ok ? r.data.plan : { err: r.msg }; };
const pl4 = d => (d.review || {}).pl4 || null;
const fen = x => x && [x.fifoGrossFen, x.fundingFen, x.afterFundFen].join();
const mkPlans = () => [plan('L', 'locked', 10, 950, T(5)), plan('P1', 'pending', 50, 910, T(10)), plan('P2', 'pending', 50, 920, T(20))];


const P1 = (pr, x) => plan('P1', 'pending', 50, pr, T(10), Object.assign({ delivery: 'ship', freight: 12 }, x || {}));
const g = d => (d.review || {}).g01 || null;
(async () => {
  console.log('\n【d1860】G01 review.g01（手算）');
  seed(BASE(), [P1(910)]);
  const d1 = await doc('o-b', 'P1'), a = pl4(d1), x = g(d1);
  ok(a && a.status === 'ok' && fen(a) === '-350000,63000,-413000', '1 四数：毛利 −3500、资金 630、扣后 −4130（分：' + (a && fen(a)) + '）');
  ok(x && x.ok === true && x.beOk === true && x.beText === undefined && x.freight === 12 && x.freightText === '12' && x.minText === undefined && x.min === undefined, '2 问770：不下发保本价、最低能卖到，运费 12 照出（' + (x && [x.beText, x.freightText, x.minText]) + '）');
  ok(x && x.low === true && x.specs.length === 1 && x.specs[0].spec === 'Φ20×12米' && x.specs[0].saleText === '910' && x.specs[0].low === true && x.specs[0].high === undefined, '3 售价偏低：low=true，规格行销售 910 标低（' + (x && JSON.stringify(x.specs)) + '）');
  // 4 低于保本价仍能批准（不拦）
  // G08 起：不带确认被服务端拦下（needLossConfirm），带上所见账面盈亏（知道亏，照出）才批过；G01 本身仍只提示
  as('o-b'); const ap0 = await api.main({ action: 'reviewPlan', id: 'P1', pass: true });
  ok(ap0.ok === false && ap0.needLossConfirm === true && S.plans.find(p => p._id === 'P1').status === 'pending', '4a 低于保本价：不带确认被拦（G08）');
  const ap = await api.main({ action: 'reviewPlan', id: 'P1', pass: true, confirmLossFen: ap0.loss.bookFen });
  ok(ap.ok === true && S.plans.find(p => p._id === 'P1').status === 'approved', '4 带「知道亏，照出」后能批准：' + JSON.stringify(ap).slice(0, 80));
  // 5 高价
  seed(BASE(), [P1(1100)]);
  const d2 = await doc('o-b', 'P1'), a2 = pl4(d2), x2 = g(d2);
  ok(a2 && fen(a2) === '600000,63000,537000' && x2.low === false && x2.specs[0].high === undefined && x2.specs[0].low === false, '5 售价 1100：毛利 +6000、扣后 5370，不提醒、不再标高（' + (a2 && fen(a2)) + '）');
  // 6 两线之间
  seed(BASE(), [P1(1000)]);
  const x3 = g(await doc('o-b', 'P1'));
  ok(x3.low === false && x3.specs[0].low === false && x3.specs[0].high === undefined, '6 售价 1000：不红也不绿（high 已不存在）');
  // 7 自提：无运费，最低能卖到 ＝ 保本价
  seed(BASE(), [P1(910, { delivery: 'self', freight: 0 })]);
  const x4 = g(await doc('o-b', 'P1'));
  ok(x4.freight === 0 && x4.freightText === '' && x4.minText === undefined, '7 自提：没有运费行，也没有最低能卖到（' + [x4.freightText, x4.minText] + '）');
  // 8 不可算：超卖
  seed(BASE(), [plan('X', 'pending', 130, 910, T(1))]);
  const dx = await doc('o-b', 'X'), px = pl4(dx), gx = g(dx);
  ok(px.status === 'unavailable' && px.fifoGrossFen === null && px.afterFundFen === null && gx.ok === false && gx.beOk === false && gx.low === false && gx.specs.length === 0 && gx.minText === undefined && gx.beText === undefined, '8 超卖：pl4 与 g01 整块不可算，g01 里没有保本价、最低价、规格行（半截数也没有）');
  ok(!/"?(min|even|avg)"?:\s*\d/.test(JSON.stringify(gx).replace(/"min":null/, '')) || gx.min === undefined, '8b g01 不可算时没有 min 数');
  // 9 寄存货计划
  seed(BASE().concat([IN('K', 'K', ago(35), 500, 800, { stockOwner: '华东分公司' })]), [plan('C1', 'pending', 80, 900, T(1), { stockOwner: '华东分公司' })]);
  const dc = await doc('o-b', 'C1');
  ok(pl4(dc).status === 'unavailable' && g(dc).ok === false && g(dc).specs.length === 0, '9 寄存货计划：暂不可算，不给数');
  // 10 保本价不完整（有无价层）：四数能算出来也不给保本价、不提醒
  seed([IN('U', 'U', ago(40), 10, 0)].concat(BASE().map(o => Object.assign({}, o, { date: ago(5) }))), [P1(910)]);
  const dU = await doc('o-b', 'P1'), gU = g(dU);
  ok(gU && (gU.ok === false || (gU.beOk === false && gU.low === false && gU.minText === '' && gU.beText === '')), '10 含无价层：要么整块不可算，要么保本价「暂不可算」且不提醒（g01=' + JSON.stringify(gU && { ok: gU.ok, beOk: gU.beOk, low: gU.low }) + '）');
  // 11 分公司领导：库龄档，不带精确库龄；资金按档中点；保本价按档（993.35）
  seed(BASE(), [P1(910, { orgUnit: E, salesOpenid: 'o-se', salesManager: '电商业务' })]);
  const db = await doc('o-be', 'P1'), pb = pl4(db), gb = g(db);
  ok(pb && pb.status === 'ok' && pb.fifoGrossFen === -350000 && pb.fundingFen === 42750 && pb.afterFundFen === -392750, '11 分公司领导：毛利 −3500、资金按档中点 0.45×50×19＝427.5、扣后 −3927.5（' + (pb && fen(pb)) + '）');
  ok(gb && gb.unit === true && gb.bands.join() === '8～30' && gb.beText === undefined && gb.low === true, '11b 分公司领导：unit=true、库龄档「8～30」、不下发保本价（' + (gb && [gb.unit, gb.bands, gb.beText]) + '）');
  const js = JSON.stringify(db.review);
  ok(!/ageDays|"layers"|"leftFen"|"dayNo"/.test(js), '11c 分公司领导的 review 里没有精确库龄、层、入库日');
  // 12 越权：业务经理、库管、客户的详情里没有 review（也就没有 g01）
  seed(BASE(), [P1(910)]);
  for (const [w, nm] of [['o-s', '业务经理'], ['o-k', '库管'], ['o-g', '客户']]) {
    const d = await doc(w, 'P1');
    ok(d.err ? true : (d.review === undefined && !/g01|pl4|breakeven|even|fifoGross/.test(JSON.stringify(d))), '12 越权：' + nm + ' 的详情里没有 g01 / pl4 / 保本价' + (d.err ? '（' + d.err + '）' : ''));
  }
  console.log(bad ? '\n❌ d1860 有 ' + bad + ' 处不对' : '\n✅ d1860 全部 ' + n + ' 条通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
