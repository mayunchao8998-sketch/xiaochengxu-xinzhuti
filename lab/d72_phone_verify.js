// 演练七十二 · 2026-09-17：存量账号强制补验手机号（马超：账号唯一性）
// 老账号手机号都是手填的 → 一律要用微信手机号快速验证补一次；没补的除查身份/验证/登录退出外一概不给用。
// 运维不强制（额度用完时还得能进后台）。老库搬来还没接上的账号（张浩宇）靠验证出的手机号接回。
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const exp = load('cloudfunctions/export/index.js');
const st = load('cloudfunctions/settle/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (o, ev) => { as(o); return api.main(ev); };
const PHONE = {};
const origOpen = stub.openapi;
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async a => { if (!PHONE[a.code]) throw new Error('invalid code'); return { phoneInfo: { purePhoneNumber: PHONE[a.code] } }; } };
  return origOpen[ns];
} });
const U = id => S.users.find(u => u._id === id);

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active', phone: '18400000001', phoneVerified: false, orgUnit: '贸易分公司' },
    { _id: 'g', _openid: 'o-g', name: '高超', role: 'guest', status: 'active', phone: '18400000002', phoneVerified: false, company: '山西立昂钢铁有限公司' },
    { _id: 'w', _openid: 'o-w', name: '郭凯利', role: 'wenxi', status: 'active', phone: '18400000003', phoneVerified: false },
    { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active', phone: '18400000004', phoneVerified: false },
    { _id: 'a', uid: 'o-a', name: '马芸超', role: 'admin', status: 'active', phoneVerified: false },
    // 老库搬来、还没在新小程序登过的领导：没有 _openid、没有 uid
    { _id: 'z', oldOpenid: 'old-z', name: '张浩宇', role: 'boss', status: 'active', phone: '13850000014', phoneVerified: false }
  ];
  S.orders = []; S.plans = []; S.requests = []; S.prices = []; S.oplogs = []; S.counters = [];
}

