// -*- coding: utf-8 -*-
// d723 · 底栏红点：换岗／换账号清零 + 迟到回包丢弃（10-04 审核定，三个底栏／隔离隐患之一）
// 页面真本（mkPage 载 custom-tab-bar/index.js）；call 用可手动放行的挂起桩，模拟「发出时是旧岗／旧号、回来时已换」。
// 变异：MUT=1..4 时用 readFileSync 钩子把对应守卫拆掉，本演练必须变红（末尾自己 spawn 四次核）。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const MUTS = {
  1: ["(this._todoRole !== role || this._todoWho !== who)", "(this._todoRole !== role)"],                 // 换账号不清
  2: ["(this._todoRole !== role || this._todoWho !== who)", "(this._todoWho !== who)"],                   // 换岗不清
  3: ["if (getRole() !== role || acctOf() !== who) return;", ""],                                          // qTodo 迟到回包不丢
  4: ["getRole() === role && acctOf() === who && this.setData({ todoJoin", "this.setData({ todoJoin"]      // qCompanyStaff 迟到回包不丢
};
const MUT = process.env.MUT && MUTS[process.env.MUT];
const rd = fs.readFileSync;
if (MUT) fs.readFileSync = function (f) {
  const s = rd.apply(fs, arguments);
  if (!/custom-tab-bar[\\/]index\.js$/.test(String(f))) return s;
  const t = String(s); if (t.indexOf(MUT[0]) < 0) throw new Error('变异钩子找不到原文：' + MUT[0]);
  return t.rg(MUT[0], MUT[1]);
};
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { if (!MUT || !c) console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 20));

function mk() {
  const pend = [];   // 挂起的 call：{ a, res }
  const h = {
    me: { _id: 'u1', _openid: 'o1' },
    call: (a, d) => new Promise((res, rej) => pend.push({ a, res, rej }))
  };
  globalThis.wx._store = { user_role: 'boss' };
  globalThis.getApp = () => ({ globalData: {} });
  globalThis.getCurrentPages = () => [{ route: 'pages/mine/index' }];
  const tb = mkPage('custom-tab-bar/index.js', h);
  const M = tb.methods || {}; Object.keys(M).forEach(k => { tb[k] = M[k].bind(tb); });
  return { tb, h, pend };
}
const role = r => { globalThis.wx._store = { user_role: r }; };
const give = (pend, a, v) => { const i = pend.findIndex(p => p.a === a); const p = pend.splice(i, 1)[0]; p.res(v); };

(async () => {
  // 一、迟到回包：qTodo
  let { tb, h, pend } = mk();
  tb.loadTodo(true); await flush();
  give(pend, 'qTodo', { total: 4, mine: [] }); await flush();
  ok(tb.data.todo === 4, '一 本岗正常回包：角标 4（' + tb.data.todo + '）');
  tb._todoAt = 0; tb.loadTodo(true); await flush();      // 再发一次，回包前换岗
  role('admin');
  give(pend, 'qTodo', { total: 9, mine: [] }); await flush();
  ok(tb.data.todo === 4, '一 发出时 boss、回来时已是 admin：迟到回包丢弃，不写 9（' + tb.data.todo + '）');
  role('boss');
  // 二、迟到回包：换账号（同岗）
  ({ tb, h, pend } = mk());
  tb.loadTodo(true); await flush();
  give(pend, 'qTodo', { total: 4, mine: [] }); await flush();
  tb._todoAt = 0; tb.loadTodo(true); await flush();
  h.me = { _id: 'u2', _openid: 'o2' };
  give(pend, 'qTodo', { total: 7, mine: [] }); await flush();
  ok(tb.data.todo === 4, '二 同岗换账号后迟到回包丢弃，不写 7（' + tb.data.todo + '）');
  // 三、清零：换账号（同岗位）
  ({ tb, h, pend } = mk());
  tb.loadTodo(true); await flush();
  give(pend, 'qTodo', { total: 5, mine: [] }); await flush();
  ok(tb.data.todo === 5, '三 前置：甲号角标 5');
  h.me = { _id: 'u2', _openid: 'o2' }; tb._todoAt = 0; tb.loadTodo(true); await flush();
  ok(tb.data.todo === 0, '三 换成乙号（同为 boss）：新读回来之前旧号的 5 先清零（' + tb.data.todo + '）');
  // 四、清零：换岗位
  ({ tb, h, pend } = mk());
  tb.loadTodo(true); await flush();
  give(pend, 'qTodo', { total: 5, mine: [] }); await flush();
  role('admin'); tb._todoAt = 0; tb.loadTodo(true); await flush();
  ok(tb.data.todo === 0, '四 换岗 boss→admin：旧岗的 5 先清零（' + tb.data.todo + '）');
  // 五、客户：qCompanyStaff 迟到回包
  ({ tb, h, pend } = mk());
  role('guest');
  tb.loadTodo(true); await flush();
  give(pend, 'qCompanyStaff', { isOwner: true, pendingCount: 2 }); await flush();
  ok(tb.data.todoJoin === 2, '五 客户本号正常回包：待批 2');
  tb._coAt = 0; tb.loadTodo(true); await flush();
  h.me = { _id: 'u9', _openid: 'o9' };
  give(pend, 'qCompanyStaff', { isOwner: true, pendingCount: 8 }); await flush();
  ok(tb.data.todoJoin === 2 || tb.data.todoJoin === 0, '五 客户换号后迟到回包丢弃，不写 8（' + tb.data.todoJoin + '）');
  ({ tb, h, pend } = mk());
  role('guest'); tb.loadTodo(true); await flush();
  give(pend, 'qCompanyStaff', { isOwner: true, pendingCount: 2 }); await flush();
  tb._coAt = 0; tb.loadTodo(true); await flush();
  role('boss');
  give(pend, 'qCompanyStaff', { isOwner: true, pendingCount: 8 }); await flush();
  ok(tb.data.todoJoin === 2, '五 客户换成别的岗位后迟到回包丢弃，不写 8（' + tb.data.todoJoin + '）');

  if (MUT) { process.exit(bad ? 1 : 0); }
  // 变异：四处守卫各拆一次，演练必须红
  for (const k of Object.keys(MUTS)) {
    const r = spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { MUT: k }), encoding: 'utf8' });
    ok(r.status !== 0, '变异 ' + k + '（' + MUTS[k][0].slice(0, 40) + ' → 拆掉）：演练变红');
  }
  console.log(bad ? '\n【d723】❌ ' + bad + ' 处不对' : '\n【d723】✅ 全过');
  process.exit(bad ? 1 : 0);
})();
