// d4941 · 问313-4 / 问197：问句带单号走固定流程——程序直接按单号并行取数（getDocStatus），一次交模型成文，不再先让模型选一轮工具。
// 判什么：① 带单号的问法模型只调用 1 次、不带工具；AI_PREROUTE=0 回原两轮；② 取数仍走 runTool（客户、无该工具的岗位不预取）；
//   ③ 研判词、接上文、导出不预取；④ 评测桩：带 expect.tools 的题关预取（harness 规则）；⑤ 改写提示给程序补写的字数留余量（revise extra）。
// 反证：D4941_MUT=no_docno 撤掉单号分支必须有断言变红；E／F 是源码核对，撤掉 harness 关预取或 revise 余量即变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');

const MUT = process.env.D4941_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const fs = require('fs');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
if (MUT === 'no_docno') { const mm = load('cloudfunctions/ai/preroute.js', { replace: [{ from: "if (dm && Array.isArray(o.allowed)", to: "if (false && dm && Array.isArray(o.allowed)" }] }); const f = path.join(AI, 'preroute.js'); require.cache[f] = { id: f, filename: f, loaded: true, exports: mm.exports || mm, children: [], paths: [] }; }
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
const tc = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args || {}) } });
let SEEN = [], PLAN = [];
llm._setModel(async p => {
  SEEN.push({ tools: (p.tools || []).length, maxSteps: p.maxSteps });
  const msgs = p.messages || [], toolMsgs = msgs.filter(m => m.role === 'tool');
  let msg;
  if ((p.tools || []).length === 0) { const lastU = String(msgs[msgs.length - 1].content || ''); const i = lastU.indexOf('查好下面的数据'); const m = lastU.slice(Math.max(i, 0)).match(/】\n([\s\S]*?)(?=\n【|$)/); msg = { role: 'assistant', content: m ? m[1].trim() : '没有数据' }; }
  else if (!toolMsgs.length) msg = { role: 'assistant', content: '', tool_calls: PLAN.map((c, i) => tc('c' + i, c.name, c.args)) };
  else msg = { role: 'assistant', content: toolMsgs.map(t => String(t.content)).join('\n') };
  return { text: msg.content, messages: msgs.concat([msg]), usage: { total_tokens: 1 } };
});
const ask = async (who, q, extra, plan) => { SEEN = []; PLAN = plan || []; as(who); seed(S); const r = await ai.main(Object.assign({ action: 'assistant', question: q }, extra || {})); return (r && r.data) || r || {}; };
(async () => {
  // 问1305-132 重钉：问1085 后电商分公司是撤销单位，夹具单号 SJTH-202609-031 归电商业务甲，总经理查不到会回落到模型选工具；改用单据本人 o-sA 问，判据不变
  const Q = '查一下 SJTH-202609-031 到哪一步了';
  delete process.env.AI_PREROUTE;
  const d1 = await ask('o-sA', Q, null, [{ name: 'getDocStatus', args: { docNo: 'SJTH-202609-031' } }]);
  const n1 = SEEN.length;
  ok(n1 === 1 && SEEN[0].tools === 0 && SEEN[0].maxSteps === 1, 'A 带单号：模型只调用 1 次、不带工具、maxSteps 1（实际 ' + n1 + ' 次）');
  ok(/^getDocStatus:docNo/.test('') || String(d1.intent) === 'getDocStatus', 'A 意图记 getDocStatus（' + d1.intent + '）');
  ok(/SJTH-202609-031/.test(String(d1.text)), 'A 回答带该单号（' + String(d1.text).slice(0, 40).replace(/\n/g, ' ') + '）');
  process.env.AI_PREROUTE = '0';
  await ask('o-sA', Q, null, [{ name: 'getDocStatus', args: { docNo: 'SJTH-202609-031' } }]);
  ok(SEEN.length >= 2, 'B AI_PREROUTE=0 回原两轮（实际 ' + SEEN.length + ' 次）');
  delete process.env.AI_PREROUTE;
  await ask('o-g', Q, null, []);
  ok(SEEN.every(s => s.tools > 0), 'C 客户不预取（调用 ' + SEEN.length + ' 次均带工具）');
  const PR = require(path.join(AI, 'preroute.js')), asst = require(path.join(AI, 'assistant.js'));
  const base = { role: 'sales', allowed: ['getDocStatus', 'getStock'], today: '2026-10-30', asst, staff: [] };
  const pk = PR.pick(Q, base);
  ok(!!pk && pk.id === 'docNo' && pk.calls.length === 1 && pk.calls[0].tool === 'getDocStatus' && pk.calls[0].args.docNo === 'SJTH-202609-031', 'D 单元：命中唯一工具 getDocStatus，参数就是问句里的单号');
  ok(PR.pick(Q, Object.assign({}, base, { allowed: ['getStock'] })) === null, 'D 单元：本岗位没有该工具不预取');
  ok(PR.pick(Q, Object.assign({}, base, { hasFile: true })) === null && PR.pick(Q, Object.assign({}, base, { off: true })) === null, 'D 单元：带文件、开关关不预取');
  { const h = PR.pick(Q, Object.assign({}, base, { hasHistory: true })); ok(!!h && h.id === 'docNo', '问1020-01 D 单元：接上文但问句自己带单号，照走固定流程'); }
  ok(PR.pick('那 SJTH-202609-031 呢', Object.assign({}, base, { hasHistory: true })) === null, '问1020-01 D 单元：接上文且带指代的仍交模型');
  ok(PR.pick(Q, Object.assign({}, base, { role: 'guest' })) === null, 'D 单元：客户不预取');
  ok(PR.pick('SJTH-202609-031 为什么还没批', base) === null && PR.pick('导出 SJTH-202609-031', base) === null, 'D 单元：研判词、导出不预取');
  ok(PR.pick('今天出库多少吨', base) === null || PR.pick('今天出库多少吨', base).id !== 'docNo', 'D 单元：不带单号不走单号分支');
  // E harness：带 expect.tools 的题关预取（评测桩不记程序取的工具）
  const hz = fs.readFileSync(path.join(__dirname, 'aieval/harness.js'), 'utf8');
  ok(/needSel[\s\S]{0,200}AI_PREROUTE = '0'/.test(hz), 'E harness：expect.tools／toolDescHas 的题评测时关预取');
  // F revise：lencap 提示给程序补写的字数留余量
  const rv = fs.readFileSync(path.join(AI, 'revise.js'), 'utf8');
  ok(/o\.extra/.test(rv) && /extra:/.test(fs.readFileSync(path.join(AI, 'index.js'), 'utf8')), 'F revise：压短字数扣掉程序补写部分（extra）');
  process.exit(K ? 1 : 0, console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K));
})();
