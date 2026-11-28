// 演练一二七 · 存量账号重新登录补全公司/科室，并经审批后恢复业务权限。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
if (!S.__newGate) S.__newGate = 'on';   // 2026-09-27 第 54 条（审核 09-26 ⑤）：桩没记录默认按关，本演练钉的是开闸行为，显式开（offrun 那一遍已写 'off' 的照关）
const api = load('cloudfunctions/api/index.js');
const ai = load('cloudfunctions/ai/index.js');
const call = async (who, ev) => { as(who); return api.main(ev); };
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

(async function () {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    // 2026-09-23 方案 b：只锁新注册（带 orgProfileGate）。这两个是新注册后资料缺失的，照旧锁；老账号见 d148
    { _id: 's', _openid: 'o-s', name: '新业务', role: 'sales', status: 'active', phoneVerified: true, company: '', orgUnit: '', orgProfileGate: true },
    { _id: 'g', _openid: 'o-g', name: '新客户', role: 'guest', status: 'active', phoneVerified: true, company: '', orgProfileGate: true },
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'w', _openid: 'o-w', name: '闻喜库', role: 'wenxi', status: 'active', phoneVerified: true }
  ];
  S.requests = []; S.orders = []; S.plans = []; S.prices = []; S.counters = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true }]; S.ailogs = [];

  console.log('\n【d127】重新登录补公司/科室并审批');
  let r = await call('o-s', { action: 'me' });
  ok(r.ok && r.data.user.needsOrgProfile === true && r.data.user.orgProfileBlocked === true, '新注册业务缺资料：被标记、且被锁');
  r = await call('o-s', { action: 'qFlow' });
  ok(!r.ok && /补全/.test(r.msg), '审批通过前业务接口被服务端拦住');
  as('o-s');
  r = await ai.main({ action: 'assistant', question: '我的销售情况' });
  ok(!r.ok, 'AI 同样拦住未补资料的账号：' + r.msg);
  r = await call('o-s', { action: 'applyOrgProfile', company: '伪造公司', orgUnit: '不存在的部门' });
  ok(!r.ok && /部门/.test(r.msg), '内部人员只能选固定所属单位');
  r = await call('o-s', { action: 'applyOrgProfile', company: '伪造公司', orgUnit: '贸易分公司' });
  const reqId = r.data && r.data.id;
  ok(r.ok && S.requests[0].changes.fields.company === '山西建投物资贸易有限公司', '内部公司由服务端固定，不接受前端伪造');
  r = await call('o-s', { action: 'applyOrgProfile', orgUnit: '贸易分公司' });
  ok(!r.ok && /审批中/.test(r.msg), '同一人只允许一条待审批资料申请');
  r = await call('o-b', { action: 'reviewRequest', id: reqId, pass: true });
  ok(r.ok && S.users[0].company === '山西建投物资贸易有限公司' && S.users[0].orgUnit === '贸易分公司', '领导批准后公司和科室正式生效');
  r = await call('o-s', { action: 'qFlow' });
  ok(r.ok, '审批通过后业务权限恢复');

  r = await call('o-g', { action: 'applyOrgProfile', company: '客户自有贸易有限公司', orgUnit: '贸易分公司' });   // 2026-10-03 审核 1640 乙：客户也带所属单位（输入补全）
  ok(r.ok && S.requests.some(x => x._id === r.data.id && x.changes.fields.company === '客户自有贸易有限公司'), '客户自己填写公司并进入审批');
  r = await call('o-a', { action: 'me' });
  ok(r.ok && r.data.user.needsOrgProfile === false, '运维不要求补公司/科室');
  r = await call('o-w', { action: 'me' });
  ok(r.ok && r.data.user.needsOrgProfile === false, '闻喜库不要求补公司/科室');

  console.log(bad ? ('\n❌ d127 有 ' + bad + ' 处不对') : '\n✅ d127 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
