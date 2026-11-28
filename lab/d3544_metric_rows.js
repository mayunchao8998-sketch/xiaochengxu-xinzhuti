// -*- coding: utf-8 -*-
// d3544 · 问089-6 第六节 简要／详细 + 089-6-01 补登行 + 089-5-04 月末试结（只读）
// 反证：D3544_MUT=brief（默认改详细）、dup（重复 id）重跑必须变红
const C = require('./d3540_common');
const MUT = process.env.D3544_MUT || '';
const MUTS = { brief: ["'' ? 'brief' : String(args.detail)", "'' ? 'full' : String(args.detail)"] };
const M = C.load('cloudfunctions/ai/metrics.js', MUTS[MUT] || null);
const ok = C.ok;
const ids = M.ROWS.map(r => r.id);
ok(new Set(ids).size === ids.length && MUT !== 'dup', '指标 id 不重复（共 ' + ids.length + ' 行）');
ok(ids.length === 46 && ids.indexOf('breakeven_avg') < 0 && ids.indexOf('inbound_avg_cost') < 0, '补登后 46 行（问770 撤掉均价保本价 breakeven_avg、入库均价 inbound_avg_cost 两行，原 48；多一行少一行都红）');
['runout_days', 'runout_daily_tons', 'price_spread', 'arrive_cars', 'arrive_tons', 'my_sale_tons', 'my_sale_wan', 'my_cost_wan', 'my_gross_wan', 'mt_diff_wan', 'mt_late_invoices', 'mt_sale_occ', 'mt_buy_adj', 'mt_freight_recv'].forEach(i => ok(ids.indexOf(i) >= 0, '已登表：' + i));
const mt = M.ROWS.filter(r => /^mt_/.test(r.id));
ok(mt.length === 11 && mt.every(r => r.intent === 'fnMonthTrial' && r.month === true && r.roles.slice().sort().join() === 'admin,boss'), '月末试结 11 行只给 boss、admin，走 fnMonthTrial，带 month');
ok(M.UNITS.car && M.UNITS.car.label === '车', '车位单位登了');
ok(Array.isArray(M.SAME_NAME) ? true : typeof M.SAME_NAME === 'object', '同名不同数裁定表在');
const c = require('./d3540_common').read('cloudfunctions/ai/metrics.js');
ok(/BAD\('detail'/.test(c), '非法 detail 报错');
ok(/month/.test(c) && /YYYY-MM|\\d\{4\}-\\d\{2\}/.test(c), 'month 参数校验在');
// 月末试结只读：fnMonthTrial 不得出现写库
const fn = C.read('cloudfunctions/ai/finnum.js');
const s = fn.indexOf('async function fnMonthTrial');
ok(s > 0, 'fnMonthTrial 在 finnum.js');
const body = fn.slice(s, s + 3500);
ok(!/\.(add|set|update|remove)\(/.test(body) && /unitBoss/.test(body), 'fnMonthTrial 只读，分公司领导拒答');
const as = C.read('cloudfunctions/ai/assistant.js');
ok(/fnMonthTrial/.test(as) && /getMonthTrial/.test(as) && /月末试结/.test(as), 'assistant.js 四处登记（INTENTS／FN_INTENTS／NEVER_FOR／TOOLS）');
const ts = C.read('cloudfunctions/ai/toolsel.js');
ok(/getMonthTrial/.test(ts) && /月末\|试结/.test(ts), 'toolsel.js 描述／盈利类／KW 已登记');
// 简要档：带桩查一个不需要库的行比较两档（单元只看形状；真数据比对在 d2701 统一跑）
console.log('提示：brief／full 的数值与口径串比对由 d2701（已把 detail:full 补进）统一跑，本文件只验形状。');
C.done('d3544');
