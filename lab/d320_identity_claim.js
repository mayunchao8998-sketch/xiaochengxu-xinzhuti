// 演练三二〇 · 2026-09-25 草稿（设计出，代码第 53 条用）：身份认领去掉「唯一一条就自动绑」
// 依据：Codex《全量复核与上线闸门》一-1；审核结论 5y · 53、5bm（09-26）；规格 docs/规格-53-身份认领-20260925.md
// 09-26 按 5bm 改：路①只认 phoneVerifiedAt 有值且非 phoneManual 的待认领；搬家账号（老库手填号）走路①必拒、改走路②。
// 09-26 按 5bq 改：路①（手机号自助接回）不做。任何待认领账号（含 phoneVerifiedAt 有值、非 phoneManual 的）用手机号验证都不会被接回，只走路②运维绑定；
//   ④d、⑦b、⑦d 改成反向断言，⑨「解除后走路①接不回」删掉；审计补「oplogs 里查不到操作人完整 openid」。
// 只看行为（接口回什么、库里 users / oplogs 变成什么），不看代码怎么写。
// 防空过：bindTicket / adminBindUser / adminUnbindUser 在源码里不存在时，所有「拒绝类」断言一律记红（接口不存在，拒绝不算过）。
// 新接口名、字段名（unclaimed、retiredOpenids、oplogs.kind='identityBind' 各字段）是规格定的，代码若改名，同步改这里并报审核。
const { load, S, as, stub } = require('./load');
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
const HAS = {
  ticket: /action === 'bindTicket'|case 'bindTicket'/.test(SRC),
  bind: /case 'adminBindUser'|action === 'adminBindUser'/.test(SRC),
  unbind: /case 'adminUnbindUser'|action === 'adminUnbindUser'/.test(SRC)
};
const api = load('cloudfunctions/api/index.js');

let pass = 0, bad = 0; const reds = [];
function ok(c, m, why) {
  if (c) { pass++; console.log('  ✅ ' + m); }
  else { bad++; reds.push(m); console.log('  ❌ ' + m + (why ? '\n       为什么要这样：' + why : '')); }
}
// 拒绝类断言：接口不存在时不算过
function okRej(has, name, c, m, why) {
  if (!has) { bad++; reds.push(m + '（' + name + ' 不存在）'); console.log('  ❌ ' + m + '\n       接口 ' + name + ' 不存在，拒绝不算过'); return; }
  ok(c, m, why);
}
const call = async (o, ev) => { as(o); return api.main(ev); };
const callP = (o, ev) => { as(o); return api.main(ev); };   // 并发用：openid 在 main 入口同步取走
const PHONE = {};
const origOpen = stub.openapi;
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async a => { if (!PHONE[a.code]) throw new Error('invalid code'); return { phoneInfo: { purePhoneNumber: PHONE[a.code] } }; } };
  return origOpen[ns];
} });
const U = id => S.users.find(u => u._id === id);
const J = x => JSON.stringify(x || null);
// 真 openid 是 28 位；用同长度的假值，打码才测得出
const oid = tag => ('o' + tag + 'XXXXXXXXXXXXXXXXXXXXXXXXXXXXXX').slice(0, 28);
const X1 = oid('stranger1'), X2 = oid('stranger2');
const ADM = oid('admin'), BOSS = oid('boss'), KP = oid('keeper');

function base(extra) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'adm', _openid: ADM, name: '马芸超', role: 'admin', status: 'active', phone: '13000000000', phoneVerified: true },
    { _id: 'boss', _openid: BOSS, name: '杨晓锋', role: 'boss', status: 'active', phone: '13000000001', phoneVerified: true },
    { _id: 'kp', _openid: KP, name: '库管甲', role: 'keeper', status: 'active', phone: '13000000002', phoneVerified: true }
  ].concat(extra || []);
  S.orders = [{ _id: 'o1', code: 'CK001', mode: 'out', customerName: '山西立昂钢铁有限公司', totalWeight: 30, _openid: KP, createTime: new Date() }];
  S.plans = [{ _id: 'p1', schemeCode: 'JH001', status: 'pending', customerName: '山西立昂钢铁有限公司', totalWeight: 30, _openid: BOSS, createTime: new Date() }];
  S.requests = []; S.prices = []; S.oplogs = []; S.counters = []; S.customer_stock_jobs = []; S.switches = [];
}
// 搬家来的待认领账号（线上形状：_openid 置空串、原值留在 oldOpenid、没有 uid）
const MIG = (id, o) => Object.assign({ _id: id, _openid: '', oldOpenid: 'old-' + id, status: 'active' }, o);
const bindLogs = uid => (S.oplogs || []).filter(l => l && l.kind === 'identityBind' && l.userId === uid);
const PROBES = [['qTodo', {}], ['qFlow', { start: '2026-09-01', end: '2026-09-30', page: 0 }], ['qPlans', { status: 'pending' }],
  ['qWenxiTasks', {}], ['qGuestStock', {}], ['activeUsers', {}]];

