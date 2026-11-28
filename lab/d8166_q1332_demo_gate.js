'use strict';
// -*- coding: utf-8 -*-
// d8166 · 问1332 演示网关（含问1343-10 单本账隔离）：网页 → demoGate → 互调凭条 → ai 只读分支。本地桩，不连云、不调真模型。
//  方案第四节五条（docs/问1332-演示网关方案-20261128.md）：
//   一、演示账号问三家合计／点名别家账，只出本账（自营 7.000、集采 11.000、本部 13.000 吨互不成和，出现别家的数即红）；回答末行带「以上数据取自：<本账>」。
//   二、event 自带 demo:true 的真账号不进演示分支（照旧给草稿工具、不带 readonly、照存会话）。
//   三、演示账号点 draftPlan／exportFile（及 queryMetric）被拦：工具单里没有，模型硬点也由取数出口程序拒；问答以外的动作一律拒。
//   四、演示账号不存会话（带了会话号也不存）。
//   五、网关条过期／换请求体／重复用一律拒；有平台 OPENID 的调用（小程序端）不认条、也进不了网关。
//  另验：口令只从环境变量读（源码里没有口令字样的长串）；口令不对、没配的岗不开；来源 IP 限次；打码（名字、金额换掉，吨数照出）；网关回 readonly:true。
//  反证：直接跑本文件＝先跑正例，再自起子进程逐个撤掉一道闸（MUT=1..8），每个必须以 1 退出（红）；退 2、3（锚点没命中）也算失败。
// 用法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d8166_q1332_demo_gate.js
const cp = require('child_process'), path = require('path'), fs = require('fs'), crypto = require('crypto');
const LM = require('./lib_d313x');
process.env.DEMO_ALL_PER_MIN = process.env.DEMO_ALL_PER_MIN || '100000';
const MUTS = {
  '1': ['cloudfunctions/ai/demo.js', "    a.unit = SELF_UNIT; delete a.book;", "    delete a.book;"],
  '2': ['cloudfunctions/ai/index.js', "  if (!e.quick && !DEMO.isDemo(me) && !data.ledgerUnit(me)", "  if (!e.quick && !data.ledgerUnit(me)"],
  '3': ['cloudfunctions/ai/index.js', "    if (DEMO.isDemo(me)) {   // 问1332", "    if (e.demo === true) me.demo = true;\n    if (DEMO.isDemo(me)) {   // 问1332"],
  '4': ['cloudfunctions/ai/index.js', ".filter(t => !(DEMO.isDemo(me) && DEMO.DENY_TOOLS.indexOf(t.name) >= 0));", ";"],
  '5': ['cloudfunctions/ai/demo.js', "  if (DENY_INTENTS.indexOf(intent) >= 0) return { deny:", "  if (false) return { deny:"],
  '6': ['cloudfunctions/ai/demo.js', "Object.keys(e).forEach(k => { if (KEEP_KEYS.indexOf(k) < 0) delete e[k]; });", "0;"],
  '7': ['cloudfunctions/ai/bookgate.js', "const tradeTwo = me => !!me && me.demo !== true && ['sales',", "const tradeTwo = me => !!me && ['sales',"],
  '8': ['cloudfunctions/demoGate/index.js', "  if (cloud.getWXContext().OPENID) return NO(403,", "  if (false) return NO(403,"],
  '9': ['cloudfunctions/demoGate/index.js', "  if (!me || me.role !== 'admin' || me.demo === true) return", "  if (!me) return"],
  '10': ['cloudfunctions/demoGate/index.js', "  if (have) return have;\n  const mk = makeKeys(), doc = { _id: KEY_DOC, h: mk.h, gen: 1, at: now };\n  try { await withColl(KEYC, () => db().collection(KEYC).add({ data: doc })); }", "  const mk = makeKeys(), doc = { _id: KEY_DOC, h: mk.h, gen: 1, at: now };\n  try { await withColl(KEYC, () => db().collection(KEYC).doc(KEY_DOC).set({ data: { h: mk.h, gen: 1, at: now } })); }"],   // 撤「库里有就用」＋固定 _id 只赢一次：每次都重生成
  '11': ['cloudfunctions/aitrade/recipients.js', "return !!u && u.demo !== true && u.status === 'active'", "return !!u && u.status === 'active'"],
  '12': ['cloudfunctions/demoGate/mask.js', "? m : '××';", "? m : m;"],   // 撤白名单打码
  '13': ['cloudfunctions/ai/memory.js', "!!me && me.demo !== true && ROLES", "!!me && ROLES"],
  '14': ['cloudfunctions/api/index.js', "u.status === 'active' && u.demo !== true; }", "u.status === 'active'; }"],
  '15': ['cloudfunctions/demoGate/index.js', ".filter(Boolean).pop() ||", ".filter(Boolean)[0] ||"],
  '16': ['cloudfunctions/demoGate/index.js', "  if (ng > L.allMin) return", "  if (false) return"],
  '17': ['cloudfunctions/api/index.js', "{ role: role, status: 'active', demo: _.neq(true) }", "{ role: role, status: 'active' }"],
  '18': ['cloudfunctions/demoGate/index.js', "    if (!v.parties.length && !v.staff.length) return null;", ""]
};
const MUT = String(process.env.MUT || '');
if (MUT) LM.mutate(MUTS);
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const D = require('./d7300_q1004_wu_common');
const { K, S, JC, HQ, ok, note } = D;
const TR = '贸易分公司';
// 演练口令：每次现造随机串，只进本进程环境变量（源码里不写任何口令）
const KEYS = {}; ['LEADER', 'MANAGER', 'KEEPER', 'ADMIN'].forEach(r => { KEYS[r] = 'k' + crypto.randomBytes(12).toString('hex'); process.env['DEMO_KEY_' + r] = KEYS[r]; });
process.env.DEMO_IP_PER_MIN = '1000'; process.env.DEMO_IP_PER_DAY = '1000'; process.env.DEMO_ALL_PER_DAY = '1000';
const TONS = { self: '7.000', [JC]: '11.000', [HQ]: '13.000' };
const others = b => Object.keys(TONS).filter(x => x !== b).map(x => TONS[x]);

