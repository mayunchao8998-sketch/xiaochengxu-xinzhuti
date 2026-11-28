// 演练八十八 · 2026-09-18：注册 → 审核 → 启用 这条链（马超：「以后业务经理、领导、物采、库管都会陆续注册」）
// 上线后马上会有一批人走这条路，链上任何一环坏了就是一批人同时卡在门外。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ai = load('cloudfunctions/ai/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (openid, ev) => { as(openid); return await api.main(ev); };

// 微信一键验证手机号：按 code 给号
const PHONE_MAP = {};
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async (arg) => {
    const phone = PHONE_MAP[arg.code];
    if (!phone) throw new Error('invalid code');
    return { phoneInfo: { purePhoneNumber: phone, countryCode: '86' } };
  } };
  return new Proxy({}, { get() { return async () => ({ errCode: 0 }); } });
} });

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'u-a', uid: 'o-admin', name: '马芸超', role: 'admin', status: 'active', phoneVerified: true }];
  S.orders = []; S.plans = []; S.prices = []; S.counters = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }]; S.ailogs = [];
}

// 一个人从头走完：验手机号 → 注册 → 运维审核
async function joinAs(openid, name, role, phone, company) {
  PHONE_MAP['c-' + openid] = phone;
  const bp = await call(openid, { action: 'bindPhone', code: 'c-' + openid });
  if (!bp.ok) return { step: 'bindPhone', r: bp };
  const ev = { action: 'register', name: name, role: role, phone: phone, phoneSig: bp.data.phoneSig };
  if (company) ev.company = company;   // 客户必须填公司全称
  if (['keeper', 'sales', 'purchase', 'boss'].indexOf(role) >= 0) ev.orgUnit = (role === 'keeper' || role === 'boss') ? '贸易分公司' : '贸易分公司';   // 问091-1：取消科室不再可选，按岗位原身份给保留单位
  const rg = await call(openid, ev);
  return { step: 'register', r: rg, sig: bp.data.phoneSig };
}

