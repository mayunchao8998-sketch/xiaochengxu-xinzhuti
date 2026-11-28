// -*- coding: utf-8 -*-
// d5445 问434：问业务经理的数，账号挂了的单＋单据上写着此人名字的单合并去重；认不准先追问；越权不放松
const { ai, S, as, d, seed, fake } = require('./d2050_common');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const U = (id, name, role, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: name, role: role, status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }, extra || {});
const O = (id, w, openid, mgr, extra) => Object.assign({ _id: id, code: 'SJTH-' + id, mode: 'out', voided: false, date: d(2), party: '丙客户有限公司', truck: '晋A22222', salesOpenid: openid, salesManager: mgr, totalWeight: w, items: [{ spec: 'Φ16×9000', weight: w, salePrice: 3300, saleAmount: w * 3300, truck: '晋A22222' }] }, extra || {});
function mk(dup) {
  seed(S2 => {
    S2.users.push(U('ad', '运维', 'admin'), U('lj', '李杰', 'sales'), U('yao', '姚旭升', 'sales'));
    if (dup) S2.users.push(U('lj2', '李杰', 'sales', { orgUnit: '集采' }));
    S2.orders.push(O('A1', 40, '', '李杰'), O('A2', 50, '', '李 杰'), O('A3', 30, '', '李杰'),     // 运维代录，没挂账号
      O('B1', 20, 'o-lj', '李杰'),                                                             // 挂了账号，名字也对：只算一次
      O('C1', 99, '', '王五'), O('C2', 77, 'o-yao', '姚旭升'),                                   // 别人的单不并
      O('V1', 10, '', '李杰', { voided: true }));                                               // 作废不算
  });
}
(async () => {
  mk(); let rc = {}; fake([{ call: 'getOutbound', args: { sales: '李杰', from: d(10), to: d(0) } }, { say: '好的。' }], rc);
  as('o-ad');
  let r = await ai.main({ action: 'assistant', question: '李杰这个月出了多少货' }); let t = JSON.stringify(r);
  ok(/140\.000/.test(t), '①管理员问李杰：账号挂的 20 ＋ 单据上写李杰的 40/50/30＝140.000 吨，一张不重复');
  ok(/按账号和单据上的业务经理名合并统计/.test(t) && !/没有并进|没挂业务经理账号/.test(t), '①一句话说明按账号和单据名合并，不再说「没并进」');
  ok(!/SJTH-C1|SJTH-C2|SJTH-V1/.test(t), '①王五、姚旭升名下和作废单不并入');
  mk(); fake([{ call: 'getSales', args: { sales: '李杰', from: d(10), to: d(0) } }, { say: '好的。' }], {});
  as('o-ad'); r = await ai.main({ action: 'assistant', question: '李杰这个月成交多少' }); t = JSON.stringify(r);
  ok(/140\.000/.test(t), '②成交口径同样并入 140.000 吨');
  mk(true); fake([{ say: '好的。' }], {}); as('o-ad');
  r = await ai.main({ action: 'assistant', question: '李杰出了多少货' }); t = JSON.stringify(r);
  ok(/不止一|哪一位|哪个/.test(t) && !/140\.000/.test(t), '③重名李杰：先追问是哪一位，不猜、不出数');
  mk(); fake([{ call: 'getOutbound', args: { sales: '李杰', from: d(10), to: d(0) } }, { say: '好的。' }], {});
  as('o-yao'); r = await ai.main({ action: 'assistant', question: '李杰出了多少货' }); t = JSON.stringify(r);
  ok(!/140\.000|SJTH-A|SJTH-B1/.test(t), '④别的业务经理查李杰：不放行，不泄露数和单号');
  mk(); fake([{ call: 'getOutbound', args: { from: d(10), to: d(0) } }, { say: '好的。' }], {});
  as('o-lj'); r = await ai.main({ action: 'assistant', question: '我这个月出了多少货' }); t = JSON.stringify(r);
  ok(/20\.000/.test(t) && !/140\.000|SJTH-A/.test(t), '⑤李杰本人：仍只看挂了自己账号的 20.000 吨（岗位隔离不放宽）');
  const SQ = require('../cloudfunctions/ai/staffq.js');
  const sq = { ids: new Set(['o-lj']), staff: '李杰' };
  ok(SQ.keep(sq, O('x', 1, '', '李杰')) && SQ.keep(sq, { salesOpenid: '', salesManager: ' 李 杰 ' }) && !SQ.keep(sq, O('y', 1, 'o-yao', '李杰')) && !SQ.keep(sq, O('z', 1, '', '李四')), '⑥keep：空账号按名字并入；挂了别人账号的重名单不并；名字不同不并');
  console.log(bad ? '红 ' + bad : '✓ 全过');
  process.exit(bad ? 1 : 0);
})();
