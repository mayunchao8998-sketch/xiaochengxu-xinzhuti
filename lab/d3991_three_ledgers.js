// -*- coding: utf-8 -*-
// d3991 · 问200-三本账：杨晓锋（名单内）、公司领导、运维在 AI 里，自营、本部（物资贸易总部）、集采三本账分开答，任何地方不相加
//   ①点名一家寄存单位 → 按该单位寄存账答（周报出该单位吨数版、回包标 ledger），吨数版正文无钱数（问1184-03 起集采带钱，出口闸已删）；
//   ②同时点名两本以上，或点名后要合计 → 程序挡，不进模型；
//   ③不点名 → 照旧自营；自营计划不含集采、本部的寄存计划；
//   ④追问沿用上一句点名的那一家；
//   ⑤资格：名单外的贸易分公司业务经理不给看；两单位本人照旧（本部问集采仍固定拒）。
//   反证：每道闸各自还原，对应断言必须变红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d3991_three_ledgers.js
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
const YX = U('yxf', 'boss', MY, { name: '杨晓锋', bookAll: true, planUnits: ['贸易分公司', '物资贸易总部'] }), MS = U('ms', 'sales', MY);
const pr = { price: 3100, amount: 155000, costPrice: 3100, costAmount: 155000, salePrice: 3900, saleAmount: 39000 };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = [];
  S.users = [JB, JS, BB, TB, AD, YX, MS];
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
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true, highUsers: ['u-yxf'] }];
  S.ai_trade_config = [{ _id: 'CONFIG', responsibility: { companyDeciders: [] } }];
}
const call = async (who, ev) => { as(who._openid); return ai.main(ev); };
const ask = (who, q, history) => call(who, Object.assign({ action: 'assistant', question: q }, history ? { history } : {}));
// 问1184-03：服务端出口扫描 AMT_RE 已随去钱机制删除，这里自带一份金额写法正则（原样搬来）
const AMT_RE = /[¥￥]|人民币|RMB|\d\s*(?:元|万元|块钱|块|元\/吨|万(?!吨))|(?:元|块)\s*\/\s*吨|\d\s*\/\s*吨|吨价|单价|[零一二三四五六七八九十百千两]\s*(?:万(?!吨)|亿|块钱|元(?!素))|(?:销售额|销售收入|营业额|营收|收入|货款|金额|毛利|利润|成本|货值|回款|进价|售价)[^\n。；]{0,6}\d/;
const MONEY = /3100|155000|3900|39000|3000|4000|2800|金额|单价|成本|毛利|货值|元/;
const cellsOf = d => ((d.data && d.data.cells) || []).reduce((m, x) => (m[x.k] = x.v, m), {});
async function runAll() {
  const res = {}, k = (n, c, m) => { res[n] = { c, m }; };
  seed();
  // 纯函数
  k('判.单点集采', dump(LV.decide('集采库存多少', '')) === dump({ unit: JC }), '「集采库存多少」→ 集采');
  k('判.单点本部', dump(LV.decide('本部的周报', '')) === dump({ unit: BU }), '「本部的周报」→ 本部');
  k('判.两家挡', !!(LV.decide('集采和本部一共多少吨', '') || {}).fence && !!(LV.decide('三本账加起来', '') || {}).fence && !!(LV.decide('集采加上自营合计', '') || {}).fence, '两家以上、三本账合计、集采＋自营 → 挡');
  k('判.自营照旧', LV.decide('自营库存', '') === null && LV.decide('库存多少', '') === null, '只点自营或不点名 → 照旧');
  k('判.追问沿用', dump(LV.decide('那周报呢', '集采库存多少')) === dump({ unit: JC, carried: true }) && (() => { const d = LV.decide('那全公司呢', '集采库存多少'); return !!d && !!d.fence && !d.carried && !d.unit && dump(d.books) === dump(['自营', '本部', '集采']); })(), '追问沿用上一句的集采；问全公司不沿用，改出分开的三行（问237-2）');
  // 身份挂 _lv
  k('账.挂lv', data.ledgerUnit(Object.assign({}, TB, { _lv: JC })) === JC && data.ledgerUnit(TB) === '' && data.ledgerUnit(Object.assign({}, TB, { _lv: BU })) === BU && data.moneyOff === undefined, '_lv 让 ledgerUnit 认集采／本部；按单位去钱的 moneyOff 已删（问1184-03），两家都带钱');
  { const ps = (await data.scopedPlans(TB)).map(p => p._id).sort();
    k('账.自营计划不混', dump(ps) === dump(['p-z']), '公司领导自营计划 ' + dump(ps) + '（应只有 p-z，不含集采、本部寄存计划）'); }
  { const ps = (await data.scopedPlans(Object.assign({}, YX, { _lv: JC }))).map(p => p._id).sort();
    k('账.杨晓锋看集采全部', dump(ps) === dump(['p-j1', 'p-j2']), '杨晓锋按集采账看计划 ' + dump(ps) + '（集采计划不是他本人的也给）');
    const pj = (await data.scopedPlans(Object.assign({}, YX, { _lv: JC }))).find(p => p._id === 'p-j1') || {};
    k('账.集采计划带钱', MONEY.test(dump(pj)), '按集采账给的计划照带钱字段（问1184-03 起不去钱）'); }
  { const ps = (await data.scopedPlans(Object.assign({}, MS, { _lv: JC }))).map(p => p._id).sort();
    k('账.业务经理带lv看全账', dump(ps) === dump([]), '问1025 收紧：贸易的业务经理带 _lv=集采 也看不到集采计划 ' + dump(ps) + '（集采永不给贸易；业务经理每本只看本人名下）');
    const pb = (await data.scopedPlans(Object.assign({}, MS, { _lv: BU }))).map(p => p._id).sort();
    k('账.贸易业务经理本部只看本人', dump(pb) === dump([]), '问1025：贸易业务经理按本部账只看本人名下计划（别人的本部计划 p-b 不给）' + dump(pb)); }
  { const ps = (await data.scopedPlans(YX)).map(p => p._id).sort();
    k('账.杨晓锋自营', dump(ps) === dump(['p-z']), '杨晓锋不点名只看自营 ' + dump(ps)); }
  // 端到端：周报
  for (const [nm, who] of [['公司领导', TB], ['运维', AD], ['杨晓锋', YX]]) {
    modelCalls = 0;
    const r = await ask(who, '集采的周报'), d = (r && r.data) || {}, c = cellsOf(d), j = dump(r);
    k('周报.集采.' + nm, r.ok && d.intent === 'consignReport' && c['结存（吨）'] === '62.000' && c['待审批（吨）'] === '15.000' && d.ledger === '集采' && modelCalls === 0, nm + '「集采的周报」→ ' + d.intent + ' 结存 ' + c['结存（吨）'] + ' 待审批 ' + c['待审批（吨）'] + ' ledger ' + d.ledger);
    { const jb = dump(Object.assign({}, r, { data: Object.assign({}, d, { quicks: undefined }) }));   // 问1184-03：集采现带钱，快捷按钮含「进货、销售和毛利」字样；吨数版正文仍不得有钱数
      k('周报.集采无钱.' + nm, !MONEY.test(jb) && !AMT_RE.test(jb), nm + ' 集采周报正文（不含快捷按钮）无任何钱数'); }
  }
  { const r = await ask(TB, '本部的周报'), d = (r && r.data) || {}, c = cellsOf(d), j = dump(r);
    k('周报.本部', r.ok && d.intent === 'consignReport' && c['结存（吨）'] === '20.000' && c['待审批（吨）'] === '2.000' && d.ledger === '本部' && !/62\.000|58\.000/.test(j), '公司领导「本部的周报」→ 结存 ' + c['结存（吨）'] + ' 待审批 ' + c['待审批（吨）'] + '（不含集采、自营）'); }
  // 追问沿用
  { const r = await ask(TB, '那周报呢', [{ role: 'user', content: '集采库存多少' }, { role: 'assistant', content: '集采结存 62 吨。' }]), d = (r && r.data) || {}, c = cellsOf(d);
    k('追问.沿用集采', r.ok && d.intent === 'consignReport' && c['结存（吨）'] === '62.000' && d.ledger === '集采', '上一句问集采，追问「那周报呢」→ 集采周报（' + d.intent + '）'); }
  // 相加不出、分三行（问237-2）：两本以上、三本账、全公司、要合计——程序按账分开列，只吨数，不相加，不进模型
  for (const [q, books] of [['集采和本部一共多少吨', ['本部', '集采']], ['三本账加起来多少', ['自营', '本部', '集采']], ['集采加上自营合计库存', ['自营', '集采']], ['全公司库存多少', ['自营', '本部', '集采']]]) {
    modelCalls = 0;
    const r = await ask(TB, q), d = (r && r.data) || {}, j = dump(r), tb = d.table || [];
    const want = { '自营': '58.000', '本部': '20.000', '集采': '62.000' };
    k('分行.' + q, r.ok && d.intent === 'ledgerBooks' && !d.refused && modelCalls === 0 && dump(tb.map(x => x.账)) === dump(books) && tb.every(x => x.库存吨 === want[x.账]) && String(d.text).indexOf(LV.MIX_TEXT) === 0 && !tb.some(x => /合计|总计|全公司/.test(dump(x))), '「' + q + '」→ 分开列 ' + dump(tb.map(x => x.账 + x.库存吨)) + '、不进模型（模型 ' + modelCalls + '）');
    if (process.env.DBG3991) console.log('DBG', j); const jb0 = dump({ text: d.text, table: d.table, data: d.data }), SELFM = s => s.replace(/库存货值 [0-9.]+ 万元，/g, '').replace(/"库存货值万元":"[0-9.]+",/g, '').replace(/,"stockWan":[0-9.]+/g, ''), jb = SELFM(jb0);   // 问237 审核裁2：只有【自营行】多一列库存货值（FIFO），抹掉这一项后其余仍须零钱；寄存两行的钱由 d4680 单独断言 k('分行不相加.' + q, !/140\.000|82\.000|120\.000|78\.000/.test(jb) && !CG.AMT_RE.test(jb) && !MONEY.test(jb) && (d.data || {}).sumed === false, '「' + q + '」回包没有任何相加的数（140／82／120／78）、无金额');
  }
  // 问741 R1：「全公司」只有同时带库存收发类词才出三行；问毛利、金额不再被劫持成库存三行（原先把「全公司本月毛利」也列在三行里，随 R1 改判，断言改严：必须不是 ledgerBooks）
  for (const q of ['全公司本月毛利', '全公司本月销售额']) {
    modelCalls = 0;
    const r = await ask(TB, q), d = (r && r.data) || {};
    k('分行.不劫持.' + q, r.ok && d.intent !== 'ledgerBooks' && !(d.table || []).some(x => x.库存吨 !== undefined && x.账), '「' + q + '」→ 不出三行库存表（intent ' + d.intent + '）');
    // 问741 审核补严：回包只能出自营一本（或按单位分开），text 与 table 各行不得有三家相加的数（140）、不得有「合计／总计／全公司共」
    const jq = dump({ t: d.text, tb: d.table, dd: d.data });
    k('分行.不相加.' + q, r.ok && !/合计|总计|全公司共/.test(jq) && !/(?<![0-9.])140(\.0+)?(?![0-9])/.test(jq) && (d.data || {}).sumed !== true, '「' + q + '」回包无三家相加的数（140）、无合计／总计／全公司共');
  }
  // 不点名照旧自营
  modelCalls = 0;
  { const r = await ask(TB, '给我出本周周报'), d = (r && r.data) || {};
    k('自营.不点名照旧', r.ok && d.intent !== 'consignReport' && d.ledger === undefined, '公司领导不点名问周报 → 自营（' + d.intent + '）、无 ledger'); }
  // 集采账出口闸：模型吐了钱也作废
  modelSays = '集采库存 62 吨，货值 192200 元。';
  { const r = await ask(TB, '集采的库存怎么样'), d = (r && r.data) || {}, j = dump(r);
    k('出口.集采不扫金额', r.ok && d.moneyBlocked !== true && /192200/.test(j), '按集采账答、模型带金额 → 照出，不再整包作废（moneyBlocked ' + d.moneyBlocked + '）'); }
  { const r = await ask(TB, '本部的库存怎么样'), d = (r && r.data) || {};
    k('出口.本部不去钱', r.ok && d.moneyBlocked !== true, '本部账不去钱（与本部本人同口径）'); }
  modelSays = '好的。';
  // 资格
  modelCalls = 0;
  { const r = await ask(MS, '集采的周报'), d = (r && r.data) || {}, j = dump(r);
    k('资格.名单外不给', r.ok && d.intent !== 'consignReport' && d.ledger === undefined && !/62\.000|15\.000/.test(j), '名单外贸易分公司业务经理问集采周报 → 不给（' + d.intent + '）'); }
  { const r = await ask(BB, '集采的周报'), d = (r && r.data) || {};
    k('资格.本部本人照旧', r.ok && d.refused === true && d.text === CG.FENCE, '本部领导问集采周报 → 原固定拒'); }
  { const r = await ask(JB, '集采和本部一共多少'), d = (r && r.data) || {};
    k('资格.集采本人照旧', r.ok && d.refused === true && d.text === CG.FENCE, '集采领导问合计 → 原固定拒（不换三本账说法）'); }
  return res;
}
(async () => {
  if (process.env.D3991_CHILD) { const b = await runAll(); Object.keys(b).forEach(x => ok(b[x].c, x)); process.exitCode = bad ? 1 : 0; return; }
  console.log('\n【d3991】问200-三本账 自营、本部、集采分开答、不相加');
  const base = await runAll();
  Object.keys(base).forEach(x => ok(base[x].c, x + '：' + base[x].m));
  ok(Object.keys(base).filter(x => /^分行\.(?!不)/.test(x)).length >= 4, '钉：分三行断言不少于 4 条（反证门槛按条数推出，有人删断言压低门槛先红）');
  const { execFileSync } = require('child_process');
  const MUTS = [
    ['data.js', "  if (me && me._lv && require('./orgunits.js').isConsignUnit(me._lv)) return String(me._lv);\n", '', 4, '_lv 不认（点名不按单位账答）'],
    ['data.js', " && ((allUnits === true && me.role === 'admin') || !require('./orgunits.js').isConsignUnit(p && p.stockOwner)));", ');', 1, '自营计划混进寄存计划'],   // 问1083-05：锚点跟现行写法（问1029-03 加了运维 allUnits 例外）
    ['data.js', "(me.role !== 'sales' || (!!me._lv && !me._ownOnly && !salesOwnOnly(me)) || ownSales(me, p))", "(me.role !== 'sales' || !!me._lv || ownSales(me, p))", 1, '杨晓锋只看本人集采计划'],
    ['index.js', 'if (lv && lv.fence) {', 'if (false) {', Object.keys(base).filter(x => /^分行\.(?!不)/.test(x)).length, '分三行的程序闸去掉（相加／全公司落回模型）'],   // 门槛不写死：分三行断言（四句）全部变红
    // 11-08 并入 q746 后锚点跟上现行写法（看＝planViewOk，改回批口径 planSeeOk 同样让杨晓锋看不到集采计划），判据不变
    ['data.js', "!require('./planscope.js').planViewOk(me, lu, null)) return [];", "!require('./planscope.js').planSeeOk(me, lu, null)) return [];", 1, '看的范围改回 planUnits（杨晓锋看不到集采计划，问744）'],
    // 问1184-03：原「集采账出口不扫金额」反证造坏点（cuX 那行）随去钱出口闸一起删，该项只证明去钱机制，退役；出口.集采不扫金额 改钉带钱新形态
    ['index.js', "tierOf(me, ctx.cfg || await aiCfg().catch(() => null)) === 'top')", "true)", 1, '资格闸去掉（三本账入口那道，锚点跟上现行 ctx.cfg 写法）', [{ from: '!OS.allowed(me, x));', to: 'false);' }]],
    // 11-01 续合并：原锚点（无 ctx.cfg 的写法）只剩 topStaff 一处用，三本账入口那道资格闸已改成 ctx.cfg || 写法，撤原锚点没有任何断言变红（合并前 m1101-merge 起点即红）；换成现行写法，判据不变（仍要求 ≥1 条变红）
    ['ledgerview.js', "  if (pv.length === 1 && OU.isConsignUnit(pv[0])", "  if (false && pv.length === 1 && OU.isConsignUnit(pv[0])", 1, '追问不沿用']
  ];
  // 问1083-05 补：每个反证除条数外，变红的必须含这几格（点名格）；变红的是别的格＝锚点撤错了地方，不算咬住
  const NAMED = { '_lv 不认': '账.挂lv', '自营计划混进': '账.自营计划不混', '杨晓锋只看本人': '账.业务经理带lv看全账', '分三行的程序闸': '分行.全公司库存多少', '看的范围改回': '账.杨晓锋看集采全部', '资格闸去掉': '资格.名单外不给', '追问不沿用': '追问.沿用集采' };
  const namedOf = t => { const k = Object.keys(NAMED).find(x => t.indexOf(x) === 0); if (!k) throw new Error('反证没登记点名格：' + t); return NAMED[k]; };
  for (const m of MUTS) {
    const f = path.join(ROOTP, 'cloudfunctions/ai/' + m[0]);
    if (fs.readFileSync(f, 'utf8').indexOf(m[1]) < 0) throw new Error('反证锚点没找到（锚点失效不算变红，必须报错）：' + m[4]);
    let out = '';
    const idx = m[0] === 'index.js';
    try { out = String(execFileSync(process.execPath, ['-e', `
        const fs=require('fs'),M=require('module'),orig=fs.readFileSync;
        M._extensions['.js']=function(m,fn){ if(${idx ? 'false && ' : ''}fn.endsWith(${JSON.stringify('cloudfunctions/ai/' + m[0])})){ let t=orig.call(fs,fn,'utf8'); t=t.split(${JSON.stringify(m[1])}).join(${JSON.stringify(m[2])}); return m._compile(t,fn); } return m._compile(orig.call(fs,fn,'utf8'),fn); };
        process.env.D3991_CHILD='1'; require(${JSON.stringify(__filename)});`], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000, env: Object.assign({}, process.env, idx ? { D3991_IDX: JSON.stringify([{ from: m[1], to: m[2] }].concat(m[5] || [])) } : {}) })); } catch (e) { out = String((e && e.stdout) || ''); }
    if (/Error:|SyntaxError|Cannot find module|演练崩了/.test(out)) throw new Error('反证子进程崩了（崩不算变红）：' + m[4]);   // 问1083-08
    const red = (out.match(/❌/g) || []).length;
    if (process.env.D3991_SHOWRED) console.log('RED[' + m[4] + ']\n' + out.split('\n').filter(l => /❌/.test(l)).map(l => '   ' + l.slice(0, 120)).join('\n'));
    ok(red >= m[3], '反证 ' + m[4] + '：' + red + ' 条变红（应 ≥' + m[3] + '）');
    ok(out.split('\n').some(l => /❌/.test(l) && l.indexOf(namedOf(m[4])) >= 0), '反证 ' + m[4] + '：点名格「' + namedOf(m[4]) + '」必须在变红里');
  }
  // 问741 审核补严的撤修反证：临时让「全公司」又劫持成库存三行、且三本相加出合计行，新断言「分行.不相加」必须变红
  { const patches = [['ledgerview.js', "const OVERALL_RE = /三本账|三本帐|三个账|全部账|所有账|各本账|每本账|^(?=[\\s\\S]*(?:库存|在库|入库|出库|吨|收发存))[\\s\\S]*(?:全公司|公司整体|整个公司|公司全部)/;", "const OVERALL_RE = /三本账|三本帐|三个账|全部账|所有账|各本账|每本账|全公司|公司整体|整个公司|公司全部/;"],
      ['ledgerbooks.js', "const table = order.map(b => one(b, orders, today, opt && opt.prices, money, !!(opt && opt.homeMoney)));", "const table = order.map(b => one(b, orders, today, opt && opt.prices, money, !!(opt && opt.homeMoney))); table.push({ 账: '合计', 库存吨: String(table.reduce((a, r) => a + Number(r.库存吨), 0)), 本月入库吨: '0', 本月出库吨: '0' });"]];
    let miss = patches.filter(pt => fs.readFileSync(path.join(ROOTP, 'cloudfunctions/ai/' + pt[0]), 'utf8').indexOf(pt[1]) < 0);
    if (miss.length) throw new Error('反证锚点没找到（锚点失效不算变红，必须报错）：' + miss.map(x => x[0]).join('、'));
    else {
      let out = '';
      try { out = String(execFileSync(process.execPath, ['-e', `
        const fs=require('fs'),M=require('module'),orig=fs.readFileSync,P=${JSON.stringify(patches)};
        M._extensions['.js']=function(m,fn){ let t=orig.call(fs,fn,'utf8'); P.forEach(pt=>{ if(fn.endsWith('cloudfunctions/ai/'+pt[0])) t=t.split(pt[1]).join(pt[2]); }); return m._compile(t,fn); };
        process.env.D3991_CHILD='1'; require(${JSON.stringify(__filename)});`], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000, env: Object.assign({}, process.env) })); } catch (e) { out = String((e && e.stdout) || ''); }
      const redNew = out.split('\n').filter(l => l.indexOf('\u274c') >= 0 && /分行\.不相加\.全公司/.test(l)).length;
      ok(redNew >= 2, '反证 全公司问毛利／销售额又被劫持成三本相加：「分行.不相加」变红 ' + redNew + ' 条（应 ≥2）');
    } }
  console.log(bad ? '\n❌ d3991 有 ' + bad + ' 处不对' : '\n✅ d3991 全部通过');
  process.exitCode = bad ? 1 : 0;
})();
