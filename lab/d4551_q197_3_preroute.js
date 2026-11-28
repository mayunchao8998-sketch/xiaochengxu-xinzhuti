// d4551 · 问197-3：常问题程序先并行取数、一次交模型成文（单轮、不带工具），省掉「选工具」那一轮往返。
// 判什么：① 命中的问法模型调用 2→1；② 数字与原两轮流程逐字一致（用同一份工具数据成文）；③ 越权岗位照旧拒（不预取、不泄露）；
//   ④ 回落：取数报错／模型失败／开关关闭／接上文／带文件／研判词时走原流程；⑤ 留痕与出处（outs 含该工具、routed 带 :pre）。
// 反证：D4551_MUT=<k> 撤掉修复必须有断言变红（k：no_pre 不预取／keep_dirty 回落不清预取记录／deep 研判词也预取）。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D4551_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const PRM = {
  no_pre: [[path.join(AI, 'preroute.js'), "if (o.off || o.hasHistory || o.hasFile) return null;", "return null;"]],
  deep: [[path.join(AI, 'preroute.js'), "|| DEEP.test(s)) return null", ") return null"]],
  keep_dirty: [['index.js', "if (!res) { outs.splice(n0); ctx.outlier260 = 0; }", ""]],
  no_outlier: [['index.js', "(!progDepth || ctx.preFetching) && !ctx.outlier260", "!progDepth && !ctx.outlier260"]],
  no_pre_count: [['assistant.js', "(!o.prog || o.pre) && !o.kept", "!o.prog && !o.kept"]],
  no_rq_skip: [['index.js', "got.filter(o => !o.rq).length === prp.calls.length", "got.length === prp.calls.length"]],
  no_whitelist: [['index.js', "allowed, hasHistory: history.length > 0", "allowed: ['getMySales','getBizSummary','getBizSummary2','getMargin','getUnbilled','getRecv','getOutbound','getArrivals','getSales','getMillStock','getCreditLine','getApprovals'], hasHistory: history.length > 0"]]
};
if (MUT === 'no_pre' || MUT === 'deep') {
  const [f, a, b] = PRM[MUT][0]; const mm = load('cloudfunctions/ai/preroute.js', { replace: [{ from: a, to: b }] });
  require.cache[f] = { id: f, filename: f, loaded: true, exports: mm.exports || mm, children: [], paths: [] };
}
if (MUT === 'no_pre_count') { const mm = load('cloudfunctions/ai/assistant.js', { replace: [{ from: PRM[MUT][0][1], to: PRM[MUT][0][2] }] }); const f = path.join(AI, 'assistant.js'); require.cache[f] = { id: f, filename: f, loaded: true, exports: mm.exports || mm, children: [], paths: [] }; }
const ai = load('cloudfunctions/ai/index.js', (MUT === 'keep_dirty' || MUT === 'no_whitelist' || MUT === 'no_outlier' || MUT === 'no_rq_skip') ? { replace: [{ from: PRM[MUT][0][1], to: PRM[MUT][0][2] }] } : undefined);
const llm = require(path.join(AI, 'llm.js'));
const tc = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args || {}) } });
// 假模型：带工具时第一步按 PLAN 调工具、拿到结果后把工具原文当回答（两轮）；不带工具时（预取成文）把「已查好」块里的工具原文当回答（一轮）
let SEEN = [], PLAN = [], FAILPRE = false;
const stripMark = s => String(s).replace(/^[^\n]*\n/, '');
const RENDER = require('./aieval/model').render;   // 问197 真调后修：工具结果带「以下是查询结果数据」头＋JSON，假模型要像 lab/aieval 的假模型那样渲染成人话（原先把整段 JSON 当回答，被核数闸拦成「没有通过校对」，基线即红）
llm._setModel(async p => {
  SEEN.push({ tools: (p.tools || []).length, maxSteps: p.maxSteps });
  const msgs = p.messages || [];
  const lastU = String(msgs[msgs.length - 1] && msgs[msgs.length - 1].content || '');
  const toolMsgs = msgs.filter(m => m.role === 'tool');
  let msg;
  if ((p.tools || []).length === 0 || (typeof p.tools === 'function' && false)) {
    if (FAILPRE) throw new Error('模型挂了');
    const i = lastU.indexOf('查好下面的数据');
    const blk = i < 0 ? '' : lastU.slice(i);
    const m = blk.match(/】\n([\s\S]*?)(?=\n【|（本轮没展开|（系统给出的当前用户信息|$)/);
    msg = { role: 'assistant', content: blk ? (blk.split(/\n(?=【[A-Za-z]+[^】]*】\n)/).slice(1).map(b => RENDER(b.replace(/^【[^】]*】\n/, '').replace(/\n\n（系统给出的当前用户信息[\s\S]*$/, ''))).filter(Boolean).join('\n') || '没有数据') : '没有数据' };
  } else if (!toolMsgs.length) {
    msg = { role: 'assistant', content: '', tool_calls: PLAN.map((c, i) => tc('c' + i, c.name, c.args)) };
  } else {
    msg = { role: 'assistant', content: toolMsgs.map(t => RENDER(t.content)).join('\n') };
  }
  if (msg.content && !msg.tool_calls) msg = { role: 'assistant', content: String(msg.content).split('\n')[0] };   // 问197 纠偏 2：超岗位字数上限会递回模型重写一次，假模型一律只回结论句（第一行，真模型也这样先给结论），否则 196 字超 120 上限、每问多调 2 次模型，次数断言全偏
  return { text: msg.content, messages: msgs.concat([msg]), usage: { total_tokens: 1 } };
});
const ask = async (who, q, extra, plan) => { SEEN = []; PLAN = plan || []; as(who); seed(S); const r = await ai.main(Object.assign({ action: 'assistant', question: q }, extra || {})); return (r && r.data) || r || {}; };
const nums = s => (String(s).match(/\d[\d,]*\.?\d*/g) || []).join('|');
(async () => {
  const Q = '本月未开票多少';   // 问法路由 unbilled → getUnbilled（先看是否真走模型）
  // A 命中：2 → 1
  process.env.AI_PREROUTE = '0';
  let d0 = await ask('o-bT', Q, null, [{ name: 'getUnbilled', args: {} }]);
  const n0 = SEEN.length;
  // 问321：默认开（不设变量）→ 预取；AI_PREROUTE=0 一键关
  delete process.env.AI_PREROUTE;
  let dDef = await ask('o-bT', Q, null, [{ name: 'getUnbilled', args: {} }]);
  const nDef = SEEN.length;
  process.env.AI_PREROUTE = '1';
  let d1 = await ask('o-bT', Q, null, [{ name: 'getUnbilled', args: {} }]);
  const n1 = SEEN.length;
  console.log('  原流程调用', n0, '预取调用', n1, 'routed=', d1.routed, '文本头', String(d1.text).slice(0, 40).replace(/\n/g, ' '));
  ok(nDef === 1 && String(dDef.intent) === 'getUnbilled', 'A0 默认开（不设 AI_PREROUTE，问321）：预取，模型只调用 1 次（实际 ' + nDef + '）');
  ok(nDef < n0 && n0 >= 2, 'A0 反证 默认开比关闭开关少调模型（默认 ' + nDef + ' 次，AI_PREROUTE=0 ' + n0 + ' 次；回退成默认关则两边相等必红）');
  ok(n0 >= 2, 'A 原流程（AI_PREROUTE=0）模型调用 ≥2 次（实际 ' + n0 + '）');
  ok(n1 === 1 && SEEN[0].tools === 0 && SEEN[0].maxSteps === 1, 'A 预取：模型只调用 1 次、不带工具、maxSteps 1（实际 ' + n1 + ' 次，tools=' + (SEEN[0] && SEEN[0].tools) + '）');
  ok(String(d1.text || '').length > 0 && nums(d1.text) === nums(d0.text), 'A 数字与原流程一致（预取「' + nums(d1.text).slice(0, 40) + '」原「' + nums(d0.text).slice(0, 40) + '」）');
  ok(String(d1.intent) === 'getUnbilled', 'A 意图仍记 getUnbilled（intent=' + d1.intent + '）');
  const lastLog = () => (S.ailogs || []).slice(-1)[0] || {};
  ok((lastLog().toolArgs || []).filter(t => t.tool === 'getUnbilled' && !t.denied).length === 1, 'B 留痕 toolArgs 恰有 1 条 getUnbilled（审计照旧）');
  // C 越权：业务经理没有 getUnbilled？取白名单外的：库管问未开票
  let dk = await ask('o-k', Q, null, []);
  ok(SEEN.every(s => s.tools > 0) , 'C 库管问未开票：没有走预取成文（调用 ' + SEEN.length + ' 次，均带工具）');
  ok(!/\d{3,}/.test(String(dk.text || '').replace(/\d{4}-\d\d-\d\d/g, '')) || /看不了|没有权限|无权/.test(String(dk.text)), 'C 库管问未开票：不泄露数字（' + String(dk.text).slice(0, 40).replace(/\n/g, ' ') + '）');
  let dg = await ask('o-g', '本月未开票多少', null, []);
  ok(SEEN.every(s => s.tools > 0) , 'C 客户：不预取（调用 ' + SEEN.length + ' 次）');
  // D 回落
  FAILPRE = true;
  let df = await ask('o-bT', Q, null, [{ name: 'getUnbilled', args: {} }]);
  FAILPRE = false;
  ok(String(df.text || '').length > 0 && SEEN.length >= 2 && nums(df.text) === nums(d0.text), 'D 预取成文模型失败：回落原两轮，答案一致（调用 ' + SEEN.length + ' 次）');
  const cnt = (lastLog().toolArgs || []).filter(t => t.tool === 'getUnbilled').length;
  ok(cnt === 1, 'D 回落后工具留痕只 1 条（不重复，实际 ' + cnt + '）');
  { const PR = require(path.join(AI, 'preroute.js')), asst = require(path.join(AI, 'assistant.js'));
    const AL = ['getUnbilled', 'getArrivals', 'getOutbound', 'getStock'];
    const base = { role: 'boss', allowed: AL, today: '2026-10-30', asst, staff: [{ name: '无关人', role: 'sales', orgUnit: '', ids: ['o-x'] }] };   // 问262-1：名册没读到（或为空）不预取，演练给一份与问句无关的名册
    ok(!!PR.pick(Q, base) && PR.pick(Q, base).calls[0].tool === 'getUnbilled', 'D1 单元：命中唯一工具 getUnbilled');
    ok(PR.pick(Q, Object.assign({}, base, { hasHistory: true })) === null, 'D1 单元：接着上文问不预取');
    ok(PR.pick(Q, Object.assign({}, base, { hasFile: true })) === null, 'D1 单元：带文件不预取');
    ok(PR.pick(Q, Object.assign({}, base, { off: true })) === null && PR.pick(Q, Object.assign({}, base, { role: 'guest' })) === null, 'D1 单元：开关关、客户不预取');
    ok(PR.pick(Q, Object.assign({}, base, { allowed: ['getStock'] })) === null, 'D1 单元：本岗位没有该工具不预取');
    ok(PR.pick('导出本月未开票', base) === null, 'D1 单元：导出不预取');
    ok(!PR.usable({ denied: true, result: { text: 'x' } }) && !PR.usable({ result: { error: 'e', text: 'x' } }) && !PR.usable({ result: { ask: '哪个客户', text: 'x' } }) && PR.usable({ result: { text: 'x' } }), 'D1 单元：拒绝、报错、追问的结果不当已取数据'); }
  let dd = await ask('o-bT', '本月未开票多少，为什么这么多', null, [{ name: 'getUnbilled', args: {} }]);
  ok(SEEN.length >= 2 && SEEN[0].tools > 0, 'D 带研判词：不预取（首步 tools=' + (SEEN[0] && SEEN[0].tools) + '）');
  // E 问260-4 离群自动改查在预取路径下照样生效：单日出库偏离近 30 天日均过大 → 回答写「先查了…改查…」，且仍只 1 次模型调用
  { process.env.AI_PREROUTE = '1'; SEEN = []; PLAN = [{ name: 'getOutbound', args: {} }]; as('o-bT'); seed(S); require('./aieval/outlier_seed').outlierSeed(S, 100, 5);
    const r = await ai.main({ action: 'assistant', question: '今天出库多少吨' }); const dE = (r && r.data) || r || {};
    ok(SEEN.length === 1 && SEEN[0].tools === 0, 'E 离群题走预取：模型只调用 1 次（实际 ' + SEEN.length + '）');
    ok(/先查了[^。\n]*，改查[^。\n]*/.test(String(dE.text)), 'E 预取路径也补「先查了…改查…」（' + String(dE.text).slice(0, 60).replace(/\n/g, ' ') + '）');
    ok(!/日均/.test(String(dE.text)), 'E 回答里不出现「日均」'); }
  process.exit(K ? 1 : 0, console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K));
})();
