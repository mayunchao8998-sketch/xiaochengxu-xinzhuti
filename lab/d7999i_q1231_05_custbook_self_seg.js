// -*- coding: utf-8 -*-
// 演练 d7999i · 问1231-05：客户额度页（pages/custbook）认自营分段；自营行 noCredit 只画预付块、不画赊销块、不进详情页。
//   钉前端：分段条不再 consign-only、选自营传 self；fmt.books/row 对 noCredit 只出预付；集采／本部行照旧两块。反证：撤任一处要红。
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../miniprogram/pages/custbook');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const F = require(path.join(root, 'fmt.js'));
const mk = extra => Object.assign({ customerKey: 'k', customerName: '甲', prepay: { paidFen: 1000000, occFen: 300000, availFen: 700000, flag: '' }, credit: { limitFen: 500000, occFen: 100000, availFen: 400000, flag: '' } }, extra || {});
const two = F.row(mk()), one = F.row(mk({ noCredit: true, credit: { limitFen: 0, occFen: 0, arFen: 0, availFen: 0, flag: '' } }));
ok(two.books.length === 2 && two.books[1].t === '赊销' && !two.noCredit, '集采／本部行：预付＋赊销两块（照旧）');
ok(one.books.length === 1 && one.books[0].t === '预付' && one.noCredit === true, '自营行 noCredit：只有预付一块，不画赊销');
ok(one.books[0].v1 === '1.000' && one.books[0].v2 === '0.300' && one.books[0].v3 === '0.700', '自营预付数：万元 3 位（已打款 1.000、已占用 0.300、可用 0.700）');
const over = F.row(mk({ noCredit: true, prepay: { paidFen: 0, occFen: 100, availFen: -100, flag: 'over' } }));
ok(over.flag === 'over' && over.tag === '超额', '自营行超额标记取预付的 flag');
const w = rd('index.wxml'), j = rd('index.js');
ok(!/consign-only/.test(w), '分段条不再 consign-only（出自营段）');
ok(/item\.noCredit \? 'noop' : 'open'/.test(w) && /wx:if="\{\{!item\.noCredit\}\}"/.test(w), '自营行不进详情页、不画右箭头');
ok(/return b; \} catch/.test(j) && /d\.selfBook/.test(j), '选自营传 self，回包 selfBook 显示「自营」');
console.log(bad ? '❌ d7999i 有 ' + bad + ' 处失败' : '✅ d7999i 全过'); process.exit(bad ? 1 : 0);
