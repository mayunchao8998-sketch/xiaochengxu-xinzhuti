// -*- coding: utf-8 -*-
// d4600 · 问353 前端：代办逻辑（utils/proxy.js 分组／搜索／进入／退出）＋ api.js 带 asUid
//   正常：默认按岗位分组、可切按单位、搜索时分组随结果收缩、搜无结果为空；进入代办记人并切视角、请求带 asUid；
//   反证②：退出代办后本机身份回到运维本人（角色 admin、预览标记清、asUid 不再带）
//   --bug：把被测源码弄坏（退出不还身份／搜索不收缩），断言必须变红（脚本以非 0 退出）
const fs = require('fs'), path = require('path'), vm = require('vm');
const MP = path.join(__dirname, '..', 'miniprogram');
const BUG = process.argv.includes('--bug');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const store = {}, jumps = [];
global.wx = {
  getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: k => { delete store[k]; },
  reLaunch: o => jumps.push(o.url), navigateTo: () => {}, switchTab: () => {}, showToast: () => {}, showModal: () => {},
  cloud: { callFunction: o => { global.__last = o; return Promise.resolve({ result: { ok: true, data: [] } }); } },
  getRandomValues: undefined
};
let src = fs.readFileSync(path.join(MP, 'utils/proxy.js'), 'utf8');
if (BUG) src = src.replace("switchView_('admin', false);", "/* bug：退出不还身份 */").replace("list = (rows || []).filter(r => hit(r, q))", "list = (rows || [])");
const m = { exports: {} };
vm.runInNewContext(src, { module: m, exports: m.exports, require: p => require(path.join(MP, 'utils', p)), wx: global.wx, String, Array, Object }, { filename: 'proxy.js' });
const P = m.exports;
const RN = { boss: '领导', keeper: '库管', purchase: '物采', sales: '业务经理', guest: '客户', wenxi: '闻喜库', admin: '运维' };
const users = [
  { _id: 'u1', name: '张建国', role: 'boss', orgUnit: '物资贸易总部', status: 'active' },
  { _id: 'u2', name: '周立军', role: 'keeper', orgUnit: '物资贸易总部', status: 'active' },
  { _id: 'u3', name: '王海涛', role: 'keeper', orgUnit: '集采分公司', status: 'active' },
  { _id: 'u4', name: '周文斌', role: 'purchase', orgUnit: '集采分公司', status: 'active' },
  { _id: 'u5', name: '吴俊杰', role: 'sales', orgUnit: '建投物贸', status: 'active' },
  { _id: 'u6', name: '某客户', role: 'guest', company: '太原某公司', status: 'active' },
  { _id: 'u7', name: '林海', role: 'admin', orgUnit: '山晋国贸', status: 'active' },
  { _id: 'u8', name: '已停用', role: 'keeper', orgUnit: '集采分公司', status: 'disabled' }
];
const rows = P.toRows(users, RN);
ok(rows.length === 5 && !rows.some(r => r.role === 'admin') && !rows.some(r => r.name === '已停用') && !rows.some(r => r.role === 'guest'), '名单：运维自己、停用账号、客户（问418）不出，其余 5 人');
const g1 = P.group(rows, 'role', '');
ok(g1.map(g => g.title).join('/') === '领导/库管/物采/业务经理', '按岗位分组顺序：领导、库管、物采、业务经理（问418：没有客户组）');
ok(P.group(rows, 'unit', '')[0].title === '物资贸易总部' && P.group(rows, 'unit', '').length === 3 && !P.group(rows, 'unit', '').some(g => g.title === '太原某公司'), '按单位分组：本部在前；客户公司不成组（问418）');
const g3 = P.group(rows, 'role', '周');
ok(g3.length === 2 && g3.every(g => g.items.every(i => i.name.indexOf('周') >= 0)) && g3[0].items[0].nameP.some(s => s.h), '搜索「周」：分组随结果收缩，命中字高亮');
ok(P.group(rows, 'role', '不存在的人').length === 0, '搜无此人：分组为空（页面只出「没有找到」一行）');
// 进入／退出代办
const R = require(path.join(MP, 'utils/role.js'));
R.setRole('admin'); R.setPreview(false);
ok(P.enter(rows[3]) === true && P.asUid() === rows[3].uid && R.getRole() === rows[3].role && R.isPreview() === true, '进入代办：记下被代办人，本机视角切成对方岗位，预览标记置位');
ok(jumps.length === 1, '进入代办：重启到对方首页签（reLaunch 一次）');
const api = fs.readFileSync(path.join(MP, 'utils/api.js'), 'utf8');
ok(/fn === 'api' && body\.asUid === undefined/.test(api) && /require\('\.\/proxy\.js'\)\.asUid\(\)/.test(api), 'api.js：代办中每个 api 请求带 asUid');
P.leave();
ok(P.asUid() === '' && P.get() === null, '反证：退出代办后记录清空、请求不再带 asUid');
ok(R.getRole() === 'admin' && R.isPreview() === false, '反证：退出代办后身份回到运维本人（角色 admin、预览标记清）');
console.log(bad ? '\n❌ d4600 ' + bad + ' 项不对' : '\n✅ d4600 全部通过（' + n + ' 项）');
process.exit(bad ? 1 : 0);
