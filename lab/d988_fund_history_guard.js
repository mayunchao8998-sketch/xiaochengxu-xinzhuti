// 历史额度批次不完整时，读取和再次记账必须失败关闭，不能显示 0 或覆盖旧行。
require('./clock_after_launch');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const assert = require('assert');

S.users = [{ _id: 'b', _openid: 'o-b', name: '测试领导', role: 'boss', status: 'active', phoneVerified: true }];
S.orders = []; S.prices = []; S.plans = []; S.oplogs = [];
const call = async e => { as('o-b'); return api.main(e); };

(async () => {
  S.millstock = [{ _id: 'CONFIG', fundLimit: 0, fundBatches: [
    { id: 'a', date: '2026-08-14', amount: 4800000 },
    { id: 'b', date: '2026-09-10', amount: 1300000 },
    { id: 'c', date: '2026-10-01', amount: 1850000 }
  ] }];
  let r = await call({ action: 'getConfig' });
  assert(r.ok && r.data.fundLimit === 7950000 && r.data.fundBatches.length === 3, '历史批次优先于旧汇总值');

  S.millstock = [{ _id: 'CONFIG', fundLimit: 0, fundBatches: [] }];
  r = await call({ action: 'getConfig' });
  assert(r.ok && r.data.fundLimit === 0, '真实记录为零时仍照实显示零');

  const malformed = [{ id: 'old', date: '', amount: 7950000 }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 0, fundBatches: malformed }];
  r = await call({ action: 'getConfig' });
  assert(!r.ok && r.msg === '额度暂不可用', '历史行无法识别时不能报额度为 0');
  r = await call({ action: 'qBoot', _fv: 2 });
  assert(r.ok && r.data.config && r.data.config.fundDown === true && r.data.config.fundLimit === undefined,
    '看板在历史额度不可用时不给错误额度');
  r = await call({ action: 'addFundBatch', date: '2026-10-07', amount: 100 });
  assert(!r.ok && r.msg === '额度暂不可用', '不能用新一笔覆盖旧行');
  r = await call({ action: 'setFundLimit', fundLimit: 100 });
  assert(!r.ok && r.msg === '额度暂不可用', '不能改总数覆盖旧记录');
  assert.deepStrictEqual(S.millstock[0].fundBatches, malformed, '旧记录原样保留');
  console.log('d988 历史额度批次守卫通过');
})().catch(e => { console.error(e); process.exitCode = 1; });
