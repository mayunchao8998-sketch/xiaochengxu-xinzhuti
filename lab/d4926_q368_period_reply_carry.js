// -*- coding: utf-8 -*-
// d4926 问368：10-31 日志里「今年至今（2026-01 至 2026-10-31）」是对 AI 选项的整句时段回复，没接上文，模型自编日期、到货工具答「查不了」。
//  整句只有时段、无对象／仓库／单位 → 接上一条本人问句；带对象的新问句、无上文都不动
const C = require('../cloudfunctions/ai/carry219.js');
const S = require('../cloudfunctions/ai/solve239.js');
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const h = [{ role: 'user', content: '闻喜库入库多少车？' }];
const r = C.rewrite('今年至今（2026-01 至 2026-10-31）', h);
ok(/闻喜库/.test(r) && /入库/.test(r) && /今年至今/.test(r), '时段整句接上文：' + r);
const sol = S.solve(r, { today: '2026-10-31' });
ok(sol.对象.indexOf('入库') >= 0 && sol.时间.from === '2026-01-01' && sol.时间.to === '2026-10-31' && sol.范围.仓库 === '闻喜库', '接后解题单：入库＋闻喜库＋全年起止');
ok(C.rewrite('今年至今（2026-01 至 2026-10-31）', []) === '今年至今（2026-01 至 2026-10-31）', '无上文不动');
ok(C.rewrite('今年闻喜库入库多少车', h) === '今年闻喜库入库多少车', '带对象的新问句不动');
ok(C.rewrite('十月份', [{ role: 'user', content: '姚旭升出了多少货' }]) === '姚旭升出了多少货，十月份', '原有短时段追问照旧');
ok(C.rewrite('你好，帮我查一下今年的情况吧', h) !== undefined, '长句不抛错');
console.log(bad ? 'FAIL ' + bad : '全部通过'); process.exit(bad ? 1 : 0);
