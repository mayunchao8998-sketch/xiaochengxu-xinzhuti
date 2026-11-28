// -*- coding: utf-8 -*-
// d4753 问217-4：原因类文字必须有出处。
//  ① 工具结果里没有的原因（「因为钢厂检修」）→ 整句删，换「原因没法确定，不乱猜」；数字句保留
//  ② 原因在工具结果里有依据 → 保留；业务规矩类原因（先款后货）→ 保留
//  ③ 与问句类别无关（查库存、查销售都管，不限审批／周报）
//  ④ 反证：摘掉 attrib → ① 变红（问666 ④ 后「钢厂检修」这类行情句另被 nocall 行情硬拦兜住，探针句改用不带行情词的「客户资金紧张」，保证只有归因闸能拦；行情句另验兜底）
const { ai, S, as, d, seed, fake } = require('./d2050_common');
const AT = require('../cloudfunctions/ai/attrib.js');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const U = (id, name, role) => ({ _id: id, _openid: 'o-' + id, name: name, role: role, status: 'active', phoneVerified: true, orgUnit: '公司领导' });
const OUT = id => ({ _id: id, code: 'SJTH-' + id, mode: 'out', voided: false, date: d(2), party: '丙客户有限公司', truck: '晋A' + id, salesOpenid: 'o-sA', salesManager: '周甲', orgUnit: '公司领导', items: [{ spec: 'Φ16×9000', weight: 20, pieces: 8, price: 3300, settled: true }] });
async function run(q, say) {
  seed(S2 => { S2.users.push(U('ad', '运维', 'admin'), U('sA', '周甲', 'sales')); S2.orders.push(OUT('a1')); });
  as('o-ad'); fake([{ call: 'getSales', args: {} }, { say: say }], {});
  return (await ai.main({ action: 'assistant', question: q })).data.text;
}
(async () => {
  let t = await run('这个月卖得怎么样，有什么问题吗', '本月成交 30.000 吨。因为钢厂检修导致销量偏低。');
  ok(/30\.000 吨/.test(t) && !/钢厂检修/.test(t) && /原因没法确定，不乱猜/.test(t), '①无据原因句被换成没法确定，数字句保留：' + t);
  t = await run('这个月卖得怎么样，有什么问题吗', '本月成交 30.000 吨。因为先款后货，所以按到账出货。');
  ok(/先款后货/.test(t) && !/不乱猜/.test(t), '②业务规矩类原因保留');
  t = await run('这个月卖得怎么样，有什么问题吗', '本月成交 30.000 吨，原因是平均成交价没有变化。');
  ok(/平均成交价没有变化/.test(t) && !/不乱猜/.test(t), '②工具结果里有的词作原因→保留：' + t);
  const q = '库存还有多少吨';
  t = await run(q, '本月成交 30.000 吨。由于港口封航，所以走量慢。');
  ok(!/港口封航/.test(t), '③非审批类问句也管');
  const orig = AT.fix; AT.fix = (x) => ({ text: x, n: 0 });
  t = await run('这个月卖得怎么样，有什么问题吗', '本月成交 30.000 吨。因为钢厂检修导致销量偏低。');
  ok(/钢厂检修/.test(t) === false, '④a 摘掉归因闸后「钢厂检修」仍被问666 行情硬拦拦下（双保险，行情词句不再单靠归因闸）：' + t);
  t = await run('这个月卖得怎么样，有什么问题吗', '本月成交 30.000 吨。因为客户资金紧张导致销量偏低。');
  ok(/资金紧张/.test(t), '④反证：摘掉归因闸→无据原因句留着（变红证明①有效，句子不带行情词，只有归因闸能拦）');
  AT.fix = orig;
  t = await run('这个月卖得怎么样，有什么问题吗', '本月成交 30.000 吨。因为客户资金紧张导致销量偏低。');
  ok(!/资金紧张/.test(t) && /30\.000 吨/.test(t) && /原因没法确定，不乱猜/.test(t), '①b 归因闸在位：不带行情词的无据原因句被换成没法确定，数字句保留：' + t);
  console.log(bad ? '红 ' + bad : 'd4753 全绿'); process.exit(bad ? 1 : 0);
})();
