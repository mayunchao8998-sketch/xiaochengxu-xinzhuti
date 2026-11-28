// d3146 · 问088 L318：给财务的出库单文件名带口径「FIFO」（基准价是 FIFO 逐批进价）；给客户那张不带。反证：撤掉后缀必须变红。
const L = require('./lib_d313x');
L.mutate({ noBasis: ['cloudfunctions/export/index.js', "'-财务-FIFO' : ''", "'-财务' : ''"] });
const s = L.src('cloudfunctions/export/index.js');
L.ok(/const finTag = \(type === 'finrecon'\) \? '-财务-FIFO' : '';/.test(s), '1 财务对账那张文件名缀 -财务-FIFO');
L.ok(/const fnB = name \+ nameTag \+ '-' \+ \(codeTag \|\| stamp\(\)\.replace\(\/-\/g, ''\)\) \+ finTag \+ '\.xlsx';/.test(s), '2 后缀拼在编号之后、扩展名之前，其他类型 finTag 为空不受影响');
L.ok(!/FIFO/.test((s.match(/const nameTag = [^\n]*/) || [''])[0]), '3 给客户的出库单名字不带口径');
L.done(__filename, { noBasis: 1 });
