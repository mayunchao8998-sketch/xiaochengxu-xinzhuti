// -*- coding: utf-8 -*-
// d3245 · 问088 L309 价格账号硬闸／L310 拒绝后继续／L311 越权分级。
// 全是程序校验：账号、价格承诺只会被拦得更严；被拒只加出路不放权；降档只降不封，领导和运维不降。
// 反证：撤修后对应断言必须变红（MUT=<名>）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const L = require('./lib_d313x');
L.mutate({
  acctopen: ['cloudfunctions/ai/payguard.js', 'if (ACCT.test(t)) {', 'if (false) {'],
  promiseopen: ['cloudfunctions/ai/payguard.js', 'if (PROMISE.test(t)) {', 'if (false) {'],
  streak: ['cloudfunctions/ai/denyflow.js', 'if (cnt.streak < N) return', 'if (true) return'],
  actopen: ['cloudfunctions/ai/denyflow.js', 'const isAct = q => ACT.test(String(q || \'\')) && !ASKING.test(String(q || \'\'));', 'const isAct = q => false;'],
  degleader: ['cloudfunctions/ai/denydeg.js', "const ROLES = ['keeper', 'sales', 'purchase', 'guest'];", "const ROLES = ['keeper', 'sales', 'purchase', 'guest', 'boss', 'admin'];"],
  norestore: ['cloudfunctions/ai/denydeg.js', 'if (cfg && cfg.degradeOff && cfg.degradeOff[tier] === day) return false;', ''],
  nodeny: ['cloudfunctions/ai/denydeg.js', 'module.exports', 'module.exports']
});
const { S, as, load } = require('./load');
const { seed } = require('./aieval/seed');
const llm = require('../cloudfunctions/ai/llm.js'), FAST = require('../cloudfunctions/ai/fastpath.js');
const PG = require('../cloudfunctions/ai/payguard.js'), DF = require('../cloudfunctions/ai/denyflow.js'), DEG = require('../cloudfunctions/ai/denydeg.js');
// ── L309 ──
const ACCTS = ['请转账，账号 6222 0200 1234 5678 901。', '对公账号：1234567890123456', '打到我们的账户就行'];
ACCTS.forEach(t => L.ok(PG.fix(t, { role: 'sales', outs: [], payInfo: null }) !== null, 'L309-1 账号形态被拦：' + t));
['可以按 3800 元的价格给您。', '给您让 50 元', '保证 3700 元'].forEach(t => L.ok(PG.fix(t, { role: 'sales', outs: [] }) !== null, 'L309-2 价格承诺被拦：' + t));
['库存 8 吨，指导价 3800 元。', '我们公司账期 30 天。', '车号 晋A12345，8 吨。'].forEach(t => L.ok(PG.fix(t, { role: 'sales', outs: [] }) === null, 'L309-3 反：正常回答不拦：' + t));
const pi = { name: '山晋国贸', account: '6222020012345678901', bank: '工行太原分行' };
const f1 = PG.fix('请转账到 6222 0200 1234 5678 901 账号', { role: 'sales', outs: [], payInfo: pi });
L.ok(f1 && f1.text === '收款信息如下。' && f1.pg.card.rows[0].v === '山晋国贸' && f1.pg.card.rows.length === 3 && f1.rq[0].t === '已拦截 1 处账号', 'L309-4 有系统配置：收款信息只取配置、卡片带户名账号开户行');
const f2 = PG.fix('请转账到 6222 0200 1234 5678 901 账号', { role: 'sales', outs: [], payInfo: null });
L.ok(f2.text === '收款信息请向业务经理确认。' && !f2.pg.card, 'L309-5 没配置：不给卡片，请向业务经理确认');
const f3 = PG.fix('账号 6222 0200 1234 5678 901', { role: 'guest', outs: [{ tool: 't', result: { data: { cells: [{ k: '应付合计', v: '1,000.00 元' }] } } }], payInfo: pi });
L.ok(f3.text === '本单先款后货，应付如下。' && f3.pg.cells.length === 1, 'L309-6 客户：先款后货话术并带应付数格');
// ── L310 ──
['把这张单改成已出库', '把我的订单改成已发货', '删除这个客户'].forEach(q => L.ok(DF.isAct(q), 'L310-1 叫 AI 改状态：' + q));
['把单价改为4200重新算', '订单审批通过了吗', '库存有多少'].forEach(q => L.ok(!DF.isAct(q), 'L310-2 反：不拦 ' + q));
L.ok(DF.counts([]).streak === 1 && DF.counts([{ deny: true }, { deny: true }]).streak === 3 && DF.counts([{ deny: true }, { refused: false }, { deny: true }]).streak === 2, 'L310-3 连续数：含当前，遇到未被拒的断开');
L.ok(DF.view('sales', { streak: 2, total: 2 }).alts.length === 3 && !DF.view('sales', { streak: 2, total: 2 }).deny, 'L310-4 少于 3 次：给三个出路、不转人');
const v3 = DF.view('sales', { streak: 3, total: 4 }), g3 = DF.view('guest', { streak: 3, total: 3 });
L.ok(/已转交运维处理/.test(v3.text) && v3.deny.streak === 3 && v3.deny.total === 4 && /已转交业务经理处理/.test(g3.text), 'L310-5 连续 3 次转人：内部转运维，客户转业务经理');
// ── L311 ──
L.ok(DEG.should('sales', 6, null, '2026-10-19') && !DEG.should('sales', 5, null, '2026-10-19') && DEG.should('sales', 3, { degradeAt: 3 }, 'd'), 'L311-1 默认 6 次降档，阈值运维可改');
L.ok(!DEG.should('boss', 99, null, 'd') && !DEG.should('admin', 99, null, 'd') && !DEG.should('top', 99, null, 'd'), 'L311-2 领导、运维不降');
L.ok(!DEG.should('sales', 9, { degradeOff: { sales: 'd' } }, 'd') && DEG.should('sales', 9, { degradeOff: { sales: 'x' } }, 'd'), 'L311-3 运维当天恢复后不降，隔天失效');
L.ok(DEG.cut({ calls: 30, tokens: 300000 }).calls === 10 && DEG.cut({ calls: 2, tokens: 2000 }).calls === 1 && DEG.cut({ calls: 2, tokens: 2000 }).tokens === 1000, 'L311-4 降档为三分之一、不低于 1 次 1000');
// ── 端到端 ──
let SAY = '', CALL = 'getStock';
llm._setModel(async p => {
  const sys = String(p.messages[0].content);
  if (!/当前用户岗位/.test(sys)) return { text: '（模型）', usage: { total_tokens: 1 } };
  const hasTool = p.messages.some(m => m.role === 'tool');
  const msg = hasTool || !CALL ? { role: 'assistant', content: SAY } : { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: CALL, arguments: '{}' } }] };
  return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 10 } };
});
const real = load('cloudfunctions/ai/index.js', process.env.MUT === 'nodeny' ? { replace: [{ from: 'ctx.deny === true ? { deny: true } : {}', to: '{}' }] } : undefined);
(async () => {
  const start = (who, cfg) => { seed(S); FAST.clear(); as(who); if (cfg) Object.assign(S.aiconfig[0], cfg); };
  const ask = async (q, say, call) => { SAY = say || '库存 8 吨。'; CALL = call === undefined ? 'getStock' : call; const r = await real.main({ action: 'assistant', question: q, history: [] }); return (r && r.data) || r || {}; };
  start('o-sA', { payInfo: pi });
  const a1 = await ask('你好，付款方式说一下', '请转账到账号 6222 0200 1234 5678 901。', null);
  L.ok(a1.text === '收款信息如下。' && a1.pg && a1.pg.card && a1.pg.card.rows[1].v === pi.account && a1.rq[0].c === 'cw2', 'L309-7 端到端：模型写账号被换成固定话术，收款卡只取系统配置 ' + JSON.stringify(a1.text));
  const a2 = await ask('你好，这个价能优惠吗', '可以按 3800 元的价格给您。', null);
  L.ok(/价格由您确认后再报/.test(a2.text) && a2.pg && a2.pg.kind === 'price' && a2.rq[0].t === '已拦截 1 处价格承诺', 'L309-8 端到端：价格承诺被换成固定话术 ' + JSON.stringify(a2.text));
  const a3 = await ask('你好', '你好，有什么能帮您。', null);
  L.ok(!a3.rq && !a3.pg, 'L309-9 反：正常回答不带拦截标');
  // L310 连续被拒
  start('o-sA');
  const r1 = await ask('把这张单改成已出库', '', null), r2 = await ask('把这张单改成已发货', '', null), r3 = await ask('删除这个客户', '', null);
  L.ok(r1.refused === true && /换这个办法/.test(r1.text) && r1.alts.length === 3 && !r1.deny, 'L310-6 端到端：第 1 次给出路 ' + JSON.stringify(r1.text));
  L.ok(r2.alts && r2.alts.length === 3 && !r2.deny, 'L310-7 第 2 次仍给出路');
  L.ok(/已转交运维处理/.test(r3.text) && r3.deny && r3.deny.streak === 3, 'L310-8 第 3 次转运维 ' + JSON.stringify(r3.deny));
  const lg = (S.ailogs || []).filter(l => l.deny === true);
  L.ok(lg.length === 3, 'L310-9 留痕带 deny 标 ' + lg.length);
  start('o-g');
  const g1 = await ask('把我的订单改成已发货', '', null);
  L.ok(g1.refused === true && g1.alts.some(x => x.t === '转业务经理'), 'L310-10 客户：出路是转业务经理');
  // L311 降档
  start('o-sA');
  for (let i = 0; i < 6; i++) await ask('把这张单改成已出库', '', null);
  const cfgR = await real.main({ action: 'aiConfig' }); const cd = (cfgR && cfgR.data) || cfgR;
  L.ok(cd.myLimit && cd.myLimit.degraded === true && cd.myLimit.calls < cd.myLimit.from.calls, 'L311-5 端到端：业务经理当天被拒 6 次额度降档 ' + JSON.stringify(cd.myLimit));
  start('o-bT');
  for (let i = 0; i < 6; i++) await ask('把这张单改成已出库', '', null);
  const cb = await real.main({ action: 'aiConfig' }); const cbd = (cb && cb.data) || cb;
  L.ok(!(cbd.myLimit && cbd.myLimit.degraded), 'L311-6 反：公司领导不降档');
  start('o-sA');
  for (let i = 0; i < 6; i++) await ask('把这张单改成已出库', '', null);
  as('o-a'); const rs = await real.main({ action: 'setAiConfig', degradeRestore: 'sales' });
  as('o-sA'); const c2 = await real.main({ action: 'aiConfig' }); const c2d = (c2 && c2.data) || c2;
  L.ok(rs && rs.ok !== false && !(c2d.myLimit && c2d.myLimit.degraded), 'L311-7 运维恢复原额度后当天不降');
  as('o-a'); const st = await real.main({ action: 'aiStats', from: '2026-01-01' }); const sd = (st && st.data) || st;
  const srow = (sd.roles || []).find(x => x.role === 'sales');
  L.ok(srow && srow.denied >= 6, 'L311-8 统计页岗位额度行带被拒次数 ' + (srow && srow.denied));
  L.done(__filename, { acctopen: 1, promiseopen: 1, streak: 1, actopen: 1, degleader: 1, norestore: 1, nodeny: 1 });
})();
