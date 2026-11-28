// d2574 · 2026-10-18 问084-A（⑦）：分段读的失败关闭——语义一条不弱
//   钉：①任一段读失败整次失败（标 readDown），不返回半份；②读满 pages 页仍有余照实抛 tooMany＋readDown（单段超限、各段合计超限两种）；恰好等于上限不抛；
//       ③非字符串 _id 整次失败（按真库的类型分开比较、与宽松比较两种桩都验），不静默漏；④并行度不超过 8；⑤库的原生错误标 readDown；
//       ⑥getAllOrders 出口同样失败关闭（不回部分）。
//   反证（D2574_MUT 内存替换，逐条撤掉后必须变红）：吞段错、去掉合计上限、去掉对账兜底（非字符串 _id 静默丢）、并行度放开。
// 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d2574_readall_seg_failclosed.js
const MUT = process.env.D2574_MUT ? JSON.parse(process.env.D2574_MUT) : [];
const { load, S, stub } = require('./load');
const API = 'cloudfunctions/api/index.js';
const TAIL = { from: '\nfunction emptyUnlessTooMany(', to: '\nmodule.exports.__t = { readAll, readAllSeg, SEG_CONC, getAllOrders, ORDERS };\nfunction emptyUnlessTooMany(' };
const api = load(API, { replace: [TAIL].concat(MUT) });
const T = api.__t;
let bad = 0, n = 0;
const ok = (id, c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const caught = async f => { try { return { v: await f() }; } catch (e) { return { e: e }; } };
const HEX = '0123456789abcdef';
const mk = (len, k) => { let s = ''; for (let i = 0; i < 12; i++) s += HEX[(k * 7 + i * 3 + (k >> 4)) % 16]; return HEX[k % 16] + s + String(k); };
const fill = (cnt, tag) => { const a = []; for (let i = 0; i < cnt; i++) a.push({ _id: mk(0, i) + (tag || ''), v: i }); return a; };
const Q = Object.getPrototypeOf(stub.database().collection('orders'));
(async function () {
  // ① 任一段失败整次失败
  S.orders = fill(900); S.users = [];
  for (const skip of [0, 3, 7, 15]) {
    S.__throwNth = { col: 'orders', skip: skip };
    const r = await caught(() => T.readAll(T.ORDERS, {}, { seg: true }));
    S.__throwNth = null;
    ok('A' + skip, !!(r.e && r.e.readDown) && !r.v, '第 ' + (skip + 1) + ' 次读失败 → 整次失败并标 readDown（' + (r.e ? r.e.message : '没抛，回了 ' + ((r.v && r.v.data) || []).length + ' 条') + '）');
  }
  const okr = await caught(() => T.readAll(T.ORDERS, {}, { seg: true }));
  ok('A9', !okr.e && okr.v.data.length === 900, '不注入失败时照常读全 900 条');
  S.__throwOn = { orders: 'database request timeout (stub)' };
  const all = await caught(() => T.getAllOrders({}, 'date', 'asc'));
  S.__throwOn = null;
  ok('A10', !!(all.e && all.e.readDown), 'getAllOrders：库整体读不了 → 失败并标 readDown，不回空、不回半份');

  // ② 上限：pages=2、size=100 → 上限 200 条
  const cap = { pages: 2, size: 100, seg: true };
  S.orders = fill(200, ''); // 字符打散在各段，合计恰好等于上限
  const e0 = await caught(() => T.readAll(T.ORDERS, {}, cap));
  ok('B1', !e0.e && e0.v.data.length === 200, '各段合计恰好等于上限 200 → 不抛，读全');
  S.orders = fill(201, '');
  const e1 = await caught(() => T.readAll(T.ORDERS, {}, cap));
  ok('B2', !!(e1.e && e1.e.tooMany && e1.e.readDown), '各段合计 201 条超限 → 抛 tooMany＋readDown（' + (e1.e ? e1.e.message : '没抛，回了 ' + ((e1.v && e1.v.data) || []).length + ' 条') + '）');
  const one = []; for (let i = 0; i < 201; i++) one.push({ _id: 'a' + String(i).padStart(4, '0') });   // 全落在 'a' 一段
  S.orders = one;
  const e2 = await caught(() => T.readAll(T.ORDERS, {}, cap));
  ok('B3', !!(e2.e && e2.e.tooMany && e2.e.readDown), '单段 201 条超限 → 抛 tooMany＋readDown');
  S.orders = one.slice(0, 200);
  const e3 = await caught(() => T.readAll(T.ORDERS, {}, cap));
  ok('B4', !e3.e && e3.v.data.length === 200, '单段恰好 200（读满 2 页、探下一条为空）→ 不抛');

  // ③ 非字符串 _id：真库按类型分开比较（__typedCmp）与宽松比较两种
  for (const typed of [true, false]) {
    S.__typedCmp = typed;
    S.orders = fill(50).concat([{ _id: 7, v: 'num' }]);
    const r = await caught(() => T.readAll(T.ORDERS, {}, { seg: true }));
    ok('C' + (typed ? 1 : 2), !!(r.e && r.e.tooMany && r.e.readDown), '混入数字 _id（' + (typed ? '真库按类型比' : '宽松比') + '）→ 整次失败，不静默丢（' + (r.e ? r.e.message : '没抛，回了 ' + ((r.v && r.v.data) || []).length + ' 条') + '）');
    S.__typedCmp = false;
  }
  S.orders = fill(50);
  const okS = await caught(() => T.readAll(T.ORDERS, {}, { seg: true }));
  ok('C3', !okS.e && okS.v.data.length === 50, '全是字符串 _id 照常读全');

  // ④ 并行度
  S.orders = fill(800);
  const g0 = Q.get; let cur = 0, mx = 0;
  Q.get = async function () { cur++; mx = Math.max(mx, cur); await new Promise(r => setTimeout(r, 15)); try { return await g0.apply(this, arguments); } finally { cur--; } };
  await T.readAll(T.ORDERS, {}, { seg: true });
  Q.get = g0;
  ok('D1', T.SEG_CONC === 8 && mx > 1 && mx <= 8, '同时在飞的读最多 ' + mx + ' 路（上限 8，且确实并行）');
  console.log('\n' + (bad ? '❌ d2574 有 ' + bad + ' 条红（共 ' + n + ' 条）' : '✅ d2574 全部通过（' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常 ' + (e && e.stack || e)); process.exit(1); });
