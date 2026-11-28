'use strict';
const assert = require('assert'), FR = require('../cloudfunctions/api/fieldreg');
async function main() {
  const actor = { role: 'boss', status: 'active', orgUnit: '电商分公司' }, ctx = { actor, action: 'listRequests' };
  let nested = { costPrice: 391177 };
  for (let i = 0; i < 9; i++) nested = { inner: nested };
  const logs = FR.guard('request', 'boss', { logs: [{ costPrice: 391177 }] }, ctx);
  assert(!JSON.stringify(logs).includes('391177'), '无报警路径logs也不能带成本');
  const deep = FR.guard('request', 'boss', { changes: nested }, ctx);
  assert(!JSON.stringify(deep).includes('391177'), '检测深度外的成本仍必须实际剔除');
  const label = FR.guard('request', 'boss', { label: '成本改单', reason: 'fixture', status: 'pending' }, ctx);
  assert(label && label.status === 'pending' && label.reason === 'fixture' && label.label === undefined, '顶层成本label只删字段，不把整条请求变null');
  for (const key of ['in_price', 'pur_price', 'purchase_price', 'jinjia', '进货价', '采购价', '买入价', '底价', '保本价', 'buy_price']) {
    const r = FR.guard('request', 'boss', { changes: { [key]: 391177 } }, ctx);
    assert(!JSON.stringify(r).includes('391177'), key);
  }
  for (const key of ['name', 'item']) {
    const r = FR.guard('request', 'boss', { diffs: [{ [key]: '采购成本', from: 391177, to: 491177 }] }, ctx);
    assert(!/391177|491177/.test(JSON.stringify(r)), key);
  }
  let huge = { spec: 'fixture' }; for (let i = 0; i < 35; i++) huge = { inner: huge };
  assert.deepStrictEqual(FR.guard('request', 'boss', { logs: huge }, ctx), {}, '超过形状深度失败关闭');
  const cycle = {}; cycle.self = cycle;
  assert.deepStrictEqual(FR.guard('request', 'boss', { logs: cycle }, ctx), {}, '循环形状失败关闭');
  const rows = new Map();
  const db = { command: { gt: x => x }, collection: () => ({
    doc: id => ({ set: async ({ data }) => { rows.set(id, { _id: id, ...data }); } }),
    orderBy: function () { return this; }, limit: function () { return this; }, get: async () => ({ data: [...rows.values()] }),
    where: function () { return this; }
  }) };
  FR.guard('request', 'boss', { 'FAKE_VALUE/DO_NOT_STORE': 'VALUE_NOT_METADATA' }, { actor, action: 'FAKE_ACTION/DO_NOT_STORE' });
  assert((await FR.flush(db)).ok);
  const r = await FR.list({ role: 'admin', status: 'active' }, db);
  assert(r.ok && r.data.length && r.data.every(x => Object.keys(x).sort().join('|') === 'action|field|kind|reason|role|scopeClass'), '报警只下发六键，不带_id');
  assert(!/DO_NOT_STORE|VALUE_NOT_METADATA/.test(JSON.stringify([...rows.values()])), '非法元数据不保存业务样值');
  const bad = await FR.list({ role: 'admin', status: 'active' }, db, { cursor: 'bad-cursor' });
  assert(!bad.ok && bad.code === 'BAD_CURSOR', '游标必须64位十六进制');
  console.log('d658：通过21、失败0');
}
module.exports = main;
if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });
