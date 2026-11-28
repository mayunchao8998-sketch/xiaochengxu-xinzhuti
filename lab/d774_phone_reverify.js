// d774 · 乙档④ phoneManual 账号验证管理：列出手填放行 / 没验证 / 等重新验证的账号，一键要求某人重新验证
// 只给运维；运维账号、闻喜库账号不列不改（闻喜库保持原状）；不下发手机号、openid；要求后该账号先过手机号验证（needPhone 原闸），
// 走原 bindPhone 验过即放行（bindPhone 不改）；phoneManual 原样不动；审计一条
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const PH = { 'c-k': 'FAKE_PHONE_K' };
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async (arg) => { const p = PH[arg.code]; if (!p) throw new Error('invalid'); return { phoneInfo: { purePhoneNumber: p, countryCode: '86' } }; } };
  return new Proxy({}, { get() { return async () => ({ errCode: 0 }); } });
} });

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  S.users = [
    { _id: 'a', _openid: 'o-FAKEadmin', name: 'FAKE_运维', role: 'admin', status: 'active', phoneVerified: true, phoneManual: true, orgUnit: '' },
    { _id: 'b', _openid: 'o-FAKEboss', name: 'FAKE_领导', role: 'boss', status: 'active', phoneVerified: true, phone: 'FAKE_PHONE_B' },
    { _id: 'k', _openid: 'o-FAKEkeeper', name: 'FAKE_库管', role: 'keeper', status: 'active', phoneVerified: true, phoneManual: true, phone: 'FAKE_PHONE_K' },
    { _id: 's', _openid: 'o-FAKEsales', name: 'FAKE_业务', role: 'sales', status: 'active', phoneVerified: true, phoneManual: true, phone: 'FAKE_PHONE_S' },
    { _id: 'w', _openid: 'o-FAKEwenxi', name: 'FAKE_闻喜库', role: 'wenxi', status: 'active', phoneVerified: true, phoneManual: true, phone: 'FAKE_PHONE_W' },
    { _id: 'x', _openid: 'o-FAKEleft', name: 'FAKE_离职', role: 'sales', status: 'removed', phoneVerified: true, phoneManual: true }
  ];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.prices = []; S.reqResults = [];
}
const U = id => S.users.find(u => u._id === id);
const rq = x => Object.assign({ action: 'requirePhoneReverify', id: 'k', reason: '手填放行的补验证' }, x || {});

(async function () {
  console.log('\n【d774】乙档④ 手机号验证管理');
  seed();
  let r;
  console.log('\n① 只给运维');
  for (const w of ['o-FAKEboss', 'o-FAKEsales']) {
    r = await call(w, { action: 'qPhoneManual' });
    ok(!r.ok, w + ' 看名单被拒：' + r.msg);
    r = await call(w, rq());
    ok(!r.ok && U('k').phoneVerified === true, w + ' 要求重新验证被拒：' + r.msg);
  }
  r = await call('o-FAKEwenxi', rq());
  ok(!r.ok && U('k').phoneVerified === true, '闻喜库调被拒：' + r.msg);

  console.log('\n② 名单');
  r = await call('o-FAKEadmin', { action: 'qPhoneManual' });
  const L = r.ok ? r.data : [];
  ok(r.ok && L.map(x => x.id).sort().join(',') === 'k,s', '只列在职的手填放行账号（运维、闻喜库、离职、正常验证的不列）：' + L.map(x => x.id).join(','));
  ok(L.every(x => x.state === 'manual' && x.roleName), '状态 manual、带岗位名');
  ok(!/o-FAKE|FAKE_PHONE/.test(JSON.stringify(r.data)), '回包里没有 openid、手机号');

  console.log('\n③ 拒绝的几种');
  r = await call('o-FAKEadmin', rq({ id: 'w' }));
  ok(!r.ok && U('w').phoneVerified === true, '闻喜库账号不改：' + r.msg);
  r = await call('o-FAKEadmin', rq({ id: 'a' }));
  ok(!r.ok && U('a').phoneVerified === true, '运维账号不改：' + r.msg);
  r = await call('o-FAKEadmin', rq({ id: 'x' }));
  ok(!r.ok, '不在职的不改：' + r.msg);
  r = await call('o-FAKEadmin', rq({ id: 'nope' }));
  ok(!r.ok, '没有这个账号：' + r.msg);
  r = await call('o-FAKEadmin', rq({ reason: '' }));
  ok(!r.ok && U('k').phoneVerified === true, '不写原因拒：' + r.msg);

  console.log('\n④ 要求重新验证');
  r = await call('o-FAKEadmin', rq());
  ok(r.ok && r.data.state === 'reverify', '办成：' + JSON.stringify(r.ok ? r.data : r.msg));
  ok(U('k').phoneVerified === false && !!U('k').reverifyAt && U('k').reverifyBy === 'FAKE_运维' && U('k').phoneManual === true, 'phoneVerified 改 false，记谁、何时、原因；phoneManual 原样');
  ok(!/o-FAKE|FAKE_PHONE/.test(JSON.stringify(r.data)), '回包里没有 openid、手机号');
  const au = S.oplogs.filter(x => x.action === 'requirePhoneReverify' && x.result === 'ok');
  ok(au.length === 1, '审计一条：' + au.length);
  r = await call('o-FAKEadmin', rq());
  ok(!r.ok && /已经在等/.test(r.msg), '再要求一次：' + r.msg);
  r = await call('o-FAKEadmin', { action: 'qPhoneManual' });
  ok(r.ok && (r.data.find(x => x.id === 'k') || {}).state === 'reverify', '名单里显示等重新验证');

  console.log('\n⑤ 被要求的账号：先过手机号验证，验过即放行');
  r = await call('o-FAKEkeeper', { action: 'qMyRecentOps' });
  ok(!r.ok && /验证手机号/.test(r.msg), '办事被拦：' + r.msg);
  r = await call('o-FAKEkeeper', { action: 'me' });
  ok(r.ok, 'me 照常回（前端据此进验证页）');
  r = await call('o-FAKEkeeper', { action: 'bindPhone', code: 'c-k' });
  ok(r.ok && U('k').phoneVerified === true, '走原 bindPhone 验过：' + (r.ok ? 'ok' : r.msg));
  r = await call('o-FAKEkeeper', { action: 'qMyRecentOps' });
  ok(r.ok, '放行');
  r = await call('o-FAKEadmin', { action: 'qPhoneManual' });
  ok(r.ok && (r.data.find(x => x.id === 'k') || {}).state === 'verified', '名单里显示已重新验证：' + JSON.stringify(r.ok && r.data.find(x => x.id === 'k')));
  ok(U('s').phoneVerified === true && U('w').phoneVerified === true, '别的账号没动');

  console.log('\n【d774】' + (bad ? '❌ ' + bad + ' 条不过' : '✅ 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
