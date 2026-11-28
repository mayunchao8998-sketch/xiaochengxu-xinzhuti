'use strict';
// d720 · V1-5 链路①：注册与审批（客户、内部岗），每一步核：用户记录状态、待审名单与待办、权限、留痕。
//   客户新开公司 → 待审（业务接口锁住）→ 只有公司领导／本单位领导／运维看得到并能批 → 启用 → 业务接口放开
//   内部业务经理 → 驳回必须写原因 → 重申（第 2 次、上次原因保留）→ 批准
//   已处理的申请再批一次不重复写；越权岗全拒且库不变
const C = require('./v15chain');
const { S, ok, call, seed, U, denyAll, finish, UNIT } = C;
const PHONE = {};
C.stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async (arg) => { const p = PHONE[arg.code]; if (!p) throw new Error('invalid'); return { phoneInfo: { purePhoneNumber: p, countryCode: '86' } }; } };
  return new Proxy({}, { get() { return async () => ({ errCode: 0 }); } });
} });
async function reg(oid, ev) {
  const p = C.fakePhone(); PHONE['c-' + oid] = p;
  const bp = await call(oid, { action: 'bindPhone', code: 'c-' + oid });
  return call(oid, Object.assign({ action: 'register', phone: p, phoneSig: bp.data && bp.data.phoneSig }, ev));
}
const todoReg = async who => { const r = await call(who, { action: 'qTodo' }); return r.ok ? (r.data.mine.find(x => /注册等我通过/.test(x.label)) || { n: 0 }).n : -1; };
const pendNames = async who => { const r = await call(who, { action: 'pendingUsers' }); return r.ok ? r.data.map(u => u.name) : null; };
(async () => {
  console.log('\n【d720】注册与审批');
  seed();
  console.log('\n① 客户新开公司注册');
  let r = await reg('FAKE_newG', { role: 'guest', name: 'FAKE_新客户', company: 'FAKE_新客户钢铁有限公司' });   // 2026-10-16：客户注册不带单位（原：orgUnit: UNIT）
  ok(r.ok && U('FAKE_newG') && U('FAKE_newG').status === 'pending' && U('FAKE_newG').companyRole === 'owner', '注册落库：待审、主账号　' + (r.msg || ''));
  r = await call('FAKE_newG', { action: 'me' });
  ok(r.ok && r.data.user && r.data.user.status === 'pending', 'me 回待审　' + JSON.stringify(r.data && r.data.user && r.data.user.status));
  r = await call('FAKE_newG', { action: 'myPlans' });
  ok(!r.ok, '待审客户调业务接口被拒：' + r.msg);
  r = await call('FAKE_newG', { action: 'submitPlan', salesManager: 'FAKE_人2', projectName: 'FAKE_项目', address: 'FAKE_地址', rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 10, pieces: 4, quotePrice: 3100 }] });
  ok(!r.ok && !S.plans.length, '待审客户提计划被拒、不建单：' + r.msg);

  console.log('\n② 待审名单与待办（按单位）');
  const seeU = await pendNames('FAKE_bossU'), seeTop = await pendNames('FAKE_boss'), seeX = await pendNames('FAKE_bossX'), seeA = await pendNames('FAKE_admin');
  ok(seeTop && seeTop.includes('FAKE_新客户'), '公司领导看得到');
  ok(seeU && !seeU.includes('FAKE_新客户'), '2026-10-16 分公司领导看不到客户注册（客户不归内部单位；原：本单位分公司领导看得到）');
  ok(seeA && seeA.includes('FAKE_新客户'), '运维看得到');
  ok(seeX && !seeX.includes('FAKE_新客户'), '外单位分公司领导看不到');
  ok(await todoReg('FAKE_bossU') === 0 && await todoReg('FAKE_boss') === 1 && await todoReg('FAKE_bossX') === 0, '待办「有人注册等我通过」与名单同口径（分公司 0、本部 1、外单位 0；原：本单位 1）');
  for (const who of ['FAKE_sales', 'FAKE_keeper', 'FAKE_purchase', 'FAKE_guest', 'FAKE_wenxi']) {
    const x = await call(who, { action: 'pendingUsers' });
    if (x.ok) ok(false, who + ' 竟能看待审名单');
  }
  ok(true, '业务经理、库管、采购、客户、闻喜库都看不到待审名单');

  console.log('\n③ 批准');
  const gid = U('FAKE_newG')._id;
  await denyAll({ action: 'reviewUser', id: gid, pass: true }, ['FAKE_boss', 'FAKE_bossU', 'FAKE_admin'], '批注册');
  r = await call('FAKE_newG', { action: 'reviewUser', id: gid, pass: true });
  ok(!r.ok && U('FAKE_newG').status === 'pending', '申请人自己批自己被拒');
  const op0 = S.oplogs.length;
  r = await call('FAKE_bossU', { action: 'reviewUser', id: gid, pass: true });
  ok(!r.ok && U('FAKE_newG').status === 'pending', '2026-10-16 分公司领导批不了客户注册（原：本单位领导批准）');
  r = await call('FAKE_boss', { action: 'reviewUser', id: gid, pass: true });
  ok(r.ok && U('FAKE_newG').status === 'active' && U('FAKE_newG').approveBy, '公司领导批准 → 启用、记批准人');
  ok(S.oplogs.length === op0 + 1 && /审批通过人员注册/.test(S.oplogs[S.oplogs.length - 1].act || ''), '留痕一条「审批通过人员注册」');
  r = await call('FAKE_boss', { action: 'reviewUser', id: gid, pass: false, note: 'FAKE_晚到的驳回' });
  ok(!r.ok && U('FAKE_newG').status === 'active' && S.oplogs.length === op0 + 1, '已处理的申请再审被拒，不改状态、不多记');
  ok(await todoReg('FAKE_bossU') === 0 && !(await pendNames('FAKE_boss')).includes('FAKE_新客户'), '批完待办与名单一起清');
  r = await call('FAKE_newG', { action: 'me' });
  ok(r.ok && r.data.user.status === 'active', 'me 回启用');
  r = await call('FAKE_newG', { action: 'myPlans' });
  ok(r.ok, '启用后业务接口放开');

  console.log('\n④ 内部业务经理：驳回要原因 → 重申 → 批准');
  r = await reg('FAKE_newS', { role: 'sales', name: 'FAKE_新经理', orgUnit: UNIT });
  ok(r.ok && U('FAKE_newS').status === 'pending' && U('FAKE_newS').company === C.IC, '内部注册落库：待审、公司固定为本公司');
  const sid = U('FAKE_newS')._id;
  r = await call('FAKE_bossU', { action: 'reviewUser', id: sid, pass: false });
  ok(!r.ok && U('FAKE_newS').status === 'pending', '驳回不写原因被拒：' + r.msg);
  r = await call('FAKE_bossX', { action: 'reviewUser', id: sid, pass: false, note: 'FAKE_原因' });
  ok(!r.ok && U('FAKE_newS').status === 'pending', '外单位领导驳回被拒');
  r = await call('FAKE_bossU', { action: 'reviewUser', id: sid, pass: false, note: 'FAKE_单位填错' });
  ok(r.ok && U('FAKE_newS').status === 'rejected' && U('FAKE_newS').rejectNote === 'FAKE_单位填错', '本单位领导驳回 → rejected、原因落库');
  r = await call('FAKE_newS', { action: 'me' });
  ok(r.ok && r.data.user.status === 'rejected', 'me 回驳回');
  r = await reg('FAKE_newS', { role: 'sales', name: 'FAKE_新经理', orgUnit: UNIT });
  ok(r.ok && U('FAKE_newS').status === 'pending' && U('FAKE_newS').applyTimes === 2 && U('FAKE_newS').lastRejectNote === 'FAKE_单位填错', '重申：第 2 次、上次原因保留　' + (r.msg || ''));
  ok(S.users.filter(u => u._openid === 'FAKE_newS').length === 1, '重申覆盖原记录，不多建');
  r = await call('FAKE_admin', { action: 'reviewUser', id: sid, pass: true });
  ok(r.ok && U('FAKE_newS').status === 'active' && (U('FAKE_newS').reviewHistory || []).length === 2, '运维批准 → 启用；审核历史两条');
  r = await call('FAKE_newS', { action: 'qTodo' });
  ok(r.ok, '新业务经理能进待办');
  r = await call('FAKE_newS', { action: 'reviewUser', id: gid, pass: true });
  ok(!r.ok, '新业务经理不能批人');

  console.log('\n⑤ 运维岗不能自助注册');
  r = await reg('FAKE_newA', { role: 'admin', name: 'FAKE_想当运维', orgUnit: UNIT });
  ok(!r.ok && !U('FAKE_newA'), '注册运维被拒、不建记录：' + r.msg);
  finish('d720');
})().catch(e => { console.error(e); process.exit(2); });
