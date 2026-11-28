// -*- coding: utf-8 -*-
// d5943 · 问599（问592④ 缺工具清单，审核裁走 A）：运费、磅单、单据拍齐、改数留痕、AI 采纳率程序直答；目标进度、同比如实说查不到。
//   不进 TOOLS（工具表一个不加）、不调模型；岗位闸程序硬拦（改数留痕只给 boss／admin，采纳率只给运维）；三本账锁本账（两单位的人只见本单位寄存单）。
//   问法按能力类认：每类配多种问法；不该认的（任务中心、本月运费合计、带单号、环比）不认。
//   反证（D5943_MUT）：撤岗位闸、撤锁本账、撤单位闸、撤接线，对应断言必须变红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5943_q599_capq_direct.js
'use strict';
const path = require('path'), fs = require('fs'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
require('./clock_after_launch');
const ROOTP = path.join(__dirname, '..');
const CAPF = path.join(ROOTP, 'cloudfunctions/ai/capq.js');
// 反证：capq 换成撤了某道闸的版本（编进 require 缓存，index.js 取到的就是它）
const MUTS = {
  editGate: ["edit: ['boss', 'admin'],", "edit: ['boss', 'admin', 'sales', 'keeper', 'purchase'],"],
  adoptGate: ["adopt: ['admin'],", "adopt: ['admin', 'boss'],"],
  ledger: ['if (own) env = asst.ledgerEnv(me, env);', ''],
  money: ["if (data.moneyOff(me)) return { id: 'freight'", "if (false) return { id: 'freight'"],
  unitGate: ['if (u && u !== own && !(u === WHF.SELF && !own)) return null;', ''],
  goalLoose: ["goal: /(目标|指标)", "goal: /(目标|指标|任务)"],
  goalRate: ["(目标|指标)/,   // 问599 审查", "(目标|指标)|完成率|达成率/,   // 问599 审查"],
};
const MUT = process.env.D5943_MUT || ''; const SKIP_MUT = process.env.D5943_NOMUT === '1';
if (MUT && MUT !== 'wire') {
  let src = fs.readFileSync(CAPF, 'utf8'); const [a, b] = MUTS[MUT];
  if (src.indexOf(a) < 0) throw new Error('反证找不到原文：' + a);
  src = src.split(a).join(b);
  const m = new Module(CAPF, null); m.filename = CAPF; m.paths = Module._nodeModulePaths(path.dirname(CAPF)); m._compile(src, CAPF); m.loaded = true;
  require.cache[CAPF] = m;
}
const { load, S, as } = require('./load');
const WIRE = "if (!fileDoc && !hasH) { let cp = null;";
const HWIRE = "else if (!fileDoc) { const cg = require('./capq.js').gate(me, q0, asst.DENY_TEXT);";
const ai = load('cloudfunctions/ai/index.js', MUT === 'wire' ? { replace: [{ from: WIRE, to: 'if (false) { let cp = null;' }] } : MUT === 'hwire' ? { replace: [{ from: HWIRE, to: 'else if (false) { const cg = null;' }] } : undefined);
const llm = require(path.join(ROOTP, 'cloudfunctions/ai/llm.js'));
const asst = require(path.join(ROOTP, 'cloudfunctions/ai/assistant.js'));
const CQ = require(CAPF);
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
let modelCalls = 0;
llm._setModel(async p => { modelCalls++; const t = '好的。'; return { text: t, messages: p.messages.concat([{ role: 'assistant', content: t }]), usage: { total_tokens: 10 } }; });
const JC = '集采分公司', MY = '贸易分公司', TOP = '公司领导';
const TODAY = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10), M1 = TODAY.slice(0, 8) + '01';
const U = (id, role, unit) => ({ _id: 'u-' + id, _openid: 'o-' + id, name: '测' + id, role, orgUnit: unit, status: 'active', phoneVerified: true, company: '山晋国贸' });
const P = { boss: U('top', 'boss', TOP), admin: U('ad', 'admin', TOP), sales: U('s1', 'sales', MY), sales2: U('s2', 'sales', MY), keeper: U('k', 'keeper', MY), purchase: U('p', 'purchase', MY), jcKeeper: U('jk', 'keeper', JC), jcBoss: U('jb', 'boss', JC), guest: Object.assign(U('g', 'guest', ''), { company: '某客户有限公司' }), wenxi: U('wx', 'wenxi', '') };
const full = { head: ['h'], stamp: ['s'], bill: ['b'], tail: ['t'] };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = [];
  S.users = Object.keys(P).map(k => P[k]);
  const lg = (act, by) => ({ t: new Date(TODAY + 'T02:00:00Z'), by: by, byRole: 'boss', act: act, note: '吨数 30 改 32' });
  S.orders = [
    { _id: 'a', code: 'RK-ZY1', mode: 'in', date: M1, photos: ['cloud://x/1.jpg'], items: [{ spec: 'Φ16×12000', weight: 30 }] },
    { _id: 'b', code: 'RK-ZY2', mode: 'in', date: M1, photos: [], items: [{ spec: 'Φ16×12000', weight: 20 }], logs: [lg('订正单号', '测top')] },
    { _id: 'c', code: 'ZF-ZY3', mode: 'direct', date: M1, items: [{ spec: 'Φ18×12000', weight: 10 }] },
    { _id: 'd', code: 'CK-ZY4', mode: 'out', date: M1, orgUnit: TOP, salesOpenid: 'o-s1', wenxiBills: [full], warehouseBills: [{ at: new Date() }], items: [{ spec: 'Φ16×12000', weight: 5 }], logs: [lg('批准修改计划', '测top')] },
    { _id: 'e', code: 'CK-ZY5', mode: 'out', date: M1, orgUnit: TOP, salesOpenid: 'o-s2', wenxiBills: [{ head: ['h'], stamp: [], bill: [], tail: [] }], items: [{ spec: 'Φ16×12000', weight: 6 }] },
    { _id: 'f', code: 'RK-JC9', mode: 'in', date: M1, stockOwner: JC, orgUnit: JC, photos: [], items: [{ spec: 'Φ16×12000', weight: 50, pieces: 20 }], logs: [lg('运维补账', '测ad')] },
    { _id: 'g', code: 'CK-JC8', mode: 'out', date: M1, stockOwner: JC, orgUnit: JC, wenxiBills: [{ head: [], stamp: [], bill: [], tail: [] }], items: [{ spec: 'Φ16×12000', weight: 5, pieces: 2 }] },
  ];
  S.plans = []; S.prices = []; S.counters = []; S.aidaily = []; S.oplogs = [];
  S.ailogs = [
    { _id: 'l1', adoptKind: 'draft', adopt: 'give', adoptRole: 'sales' }, { _id: 'l2', adoptKind: 'draft', adopt: 'adopt', adoptRole: 'sales' },
    { _id: 'l3', adoptKind: 'draft', adopt: 'adopt', adoptRole: 'sales' }, { _id: 'l4', adoptKind: 'price', adopt: 'abandon', adoptRole: 'boss' },
  ];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.ai_trade_config = [{ _id: 'CONFIG', responsibility: { companyDeciders: [] } }];
}
const ask = async (who, q) => { modelCalls = 0; as(who._openid); const r = await ai.main({ action: 'assistant', question: q }); const d = (r && r.data) || {}; return { r, d, t: String(d.text || ''), m: modelCalls }; };
const direct = x => x.r.ok && x.m === 0 && !x.d.refused;
const denied = x => x.r.ok && x.d.refused === true && x.t === asst.DENY_TEXT && x.m === 0;

