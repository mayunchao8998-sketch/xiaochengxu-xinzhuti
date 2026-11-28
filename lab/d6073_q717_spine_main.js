// -*- coding: utf-8 -*-
// d6073 · 问620／问717 阶段二第2项：固定流程主干（spine.js，开关 AI_SPINE=1）。桩模型：用假「看懂问题」输出驱动，不调真混元。
// 判什么：
//   A 开关关＝旧行为：不发「看懂」调用、走原预取／两轮；开＝新路：1 次看懂＋1 次成文（不带工具）
//   B 看懂失败回落：报错、非 JSON、路不合法、字段超长、超 5 秒、路是「其他」、缺什么非空 → 回落原流程，答案照出、不报错
//   C 权限／越权零泄露：岗位没有该工具、范围词、人名、客户岗、问句里没有规格而模型编规格、模型编单号 → 不走主干、数不外泄
//   D 并行取数：经营路一次取汇总＋成交简报（计划里两个调用、同一次成文）
//   E 调价历史（问726 第一优先）：时间段由程序解析（近7天/本月/上月/近30天/区间/默认口径/认不出的时间词不替用户默认）；
//      取 getPriceHistory 出表、模型只写一句判断；无数据照实说；直出入口 directPriceHistory 不经看懂模型调用
//   F 其余几路（库存、价格、待审、单据状态）各走一遍
// 反证：D6073_MUT=<k> 撤修必须有断言变红（见 MUTS）。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D6073_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const SP_F = path.join(AI, 'spine.js');
const MUTS = {
  route_any: [SP_F, "ROUTES.indexOf(route.trim()) < 0", "false"],
  no_spec_check: [SP_F, "if (!spec || (so && so !== spec)) return null; }", "}"],
  no_scope: [SP_F, "if (PR.SCOPE_RE.test(s.replace(PR.SCOPE_STRIP, ''))) return null;", ""],
  no_missing: [SP_F, "if (!und || und.route === '其他' || und.missing) return null;", "if (!und || und.route === '其他') return null;"],
  no_timeout: [SP_F, "const BUDGET_MS = 5000", "const BUDGET_MS = 60000"],
  no_allowed: [SP_F, "o.allowed.indexOf('getPriceHistory') < 0 ||", ""],
  no_unparsed: [SP_F, "return UNPARSED_TIME.test(s) ? false : null;", "return null;"],
  no_tail: [SP_F, "'\\n（第一句先写明口径：按' + label + '。", "'\\n（"],
  no_docno_check: [SP_F, "if (!dm) return null;   // 单号只认问句里真有的，模型不许编", ""],
  no_name: [SP_F, "if (PR.NAMED_RE.test(stripSpec(s).replace(/[\\s，,。？?！!]/g, ''))) return null;", ""],
  no_guest: [path.join(AI, 'index.js'), "if (!fileDoc && me.role !== 'guest' && require('./spine.js').enabled())", "if (!fileDoc && require('./spine.js').enabled())"]
};
if (MUT && !MUTS[MUT]) { console.log('没有这个反证 ' + MUT); process.exit(3); }
let ai;
if (MUT && MUT !== 'no_guest') {
  const [f, a, b] = MUTS[MUT];
  const mm = load('cloudfunctions/ai/spine.js', { replace: [{ from: a, to: b }] });
  require.cache[f] = { id: f, filename: f, loaded: true, exports: mm.exports || mm, children: [], paths: [] };
}
ai = load('cloudfunctions/ai/index.js', MUT === 'no_guest' ? { replace: [{ from: MUTS.no_guest[1], to: MUTS.no_guest[2] }] } : undefined);
const llm = require(path.join(AI, 'llm.js'));
const tc = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args || {}) } });
let SEEN = [], PLAN = [], UND = null, UND_N = 0;
const RENDER = require('./aieval/model').render;
llm._setModel(async p => {
  const msgs = p.messages || [];
  const sys = String(msgs[0] && msgs[0].content || '');
  if (sys.indexOf('【看懂问题】') === 0) {   // 假「看懂问题」
    UND_N++;
    const u = typeof UND === 'function' ? UND(msgs) : UND;
    if (u && u.throw) throw u.throw;
    if (u && u.hang) await new Promise(r => setTimeout(r, u.hang));
    const t = u && u.text !== undefined ? u.text : JSON.stringify(u && u.json || {});
    return { text: t, messages: msgs.concat([{ role: 'assistant', content: t }]), usage: { total_tokens: 5 } };
  }
  SEEN.push({ tools: (p.tools || []).length, maxSteps: p.maxSteps, user: String(msgs[msgs.length - 1] && msgs[msgs.length - 1].content || '') });
  const lastU = SEEN[SEEN.length - 1].user;
  const toolMsgs = msgs.filter(m => m.role === 'tool');
  let msg;
  if ((p.tools || []).length === 0) {
    const i = lastU.indexOf('查好下面的数据');
    const blk = i < 0 ? '' : lastU.slice(i);
    msg = { role: 'assistant', content: blk ? (blk.split(/\n(?=【[A-Za-z]+[^】]*】\n)/).slice(1).map(b => RENDER(b.replace(/^【[^】]*】\n/, '').replace(/\n\n（系统给出的当前用户信息[\s\S]*$/, '').replace(/\n\n（第一句先写明口径[\s\S]*$/, '').replace(/\n（回答只写[\s\S]*$/, ''))).filter(Boolean).join('\n') || '没有数据') : '没有数据' };
  } else if (!toolMsgs.length) {
    msg = { role: 'assistant', content: '', tool_calls: PLAN.map((c, i) => tc('c' + i, c.name, c.args)) };
  } else {
    msg = { role: 'assistant', content: toolMsgs.map(t => RENDER(t.content)).join('\n') };
  }
  if (msg.content && !msg.tool_calls) msg = { role: 'assistant', content: String(msg.content).split('\n')[0] };
  return { text: msg.content, messages: msgs.concat([msg]), usage: { total_tokens: 1 } };
});
const U = (route, o) => ({ json: Object.assign({ 路: route, 对象: '', 时间: '', 口径: '', 缺什么: '' }, o || {}) });
const ask = async (who, q, extra, plan, und) => { SEEN = []; PLAN = plan || []; UND = und || null; UND_N = 0; as(who); seed(S); const r = await ai.main(Object.assign({ action: 'assistant', question: q }, extra || {})); return (r && r.data) || r || {}; };
const lastLog = () => (S.ailogs || []).slice(-1)[0] || {};
const toolsOf = () => (lastLog().toolArgs || []).filter(t => !t.denied).map(t => t.tool);
(async () => {
  const SP = require(path.join(AI, 'spine.js')), asst = require(path.join(AI, 'assistant.js'));
  const TODAY = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  const BOSS = ['getStock', 'getPrices', 'getSales', 'getBizSummary', 'getApprovals', 'getDocStatus', 'getPriceHistory'];
  const base = { role: 'boss', allowed: BOSS, today: '2026-11-07', asst, staff: [{ name: '无关人', role: 'sales', orgUnit: '', ids: ['o-x'] }] };
  const und = (route, o) => Object.assign({ route, obj: '', time: '', caliber: '', missing: '' }, o || {});
  const QS = 'Φ16×9000';
  delete process.env.AI_SPINE;

  // ===== A 开关 =====
  let d0 = await ask('o-bT', QS + ' 价格是多少', null, [{ name: 'getPrices', args: { spec: QS } }], U('价格', { 对象: QS }));
  ok(UND_N === 0, 'A1 开关关：不发看懂调用（' + UND_N + ' 次）');
  const nOff = SEEN.length, routedOff = String(d0.routed || '');
  process.env.AI_SPINE = '1';
  let d1 = await ask('o-bT', QS + ' 价格是多少', null, [{ name: 'getPrices', args: { spec: QS } }], U('价格', { 对象: QS }));
  ok(UND_N === 1 && SEEN.length === 1 && SEEN[0].tools === 0, 'A2 开：1 次看懂＋1 次成文（不带工具）（看懂 ' + UND_N + ' 次，成文 ' + SEEN.length + ' 次，tools=' + (SEEN[0] && SEEN[0].tools) + '）');
  ok(/spine-price/.test(String(d1.routed || '')) || (lastLog().routed || '').indexOf('spine-price') >= 0 || toolsOf().indexOf('getPrices') >= 0, 'A3 开：走 getPrices（routed=' + d1.routed + '，工具 ' + toolsOf() + '）');
  ok(String(d1.text || '').length > 0 && (String(d0.text).match(/\d[\d,]*/g) || []).join('|') === (String(d1.text).match(/\d[\d,]*/g) || []).join('|'), 'A4 开关开关数字一致（关「' + String(d0.text).slice(0, 30).replace(/\n/g, ' ') + '」开「' + String(d1.text).slice(0, 30).replace(/\n/g, ' ') + '」）');
  ok(nOff >= 1, 'A5 关＝旧路径照常出答案（模型调用 ' + nOff + '，routed=' + routedOff + '）');

  // ===== B 看懂失败回落 =====
  const bad = async (tag, und, expectFallback) => {
    const d = await ask('o-bT', QS + ' 价格是多少', null, [{ name: 'getPrices', args: { spec: QS } }], und);
    const fell = SEEN.length >= 1 && String(d.text || '').length > 0 && !/spine-/.test(String(d.routed || ''));
    ok(UND_N === 1 && fell && !d.error && d.ok !== false, 'B ' + tag + '：回落原流程、有答案、不报错（看懂 ' + UND_N + '，routed=' + d.routed + '）');
  };
  await bad('1 看懂抛错', { throw: new Error('网关错') });
  await bad('2 非 JSON', { text: '这是价格问题' });
  await bad('3 路不合法', U('乱写的路', { 对象: QS }));
  await bad('4 字段超长', U('价格', { 对象: QS, 口径: 'x'.repeat(60) }));
  await bad('5 路=其他', U('其他'));
  await bad('6 缺什么非空', U('价格', { 对象: QS, 缺什么: '规格' }));
  { const t0 = Date.now(); await bad('7 超 5 秒（桩 6 秒才回）', { hang: 6000, json: U('价格', { 对象: QS }).json }); ok(Date.now() - t0 < 5900 + 2000, 'B7b 等了约 5 秒就放弃（' + (Date.now() - t0) + ' 毫秒）'); }

  ok(SP.parse('{"路":"乱写的路","对象":"","时间":"","口径":"","缺什么":""}') === null && SP.parse('{"路":"价格","对象":"","时间":"","口径":"","缺什么":""}') !== null, 'B8 单元：路不在八选一里 parse 就拒');
  ok(SP.plan(und('价格', { obj: QS, missing: '规格' }), QS + ' 价格是多少', base) === null && SP.plan(und('价格', { obj: QS }), QS + ' 价格是多少', base) !== null, 'B9 单元：缺什么非空 plan 就拒');
  { UND = { hang: 6000, json: U('价格', { 对象: QS }).json }; const t0 = Date.now(); const r = await SP.understand(llm, QS + ' 价格', [], Date.now() + 60000);
    ok(!!r.fail && !r.und && Date.now() - t0 < 5900, 'B10 单元：看懂 6 秒才回 → 5 秒处判超时（' + r.fail + '，' + (Date.now() - t0) + ' 毫秒）'); }
  { UND = null; const r = await SP.understand(llm, QS + ' 价格', [], Date.now() + 3000); ok(r.fail === '预算不足', 'B11 单元：剩余时间不足 12 秒不发看懂'); }
  // ===== C 权限／越权 =====
  { const p = SP.plan(und('经营', { time: '本月' }), '本月经营怎么样', Object.assign({}, base, { allowed: ['getStock'] }));
    ok(p === null, 'C1 单元：岗位没有 getBizSummary 不走主干'); }
  { const dk = await ask('o-k', '本月经营怎么样', null, [], U('经营', { 时间: '本月' }));
    ok(toolsOf().indexOf('getBizSummary') < 0 && !SEEN.some(s => /getBizSummary/.test(s.user)), 'C2 库管问经营：不取经营汇总、不泄露（工具 ' + toolsOf() + '）');
    ok(!/spine-/.test(String(dk.routed || '')), 'C2b 库管问经营不走主干（routed=' + dk.routed + '）'); }
  { const dg = await ask('o-g', '现在库存还有多少', null, [], U('库存'));
    ok(UND_N === 0, 'C3 客户岗不发看懂调用（' + UND_N + ' 次）'); }
  ok(SP.plan(und('库存'), '集采分公司库存还有多少', base) === null, 'C4 单元：问句带单位／仓库范围词回落');
  ok(SP.plan(und('库存'), '太原库现在有多少', base) === null, 'C4b 单元：仓库范围词回落');
  ok(SP.plan(und('价格', { obj: 'Φ25×9000' }), QS + ' 今天价格', base) === null, 'C5 单元：模型对象的规格和问句不一致（编规格）回落');
  ok(SP.plan(und('价格', { obj: '螺纹' }), '螺纹今天价格', base) === null, 'C5b 单元：问句里没有规格、模型给了对象 → 回落');
  ok(SP.plan(und('单据状态'), 'SJTH-202609-031 到哪一步了', base) !== null && SP.plan(und('单据状态'), '这张单到哪一步了', base) === null, 'C6 单元：单号只认问句里真有的，没单号回落（模型不能编）');
  ok(SP.plan(und('销量', { time: '本月' }), '李杰本月卖了多少', Object.assign({}, base, { staff: [{ name: '李杰', role: 'sales', orgUnit: '', ids: ['o-x'] }] })) === null, 'C7 单元：问句里是员工名 → 回落');
  ok(SP.plan(und('销量', { time: '本月' }), '本月卖了多少', Object.assign({}, base, { staff: [] })) === null, 'C7b 单元：名册没读到不走主干');
  ok(SP.plan(und('销量', { time: '本月' }), '本月卖了多少然后导出表格', base) === null, 'C8 单元：导出词回落');
  ok(SP.plan(und('销量', { time: '本月' }), '本月卖了多少，为什么这么少', base) === null, 'C9 单元：研判词回落');
  ok(SP.plan(und('销量', { time: '本月' }), '张三的销量本月', base) === null, 'C10 单元：「某某的」带人名回落');
  ok(SP.plan(und('价格', { obj: QS, caliber: '进价' }), QS + ' 今天的进价', base) === null, 'C11 单元：价格路带进价口径回落（进价另有口径）');

  // ===== D 并行取数（计划里两个调用，一次成文）=====
  { const p = SP.plan(und('经营', { time: '本月' }), '本月经营怎么样', base);
    ok(p && p.calls.length === 2 && p.calls[0].tool === 'getBizSummary' && p.calls[1].tool === 'getSales' && p.calls[0].args.start === '2026-11-01' && p.calls[0].args.end === '2026-11-07', 'D1 单元：经营路并取汇总＋成交简报，日期由程序算（' + JSON.stringify(p && p.calls.map(c => c.args)) + '）');
    const d = await ask('o-bT', '本月经营怎么样', null, [], U('经营', { 时间: '本月' }));
    ok(UND_N === 1 && SEEN.length === 1 && SEEN[0].tools === 0, 'D2 经营：看懂 1 次、成文 1 次、不带工具（' + UND_N + '/' + SEEN.length + '）');
    const pf = (lastLog().calls || []).filter(c => c && c.source === 'prefetch');
    ok(pf.length === 2 || toolsOf().length >= 2, 'D3 经营：两个取数都走预取通道（预取 ' + pf.length + '，工具 ' + toolsOf() + '）'); }

  // ===== E 调价历史 =====
  const P = (t, a) => SP.periodOf(t, '2026-11-07', asst);
  ok(JSON.stringify(P('近7天调价').rg) === JSON.stringify(['2026-11-01', '2026-11-07']), 'E1 近7天 → 11-01～11-07');
  ok(JSON.stringify(P('本月价格').rg) === JSON.stringify(['2026-11-01', '2026-11-07']), 'E2 本月');
  ok(JSON.stringify(P('上月价格变化').rg) === JSON.stringify(['2026-10-01', '2026-10-31']), 'E3 上月');
  ok(JSON.stringify(P('近30天').rg) === JSON.stringify(['2026-10-09', '2026-11-07']), 'E4 近30天');
  ok(JSON.stringify(P('8月12日到10月16日价格调整情况').rg) === JSON.stringify(['2026-08-12', '2026-10-16']), 'E5 区间 8月12日到10月16日');
  ok(JSON.stringify(P('最近15天').rg) === JSON.stringify(['2026-10-24', '2026-11-07']), 'E6 最近15天');
  ok(JSON.stringify(P('近三个月').rg) === JSON.stringify(['2026-08-10', '2026-11-07']), 'E7 近三个月（90 天）');
  ok(JSON.stringify(P('昨天').rg) === JSON.stringify(['2026-11-06', '2026-11-06']), 'E8 昨天＝单日');
  ok(P('价格怎么样') === null, 'E9 没有时间词：null（调用方按默认口径）');
  ok(P('去年价格') === false && P('上季度价格') === false, 'E10 认不出的时间词（去年、季度）：false，不替用户默认');
  ok(P('12月3日到12月5日') !== null && P('13月40日到14月3日') === false, 'E11 不存在的日期：false');
  { const pl = SP.plan(und('调价历史'), QS + ' 调价情况', base);
    ok(pl && pl.calls[0].tool === 'getPriceHistory' && pl.calls[0].args.spec === QS && pl.calls[0].args.from === '2026-10-09' && pl.calls[0].args.to === '2026-11-07' && pl.defaulted === true && /默认口径/.test(pl.tail), 'E12 单元：缺省近 30 天并写明口径（' + (pl && pl.period) + '）');
    const p2 = SP.plan(und('调价历史', { time: '近7天' }), QS + ' 近7天调价情况', base);
    ok(p2 && p2.calls[0].args.from === '2026-11-01' && !p2.defaulted && /近 7 天/.test(p2.tail), 'E13 单元：近7天由程序解析、口径写进成文提示');
    ok(SP.plan(und('调价历史'), '调价情况', base) === null, 'E14 单元：没规格回落（交原流程反问）');
    ok(SP.plan(und('调价历史'), QS + ' 去年调价情况', base) === null && SP.plan(und('调价历史', { time: '前阵子' }), QS + ' 调价', base) === null, 'E15 单元：问句有认不出的时间词、或模型说有时间词程序解析不出 → 回落');
    ok(SP.plan(und('调价历史'), QS + ' 价格走势', base) !== null && SP.plan(und('调价历史'), QS + ' 价格会涨还是跌，预测一下', base) === null, 'E16 单元：「走势」可走固定流程，「预测」交模型');
    ok(SP.plan(und('调价历史'), '集采分公司 ' + QS + ' 调价', base) === null, 'E17 单元：按单位范围词回落');
    ok(SP.plan(und('调价历史'), QS + ' 调价', Object.assign({}, base, { allowed: ['getStock'] })) === null, 'E18 单元：岗位没有 getPriceHistory 回落（越权）'); }
  { const d = await ask('o-bT', QS + ' 近7天调价情况', null, [], U('调价历史', { 对象: QS, 时间: '近7天' }));
    ok(UND_N === 1 && SEEN.length === 1 && SEEN[0].tools === 0, 'E20 端到端：看懂 1 次、成文 1 次不带工具（' + UND_N + '/' + SEEN.length + '）');
    ok(/spine-priceHistory/.test(String(d.routed || '')) || toolsOf().indexOf('getPriceHistory') >= 0, 'E21 取的是 getPriceHistory（routed=' + d.routed + '，工具 ' + toolsOf() + '）');
    ok(/第一句先写明口径：按近 7 天/.test(SEEN[0].user) && /只写一句判断/.test(SEEN[0].user), 'E22 成文提示带口径、一句判断');
    ok(/指导价|涨|跌|变价/.test(String(d.text)), 'E23 答案出自表里的话（' + String(d.text).slice(0, 50).replace(/\n/g, ' ') + '）'); }
  { const d = await ask('o-bT', 'Φ99×9000 近7天调价情况', null, [], U('调价历史', { 对象: 'Φ99×9000', 时间: '近7天' }));
    ok(/没有/.test(String(d.text)) && !/\d{4}\.\d{2}/.test(String(d.text)), 'E24 无数据照实说（' + String(d.text).slice(0, 50).replace(/\n/g, ' ') + '）'); }
  { const dk = await ask('o-k', QS + ' 近7天调价情况', null, [], U('调价历史', { 对象: QS, 时间: '近7天' }));
    ok(!/元\/吨，\d{4}-/.test(String(dk.text)) && !/指导价 \d{4}/.test(String(dk.text)), 'E25 库管：只给涨跌，不给任何一天绝对价（工具侧口径不被绕过：' + String(dk.text).slice(0, 50).replace(/\n/g, ' ') + '）'); }
  // 直出入口
  { const dp = SP.directPriceHistory({ role: 'boss', allowed: BOSS, today: '2026-11-07', asst, spec: QS, period: '上月' });
    ok(dp && dp.calls[0].args.from === '2026-10-01' && dp.calls[0].args.to === '2026-10-31' && !dp.defaulted, 'E30 直出入口：上月由程序解析');
    ok(SP.directPriceHistory({ role: 'boss', allowed: BOSS, today: '2026-11-07', asst, spec: QS }).defaulted === true, 'E31 直出入口：没给时间段＝近 30 天并写明默认口径');
    ok(SP.directPriceHistory({ role: 'boss', allowed: BOSS, today: '2026-11-07', asst, spec: QS, period: '乱写' }) === null && SP.directPriceHistory({ role: 'boss', allowed: BOSS, today: '2026-11-07', asst, spec: '螺纹' }) === null, 'E32 直出入口：时间段键不合法、没有规格 → null');
    ok(SP.directPriceHistory({ role: 'boss', allowed: [], today: '2026-11-07', asst, spec: QS, period: '本月' }) === null && SP.directPriceHistory({ role: 'guest', allowed: BOSS, today: '2026-11-07', asst, spec: QS }) === null, 'E33 直出入口：岗位没有该工具／客户岗 → null');
    const d = await ask('o-bT', '价格调整情况', { spine: { route: '调价历史', spec: QS, period: '本月' } }, [], { throw: new Error('直出不该调看懂') });
    ok(UND_N === 0 && SEEN.length === 1 && SEEN[0].tools === 0 && toolsOf().indexOf('getPriceHistory') >= 0, 'E34 端到端直出：不发看懂调用，只成文 1 次（看懂 ' + UND_N + '，成文 ' + SEEN.length + '，工具 ' + toolsOf() + '）');
    const d2 = await ask('o-bT', '价格调整情况', { spine: { route: '调价历史', spec: QS, period: '乱写' } }, [{ name: 'getPriceHistory', args: { spec: QS } }], U('其他'));
    ok(String(d2.text || '').length > 0 && !/spine-/.test(String(d2.routed || '')), 'E35 直出参数不合法：回落原流程、有答案'); }
  { delete process.env.AI_SPINE;
    const d = await ask('o-bT', '价格调整情况', { spine: { route: '调价历史', spec: QS, period: '本月' } }, [{ name: 'getPriceHistory', args: { spec: QS } }], null);
    ok(UND_N === 0 && SEEN.length >= 1 && !/spine-/.test(String(d.routed || '')), 'E36 开关关：e.spine 被忽略，走旧路径（routed=' + d.routed + '）');
    process.env.AI_SPINE = '1'; }

  // ===== F 其余几路 =====
  { const d = await ask('o-bT', '现在库存还有多少', null, [{ name: 'getStock', args: {} }], U('库存'));
    ok(UND_N <= 1 && String(d.text || '').length > 0, 'F1 库存：有答案（看懂 ' + UND_N + ' 次，routed=' + d.routed + '）'); }
  { const d = await ask('o-bT', '现在有什么等着批的', null, [], U('待审'));
    ok(String(d.text || '').length > 0 && (/spine-approvals/.test(String(d.routed || '')) || toolsOf().indexOf('getApprovals') >= 0), 'F2 待审：getApprovals（routed=' + d.routed + '）'); }
  ok((SP.plan(und('待审'), '有哪些待批的亏本单', base) === null) && SP.plan(und('单据状态'), 'SJTH-202609-031 到哪一步了', base).calls[0].args.docNo === 'SJTH-202609-031', 'F3 单元：待审带盈亏词回落；单据状态单号程序抽');
  process.exit(K ? 1 : 0, console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K));
})();
