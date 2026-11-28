// d409 · 2026-09-27 代码：第 71 条第三次提交——导出 + AI（规格-71 §2，审核 5cj / 5fv ④）
// 发号查重、提货申请单序号、单据读、历史司机读失败不当「不撞 / 空 / 不存在」；AI 配置读失败按「AI 暂不可用」（不按默认开），
// 用量读失败拒这次提问、改配置先读失败拒改、查询读失败答「现在查不到」不答「没有」
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const exp = load('cloudfunctions/export/index.js');
const ai = load('cloudfunctions/ai/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const DOWN = '暂时办不了，请稍后再试', XDOWN = '暂时出不了，请稍后再试', AIQ = '现在查不到，请稍后再问。';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const A = '山西测试甲钢铁有限公司', SP = 'Φ12×9000';
const say = r => (r && (r.ok ? 'ok' : r.msg)) || '无回话';
stub.uploadFile = async (o) => ({ fileID: 'cloud://lab/' + o.cloudPath });
function base() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwNth = null; S.__throwOn = null; S.__newGate = 'on';
  S.users = [U('a', 'admin'), U('b', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('s', 'sales'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'prices', 'millstock', 'exports', 'customer_stock_jobs', 'customer_stock_ledger', 'bizIntents',
    'ailogs', 'aichecks', 'aipredicts', 'aidocs', 'aidaily', 'binder_marks'].forEach(c => { S[c] = []; });
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
}
(async () => {
  console.log('\n【d409】71 第三次提交：导出 · AI');

  console.log('\n发号 / 导出');
  // ★ 计划号发号后查重读失败：不当不撞，这张计划不建
  base();
  S.__throwNth = { col: 'plans', when: w => !!w && typeof w.schemeCode === 'string' };
  let r = await api.main((as('o-s'), { action: 'submitPlan', mode: 'direct', customerName: A, salesManager: '人s', projectName: '项目', address: '山西省运城市', planDate: '2026-09-27',
    rows: [{ cat: '螺纹钢', spec: SP, pieces: 2, weight: 5.194, quotePrice: 3300 }] }));
  ok(!r.ok && !S.plans.length, '★ 71c-1 计划号发号后查重读失败：不建这张计划（原来当不撞，可能发重号）（' + say(r) + '）');
  // ★ 客户提计划带打码电话：本公司历史司机读失败 → 系统忙，不说「要填完整」
  base();
  S.plans.push({ _id: 'PH', schemeCode: 'JH-H', status: 'approved', companyKey: A, _openid: 'o-g', customerName: A, createTime: new Date('2026-09-01'),
    trucks: [{ truckNo: '晋测A0009', driver: '老王', driverPhone: '13800001234', rows: [] }], rows: [], totalWeight: 1 });
  S.__throwNth = { col: 'plans', when: w => !!w && w.companyKey === A && Object.keys(w).length === 1 };
  as('o-g'); r = await api.main({ action: 'submitPlan', mode: 'direct', customerName: A, projectName: '项目', address: '山西省运城市', planDate: '2026-09-27',
    trucks: [{ truckNo: '晋测A0009', driver: '老王', driverPhone: '138****1234', rows: [{ cat: '螺纹钢', spec: SP, pieces: 2, weight: 5.194, quotePrice: 3300 }] }] });
  ok(!r.ok && r.msg === DOWN && S.plans.length === 1, '★ 71c-2 带打码电话提计划：历史司机读失败回系统忙（原来当空，说「司机电话要填完整」）（' + say(r) + '）');
  // ★ 提货申请单序号：同月出库单读失败 → 暂时出不了（不按空算序号）
  base();
  S.orders.push({ _id: 'O1', code: 'SJTH-202609-001', mode: 'out', date: '2026-09-10', voided: false, party: A, truck: '晋测A0001', items: [{ spec: SP, weight: 10, pieces: 4, salePrice: 3300 }], logs: [] });
  S.__throwNth = { col: 'orders', when: w => !!w && w.mode === 'out' && w.date !== undefined };
  as('o-k'); r = await exp.main({ type: 'outbill', orderId: 'O1' });
  ok(!r.ok && r.msg === XDOWN, '★ 71c-3 导提货申请单：同月出库单读失败回「暂时出不了」，不算错序号（' + say(r) + '）');
  base(); S.orders.push({ _id: 'O1', code: 'SJTH-202609-001', mode: 'out', date: '2026-09-10', voided: false, party: A, truck: '晋测A0001', items: [{ spec: SP, weight: 10, pieces: 4, salePrice: 3300 }], logs: [] });
  as('o-k'); r = await exp.main({ type: 'outbill', orderId: 'O1' });
  ok(r.ok, '71c-3b 对照：读得到照常导（' + say(r) + '）');
  // 5cj：导出按单号读单失败不说「单据不存在」
  base(); S.orders.push({ _id: 'O1', code: 'SJTH-202609-001', mode: 'out', date: '2026-09-10', voided: false, party: A, truck: '晋测A0001', items: [], logs: [] });
  S.__throwNth = { col: 'orders', doc: true, when: w => w._id === 'O1' };
  as('o-k'); r = await exp.main({ type: 'outbill', orderId: 'O1' });
  ok(!r.ok && r.msg === XDOWN, '71c-4（5cj）导出读单失败：回「暂时出不了」，不说单据不存在（' + say(r) + '）');

  console.log('\n运维整张撤回（审核 5fz 阻塞：actReqVerifyWithdraw 比照 actReqVerifyDecide）');
  const K = 'r' + require('crypto').createHash('md5').update('71c-wd').digest('hex');
  const wd = () => { base(); S.reqVerify = [{ _id: 'rv_' + K, status: 'open', action: 'submitCustStock', rootReqId: K, openid: 'o-g', at: new Date() }];
    S.reqResults.push({ _id: K, openid: 'o-g', action: 'submitCustStock', code: 'verify', at: new Date(), atMs: Date.now(), dv: 2 }); S.custApplies = []; };
  for (const [tag, th] of [['件', { col: 'reqVerify', when: w => !!w && w._id === 'rv_' + K }], ['原请求', { col: 'reqResults', when: w => !!w && w._id === K && Object.keys(w).length === 1 }]]) {
    wd(); S.__throwNth = th;
    as('o-a'); r = await api.main({ action: 'reqVerifyWithdraw', caseId: 'rv_' + K, why: '演练撤回' });
    ok(!r.ok && r.msg === DOWN && S.reqVerify[0].status === 'open' && S.reqResults.find(x => x._id === K).code === 'verify', '★ 71c-wd ' + tag + '读失败：回系统忙、不撤回、件照开着（原来说「不存在 / 刚处理过」）（' + say(r) + '）');
  }

  console.log('\nAI');
  // ★ AI 配置读失败：按「AI 暂不可用」，不按默认开
  base(); S.__throwOn = { aiconfig: 'database request timeout' };
  as('o-s'); r = await ai.main({ action: 'assistant', q: '今天有哪些计划' });
  S.__throwOn = null;
  ok(!r.ok && /AI 暂不可用/.test(r.msg || ''), '★ 71c-5 AI 配置读失败：回「AI 暂不可用」，不按默认开（运维关了 AI、读失败又打开的口子）（' + say(r) + '）');
  // ★ 运维改 AI 配置：先读现配置失败 → 拒改，别的配置不被清掉
  base(); S.aiconfig = [{ _id: 'CONFIG', enabled: false, guestEnabled: false, dailyLimit: 77 }];
  S.__throwNth = { col: 'aiconfig', doc: true, skip: 1, when: w => w._id === 'CONFIG' };   // 第 1 下是入口读配置（aiCfg），坏第 2 下＝改配置先读现配置
  as('o-a'); r = await ai.main({ action: 'setAiConfig', guestEnabled: true });
  ok(!r.ok && S.aiconfig[0].enabled === false && S.aiconfig[0].dailyLimit === 77, '★ 71c-6 改 AI 配置先读失败：拒改，别的配置不被清掉（' + say(r) + '）');
  // ★ 用量读失败：拒这次提问，不当 0 放过额度闸
  base();
  S.__throwNth = { col: 'ailogs', when: w => !!w && w.day !== undefined };
  as('o-s'); r = await ai.main({ action: 'assistant', q: '今天有哪些计划' });
  ok(!r.ok && r.msg === AIQ, '★ 71c-7 AI 用量读失败：拒这次提问（原来当 0，额度闸失效）（' + say(r) + '）');
  // ★ 查询读失败：答「现在查不到」，不答「没有记录」
  base();
  S.orders.push({ _id: 'oM', code: 'SJTH-M1', mode: 'out', date: '2026-09-10', voided: false, party: A, salesOpenid: 'o-s', items: [], logs: [] });
  S.__throwNth = { col: 'aichecks', when: w => !!w && w.type === 'plate' };
  as('o-s'); r = await ai.main({ action: 'qChecks', orderIds: ['oM'] });
  ok(!r.ok && r.msg === AIQ, '★ 71c-8 AI 核对记录读失败：答「现在查不到」，不答「没有记录」（' + say(r) + '）');

  console.log(bad ? '❌ d409 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d409 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
