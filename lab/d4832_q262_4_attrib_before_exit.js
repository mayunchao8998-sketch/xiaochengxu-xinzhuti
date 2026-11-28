// -*- coding: utf-8 -*-
// d4832 · 问262-4 attrib（无据归因句撤换）必须在出口闸（guard.outFix）之前，出口闸是改模型文字的最后一道。
// 判什么：
//   ① 顺序：一次完整问答里，所有改模型文字的闸（attrib、claimcheck、fabgate、layout、lencap）的最后一次调用都在 guard.outFix 之前，payguard 在 outFix 之后；
//   ② 重答路径：首答有数没核准→重答；重答里的无据归因句也必须被换成「原因没法确定，不乱猜。」（原来重答的文字绕过 attrib）；固定句以「。」结尾；
//   ③ 非空判：正常首答路径的无据归因句照旧被换（不只重答）。
// 反证：D4832_MUT=late 把 attrib 挪到出口闸之后 → ①变红；去掉 index.js 出口闸前那道 attrib（改前状态）→ ②变红。
// 末行「共 N 项，通过 M，失败 K」。
const { ai, S, as, d, seed, fake } = require('./d2050_common');
const AT = require('../cloudfunctions/ai/attrib.js'), GD = require('../cloudfunctions/ai/guard.js'), CC = require('../cloudfunctions/ai/claimcheck.js'), FB = require('../cloudfunctions/ai/fabgate.js'), LO = require('../cloudfunctions/ai/layout.js'), LC = require('../cloudfunctions/ai/lencap.js'), PG = require('../cloudfunctions/ai/payguard.js');
const MUT = process.env.D4832_MUT || '';
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const U = (id, name, role) => ({ _id: id, _openid: 'o-' + id, name: name, role: role, status: 'active', phoneVerified: true, orgUnit: '公司领导' });
const OUT = id => ({ _id: id, code: 'SJTH-' + id, mode: 'out', voided: false, date: d(2), party: '丙客户有限公司', truck: '晋A' + id, salesOpenid: 'o-sA', salesManager: '周甲', orgUnit: '公司领导', items: [{ spec: 'Φ16×9000', weight: 30, pieces: 12, price: 3300, settled: true }] });
const ORDER = [];
const spy = (mod, key, tag) => { const f = mod[key]; mod[key] = function () { ORDER.push(tag); return f.apply(this, arguments); }; };
spy(AT, 'fix', 'attrib'); spy(GD, 'outFix', 'outFix'); spy(CC, 'retract', 'claimcheck'); spy(FB, 'retract', 'fabgate'); spy(LO, 'conclusionFirst', 'layout'); spy(LC, 'capText', 'lencap'); spy(PG, 'fix', 'payguard');
if (MUT === 'late') { const f = GD.outFix; GD.outFix = function () { const r = f.apply(this, arguments); ORDER.push('attrib'); return r; }; }
async function run(q, script) {
  seed(S2 => { S2.users.push(U('ad', '运维', 'admin'), U('sA', '周甲', 'sales')); S2.orders.push(OUT('a1')); });
  ORDER.length = 0;
  as('o-ad'); fake(script, {});
  return (await ai.main({ action: 'assistant', question: q })).data.text;
}
(async () => {
  const Q = '这个月卖得怎么样，有什么问题吗';
  // ③ 首答路径
  let t = await run(Q, [{ call: 'getSales', args: {} }, { say: '本月成交 30.000 吨。因为钢厂检修导致销量偏低。' }]);
  ok(!/钢厂检修/.test(t) && /原因没法确定，不乱猜。/.test(t), '③ 首答路径无据归因句被换成固定句（以「。」结尾）：' + t.slice(0, 50));
  // ① 顺序
  const lastIdx = tag => ORDER.lastIndexOf(tag);
  const gates = ['attrib', 'claimcheck', 'fabgate', 'layout', 'lencap'];
  const oi = ORDER.indexOf('outFix');
  ok(oi >= 0 && ORDER.lastIndexOf('outFix') === oi, '① 出口闸 outFix 本轮恰好执行一次（调用序：' + ORDER.join('>') + '）');
  ok(gates.every(g => lastIdx(g) < oi), '① attrib、claimcheck、fabgate、layout、lencap 的最后一次调用都在出口闸之前');
  ok(lastIdx('attrib') >= 0 && lastIdx('attrib') < oi, '① attrib 确实执行过且在出口闸之前（防空判）');
  ok(lastIdx('payguard') > oi, '① payguard 在 outFix 之后（出口闸链：attrib → outFix → payguard）');
  // ② 重答路径：首答带一个没出处的数（999.000 吨）→ 核数拦下 → 重答；重答带无据归因句
  t = await run(Q, [{ call: 'getSales', args: {} }, { say: '本月成交 999.000 吨。' }, { say: '本月成交 30.000 吨。因为客户资金紧张导致销量偏低。' }]);   // 问666 ④ 后「钢厂检修」带行情词会先被行情硬拦换成别的固定句，不能证明 attrib 在重答路径跑过；换不带行情词的原因句
  ok(!/资金紧张/.test(t) && /原因没法确定，不乱猜。/.test(t), '② 重答里的无据归因句也被换：' + t.slice(0, 60));
  ok(/30\.000/.test(t), '② 重答的数字句保留（走的是重答）：' + t.slice(0, 40));
  const oi2 = ORDER.indexOf('outFix');
  ok(ORDER.slice(0, oi2).filter(x => x === 'attrib').length >= 2, '② 重答路径 attrib 在出口闸前又跑了一次（调用序：' + ORDER.join('>') + '）');
  process.exit(K ? 1 : 0, console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K));
})();
