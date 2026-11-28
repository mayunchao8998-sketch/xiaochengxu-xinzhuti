// -*- coding: utf-8 -*-
// d6954 问953 第 10 轮真调（11-11 12:17）三处：
//  ① 轮3「上个月呢」：模型改查十月（空）、回答却报先查十一月的数 → staleRangeFix 整句换成「没查到」
//  ② 轮9：回答漏出「工具说明还没展开…把 getCustOverview 的说明补全」→ leakFix 整句删；
//     并且工具层：没展开的工具当场补展开后照常执行（不再回「请重新调用」）——见 index.js 的 TS.expand 处
//  ③ 轮18：没取到数的回答里不再补「成本层是账面的，不是实物批次」
// 反证：STALE 条件撤掉／LEAK_RE 置空／postfix 的「没取到」闸撤掉，对应项变红
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const asst = require(path.join(AI, 'assistant.js')), PF = require(path.join(AI, 'postfix.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const out = (args, empty) => ({ tool: 'getSalesSummary', args, result: empty ? { text: '没查到符合条件的数据。' } : { text: '销售 12.500 吨', table: [{ 吨: 12.5 }], data: { 吨: 12.5 } } });
const nov = { start: '2026-11-01', end: '2026-11-11' }, oct = { start: '2026-10-01', end: '2026-10-31' };
// ① 
const t1 = '我查了上个月（2026-10-01 到 2026-10-31）。销售 12.500 吨，销售额 37,500.00 元。';
const f1 = asst.staleRangeFix([out(nov), out(oct, true)], t1);
ok(f1 !== t1 && /没查到/.test(f1) && !/12\.500|37,500/.test(f1), '①a 后一次（十月）为空、回答报先一次的数 → 整句换成没查到，不带旧数：' + f1);
ok(asst.staleRangeFix([out(nov), out(oct)], t1) === t1, '①b 两次都有数 → 不动');
ok(asst.staleRangeFix([out(nov, true), out(oct)], t1) === t1, '①c 先空后有 → 不动');
ok(asst.staleRangeFix([out(nov)], t1) === t1, '①d 只调一次 → 不动');
const t1b = '十月没查到符合条件的数据。';
ok(asst.staleRangeFix([out(nov), out(oct, true)], t1b) === t1b, '①e 回答本来就说没查到 → 不动');
// ② 
const t2 = '按客户看，前三名是甲、乙、丙。工具说明还没展开，需要把 getCustOverview 的说明补全后再查。';
const f2 = asst.leakFix(t2);
ok(!/getCustOverview|工具说明|没展开|补全/.test(f2) && /前三名/.test(f2), '②a 漏内部话的句子被删，正常句留着：' + f2);
const f2b = asst.leakFix('工具说明还没展开，请重新调用 getCustOverview。');
ok(!/getCustOverview|工具说明/.test(f2b) && f2b.length >= 8, '②b 整段都是漏话 → 换成人话：' + f2b);
ok(asst.leakFix('本月销售 12.500 吨。') === '本月销售 12.500 吨。', '②c 正常回答不动');
// ③ 
const q = '这批毛利多少', c = { role: 'boss', q, data: {}, evid: [] };
const nd = PF.profitFix('没查到符合条件的数据。可以让我按在库成本（先进先出）查保本价再比。', c);
ok(!/成本层是账面的/.test(nd), '③a 没取到数的回答不补「成本层是账面的」：' + nd);
const wd = PF.profitFix('毛利 12,000.00 元，按先进先出算。', Object.assign({}, c, { data: { 毛利: 12000 }, evid: ['毛利 12000'] }));
ok(/账面|实物|先进先出/.test(wd), '③b 有数的回答口径照旧：' + wd);
console.log(bad ? '失败 ' + bad : '全过');
process.exit(bad ? 1 : 0);
