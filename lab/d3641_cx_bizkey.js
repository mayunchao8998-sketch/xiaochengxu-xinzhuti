// -*- coding: utf-8 -*-
// d3641 · 2026-10-24 CX-13 / CX-15 提交登记表补登：绑定外部账号、规则草稿
// ① 两个动作已在 BIZ、业务键字段对；出库单上传、saveMillStock 不在 BIZ（闻喜库冻结名单，CX-15 审核裁）
// ② 冷启动（模块重载、手机存储留着）后：同内容结果未明复用旧编号；同一件事改了内容先提示、选「重新提交」换新编号；别的单 / 别的人 / 别的规则不被拦
// 反证：MUT=名 撤掉改动，对应断言必须变红。
const L = require('./lib_d313x');
const vm = require('vm');
const M = {
  b1: ['miniprogram/utils/submitFlow.js', "  bindExtUser: ['userId'],\n", "\n"],
  b2: ['miniprogram/utils/submitFlow.js', "  bindExtUser: ['userId'],\n", "  uploadWarehouseBill: OBJ, bindExtUser: ['userId'],\n"],
  b3: ['miniprogram/utils/submitFlow.js', "submitRuleDraft: ['key']", "submitRuleDraft: '*'"],
  b5: ['miniprogram/utils/submitFlow.js', "bindExtUser: ['userId'],", "bindExtUser: '*',"],
  b6: ['miniprogram/utils/submitFlow.js', "  submitRuleDraft: ['key']\n", "  submitRuleDraft: ['key'], saveMillStock: '*'\n"]
};
L.mutate(M);
const ok = L.ok, S = L.src;
const SRC = S('miniprogram/utils/submitFlow.js');
const store = {}, me = { openid: 'FAKE_o1', role: 'sales', orgUnit: 'FAKE_单位' };
let serial = 0, phase = 'unknown'; const sent = [], modals = []; let answer = false;
function boot() {   // 冷启动：重载 submitFlow，手机存储（store）留着
  const api = { newReqId: () => 'FAKE_REQ_' + (++serial),
    submit: async (action, data) => { sent.push({ action, data }); return phase === 'unknown' ? { unknown: true, reqId: data.reqId } : { ok: true, data: { no: 'FAKE_NO' } }; },
    modal: o => { modals.push(o); if (o.success) setTimeout(() => o.success({ confirm: answer, cancel: !answer }), 0); } };
  const mods = { './api.js': api, './user.js': { peekMe: () => me }, './draft.js': { ownerOf: m => m && m.openid } };
  const box = { module: { exports: {} }, require: n => mods[n], Date, Promise, Error, JSON, Object, Array, String, Number, Math, parseInt, parseFloat, isNaN, setTimeout,
    wx: { getStorageSync: k => (Object.prototype.hasOwnProperty.call(store, k) ? JSON.parse(store[k]) : ''), setStorageSync: (k, v) => { store[k] = JSON.stringify(v); },
      removeStorageSync: k => { delete store[k]; }, getStorageInfoSync: () => ({ keys: Object.keys(store) }), hideLoading() {} } };
  vm.runInNewContext(SRC, box, { filename: 'submitFlow.js' });
  return box.module.exports;
}
const sentOf = a => sent.filter(x => x.action === a);
const CASES = [
  { a: 'bindExtUser', key: "['userId']", fields: ['userId'],
    b1: { userId: 'FAKE_U1', consignorId: 'FAKE_C1' }, b1x: { userId: 'FAKE_U1', consignorId: 'FAKE_C2' },
    other: [{ userId: 'FAKE_U2', consignorId: 'FAKE_C1' }], otherWhy: '另一个人' },
  { a: 'submitRuleDraft', key: "['key']", fields: ['key'],
    b1: { key: 'FAKE_rule1', vals: { x: 1 }, caliber: 'c', audience: 'a' }, b1x: { key: 'FAKE_rule1', vals: { x: 2 }, caliber: 'c', audience: 'a' },
    other: [{ key: 'FAKE_rule2', vals: { x: 1 }, caliber: 'c', audience: 'a' }], otherWhy: '另一条规则' }
];
(async () => {
  console.log('== ① 登记表 ==');
  const BIZ = boot().BIZ;
  CASES.forEach((c, i) => {
    const v = BIZ[c.a];
    ok(Array.isArray(v) && v.join() === c.fields.join(), (i + 1) + ' ' + c.a + ' 已在 BIZ，业务键 ' + c.key + '（实 ' + JSON.stringify(v) + '）');
  });
  ok(!Object.prototype.hasOwnProperty.call(BIZ, 'saveMillStock'), '3 saveMillStock 不在 BIZ（闻喜库冻结名单，CX-15 审核裁）');
  ok(!Object.prototype.hasOwnProperty.call(BIZ, 'uploadWarehouseBill') && !/uploadWarehouseBill/.test(SRC), '4 出库单上传不在 BIZ、submitFlow.js 不出现该动作名（闻喜库冻结名单，CX-15 审核裁）');
  ok(/出库单上传、saveMillStock 不登：在冻结名单内（见 d869 头注释）/.test(SRC), '5 BIZ 旁有「出库单上传、saveMillStock 不登」注释');
  const iv = S('miniprogram/pages/remindcfg/interview.js');
  ok(/submitFlow\('submitRuleDraft', \{ key: d\.key,/.test(iv), '6 调用点 interview.js 实传字段含 key（业务键对得上）');
  console.log('== ② 冷启动 ==');
  let n = 7;
  for (const c of CASES) {
    for (const k of Object.keys(store)) delete store[k];
    sent.length = 0; modals.length = 0; phase = 'unknown'; answer = false;
    let SF = boot(); SF.clearFlow();
    const tryit = async (data) => { let e = null; await SF.submitFlow(c.a, data).catch(x => { e = x; }); return e; };
    const e1 = await tryit(c.b1);
    ok(!!(e1 && e1.unknown), (++n) + ' ' + c.a + ' 首次结果未明');
    const R = sent[0] && sent[0].data.reqId;
    SF = boot();   // 冷启动
    const e2 = await tryit(c.b1);
    ok(!!(e2 && e2.unknown) && sentOf(c.a).length === 2 && sentOf(c.a)[1].data.reqId === R && modals.length === 0, (++n) + ' ' + c.a + ' 冷启动后同内容复用旧编号（' + R + '），不弹提示');
    const cnt = sentOf(c.a).length;
    answer = false; const e3 = await tryit(c.b1x);
    ok(modals.length === 1 && modals[0].title === '上一次还没确认是否提交上' && sentOf(c.a).length === cnt && e3 && e3.unknown && e3.reqId === R, (++n) + ' ' + c.a + ' 冷启动后同一件事改了内容：先提示，「先查上次」不发新的、交回旧编号');
    answer = true; modals.length = 0; await tryit(c.b1x);
    ok(sentOf(c.a).length === cnt + 1 && sentOf(c.a)[cnt].data.reqId !== R, (++n) + ' ' + c.a + ' 「重新提交」：内容变了不复用旧编号');
    for (const o of c.other) {
      for (const k of Object.keys(store)) delete store[k];
      sent.length = 0; modals.length = 0; answer = false; SF = boot(); SF.clearFlow();
      await tryit(c.b1); const R1 = sent[0].data.reqId; SF = boot(); modals.length = 0;
      await tryit(o);
      ok(modals.length === 0 && sentOf(c.a).length === 2 && sentOf(c.a)[1].data.reqId !== R1, (++n) + ' ' + c.a + '：' + c.otherWhy + '不被上一件挡住（不弹提示、换新编号）');
    }
  }
  L.done(__filename, M);
})();
