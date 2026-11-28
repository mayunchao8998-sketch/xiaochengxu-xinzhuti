// d750 · 两人同时占同一批货：不超占（wkc 2026-10-05，库存占用及时一致）
// 结存 20，两张各 12 / 11.5 吨同时批；两位领导各批一张
const MUT = require('./d750_mut').arm({
  noRecheck: [['cloudfunctions/api/index.js', "return { msg: bad.length ? OVERSOLD_MSG", "return { msg: false ? OVERSOLD_MSG"]]   // 批后再核失效
});
const C = require('./lk70/lk_common');
const { S, ok, call, reset, sub, probe, fmt } = C;
(async () => {
  for (const mode of ['锁货+锁货', '锁货+普通', '普通+普通']) {
    reset(20);
    S.users.push({ _id: 'b2', _openid: 'o-b2', name: '领导二', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' });
    const [ma, mb] = mode.split('+');
    const a = await sub(12, ma === '锁货' ? { lockMode: true } : undefined); const b = await sub(11.5, mb === '锁货' ? { lockMode: true } : undefined);
    const [r1, r2] = await Promise.all([call('o-b', { action: 'reviewPlan', id: a.data.id, pass: true }), call('o-b2', { action: 'reviewPlan', id: b.data.id, pass: true })]);
    const o = await probe();
    const left = Number((o.physical - (typeof o.bootLocked === 'number' ? o.bootLocked : 0)).toFixed(3));
    console.log('  【' + mode + '】' + (r1.ok ? '批' : r1.msg.slice(0, 16)) + ' / ' + (r2.ok ? '批' : r2.msg.slice(0, 16)) + '｜' + fmt(o) + '｜结存−已锁 ' + left);
    ok(!(r1.ok && r2.ok) && left >= -0.0005 && o.guest >= 0, mode + '：同时批不两张都过、结存−已锁不为负');
  }
  console.log(C.bad ? '\nd750 有 ' + C.bad + ' 处不对' + (MUT ? '（变异 ' + MUT + '）' : '') : '\nd750 全过' + (MUT ? '（变异 ' + MUT + '）' : ''));
  process.exit(C.bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
