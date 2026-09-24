// ============ 演练四十五 · 运维重置登录密码 ============
// 2026-09-03 用户提的缺口：系统原来**没有任何改密码/找回密码的入口**，
// 四个人里谁忘了密码，都只能让运维进云开发控制台手改 pwdHash/pwdSalt。
// 那是应急手段，不该是常态——尤其换主体之后每个人都要用原账号原密码认领一次，
// 忘密码这件事一定会发生。
//
// 密码比岗位更敏感，所以这道卡口比 setUserRole 更严，六件事：
//   ① 只有运维能重置：领导、库管、业务经理一律拒
//   ② 重置不了运维（含别的 admin）—— 跟「改角色不改 admin」同口径
//   ③ 重置不了自己 —— 能点这个按钮就说明已经登进去了，不需要重置
//   ④ 新密码少于 6 位拒掉
//   ⑤ 重置之后：旧密码认领失败、新密码认领成功，且换了一副新盐
//   ⑥ **留痕里绝不出现密码明文**（oplog 只记谁给谁重置的）
const crypto = require('crypto');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const hash = (pwd, salt) => crypto.createHash('sha256').update(salt + ':' + pwd).digest('hex');

const OLD_SALT = 'aaaaaaaaaaaaaaaa';
function seed() {
  S.users = [
    { _id: 'u-admin', _openid: 'o-a', name: '马芸超', role: 'admin', status: 'active',
      account: 'myc5240552', pwdSalt: OLD_SALT, pwdHash: hash('adminpwd', OLD_SALT) },
    { _id: 'u-boss', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active',
      account: '13850000009', pwdSalt: OLD_SALT, pwdHash: hash('bosspwd', OLD_SALT) },
    // 库管这条故意留成「还没认领」的样子：重置完要用它验新密码认不认得上
    { _id: 'u-keep', name: '姚旭升', role: 'keeper', status: 'active',
      account: '13850000006', pwdSalt: OLD_SALT, pwdHash: hash('oldpwd123', OLD_SALT) }
  ];
  S.oplogs = [];
}
const call = async (openid, ev) => { as(openid); return await api.main(ev); };

(async function () {
  console.log('\n======== ① 只有运维能重置 ========');
  seed();
  let r = await call('o-b', { action: 'resetPwd', id: 'u-keep', pwd: 'newpwd123' });
  ok(r.ok === false, '领导被拒：' + r.msg);
  ok(/运维/.test(r.msg || ''), '话说清楚是谁才能做');

  console.log('\n======== ② 重置不了运维 ========');
  seed();
  r = await call('o-a', { action: 'resetPwd', id: 'u-admin', pwd: 'newpwd123' });
  ok(r.ok === false, '连自己这个 admin 也拒：' + r.msg);
  S.users.push({ _id: 'u-admin2', _openid: 'o-a2', name: '另一个运维', role: 'admin',
    status: 'active', account: 'other', pwdSalt: OLD_SALT, pwdHash: hash('x', OLD_SALT) });
  r = await call('o-a', { action: 'resetPwd', id: 'u-admin2', pwd: 'newpwd123' });
  ok(r.ok === false, '别的 admin 也拒：' + r.msg);

  console.log('\n======== ③ 重置不了自己 ========');
  seed();
  r = await call('o-a', { action: 'resetPwd', id: 'u-admin', pwd: 'newpwd123' });
  ok(r.ok === false && /自己|运维/.test(r.msg || ''), '拒：' + r.msg);

  console.log('\n======== ④ 新密码太短 ========');
  seed();
  r = await call('o-a', { action: 'resetPwd', id: 'u-keep', pwd: '12345' });
  ok(r.ok === false && /6 位/.test(r.msg || ''), '5 位被拒：' + r.msg);
  ok(S.users[2].pwdHash === hash('oldpwd123', OLD_SALT), '被拒时一个字段都没动');

  console.log('\n======== ⑤ 重置成功：旧密码失效、新密码能认领 ========');
  seed();
  r = await call('o-a', { action: 'resetPwd', id: 'u-keep', pwd: 'newpwd123' });
  ok(r.ok === true, '运维重置成功');
  const u = S.users.filter(x => x._id === 'u-keep')[0];
  ok(u.pwdSalt !== OLD_SALT, '换了一副新盐（旧盐配旧口令那对哈希彻底作废）');
  ok(u.pwdHash === hash('newpwd123', u.pwdSalt), '哈希是按新盐 + 新口令算的');
  ok(!!u.pwdResetBy && !!u.pwdResetAt, '记下了谁、什么时候重置的');

  // 用旧密码认领 —— 应该失败
  r = await call('o-new', { action: 'register', account: '13850000006', pwd: 'oldpwd123',
    name: '姚旭升', role: 'keeper' });
  ok(!(r.ok && r.data && r.data.claimed), '旧密码认领不了');
  // 用新密码认领 —— 应该成功，且岗位状态原样
  r = await call('o-new', { action: 'register', account: '13850000006', pwd: 'newpwd123',
    name: '姚旭升', role: 'keeper' });
  // 2026-09-18 起账号+密码认领整条下线：老账号只能靠微信手机号验证接回（见 d72）
  ok(!(r.ok && r.data && r.data.claimed), '新密码也认领不了（认领通道已下线）');
  const u2 = S.users.filter(x => x._id === 'u-keep')[0];
  ok(!u2.uid && u2.role === 'keeper' && u2.status === 'active', '老记录没被绑走，岗位和启用状态没被动过');

  console.log('\n======== ⑥ 留痕里没有密码明文 ========');
  const logs = JSON.stringify(S.oplogs || []);
  ok(logs.indexOf('newpwd123') < 0, 'oplog 里搜不到新密码');
  ok(logs.indexOf('oldpwd123') < 0, 'oplog 里搜不到旧密码');
  ok(/重置登录密码/.test(logs), '但确实留了一条「重置登录密码」');

  console.log(bad ? '\nd45 不通过：' + bad + ' 项' : '\nd45 通过');
  process.exit(bad ? 1 : 0);
})();
