// -*- coding: utf-8 -*-
// d7100 · 问1004 甲1：集采、本部的改单／作废申请，会签名单（requests.signers）和推送收件人（notices.to）不得含无权领导
//   应得：集采申请 → 只到集采领导、公司领导单位领导（bookCanOf）、运维；本部同理。贸易分公司领导（无 bookAll）、空单位老领导不得在名单里、不得收到通知。
//   现红＝坐实缺陷：api/index.js:1561 bossSigners 的 top=isFullUnit 把贸易领导、空单位老领导当「全公司会签人」；通知照名单发（notify）。
//   杨晓锋档（bookAll）是否进集采申请名单待审核裁定（判据「集采计划不到他那里」只明说了计划），单列一行不计入硬断言。
//   反证：D7100_MUT=1 把 bossSigners 的 top 补成 bookCanOf 才算 → 应转绿（证明断言抓得到、修法方向对）
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.D7100_MUT || 0);
const FA = path.join(ROOT, 'cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
if (MUT === 1) {
  const m = BAK.match(/const top = all\.filter\([^\n]*isFullUnit[^\n]*\);/);
  if (!m) { console.log('锚点没找到'); process.exit(2); }
  fs.writeFileSync(FA, BAK.replace(m[0], 'const top = all.filter(u => bookCanOf(u) && u.bookAll !== true);'));
}
const Q = require('./q452_fixture');
const { L, S, H, J, NAME, ok, finish, call } = Q;
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const api = L.load('cloudfunctions/api/index.js', {});
(async () => {
  console.log('\n【d7100】问1004 集采、本部申请的会签名单与推送收件人' + (MUT ? '（反证 M' + MUT + '）' : ''));
  for (const [bk, sales, oid, own] of [[J, 'o-sj', 'oZZJ', 'o-bj'], [H, 'o-sh', 'oZZH', 'o-bh']]) {
    Q.reset();
    S.users.push(U('eb', 'boss', { orgUnit: '' }), U('yx', 'boss', { orgUnit: '贸易分公司', bookAll: true }), U('bt', 'boss', { orgUnit: '公司领导' }));
    const r = await call(api, sales, { action: 'applyRequest', orderId: oid, type: 'void', reason: '演练作废' });
    ok(r && r.ok === true, NAME[bk] + ' 业务经理提作废申请成功（夹具通）');
    const req = (S.requests || [])[0] || {}; const sg = (req.signers || []).map(x => x.openid);
    const to = (S.notices || []).map(n => n.to);
    ok(sg.indexOf(own) >= 0 && to.indexOf(own) >= 0, NAME[bk] + ' 本单位领导在名单里、收到通知（非全空）');
    ok(sg.indexOf('o-bt') >= 0 && to.indexOf('o-bt') >= 0, NAME[bk] + ' 公司领导单位领导在名单里、收到通知（bookCanOf）');
    ok(sg.indexOf('o-bb') < 0, NAME[bk] + ' 申请会签名单不含贸易分公司领导（无 bookAll）');
    ok(to.indexOf('o-bb') < 0, NAME[bk] + ' 申请通知不发贸易分公司领导（无 bookAll）');
    ok(sg.indexOf('o-eb') < 0, NAME[bk] + ' 申请会签名单不含空单位老领导');
    ok(to.indexOf('o-eb') < 0, NAME[bk] + ' 申请通知不发空单位老领导');
    console.log('  （待裁定，不计）杨晓锋档在名单里：' + (sg.indexOf('o-yx') >= 0) + '；收到通知：' + (to.indexOf('o-yx') >= 0));
  }
  finish('d7100');
})();
