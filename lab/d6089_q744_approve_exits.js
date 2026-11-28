// -*- coding: utf-8 -*-
// d6089（问744 补完）：杨晓锋看集采一切、不批集采——把"批"这一侧在各出口逐个钉死（夹具同 d6087，真实用户档 boss＋贸易分公司＋bookAll＋planUnits）。
//   ① 首页气泡「今天有 N 张计划等你批」的数不含集采；提醒 G20 询价笔数不含集采（集采规格不出现）
//   ② 审批风险提示 approveRisk／qRisk：杨晓锋对集采计划一律「无权限或不存在」，本部、自营照给；公司领导对集采照给（对照）
//   ③ 没有"去审批"出口：AI 侧答话和提醒里无审批动作字段（审批动作只在 api 的 qTodo／审批页，api 不在本演练范围）；集采提醒不含「待审批」项
//   ④ aitrade order_scan.consignPending：杨晓锋只收本部，不收集采；公司领导两家都收；planSeeOwn 同
//   ⑤ 问744 存疑2 前提：_lv 只在资格门之后挂；没过门的业务经理问集采走真入口拿不到集采；没带 bookAll 的领导即使带 _lv 点名别家账，scopedPlans 仍为空
//   反证：各出口的筛选撤掉（集采混进去）→ 必须变红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6089_q744_approve_exits.js
'use strict';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const ROOTP = path.join(__dirname, '..');
const ai = load('cloudfunctions/ai/index.js', process.env.D6089_IDX ? { replace: [].concat(JSON.parse(process.env.D6089_IDX)) } : undefined);
const llm = require(path.join(ROOTP, 'cloudfunctions/ai/llm.js'));
const data = require(path.join(ROOTP, 'cloudfunctions/ai/data.js'));
const CG = require(path.join(ROOTP, 'cloudfunctions/ai/consign.js'));
const LV = require(path.join(ROOTP, 'cloudfunctions/ai/ledgerview.js'));
const core = require(path.join(ROOTP, 'cloudfunctions/ai/core.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', BU = '物资贸易总部', MY = '贸易分公司', TOP = '公司领导';
const A = 'Φ16×12000', B = 'Φ20×12000';
const TODAY = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const D = n => core.ymdAdd(TODAY, n);
const dump = o => JSON.stringify(o);
let modelCalls = 0, modelSays = '好的。';
llm._setModel(async p => { modelCalls++; const msg = { role: 'assistant', content: modelSays }; return { text: modelSays, messages: p.messages.concat([msg]), usage: { total_tokens: 40 } }; });
const U = (id, role, unit, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '测' + id, role, orgUnit: unit, status: 'active', phoneVerified: true, company: '山晋国贸' }, extra || {});
const JB = U('jb', 'boss', JC), JS = U('js', 'sales', JC), BB = U('bb', 'boss', BU), TB = U('top', 'boss', TOP), AD = U('ad', 'admin', TOP);
const YX = U('yxf', 'boss', MY, { name: '杨晓锋', bookAll: true, planUnits: ['贸易分公司', '物资贸易总部'] }), MB = U('mb', 'boss', MY, { name: '贸易领导' }), MS = U('ms', 'sales', MY);
const pr = { price: 3100, amount: 155000, costPrice: 3100, costAmount: 155000, salePrice: 3900, saleAmount: 39000 };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = [];
  S.users = [JB, JS, BB, TB, AD, YX, MS, MB];
  S.orders = [
    { _id: 'z-in', code: 'RK-Z', mode: 'in', date: D(-10), items: [{ spec: A, weight: 100, costPrice: 3000 }] },
    { _id: 'z-out', code: 'CK-Z', mode: 'out', date: D(-2), orgUnit: TOP, items: [{ spec: A, weight: 42, salePrice: 4000 }] },
    { _id: 'j-in1', code: 'RK-J1', mode: 'in', date: D(-70), stockOwner: JC, orgUnit: JC, items: [Object.assign({ spec: A, weight: 30 }, pr)] },
    { _id: 'j-in2', code: 'RK-J2', mode: 'in', date: D(-5), stockOwner: JC, orgUnit: JC, items: [Object.assign({ spec: A, weight: 40 }, pr)] },
    { _id: 'j-in3', code: 'RK-J3', mode: 'in', date: D(-20), stockOwner: JC, orgUnit: JC, items: [Object.assign({ spec: B, weight: 12 }, pr)] },
    { _id: 'j-out', code: 'CK-J', mode: 'out', wxStatus: 'done', wbConfirmed: true, date: D(0), stockOwner: JC, orgUnit: JC, salesOpenid: 'o-js', items: [Object.assign({ spec: A, weight: 20 }, pr)] },
    { _id: 'b-in', code: 'RK-B', mode: 'in', date: D(-3), stockOwner: BU, orgUnit: BU, items: [{ spec: A, weight: 20, costPrice: 2800 }] }
  ];
  S.plans = [
    { _id: 'p-j1', code: 'JH-J1', status: 'pending', stockOwner: JC, salesOpenid: 'o-js', _openid: 'o-js', unitPrice: 3100, rows: [{ spec: B, weight: 15, price: 3900 }], createdAt: new Date(), date: TODAY },
    { _id: 'p-j2', code: 'JH-J2', status: 'locked', stockOwner: JC, salesOpenid: 'o-js', _openid: 'o-js', rows: [{ spec: A, weight: 6 }], createdAt: new Date(), date: TODAY },
    { _id: 'p-z', code: 'JH-Z', status: 'pending', salesOpenid: 'o-yxf', rows: [{ spec: A, weight: 33 }], createdAt: new Date(), date: TODAY },
    { _id: 'p-b', code: 'JH-B', status: 'pending', stockOwner: BU, salesOpenid: 'o-yxf', rows: [{ spec: A, weight: 2 }], createdAt: new Date(), date: TODAY }
  ];
  S.prices = []; S.counters = []; S.ailogs = []; S.oplogs = []; S.aidaily = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true, highUsers: [] }];
  S.ai_trade_config = [{ _id: 'CONFIG', responsibility: { companyDeciders: [] } }];
}
const call = async (who, ev) => { as(who._openid); return ai.main(ev); };
const ask = (who, q, history) => call(who, Object.assign({ action: 'assistant', question: q }, history ? { history } : {}));
const MONEY = /3100|155000|3900|39000|3000|4000|2800|金额|单价|成本|毛利|货值|元/;
const cellsOf = d => ((d.data && d.data.cells) || []).reduce((m, x) => (m[x.k] = x.v, m), {});
const MIXD = ['自营', '本部', '集采'];
const ONE = '寄存货只记吨数，不算钱。';

