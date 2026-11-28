// lk09 · 两位领导同时批两张锁价（各 12 吨，结存 20）：审批复核是先读后写，没有写后再核
const C = require('./lk_common');
const { S, ok, call, reset, sub, probe, fmt } = C;
(async () => {
  for (const mode of ['lock+lock', 'lock+normal']) {
    reset(20);
    S.users.push({ _id: 'b2', _openid: 'o-b2', name: '领导二', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' });
    const a = await sub(12, { lockMode: true }); const b = await sub(11.5, mode === 'lock+lock' ? { lockMode: true } : undefined);
    const [r1, r2] = await Promise.all([call('o-b', { action: 'reviewPlan', id: a.data.id, pass: true }), call('o-b2', { action: 'reviewPlan', id: b.data.id, pass: true })]);
    const o = await probe();
    console.log('  ' + mode + '：', r1.ok ? '批' : r1.msg.slice(0, 20), '/', r2.ok ? '批' : r2.msg.slice(0, 20), '｜', fmt(o), '｜结存−已锁=', (o.physical - o.bootLocked).toFixed(3));
    ok(!(r1.ok && r2.ok), mode + '：同时批不该两张都过');
  }
  console.log(C.bad ? '\nlk09 有 ' + C.bad + ' 处不对' : '\nlk09 全过');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
