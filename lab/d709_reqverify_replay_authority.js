const assert = require('assert'), crypto = require('crypto');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const rid = 'r' + crypto.createHash('sha1').update('FAKE_REPLAY_AUTHORITY').digest('hex').slice(0, 32);
async function main() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__throwNth = null;
  S.users = ['A', 'B'].map(id => ({ _id: 'FAKE_USER_' + id, _openid: 'FAKE_' + id, role: 'admin', status: 'active', phoneVerified: true }));
  S.users.push({ _id: 'FAKE_SALES_USER', _openid: 'FAKE_SALES', role: 'sales', status: 'active', phoneVerified: true });
  S.reqVerify = [{ _id: 'rv_' + rid, rootReqId: rid, status: 'closed', openid: 'FAKE_SALES', verdict: 'void' }];
  S.reqResults = [{ _id: rid, action: 'addFundBatch', openid: 'FAKE_SALES', code: 'void', verified: { byOpenid: 'FAKE_A', verdict: 'void', why: 'FAKE_WHY' } }];
  const event = { action: 'reqVerifyDecide', caseId: 'rv_' + rid, verdict: 'void', why: 'FAKE_WHY', reqId: undefined };
  as('FAKE_A'); assert((await api.main(event)).data.again);
  as('FAKE_B'); assert(!(await api.main(event)).ok, '其他运维不能冒充自己的原样重试');
  as('FAKE_A'); assert(!(await api.main({ ...event, verdict: 'done' })).ok, '不能回放相反结论');
  assert(!(await api.main({ ...event, why: 'FAKE_OTHER_WHY' })).ok, '依据变化不是原样重试');
  S.reqResults[0].code = 'verify'; assert(!(await api.main(event)).ok, '件号 closed 不代表权威结果完成');
  S.reqResults[0].code = 'void'; S.__throwNth = { col: 'reqResults', when: w => w._id === rid };
  const down = await api.main(event); assert(!down.ok && down.msg === '暂时办不了，请稍后再试');
  as('FAKE_SALES'); assert(!(await api.main(event)).ok, '业务经理不能判件或回放运维结果');
  console.log('d709 passed 7：回放必须原操作人、原结论、原依据且权威完成；读失败关闭、闭件不猜、岗位不越权');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
