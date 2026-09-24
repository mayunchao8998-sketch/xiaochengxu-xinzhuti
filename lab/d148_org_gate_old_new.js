// d148 · 资料补全闸只锁新注册、老账号照常用（2026-09-23 审核派，方案 b）
// 判据：注册/重申时写 orgProfileGate: true；老账号没有这个字段 → 不锁，只给 needsOrgProfile 做提醒。
// 真调 api.main / ai.main 看返回，不搜源码。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ai = load('cloudfunctions/ai/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (openid, ev) => { as(openid); return await api.main(ev); };

const PHONE_MAP = {};
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return {
    getPhoneNumber: async (arg) => {
      const phone = PHONE_MAP[arg.code];
      if (!phone) throw new Error('invalid code');
      return { phoneInfo: { purePhoneNumber: phone, countryCode: '86' } };
    }
  };
  return new Proxy({}, { get() { return async () => ({ errCode: 0 }); } });
} });

(async function () {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    // 老账号：无 orgProfileGate、资料缺
    { _id: 'os', _openid: 'o-os', name: '老业务', role: 'sales', status: 'active', phoneVerified: true, company: '', orgUnit: '' },
    { _id: 'ok', _openid: 'o-ok', name: '老库管', role: 'keeper', status: 'active', phoneVerified: true, company: '', orgUnit: '' },
    { _id: 'og', _openid: 'o-og', name: '老客户', role: 'guest', status: 'active', phoneVerified: true, company: '' },
    { _id: 'ob', _openid: 'o-ob', name: '老领导', role: 'boss', status: 'active', phoneVerified: true, company: '', orgUnit: '' },
    // 新注册：带标记、资料缺（如注册后被改岗）
    { _id: 'ns', _openid: 'o-ns', name: '新业务', role: 'sales', status: 'active', phoneVerified: true, company: '', orgUnit: '', orgProfileGate: true },
    // 新注册：带标记、资料齐
    { _id: 'nf', _openid: 'o-nf', name: '新齐全', role: 'sales', status: 'active', phoneVerified: true, company: '山西建投物资贸易有限公司', orgUnit: '物资贸易总部', orgProfileGate: true },
    // 待审批的人，给老领导审
    { _id: 'pp', _openid: 'o-pp', name: '待审人', role: 'keeper', status: 'pending', phoneVerified: true, company: '山西建投物资贸易有限公司', orgUnit: '物资贸易总部', orgProfileGate: true }
  ];
  S.requests = []; S.orders = []; S.plans = []; S.prices = []; S.counters = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true }]; S.ailogs = [];

  console.log('\n【d148】资料补全闸：老账号照常用，新注册缺资料锁');

  console.log('\n① 老账号缺资料：能用、有提醒标记');
  let r = await call('o-os', { action: 'me' });
  ok(r.ok && r.data.user.needsOrgProfile === true, '老业务 needsOrgProfile=true（留给前端提醒）');
  ok(r.ok && r.data.user.orgProfileBlocked === false, '老业务 orgProfileBlocked=false（前端不强跳）');
  r = await call('o-os', { action: 'qFlow' });
  ok(r.ok, '老业务调 qFlow 正常' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-ok', { action: 'qStock' });
  ok(r.ok, '老库管调 qStock 正常' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-og', { action: 'qGuestStock' });
  ok(r.ok || !/补全/.test(r.msg || ''), '老客户缺公司不被资料闸拦' + (r.ok ? '' : '：' + r.msg));
  as('o-os');
  r = await ai.main({ action: 'assistant', question: '我的销售情况' });
  ok(r.ok || r.msg !== '账号未启用', 'AI 不因资料缺失拦老账号' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-os', { action: 'applyOrgProfile', orgUnit: '物资贸易总部' });
  ok(r.ok, '老账号仍可主动补资料（提醒点进去的路还在）' + (r.ok ? '' : '：' + r.msg));

  console.log('\n② 领导缺资料照常能审批');
  r = await call('o-ob', { action: 'me' });
  ok(r.ok && r.data.user.needsOrgProfile === true && r.data.user.orgProfileBlocked === false, '老领导有提醒标记、不锁');
  r = await call('o-ob', { action: 'reviewUser', id: 'pp', pass: true });
  ok(r.ok && S.users.find(u => u._id === 'pp').status === 'active', '老领导审批人员通过' + (r.ok ? '' : '：' + r.msg));
  const req = S.requests.find(x => x.type === 'orgProfile' || (x.changes && x.changes.fields));
  r = await call('o-ob', { action: 'reviewRequest', id: req && req._id, pass: true });
  ok(r.ok && S.users.find(u => u._id === 'os').orgUnit === '物资贸易总部', '老领导审批资料申请通过' + (r.ok ? '' : '：' + r.msg));

  console.log('\n③ 新注册缺资料：照旧锁');
  r = await call('o-ns', { action: 'me' });
  ok(r.ok && r.data.user.orgProfileBlocked === true, '新业务 orgProfileBlocked=true');
  r = await call('o-ns', { action: 'qFlow' });
  ok(!r.ok && /补全/.test(r.msg || ''), '新业务调 qFlow 被服务端拦：' + (r.msg || ''));
  as('o-ns');
  r = await ai.main({ action: 'assistant', question: '我的销售情况' });
  ok(!r.ok, 'AI 同样拦新注册缺资料：' + (r.msg || ''));
  r = await call('o-ns', { action: 'applyOrgProfile', orgUnit: '物资贸易总部' });
  ok(r.ok, '被锁的新账号仍能提交补资料');
  r = await call('o-nf', { action: 'qFlow' });
  ok(r.ok, '新注册资料齐全：正常' + (r.ok ? '' : '：' + r.msg));

  console.log('\n④ 注册写入新注册标记');
  PHONE_MAP['c-reg'] = '18600000148';
  const bp = await call('o-reg', { action: 'bindPhone', code: 'c-reg' });
  r = await call('o-reg', { action: 'register', name: '新来人', role: 'keeper', orgUnit: '物资贸易总部', phone: '18600000148', phoneSig: bp.data && bp.data.phoneSig });
  const nu = S.users.find(u => u._openid === 'o-reg');
  ok(r.ok && nu && nu.orgProfileGate === true, '新注册记录带 orgProfileGate' + (r.ok ? '' : '：' + r.msg));

  console.log(bad ? ('\n❌ d148 有 ' + bad + ' 处不对') : '\n✅ d148 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
