// -*- coding: utf-8 -*-
// d4752 问217-3：getPlanProgress 加 sales、status 两个参数。
//  ① sales＝只看某业务经理名下的计划（别人的不出现）；② status＝只看卡在某一步的；③ 两个都给取交集；
//  ④ 业务经理问别人名下 → 拒绝（权限不放宽）；⑤ 参数定义里有 sales、status；⑥ 反证：摘掉两个过滤 → 变红
const { ai, S, as, d, seed, fake } = require('./d2050_common');
const A = require('../cloudfunctions/ai/assistant.js');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const U = (id, name, role) => ({ _id: id, _openid: 'o-' + id, name: name, role: role, status: 'active', phoneVerified: true, orgUnit: '公司领导' });
const P = (id, cust, who, st, ex) => ({ _id: id, _openid: 'o-' + who, byRole: 'sales', salesOpenid: 'o-' + who, companyKey: cust, customerName: cust, schemeCode: 'SH-' + id, status: st, exported: !!ex, rows: [{ spec: 'Φ16×9000', weight: 20 }], totalWeight: 20, planDate: d(1), createTime: new Date() });
function mk() { seed(S2 => {
  S2.users.push(U('ad', '运维', 'admin'), U('sA', '周甲', 'sales'), U('s2', '吴乙', 'sales'));
  S2.plans.push(P('p1', '甲一客户有限公司', 'sA', 'pending'), P('p2', '甲二客户有限公司', 'sA', 'approved', true), P('p3', '乙一客户有限公司', 's2', 'pending'), P('p4', '乙二客户有限公司', 's2', 'customer_submitted'));
}); }
async function run(uid, args) {
  mk(); as(uid); fake([{ call: 'getPlanProgress', args: args }, { say: '好的。' }], {});
  return JSON.stringify(await ai.main({ action: 'assistant', question: '在途计划各卡在哪' }));
}
(async () => {
  const props = A.TOOLS.getPlanProgress.parameters.properties;
  ok(props.sales && props.status, '⑤工具定义含 sales、status');
  let r = await run('o-ad', { sales: '周甲' });
  ok(/甲一客户/.test(r) && /甲二客户/.test(r) && !/乙一客户|乙二客户/.test(r), '①sales=周甲：只出周甲名下');
  r = await run('o-ad', { status: '待审批' });
  ok(/甲一客户/.test(r) && /乙一客户/.test(r) && !/甲二客户|乙二客户/.test(r), '②status=待审批：只出等领导审批的');
  r = await run('o-ad', { status: '已导出' });
  ok(/甲二客户/.test(r) && !/甲一客户|乙一客户|乙二客户/.test(r), '②status=已导出');
  r = await run('o-ad', { sales: '吴乙', status: '待审批' });
  ok(/乙一客户/.test(r) && !/乙二客户|甲一客户/.test(r), '③sales＋status 取交集');
  r = await run('o-sA', { sales: '吴乙' });
  ok(!/乙一客户|乙二客户/.test(r), '④业务经理问别人名下→不出别人的计划');
  r = await run('o-sA', { status: '待审批' });
  ok(/甲一客户/.test(r) && !/乙一客户/.test(r), '④业务经理自己的范围不变');
  const OV = require('../cloudfunctions/ai/overview.js'), SQ = require('../cloudfunctions/ai/staffq.js');
  const keep = SQ.keep; SQ.keep = () => true;
  r = await run('o-ad', { sales: '周甲' });
  ok(/乙一客户/.test(r), '⑥反证：摘掉 sales 过滤→出现别人的（变红证明①有效）');
  SQ.keep = keep;
  console.log(bad ? '红 ' + bad : 'd4752 全绿'); process.exit(bad ? 1 : 0);
})();
