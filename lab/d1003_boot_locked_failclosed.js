// 锁货读取失败不能把已锁默认为零，导致库存页面误认为全部可卖。
const assert = require('assert');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
S.users = [{ _id: 'keeper-test', _openid: 'keeper-test', role: 'keeper', status: 'active', phoneVerified: true }];
S.orders = []; S.prices = []; S.plans = []; S.millstock = []; S.requests = [];
(async () => {
  as('keeper-test');
  const good = await api.main({ action: 'qBoot', _fv: 2 });
  assert(good.ok && good.data.locked && !Object.keys(good.data.locked).length, '合法无锁货可以回空汇总');
  S.__throwOn = { plans: 'database request timeout' };
  const bad = await api.main({ action: 'qBoot', _fv: 2 });
  S.__throwOn = null;
  assert.strictEqual(bad.ok, false, '读失败不能返回成功及假零锁货');
  assert(!bad.data || !Object.prototype.hasOwnProperty.call(bad.data, 'locked'));
  console.log('d1003 锁货读取失败关闭，合法空汇总保留：通过');
})().catch(e => { S.__throwOn = null; console.error(e); process.exitCode = 1; });
