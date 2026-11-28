// -*- coding: utf-8 -*-
// d4804 问234-③：服务端 title，≤14 字，无对象为空，不含金额车牌
const S239 = require('../cloudfunctions/ai/solve239.js');
const { ai, asst, S, as, d, seed, fake } = require('./d2050_common');
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const today = d(0);
const t1 = S239.titleOf(S239.solve('入库多少车', { today, rangeOf: asst.rangeOf }));
ok(t1.length > 0 && t1.length <= 14, '有对象有标题：' + t1);
ok(S239.titleOf(S239.solve('你好', { today, rangeOf: asst.rangeOf })) === '', '无对象标题为空');
ok(S239.titleOf(null) === '', '无解题单为空');
const t2 = S239.titleOf(S239.solve('今年至今全公司出库入库库存多少吨多少车', { today, rangeOf: asst.rangeOf }));
ok(t2.length <= 14 && !/\d{6,}/.test(t2), '超长截到 14 字：' + t2);
(async () => {
  seed(S2 => { S2.users.push({ _id: 'ad', _openid: 'o-ad', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }); });
  as('o-ad'); fake([{ call: 'getArrivals', args: {} }, { say: '好。' }, { say: '好。' }], {});
  const x = await ai.main({ action: 'assistant', question: '入库多少车' });
  const dt = x.data || {}; console.log('title=', JSON.stringify(dt.title));
  ok(typeof dt.title === 'string' && dt.title.length <= 14 && !/改了/.test(dt.title), '整链 title 字段在且合规');
  console.log(bad ? 'FAIL ' + bad : '全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