(async () => {
  console.log('\n【d88】注册 → 审核 → 启用');
  seed();

  // ① 六个岗位各走一遍
  const people = [
    ['o-n1', '新库管', 'keeper', '13700000001'],
    ['o-n2', '新业务', 'sales', '13700000002'],
    ['o-n3', '新物采', 'purchase', '13700000003'],
    ['o-n4', '新领导', 'boss', '13700000004'],
    ['o-n5', '新客户', 'guest', '13700000005', '山西新客户贸易有限公司'],
    ['o-n6', '新闻喜库', 'wenxi', '13700000006']
  ];
  for (const [oid, nm, role, ph, co] of people) {
    const j = await joinAs(oid, nm, role, ph, co);
    ok(j.r && j.r.ok, nm + '（' + role + '）验手机号 + 提交注册：' + (j.r && (j.r.msg || '已提交')));
  }
  // 提交完都应当是待审、不是直接可用
  ok(S.users.filter(u => u.status === 'pending').length === people.length, '刚注册的一律待审，不是注册即生效');
  for (const [oid, nm] of people) {
    const r = await call(oid, { action: 'qStock' });
    ok(!r.ok, nm + ' 待审期间调不动数据：' + r.msg);
    const a = await ai.main({ action: 'assistant', question: '库存多少' });
    ok(!a.ok, nm + ' 待审期间用不了 AI：' + a.msg);
  }

  // ② 运维看得到待审名单
  let r = await call('o-admin', { action: 'pendingUsers' });
  ok(r.ok && (r.data || []).length === people.length, '运维的待审名单里 ' + people.length + ' 个人一个不漏');

  // ③ 审核通过 → 权限立刻生效，不用重新登录
  const ids = {};
  S.users.forEach(u => { if (u.status === 'pending') ids[u.name] = u._id; });
  for (const [oid, nm, role] of people) {
    const pr = await call('o-admin', { action: 'reviewUser', id: ids[nm], pass: true });
    ok(pr.ok, nm + ' 审核通过');
    const who = await call(oid, { action: 'me' });
    ok(who.ok && who.data && who.data.user && who.data.user.role === role && who.data.user.status === 'active', nm + ' 通过后立刻是「' + role + '」且已启用，不用重新登录：' + JSON.stringify(who.data && who.data.user && { role: who.data.user.role, status: who.data.user.status }));
  }
  // 客户能调自己那套，闻喜库能调提货任务
  r = await call('o-n5', { action: 'myPlans' });
  ok(r.ok, '新客户通过后能看自己的计划');
  r = await call('o-n6', { action: 'qWenxiTasks' });
  ok(r.ok, '新闻喜库通过后能看提货任务');
  r = await call('o-n1', { action: 'qStock' });
  ok(r.ok, '新库管通过后能看库存');

  // ④ AI 额度按岗位下发
  for (const [oid, nm, role] of [['o-n4', '新领导', 'boss'], ['o-n2', '新业务', 'sales'], ['o-n5', '新客户', 'guest']]) {
    as(oid);
    const c = await ai.main({ action: 'aiConfig' });
    const want = { boss: { calls: 500, tokens: 1500000 }, sales: { calls: 50, tokens: 150000 }, guest: { calls: 3, tokens: 5000 } }[role];   // 问966（2026-11-11 审核裁）：领导档 500 次·150 万、库管／业务经理／物采 50 次·15 万；客户 3 次·5000（calls 与 tokens 都等值）
    ok(c.ok && c.data.myLimit && c.data.myLimit.calls === want.calls && c.data.myLimit.tokens === want.tokens, nm + ' 的 AI 额度是每天 ' + want.calls + ' 次·' + want.tokens + ' token：' + JSON.stringify(c.data.myLimit));
  }
  as('o-n6');
  const w = await ai.main({ action: 'aiConfig' });
  ok(!w.ok, '新闻喜库没有 AI 入口：' + w.msg);

  // ⑤ 驳回的人：看得到结果、能重新申请、不被永久锁死
  seed();
  const j2 = await joinAs('o-bad', '填错的', 'keeper', '13700000099');
  ok(j2.r.ok, '填错岗位的人先提交');
  const bid = S.users.find(u => u.status === 'pending')._id;
  // 2026-09-18 规格③C：驳回必须写原因——不写原因，申请人只看到「未通过」，重申也不知道改什么
  r = await call('o-admin', { action: 'reviewUser', id: bid, pass: false });
  ok(!r.ok && /原因/.test(r.msg || ''), '不写原因不让驳：' + r.msg);
  r = await call('o-admin', { action: 'reviewUser', id: bid, pass: false, note: '岗位选错了，你应该选业务经理' });
  ok(r.ok, '写了原因才驳得掉');
  const bad2 = S.users.find(u => u._id === bid);
  ok(bad2 && bad2.rejectNote === '岗位选错了，你应该选业务经理', '驳回原因存下来了，申请人能看到');
  ok(bad2 && (bad2.reviewHistory || []).length === 1, '审核历史留了一条（重申第三次时要能看到每一次为什么被驳）');
  r = await call('o-bad', { action: 'me' });
  ok(r.ok && r.data && r.data.user && r.data.user.status === 'rejected', '被驳回的人进来看到的是「已驳回」，不是一片空白：' + JSON.stringify(r.data && r.data.user && r.data.user.status));
  // 重新申请：改成正确岗位再提交一次
  PHONE_MAP['c-o-bad2'] = '13700000099';
  const bp2 = await call('o-bad', { action: 'bindPhone', code: 'c-o-bad2' });
  const rg2 = await call('o-bad', { action: 'register', name: '填错的', role: 'sales', orgUnit: '贸易分公司', phone: '13700000099', phoneSig: bp2.ok ? bp2.data.phoneSig : '' });
  ok(rg2.ok, '被驳回之后可以改岗位重新申请（不是填错一次就永远进不来）：' + (rg2.msg || '已重新提交'));
  ok(S.users.find(u => u._openid === 'o-bad').status === 'pending', '重新申请后回到待审');

  // ⑥ 手机号这条路：新注册走的是微信一键验证，没验过的号注册不进来
  seed();
  r = await call('o-nosig', { action: 'register', name: '没验号的', role: 'sales', phone: '13700000088' });
  ok(!r.ok, '不走微信验证、直接报个号 → 注册不进来：' + r.msg);
  // 别人验过的号也不能拿来用
  PHONE_MAP['c-x'] = '13700000077';
  const bpx = await call('o-x1', { action: 'bindPhone', code: 'c-x' });
  r = await call('o-x2', { action: 'register', name: '冒用的', role: 'sales', phone: '13700000077', phoneSig: bpx.ok ? bpx.data.phoneSig : '' });
  ok(!r.ok, '拿别人验出来的凭据注册 → 拒：' + r.msg);

  // ⑦ 审核入口本身：运维知道有人在等
  seed();
  await joinAs('o-w1', '等着的一号', 'sales', '13700000011');
  await joinAs('o-w2', '等着的二号', 'keeper', '13700000012');
  r = await call('o-admin', { action: 'qTodo' });
  const todoTxt = JSON.stringify(r.data || {});
  ok(r.ok && /注册|人员/.test(todoTxt), '运维的待办里有「有人注册等我通过」这类提醒，不会把人晾在门外');

  console.log(bad === 0 ? '\n✅ d88 全部通过' : ('\n❌ d88 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
