// d1803 · ai/index.js：⑤失败结算（没调模型退预留、调了失败按实际记 token）⑥总预算超时按失败结算 ⑫重答后 toolArgs／意图按实际生效的一轮重算 ⑬AI_HIST_KEY 未配时 histOff
// REVERT=1：index.js 与 llm.js 都载入 07c8783c 旧版，必须有红。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const { req, mk } = require('./d1800_base');
const { ok, done } = mk();
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const llmP = require.resolve(path.join(AI, 'llm.js'));
let llm = require(llmP);
if (process.env.REVERT) { llm = req('cloudfunctions/ai/llm.js'); require.cache[llmP].exports = llm; }
let ai;
if (process.env.REVERT) {
  const tmp = path.join(AI, '__base_index.js');
  fs.writeFileSync(tmp, require('child_process').execFileSync('git', ['show', '07c8783c:cloudfunctions/ai/index.js'], { cwd: path.join(__dirname, '..'), maxBuffer: 1 << 26 }));
  try { ai = load('cloudfunctions/ai/__base_index.js'); } finally { fs.unlinkSync(tmp); }
} else ai = load('cloudfunctions/ai/index.js');
const asst = require(path.join(AI, 'assistant.js'));
function seed(cfg) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const U = (id, role, x) => Object.assign({ _id: id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, x || {});
  S.users = [U('s', 'sales'), U('b', 'boss')];
  S.orders = []; S.prices = []; S.config = []; S.ailogs = []; S.aidaily = []; S.aipredicts = []; S.aichecks = []; S.counters = []; S.requests = []; S.plans = [];
  S.aiconfig = [Object.assign({ _id: 'CONFIG', enabled: true, guestEnabled: false }, cfg || {})];
}
const tc = (id, name) => ({ id, type: 'function', function: { name, arguments: '{}' } });
const logs = () => (S.ailogs || []).filter(l => l.action === 'assistant');
(async () => {
  // ⑤ 没调模型就失败：退预留，不占次数（上限 2 次，连发 3 个空问题后仍能正常问）
  seed({ roleLimits: { sales: { calls: 2, tokens: 100000 } } }); as('o-s');
  llm._setModel(async p => ({ text: '好', messages: p.messages.concat([{ role: 'assistant', content: '好' }]), usage: { total_tokens: 5 } }));
  for (let i = 0; i < 3; i++) await ai.main({ action: 'assistant', question: '' });
  const r5 = await ai.main({ action: 'assistant', question: '你好吗' });
  ok(r5.ok && !r5.limit, '5 连发 3 个空问题（没调模型）后上限 2 次仍能正常问（ok=' + r5.ok + ' limit=' + !!r5.limit + '）');
  ok(logs().filter(l => l.refunded === true).length === 3, '5 三条没调模型的失败留痕都标 refunded');
  // ⑤ 调了模型后失败：次数照占、token 按实际记
  seed(); as('o-s'); let n = 0;
  llm._setModel(async p => { n++; if (n === 1) return { messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [tc('c1', 'getMyPlans')] }]), usage: { total_tokens: 10 } }; throw new Error('网络断了'); });
  const r5b = await ai.main({ action: 'assistant', question: '我的计划有几个' });
  const l5 = logs()[0];
  ok(r5b.ok && l5 && l5.refunded !== true && l5.tokens === 10, '5 调了模型再失败（问885：词表兜底取数作答、不再报连不上）：不退次数、token 记实际 10（实得 ' + (l5 && l5.tokens) + '）');
  // ⑥ 总预算
  seed(); as('o-s');
  if (llm._setBudgetMs) llm._setBudgetMs(80);
  llm._setModel(() => new Promise(() => {}));
  const t0 = Date.now(); const r6 = await Promise.race([ai.main({ action: 'assistant', question: '我的计划有几个' }), new Promise(res => setTimeout(() => res({ ok: false, hung: true }), 3000))]);
  const l6 = logs()[0];
  ok(!r6.ok && !r6.hung && Date.now() - t0 < 5000 && l6 && l6.fallback === true && l6.pending === false, '6 模型挂起：到预算按失败返回并结算留痕（' + (Date.now() - t0) + 'ms，pending=' + (l6 && l6.pending) + '）');
  if (llm._setBudgetMs) llm._setBudgetMs(40000);
  // ⑫ 重答：首答查 getStock 数不对，重答另查 getMyPlans；审计参数、意图要含实际执行的两轮
  seed(); as('o-s'); n = 0;
  llm._setModel(async p => {
    n++;
    const isRetry = /只用工具结果里的数/.test(JSON.stringify(p.messages));
    const hasTool = p.messages.some(m => m.role === 'tool');
    if (!hasTool) return { messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [tc('c' + n, isRetry ? 'getMyPlans' : 'getStock')] }]), usage: { total_tokens: 3 } };
    const say = isRetry ? '我的计划目前一共 0 条。' : '库存合计 98765 吨。';
    return { text: say, messages: p.messages.concat([{ role: 'assistant', content: say }]), usage: { total_tokens: 3 } };
  });
  const r12 = await ai.main({ action: 'assistant', question: '库存和我的计划' });
  const l12 = logs()[0], tools = ((l12 && l12.toolArgs) || []).map(t => t.tool).join();
  ok(l12 && /getStock/.test(tools) && /getMyPlans/.test(tools), '12 留痕的工具审计含首答与重答实际执行的两轮（实得 ' + tools + '）');
  ok(l12 && /getMyPlans/.test(l12.intent || ''), '12 意图按全部实际执行的工具重算（实得 ' + (l12 && l12.intent) + '）');
  // ⑬ histOff（只判断有没有配，不读值）
  seed(); as('o-s');
  const qk = Object.keys(asst.QUICK)[0];
  const rq = await ai.main({ action: 'assistant', quick: qk });
  const hasKey = Object.prototype.hasOwnProperty.call(process.env, 'AI_HIST_KEY');
  ok(!hasKey, '13 前提：本演练进程没配 AI_HIST_KEY');
  ok(rq.ok && rq.data && rq.data.histOff === true, '13 未配时快捷问答返回 histOff:true（ok=' + rq.ok + '）');
  done('d1803');
})().catch(e => { console.log('  ❌ 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
