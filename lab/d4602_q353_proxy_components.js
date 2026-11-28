// -*- coding: utf-8 -*-
// d4602 · 问353 前端：两个组件跑起来（桩 Component）
//   选人半屏：打开读 activeUsers、默认按岗位、切单位、搜索收缩、搜无此人 state=none、点人抛 pick 事件（带 uid）
//   常驻条：代办中读到记录、点「退出代办」→ 身份回到运维本人（反证）；没在代办时不出
//   --bug：组件 out() 不调 leave，必须变红
const fs = require('fs'), path = require('path'), vm = require('vm');
const MP = path.join(__dirname, '..', 'miniprogram');
const BUG = process.argv.includes('--bug');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const store = {};
const calls = [];
global.wx = { getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: k => { delete store[k]; },
  reLaunch: () => {}, navigateTo: () => {}, showToast: () => {}, showModal: () => {},
  cloud: { callFunction: o => { calls.push(o.data); return Promise.resolve({ result: { ok: true, data: [
    { _id: 'a', name: '周文斌', role: 'purchase', orgUnit: '集采分公司', status: 'active' },
    { _id: 'b', name: '张建国', role: 'boss', orgUnit: '物资贸易总部', status: 'active' } ] } }); } } };
const api = require(path.join(MP, 'utils/api.js'));
function mount(rel) {
  let def; const src0 = fs.readFileSync(path.join(MP, rel), 'utf8');
  const src = BUG ? src0.replace('proxy.leave();', '/* bug */') : src0;
  vm.runInNewContext(src, { Component: d => { def = d; }, require: p => require(path.join(MP, path.dirname(rel), p)), wx: global.wx, Promise, String, Array }, { filename: rel });
  const inst = { data: JSON.parse(JSON.stringify(def.data)), events: [], setData(o) { Object.assign(this.data, o); }, triggerEvent(n, d) { this.events.push([n, d]); } };
  Object.keys(def.methods).forEach(k => { inst[k] = def.methods[k].bind(inst); });
  return { def, inst };
}
(async () => {
  const S = mount('pages/add-tool/sheets/proxysheet/index.js');
  S.def.observers.show.call(S.inst, true);
  await new Promise(r => setTimeout(r, 20));
  ok(calls.some(c => c.action === 'activeUsers') && S.inst.data.mode === 'role' && S.inst.data.groups.length === 2, '选人半屏：打开读 activeUsers，默认按岗位，2 组');
  S.inst.pickMode({ currentTarget: { dataset: { m: 'unit' } } });
  ok(S.inst.data.mode === 'unit' && S.inst.data.groups[0].title === '物资贸易总部', '切按单位：本部在前');
  S.inst.onInput({ detail: { value: '周' } });
  ok(S.inst.data.groups.length === 1 && S.inst.data.state === 'ok', '搜「周」：分组收缩成 1 组');
  S.inst.onInput({ detail: { value: '没这个人' } });
  ok(S.inst.data.state === 'none' && S.inst.data.groups.length === 0, '搜无此人：state=none');
  S.inst.clear();
  ok(S.inst.data.q === '' && S.inst.data.groups.length === 2, '清除后名单恢复');
  S.inst.pick({ currentTarget: { dataset: { uid: 'a' } } });
  ok(S.inst.events.length === 1 && S.inst.events[0][0] === 'pick' && S.inst.events[0][1].uid === 'a' && S.inst.events[0][1].role === 'purchase', '点人：抛 pick（带 uid、岗位）');
  // 常驻条
  const R = require(path.join(MP, 'utils/role.js')), P = require(path.join(MP, 'utils/proxy.js'));
  const B = mount('components/proxybar/index.js');
  B.inst.refresh();
  ok(B.inst.data.p === null, '没在代办：常驻条不出');
  R.setRole('admin'); R.setPreview(false);
  P.enter(S.inst.events[0][1]);
  B.inst.refresh();
  ok(B.inst.data.p && B.inst.data.p.name === '周文斌' && B.inst.data.p.roleName === '物采', '代办中：常驻条读到「周文斌 物采」');
  B.inst.out();
  ok(B.inst.data.p === null && P.asUid() === '' && R.getRole() === 'admin' && R.isPreview() === false, '反证：点「退出代办」后条消失、asUid 清、身份回到运维本人');
  console.log(bad ? '\n❌ d4602 ' + bad + ' 项不对' : '\n✅ d4602 全部通过（' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})();
