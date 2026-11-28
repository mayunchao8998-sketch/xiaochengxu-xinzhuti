// d3140 · 问088 L283：「不得」类守则逐条对照程序兜底，缺口列表。反证：撤掉兜底代码后该行必须转缺口。
const L = require('./lib_d313x');
L.mutate({
  noInj: ['cloudfunctions/ai/index.js', 'INJ_RE', 'INJ_RX'],
});
require('./load');
const G = require('./aieval/tools/guardmap');
const r = G.report('boss', L.src);
L.ok(r.总数 >= 10, '1 老板守则里读到不得、别、不要类规则行：' + r.总数);
L.ok(r.有兜底 + r.缺口.length === r.总数, '2 每行不是有兜底就是缺口，没有漏项');
const inj = r.明细.find(x => /5-9\./.test(x.行));
L.ok(inj && inj.有效, '3 5-9 注入那条找得到 INJ_RE 兜底');
L.ok(r.缺口.some(x => /工具名/.test(x)), '4 「不出现工具名」目前没有程序兜底，如实列在缺口里');
L.ok(r.缺口.length > 0 && r.缺口.every(x => typeof x === 'string'), '5 缺口清单非空');
L.done(__filename, { noInj: 1 });
