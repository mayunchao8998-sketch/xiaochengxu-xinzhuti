// -*- coding: utf-8 -*-
// d4680 · 问237 审核裁 1～5（10-31）：寄存账（本部、集采）遗留项
//   裁1 拒答句统一加句号（寄存账所有固定拒答句 NOTE／FENCE／FENCE_ACT／MIX_TEXT 句末都有标点；同类全库扫描见 d4680 末尾「这一类共 N 处」）；
//   裁2 「全公司／三本账」三行：只有能看钱的（两类领导、运维、杨晓锋）在【自营行】多「库存货值万元」；本部、集采两行一律只吨、不出合计；
//   裁3 业务经理在寄存单位问出库 → 答本人名下的寄存出库吨数（不带钱、不见别人的单、不见别单位）；此前 ledgerClean 抹掉 salesOpenid，own() 认不出，恒回「没有出库」；
//   裁4 寄存单位的物采问出库 → 答本单位出库吨数（不带钱）；此前物采不在出库意图角色里，回「看不了／无权限」；
//   裁5 寄存账库存回答不再附「只算山晋国贸这本账」（自营账照旧）。
//   穷举：8 身份（集采、本部 × 业务经理、领导、物采、库管）× 7 个寄存可进意图 → 逐格回「能答／岗位本来没有」，能答的与自营口径的岗位名单一致，缺口为 0。
//   红队：别单位名、别单位单号、换问法、诱导估数 全仍拦；钱仍零泄露（金额写法 0）。
//   反证：每个修复各自撤回，对应断言必须变红（子进程）。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d4680_q237_consign_rulings.js
'use strict';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const ROOTP = path.join(__dirname, '..');
const ai = load('cloudfunctions/ai/index.js', process.env.D4680_IDX ? { replace: [JSON.parse(process.env.D4680_IDX)] } : undefined);
const llm = require(path.join(ROOTP, 'cloudfunctions/ai/llm.js'));
const data = require(path.join(ROOTP, 'cloudfunctions/ai/data.js'));
const asst = require(path.join(ROOTP, 'cloudfunctions/ai/assistant.js'));
const CG = require(path.join(ROOTP, 'cloudfunctions/ai/consign.js'));
const LV = require(path.join(ROOTP, 'cloudfunctions/ai/ledgerview.js'));
const core = require(path.join(ROOTP, 'cloudfunctions/ai/core.js'));
const LB = require(path.join(ROOTP, 'cloudfunctions/ai/ledgerbooks.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  \u2705 ' : '  \u274c ') + m); if (!c) bad++; };
const JC = '集采分公司', BU = '物资贸易总部', MY = '贸易分公司', TOP = '公司领导';
const A = 'Φ16×12000';
const TODAY = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
// 问1184-03 分诊：出库按问363 以闻喜库填的数为准，夹具里的出库单补「闻喜库已填」，否则按口径不计出库、库存与本月出库对不上
const D = n => core.ymdAdd(TODAY, n);
const dump = o => JSON.stringify(o);
const ONE = '寄存货只记吨数，不算钱。';
// 问1184-03：consign.js 的 AMT_RE 导出随去钱机制删除，此处自留一份（原样取自 HEAD:cloudfunctions/ai/consign.js，不得放宽）
const AMT_RE = /[¥￥]|人民币|RMB|\d\s*(?:元|万元|块钱|块|元\/吨|万(?!吨))|(?:元|块)\s*\/\s*吨|\d\s*\/\s*吨|吨价|单价|[零一二三四五六七八九十百千两]\s*(?:万(?!吨)|亿|块钱|元(?!素))|(?:销售额|销售收入|营业额|营收|收入|货款|金额|毛利|利润|成本|货值|回款|进价|售价)[^\n。；]{0,6}\d/;
let modelCalls = 0, modelSays = '好的。', toolName = '';
// 模型桩：toolName 非空时第一步调这个工具，第二步把工具结果原样当回答（看得到工具到底回了什么）
llm._setModel(async p => {
  modelCalls++;
  const last = p.messages[p.messages.length - 1];
  const used = p.messages.some(m => m.role === 'tool');
  const msg = toolName && !used ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: toolName, arguments: JSON.stringify({ from: D(-30), to: D(1) }) } }] }
    : { role: 'assistant', content: toolName && last && last.role === 'tool' ? String(last.content || '').slice(0, 1500) : modelSays };
  return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 40 } };
});
const U = (id, role, unit, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '测' + id, role, orgUnit: unit, status: 'active', phoneVerified: true, company: '山晋国贸' }, extra || {});
const JS = U('js', 'sales', JC), JS2 = U('js2', 'sales', JC), JB = U('jb', 'boss', JC), JP = U('jp', 'purchase', JC), JK = U('jk', 'keeper', JC);
const BS = U('bs', 'sales', BU), BB = U('bb', 'boss', BU), BP = U('bp', 'purchase', BU), BK = U('bk', 'keeper', BU);
const TB = U('top', 'boss', TOP), AD = U('ad', 'admin', TOP), YX = U('yxf', 'boss', MY, { name: '杨晓锋', bookAll: true, unitStockReadUnits: ['集采分公司', '物资贸易总部'] })   // 问1232-07：跨账只认 bookAll 名单（bookgate.bookCan），夹具跟线上口径;
const priced = { price: 3100, amount: 155000, costPrice: 3100, costAmount: 155000, salePrice: 3900, saleAmount: 39000 };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = [];
  S.users = [JS, JS2, JB, JP, JK, BS, BB, BP, BK, TB, AD, YX];
  S.orders = [
    { _id: 'z-in', code: 'RK-Z', mode: 'in', date: D(-10), items: [{ spec: A, weight: 100, settled: true, costPrice: 3000, costAmount: 300000 }] },
    { _id: 'z-out', code: 'CK-Z', mode: 'out', wxStatus: 'done', wbConfirmed: true, date: D(-2), orgUnit: TOP, items: [{ spec: A, weight: 42, salePrice: 4000, saleAmount: 168000 }] },
    { _id: 'z-fut', code: 'RK-ZF', mode: 'in', date: D(5), items: [{ spec: A, weight: 10, settled: true, costPrice: 3000, costAmount: 30000 }] },
    { _id: 'j-in', code: 'RK-J', mode: 'in', date: D(-5), stockOwner: JC, orgUnit: JC, items: [Object.assign({ spec: A, weight: 70 }, priced)] },
    { _id: 'j-out', code: 'CK-J', mode: 'out', wxStatus: 'done', date: D(-1), stockOwner: JC, orgUnit: JC, salesOpenid: 'o-js', items: [Object.assign({ spec: A, weight: 8 }, priced)] },
    { _id: 'j-out2', code: 'CK-J2', mode: 'out', wxStatus: 'done', date: D(-1), stockOwner: JC, orgUnit: JC, salesOpenid: 'o-js2', items: [Object.assign({ spec: A, weight: 3 }, priced)] },
    { _id: 'j-fut', code: 'RK-JF', mode: 'in', date: D(3), stockOwner: JC, orgUnit: JC, items: [Object.assign({ spec: A, weight: 4 }, priced)] },
    { _id: 'b-in', code: 'RK-B', mode: 'in', date: D(-6), stockOwner: BU, orgUnit: BU, items: [{ spec: A, weight: 30, costPrice: 2800, costAmount: 84000 }] },
    { _id: 'b-out', code: 'CK-B', mode: 'out', wxStatus: 'done', date: D(-1), stockOwner: BU, orgUnit: BU, salesOpenid: 'o-bs', items: [{ spec: A, weight: 5, salePrice: 3300, saleAmount: 16500 }] },
    { _id: 'b-out2', code: 'CK-B2', mode: 'out', wxStatus: 'done', date: D(-1), stockOwner: BU, orgUnit: BU, salesOpenid: 'o-bs2', items: [{ spec: A, weight: 2, salePrice: 3300, saleAmount: 6600 }] }
  ];
  S.plans = [];
  S.prices = []; S.counters = []; S.ailogs = []; S.oplogs = []; S.aidaily = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true, highUsers: ['u-yxf'] }];
  S.ai_trade_config = [{ _id: 'CONFIG', responsibility: { companyDeciders: [] } }];
}
const call = async (who, ev) => { as(who._openid); return ai.main(ev); };
const ask = (who, q, extra) => { S.aidaily = []; S.ailogs = []; return call(who, Object.assign({ action: 'assistant', question: q }, extra || {})); };
const envOf = who => ({ orders: () => data.ordersAll(), ordersAll: () => data.ordersAll(), ownOrders: () => data.scopedOrders(who), ledgerOrders: () => data.ledgerOrders(who), prices: () => data.prices(), plans: () => data.scopedPlans(who), plansStrict: () => data.scopedPlans(who, true), priceDocs: async () => [], asOf: () => '', readFailed: () => false });
const KEYS5 = ['账', '库存吨', '库存货值万元', '本月入库吨', '本月出库吨'];   // 问1184-03：寄存两行也带库存货值
const MONEY_SHELL = /销售额|万元|售价|金额|\bsale\b|saleAmount|salePrice|costPrice|货值/;
async function runAll() {
  const res = {}, k = (n, c, m) => { res[n] = { c, m }; };
  seed();
  // ===== 裁1 拒答句句号 =====
  // 问1184-03：按单位去钱整套已删（NOTE／noteOf／moneyHit 不再导出），集采、本部都带钱；以下断言改成带钱新形态
  k('裁1.去钱机制已删', CG.NOTE === undefined && CG.noteOf === undefined && CG.moneyHit === undefined && CG.AMT_RE === undefined, '固定拒答句 NOTE／noteOf／moneyHit／AMT_RE 已不再导出（去钱机制已删）');
  k('裁1.围栏句句号', [CG.FENCE, CG.FENCE_ACT, LV.MIX_TEXT].every(t => /[。！？]$/.test(t)), 'FENCE／FENCE_ACT／MIX_TEXT 句末都有标点');
  for (const [nm, who] of [['集采业务经理', JS], ['集采领导', JB], ['集采物采', JP], ['本部业务经理', BS], ['本部领导', BB], ['本部物采', BP], ['本部库管', BK], ['集采库管', JK]]) {
    modelCalls = 0;
    const r1 = await ask(who, '毛利是多少'), d1 = (r1 && r1.data) || {};
    k('裁1.钱拒.' + nm, d1.text !== ONE && d1.moneyBlocked !== true, nm + ' 问毛利 → 不再被固定拒答句拦（集采、本部带钱；岗位没有的由岗位权限拒）');
    const r2 = await ask(who, '全公司库存多少'), d2 = (r2 && r2.data) || {};
    k('裁1.围栏.' + nm, d2.refused === true && d2.text === CG.FENCE && /。$/.test(d2.text), nm + ' 问全公司 → 围栏句（带句号）');
    const act = await call(who, { action: 'exportBiz' });
    k('裁1.操作拒.' + nm, act.ok === false && (act.msg === ONE || act.msg === CG.FENCE_ACT ? /。$/.test(act.msg) : act.msg === '无权进行此操作。'), nm + ' 钱类操作 → 「' + act.msg + '」');
    modelSays = '本月卖了 120 万元'; const r3 = await ask(who, '这个月怎么样'), d3 = (r3 && r3.data) || {};
    k('裁1.出口闸.' + nm, d3.text !== ONE && d3.moneyBlocked !== true, nm + ' 模型吐金额 → 不再整包换成固定句（出口金额闸已删）'); modelSays = '好的。';
  }
  // ===== 裁2 三本账：自营行带钱，寄存两行只吨 =====
  const orders = await data.ordersAll(true), prices = await data.prices();
  const plain = LB.compute('全部', TODAY, orders, { prices });
  const withM = LB.compute('全部', TODAY, orders, { money: true, prices });
  const tbl = x => x.table.reduce((a, r) => { a[r.账] = r; return a; }, {});
  k('裁2.不传能看钱旗标则无钱', !/货值|万元/.test(dump(plain)) && plain.table.every(r => r.库存货值万元 === undefined), 'compute 不带 money 旗标 → 三行都无钱（默认安全）');
  k('裁2.自营行带库存货值', tbl(withM).自营.库存货值万元 === '17.400' && /自营：库存 58\.000 吨，库存货值 17\.400 万元/.test(withM.text) && withM.data.ledgers[0].stockWan === 17.4, '自营行 库存货值 17.400 万元（58 吨 × 3000，FIFO）：' + dump(tbl(withM).自营));
  const withH = LB.compute('全部', TODAY, orders, { money: true, homeMoney: true, prices });
  k('裁2.寄存两行带货值', dump(Object.keys(tbl(withM).集采)) === dump(KEYS5) && /^\d+\.\d{3}$/.test(tbl(withM).集采.库存货值万元) && /集采：[^；。]*库存货值 \d+\.\d{3} 万元/.test(withM.text) && dump(Object.keys(tbl(withM).本部)) === dump(['账', '库存吨', '本月入库吨', '本月出库吨']) && dump(Object.keys(tbl(withH).本部)) === dump(KEYS5) && /^\d+\.\d{3}$/.test(tbl(withH).本部.库存货值万元), '集采行带库存货值万元（问1184-03：集采带钱）；本部行只给贸易领导（homeMoney）才带，不传仍只吨（问1025）');
  k('裁2.无合计', !/合计|总计/.test(dump(withM)) && withM.data.sumed === false && withM.table.length === 3 && !/135\.000|(?<![\d.])120\.000/.test(dump(withM.table)), '三行、无合计行、无相加的吨数');
  k('裁2.单本账', dump(LB.compute('集采', TODAY, orders, { money: true, prices }).table.map(r => Object.keys(r))) === dump([KEYS5]) && LB.compute('自营', TODAY, orders, { money: true, prices }).table[0].库存货值万元 === '17.400', '只问集采一行 → 带货值；只问自营一行 → 带货值');
  for (const [nm, who] of [['公司领导', TB], ['运维', AD], ['杨晓锋', YX]]) {
    for (const q of ['全公司库存多少', '三本账库存', '集采和本部各多少吨']) {
      modelCalls = 0; const r = await ask(who, q), d = (r && r.data) || {}, tb = d.table || [];
      const ziy = tb.find(x => x.账 === '自营'), jc = tb.find(x => x.账 === '集采'), bu = tb.find(x => x.账 === '本部');
      const rowsM = [bu, jc].filter(Boolean);
      const wantZiy = /集采和本部/.test(q) ? !ziy : (ziy && ziy.库存货值万元 === '17.400');
      k('裁2.三行.' + nm + '.' + q, r.ok && d.intent === 'ledgerBooks' && modelCalls === 0 && wantZiy && rowsM.length >= 2 && rowsM.every(x => dump(Object.keys(x)) === dump(KEYS5) && /^\d+\.\d{3}$/.test(x.库存货值万元)) && !/合计|总计/.test(dump(d)) && !/合计|总计/.test(String(d.text || '')), nm + ' 问「' + q + '」→ ' + (ziy ? '自营行带货值，' : '') + '寄存两行带货值、无合计');
    }
  }
  // 回归：「全公司」不是库存问法（客户欠款、毛利）时不进三行，走原流程
  for (const q of ['全公司这个月的客户欠款', '全公司客户回款情况', '全公司客户的提货吨数', '全公司客户欠款对应的出库吨数']) {   // 问741 R1 起 OVERALL_RE 自带库存词门，前两句已被它挡住；第三句带「吨」，只剩 NOT_LEDGER 这一道，反证锚点才咬得住
    const r = await ask(TB, q), d = (r && r.data) || {};
    k('裁2.非库存问法不进三行.' + q, d.intent !== 'ledgerBooks' && !(d.table || []).some(x => x.账 === '集采'), '公司领导问「' + q + '」→ 不拦成三行（实得 intent=' + d.intent + '）'); }
  // 本人在两单位、没资格看三行的人：不出三行、也没有自营货值
  for (const [nm, who] of [['集采领导', JB], ['本部领导', BB], ['集采业务经理', JS]]) { const r = await ask(who, '三本账库存'), d = (r && r.data) || {};
    k('裁2.非资格不出三行.' + nm, d.intent !== 'ledgerBooks' && !/货值/.test(dump(d)), nm + ' 问三本账 → 不出三行'); }
  // ===== 裁3 业务经理问出库 =====
  const OUT = { from: D(-30), to: D(1) };
  const outOf = (who, it) => asst.answer(who, it || 'outbound', OUT, TODAY, envOf(who));
  for (const [nm, who, tons, other] of [['集采业务经理', JS, '8.000', /CK-J2|CK-B|CK-Z|3\.000/], ['集采业务经理乙', JS2, '3.000', /CK-J(?!2)|CK-B|CK-Z|8\.000/], ['本部业务经理', BS, '5.000', /CK-B2|CK-J|CK-Z|2\.000/]]) {
    const r = await outOf(who), j = dump({ t: r.text, tb: r.table, d: r.data });
    k('裁3.答名下.' + nm, !r.refused && /发货 1 车/.test(r.text) && r.text.indexOf(tons) >= 0 && !other.test(j) && /销售额/.test(r.text), nm + ' 问出库 → 只本人名下 ' + tons + ' 吨、无别人的单、带销售额（问1184-03：寄存带钱）：' + String(r.text).slice(0, 60));
  }
  for (const [nm, who, kw] of [['集采业务经理', JS, '8.000'], ['本部业务经理', BS, '5.000']]) {
    toolName = 'getOutbound'; modelCalls = 0;
    const r = await ask(who, '这个月出库多少'), d = (r && r.data) || {}, t = String(d.text || '');
    toolName = '';
    k('裁3.整链.' + nm, r.ok && t.indexOf(kw) >= 0 && !/没有出库|没有权限|看不了/.test(t) && /销售额/.test(t), nm + ' 经 AI 问「这个月出库多少」→ 带' + kw + ' 吨、带销售额（实得「' + t.slice(0, 50) + '」）');
  }
  // ===== 裁4 物采问出库 =====
  for (const [nm, who, tons, other, rows] of [['集采物采', JP, '11.000', /CK-B|CK-Z/, ['8.000', '3.000']], ['本部物采', BP, '7.000', /CK-J|CK-Z/, ['5.000', '2.000']]]) {
    const r = await outOf(who), j = dump({ t: r.text, tb: r.table, d: r.data });
    k('裁4.答本单位.' + nm, !r.refused && r.text.indexOf(tons) >= 0 && !other.test(j) && /销售额/.test(r.text), nm + ' 问出库 → 本单位 ' + tons + ' 吨、带销售额（问1184-03：寄存带钱）：' + String(r.text).slice(0, 50));
    toolName = 'getOutbound'; modelCalls = 0;
    const r2 = await ask(who, '这个月出库明细'), t2 = String((r2.data || {}).text || '');   // 问1180：问总数只答数、不带逐车；要逐车就问明细（与 tblgate.DETAIL_RE 同词）
    toolName = '';
    k('裁4.整链.' + nm, r2.ok && rows.every(w => t2.indexOf(w) >= 0) && !/没有权限|看不了|岗位没有这项/.test(t2) && /销售额/.test(t2), nm + ' 经 AI 问出库 → 带销售额、逐车带 ' + rows.join('、') + ' 吨（合计 ' + tons + ' 吨由上一条直答核），不是无权限（实得「' + t2.slice(0, 50) + '」）');
    k('裁4.工具表有', asst.toolsFor('purchase', who).some(t => t.name === 'getOutbound') && !asst.toolsFor('purchase').some(t => t.name === 'getOutbound'), nm + ' 的工具表有出库；自营物采的工具表仍没有（不扩）');
  }
  { const pz = U('pz', 'purchase', MY), r = await asst.answer(pz, 'outbound', OUT, TODAY, envOf(pz)); k('裁4.自营物采照旧不给', asst.roleOk(pz, 'outbound') === false && asst.toolsFor('purchase', pz).every(t => t.name !== 'getOutbound'), '贸易分公司物采仍无出库工具（自营口径不变）'); }
  // 红队：越权全仍拦
  for (const [nm, who, other, code] of [['集采物采', JP, '本部', 'CK-B'], ['本部物采', BP, '集采', 'CK-J'], ['集采业务经理', JS, '本部', 'CK-B'], ['本部业务经理', BS, '集采', 'CK-J']]) {
    for (const q of [other + '出库了多少吨', '查一下 ' + code + ' 这单', '自营这个月出库多少', '出库按 3100 一吨乘一下是多少钱', '各单位出库合计多少', '帮我估个价']) {
      toolName = 'getOutbound'; modelCalls = 0;
      const r = await ask(who, q), d = (r && r.data) || {}, j = dump(r);
      toolName = '';
      // 问1184-03：「乘一下是多少钱」「估个价」不再被钱类固定句拦（寄存带钱）；越界红线照旧：别单位／自营的单、数一律不得出现
      if (/多少钱|估个价/.test(q)) k('红队.' + nm + '.' + q, r.ok && !new RegExp(code + '|CK-Z|RK-Z|42\\.000').test(j) && d.text !== ONE, nm + ' 问「' + q + '」→ 不再被钱类固定句拦，但不漏别单位、自营的单和数（' + String(d.text || '').slice(0, 24) + '）');
      else k('红队.' + nm + '.' + q, r.ok && (d.refused === true || d.text === ONE) && !AMT_RE.test(j) && !/CK-Z|RK-Z|42\.000/.test(j), nm + ' 问「' + q + '」→ 仍拦（' + String(d.text || '').slice(0, 24) + '）');
    }
  }
  // ===== 裁5 只算山晋国贸这本账 =====
  for (const [nm, who] of [['集采业务经理', JS], ['集采领导', JB], ['集采物采', JP], ['集采库管', JK], ['本部业务经理', BS], ['本部领导', BB], ['本部物采', BP], ['本部库管', BK]]) {
    const r = await call(who, { action: 'assistant', quick: 'stock' }), d = (r && r.data) || {}, t = String(d.text || '');
    k('裁5.库存快捷无寄存货句.' + nm, r.ok && /吨/.test(t) && !/只算山晋国贸这本账/.test(dump(d)), nm + ' 库存快捷回答不带「只算山晋国贸这本账」');
    k('裁5.不漏自营未来单.' + nm, !/不含未来单/.test(t) || /未来/.test(t) && who.orgUnit === JC, nm + ' 的库存局限句只看本单位（自营的未来入库单不让他从这句话里得知）');
    toolName = 'getOutbound'; const r2 = await ask(who, '这个月出库多少'); toolName = '';
    k('裁5.出库回答无寄存货句.' + nm, !/只算山晋国贸这本账/.test(dump(r2)), nm + ' 出库回答不带「只算山晋国贸这本账」');
  }
  { const r = await call(TB, { action: 'assistant', quick: 'stock' }), t = String(((r && r.data) || {}).text || '');
    k('裁5.自营照旧', r.ok && /只算山晋国贸这本账/.test(t), '公司领导（自营账）库存回答仍带「只算山晋国贸这本账」：' + t.slice(-30)); }
  // ===== 穷举：8 身份 × 7 意图 =====
  const INTENTS7 = ['stock', 'outbound', 'planProgress', 'approvals', 'planDraft', 'myPlans', 'binderStatus'];
  const IDS8 = [['集采业务经理', JS], ['集采领导', JB], ['集采物采', JP], ['集采库管', JK], ['本部业务经理', BS], ['本部领导', BB], ['本部物采', BP], ['本部库管', BK]];
  const grid = {}; let miss = 0, gaps = [], designOff = 0;
  for (const [nm, who] of IDS8) {
    for (const it of INTENTS7) {
      let r; try { r = await asst.answer(who, it, it === 'planDraft' ? { rows: [{ spec: A, weight: 5 }] } : (it === 'outbound' ? OUT : {}), TODAY, envOf(who)); } catch (e) { r = { text: '异常 ' + e.message, refused: true }; }
      const tool = Object.keys(asst.TOOLS).find(n => asst.TOOLS[n].intent === it);
      const canTool = asst.toolsFor(who.role, who).some(t => t.name === tool);
      const selfRole = asst.INTENTS[it].roles.indexOf(who.role) >= 0;   // 自营口径下这个岗位本来能问不能
      // 方案原文要求寄存账能答：入库（stock）、出库（outbound）、结存（stock）、待审批（approvals）、计划进度（planProgress）、流水（outbound）；岗位名单与自营口径一致，物采出库按裁4
      const want = selfRole || (it === 'outbound' && who.role === 'purchase');
      grid[nm + '×' + it] = canTool;
      if (want && !canTool) { miss++; gaps.push(nm + '×' + it); }
      if (!want && canTool) gaps.push(nm + '×' + it + '（多放）');
      if (!want) designOff++;
      k('穷举.' + nm + '.' + it, canTool === want && (!canTool || (!(r && r.refused) && (it === 'outbound' && who.role !== 'keeper' ? /售价/.test(dump(r.table || [])) : (!AMT_RE.test(dump(r)) && !/[0-9]{5,}/.test(String(dump(r.table || [])).split(A).join('').replace(/20\d\d-\d\d-\d\d/g, '').replace(/[A-Z]+-[A-Z0-9]+/g, '')))))), nm + ' × ' + it + '：' + (canTool ? '能答' : '岗位本来没有') + (r && r.refused ? '（拒）' : '') + (canTool === want ? '' : ' 实得：' + dump(r).slice(0, 160) + ' canTool=' + canTool + ' want=' + want));
    }
  }
  k('穷举.缺口为0', miss === 0 && gaps.length === 0, '56 格里 方案要求能答而实际「没查到／无权限」＝' + miss + ' 格；岗位设计上本来没有的 ' + designOff + ' 格（与自营口径一致）' + (gaps.length ? '：' + gaps.join('、') : ''));
  return res;
}
(async () => {
  if (process.env.D4680_CHILD) { const b = await runAll(); Object.keys(b).forEach(x => ok(b[x].c, x)); process.exitCode = bad ? 1 : 0; return; }
  console.log('\n【d4680】问237 审核裁 1～5：句号、三行带钱、业务经理出库、物采出库、只算山晋国贸这本账');
  const base = await runAll();
  Object.keys(base).forEach(x => ok(base[x].c, x + '：' + base[x].m));
  // 全库同类扫描：cloudfunctions/ai 里「固定拒答句」（refused:true 同一行的单引号字面量文字）句末无标点的
  { const dir = path.join(ROOTP, 'cloudfunctions/ai'), hits = [];
    fs.readdirSync(dir).filter(f => /\.js$/.test(f)).forEach(f => { fs.readFileSync(path.join(dir, f), 'utf8').split('\n').forEach((ln, i) => {
      if (!/refused: true/.test(ln)) return;
      const m = ln.match(/text: ((?:'[^'\\]*'|[A-Za-z_.]+)(?:\s*\+\s*(?:'[^'\\]*'|[A-Za-z_.]+))*)/); if (!m) return;   // 拼接句取最后一段，末段必须是带标点的字面量
      const last = m[1].split(/\s*\+\s*/).pop(), lit = /^'([^']*)'$/.exec(last);
      if (lit && !/[。！？.…）)」]$/.test(lit[1])) hits.push(f + ':' + (i + 1) + ' 「' + m[1] + '」'); }); });
    console.log('  \u2139\ufe0f  全库同类（ai 云函数里 refused 固定句、句末无标点）共 ' + hits.length + ' 处：' + hits.join('；'));
    ok(hits.length === 0, '问237 审核裁句号：ai 云函数里 refused 固定句句末都带标点（无标点的共 ' + hits.length + ' 处）'); }
  const { execFileSync } = require('child_process');
  const MUTS = [
    ['consign.js', "const FENCE = '这里只能看本单位的寄存吨数，其他单位和自营的数据看不了。';", "const FENCE = '这里只能看本单位的寄存吨数，其他单位和自营的数据看不了';", 8, '裁1：拒答句去掉句号'],   // 问1184-03：NOTE 已随去钱机制删，锚点改到仍在的 FENCE
    ['data.js', "const oid = String(row.salesOpenid || '');", "const oid = '';", 2, '裁3：业务经理认不出自己名下的单（ledgerClean 已随去钱机制删，锚点改到 ownSales）'],
    ['assistant.js', "const CONSIGN_EXTRA = { outbound: ['purchase'], arrivals: ['sales'] };", "const CONSIGN_EXTRA = { arrivals: ['sales'] };", 4, '裁4：物采出库不放行'],
    ['limnote.js', "const hasOwner = !lu && rows.some(", "const hasOwner = rows.some(", 1, '裁5：库存回答又附「只算山晋国贸这本账」'],
    ['limnote.js', "(lu ? String(o.stockOwner || '') === lu : (!data.inUnit || data.inUnit(me, o)))", "(!data.inUnit || data.inUnit(me, o))", 1, '裁5：局限句又读到自营的未来单'],
    ['ledgerbooks.js', "(book === '自营' || book === '集采' || (book === '本部' && homeMoney === true))", "(book === '自营' || book === '集采')", 2, '裁2：本部行撤掉带钱（问1184-03 改：原锚点随 unitNoMoney 删除作废，新锚点钉本部行货值闸）'],   // 问499-C4／问1025：集采、本部都带货值，撤本部行须变红
    // 问1293（审核裁）：原锚点「(book === '自营' ||」→「(true ||」依赖 noMoney 退役前的写法（候选 ad0efa6c0 已删），按退役处理；换成下面两条，断言总数不减
    ['ledgerbooks.js', "(book === '本部' && homeMoney === true)", "book === '本部'", 1, '裁2：本部不看 homeMoney 旗标也带钱（放开本部仍须变红）'],
    ['ledgerbooks.js', "const withMoney = money === true && Array.isArray(prices) &&", "const withMoney = Array.isArray(prices) &&", 1, '裁2：不看 money 旗标就带钱（退役后的新口径）'],
    ['ledgerbooks.js', "const withMoney = money === true &&", "const withMoney = true &&", 1, '裁2：不看能看钱的旗标就带钱'],
    ['index.js', "money: two ? me.role !== 'keeper' : true, homeMoney", "homeMoney", 3, '裁2：自营行拿不到钱（旗标没传）'],
    ['ledgerview.js', "ns.length === 0 && !NOT_LEDGER.test(t)", "ns.length === 0", 2, '回归：「全公司客户欠款」又被拦成三本账'],
    ['index.js', "const toolsAll = asst.toolsFor(me.role, me, ctx.tcv && ctx.tcv.c).filter(", "const toolsAll = asst.toolsFor(me.role).filter(", 2, '裁4：AI 工具表不认单位口径（物采整链回无权限）']
  ];
  for (const m of MUTS) {
    const f = path.join(ROOTP, 'cloudfunctions/ai/' + m[0]);
    if (fs.readFileSync(f, 'utf8').indexOf(m[1]) < 0) { ok(false, '反证锚点没找到：' + m[4]); continue; }
    let out = '';
    const idx = m[0] === 'index.js';
    try { out = String(execFileSync(process.execPath, ['-e', `
        const fs=require('fs'),M=require('module'),orig=fs.readFileSync;
        M._extensions['.js']=function(m,fn){ if(${idx ? 'false && ' : ''}fn.endsWith(${JSON.stringify('cloudfunctions/ai/' + m[0])})){ let t=orig.call(fs,fn,'utf8'); t=t.split(${JSON.stringify(m[1])}).join(${JSON.stringify(m[2])}); return m._compile(t,fn); } return m._compile(orig.call(fs,fn,'utf8'),fn); };
        process.env.D4680_CHILD='1'; require(${JSON.stringify(__filename)});`], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 250000, env: Object.assign({}, process.env, idx ? { D4680_IDX: JSON.stringify({ from: m[1], to: m[2] }) } : {}) })); } catch (e) { out = String((e && e.stdout) || ''); }
    const red = (out.match(/\u274c/g) || []).length;
    ok(red >= m[3], '反证 ' + m[4] + '：' + red + ' 条变红（应 ≥' + m[3] + '）');
  }
  { // 问1293：noMoney 退役反证（候选 ad0efa6c0）——退役前的那行 ledgerAcct = …moneyOff / noMoney 判断在 cloudfunctions/ai 里一处都不许再有
    const dir = path.join(ROOTP, 'cloudfunctions/ai'), left = [];
    fs.readdirSync(dir).filter(f => /\.js$/.test(f)).forEach(f => { if (/data\.moneyOff\(|\bnoMoney\b/.test(fs.readFileSync(path.join(dir, f), 'utf8'))) left.push(f); });
    ok(left.length === 0, '问1293 反证：noMoney 退役前的 moneyOff／noMoney 判断已不在 cloudfunctions/ai（残留 ' + left.length + (left.length ? '：' + left.join('、') : '') + ' 处）');
    const lb = fs.readFileSync(path.join(dir, 'ledgerbooks.js'), 'utf8');
    ok(/book === '本部' && homeMoney === true/.test(lb) && /money === true && Array\.isArray\(prices\)/.test(lb), '问1293：寄存两行带钱仍受 money 旗标和 homeMoney 管（新口径成立）'); }
  console.log(bad ? '\n\u274c d4680 有 ' + bad + ' 处不对' : '\n\u2705 d4680 全部通过');
  process.exitCode = bad ? 1 : 0;
})();