(async () => {
  console.log('\n【d72】存量账号强制补验手机号');
  seed();

  console.log('\n══ ① 没补验的账号：只能查身份，别的全拦 ══');
  for (const [o, probe] of [['o-s', 'qFlow'], ['o-g', 'qGuestStock'], ['o-w', 'qWenxiTasks'], ['o-b', 'qTodo']]) {
    let r = await call(o, { action: 'me' });
    ok(r.ok && r.data.user.phoneVerified === false, o + ' 查身份照常，带着「未核验」');
    r = await call(o, { action: probe, start: '2026-09-01', end: '2026-09-30', page: 0 });
    ok(!r.ok && r.msg === '请先验证手机号', o + ' ' + probe + ' 被拦：' + r.msg);
  }
  as('o-s'); let r = await exp.main({ type: 'flow', start: '2026-09-01', end: '2026-09-30' });
  ok(!r.ok && /验证手机号/.test(r.msg), '导出也拦：' + r.msg);
  as('o-s'); r = await st.main({ action: 'lookupStock' });
  ok(!r.ok, '识别/导入云函数也拦：' + r.msg);

  console.log('\n══ ② 运维不强制 ══');
  r = await call('o-a', { action: 'qTodo' });
  ok(r.ok, '运维没补验也能用');

  console.log('\n══ ③ 补验：用微信验证出来的号为准 ══');
  PHONE.c1 = '18400000009';   // 李杰微信绑的号和原来手填的不一样
  r = await call('o-s', { action: 'bindPhone', code: 'c1' });
  ok(r.ok && r.data.verified, '李杰验证成功');
  ok(U('s').phoneVerified === true && U('s').phone === '18400000009', '号以微信为准，覆盖手填的');
  r = await call('o-s', { action: 'qFlow', start: '2026-09-01', end: '2026-09-30', page: 0 });
  ok(r.ok, '验证后恢复使用');

  console.log('\n══ ④ 一个号只能属于一个账号 ══');
  PHONE.c2 = '18400000009';   // 高超拿李杰的号来验证
  r = await call('o-g', { action: 'bindPhone', code: 'c2' });
  ok(!r.ok && /已被其他账号使用/.test(r.msg), '别人的号验证被拒：' + r.msg);
  ok(U('g').phoneVerified === false, '高超仍未核验');
  PHONE.c3 = '18400000002';
  r = await call('o-g', { action: 'bindPhone', code: 'c3' });
  ok(r.ok && U('g').phoneVerified === true, '高超用自己的号验证通过（自己原来那条不算重复）');
  PHONE.ca = '18400000077';
  r = await call('o-a', { action: 'bindPhone', code: 'ca' });
  ok(r.ok && U('a').phoneVerified === true, '运维（记录只有 uid）验证不会被自己那条算成重复');

  // 2026-09-26 审核 5bq 第 53 条：手机号自助接回（路①）不做——下面三条原是正例，翻成反向：验证后仍拿不到身份、话里说找运维（接回只走运维一次性绑定，d320）
  console.log('\n══ ⑤ 老库搬来的领导：验证手机号不接回，找运维绑定（5bq 翻） ══');
  PHONE.cz = '13850000014';
  r = await call('o-zhy', { action: 'me' });
  ok(r.ok && !r.data.user, '接回前新微信查不到人');
  r = await call('o-zhy', { action: 'bindPhone', code: 'cz' });
  ok(!r.ok && !(r.data && r.data.claimed) && /运维/.test(r.msg || ''), '验证出的号对上老账号 → 不接回，话里说找运维（5bq 翻）：' + (r.msg || '（接回了）'));
  ok(!U('z').uid && !U('z')._openid, '老账号没被动（没记上新身份）（5bq 翻）');
  r = await call('o-zhy', { action: 'qTodo' });
  ok(!r.ok && !/张浩宇|领导/.test(JSON.stringify(r)), '新微信仍用不了、拒绝话不带身份（5bq 翻）：' + (r.msg || '（能用了）'));
  PHONE.cz2 = '13850000014';
  r = await call('o-other', { action: 'bindPhone', code: 'cz2' });
  ok(!r.ok, '别的微信再拿这个号来接，被拒：' + r.msg);
  r = await call('o-other', { action: 'register', name: '张浩宇', role: 'keeper', phone: '13850000014' });
  ok(!r.ok, '也不能拿这个号新注册：' + r.msg);

  console.log('\n══ ⑥ 退出登录的闸口仍然优先 ══');
  await call('o-s', { action: 'logout' });
  r = await call('o-s', { action: 'qFlow', start: '2026-09-01', end: '2026-09-30', page: 0 });
  ok(!r.ok && /已退出登录/.test(r.msg), '退出后照旧拦：' + r.msg);

  console.log('\n══ ⑦ 页面：老账号打开注册页 → 出现验证按钮 → 验证后进系统 ══');
  seed();
  const { mkPage } = require('./mpload');
  let CUR = 'o-s', nav = null;
  wx.cloud.callFunction = async o => { as(CUR); return { result: await api.main(o.data || {}) }; };
  wx.reLaunch = o => { nav = o.url; }; wx.switchTab = o => { nav = o.url; };
  wx.showModal = () => {}; wx.showLoading = () => {}; wx.hideLoading = () => {}; wx.showToast = () => {};
  const realTO = global.setTimeout;
  const pg = mkPage('pages/register/index.js', { call: async () => ({}) });
  pg.onShow(); await new Promise(r => realTO(r, 30));
  ok(pg.data.me && pg.data.needPhone === true, '李杰打开注册页：显示「验证手机号」状态');
  PHONE.p7 = '18400000001';
  pg.onPhone({ detail: { code: 'p7' } }); await new Promise(r => realTO(r, 700));
  ok(U('s').phoneVerified === true, '点验证后服务端记为已核验');
  ok(pg.data.needPhone === false, '页面状态解除');
  ok(nav === '/pages/stock/index', '自动进系统（' + nav + '）');

  CUR = 'o-zz'; nav = null;
  const pg2 = mkPage('pages/register/index.js', { call: async () => ({}) });
  pg2.onShow(); await new Promise(r => realTO(r, 30));
  ok(!pg2.data.me, '张浩宇换了新微信：注册页当新人');
  PHONE.p8 = '13850000014';
  pg2.onPhone({ detail: { code: 'p8' } }); await new Promise(r => realTO(r, 700));
  ok(!U('z').uid && !pg2.data.me, '验证手机号后不认回老账号，页面仍是新人态（5bq 翻）');
  ok(nav === null, '不进系统（5bq 翻）（' + nav + '）');

  console.log(bad === 0 ? '\n✅ d72 全部通过' : ('\n❌ d72 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
