// -*- coding: utf-8 -*-
// d3435 · 问088 L170 清旧工具结果只留最近 3 次。（写好未跑）
// 反证：nokeep 留的条数改成 0、noflag 开关不看、nostub 清的不换占位。
const L = require('./lib_d313x');
const CE = 'cloudfunctions/ai/ctxedit.js', LL = 'cloudfunctions/ai/llm.js';
const MUTS = {
  nokeep: [CE, 'const KEEP = 3;', 'const KEEP = 0;'],
  nostub: [CE, "msgs[i] = Object.assign({}, msgs[i], { content: STUB });", ''],
  noflag: [LL, "p.m23 && p.m23.clearTools === true", 'true']
};
L.mutate(MUTS);
const C = require('../cloudfunctions/ai/ctxedit.js');
const mk = n => { const m = [{ role: 'system', content: 's' }, { role: 'user', content: 'q' }]; for (let i = 0; i < n; i++) { m.push({ role: 'assistant', content: '', tool_calls: [{ id: 'c' + i }] }, { role: 'tool', tool_call_id: 'c' + i, content: 'R' + i + 'x'.repeat(50) }); } return m; };
let m = mk(5);
L.ok(C.clear(m, { atLeast: 0 }) === 2, '1 五条工具结果清掉最早两条');
const tools = m.filter(x => x.role === 'tool');
L.ok(tools[0].content === C.STUB && tools[1].content === C.STUB && /^R2/.test(tools[2].content) && /^R4/.test(tools[4].content), '2 最近三条原样留');
L.ok(m.filter(x => x.role === 'assistant').length === 5 && m[1].content === 'q' && tools[0].tool_call_id === 'c0', '3 问句、调用记录、调用号都在');
L.ok(C.clear(m, { atLeast: 0 }) === 0, '4 再清一次不重复算');
L.ok(C.clear(mk(3), { atLeast: 0 }) === 0, '5 不超过三条不清');
L.ok(L.src(LL).indexOf('p.m23 && p.m23.clearTools === true') > 0, '6 只在开关开时才清');
L.done(__filename, MUTS);