(async () => {
  console.log('\n【d320】身份认领：陌生微信拿不到身份；只留「运维一次性绑定」一条路（审核 09-26 定，5bq：手机号自助接回不做）');
  console.log('  接口在不在：bindTicket=' + HAS.ticket + '  adminBindUser=' + HAS.bind + '  adminUnbindUser=' + HAS.unbind);

  // ═══ ① 陌生微信碰上唯一一条待认领 ═══
  console.log('\n══ ① 库里恰好一条待认领（旧闻喜库），陌生微信打开小程序 ══');
  base([MIG('m1', { name: '旧闻喜库', role: 'wenxi', phone: '13900000001', phoneVerified: true, phoneManual: true })]);
  let r = await call(X1, { action: 'me' });
  ok(r.ok && !r.data.user, '陌生微信查身份：user 为空',
    '唯一一条待认领不等于就是他；自动绑等于把闻喜库账号送给任何先打开小程序的人（Codex 一-1）');
  ok(!/旧闻喜库|wenxi|13900000001|old-m1/.test(J(r)), '回包里没有这条账号的名字、岗位、手机号、老 openid',
    '陌生人连「库里有谁在等认领」都不能知道');
  ok(U('m1')._openid === '' && !U('m1').uid, '待认领账号没被动过（_openid 仍空、没有 uid）', '查身份是只读动作，不许顺手写库');
  for (const [a, ev] of PROBES) {
    r = await call(X1, Object.assign({ action: a }, ev));
    ok(!r.ok && !/闻喜库|山西立昂|JH001|CK001|库管|业务经理|领导|客户账号/.test(J(r)), '陌生微信调 ' + a + ' 被拒，回包无业务数据、拒绝话里不带岗位：' + (r.msg || '（成功了）'),
      '没绑定的微信一律无权；拒绝话里出现「闻喜库账号仅可…」也等于告诉他认成了谁');
  }
  ok(!(S.oplogs || []).some(l => /自动认领/.test(J(l))), '没有「自动认领」留痕', '这条路要整条拆掉');

  console.log('\n══ ①b 唯一待认领是客户：公司名也不露 ══');
  base([MIG('g1', { name: '高超', role: 'guest', company: '山西立昂钢铁有限公司', phone: '13900000002', phoneVerified: true })]);
  r = await call(X1, { action: 'me' });
  ok(r.ok && !r.data.user && !/高超|山西立昂/.test(J(r)), '陌生微信查身份：不露人名、不露公司名', '客户公司名本身就是商业信息（D5 精神）');
  r = await call(X1, { action: 'qGuestStock' });
  ok(!r.ok, '陌生微信调客户现货被拒：' + (r.msg || '（成功了）'), '同上');
  ok(!U('g1').uid && U('g1')._openid === '', '客户待认领账号没被动过', '同上');

  // ═══ ② 0 条待认领 ═══
  console.log('\n══ ② 没有待认领账号 ══');
  base([]);
  as(X1); const snap0 = J(S.users);   // as() 会补演练默认字段，补完再拍
  r = await call(X1, { action: 'me' });
  ok(r.ok && !r.data.user, '陌生微信查身份：user 为空', '基线：没人可认时本来就是这样');
  r = await call(X1, { action: 'qTodo' });
  ok(!r.ok, '陌生微信调待办被拒：' + (r.msg || ''), '同上');
  ok(J(S.users) === snap0, 'users 一个字没变', '只读');

  // ═══ ③ 多条待认领 ═══
  console.log('\n══ ③ 多条待认领（前面还有两条已用手机号接回的搬家账号） ══');
  base([
    MIG('c1', { name: '已接回甲', role: 'sales', uid: oid('c1new'), phone: '13900000011', phoneVerified: true }),
    MIG('c2', { name: '已接回乙', role: 'sales', uid: oid('c2new'), phone: '13900000012', phoneVerified: true }),
    MIG('u1', { name: '待认领丙', role: 'boss', phone: '13900000013', phoneVerified: true, phoneManual: true }),
    MIG('u2', { name: '待认领丁', role: 'keeper', phone: '13900000014', phoneVerified: true, phoneManual: true })
  ]);
  r = await call(X1, { action: 'me' });
  ok(r.ok && !r.data.user, '陌生微信查身份：user 为空',
    '手机号接回的账号 _openid 仍是空串，现码 limit(3) 先截后筛会把「两条待认领」数成一条（见规格「查代码发现」）');
  ok(!U('u1').uid && !U('u2').uid, '两条待认领都没被动', '多条时更不能猜');
  console.log('\n══ ③b 只有两条待认领 ══');
  base([MIG('u1', { name: '待认领丙', role: 'boss' }), MIG('u2', { name: '待认领丁', role: 'keeper' })]);
  r = await call(X1, { action: 'me' });
  ok(r.ok && !r.data.user && !U('u1').uid && !U('u2').uid, '陌生微信查身份为空，两条都没动', '基线');

  // ═══ ④ 同一人换手机（换了微信号，openid 变了）· 手机号验证一律不接回（审核 09-26 定，5bq） ═══
  console.log('\n══ ④a 搬家账号本人新微信，老库手填的号对上 → 手机号验证不接回，改走路②运维绑定（审核 09-26 定） ══');
  const M2N = oid('m2new');
  base([MIG('m2', { name: '王库管', role: 'keeper', phone: '13900000021', phoneVerified: true })]);   // 老库带过来的「已核验」标，没有 phoneVerifiedAt
  r = await call(M2N, { action: 'me' });   // 页面进场先问身份
  ok(r.ok && !r.data.user && !U('m2').uid, '进场查身份：不认', '本人也不能靠「只剩他一条」');
  PHONE.a4 = '13900000021';
  r = await call(M2N, { action: 'bindPhone', code: 'a4' });
  ok(!r.ok && /运维/.test(r.msg || '') && !U('m2').uid && U('m2')._openid === '' && !bindLogs('m2').length,
    '号对上也拒、话里说找运维、账号没动：' + (r.msg || '（接回了）'),
    '老库手填的号不算可验证的原身份，填错成别人的号就会被别人接走（审核 09-26 定，5bm-2）');
  r = await call(M2N, { action: 'bindTicket' }); const tkA = r.ok && r.data.code;
  r = await call(ADM, { action: 'adminBindUser', id: 'm2', code: tkA, basis: '电话核对' });
  const bound4a = !!(r.ok && U('m2').uid === M2N);
  r = await call(M2N, { action: 'me' });
  ok(bound4a && r.ok && r.data.user && r.data.user.name === '王库管', '改走路②：运维绑定后新微信是本人', '搬家账号只走路②');
  let lg = bindLogs('m2')[0];
  ok(!!lg && lg.path === 'admin' && lg.basis === '电话核对', '审计 path:admin、依据电话核对', '');
  console.log('\n══ ④a2 搬家账号的号是手填放行的（phoneManual）→ 手机号验证不接回 ══');
  base([MIG('m2b', { name: '王会计', role: 'keeper', phone: '13900000022', phoneVerified: true, phoneManual: true })]);
  PHONE.a42 = '13900000022';
  r = await call(oid('m2bnew'), { action: 'bindPhone', code: 'a42' });
  ok(!r.ok && !U('m2b').uid && U('m2b')._openid === '', '拒、账号没动：' + (r.msg || '（接回了）'), '手填放行的号没被微信核验过');

  console.log('\n══ ④d 反向（审核 09-26 定，5bq）：待认领账号的号是微信核验过的（phoneVerifiedAt 有值、非 phoneManual），手机号验证也不接回 ══');
  const V1N = oid('v1new');
  base([{ _id: 'v1', _openid: '', name: '王出纳', role: 'keeper', status: 'active', phone: '13900000023', phoneVerified: true, phoneManual: false, phoneVerifiedAt: new Date('2026-09-10') }]);
  r = await call(V1N, { action: 'me' });
  ok(r.ok && !r.data.user && !U('v1').uid, '进场查身份：不认', '');
  PHONE.d4 = '13900000023';
  r = await call(V1N, { action: 'bindPhone', code: 'd4' });
  ok(!r.ok && !(r.data && r.data.claimed) && /运维/.test(r.msg || '') && !U('v1').uid && U('v1')._openid === '' && !bindLogs('v1').length,
    '号对上也拒、话里说找运维、账号没动、没有 identityBind：' + (r.msg || '（接回了）'),
    '路①不做：上线时没人能走，留着只多一个攻击面，接回只走路②（审核 09-26 定，5bq）');
  r = await call(V1N, { action: 'me' });
  ok(r.ok && !r.data.user && !/王出纳/.test(J(r)), '验证完查身份仍为空、不露名字', '拿不到身份');
  r = await call(V1N, { action: 'qTodo' });
  ok(!r.ok && !/王出纳|库管/.test(J(r)), '调业务接口被拒、拒绝话不带岗位：' + (r.msg || '（成功了）'), '拿不到业务数据');
  console.log('\n══ ④d2 反向（5bq）：待认领账号没有 _openid 字段（不是空串）、号是微信核验过的 → 也不接回 ══');
  base([{ _id: 'v3', name: '王保管', role: 'keeper', status: 'active', phone: '13900000025', phoneVerified: true, phoneManual: false, phoneVerifiedAt: new Date('2026-09-10') }]);
  PHONE.d42 = '13900000025';
  r = await call(oid('v3new'), { action: 'bindPhone', code: 'd42' });
  ok(!r.ok && !(r.data && r.data.claimed) && !U('v3').uid && !U('v3')._openid && !bindLogs('v3').length, '拒、账号没动：' + (r.msg || '（接回了）'),
    '待认领的两种形状（空串 / 没字段）都不许靠手机号接回（5bq）');
  console.log('\n══ ④e 待认领账号有 phoneVerifiedAt 但标了 phoneManual → 手机号验证不接回 ══');
  base([{ _id: 'v2', _openid: '', name: '王司磅', role: 'keeper', status: 'active', phone: '13900000024', phoneVerified: true, phoneManual: true, phoneVerifiedAt: new Date('2026-09-10') }]);
  PHONE.e4 = '13900000024';
  r = await call(oid('v2new'), { action: 'bindPhone', code: 'e4' });
  ok(!r.ok && !U('v2').uid && U('v2')._openid === '', '拒、账号没动：' + (r.msg || '（接回了）'), '手机号验证一律不接回（5bq）');

  console.log('\n══ ④b 已绑定账号本人换微信，新微信核验出同一个号 → 不自动换绑，找运维（审核 09-26 定，与 d72 ⑤ 一致） ══');
  const S1 = oid('s1old'), S1N = oid('s1new');
  base([{ _id: 's1', _openid: S1, name: '李杰', role: 'sales', status: 'active', phone: '13900000031', phoneVerified: true, phoneVerifiedAt: new Date() }]);
  PHONE.b4 = '13900000031';
  r = await call(S1N, { action: 'bindPhone', code: 'b4' });
  ok(!r.ok && /运维|管理员/.test(r.msg || '') && U('s1')._openid === S1 && !U('s1').uid, '被拒、话里说找谁、账号仍在旧微信：' + (r.msg || '（通过了）'),
    '已在用的账号，同号换微信也可能是号被运营商回收转给了别人；d72 ⑤ 已定「别的微信拿这个号来接被拒」；审核 09-26 定：不能换绑，只走运维');
  r = await call(S1N, { action: 'me' });
  ok(r.ok && !r.data.user && !/李杰/.test(J(r)), '新微信查身份仍为空、不露名字', '');
  r = await call(S1, { action: 'qTodo' });
  ok(r.ok, '旧微信照常能用', '没换绑成就不能把本人锁在外面');
  console.log('\n══ ④c 已绑定账号的手机号是手填放行的（phoneManual），换微信不许靠手机号 ══');
  const K1 = oid('k1old'), K1N = oid('k1new');
  base([{ _id: 'k1', _openid: K1, name: '赵库管', role: 'keeper', status: 'active', phone: '13900000041', phoneVerified: true, phoneManual: true }]);
  PHONE.c4 = '13900000041';
  r = await call(K1N, { action: 'bindPhone', code: 'c4' });
  ok(!r.ok && U('k1')._openid === K1 && !U('k1').uid, '被拒，账号仍在旧微信：' + (r.msg || '（通过了）'), '手填的号从没被微信核验过，不算可验证原身份');

  // ═══ ⑤ 同一人换手机 · 路② 运维一次性绑定 ═══
  console.log('\n══ ⑤a 路②：搬家账号（没留手机号），本人新微信拿绑定码，运维绑 ══');
  const M3N = oid('m3new');
  base([MIG('m3', { name: '周会计', role: 'keeper' })]);
  r = await call(M3N, { action: 'bindTicket' });
  const tk = r.ok && r.data && r.data.code;
  ok(r.ok && /^\d{6}$/.test(String(tk || '')), '新微信拿到 6 位绑定码：' + (r.msg || tk), '运维看不到 openid，只能靠一次性码认出这台微信');
  okRej(HAS.ticket, 'bindTicket', r.ok && !/周会计|keeper|m3/.test(J(r)), '绑定码回包里没有任何账号信息', '陌生微信也能拿码，码里不许带身份');
  r = await call(ADM, { action: 'activeUsers' });
  const row = r.ok && (r.data || []).find(u => u._id === 'm3');
  ok(!!row && row.unclaimed === true && !('oldOpenid' in row) && !('uid' in row) && !('_openid' in row), '运维在册人员里 m3 标「待认领」，不下发任何 openid', '运维在现有页上找得到这条，白名单不破');
  r = await call(ADM, { action: 'adminBindUser', id: 'm3', code: tk, basis: '当面核对' });
  const bound5a = !!(r.ok && U('m3').uid === M3N);
  ok(bound5a, '运维绑定成功：' + (r.msg || 'ok'), '路②');
  r = await call(M3N, { action: 'me' });
  ok(bound5a && r.ok && r.data.user && r.data.user.name === '周会计', '新微信查身份是本人（经运维绑定后）', '现码会因「唯一一条」自动认成，不算');
  lg = bindLogs('m3')[0];
  ok(!!lg && lg.path === 'admin' && lg.byName === '马芸超' && lg.basis === '当面核对' && lg.toOpenid && lg.toOpenid !== M3N && !!lg.t,
    '审计：谁（马芸超）、何时、哪条（m3）、打码 openid、路径 admin、依据', '审核 53「留审计」');
  ok(bound5a && !J(S.oplogs).includes(M3N), '所有留痕里都没有新 openid 全文', 'openid 是身份凭据，只存打码（没绑成时不算过）');
  ok(bound5a && !J(S.oplogs).includes(ADM), '审计 / oplog 里查不到操作人（运维）完整 openid', '操作人的 openid 一起打码（审核 09-26 定，5bq）；没绑成时不算过');
  base([MIG('m4', { name: '孙会计', role: 'keeper' }), MIG('m4b', { name: '孙会计二', role: 'keeper' })]);
  r = await call(M3N, { action: 'bindTicket' }); const tkOld = r.ok && r.data.code;
  await call(ADM, { action: 'adminBindUser', id: 'm4', code: tkOld, basis: '当面核对' });
  await call(ADM, { action: 'adminUnbindUser', unbindKind: 'unbind', id: 'm4', basis: '测试码作废' });   // 解开后这台微信不再占号，单测「码作废」
  r = await call(ADM, { action: 'adminBindUser', id: 'm4b', code: tkOld, basis: '当面核对' });
  okRej(HAS.bind && HAS.ticket && HAS.unbind, 'adminBindUser', !r.ok && !U('m4b').uid, '同一个码第二次用被拒（一次性）：' + (r.msg || ''), '码用过即作废');

  console.log('\n══ ⑤b 路②：已绑定账号本人换微信，运维换绑 ══');
  const K2 = oid('k2old'), K2N = oid('k2new');
  base([{ _id: 'k2', _openid: K2, name: '钱库管', role: 'keeper', status: 'active', phone: '13900000051', phoneVerified: true, phoneManual: true }]);
  r = await call(K2N, { action: 'bindTicket' }); const tk2 = r.ok && r.data.code;
  r = await call(ADM, { action: 'adminBindUser', id: 'k2', code: tk2, basis: '当面核对' });
  okRej(HAS.bind, 'adminBindUser', !r.ok && U('k2')._openid === K2, '没带换绑标记 → 拒（这个账号已绑定微信）：' + (r.msg || ''), '绑定和换绑是两种后果，要运维明确选');
  // 2026-09-26 审核 5cz 53c ④（规格 53 已改）：换绑必带换绑原因 rebindKind，本人换手机 = self
  r = await call(ADM, { action: 'adminBindUser', id: 'k2', code: tk2, basis: '电话核对', rebind: true, rebindKind: 'self' });
  ok(r.ok, '换绑成功：' + (r.msg || 'ok'), '路②换绑');
  r = await call(K2N, { action: 'me' });
  ok(r.ok && r.data.user && r.data.user.name === '钱库管', '新微信查身份是本人', '');
  r = await call(K2, { action: 'qTodo' });
  okRej(HAS.bind, 'adminBindUser', !r.ok, '旧微信立刻用不了：' + (r.msg || '（还能用）'), '同 ④b');
  ok(Array.isArray(U('k2').retiredOpenids) && U('k2').retiredOpenids.indexOf(K2) >= 0, '旧 openid 进 retiredOpenids', '');
  lg = bindLogs('k2')[0];
  ok(!!lg && lg.path === 'admin_rebind_self' && lg.fromOpenid && lg.fromOpenid !== K2, '审计：路径 admin_rebind_self（53c ④ 按原因分两种）、旧 openid 打码', '');

  // ═══ ⑥ openid 已被占用 ═══
  console.log('\n══ ⑥a 拿了码之后这个微信又去注册了（有了自己的记录）→ 运维绑被拒 ══');
  base([MIG('m5', { name: '吴会计', role: 'keeper' })]);
  r = await call(X1, { action: 'bindTicket' }); const tk6 = r.ok && r.data.code;
  S.users.push({ _id: 'x1rec', _openid: X1, name: '吴某', role: 'keeper', status: 'pending', phone: '13900000061', phoneVerified: true });
  r = await call(ADM, { action: 'adminBindUser', id: 'm5', code: tk6, basis: '当面核对' });
  okRej(HAS.bind && HAS.ticket, 'adminBindUser', !r.ok && !U('m5').uid, '被拒、m5 没动：' + (r.msg || ''), '一个微信只能对应一条账号记录，绑之前要按当下再核');
  console.log('\n══ ⑥b 已有在职账号的微信拿别人待认领账号的号去验证 → 拒（5bq：手机号验证本就不接回，这里核「两边都不动」） ══');
  base([MIG('m6', { name: '郑会计', role: 'keeper', phone: '13900000071', phoneVerified: true, phoneVerifiedAt: new Date('2026-09-10') })]);
  PHONE.b6 = '13900000071';
  r = await call(KP, { action: 'bindPhone', code: 'b6' });
  ok(!r.ok && !U('m6').uid && U('kp').phone === '13000000002', '被拒、m6 没动、库管自己的号也没被改：' + (r.msg || ''), '已占用的 openid 不能再接一条');
  console.log('\n══ ⑥c 已有在职账号的微信要绑定码 → 拒 ══');
  r = await call(KP, { action: 'bindTicket' });
  okRej(HAS.ticket, 'bindTicket', !r.ok, '拒：' + (r.msg || ''), '已绑定的微信不需要码，给了就是给冒领开口子');

  // ═══ ⑦ 并发 ═══
  console.log('\n══ ⑦a 两个陌生微信同时打开小程序，库里一条待认领 ══');
  base([MIG('m7', { name: '旧闻喜库', role: 'wenxi', phoneVerified: true, phoneManual: true })]);
  let rs = await Promise.all([callP(X1, { action: 'me' }), callP(X2, { action: 'me' })]);
  ok(rs.every(x => x.ok && !x.data.user) && !U('m7').uid, '两个都拿不到身份，m7 没动', '现码两个都会被认成这个账号');
  console.log('\n══ ⑦b 反向（5bq）：两个微信同时用同一个号验证，账号是微信核验过的待认领 → 都不接回 ══');
  base([MIG('m8', { name: '冯库管', role: 'keeper', phone: '13900000081', phoneVerified: true, phoneVerifiedAt: new Date('2026-09-10') })]);
  PHONE.p1 = PHONE.p2 = '13900000081';
  rs = await Promise.all([callP(X1, { action: 'bindPhone', code: 'p1' }), callP(X2, { action: 'bindPhone', code: 'p2' })]);
  let wins = rs.filter(x => x.ok && x.data && x.data.claimed);
  ok(wins.length === 0 && !U('m8').uid && U('m8')._openid === '' && !S.users.some(u => u.uid === X1 || u.uid === X2 || u._openid === X1 || u._openid === X2),
    '一个都没接回，m8 没动（接回 ' + wins.length + ' 个）', '路①不做，并发下也一样（审核 09-26 定，5bq）');
  console.log('\n══ ⑦c 运维同时用两个码绑同一条 ══');
  base([MIG('m9', { name: '陈会计', role: 'keeper' })]);
  const ta = (await call(X1, { action: 'bindTicket' })), tb = (await call(X2, { action: 'bindTicket' }));
  rs = await Promise.all([callP(ADM, { action: 'adminBindUser', id: 'm9', code: ta.ok && ta.data.code, basis: '当面核对' }),
    callP(ADM, { action: 'adminBindUser', id: 'm9', code: tb.ok && tb.data.code, basis: '当面核对' })]);
  wins = rs.filter(x => x.ok);
  ok(HAS.bind && wins.length === 1 && [X1, X2].indexOf(U('m9').uid) >= 0, '只一个成（成 ' + wins.length + ' 个）', '一次性：绑完这条就关');
  console.log('\n══ ⑦d 运维绑的同时另一台微信拿这条账号的号去验证 → 只运维那条成（5bq） ══');
  base([MIG('m10', { name: '褚库管', role: 'keeper', phone: '13900000101', phoneVerified: true, phoneVerifiedAt: new Date('2026-09-10') })]);   // 够得上旧路①门槛，才看得出手机号那边没接回
  const tc = await call(X1, { action: 'bindTicket' });
  PHONE.d7 = '13900000101';
  rs = await Promise.all([callP(ADM, { action: 'adminBindUser', id: 'm10', code: tc.ok && tc.data.code, basis: '当面核对' }),
    callP(X2, { action: 'bindPhone', code: 'd7' })]);
  ok(HAS.bind && rs[0].ok && !(rs[1].ok && rs[1].data && rs[1].data.claimed) && U('m10').uid === X1 && !S.users.some(u => u.uid === X2 || u._openid === X2),
    '运维绑成、手机号那边没接回，账号落在运维绑的那台：' + (rs[0].msg || 'ok') + ' / ' + (rs[1].msg || 'ok'), '接回只走路②（5bq）');
  console.log('\n══ ⑦e 同一个码同时被绑到两条账号上 ══');
  base([MIG('m11', { name: '卫会计', role: 'keeper' }), MIG('m12', { name: '蒋会计', role: 'keeper' })]);
  const te = await call(X1, { action: 'bindTicket' });
  rs = await Promise.all([callP(ADM, { action: 'adminBindUser', id: 'm11', code: te.ok && te.data.code, basis: '当面核对' }),
    callP(ADM, { action: 'adminBindUser', id: 'm12', code: te.ok && te.data.code, basis: '当面核对' })]);
  ok(HAS.bind && rs.filter(x => x.ok).length === 1 && [U('m11').uid, U('m12').uid].filter(Boolean).length === 1, '只绑上一条', '一个微信只能对应一条账号');

  // ═══ ⑧ 非运维不能绑 ═══
  console.log('\n══ ⑧ 领导 / 库管 / 陌生微信调绑定、解绑 ══');
  base([MIG('m13', { name: '沈会计', role: 'keeper' })]);
  const tf = await call(X1, { action: 'bindTicket' });
  const code8 = tf.ok && tf.data.code;
  for (const [o, who] of [[BOSS, '公司领导'], [KP, '库管'], [X2, '陌生微信']]) {
    r = await call(o, { action: 'adminBindUser', id: 'm13', code: code8, basis: '当面核对' });
    okRej(HAS.bind && bound5a, 'adminBindUser', !r.ok && !U('m13').uid, who + '调 adminBindUser 被拒：' + (r.msg || ''), '绑身份等于发账号，只有运维能做（审核 53）');
  }
  r = await call(BOSS, { action: 'adminUnbindUser', unbindKind: 'unbind', id: 'kp', basis: 'x' });
  okRej(HAS.unbind, 'adminUnbindUser', !r.ok && U('kp')._openid === KP, '公司领导调 adminUnbindUser 被拒：' + (r.msg || ''), '同上');

  // ═══ ⑨ 容错：运维绑错了 → 解除，回到待认领，留痕 ═══
  console.log('\n══ ⑨ 运维绑错人 → 解除 → 再绑对的人 ══');
  base([MIG('m14', { name: '韩会计', role: 'keeper' })]);
  const tw = await call(X1, { action: 'bindTicket' });
  await call(ADM, { action: 'adminBindUser', id: 'm14', code: tw.ok && tw.data.code, basis: '当面核对' });
  r = await call(ADM, { action: 'adminUnbindUser', unbindKind: 'unbind', id: 'm14', basis: '绑错人' });
  ok(HAS.unbind && r.ok && !U('m14').uid && U('m14')._openid === '', '解除成功，m14 回到待认领：' + (r.msg || ''), '绑错要有退路，不能靠改库');
  r = await call(X1, { action: 'qTodo' });
  ok(HAS.unbind && !r.ok, '绑错的那个微信立刻用不了：' + (r.msg || '（还能用）'), '');
  ok(HAS.unbind && !(U('m14').retiredOpenids || []).includes(X1), '绑错的 openid 不进 retiredOpenids（他不是本人，旧单不算账号的）', '');
  // 09-26 5bq：原「绑错的那台用自己补验过的号走路①也接不回」删掉——路①不做，这条不再需要（④d / ⑦b 已覆盖手机号一律不接回）
  lg = bindLogs('m14').find(l => l.path === 'unbind');
  ok(!!lg && lg.basis === '绑错人' && lg.fromOpenid && lg.fromOpenid !== X1, '审计：路径 unbind、依据、打码 openid', '');
  const tr = await call(X2, { action: 'bindTicket' });
  r = await call(ADM, { action: 'adminBindUser', id: 'm14', code: tr.ok && tr.data.code, basis: '当面核对' });
  ok(r.ok && U('m14').uid === X2, '再绑对的人成功', '');

  // ═══ ⑩ 锁 / 集合不可用 → 失败关闭 ═══
  console.log('\n══ ⑩ counters 集合不可用：拿码、绑定一律拒，不许无锁照绑 ══');
  base([MIG('m15', { name: '杨会计', role: 'keeper' })]);
  const tg = await call(X1, { action: 'bindTicket' });
  S.__missing = ['counters'];
  r = await call(ADM, { action: 'adminBindUser', id: 'm15', code: tg.ok && tg.data.code, basis: '当面核对' });
  okRej(HAS.bind && HAS.ticket, 'adminBindUser', !r.ok && !U('m15').uid, '绑定被拒、m15 没动：' + (r.msg || ''), '同第 55 条：锁不可用就拒写（Codex 一-3 的教训）');
  r = await call(X2, { action: 'bindTicket' });
  okRej(HAS.ticket, 'bindTicket', !r.ok, '拿码被拒：' + (r.msg || ''), '码存不下就不给码');
  S.__missing = [];

  console.log('\n══ ⑪ 陌生微信正常注册，不碰待认领账号 ══');
  base([MIG('m16', { name: '朱会计', role: 'keeper', phone: '13900000161' })]);
  PHONE.r1 = '13900000169';
  r = await call(X1, { action: 'bindPhone', code: 'r1' });
  const sig = r.ok && r.data.phoneSig;
  r = await call(X1, { action: 'register', name: '新人甲', role: 'keeper', orgUnit: '贸易分公司', phone: '13900000169', phoneSig: sig });
  ok(r.ok && !U('m16').uid && U('m16')._openid === '', '注册成新申请，m16 没动：' + (r.msg || 'ok'), '新人走注册审批，和认领无关');

  console.log('\n────────');
  console.log('d320 断言 ' + (pass + bad) + ' 条：过 ' + pass + '，红 ' + bad);
  if (bad) { console.log('红的：'); reds.forEach((m, i) => console.log('  ' + (i + 1) + '. ' + m)); }
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error('演练本身出错：', e); process.exit(2); });