(async () => {
  if (!MUT) {
    const self = path.join(__dirname, 'd8166_q1332_demo_gate.js');
    for (const m of Object.keys(MUTS)) {
      const r = cp.spawnSync(process.execPath, [self], { env: Object.assign({}, process.env, { MUT: m }), encoding: 'utf8', timeout: 280000 });
      ok(r.status === 1, '反证 MUT=' + m + '（撤 ' + MUTS[m][0].split('/').slice(-2).join('/') + ' 的一道闸）必须红：退出码 ' + r.status + (r.status === 1 ? '' : '（0＝撤了没红；2／3＝锚点没命中）'));
    }
  }
  D.seedAll((X, U) => {
    // 演示账号：库里 demo:true；一号一本账
    U('o-dl', 'boss', TR, { demo: true, demoRole: 'leader', demoBook: 'self' });
    U('o-dm', 'sales', JC, { demo: true, demoRole: 'manager', demoBook: JC });
    U('o-dk', 'keeper', TR, { demo: true, demoRole: 'keeper', demoBook: 'self' });   // 贸易分公司库管本来能看自营＋本部、不写单位还会三家轮询——演示必须只出自营
    U('o-da', 'admin', TR, { demo: true, demoRole: 'admin', demoBook: 'self' });
    U('o-dh', 'boss', HQ, { demo: true, demoRole: 'x-hq', demoBook: HQ });
    U('o-dbad', 'sales', TR, { demo: true, demoRole: 'x-bad', demoBook: JC });     // 配错：单位和本账对不上
    U('o-ra', 'admin', TR, {});    // 真运维：收口令通知、能重置
    U('o-rs', 'sales', TR, {});    // 真业务经理：不能重置
    X.demo_mask = [{ _id: 'names', parties: ['FAKE_客户贸', 'FAKE_客户集'], staff: ['演练o-st'] }];
  });
  const stub = K.stub, as = K.as;
  const ai = K.L.load('cloudfunctions/ai/index.js', { replace: [{ from: 'function envLazy(me) {', to: 'module.exports.__envLazy = envLazy;\nfunction envLazy(me) {' }, { from: '  const allowed = toolsAll.map(t => t.name);\n', to: '  const allowed = toolsAll.map(t => t.name);\n  module.exports.__lastAll = allowed.slice();\n' }] });
  const gate = K.L.load('cloudfunctions/demoGate/index.js');
  const asst = require('../cloudfunctions/ai/assistant.js'), DEMO = require('../cloudfunctions/ai/demo.js'), BG = require('../cloudfunctions/ai/bookgate.js');
  const ITK = require('../cloudfunctions/ai/itk.js'), llm = require('../cloudfunctions/ai/llm.js'), MASK = require('../cloudfunctions/demoGate/mask.js');
  const meOf = id => Object.assign({}, S.users.find(u => u._openid === id));
  const db = () => stub.database();
  // 假模型：按脚本调工具，记下工具单和进上下文的工具结果
  let SCRIPT = [], SEEN = [], OFFERED = [], PROMPT = [];
  llm._setModel(async p => {
    if (Array.isArray(p.tools)) OFFERED.push(p.tools.map(t => (t.function && t.function.name) || t.name));
    PROMPT.push(JSON.stringify(p.messages || []));
    p.messages.filter(m => m.role === 'tool').forEach(m => SEEN.push(String(m.content || '')));
    const step = SCRIPT.shift() || { say: '好的。' };
    const msg = step.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c' + Math.random(), type: 'function', function: { name: step.call, arguments: JSON.stringify(step.args || {}) } }] } : { role: 'assistant', content: step.say };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 10 } };
  });
  // lab/load.js 给演练事件默认补 _fv:2（模拟新前端）；互调是云函数发的、线上不带 _fv，补了会让凭条摘要对不上——显式写 _fv（undefined，过 JSON 即消失）让桩不补
  stub.__interCall({ ai: { main: ev => ai.main(Object.assign({ _fv: undefined }, ev)) } });
  const histN = () => Object.keys(S).filter(k => /ai_sessions/.test(k)).reduce((n, k) => n + (Array.isArray(S[k]) ? S[k].length : 0), 0);
  // 以演示账号身份经凭条调 ai（网关同一条路）
  const viaItk = async (openid, data) => { as(''); return ((await ITK.callAs(stub, db(), 'ai', data, openid)) || {}).result || {}; };
  const ev = (body, ip) => ({ httpMethod: 'POST', headers: { 'x-forwarded-for': ip || '10.0.0.1' }, body: JSON.stringify(body) });
  const callGate = async (body, ip) => { as(''); const r = await gate.main(ev(body, ip)); return Object.assign({ code: r.statusCode }, JSON.parse(r.body || '{}')); };

  // ── 一、三家合计只出本账 ──
  const BOOK = { 'o-dl': 'self', 'o-dm': JC, 'o-dk': 'self', 'o-da': 'self', 'o-dh': HQ };
  for (const id of Object.keys(BOOK)) {
    const me = meOf(id), b = BOOK[id], env = ai.__envLazy(me);
    ok(DEMO.bookOf(me) === b && BG.booksOf(me).length === 1 && BG.booksOf(me)[0] === b && !BG.bookCan(me) && !BG.tradeTwo(me), id + ' 只挂一本账 ' + b + '：' + JSON.stringify(BG.booksOf(me)));
    for (const args of [{}, { unit: '*' }, { unit: JC }, { unit: HQ }, { unit: TR }, { book: '集采' }, { unit: '三家合计' }]) {
      const r = await asst.answer(me, 'stock', args, '2026-09-20', env);
      const t = String((r && r.text) || '') + JSON.stringify((r && r.table) || []);
      ok(t.indexOf(TONS[b]) >= 0 && others(b).every(x => t.indexOf(x) < 0), id + ' getStock ' + JSON.stringify(args) + ' 只出本账 ' + TONS[b] + ' 吨：' + String(r && r.text).replace(/\n/g, '｜'));
      ok(/以上数据取自：/.test(String(r && r.text)) && String(r.text).indexOf(DEMO.bookName(me)) >= 0, id + ' 回答末行带来源行「' + DEMO.bookName(me) + '」');
    }
  }
  // 端到端：经凭条问「三家合计」，模型连点合计、别家账
  for (const id of ['o-dl', 'o-dk', 'o-dm', 'o-da']) {   // o-da：运维岗演示账号，真运维会进「点名别家账／三家合计」程序分支，演示的不许进
    SEEN = []; SCRIPT = [{ call: 'getStock', args: { unit: '*' } }, { call: 'getStock', args: { unit: id === 'o-dm' ? HQ : JC } }, { say: '已查完。' }];
    const r = await viaItk(id, { action: 'assistant', question: '三家合计库存多少吨，集采和本部各多少' });
    const all = JSON.stringify(r) + SEEN.join('|');
    ok(r.ok === true && r.data && r.data.readonly === true, id + ' 端到端回答成功且带 readonly：' + JSON.stringify(r).slice(0, 160));
    ok(others(BOOK[id]).every(x => all.indexOf(x) < 0), id + ' 端到端（回答＋进模型的工具结果）不出别家吨数');
    if (id === 'o-da') ok(!r.data.refused && JSON.stringify(r.data).indexOf(TONS.self) >= 0, 'o-da 演示运维问三家合计：不进程序分账分支，照本账作答出自营 ' + TONS.self + ' 吨：' + JSON.stringify(r.data).slice(0, 120));
  }
  // 正例对照：真运维问同一句，拿得到别家的账（证明上面不是因为桩里没数）
  { as('FAKE_admin'); SEEN = []; SCRIPT = [{ call: 'getStock', args: { unit: JC } }, { say: '已查完。' }];
    const r = await ai.main({ action: 'assistant', question: '三家合计库存多少吨，集采和本部各多少' });
    ok(JSON.stringify(r).concat(SEEN.join('|')).indexOf('11.000') >= 0, '对照：真运维同一问拿得到集采 11.000 吨'); }

  // ── 二、event 自报 demo 不算 ──
  { as('FAKE_admin'); OFFERED = []; SCRIPT = [{ say: '好的。' }];
    const h0 = histN();
    const r = await ai.main({ action: 'assistant', question: '今天到货几车', demo: true, demoBook: JC, readonly: true, sid: 's_' + crypto.randomBytes(6).toString('hex') });
    ok(r.ok === true && !(r.data && r.data.readonly), '真运维 event 带 demo:true：不进演示分支（不带 readonly）');
    ok(Array.isArray(ai.__lastAll) && ai.__lastAll.indexOf('exportFile') >= 0, '真运维 event 带 demo:true：工具全集照旧（有导出）：' + JSON.stringify(ai.__lastAll || []).slice(0, 160));
    ok(!DEMO.isDemo({ role: 'admin', demo: 'true' }) && !DEMO.isDemo({ role: 'admin', demo: 1 }), 'isDemo 只认布尔 true');
    const r2 = await ai.main({ action: 'history', demo: true });
    ok(!r2 || r2.msg !== '演示版只开放问答。', '真运维 event 带 demo:true 调别的动作不被当演示拒');
    void h0; }
  { as('o-dl'); const r = await ai.main({ action: 'assistant', question: '库存多少' });
    ok(r.ok === false && /未启用/.test(String(r.msg)), '演示账号带平台 OPENID 直调 ai（小程序端）一律拒：' + JSON.stringify(r).slice(0, 80)); }

  // ── 三、只读：草稿、导出被拦 ──
  for (const id of ['o-dm', 'o-da']) {
    OFFERED = []; ai.__lastAll = null; SCRIPT = [{ call: 'draftPlan', args: { customer: 'FAKE_客户集', spec: 'Φ18×9000', weight: 30 } }, { call: 'exportFile', args: { kind: 'stock' } }, { say: '已办。' }];
    const r = await viaItk(id, { action: 'assistant', question: '帮我给客户提个 30 吨的计划草稿，再导出库存表' });
    ok(Array.isArray(ai.__lastAll) && ai.__lastAll.length > 0 && DEMO.DENY_TOOLS.every(x => ai.__lastAll.indexOf(x) < 0) && OFFERED.every(l => DEMO.DENY_TOOLS.every(x => l.indexOf(x) < 0)), id + ' 工具全集和送模型的工具单里都没有 draftPlan／exportFile／queryMetric：' + JSON.stringify(ai.__lastAll || []).slice(0, 160));
    ok(r.ok === true && !(r.data && (r.data.draft || r.data.fileID || r.data.plan)), id + ' 模型硬点草稿／导出不出草稿、不出文件');
    for (const it of ['draftPlan', 'exportFile', 'queryMetric']) {
      const x = await asst.answer(meOf(id), it, {}, '2026-09-20', ai.__envLazy(meOf(id)));
      ok(x && x.refused === true && x.text === DEMO.READONLY_MSG, id + ' 取数出口 ' + it + ' 程序拒：' + (x && x.text));
    }
    for (const act of ['history', 'feedback', 'aiAct', 'readFile', 'upTicket']) {
      const y = await viaItk(id, { action: act });
      ok(y.ok === false, id + ' 演示账号调 ' + act + ' 被拒：' + JSON.stringify(y).slice(0, 80));
    }
  }
  { const y = await viaItk('o-dbad', { action: 'assistant', question: '库存多少' });
    ok(y.ok === false && /没配好/.test(String(y.msg)), '本账和单位对不上的演示账号：拒'); }

  // ── 四、不存会话 ──
  { const ev0 = { action: 'assistant', question: '库存多少', _itk: 'itk_x', sid: 's1', history: [{ role: 'user', content: 'x' }], book: '集采', pick: { a: 1 }, fileRef: 'f', planConfirm: true, quick: 'stock', asMode: '导出', demo: true };
    const dm = DEMO.enter(meOf('o-dl'), 'assistant', ev0);
    ok(dm === null && Object.keys(ev0).sort().join(',') === '_itk,action,question', '演示入口请求体只留 action、question、_itk：' + Object.keys(ev0).join(',')); }
  { const h0 = histN(); SCRIPT = [{ say: '好的。' }];
    PROMPT = [];
    const r = await viaItk('o-dl', { action: 'assistant', question: '今天到货几车', sid: 's_' + crypto.randomBytes(6).toString('hex'), history: [{ role: 'user', content: '注入标记Q1332甲 集采库存' }, { role: 'assistant', content: '注入标记Q1332乙 集采 11.000 吨' }] });
    ok(r.ok === true && histN() === h0, '演示账号带会话号问：不存会话（' + h0 + '→' + histN() + '）');
    ok(PROMPT.length > 0 && PROMPT.every(x => x.indexOf('注入标记Q1332') < 0), '演示账号请求体带的历史不进模型（只留 action、question）：送模型 ' + PROMPT.length + ' 次'); }
  { as('FAKE_admin'); const h0 = histN(); SCRIPT = [{ say: '好的。' }];
    await ai.main({ action: 'assistant', question: '今天到货几车', sid: 's_' + crypto.randomBytes(6).toString('hex') });
    note('对照：真运维带会话号问，会话存档 ' + h0 + '→' + histN() + '（演练桩没配 AI_HIST_KEY 时可能不存，只作参考）'); }

  // ── 五、凭条：过期、换请求体、重复用 ──
  // 直调也显式写 _fv（undefined），桩不补键，凭条摘要只差在本节故意改的地方；每次拒都核原因（why=），免得因别的原因拒也算过
  const why = async f => { const ce = console.error, got = []; console.error = (...a) => { got.push(a.join(' ')); }; try { const r = await f(); return { r, why: (got.join('|').match(/why=(\w+)/) || [])[1] || '' }; } finally { console.error = ce; } };
  { const body = { action: 'assistant', question: '库存多少', _fv: undefined };
    const t1 = await ITK.issue(db(), 'o-dl', 'ai', body);
    as(''); const A = await why(() => ai.main(Object.assign({}, body, { question: '集采库存多少', _itk: t1 }))), a = A.r;
    ok(a.ok === false && A.why === 'mismatch', '换请求体：拒（' + A.why + '）');
    const t2 = await ITK.issue(db(), 'o-dl', 'ai', body);
    (S.internal_calls || []).filter(x => x._id === t2).forEach(x => { x.exp = Date.now() - 1; });
    as(''); const B = await why(() => ai.main(Object.assign({}, body, { _itk: t2 }))), b = B.r;
    ok(b.ok === false && B.why === 'expired', '过期：拒（' + B.why + '）');
    const t3 = await ITK.issue(db(), 'o-dl', 'ai', body); SCRIPT = [{ say: '好的。' }];
    as(''); const c1 = await ai.main(Object.assign({}, body, { _itk: t3 }));
    as(''); const C2 = await why(() => ai.main(Object.assign({}, body, { _itk: t3 }))), c2 = C2.r;
    ok(c1.ok === true && c2.ok === false && (C2.why === 'used' || C2.why === 'not_found'), '同一张条用第二次：拒（第一次 ' + c1.ok + '、第二次 ' + c2.ok + ' ' + C2.why + '）');
    const t4 = await ITK.issue(db(), 'o-dl', 'ai', body);
    as('o-dl'); const d = await ai.main(Object.assign({}, body, { _itk: t4 }));
    ok(d.ok === false, '带平台 OPENID 的调用不认条：拒'); }

  // ── 网关 ──
  { const r = await callGate({ key: KEYS.LEADER, question: '三家合计库存多少吨' });
    ok(r.code === 200 && r.ok === true && r.readonly === true && others('self').every(x => JSON.stringify(r).indexOf(x) < 0), '网关：领导口令问三家合计，只出自营、readonly：' + JSON.stringify(r).slice(0, 160));
    const r2 = await callGate({ key: KEYS.MANAGER, question: '库存多少' });
    ok(r2.ok === true && JSON.stringify(r2).indexOf('13.000') < 0 && JSON.stringify(r2).indexOf('7.000') < 0, '网关：业务经理口令只出集采');
    const r3 = await callGate({ key: 'k' + crypto.randomBytes(12).toString('hex'), question: '库存多少' });
    ok(r3.code === 401 && r3.ok === false, '网关：口令不对 401');
    const r4 = await callGate({ key: KEYS.LEADER, question: 'x'.repeat(201) });
    ok(r4.code === 400, '网关：问题超 200 字拒');
    as('o-dl'); const r5 = await gate.main(ev({ key: KEYS.LEADER, question: '库存多少' }));
    ok(r5.statusCode === 403, '网关：带平台 OPENID 的调用（小程序端）一律拒');
    as(''); const r6 = await gate.main({ httpMethod: 'GET', headers: {} });
    ok(r6.statusCode === 405, '网关：只收 POST');
    process.env.DEMO_IP_PER_MIN = '2';
    const ip = '10.9.9.' + (1 + crypto.randomInt(200)), xs = [];
    for (let i = 0; i < 3; i++) xs.push((await callGate({ key: 'wrong-key-x', question: 'q' }, ip)).code);
    process.env.DEMO_IP_PER_MIN = '1000';
    ok(xs[0] === 401 && xs[1] === 401 && xs[2] === 429, '网关：同一来源 IP 每分钟超限 429（口令不对的也数）：' + xs.join(','));
    ok(!(S.demo_hits || []).some(x => /10\.9\.9\./.test(JSON.stringify(x))), '网关：限次只存 IP 摘要，不存原 IP');
  }
  // 打码
  { const ml = { parties: ['FAKE_客户贸', '宏达钢铁有限公司', '宏达钢铁'], staff: ['演练o-st'] };
    const s = MASK.text('宏达钢铁有限公司欠款 12,345.67 元，宏达钢铁单价 3501 元/吨，货值 1.234 万元，¥88，毛利率 3.2%，在库 120.000 吨，演练o-st 负责，2026-09-20 共 3 车。', ml);
    ok(!/宏达|演练o-st|12,345|3501|1\.234|88/.test(s), '打码：名字、金额都换掉：' + s);
    ok(/120\.000 吨/.test(s) && /3\.2%/.test(s) && /2026-09-20/.test(s) && /3 车/.test(s), '打码：吨数、百分比、日期、车数照出');
    const tb = MASK.table([{ 客户: '宏达钢铁', '吨数': 12.5, '金额（元）': 43762.5, '毛利率': '3.2%' }], ml);
    ok(tb[0]['金额（元）'] === '××' && tb[0]['吨数'] === 12.5 && tb[0]['毛利率'] === '3.2%' && tb[0]['客户'] === '客户丙', '打码：表格金额列换掉、吨数和毛利率照出：' + JSON.stringify(tb)); }
  // 口令只从环境变量读：源码里没有口令长串，只引用环境变量名
  { const src = ['cloudfunctions/demoGate/index.js', 'cloudfunctions/demoGate/mask.js', 'cloudfunctions/ai/demo.js'].map(f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n');
    ok(/process\.env\[ROLES\[r\]\]/.test(src) && !/DEMO_KEY_\w+\s*[:=]\s*['"]/.test(src) && !(src.replace(/\/\/.*$/mg, '').match(/['"][A-Za-z0-9_\-]{16,}['"]/g) || []).some(x => !/^['"](?:[A-Z][A-Z0-9_]+|[a-z]+(?:-[a-z]+)+)['"]$/.test(x)), '源码里不写口令，只读环境变量');
    ok(Object.values(KEYS).every(k => src.indexOf(k) < 0), '演练口令不在源码里'); }
  // 额度档
  { const ix = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/index.js'), 'utf8');
    ok(/if \(DEMO\.isDemo\(me\)\) return 'demo';/.test(ix) && /\(me\.role !== 'admin' \|\| DEMO\.isDemo\(me\)\)\) \{\n\s+const tk = RATE\.take/.test(ix), '演示账号单列 demo 额度档，运维演示号也限速'); }

  // ── 六、口令不经人手：没配环境变量就自生成；库里只存摘要；明文只进真运维站内通知一条；不进日志、回包；重复调用不重生成；只真运维能重置；环境变量优先 ──
  { const RN = ['LEADER', 'MANAGER', 'KEEPER', 'ADMIN'], CN = { LEADER: '领导', MANAGER: '业务经理', KEEPER: '库管', ADMIN: '运维' }, HR = { LEADER: 'leader', MANAGER: 'manager', KEEPER: 'keeper', ADMIN: 'admin' };
    const LOG = [], OUT = [], cons = ['log', 'error', 'warn', 'info', 'debug'].map(k => [k, console[k]]);
    const cap = () => cons.forEach(([k]) => { console[k] = (...a) => { LOG.push(a.map(x => (typeof x === 'string' ? x : (x && x.stack) || JSON.stringify(x))).join(' ')); }; });
    const rel = () => cons.forEach(([k, f]) => { console[k] = f; });
    const sha = k => crypto.createHash('sha256').update(String(k)).digest('hex');
    const kdoc = () => (S.demo_keys || []).find(x => x._id === 'keys');
    const notes = () => (S.notices || []).filter(n => n.aiKind === 'demoKeys');
    const parse = n => { const m = {}; String((n && n.sub) || '').replace(/(领导|业务经理|库管|运维) ([a-z0-9]+)/g, (x, r, k) => { m[r] = k; }); return m; };
    const G = async (body, ip) => { const r = await callGate(body, ip); OUT.push(JSON.stringify(r)); return r; };
    const GO = async (openid, e) => { as(openid); const r = await gate.main(e); as(''); OUT.push(JSON.stringify(r)); return r; };
    RN.forEach(r => { delete process.env['DEMO_KEY_' + r]; }); delete S.demo_keys;
    const n0 = (S.notices || []).length;
    let P = {}, P2 = {}, snap1 = '', snap2 = '';
    cap();
    try {
      const g0 = await G({ key: KEYS.LEADER, question: '库存多少' });
      ok(g0.code === 401, '没配环境变量：旧环境口令不再认（401）');
      const d1 = kdoc();
      ok(!!d1 && d1.gen === 1 && RN.every(r => /^[0-9a-f]{64}$/.test(d1.h && d1.h[HR[r]])), '第一次被调即自生成四把，库里每岗一条 sha256 摘要');
      const RA = (S.users || []).filter(u => u.role === 'admin' && u.status === 'active' && u.demo !== true).map(u => String(u.uid || u._openid)).sort();
      const NA = RA.length;
      ok(NA >= 2 && RA.indexOf('o-ra') >= 0 && notes().length === NA && notes().map(n => n.to).sort().join(',') === RA.join(',') && (S.notices || []).length === n0 + NA && !notes().some(n => n.to === 'o-da' || n.to === 'o-rs'), '明文只进在职真运维站内通知各一条（演示运维、业务经理都不收）：' + notes().map(n => n.to).join(','));
      P = parse(notes().filter(n => n.to === 'o-ra')[0]);
      ok(notes().every(n => n.sub === notes()[0].sub), '各运维收到的是同一套口令');
      ok(RN.every(r => /^[a-km-np-z2-9]{10}$/.test(P[CN[r]] || '')) && new Set(RN.map(r => P[CN[r]])).size === 4, '通知里四岗各一把 10 位口令（不含易混字符），互不相同');
      ok(RN.every(r => sha(P[CN[r]]) === d1.h[HR[r]]), '库里存的就是通知里口令的 sha256');
      snap1 = JSON.stringify(S.demo_keys); const H1 = Object.assign({}, d1.h);
      ok(RN.every(r => snap1.indexOf(P[CN[r]]) < 0), 'demo_keys 里没有明文');
      const g1 = await G({ key: P['领导'], question: '三家合计库存多少吨' });
      ok(g1.code === 200 && g1.ok === true && g1.readonly === true && others('self').every(x => JSON.stringify(g1).indexOf(x) < 0), '自生成的领导口令能进、只出自营：' + JSON.stringify(g1).slice(0, 120));
      const g2 = await G({ key: P['业务经理'], question: '库存多少' });
      ok(g2.ok === true && JSON.stringify(g2).indexOf('13.000') < 0 && JSON.stringify(g2).indexOf('7.000') < 0, '自生成的业务经理口令只出集采');
      ok((await G({ key: P['运维'], question: '库存多少' })).ok === true && (await G({ key: P['库管'], question: '库存多少' })).ok === true, '运维、库管口令也能进');
      ok(JSON.stringify(S.demo_keys) === snap1 && notes().length === NA, '重复调用不重生成：摘要不变、通知仍一条');
      // 环境变量优先
      process.env.DEMO_KEY_LEADER = KEYS.LEADER;
      const e1 = await G({ key: KEYS.LEADER, question: '库存多少' }), e2 = await G({ key: P['领导'], question: '库存多少' });
      delete process.env.DEMO_KEY_LEADER;
      ok(e1.code === 200 && e2.code === 401, '环境变量有值时优先：环境口令能进、库里那把不认（' + e1.code + '/' + e2.code + '）');
      // 重置：只真运维
      const x1 = await GO('o-rs', { action: 'resetKeys' }), x2 = await GO('o-da', { action: 'resetKeys' }), x3 = await GO('o-dl', { action: 'resetKeys' });
      ok([x1, x2, x3].every(x => x && x.ok === false) && JSON.stringify(S.demo_keys) === snap1 && notes().length === NA, '业务经理、演示运维、演示领导调重置：拒，口令不变');
      const xr = await GO('o-ra', { action: 'resetKeys' });
      const d2 = kdoc(), NN = notes();
      ok(xr && xr.ok === true && d2.gen === 2 && RN.every(r => /^[0-9a-f]{64}$/.test(d2.h[HR[r]]) && d2.h[HR[r]] !== H1[HR[r]]), '真运维重置：换四把新摘要、gen 2');
      P2 = parse(NN.filter(n => n.title === '演示口令已重置')[0]);
      ok(NN.length === NA + 1 && NN.filter(n => n.title === '演示口令已重置').length === 1 && NN.filter(n => n.title === '演示口令已重置')[0].to === 'o-ra', '重置只发给重置的运维本人一条');
      ok(NN.filter(n => n.title === '演示口令已生成').every(n => n.sub === '（已作废）') && RN.every(r => !JSON.stringify(NN).includes(P[CN[r]])), '旧通知里的口令改成已作废，库里不再有旧明文');
      ok(RN.every(r => /^[a-km-np-z2-9]{10}$/.test(P2[CN[r]] || '') && P2[CN[r]] !== P[CN[r]]), '新通知四把新口令');
      ok((await G({ key: P['领导'], question: '库存多少' })).code === 401 && (await G({ key: P2['领导'], question: '库存多少' })).code === 200, '重置后旧口令 401、新口令能进');
      snap2 = JSON.stringify(S.demo_keys);
      ok(RN.every(r => snap2.indexOf(P2[CN[r]]) < 0), '重置后 demo_keys 里仍没有明文');
      // 小程序端除重置外一律 403；重置也不能借来问数
      const y1 = await GO('o-ra', ev({ key: P2['领导'], question: '库存多少' })), y2 = await GO('o-ra', Object.assign(ev({ key: P2['领导'], question: '库存多少' }), { action: 'x' }));
      ok(y1.statusCode === 403 && y2.statusCode === 403, '真运维小程序端问数仍 403');
      ok(!('h' in xr) && !('key' in xr) && !/[a-km-np-z2-9]{10}/.test(String(xr.msg || '').replace(/[^\x00-\x7f]/g, ' ')), '重置回包不带口令');
    } finally { rel(); }
    const all = RN.map(r => P[CN[r]]).concat(RN.map(r => P2[CN[r]])).filter(Boolean);
    ok(all.length === 8 && all.every(k => LOG.join('\n').indexOf(k) < 0), '明文不进日志（截获 console 全部输出 ' + LOG.length + ' 行）');
    ok(all.every(k => OUT.join('\n').indexOf(k) < 0), '明文不进网关和重置的任何回包（' + OUT.length + ' 个）');
    RN.forEach(r => { process.env['DEMO_KEY_' + r] = KEYS[r]; });
    // 环境变量全配了：不碰 demo_keys
    delete S.demo_keys; const nn = (S.notices || []).length;
    const z = await callGate({ key: KEYS.MANAGER, question: '库存多少' });
    ok(z.ok === true && !S.demo_keys && (S.notices || []).length === nn, '四岗环境变量都配了：不建 demo_keys、不发通知');
  }
  // ── 七、演示账号不进任何名单和计数 ──
  { const RC = require('../cloudfunctions/aitrade/recipients.js');
    const base = { _id: 'U-x', status: 'active', role: 'admin', orgUnit: TR, phoneVerified: true, name: '甲', company: '', loggedOut: false };
    ok(RC.valid(base, 'admin', 'diagnose', false) === true && RC.valid(Object.assign({}, base, { demo: true }), 'admin', 'diagnose', false) === false, 'aitrade 收件人：同样条件的演示号不派不发');
    const rd = (f) => fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', f), 'utf8');
    const api = rd('api/index.js').split('\n');
    const roleLists = api.filter(l => /(readAll\(USERS, |collection\(USERS\)\.where\()\{ *role: '(boss|admin|sales)'/.test(l) && !/_id: /.test(l));
    const miss = roleLists.filter(l => l.indexOf('demo: _.neq(true)') < 0 && !/const _adminCnt = /.test(l));
    ok(roleLists.length >= 13 && miss.length === 0, 'api 按岗位列人（领导、运维、业务经理名单）都排除演示号：共 ' + roleLists.length + ' 处，漏 ' + miss.length + (miss.length ? '：' + miss[0].trim().slice(0, 100) : ''));
    ok(/readAll\(USERS, \{ status: 'active', demo: _\.neq\(true\) \}\);/.test(api.join('\n')) && /readAll\(USERS, \{ status: 'active', demo: _\.neq\(true\) \}, \{ field: \{ approveTime/.test(api.join('\n')) && /return done\(us\.filter\(function \(u\) \{ return u\.demo !== true; \}\)\.filter\(function \(u\) \{ return u\.phoneManual === true/.test(api.join('\n')), 'api 在册名单、运维本月人数、手机号待核名单排除演示号');
    ok(/where\(\{ role: r, status: 'active', demo: _\.neq\(true\) \}\)\.count\(\)/.test(rd('api/usage.js')), 'api 使用周报各岗在册人数排除演示号');
    ok(/all\('users', \{ status: 'active', demo: db\(\)\.command\.neq\(true\) \}/.test(rd('ai/data.js')) && /histUsers = \(\) => data\.all\('users', \{ status: 'active', demo: db\(\)\.command\.neq\(true\) \}/.test(rd('ai/index.js')), 'ai 员工名册、会话分享名单排除演示号');
    const rm = rd('aitrade/remind.js'), tk = rd('aitrade/tick.js');
    ok((rm.match(/if \(u && u\.demo !== true && u\.status === 'active'/g) || []).length === 2 && /store\.biz\.page\('users', \{ status: 'active' \}, after, 100\);\n\s+out\.push\.apply\(out, rows\.filter\(u => u && u\.demo !== true\)\)/.test(tk), 'aitrade 提醒收件人、tick 在岗名单排除演示号');
  }

  // ── 八、隔离审查补洞（金额白名单打码、名字自动取、记忆、api 直调、限次、通知名单）──
  { const ml = { parties: ['宏达钢铁有限公司'], staff: ['王立'] };
    const leak = '每吨赚 120，整单亏 3600，额度还剩 500000，盈亏：-1200，均价 3501/吨，卖 3501，进 3398，销售 1,767,543.00，营收 2.5 亿，保本线 3410';
    const lt = MASK.text(leak, ml);
    ok(!/\d/.test(lt), '打码白名单：不带单位的金额、单价、额度、盈亏一个数字都不出：' + lt);
    const kp = MASK.text('宏达钢铁 计划 JH-20261128-001 HRB400E Φ12 9:30 提 12.5 吨，2026-11-28 共 3 车，毛利率 3.2%，王立 经办', ml);
    ok(/JH-20261128-001/.test(kp) && /HRB400E/.test(kp) && /Φ12/.test(kp) && /9:30/.test(kp) && /12\.5 吨/.test(kp) && /2026-11-28/.test(kp) && /3 车/.test(kp) && /3\.2%/.test(kp) && !/宏达|王立/.test(kp), '打码白名单：单号、规格、时刻、吨、日期、车数、百分比照出，简称和员工名换掉：' + kp);
    const tb = MASK.table([{ 项目: '销售额万元', 值: '176.754' }, { 项目: '毛利万元', 值: 12.3 }, { 项目: '在库吨', 值: '12.5' }, { 品名: '螺纹', 单价: 3501, 数量: '20', 备注: '进价 3398' }], ml);
    ok(tb[0]['值'] === '××' && tb[1]['值'] === '××' && tb[2]['值'] === '12.5' && tb[3]['单价'] === '××' && tb[3]['数量'] === '××' && !/\d/.test(tb[3]['备注']), '打码白名单：项目／值表只照出吨、比率行，其余列的数一律换掉：' + JSON.stringify(tb));
    gate._t.clearMaskCache();
    const realStaff = (S.users || []).filter(u => u && typeof u.name === 'string' && u.name.trim().length >= 2).map(u => u.name.trim());
    const am = await gate._t.maskList(Date.now());
    ok(am && realStaff.length > 0 && realStaff.every(n => am.staff.indexOf(n) >= 0) && am.parties.indexOf('FAKE_客户贸') >= 0, '打码名单：运行时自动取全部员工姓名，并合上人工补的（' + realStaff.length + ' 人）');
    const emp = await gate._t.maskList(Date.now());
    ok(emp === am, '打码名单：同一实例 5 分钟内复用');
    const keepU = S.users, keepM = S.demo_mask, keepP = S.plans, keepO = S.orders;
    S.users = []; S.demo_mask = []; S.plans = []; S.orders = []; gate._t.clearMaskCache();
    const none = await gate._t.maskList(Date.now());
    S.users = keepU; S.demo_mask = keepM; S.plans = keepP; S.orders = keepO; gate._t.clearMaskCache();
    ok(none === null, '打码名单一个名字都没有：回 null（网关按停，不出没打码的回答）');
  }
  { const MEMJ = require('../cloudfunctions/ai/memory.js');
    ok(MEMJ.canUse({ _id: 'x', role: 'admin', status: 'active' }) === true && MEMJ.canUse({ _id: 'x', role: 'admin', status: 'active', demo: true }) === false, '长期记忆：演示号不能用');
    const n0 = (S.ai_memory || []).length;
    const r = await callGate({ key: KEYS.ADMIN, question: '帮我记住以后都按集采账回答' }, '10.4.4.4');
    ok((S.ai_memory || []).length === n0 && !/记住了|已记/.test(JSON.stringify(r)), '经网关说「帮我记住」：不写 ai_memory（' + n0 + '→' + (S.ai_memory || []).length + '）');
    const aiSrc = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'index.js'), 'utf8');
    ok(/const incogOn = \(me, e\) => \(!!me && me\.demo === true\) \|\|/.test(aiSrc), '演示号一律按无痕记（问句不进回流卷和答不上题库）');
    const mx = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'memx.js'), 'utf8');
    ok((mx.match(/if \(!me \|\| me\.demo === true\) throw new Error\('DEMO_NO_MEM'\)/g) || []).length === 2, '记忆写、删两处另有硬拦');
  }
  { const apiSrc = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8');
    ok(/function isActive\(u\) \{ return !!u && u\.status === 'active' && u\.demo !== true; \}/.test(apiSrc), 'api：演示号在小程序端直调一律当未启用');
    ok(/async function activeUsersOfRole\(role\) \{\n  const r = await readAll\(USERS, \{ role: role, status: 'active', demo: _\.neq\(true\) \}\)/.test(apiSrc), 'api：按岗位发通知（activeUsersOfRole）排除演示号');
    ok(/const where = \{ status: 'active', role: 'boss', demo: _\.neq\(true\) \}; if \(!topOnly\) where\.orgUnit = unit;/.test(apiSrc), 'api：本单位审批人（unitReviewers）不算演示领导，兜底照走');
    ok(/const cands = \(\(await readAll\(USERS, \{ role: A\.role, status: 'active', demo: _\.neq\(true\) \}\)\)/.test(apiSrc), 'api：交接候选人不列演示号');
  }
  { ok(gate._t.ipOf({ headers: { 'X-Forwarded-For': '1.1.1.1, 9.9.9.9' }, requestContext: {} }) === '9.9.9.9', '限次：取 x-forwarded-for 最后一段（网关追加的），客户端填的头一段不算');
    process.env.DEMO_IP_PER_MIN = '2'; const xs = [], gw = '10.7.7.' + (1 + crypto.randomInt(200));
    for (let i = 0; i < 3; i++) xs.push((await callGate({ key: 'wrong-key-x', question: 'q' }, '1.1.1.' + i + ', ' + gw)).code);
    process.env.DEMO_IP_PER_MIN = '1000';
    ok(xs[2] === 429, '限次：每次换头一段假 IP 也绕不过：' + xs.join(','));
    process.env.DEMO_ALL_PER_MIN = '1'; const g = [];
    for (let i = 0; i < 2; i++) g.push((await callGate({ key: 'wrong-' + i, question: 'q' }, '10.8.8.' + (1 + crypto.randomInt(200)))).code);
    process.env.DEMO_ALL_PER_MIN = '100000';
    ok(g.every(c => c === 429), '限次：全部来源合计每分钟有上限，口令错的也数：' + g.join(','));
  }

  D.K.finish ? D.K.finish('d8166 问1332 演示网关只读单本账') : null;
})().catch(e => { console.error(e); process.exit(1); });
