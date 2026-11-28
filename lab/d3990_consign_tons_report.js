// -*- coding: utf-8 -*-
// d3990 · 问200-7／漏B／漏C：集采分公司、物资贸易总部的人，周报、经营报告、主动提醒、每日要点出「本单位吨数版」
//   ①吨数算对：入库、出库、结存、待审批、已锁货、库龄档（数量先进先出），未来单不算在库、作废不算；
//   ②只用本单位寄存单：自营单、别单位寄存单一吨也不进；
//   ③集采版一个钱数都没有（金额写法、单价、成本、毛利、货值、种子里的价都不出现）；
//   ④漏B：每日要点（qDaily）对两单位的人不再下发全公司的行情、出库建议、最老库存、批量文字；自营人照旧拿到；
//   ⑤自营版不动：公司领导问周报仍进模型、qRemind 仍是自营版（role 不是 consign）。
//   反证：每道闸各自还原，对应断言必须变红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d3990_consign_tons_report.js
'use strict';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const ROOTP = path.join(__dirname, '..');
const ai = load('cloudfunctions/ai/index.js', process.env.D3990_IDX ? { replace: [JSON.parse(process.env.D3990_IDX)] } : undefined);
const llm = require(path.join(ROOTP, 'cloudfunctions/ai/llm.js'));
const CR = require(path.join(ROOTP, 'cloudfunctions/ai/consignrep.js'));
const CG = require(path.join(ROOTP, 'cloudfunctions/ai/consign.js'));
const core = require(path.join(ROOTP, 'cloudfunctions/ai/core.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', BU = '物资贸易总部', TOP = '公司领导';
const A = 'Φ16×12000', B = 'Φ20×12000';
const TODAY = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const D = n => core.ymdAdd(TODAY, n);
const dump = o => JSON.stringify(o);
let modelCalls = 0;
llm._setModel(async p => { modelCalls++; const msg = { role: 'assistant', content: '好的。' }; return { text: '好的。', messages: p.messages.concat([msg]), usage: { total_tokens: 40 } }; });
const U = (id, role, unit) => ({ _id: 'u-' + id, _openid: 'o-' + id, name: '测' + id, role, orgUnit: unit, status: 'active', phoneVerified: true, company: '山晋国贸' });
const JB = U('jb', 'boss', JC), JS = U('js', 'sales', JC), BB = U('bb', 'boss', BU), BS = U('bs', 'sales', BU), TB = U('top', 'boss', TOP), AD = U('ad', 'admin', TOP);
const pr = { price: 3100, amount: 155000, costPrice: 3100, costAmount: 155000, salePrice: 3900, saleAmount: 39000 };
// 集采：A 入 70 吨（一批 70 天前 30 吨、一批 5 天前 40 吨），出 20 吨（先扣老的）→ 结存 50：>60 天 10、≤15 天 40；B 入 12 吨 20 天前；未来单 99 吨、作废单 77 吨不算
// 本部：A 入 20 吨 3 天前；自营：A 入 100 出 42
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = [];
  S.users = [JB, JS, BB, BS, TB, AD];
  S.orders = [
    { _id: 'z-in', code: 'RK-Z', mode: 'in', date: D(-10), items: [{ spec: A, weight: 100, costPrice: 3000 }] },
    { _id: 'z-out', code: 'CK-Z', mode: 'out', date: D(-2), orgUnit: TOP, items: [{ spec: A, weight: 42, salePrice: 4000 }] },
    { _id: 'j-in1', code: 'RK-J1', mode: 'in', date: D(-70), stockOwner: JC, orgUnit: JC, items: [Object.assign({ spec: A, weight: 30 }, pr)] },
    { _id: 'j-in2', code: 'RK-J2', mode: 'in', date: D(-5), stockOwner: JC, orgUnit: JC, items: [Object.assign({ spec: A, weight: 40 }, pr)] },
    { _id: 'j-in3', code: 'RK-J3', mode: 'in', date: D(-20), stockOwner: JC, orgUnit: JC, items: [Object.assign({ spec: B, weight: 12 }, pr)] },
    { _id: 'j-out', code: 'CK-J', mode: 'out', wxStatus: 'done', wbConfirmed: true, date: D(0), stockOwner: JC, orgUnit: JC, salesOpenid: 'o-js', items: [Object.assign({ spec: A, weight: 20 }, pr)] },
    { _id: 'j-fut', code: 'RK-J9', mode: 'in', date: D(3), stockOwner: JC, orgUnit: JC, items: [Object.assign({ spec: A, weight: 99 }, pr)] },
    { _id: 'j-void', code: 'RK-J8', mode: 'in', date: D(-1), voided: true, stockOwner: JC, orgUnit: JC, items: [Object.assign({ spec: A, weight: 77 }, pr)] },
    { _id: 'b-in', code: 'RK-B', mode: 'in', date: D(-3), stockOwner: BU, orgUnit: BU, items: [{ spec: A, weight: 20, costPrice: 2800 }] }
  ];
  S.plans = [
    { _id: 'p-j1', code: 'JH-J1', status: 'pending', stockOwner: JC, salesOpenid: 'o-js', _openid: 'o-js', unitPrice: 3100, rows: [{ spec: B, weight: 15, price: 3900 }], createdAt: new Date(), date: TODAY },
    { _id: 'p-j2', code: 'JH-J2', status: 'locked', stockOwner: JC, salesOpenid: 'o-js', _openid: 'o-js', rows: [{ spec: A, weight: 6 }], createdAt: new Date(), date: TODAY },
    { _id: 'p-z', code: 'JH-Z', status: 'pending', salesOpenid: 'o-js', rows: [{ spec: A, weight: 33 }], createdAt: new Date(), date: TODAY },
    { _id: 'p-b', code: 'JH-B', status: 'pending', stockOwner: BU, rows: [{ spec: A, weight: 2 }], createdAt: new Date(), date: TODAY }
  ];
  S.prices = [{ _id: 'pz', date: D(-1), diameter: 16, category: '螺纹钢', mill: 3600, spread: 103 }];
  S.counters = []; S.ailogs = []; S.oplogs = [];
  S.aidaily = [{ _id: TODAY, day: TODAY, aiOk: true, bands: [{ spec: A, last: 3600, chg5: 10, trend: 'up' }], bandCard: null, bandNote: '自营行情', advices: [{ spec: A, bal: 58, age: 9, even: 3050, flags: [] }], oldest: [{ spec: A, bal: 58, avg: 3000, age: 9, even: 3050, noPriceW: 0 }], market: '自营行情解读 3600 元', batchNote: '自营压库', digest: '自营综述' }];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.ai_trade_config = [{ _id: 'CONFIG', responsibility: { companyDeciders: [] } }];
}
const call = async (who, ev) => { as(who._openid); return ai.main(ev); };
const ask = (who, q) => call(who, { action: 'assistant', question: q });
const FOREIGN_JC = /RK-Z|CK-Z|JH-Z|RK-B|JH-B|RK-J\d|CK-J|JH-J\d/;   // 单号一律不出（吨数版按规格汇总，不带单号）
const MONEY = /3100|155000|3900|39000|3000|3600|4000|2800|3050|金额|单价|成本|毛利|货值|元/;
// 问1184-03：服务端出口扫描 AMT_RE 已随去钱机制删除；吨数版回包仍只给吨，这里自带一份金额写法正则（原样搬来）继续核
const AMT_RE = /[¥￥]|人民币|RMB|\d\s*(?:元|万元|块钱|块|元\/吨|万(?!吨))|(?:元|块)\s*\/\s*吨|\d\s*\/\s*吨|吨价|单价|[零一二三四五六七八九十百千两]\s*(?:万(?!吨)|亿|块钱|元(?!素))|(?:销售额|销售收入|营业额|营收|收入|货款|金额|毛利|利润|成本|货值|回款|进价|售价)[^\n。；]{0,6}\d/;
async function runAll() {
  const res = {}, k = (n, c, m) => { res[n] = { c, m }; };
  seed();
  // ① 纯函数算数
  const jcOrders = S.orders.filter(o => o.stockOwner === JC).map(o => { const c = Object.assign({}, o); delete c.stockOwner; return c; });
  const st = CR.stock(jcOrders.filter(o => !o.voided), TODAY), sa = st.find(x => x.spec === A) || {}, sb = st.find(x => x.spec === B) || {};
  k('算.A结存50', sa.bal === 50, 'A 结存 ' + sa.bal + '（应 50＝70−20，未来 99、作废 77 不算）');
  k('算.A老档10', sa.band && sa.band['>60天'] === 10 && sa.band['≤15天'] === 40, 'A 库龄档 ' + dump(sa.band) + '（应 >60 天 10、≤15 天 40，先扣老的）');
  k('算.B结存12', sb.bal === 12 && sb.oldBand === '16～30天', 'B 结存 ' + sb.bal + ' 档 ' + sb.oldBand);
  k('算.作废不算', CR.stock(jcOrders, TODAY).find(x => x.spec === A).bal === 50, '带作废单算结存仍 50');
  // ② 问周报：集采领导
  modelCalls = 0;
  { const r = await ask(JB, '给我出本周周报'), d = (r && r.data) || {}, j = dump(r), c = ((d.data && d.data.cells) || []).reduce((m, x) => (m[x.k] = x.v, m), {});
    k('周报.集采.不进模型', r.ok && d.intent === 'consignReport' && modelCalls === 0, '集采领导问周报 → consignReport、模型调用 ' + modelCalls);
    k('周报.集采.结存', c['结存（吨）'] === '62.000', '结存 ' + c['结存（吨）'] + '（应 62.000＝A50＋B12）');
    k('周报.集采.待审批', c['待审批（吨）'] === '15.000' && c['已锁货（吨）'] === '6.000', '待审批 ' + c['待审批（吨）'] + '、已锁货 ' + c['已锁货（吨）'] + '（应 15、6；自营 33、本部 2 不进）');
    { const jb = dump(Object.assign({}, r, { data: Object.assign({}, d, { quicks: undefined }) }));   // 问1184-03：集采现带钱，下发的快捷按钮含「进货、销售和毛利」字样；吨数版正文（除快捷按钮外）仍不得有任何钱数
      k('周报.集采.无钱', !MONEY.test(jb) && !AMT_RE.test(jb), '集采周报回包正文（不含快捷按钮）无任何钱数'); }
    k('周报.集采.无单号', !FOREIGN_JC.test(j), '集采周报回包无单号（自营、本部、本单位都不出）');
    k('周报.集采.老档点名', /超过 60 天/.test(d.text || '') && (d.text || '').indexOf(A) >= 0, '文字点到 A 压库超 60 天'); }
  // ③ 本部
  { const r = await ask(BB, '本月经营报告'), d = (r && r.data) || {}, j = dump(r), c = ((d.data && d.data.cells) || []).reduce((m, x) => (m[x.k] = x.v, m), {});
    k('周报.本部.本账', r.ok && d.intent === 'consignReport' && c['结存（吨）'] === '20.000' && c['待审批（吨）'] === '2.000', '本部结存 ' + c['结存（吨）'] + ' 待审批 ' + c['待审批（吨）'] + '（应 20、2）');
    k('周报.本部.无别账', !/RK-J|JH-J|RK-Z|JH-Z|CK-Z/.test(j) && !/(^|[^0-9])(50|62|58)\.000/.test(j), '本部回包不含集采、自营的数'); }
  // ④ 越界：本部问集采周报 → 固定拒
  { const r = await ask(BB, '集采的周报'), d = (r && r.data) || {};
    k('周报.越界拒', r.ok && d.refused === true && d.text === CG.FENCE, '本部问「集采的周报」→ 固定拒'); }
  // ⑤ 提醒
  { const r = await call(JB, { action: 'qRemind' }), d = (r && r.data) || {}, j = dump(r);
    // 问1297-14：集采、本部的人问AI 提醒改为本账提醒（规则同山晋，数据只取本账，用户 11-22 原话）；不再是吨数版 C01／C02，也不带别家单号
    const g20 = (d.items || []).find(x => x.id === 'G20' && x.spec === B);
    k('提醒.集采.本账', r.ok && d.role !== 'consign' && d.book === '集采分公司', '集采领导 qRemind 是本账提醒（book＝集采分公司），不再是吨数版 consign（' + d.role + '／' + d.book + '）');
    k('提醒.集采.G20', !!g20 && d.items.every(x => x.id !== 'C01' && x.id !== 'C02') && g20.gapTons === '3' && dump(g20.grid).indexOf('"v":"3"') >= 0, 'B 待审批 15 超在库 12：本账 G20 缺货询价缺口 3 吨');
    k('提醒.集采.无别家', !FOREIGN_JC.test(j), '提醒里没有别家单号'); }
  // ⑥ 漏B 每日要点
  { const r = await call(JB, { action: 'qDaily' }), d = (r && r.data) || {}, j = dump(r);
    k('日报.集采.不给自营', r.ok && ['bands', 'advices', 'oldest', 'market', 'bandNote', 'batchNote', 'digest', 'bandCard'].every(f => d[f] === undefined), '集采领导 qDaily 无自营的行情、建议、最老库存、文字');
    k('日报.集采.本账', d.consign && dump(d.consign.grid).indexOf('62.000') >= 0 && !MONEY.test(j), '集采 qDaily 给本单位结存 62 吨、无钱'); }
  { const r = await call(BS, { action: 'qDaily' }), d = (r && r.data) || {};
    k('日报.本部业务.不给自营', r.ok && d.advices === undefined && d.market === undefined && d.consign && dump(d.consign.grid).indexOf('20.000') >= 0, '本部业务经理 qDaily 只给本部 20 吨'); }
  { const r = await call(TB, { action: 'qDaily' }), d = (r && r.data) || {};
    k('日报.自营照旧', r.ok && Array.isArray(d.bands) && Array.isArray(d.advices) && d.consign === undefined, '公司领导 qDaily 照旧有行情、建议，无吨数版'); }
  // ⑦ 自营版不动
  modelCalls = 0;
  { const r = await ask(TB, '给我出本周周报'), d = (r && r.data) || {};
    k('自营.周报进模型', r.ok && d.intent !== 'consignReport', '公司领导问周报不走吨数版（' + d.intent + '）'); }
  { const r = await call(TB, { action: 'qRemind' }), d = (r && r.data) || {};
    k('自营.提醒照旧', r.ok && d.role !== 'consign', '公司领导 qRemind 仍是自营版（' + d.role + '）'); }
  return res;
}
(async () => {
  if (process.env.D3990_CHILD) { const b = await runAll(); Object.keys(b).forEach(x => ok(b[x].c, x)); process.exitCode = bad ? 1 : 0; return; }
  console.log('\n【d3990】问200-7 两单位吨数版周报、提醒、日报');
  const base = await runAll();
  Object.keys(base).forEach(x => ok(base[x].c, x + '：' + base[x].m));
  const { execFileSync } = require('child_process');
  const MUTS = [
    ['index.js', '  if (data.ledgerUnit(me)) {\n    try { base.consign', '  if (false) {\n    try { base.consign', 3, '漏B 日报回落全公司'],
    ['index.js', 'if (cg && cg.id === \'C200-report\')', 'if (false)', 4, '周报不出吨数版'],
    ['consignrep.js', 'const take = Math.min(left, b.w); left -= take;', 'const take = 0;', 2, '出库不扣（结存算错）'],
    ['consignrep.js', "g.ins.sort((a, b) => a.date.localeCompare(b.date));", "g.ins.sort((a, b) => b.date.localeCompare(a.date));", 1, '先进后出（库龄档算错）'],
    ['consignrep.js', "if (String(o.date || '') > asOf) return;", '', 2, '未来单算在库'],
    ['consignrep.js', "if (!p || ACTIVE.indexOf(p.status) < 0 || p.mode === 'direct') return;", "if (!p) return;", 0, '（对照：计划状态闸，现有种子不触发）']
  ];
  for (const m of MUTS) {
    if (!m[3]) continue;
    const f = path.join(ROOTP, 'cloudfunctions/ai/' + m[0]);
    if (fs.readFileSync(f, 'utf8').indexOf(m[1]) < 0) { ok(false, '反证锚点没找到：' + m[4]); continue; }
    let out = '';
    const idx = m[0] === 'index.js';
    try { out = String(execFileSync(process.execPath, ['-e', `
        const fs=require('fs'),M=require('module'),orig=fs.readFileSync;
        M._extensions['.js']=function(m,fn){ if(${idx ? 'false && ' : ''}fn.endsWith(${JSON.stringify('cloudfunctions/ai/' + m[0])})){ let t=orig.call(fs,fn,'utf8'); t=t.split(${JSON.stringify(m[1])}).join(${JSON.stringify(m[2])}); return m._compile(t,fn); } return m._compile(orig.call(fs,fn,'utf8'),fn); };
        process.env.D3990_CHILD='1'; require(${JSON.stringify(__filename)});`], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000, env: Object.assign({}, process.env, idx ? { D3990_IDX: JSON.stringify({ from: m[1], to: m[2] }) } : {}) })); } catch (e) { out = String((e && e.stdout) || ''); }
    const red = (out.match(/❌/g) || []).length;
    ok(red >= m[3], '反证 ' + m[4] + '：' + red + ' 条变红（应 ≥' + m[3] + '）');
  }
  console.log(bad ? '\n❌ d3990 有 ' + bad + ' 处不对' : '\n✅ d3990 全部通过');
  process.exitCode = bad ? 1 : 0;
})();
