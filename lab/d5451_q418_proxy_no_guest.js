'use strict';
// -*- coding: utf-8 -*-
// d5451 · 问418 替谁办不显示客户（11-01 用户：「替谁办，不显示客户」）
//   ① 前端 utils/proxy.js：名单不含客户、客户组不出；enter(客户) 拒；本机残留的旧客户代办记录 get() 不认、api 不再带 asUid
//   ② 服务端 findProxyTarget：asUid 指向客户一律「无权限或不存在」，拿不到客户数据；指向领导／库管／物采／业务经理照旧放行（对照）
//   反证：把 'guest' 放回 GROUP_ROLES、或去掉服务端客户那一行，必须有断言变红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5451_q418_proxy_no_guest.js
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module');
const C = require('./v15chain');
const { ok, call, seed, finish } = C;
const ROOT = path.join(__dirname, '..');
const PX_FILE = path.join(ROOT, 'miniprogram/utils/proxy.js');
const RN = { boss: '领导', keeper: '库管', purchase: '物采', sales: '业务经理', guest: '客户', wenxi: '闻喜库', admin: '运维' };
const USERS = [
  { _id: 'u1', name: '甲领导', role: 'boss', orgUnit: '贸易分公司', status: 'active' },
  { _id: 'u2', name: '乙库管', role: 'keeper', orgUnit: '物资贸易总部', status: 'active' },
  { _id: 'u3', name: '丙物采', role: 'purchase', orgUnit: '贸易分公司', status: 'active' },
  { _id: 'u4', name: '丁经理', role: 'sales', orgUnit: '贸易分公司', status: 'active' },
  { _id: 'u5', name: '戊客户', role: 'guest', company: '太原某公司', status: 'active' },
  { _id: 'u6', name: '己闻喜', role: 'wenxi', orgUnit: '贸易分公司', status: 'active' },
  { _id: 'u7', name: '庚运维', role: 'admin', status: 'active' }
];
// 载入 proxy.js（可带源码替换做反证），wx 存储用内存桩
function loadProxy(rep) {
  let src = fs.readFileSync(PX_FILE, 'utf8');
  (rep || []).forEach(r => { if (src.indexOf(r[0]) < 0) throw new Error('反证找不到原文：' + r[0]); src = src.split(r[0]).join(r[1]); });
  const store = {};
  globalThis.wx = { getStorageSync: k => (k in store ? store[k] : ''), setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: k => { delete store[k]; } };
  const m = { exports: {} };
  vm.runInThisContext(Module.wrap(src), { filename: PX_FILE }).call(m.exports, m.exports, () => ({}), m, PX_FILE, path.dirname(PX_FILE));
  return { P: m.exports, store };
}
function front(rep) {
  const res = [], t = (c, n) => res.push([!!c, n]);
  const { P, store } = loadProxy(rep);
  const rows = P.toRows(USERS, RN);
  t(rows.length === 4 && !rows.some(r => r.role === 'guest'), '名单只有领导、库管、物采、业务经理 4 人，没有客户');
  t(P.group(rows, 'role', '').map(g => g.title).join('/') === '领导/库管/物采/业务经理', '按岗位分组没有「客户」组');
  t(!P.group(rows, 'unit', '').some(g => g.title === '太原某公司'), '按单位分组没有客户公司');
  t(P.group(rows, 'role', '客户').length === 0 && P.group(rows, 'role', '戊').length === 0, '搜「客户」「戊」：搜无此人');
  t(P.GROUP_ROLES.indexOf('guest') < 0 && P.GROUP_ROLES.indexOf('wenxi') < 0 && P.GROUP_ROLES.indexOf('admin') < 0, 'GROUP_ROLES 不含客户、闻喜库、运维');
  store.proxy_as = { uid: 'u5', name: '戊客户', role: 'guest', unit: '太原某公司' };
  t(P.get() === null && P.asUid() === '', '本机残留的旧客户代办记录不认，请求不再带 asUid');
  return res;
}
(async () => {
  console.log('\n【d5451】问418 替谁办不含客户');
  console.log('\n══ ① 前端名单 ══');
  front().forEach(([c, n]) => ok(c, n));
  // enter 需要 role.js／go.js，单独在真文件上验：客户 enter 直接返回 false（不写本机记录）
  { const { P, store } = loadProxy(); ok(P.enter({ uid: 'u5', name: '戊客户', role: 'guest' }) === false && !store.proxy_as, 'enter(客户) 拒，本机不留记录'); }

  console.log('\n══ ② 服务端：asUid 指向客户一律拒 ══');
  seed(function (X) {
    X.users.push({ _id: 'U_FAKE_G418', _openid: 'FAKE_G418', name: 'FAKE_客户418', role: 'guest', status: 'active', phoneVerified: true, phone: C.fakePhone(), company: 'FAKE_客户公司418', orgUnit: '' });
    X.users.push({ _id: 'U_FAKE_S418', _openid: 'FAKE_S418', name: 'FAKE_经理418', role: 'sales', status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: '贸易分公司' });
    C.ROLE_OF.FAKE_G418 = 'guest'; C.ROLE_OF.FAKE_S418 = 'sales';
  });
  for (const a of ['qCompanyStaff', 'custStockLedger', 'qMyCredit', 'qBoot', 'qTodo', 'activeUsers']) {
    const r = await call('FAKE_admin', { action: a, asUid: 'U_FAKE_G418' });
    ok(!r.ok && r.msg === '无权限或不存在' && !/FAKE_客户公司418/.test(JSON.stringify(r)), '运维代办客户调 ' + a + '：拒（' + (r.msg || 'ok') + '）');
  }
  const rs = await call('FAKE_admin', { action: 'qBoot', asUid: 'U_FAKE_S418' });
  ok(rs.ok, '对照：运维代办业务经理调 qBoot 照旧放行');
  const cloud = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');
  const fm = /async function findProxyTarget\(uid\) \{[\s\S]*?\n\}\n/.exec(cloud);
  ok(!!fm && /u\.role === 'guest'\) return null/.test(fm[0]), '服务端 findProxyTarget 不认客户当被代办人');

  console.log('\n══ ③ 反证 ══');
  const m1 = front([["const GROUP_ROLES = ['boss', 'keeper', 'purchase', 'sales'];", "const GROUP_ROLES = ['boss', 'keeper', 'purchase', 'sales', 'guest'];"]]);
  ok(m1.some(([c]) => !c), '反证：GROUP_ROLES 放回客户 → 前端断言变红（红 ' + m1.filter(([c]) => !c).length + ' 条）');
  const m2 = front([[" && GROUP_ROLES.indexOf(v.role) >= 0 ? v : null", " ? v : null"]]);
  ok(m2.some(([c]) => !c), '反证：get() 去掉岗位核对 → 残留客户代办断言变红');
  const fm2 = fm ? fm[0].replace("    if (u.role === 'guest') return null;", '') : '';
  ok(!/u\.role === 'guest'\) return null/.test(fm2), '反证：去掉服务端客户那一行 → 静态断言变红');
  finish('d5451');
})();
