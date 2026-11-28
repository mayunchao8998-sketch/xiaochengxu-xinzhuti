// d4007b · 问1081-16 撤销：问449（11-02 用户原话「直接放开吧。」）推翻问336／10-30「集采一切资金项拿掉」，集采现为 noMoney:false（不挂 _cs_nomoney_on 垫片）
//   集采领导：本单位计划的利润、净额照常给（qPlanPick 的 totals.profitNetFen 等、qPlans 的 pick.totals）；别家（山晋自营、本部）的计划与数一个都不出现；反例：撤掉账本隔离，别家数就漏出来。
//   d4007 保留「垫片拨回 noMoney:true 则去钱机制仍在」的机制证明，本演练验现行口径。
//   样本：山晋账四批 RK-A001（27 天前 25 吨 3,310）、RK-A004（9 天前 20 吨 3,320）、RK-A002（11 天前 30 吨 3,385）、RK-A003（5 天前 25 吨 3,452）；
//   计划 60 吨报价 3,450、运费 45 元/吨、日息 0.45 元/吨/天。盈利案净 3,916.00、保本案净 2,899.00、先进先出净 2,927.50（手算，与接口约定示例一致）。
// 每项带反证：撤掉对应修法（load 的文字替换）后断言必须变红。只用演示数。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', JC = '集采分公司', BB = '物资贸易总部';
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const TODAY = bj(Date.now()), ago = d => bj(Date.now() - d * 86400e3);
let rq = 0;
const mkCall = api => async (who, a) => { as(who); return api.main(a); };
const IN = (id, code, date, w, pr, x) => Object.assign({ _id: id, code, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] }, x || {});
const U = [
  { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'bt', _openid: 'o-bt', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 'be', _openid: 'o-be', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
  { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 'kk', _openid: 'o-kk', name: '本单位库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 'pu', _openid: 'o-pu', name: '物采', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 's2', _openid: 'o-s2', name: '业务乙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }];
const BATCH = () => [IN('A', 'RK-A001', ago(27), 25, 3310), IN('B', 'RK-A002', ago(11), 30, 3385), IN('C', 'RK-A003', ago(5), 25, 3452), IN('E', 'RK-A004', ago(9), 20, 3320)];
const rowsOf = (w, pr) => [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: w, quotePrice: pr }];
const plan = (id, w, pr, x) => Object.assign({ _id: id, schemeCode: 'FA-' + id, status: 'pending', _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '贸易分公司', customerName: '演练客户', projectName: '项目', address: '山西省运城市', planDate: TODAY,
  delivery: 'ship', freight: 45, payMode: 'credit', rows: rowsOf(w, pr), totalWeight: w, logs: [], createTime: new Date(Date.parse('2026-10-15T01:00:00Z')) }, x || {});
const seed = (orders, plans) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = JSON.parse(JSON.stringify(U)); S.orders = JSON.parse(JSON.stringify(orders)); S.plans = plans || [];
  S.prices = [{ diameter: 20, category: '螺纹钢', date: TODAY, mill: 3553, spread: 103 }]; S.requests = []; S.counters = []; S.oplogs = [];
};
const API = 'cloudfunctions/api/index.js';
const api = load(API), call = mkCall(api);
const codes = p => p.allocs.map(a => a.code + ':' + a.milli).join('|');
const pickOf = async (who, id, ap) => { const r = await (ap || call)(who, { action: 'qPlanPick', planId: id }); return r.ok ? r.data : { err: r.msg, raw: r }; };

