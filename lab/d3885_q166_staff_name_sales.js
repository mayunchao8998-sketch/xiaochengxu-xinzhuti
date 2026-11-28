// -*- coding: utf-8 -*-
// d3885 问166：问句里的人名是内部员工 → 按业务经理名下查，不当客户名
// 四件事：①party=员工名走 sales 过滤；②业务经理越权查别人名下被拒；③admin 可查全部；④「姚旭升出了多少货」离线直查到对口工具并带 sales
const { ai, asst, S, as, d, seed, fake } = require('./d2050_common');
const SQ = require('../cloudfunctions/ai/staffq.js');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
function mkSeed() {
  seed(S2 => {
    S2.users.push({ _id: 'ad', _openid: 'o-ad', name: '运维', role: 'admin', status: 'active', phoneVerified: true });
    S2.users.push({ _id: 'yao', _openid: 'o-yao', name: '姚旭升', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' });
    S2.orders.push({ _id: 'oy', code: 'SJTH-2', mode: 'out', voided: false, date: d(2), party: '丙客户有限公司', truck: '晋A22222', salesOpenid: 'o-yao', salesManager: '姚旭升', totalWeight: 40, totalSale: 132000,
      items: [{ spec: 'Φ16×9000', weight: 40, salePrice: 3300, saleAmount: 132000, truck: '晋A22222' }] });
  });
}
(async () => {
  mkSeed();
  // ① 模型把人名当 party 传 → 工具层改走 sales
  let rc = {}; fake([{ call: 'getOutbound', args: { party: '姚旭升', from: d(10), to: d(0) } }, { say: '好的。' }], rc);
  as('o-ad');
  let r = await ai.main({ action: 'assistant', question: '姚旭升名下客户拿了多少' });
  let t = JSON.stringify(r);
  ok(r.ok && /姚旭升 名下/.test(t) && /按账号和单据上的业务经理名合并统计/.test(t) && /40\.000/.test(t), '①party=员工名 → 注明按业务经理名下，且只含姚旭升的 40.000 吨');
  ok(!/1 车、30\.000|SJTH-1/.test(t), '①不混入别人名下的单');
  // ② 业务经理越权
  mkSeed(); rc = {}; fake([{ call: 'getOutbound', args: { sales: '姚旭升', from: d(10), to: d(0) } }, { say: '好的。' }], rc);
  as('o-sA');
  r = await ai.main({ action: 'assistant', question: '姚旭升出了多少货' });
  t = JSON.stringify(r);
  ok(/只能查自己名下/.test(t) && !/SJTH-2/.test(t), '②业务经理甲查姚旭升被拒，且不泄露单号');
  // 本人可查
  mkSeed(); rc = {}; fake([{ call: 'getOutbound', args: { sales: '姚旭升', from: d(10), to: d(0) } }, { say: '好的。' }], rc);
  as('o-yao');
  r = await ai.main({ action: 'assistant', question: '我这个月出了多少货' });
  t = JSON.stringify(r);
  ok(/SJTH-2/.test(t) && /40\.000/.test(t), '②本人查自己名下放行');
  // ③ admin 查全部：姚旭升与业务甲各自可查
  mkSeed(); rc = {}; fake([{ call: 'getOutbound', args: { sales: '业务甲', from: d(10), to: d(0) } }, { say: '好的。' }], rc);
  as('o-ad');
  r = await ai.main({ action: 'assistant', question: '业务甲出了多少货' });
  t = JSON.stringify(r);
  ok(/SJTH-1/.test(t) && !/SJTH-2/.test(t), '③admin 可查业务甲名下，且不混入姚旭升');
  // 库管、采购拒
  const L = SQ.build([{ _openid: 'o-yao', name: '姚旭升', role: 'sales', status: 'active' }, { _openid: 'o-sA', name: '业务甲', role: 'sales', status: 'active' }]);
  const kp = await SQ.apply({ role: 'keeper' }, { sales: '姚旭升' }, { staff: async () => L }, []);
  ok(kp.stop && kp.stop.refused, '③库管带 sales 被拒');
  // 客户名同名时不当员工
  const cp = await SQ.apply({ role: 'admin' }, { party: '姚旭升' }, { staff: async () => L }, [{ party: '姚旭升', mode: 'out' }]);
  ok(!cp.ids && cp.party === '姚旭升', '③真有同名客户时仍当客户名');
  // ④ 离线直查
  const allowed = ['getOutbound', 'getSales', 'getMargin'];
  const today = d(0);
  const qs = [['姚旭升出了多少货', 'getOutbound'], ['姚旭升这个月出了几车', 'getOutbound'], ['小姚发了多少', 'getOutbound'], ['姚旭升名下客户拿了多少', 'getOutbound'], ['姚总卖了多少', 'getSales'], ['姚旭升毛利多少', 'getMargin']];
  qs.forEach(([q, tool]) => {
    const x = SQ.direct(L, q, allowed, today, asst);
    ok(x && x.tool === tool && x.args.sales === '姚旭升', '④' + q + ' → ' + tool + ' sales=姚旭升');
  });
  ok(SQ.direct(L, '甲客户有限公司出了多少货', allowed, today, asst) === null, '④客户问句不被抢');
  console.log(bad ? '红 ' + bad : 'd3885 全绿');
  process.exit(bad ? 1 : 0);
})();
