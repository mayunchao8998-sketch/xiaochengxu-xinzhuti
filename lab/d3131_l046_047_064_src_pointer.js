// d3131 · 问088 L046／L047／L064：出处指针与数格。
// L046 回放存稳定 id、不存序号：history.turnOf 不带 src／cells／line。
// L047 行号约定：对外 line 只给 1 起的正整数；core.js 出口 li + 1。
// L064 全有全无按数格：一格的单号缺一张整格不挂，别的格照挂。
// 反证：MUT 撤修后必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const L = require('./lib_d313x');
L.mutate({
  hist_src: ['cloudfunctions/ai/history.js', '    fups: Array.isArray', '    src: d.src, cells: d.cells, fups: Array.isArray'],
  line_int: ['cloudfunctions/ai/assistant.js', 'Number.isInteger(Number(x.line)) && Number(x.line) > 0 ? { line: Number(x.line) } : {}', 'Number(x.line) > 0 ? { line: Number(x.line) } : {}'],
  whole_cell: ['cloudfunctions/ai/assistant.js', 'if (rows.length !== c.src.length) return;', ''],
  core_line: ['cloudfunctions/ai/core.js', 'line: li + 1, weight: w', 'line: li, weight: w']
});
require('./load');
const asst = require('../cloudfunctions/ai/assistant.js'), hist = require('../cloudfunctions/ai/history.js');
// L046
const t = hist.turnOf('问', { text: '答', steps: [{ tool: 'getStock', n: 3 }], src: [{ id: 'X1', line: 2, code: 'A' }], cells: [{ k: '在库', v: '1', src: [{ id: 'X1', line: 2 }] }] });
// 问088 L381 之后回合存「数格」本身（k／v 文字，供历史会话原样摆），但指针（src／id／line）一个都不许带
L.ok(!('src' in t) && !JSON.stringify(t).includes('"line"') && !JSON.stringify(t).includes('"src"') && !JSON.stringify(t).includes('X1') && !('src' in (t.cells[0] || {})), '1 L046 回放回合不存出处指针、不存行号（只存工具名和行数）');
L.ok(t.steps[0].n === 3 && t.steps[0].tool === 'getStock', '2 L046 回放仍存各来源行数');
// L047
const vis = { order: new Set(['1', '2']), plan: new Set() };
const mk = (src, v, chk) => [{ tool: 'qStock', result: { data: { total: 10, cells: [{ k: '在库', v: String(v), chk: chk || 'sum', src }] }, text: '合计 ' + v } }];
const ord = (id, t, line) => ({ kind: 'order', code: 'C' + id, id, t, line });
let r = asst.cellSources([], mk([ord('1', 4, 1), ord('2', 6, 2)], 10), vis);
L.ok(r['在库'] && r['在库'].length === 2 && r['在库'][0].line === 1 && r['在库'][1].line === 2, '3 L047 line 为 1 起的整数原样给出');
r = asst.cellSources([], mk([ord('1', 4, 0), ord('2', 6, 2.5)], 10), vis);
L.ok(r['在库'] && r['在库'].every(x => !('line' in x)), '4 L047 line 为 0 或小数时不带 line（不取整糊弄）');
r = asst.cellSources([], mk([ord('1', 4, -1), ord('2', 6, 3)], 10), vis);
L.ok(r['在库'] && !('line' in r['在库'][0]) && r['在库'][1].line === 3, '5 L047 负数不带 line');
const coreSrc = L.src('cloudfunctions/ai/core.js');
L.ok(/line: li \+ 1, weight: w/.test(coreSrc), '6 L047 core.js 出口把内部 0 起下标换成界面 1 起');
// L064
const two = [{ tool: 'qStock', result: { data: { total: 10, cells: [
  { k: '甲格', v: '1', chk: 'count', src: [ord('1', 4, 1), ord('9', 6, 1)] },
  { k: '乙格', v: '4', chk: 'sum', src: [ord('1', 4, 1)] }] }, text: '1 10 4' } }];
r = asst.cellSources([], two, vis);
L.ok(!r['甲格'] && r['乙格'] && r['乙格'].length === 1, '7 L064 甲格缺一张可见单（id 9 不在范围）整格不挂，乙格照挂');
two[0].result.data.cells[0].v = '2'; two[0].result.text = '2 10 4';
r = asst.cellSources([], two, { order: new Set(['1', '9']), plan: new Set() });
L.ok(r['甲格'] && r['甲格'].length === 2 && r['乙格'], '8 L064 都可见时两格都挂');
L.done(__filename, { hist_src: 1, line_int: 1, whole_cell: 1, core_line: 1 });
