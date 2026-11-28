// 成功回包在网络中丢失后，原样再交应能查清同一件的确定结果；不只是“不再写一次”。
const assert = require('assert'), crypto = require('crypto');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const rid = 'r' + crypto.createHash('sha1').update('FAKE_REQ_VERIFY_LOST_REPLY').digest('hex').slice(0, 32);
async function main() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwNth = null; S.__throwOn = null;
  S.users = [{ _id: 'FAKE_BOSS_USER', _openid: 'FAKE_BOSS', role: 'boss', orgUnit: '公司领导', status: 'active', phoneVerified: true },
    { _id: 'FAKE_ADMIN_USER', _openid: 'FAKE_ADMIN', role: 'admin', status: 'active', phoneVerified: true }];
  S.reqResults = [{ _id: rid, openid: 'FAKE_BOSS', action: 'addFundBatch', obj: '', digest: 'FAKE_DIGEST', code: 'error', seenRev: null, dv: 2, at: new Date(Date.now() - 61000), atMs: Date.now() - 61000 }];
  S.orders = []; S.plans = []; S.oplogs = []; S.counters = []; S.millstock = [];
  as('FAKE_BOSS');
  const opened = await api.main({ action: 'reqVerifyOpen', id: rid }); assert(opened.ok, JSON.stringify(opened));
  as('FAKE_ADMIN');
  const event = { action: 'reqVerifyDecide', caseId: 'rv_' + rid, verdict: 'void', why: 'FAKE_CHECKED_NO_EFFECT', reqId: undefined };
  const first = await api.main(event); assert(first.ok, JSON.stringify(first));
  const before = JSON.stringify(S.reqResults), logs = S.oplogs.length;
  // 忽略第一份成功回包模拟丢包；客户端目前原样直调，不能靠补随机 reqId 掩盖。
  const retry = await api.main(event);
  console.log('first=' + JSON.stringify(first) + '\nretry=' + JSON.stringify(retry));
  assert.strictEqual(JSON.stringify(S.reqResults), before, '不能重复判原请求');
  assert.strictEqual(S.oplogs.length, logs, '不能重复审计');
  assert(retry.ok && retry.data && retry.data.again, '未明原样重试必须回已处理结果，不能提示刚处理过让用户猜');
  console.log('d706 passed');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
