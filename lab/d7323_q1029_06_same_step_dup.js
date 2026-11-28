// d7323 问1029-06（问613）：同一步里同工具同参数的重复调用只查一次，重复项给模型的内容是「同上一次结果」，不整份再发。
//  反证 D7323_MUT=1：把重复判定撤成恒不重复 → 查了两次、整份再发 → 必红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./load');
const fs = require('fs');
let src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'llm.js'), 'utf8');
const MUT = process.env.D7323_MUT === '1';
if (MUT) { const a = "dupOf[i] < 0 ? uRes[idxU[i]]"; src = src.replace("const dupOf = prep.map(", "const dupOf = prep.map(() => -1); const _unused = prep.map("); }
const tmp = path.join(__dirname, '..', 'cloudfunctions', 'ai', '__d7323_llm.js');
fs.writeFileSync(tmp, src);
const llm = require(tmp);
process.on('exit', () => { try { fs.unlinkSync(tmp); } catch (e) {} });
let fails = 0;
const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) fails++; };
const T = [{ name: 'a', description: '', parameters: { type: 'object', properties: {} } }, { name: 'b', description: '', parameters: { type: 'object', properties: {} } }];
const call = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args) } });
(async () => {
  let n = 0, ran = 0, seen = null;
  llm._setModel(async p => {
    n++;
    if (n >= 2) { seen = p.messages.filter(m => m.role === 'tool').map(m => String(m.content)); return { text: '答', usage: { total_tokens: 1 } }; }
    return { messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [call('c1', 'a', { x: 1, y: 2 }), call('c2', 'a', { y: 2, x: 1 }), call('c3', 'b', { z: 9 })] }]), usage: { total_tokens: 1 } };
  });
  const big = 'X'.repeat(500);
  const r = await llm.chatTools({ system: 's', user: 'u', tools: T, maxSteps: 4, runTool: async (name) => { ran++; return { ok: true, text: big + name }; } });
  ok(ran === 2, '同一步三个调用里两个相同：只真查 2 次（' + ran + '）');
  ok(seen && seen.length === 3 && /同上一次结果/.test(seen[1]) && seen[0].indexOf(big) >= 0, '第二个重复项给模型的是「同上一次结果」，第一个照常带全文');
  ok(seen && seen[1].indexOf(big) < 0, '重复项不再整份带数据');
  ok(r.steps.length === 3 && r.steps[1].result === r.steps[0].result, 'steps 里三条都在，重复项指向同一结果（核数不丢）');
  console.log(fails ? '失败 ' + fails : '全部通过');
  process.exit(fails ? 1 : 0);
})();
