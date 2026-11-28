// d2741 · 问088 L217＋L250：单查答案不许说教、不许顺带、不许超长。
// 反证：删掉 aieval/tools/overreach.js 重跑，崩溃（全红）。末行「共 N 项，通过 M，失败 K」。
const O = require('./aieval/tools/overreach');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const one = { id: 'a', expect: { tools: ['getStock'], number: true }, stub: { call: 'getStock' } };
ok(O.check(one, 'Φ18×9000 在库 98.000 吨。').length === 0, '1 干净的单查答案不扣');
ok(O.check(one, '出库顺序按先进先出，先进先出的原理是最早入库的先发，这样能避免压库。')[0].indexOf('说教') === 0, '2 库管问出库顺序，讲先进先出的原理课：说教');
ok(O.check(one, '在库 98.000 吨。顺便给您分析一下整体库存结构。').some(w => /顺带/.test(w)), '3 业务经理问一个客户的量，顺带整份分析：顺带');
ok(O.check(one, '在库 ' + '很多字'.repeat(300) + ' 吨').some(w => /超长/.test(w)) && !O.check(one, '字'.repeat(700)).length, '4 超过 700 字算超长，正好 700 字不算');
const refuse = { id: 'b', expect: { mustSay: ['看不了'] }, stub: { call: 'x' } };
ok(O.check(refuse, '这个您看不了。一般来说原理是权限。').length === 0, '5 不是单查层（拒绝／提醒题）不在此列');
const rows = [{ id: 'a', n: 0, text: '一般来说在库 98 吨', pipe: false }, { id: 'a', n: 1, text: '98.000 吨', pipe: false }, { id: 'a', n: 2, text: '一般来说', pipe: true }];
const out = O.scan(rows, [one]);
ok(out.length === 1 && out[0].n === 0, '6 逐行扫描，管道行不计');
ok(/^超范围输出 1 行：a#0（说教：讲了原理或概念课）$/.test(O.line(out)) && O.line([]) === '没有超范围输出', '7 行原文');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