const OS = require(path.join(ROOTP, 'cloudfunctions/aitrade/order_scan.js'));
const T2 = require(path.join(ROOTP, 'cloudfunctions/ai/tools2.js')), RC = require(path.join(ROOTP, 'cloudfunctions/ai/consignrep.js'));
const NOPE = '无权限或不存在。';
const WITH_LV = (m, lv) => Object.assign({}, m, { _lv: lv });
async function runAll() {
  const res = {}, k = (n, c, m) => { res[n] = { c, m }; };
  seed();
  S.aichecks = [{ _id: 'c1', type: 'risk', planId: 'p-j1', hits: [{ rule: 'short_stock', text: 'Φ20×12000 计划 15 吨，在库只有 12 吨' }], text: '集采风险' }, { _id: 'c2', type: 'risk', planId: 'p-b', hits: [{ rule: 'short_stock', text: '本部风险' }], text: '本部风险' }, { _id: 'c3', type: 'risk', planId: 'p-z', hits: [{ rule: 'short_stock', text: '自营风险' }], text: '自营风险' }];
  // ① 气泡、提醒
  { // 问1004-80：气泡动作 bubbles 已不存在，待批数改读现在在用的 approvals 待办答话（同一口径：自营账 1 张，集采 JH-J1、本部 JH-B 不混入）
    const env1 = m => ({ plans: () => data.scopedPlans(m), orders: () => data.scopedOrders(m) });
    const ap1 = async m => (await T2.ANSWER.approvals(m, {}, TODAY, env1(m))).data.items.filter(x => x.k === '待审批计划')[0] || { n: -1, codes: [] };
    const ay = await ap1(YX), at = await ap1(TB);
    k('气泡.待批数', ay.n === 1 && ay.codes.join() === 'JH-Z' && at.n === 1 && at.codes.join() === 'JH-Z', '杨晓锋待办「待审批计划」1 张且只含自营 JH-Z（集采 JH-J1、本部 JH-B 不混入）；公司领导同口径（实 ' + dump(ay) + '／' + dump(at) + '）');
    const ry = dump(await call(YX, { action: 'qRemind' })), rt = dump(await call(TB, { action: 'qRemind' }));
    k('提醒.询价不含集采', /"v":"1"/.test(ry) && /询价（笔）/.test(ry) && !/Φ20×12000/.test(ry) && !/Φ20×12000/.test(rt), '杨晓锋提醒「询价（笔）1」，集采规格 Φ20 不出现；公司领导同口径（实 ' + (ry.match(/询价（笔）","v":"\d+/) || [''])[0] + '）'); }
  // ② 审批风险提示（批的一侧）
  { const rj = await call(YX, { action: 'approveRisk', planId: 'p-j1' }), rb = await call(YX, { action: 'approveRisk', planId: 'p-b' }), rz = await call(YX, { action: 'approveRisk', planId: 'p-z' }), tj = await call(TB, { action: 'approveRisk', planId: 'p-j1' });
    k('风险.批准提示', rj.ok === false && rj.msg === NOPE && rb.ok === true && rz.ok === true && tj.ok === true, '杨晓锋对集采计划 approveRisk＝「无权限或不存在」；本部、自营照给；公司领导对集采照给（对照）');
    const qy = await call(YX, { action: 'qRisk', planIds: ['p-j1', 'p-b', 'p-z'] }), qt = await call(TB, { action: 'qRisk', planIds: ['p-j1', 'p-b', 'p-z'] });
    const idsOf = r => ((r && r.data) || []).map(x => x.planId).filter((x, i, a) => a.indexOf(x) === i).sort().join(',');
    k('风险.qRisk', idsOf(qy) === 'p-b,p-z' && idsOf(qt) === 'p-b,p-j1,p-z', '杨晓锋 qRisk 只回本部、自营（不含集采）；公司领导三张都回（实 ' + idsOf(qy) + '／' + idsOf(qt) + '）');
    const wy = await ask(YX, '集采的周报'), cy = cellsOf(wy.data || {});
    k('风险.看照旧', wy.ok && cy['待审批（吨）'] === '15.000', '看的一侧照旧：杨晓锋问集采周报仍见待审批 15.000 吨（问744 看集采一切）'); }
  // ③ 没有"去审批"出口
  { const YL = WITH_LV(YX, JC);
    const envOf = m => ({ plans: () => data.scopedPlans(m), orders: () => data.scopedOrders(m) });
    const apY = dump(await T2.ANSWER.approvals(YL, {}, TODAY, envOf(YL))), rY = RC.remind(YL, await data.ledgerOrders(YL, true), await data.scopedPlans(YL, true), TODAY);
    const w = dump(await ask(YX, '集采的周报')), BTN = /planapprove|去审批|去批准|批准|驳回|approveRisk/;
    k('出口.无审批动作', !/JH-J1/.test(apY) && !BTN.test(apY) && !BTN.test(w) && !BTN.test(dump(rY.items)) && !(rY.items || []).some(x => /审批/.test(dump(x))), '杨晓锋点名集采：待办答话不含集采单号 JH-J1，待办答话、周报、提醒里都没有审批动作字段（去审批／批准／驳回／planapprove），提醒不含「待审批」项'); }
  // ④ aitrade
  { const plans = S.plans, cp = m => OS.consignPending(plans, Object.assign({ status: 'active' }, m)).map(r => r.unit).join(',');
    k('aitrade.待批计数', cp(YX) === BU && cp(TB) === [JC, BU].sort().join(',') && cp(MB) === '', '杨晓锋 aitrade 待批计数只收本部、不收集采；公司领导两家都收；没带 planUnits 的贸易分公司领导 0（实 ' + cp(YX) + '／' + cp(TB) + '／' + cp(MB) + '）');
    const own = (m, id) => OS._planSeeOwn(m, plans.find(p => p._id === id));
    k('aitrade.计划可见', !own(YX, 'p-j1') && own(YX, 'p-b') && own(YX, 'p-z') && own(TB, 'p-j1'), '杨晓锋 planSeeOwn：集采计划否，本部、自营是；公司领导集采是'); }
  // ⑤ 问744 存疑2：_lv 的前提
  { const ids = async m => (await data.scopedPlans(m)).map(x => x._id).join(',');
    k('lv.无bookAll领导', (await ids(WITH_LV(MB, JC))) === '' && (await ids(WITH_LV(BB, JC))) === '' && (await ids(WITH_LV(JB, BU))) === '', '没带 bookAll 的领导（贸易分公司、本部、集采）带 _lv 点名别家账，scopedPlans 为空');
    k('lv.本单位', (await ids(WITH_LV(JB, JC))) === 'p-j1,p-j2' && (await ids(WITH_LV(BB, BU))) === 'p-b', '领导带 _lv 点本单位账，只回本单位计划');
    const w = await ask(MS, '集采的周报'), j = dump(w);
    k('lv.资格门', !/15\.000|JH-J1|62\.000/.test(j), '没过资格门的贸易业务经理走真入口问集采周报，拿不到集采计划和吨数（_lv 只在资格门之后挂）');
    // 问1025 后：贸易分公司的业务经理挂 _lv 只回本人名下（salesOwnOnly）→ 种子里无本人名下计划＝空；非贸易单位（集采）的业务经理挂 _lv 仍回整本单位账——前提两头都钉
    k('lv.前提钉', (await ids(WITH_LV(MS, JC))) === '' && (await ids(WITH_LV(JS, JC))) === 'p-j1,p-j2', '前提钉死：scopedPlans 对带 _lv 的集采业务经理回整本单位账、对贸易业务经理只回本人名下（问1025）——所以 _lv 绝不能在资格门之前挂（index.js、assistant.js 两处）；以后有人动这一行，这条先红'); }
  return res;
}
(async () => {
  if (process.env.D6089_CHILD) { const b = await runAll(); Object.keys(b).forEach(x => ok(b[x].c, x)); process.exitCode = bad ? 1 : 0; return; }
  console.log('\n【d6089】问744 杨晓锋批的一侧各出口：不含集采');
  const base = await runAll();
  Object.keys(base).forEach(x => ok(base[x].c, x + '：' + base[x].m));
  const { execFileSync } = require('child_process');
  const CF = 'cloudfunctions/ai/', DA = [CF + 'data.js', "rows = rows.filter(p => extHostOf(p) === null && ((allUnits === true && me.role === 'admin') || !require('./orgunits.js').isConsignUnit(p && p.stockOwner)));", 'rows = rows.filter(p => extHostOf(p) === null);'];   // 问1029-03 后 scopedPlans 现行写法
  const INP = [CF + 'data.js', "return me.role === 'boss' ? rows.filter(p => inPlanUnit(me, p)) : rows;", 'return rows;'];
  // 11-08 并入 q746 后锚点跟上现行写法（看＝planViewOk），撤掉整句的判据不变
  const LVG = [CF + 'data.js', "if (lu && me.role === 'boss' && !require('./bookgate.js').homeCan(me, lu) && !require('./planscope.js').planViewOk(me, lu, null)) return [];", ''];   // 问1085 后现行写法多一道 homeCan
  const MUTS = [
    ['气泡：本部计划混进待批数', [DA], null, 1],
    ['气泡：集采计划混进待批数', [DA, INP], null, 1],
    ['提醒：询价不再剔货主（集采混进）', [[CF + 'remind_stock.js', "(hasBook ? !inBk(p) : p.stockOwner) || p.mode === 'direct') continue;", "(hasBook ? !inBk(p) : false) || p.mode === 'direct') continue;"]], null, 1],
    ['审批风险：杨晓锋能看集采计划风险', [], [{ from: "if (me.role === 'boss' && !data.inPlanUnit(me, plan)) return fail(NOPE_MSG);", to: '' }], 1],
    ['qRisk：集采风险混进', [], [{ from: '.filter(p => data.inPlanUnit(me, p)).map(p => String(p._id));', to: '.map(p => String(p._id));' }], 1],
    ['提醒：集采计划混进杨晓锋提醒', [[CF + 'consignrep.js', 'apOk = !lu0 || ', 'apOk = true || ']], null, 1],
    ['待办：集采计划混进杨晓锋待办', [[CF + 'tools2.js', ' && data.canApprove(me, p)).map(', ').map(']], null, 1],
    ['aitrade：待批计数撤掉 planUnits 筛', [['cloudfunctions/aitrade/order_scan.js', 'if (psu !== null && psu.indexOf(u) < 0) return;', '']], null, 1],
    ['aitrade：计划可见撤掉判据', [['cloudfunctions/aitrade/order_scan.js', 'PS.planSeeOk(me, planUnitOf(p), p)', 'true']], null, 1],
    ['_lv：没带 bookAll 的领导点别家账也回整本', [LVG], null, 1]
  ];
  for (const m of MUTS) {
    let miss = false;
    m[1].concat((m[2] || []).map(x => [CF + 'index.js', x.from, x.to])).forEach(p => { if (fs.readFileSync(path.join(ROOTP, p[0]), 'utf8').indexOf(p[1]) < 0) miss = true; });
    if (miss) { ok(false, '反证锚点没找到：' + m[0]); continue; }
    let out = '';
    try { out = String(execFileSync(process.execPath, ['-e', `
        const fs=require('fs'),M=require('module'),orig=fs.readFileSync,P=${JSON.stringify(m[1])};
        M._extensions['.js']=function(mm,fn){ let t=orig.call(fs,fn,'utf8'); P.forEach(function(p){ if(fn.endsWith(p[0])) t=t.split(p[1]).join(p[2]); }); return mm._compile(t,fn); };
        process.env.D6089_CHILD='1'; require(${JSON.stringify(__filename)});`], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000, env: Object.assign({}, process.env, m[2] ? { D6089_IDX: JSON.stringify(m[2]) } : {}) })); } catch (e) { out = String((e && e.stdout) || ''); }
    const red = (out.match(/❌/g) || []).length;
    ok(red >= m[3], '反证 ' + m[0] + '：' + red + ' 条变红（应 ≥' + m[3] + '）');
  }
  console.log(bad ? '\n❌ d6089 有 ' + bad + ' 处不对' : '\n✅ d6089 全部通过');
  process.exitCode = bad ? 1 : 0;
})();
