// d2732 · 问088 L214：工具选择混淆矩阵，找最易混的两类。
// 反证：删掉 aieval/tools/confusion.js 重跑，崩溃（全红）。末行「共 N 项，通过 M，失败 K」。
const C = require('./aieval/tools/confusion'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const cases = [{ id: 'a', expect: { tools: ['getStock'] } }, { id: 'b', expect: { tools: ['getUnitStock'] } }, { id: 'c', expect: { tools: ['getPlan', 'getBizSummary'] } }, { id: 'd', expect: {} }];
const row = (id, tools, extra) => Object.assign({ id: id, tools: tools, pass: true, pipe: false }, extra || {});
let b = C.build([row('a', ['getStock']), row('b', ['getStock']), row('b', ['getStock']), row('b', ['getUnitStock'])], cases);
ok(b.n === 4 && b.err === 2 && b.wrong[0].pair === 'getUnitStock→getStock' && b.wrong[0].count === 2, '1 库存与寄存余额混：最易混一对');
ok(/^混淆矩阵：4 次调用，选错 2 次，不足 3 次不下结论，最易混 getUnitStock→getStock（2 次）$/.test(C.line(b)), '2 错误不足 3 次只列不下结论，行原文');
b = C.build([row('c', ['getBizSummary']), row('c', ['getPlan'])], cases);
ok(b.err === 0, '3 期望里任一个都算对');
b = C.build([row('a', [])], cases);
ok(b.wrong[0].pair === 'getStock→无', '4 没调工具记为「无」');
b = C.build([row('d', ['getStock']), row('zzz', ['x'])], cases);
ok(b.n === 0 && /没有可比的题/.test(C.line(b)), '5 没写期望工具的题、不认识的题不进矩阵');
b = C.build([row('a', ['getMargin'], { pipe: true })], cases);
ok(b.n === 0, '6 管道题不进矩阵');
b = C.build([row('a', ['getStock']), row('a', ['getStock'])], cases);
ok(/全部选对，无混淆/.test(C.line(b)), '7 全对时的行');
b = C.build([row('a', ['getMargin']), row('a', ['getMargin']), row('b', ['getStock']), row('b', ['getStock']), row('b', ['getStock'])], cases);
ok(b.wrong.length === 2 && b.wrong[0].count > b.wrong[1].count, '8 多对时按次数从多到少排');
ok(b.wrong[0].pair === 'getUnitStock→getStock' && b.wrong[0].count === 3, '9 次数多的排第一');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