const U2 = U.concat([
  { _id: 'jb', _openid: 'o-jb', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: JC },
  { _id: 'bb', _openid: 'o-bb', name: '本部领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: BB }]);
const seed2 = (orders, plans) => { seed(orders, plans); S.users = JSON.parse(JSON.stringify(U2)); };
(async () => {
  console.log('\n【d4007b】问449 口径：集采领导看本单位利润净额、看不到别家');
  const OU = require('../cloudfunctions/api/orgunits.js');
  ok(typeof OU.unitNoMoney === 'undefined' && !Object.keys(OU.UNIT_RULES).some(k => OU.UNIT_RULES[k] && 'noMoney' in OU.UNIT_RULES[k]) && OU.unitRule(JC, 'noMoney') !== true, '前提：集采带钱（问449 放开资金；问1184-03 起按单位去钱的 unitNoMoney／UNIT_RULES.noMoney 整套已删）');
  // 集采账一批 200 吨 30 天前 进价 3,000；本部账一批 200 吨 30 天前 进价 3,100（数不同，才分得出串没串）；山晋自营另一批 3,310
  seed2([IN('J1', 'RK-J001', ago(30), 200, 3000, { stockOwner: JC }), IN('H1', 'RK-H001', ago(30), 200, 3100, { stockOwner: BB }), IN('A', 'RK-A001', ago(30), 200, 3310)],
    [plan('PJ', 60, 3450, { stockOwner: JC }), plan('PH', 60, 3450, { stockOwner: BB }), plan('PS', 60, 3450)]);
  const j = await pickOf('o-jb', 'PJ');
  const net = j.totals && j.totals.profitNetFen;
  // 手算：每吨 3,450 − 3,000 − 45 ＝ 405，减日息 0.45 元/吨/天 × 在库 30 天 ＝ 13.5，得 391.5 元/吨，×60 吨 ＝ 23,490.00 元（2,349,000 分）
  ok(!!j.specs && net === 2349000, '集采领导取本单位计划：利润净额恰 23,490.00 元（实得 ' + net + ' 分；手算每吨 3,450−3,000−45＝405，减息 0.45×30 天＝13.5，得 391.5 元/吨，×60 吨）');
  ok(typeof j.totals.profitNetText === 'string' && j.totals.profitNetText !== '' && j.specs[0].profit.allocs.every(a => a.code === 'RK-J001' && a.unitFen === 300000), '集采领导：净额文字在，逐批只用集采自己的批 RK-J001、进价 3,000.00');
  // 反例：别家的计划（本部、自营）一个数都不出
  for (const [id, nm] of [['PH', '本部'], ['PS', '山晋自营']]) {
    const r = await pickOf('o-jb', id), dump = JSON.stringify(r);
    ok(!r.specs && !!r.err && !/profitNetFen|netFen|unitFen|RK-H001|RK-A001/.test(dump), '反例：集采领导取' + nm + '计划：拒（' + r.err + '），回话里没有任何利润、净额、进价、批号');
  }
  // 集采领导读 qPlans：只有本单位那张，别家的 id 一个都不出现；本单位那张带 pick 净额
  const ql = await call('o-jb', { action: 'qPlans' });
  const dumpL = JSON.stringify(ql), rowsL = (ql.ok && ql.data && (ql.data.list || ql.data.rows || ql.data)) || [];
  const arr = Array.isArray(rowsL) ? rowsL : [];
  ok(ql.ok === true && /PJ/.test(dumpL) && !/"PH"|"PS"|FA-PH|FA-PS/.test(dumpL), '集采领导 qPlans：含本单位 PJ，不含别家 PH／PS（共 ' + arr.length + ' 张）');
  const pj = arr.find(p => p && (p._id === 'PJ'));
  ok(!!pj && !!pj.pick && typeof pj.pick.totals.profitNetFen === 'number', 'qPlans 里本单位计划带 pick.totals.profitNetFen（问449 放开）');
  // 本部领导对称：看本部自己的 3,100 进价，看不到集采的 3,000
  const h = await pickOf('o-bb', 'PH');
  ok(!!h.specs && h.specs[0].profit.allocs.every(a => a.code === 'RK-H001' && a.unitFen === 310000), '对称：本部领导取本部计划，只用本部批 RK-H001、进价 3,100.00');
  const hj = await pickOf('o-bb', 'PJ');
  ok(!hj.specs && !!hj.err && !/RK-J001|profitNetFen/.test(JSON.stringify(hj)), '对称反例：本部领导取集采计划：拒，不出集采的数');
  // 反证：撤掉 pickRoleOk 里「consignUnitOf」那条，集采领导就取不到本单位净额
  const rv = load(API, { replace: [{ from: "return !unitScope(me) || fundSeeOk(me) || !!consignUnitOf(me);", to: "return !unitScope(me) || fundSeeOk(me);" }] });
  const j2 = await pickOf('o-jb', 'PJ', mkCall(rv));
  ok(!j2.specs, '反证：撤掉集采领导的取数资格 → 本单位净额取不到（本演练的「看得到」断言会红）');
  console.log(bad ? '❌ d4007b 有 ' + bad + ' 处不对' : '✅ d4007b 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('EXC', e && e.stack || e); process.exit(2); });
