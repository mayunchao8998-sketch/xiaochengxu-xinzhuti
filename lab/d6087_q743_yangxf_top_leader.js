// -*- coding: utf-8 -*-
// d6087（问743）：杨晓锋＝公司领导（问508），用户档真实形态＝boss＋贸易分公司＋bookAll＋planUnits（问530／535）。
//   d3991／d4660 里的杨晓锋是问499 之前的旧形态（业务经理＋unitStockReadUnits），问499 复查9 起 AI 对这种形态拒看寄存账（程序有意为之），所以那几条在基线就红；
//   本演练用真实形态验：与公司领导、运维同口径出三行、集采周报、固定一句；并守问534——计划只收贸易分公司、物资贸易总部，集采计划不给、不被 bookAll 带宽；没带 bookAll 的贸易分公司领导仍不给三行。
//   反证：撤掉 bookgate 对 bookAll 的认定 → 杨晓锋必须变红（不按姓名特判，判据在 bookAll／planUnits 两个按人配置字段）。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6087_q743_yangxf_top_leader.js
'use strict';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const ROOTP = path.join(__dirname, '..');
const ai = load('cloudfunctions/ai/index.js', process.env.D3991_IDX ? { replace: [].concat(JSON.parse(process.env.D3991_IDX)) } : undefined);
const llm = require(path.join(ROOTP, 'cloudfunctions/ai/llm.js'));
const data = require(path.join(ROOTP, 'cloudfunctions/ai/data.js'));
const AMT_RE = /[¥￥]|人民币|RMB|\d\s*(?:元|万元|块钱|块|元\/吨|万(?!吨))|(?:元|块)\s*\/\s*吨|\d\s*\/\s*吨|吨价|单价|[零一二三四五六七八九十百千两]\s*(?:万(?!吨)|亿|块钱|元(?!素))|(?:销售额|销售收入|营业额|营收|收入|货款|金额|毛利|利润|成本|货值|回款|进价|售价)[^\n。；]{0,6}\d/;  // 寄存周报本身只记吨数；金额正则本文件自带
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
    { _id: 'z-out', code: 'CK-Z', mode: 'out', wxStatus: 'done', wbConfirmed: true, date: D(-2), orgUnit: TOP, items: [{ spec: A, weight: 42, salePrice: 4000 }] },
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
async function runAll() {
  const res = {}, k = (n, c, m) => { res[n] = { c, m }; };
  seed();
  const want = { 自营: '58.000', 本部: '20.000', 集采: '62.000' };
  // 周报：集采结存 62、待审批 15（问744：看集采一切）
  { modelCalls = 0; const r = await ask(YX, '集采的周报'), d = (r && r.data) || {}, c = cellsOf(d), j = dump({ t: d.text, tb: d.table, dd: d.data });
    k('周报.集采', r.ok && d.intent === 'consignReport' && c['结存（吨）'] === '62.000' && c['待审批（吨）'] === '15.000' && d.ledger === '集采' && modelCalls === 0 && !MONEY.test(j) && !AMT_RE.test(j), '杨晓锋「集采的周报」→ ' + d.intent + ' 结存 ' + c['结存（吨）'] + '、无钱'); }
  // 三行：全公司库存／三本账／点两本
  for (const [q, books] of [['全公司库存多少', MIXD], ['三本账库存', MIXD], ['集采和本部各多少吨', ['本部', '集采']]]) {
    modelCalls = 0; const r = await ask(YX, q), d = (r && r.data) || {}, tb = d.table || [], jb = dump({ t: d.text, tb, dd: d.data });
    k('三行.' + q, r.ok && d.intent === 'ledgerBooks' && modelCalls === 0 && dump(tb.map(x => x.账)) === dump(books) && tb.every(x => x.库存吨 === want[x.账]) && !/合计|总计|全公司共/.test(jb) && !/(?<![0-9.])140(\.0+)?(?![0-9])/.test(jb) && (d.data || {}).sumed === false, '杨晓锋问「' + q + '」→ 分开列 ' + dump(tb.map(x => x.账)) + '、不进模型、无合计');
  }
  // 点名寄存账问钱 → 固定一句
  for (const q of ['本部的毛利是多少', '集采本月销售额']) {
    modelCalls = 0; const r = await ask(YX, q), d = (r && r.data) || {}; const rt = await ask(TB, q), dt = (rt && rt.data) || {};
    k('问钱.' + q, r.ok && dt.text === d.text && d.text !== ONE && !/只记吨数/.test(String(d.text)) && String(d.text).length > 0, '杨晓锋问「' + q + '」→ ' + String(d.text).slice(0, 30) + '（公司领导：' + String(dt.text).slice(0, 30) + '）');
  }
  // 全公司问钱：不被劫持成三行，也不出三家相加
  for (const q of ['全公司本月毛利', '全公司本月销售额']) {
    const r = await ask(YX, q), d = (r && r.data) || {}, jq = dump({ t: d.text, tb: d.table, dd: d.data });
    k('全公司问钱.' + q, r.ok && d.intent !== 'ledgerBooks' && !/合计|总计|全公司共/.test(jq) && !/(?<![0-9.])140(\.0+)?(?![0-9])/.test(jq), '杨晓锋问「' + q + '」→ 不出三行、无三家相加（' + d.intent + '）');
  }
  // 问534：计划范围＝贸易分公司＋物资贸易总部，集采计划不给；bookAll 不带宽计划范围
  { const PS = require(path.join(ROOTP, 'cloudfunctions/ai/planscope.js'));
    const ids = (await data.scopedPlans(YX)).map(p => p._id).sort();
    k('计划.不点名', dump(ids) === dump(['p-z']), '杨晓锋不点名看计划 ' + dump(ids) + '（只有自营 p-z，与公司领导同；不含寄存计划）');
    const idb = (await data.scopedPlans(Object.assign({}, YX, { _lv: BU }))).map(p => p._id).sort();
    k('计划.点名本部', dump(idb) === dump(['p-b']), '杨晓锋点名本部账看计划 ' + dump(idb) + '（本部 p-b 在他的审批范围内）');
    const idl = (await data.scopedPlans(Object.assign({}, YX, { _lv: JC }))).map(p => p._id).sort();
    k('计划.点名集采看全', dump(idl) === dump(['p-j1', 'p-j2']), '杨晓锋点名集采账看计划 ' + dump(idl) + '（问744：他看集采一切，与公司领导同；看的范围＝bookAll）');
    k('计划.集采不可批', data.inPlanUnit(YX, { stockOwner: JC }) === false && data.inPlanUnit(YX, { stockOwner: BU }) === true, '审批半句不变：集采计划不在他的批准范围（inPlanUnit 假），本部在（真）');
    k('计划.判据', dump(PS.planUnitsOf(YX)) === dump(['贸易分公司', '物资贸易总部']) && PS.planSeeOk(YX, '贸易分公司', null) && PS.planSeeOk(YX, '物资贸易总部', null) && !PS.planSeeOk(YX, '集采分公司', { stockOwner: '集采分公司' }), '审批范围 planUnitsOf＝贸易分公司＋物资贸易总部；集采单位不可见不可批');
    const MBids = (await data.scopedPlans(MB)).map(p => p._id).sort();
    k('计划.无planUnits只自营', dump(MBids) === dump(['p-z']), '没带 planUnits 的贸易分公司领导只看自营 ' + dump(MBids)); }
  // 问744 补：看集采一切，但集采计划不进他的待批队列、提醒（批的范围不含集采）；公司领导点名集采照给（对照）
  { const T2 = require(path.join(ROOTP, 'cloudfunctions/ai/tools2.js')), RC = require(path.join(ROOTP, 'cloudfunctions/ai/consignrep.js'));
    const YL = Object.assign({}, YX, { _lv: JC }), TL = Object.assign({}, TB, { _lv: JC });
    const envOf = m => ({ plans: () => data.scopedPlans(m), orders: () => data.scopedOrders(m) });
    const apY = await T2.ANSWER.approvals(YL, {}, TODAY, envOf(YL)), apT = await T2.ANSWER.approvals(TL, {}, TODAY, envOf(TL));
    k('待批.集采不进', !/JH-J1/.test(dump(apY)) && /JH-J1/.test(dump(apT)), '杨晓锋点名集采问待办：待审批计划不含集采 JH-J1（' + String(apY.text).slice(0, 30) + '）；公司领导同问含 JH-J1（对照）');
    const apYb = await T2.ANSWER.approvals(Object.assign({}, YX, { _lv: BU }), {}, TODAY, envOf(Object.assign({}, YX, { _lv: BU })));
    k('待批.本部照给', /JH-B/.test(dump(apYb)), '杨晓锋点名本部：本部计划 JH-B 仍进待批（批的范围含本部）');
    const rY = RC.remind(YL, await data.ledgerOrders(YL, true), await data.scopedPlans(YL, true), TODAY), rT = RC.remind(TL, await data.ledgerOrders(TL, true), await data.scopedPlans(TL, true), TODAY);
    k('提醒.集采不提待批', !(rY.items || []).some(x => x.id === 'C02') && (rT.items || []).some(x => x.id === 'C02'), '杨晓锋点名集采的提醒不出「待审批超在库」（要他批的事）；公司领导同问出（对照）'); }
  // 对照：没带 bookAll 的贸易分公司领导不给三行、不给集采周报（不被带宽）
  for (const q of ['全公司库存多少', '三本账库存', '集采的周报']) {
    modelCalls = 0; const r = await ask(MB, q), d = (r && r.data) || {};
    k('对照.无bookAll.' + q, r.ok && d.intent !== 'consignReport' && !(d.table || []).some(x => x.库存吨 !== undefined && x.账 === '集采') && !/集采/.test(dump({ t: d.text, tb: d.table })) && !(d.table || []).some(x => /合计|全公司|三本/.test(String(x.账 || x.单位 || ''))), '无 bookAll 的贸易分公司领导问「' + q + '」→ 不给集采账、不合计（问1025：可列自营＋本部两本分开；' + d.intent + '）');
  }
  return res;
}
(async () => {
  if (process.env.D6087_CHILD) { const b = await runAll(); Object.keys(b).forEach(x => ok(b[x].c, x)); process.exitCode = bad ? 1 : 0; return; }
  console.log('\n【d6087】问743 杨晓锋（boss＋bookAll＋planUnits）与公司领导同口径、计划只批贸易和本部');
  const base = await runAll();
  Object.keys(base).forEach(x => ok(base[x].c, x + '：' + base[x].m));
  const { execFileSync } = require('child_process');
  const MUTS = [
    ['bookgate.js', "me.bookAll === true)));", "false)));", 5, '撤掉 bookAll 认定（bookgate）'],
    ['planscope.js', "(Array.isArray(me.planUnits) ? me.planUnits : []).forEach(function (x) { x = String(x || ''); if (x && out.indexOf(x) < 0) out.push(x); });", "out.push('集采分公司');", 2, '审批范围被带宽到集采（问534 守住）'],
    ['data.js', "!require('./planscope.js').planViewOk(me, lu, null)", "!require('./planscope.js').planSeeOk(me, lu, null)", 2, '看的范围改回 planUnits（集采计划又看不到）'],   // 问1083-05：锚点跟现行写法（看的范围现走 planViewOk，改回「批」的 planSeeOk 即是改回 planUnits）
    ['tools2.js', " && data.canApprove(me, p)).map(", ").map(", 1, '集采计划混进杨晓锋待批'],
    ['consignrep.js', 'apOk = !lu0 || ', 'apOk = true || ', 1, '集采计划混进杨晓锋提醒']
  ];
  // 问1083-05 补：每个反证除条数外，变红的必须含点名格；变红的是别的格＝锚点撤错了地方，不算咬住
  const NAMED = { '撤掉 bookAll': '三行.全公司库存多少', '审批范围被带宽': '计划.集采不可批', '看的范围改回': '计划.点名集采看全', '集采计划混进杨晓锋待批': '待批.集采不进', '集采计划混进杨晓锋提醒': '提醒.集采不提待批' };
  const namedOf = t => { const k = Object.keys(NAMED).find(x => t.indexOf(x) === 0); if (!k) throw new Error('反证没登记点名格：' + t); return NAMED[k]; };
  for (const m of MUTS) {
    const f = path.join(ROOTP, 'cloudfunctions/ai/' + m[0]);
    if (fs.readFileSync(f, 'utf8').indexOf(m[1]) < 0) throw new Error('反证锚点没找到（锚点失效不算变红，必须报错）：' + m[4]);
    let out = '';
    try { out = String(execFileSync(process.execPath, ['-e', `
        const fs=require('fs'),M=require('module'),orig=fs.readFileSync;
        M._extensions['.js']=function(m,fn){ let t=orig.call(fs,fn,'utf8'); if(fn.endsWith(${JSON.stringify('cloudfunctions/ai/' + m[0])})) t=t.split(${JSON.stringify(m[1])}).join(${JSON.stringify(m[2])}); return m._compile(t,fn); };
        process.env.D6087_CHILD='1'; require(${JSON.stringify(__filename)});`], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000, env: Object.assign({}, process.env) })); } catch (e) { out = String((e && e.stdout) || ''); }
    if (/Error:|SyntaxError|Cannot find module|演练崩了/.test(out)) throw new Error('反证子进程崩了（崩不算变红）：' + m[4]);   // 问1083-08
    const red = (out.match(/❌/g) || []).length;
    if (process.env.D6087_SHOWRED) console.log('RED[' + m[4] + ']\n' + out.split('\n').filter(l => /❌/.test(l)).map(l => '   ' + l.slice(0, 120)).join('\n'));
    ok(red >= m[3], '反证 ' + m[4] + '：' + red + ' 条变红（应 ≥' + m[3] + '）');
    ok(out.split('\n').some(l => /❌/.test(l) && l.indexOf(namedOf(m[4])) >= 0), '反证 ' + m[4] + '：点名格「' + namedOf(m[4]) + '」必须在变红里');
  }
  console.log(bad ? '\n❌ d6087 有 ' + bad + ' 处不对' : '\n✅ d6087 全部通过');
  process.exitCode = bad ? 1 : 0;
})();