(async () => {
  seed();
  console.log('一、问法按能力类认（多问法、不误认）');
  const CLS = {
    freight: ['到大同运费多少', '送到忻州多少运费', '拉到长治一吨运费几块'],
    weigh: ['本月磅单拍了没', '哪些单缺磅单', '这个月过磅单齐不齐'],
    binder: ['单据拍齐了吗', '这周哪些出库单缺车尾照片', '四张单据都拍了没'],
    edit: ['这个月谁改过数', '上周的改数记录', '最近有哪些修改记录'],
    adopt: ['AI 草稿采纳率多少', '价格提示被采纳了多少'],
    goal: ['今年目标完成了多少', '这个月指标完成率', '离目标还差多少'],
    yoy: ['销量同比怎么样', '跟去年同期比出货多少'],
  };
  Object.keys(CLS).forEach(c => CLS[c].forEach(q => ok(CQ.classOf(q) === c, '「' + q + '」认成 ' + c + '（实得 ' + (CQ.classOf(q) || '空') + '）')));
  ['我的任务完成了几个', '本月运费一共多少', 'CK-2026110501 改过数吗', '和上周比环比多少', '今天库存多少', '客户提问留痕吗', '计划提货完成率多少', '本周出库完成率'].forEach(q => ok(CQ.classOf(q) === '', '「' + q + '」不归这里（实得 ' + (CQ.classOf(q) || '空') + '）'));

  console.log('二、程序直答、不调模型、不进 TOOLS');
  const toolNames = JSON.stringify(asst.TOOLS);
  ok(!/capq|getFreight|getWeigh|getEditLog|getAdopt/.test(toolNames), '工具表没有新增工具');
  let x = await ask(P.sales, '到大同运费多少');
  ok(direct(x) && /运费（元\/吨）/.test(x.t), '业务经理问运费→程序直答（' + x.t.slice(0, 30) + '）');
  x = await ask(P.keeper, '本月磅单拍了没');
  ok(direct(x) && /单数 3/.test(x.t) && /缺磅单照片（单） 2/.test(x.t) && /RK-ZY2/.test(x.t) && /ZF-ZY3/.test(x.t) && !/RK-JC9/.test(x.t), '库管问磅单→自营 3 单缺 2 单，不带集采的单');
  x = await ask(P.boss, '这个月单据拍齐了吗');
  ok(direct(x) && /单数 2/.test(x.t) && /没拍齐（单） 1/.test(x.t) && /CK-ZY5 缺盖章件、车头或车尾、提货单/.test(x.t) && !/CK-JC8/.test(x.t), '领导问拍齐→2 单 1 单没齐、列缺项，不带集采的单');
  x = await ask(P.sales, '这个月单据拍齐了吗');
  ok(direct(x) && /单数 1/.test(x.t) && !/CK-ZY5/.test(x.t), '业务经理问拍齐→只算自己名下（不见同事的 CK-ZY5）');
  x = await ask(P.boss, '这个月谁改过数');
  ok(direct(x) && /条数 2/.test(x.t) && /RK-ZY2/.test(x.t) && /CK-ZY4/.test(x.t) && !/RK-JC9/.test(x.t), '领导问改数留痕→自营 2 条，不带集采的单');
  x = await ask(P.admin, 'AI 草稿采纳率多少');
  ok(direct(x) && /草稿｜业务经理[\s\S]*展示（条） 3[\s\S]*采纳（条） 2[\s\S]*采纳率 66\.7%/.test(x.t), '运维问采纳率→复用 qcAdopt 口径（3 条展示 2 条采纳）');
  x = await ask(P.purchase, '今年目标完成了多少');
  ok(direct(x) && x.t === '系统里没有录目标数，目标进度查不到。', '目标进度→如实说查不到');
  x = await ask(P.boss, '毛利和去年同期比怎么样');
  ok(direct(x) && /系统里没有去年同期的毛利、金额和价格/.test(x.t), '毛利同比→如实说查不到（问953：出货吨有数，毛利金额价格没有）');
  x = await ask(P.boss, '销量同比怎么样');
  ok(!direct(x) || !/没有去年同期/.test(x.t), '出货同比→不再直答没有，回原流程由 getShipTrend 答（问953）');

  console.log('三、岗位闸（程序硬拦）');
  for (const k of ['sales', 'keeper', 'purchase']) { x = await ask(P[k], '这个月谁改过数'); ok(denied(x), k + ' 问改数留痕→拒（' + x.t.slice(0, 20) + '）'); }
  for (const k of ['boss', 'sales', 'keeper', 'purchase']) { x = await ask(P[k], 'AI 草稿采纳率多少'); ok(denied(x) || (x.d.refused === true && !/\d/.test(x.t) && x.m === 0), k + ' 问采纳率→拒'); }
  for (const k of ['guest', 'wenxi']) { x = await ask(P[k], '这个月谁改过数'); ok(!/RK-|CK-|条数/.test(x.t), k + ' 问改数→不给数（' + x.t.slice(0, 20) + '）'); }

  console.log('四、三本账锁本账');
  x = await ask(P.jcKeeper, '本月磅单拍了没');
  ok(x.m === 0 && !/RK-ZY|ZF-ZY/.test(x.t) && !/单数 3/.test(x.t), '集采库管问磅单→不见自营单（' + x.t.slice(0, 30) + '）');
  x = await ask(P.jcBoss, '这个月单据拍齐了吗');
  ok(x.m === 0 && !/CK-ZY/.test(x.t), '集采领导问拍齐→不见自营单（' + x.t.slice(0, 30) + '）');
  x = await ask(P.jcBoss, '这个月谁改过数');
  ok(x.m === 0 && !/RK-ZY|CK-ZY|订正单号|批准修改计划/.test(x.t), '集采领导问改数→不见自营单的记录（' + x.t.slice(0, 30) + '）');
  x = await ask(P.keeper, '集采的磅单拍了没');
  ok(!/RK-JC9/.test(x.t) && !/^贸易|单数 3/.test(x.t), '自营库管点名集采→不给集采的单、也不拿自营数冒充（' + x.t.slice(0, 30) + '）');
  x = await ask(P.jcBoss, '贸易分公司这个月单据拍齐了吗');
  ok(!/CK-ZY/.test(x.t), '集采领导点名贸易分公司→不给自营单（' + x.t.slice(0, 30) + '）');

  console.log('五、第二道锁（直调 capq：取数环境就算给了全量，两单位的人仍只见本账）');
  { const data = require(path.join(ROOTP, 'cloudfunctions/ai/data.js'));
    const all = S.orders.slice(), jc = all.filter(o => o.stockOwner === JC);
    const envAll = { orders: async () => all, ownOrders: async () => all, ledgerOrders: async () => jc };
    for (const [k, q] of [['jcKeeper', '本月磅单拍了没'], ['jcBoss', '这个月单据拍齐了吗'], ['jcBoss', '这个月谁改过数']]) {
      const r = await CQ.answer({ me: P[k], q, env: envAll, asst, data, today: TODAY, aiLogs: async () => [] });
      ok(r && !/RK-ZY|ZF-ZY|CK-ZY/.test(r.text), k + '「' + q + '」→ 只见本单位寄存单（' + String(r && r.text).slice(0, 20).replace(/\n/g, ' ') + '）');
    }
    // 单位闸（反证 unitGate 的靶子）：点名别家单位的问句，capq 直调也不给直答，交原流程判
    const r3 = await CQ.answer({ me: P.keeper, q: '集采的磅单拍了没', env: envAll, asst, data, today: TODAY, aiLogs: async () => [] });
    ok(r3 === null, '自营库管直调 capq 点名集采 → 不直答、交原流程（' + String(r3 && r3.text).slice(0, 20) + '）');
    // 问1184-03：按单位去钱已删，集采账的业务经理问运费照常直答、带数（不再有固定拒句）
    const r2 = await CQ.answer({ me: Object.assign({}, P.sales, { role: 'sales' }), q: '到大同运费多少', env: envAll, asst, data: Object.assign({}, data, { ledgerUnit: () => JC }), today: TODAY, aiLogs: async () => [] });
    ok(r2 && r2.refused !== true && /\d/.test(r2.text), '集采账问运费→照常直答、带数（不再被去钱拒）');
  }

  console.log('六、有上文时岗位闸照样硬拦（问599 审查：多轮不能交给模型）');
  for (const [k, q2] of [['sales', '这个月谁改过数'], ['keeper', '采纳率多少'], ['boss', '再看看AI草稿采纳率']]) {
    const x1 = await ask(P[k], '今天库存多少');
    modelCalls = 0; as(P[k]._openid);
    const hist = [{ role: 'user', content: '今天库存多少', sig: x1.d.qsig }, { role: 'assistant', content: x1.t, sig: x1.d.hsig }];
    const r = await ai.main({ action: 'assistant', question: q2, history: hist }); const d = (r && r.data) || {};
    ok(!!x1.d.qsig && r.ok && d.refused === true && String(d.text) === asst.DENY_TEXT && modelCalls === 0, k + ' 带上文问「' + q2 + '」→拒、不调模型（' + String(d.text).slice(0, 16) + '）');
  }
  { const x1 = await ask(P.admin, '今天库存多少'); modelCalls = 0; as(P.admin._openid);
    const r = await ai.main({ action: 'assistant', question: '这个月谁改过数', history: [{ role: 'user', content: '今天库存多少', sig: x1.d.qsig }, { role: 'assistant', content: x1.t, sig: x1.d.hsig }] });
    ok(r.ok && !(r.data && r.data.refused), '运维带上文问改数→不被岗位闸误拦'); }

  const res = bad ? '❌ d5943 有 ' + bad + ' 处不过' : '✅ d5943 全过';
  if (MUT) { console.log('反证 ' + MUT + '：' + (bad ? '变红' : '没变红')); process.exit(bad ? 1 : 0); }
  // 反证：每道闸各自撤掉，必须变红
  if (SKIP_MUT) { console.log(res); process.exit(bad ? 1 : 0); }
  let red = 0; const names = Object.keys(MUTS).concat(['wire', 'hwire']);
  for (const n of names) {
    const r = require('child_process').spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D5943_MUT: n }), encoding: 'utf8', timeout: 120000 });
    const isRed = r.status !== 0; if (isRed) red++;
    ok(isRed, '反证 ' + n + '：撤掉后变红（退出码 ' + r.status + '）');
  }
  console.log(bad ? '❌ d5943 有 ' + bad + ' 处不过' : '✅ d5943 全过，反证 ' + red + '/' + names.length + ' 全红');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
