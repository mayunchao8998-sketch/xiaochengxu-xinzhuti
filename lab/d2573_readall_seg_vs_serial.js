// d2573 · 2026-10-18 问084-A（⑦）：全量读按 _id 首字符分段并行，与串行读逐条对账
//   合成账：订单 3600 条（4 页）、价格 1300 条；_id 含十六进制、各分界字符（0 1 9 a e f g z）、大写、':' '@' '`' '~' '_'、中文、长短不一。
//   钉：①分界覆盖全部字符串且互不重叠（逐首字符穷举）；②直走分段读（不借串行兜底）得到的 _id 集合、顺序、逐条 JSON 与串行读完全相同；
//       ③经 getAllOrders / getAllPricesRaw 出口与「串行读＋同样后处理」逐条相同；④分段确实把一遍读拆成多路（读次数、模拟往返耗时对比，桩上数据）。
//   反证（D2573_MUT 内存替换，逐条撤掉后必须变红）：漏一段、段重叠、分段结果拼回乱序、去掉对账兜底后漏段。
// 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d2573_readall_seg_vs_serial.js
const MUT = process.env.D2573_MUT ? JSON.parse(process.env.D2573_MUT) : [];
const { load, S, stub } = require('./load');
const API = 'cloudfunctions/api/index.js';
const TAIL = { from: '\nfunction emptyUnlessTooMany(', to: '\nmodule.exports.__t = { readAll, readAllSeg, readAllSerial, SEG_BOUNDS, getAllOrders, getAllPricesRaw, sortByField, withShowCode, ORDERS, PRICES };\nfunction emptyUnlessTooMany(' };
const api = load(API, { replace: [TAIL].concat(MUT) });
const T = api.__t;
let bad = 0, n = 0;
const ok = (id, c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
// 确定性随机
let seed = 20261018; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const HEX = '0123456789abcdef';
const hexId = len => { let s = ''; for (let i = 0; i < len; i++) s += HEX[Math.floor(rnd() * 16)]; return s; };
const SPECIAL = ['0', '1', '9', 'a', 'e', 'f', 'g', 'z', 'A', 'F', 'Z', ':', '@', '`', '~', '_', '中', '0000', 'f', 'ffff', 'zzzz', '1', '9a', ':x', '@y'];
(async function () {
  // ① 分界：穷举首字符（码元 0..0x2200 与几个高位字符），每个字符串恰好落在一段
  const B = T.SEG_BOUNDS;
  const inSeg = (s, i) => s >= B[i] && (i + 1 >= B.length || s < B[i + 1]);
  let gap = 0, dup = 0;
  const chars = []; for (let c = 0; c < 0x2200; c++) chars.push(String.fromCharCode(c));
  chars.push('😀', '￿', '中文', '');
  chars.forEach(ch => { [ch, ch + 'x', ch + '￿'].forEach(s => { const hit = B.map((b, i) => inSeg(s, i)).filter(Boolean).length; if (hit === 0) gap++; if (hit > 1) dup++; }); });
  ok('A1', B.length >= 16 && B[0] === '' && B.every((b, i) => i === 0 || b > B[i - 1]), '分界 ' + B.length + ' 个、严格递增、首段无下界');
  ok('A2', gap === 0 && dup === 0, '穷举 ' + chars.length * 3 + ' 个字符串：漏段 ' + gap + '、重段 ' + dup);

  // ② 合成账
  const orders = [];
  for (let i = 0; i < 3600; i++) orders.push({ _id: hexId(32), code: 'RK' + i, mode: i % 3 ? 'out' : 'in', date: '2026-' + String(1 + (i % 10)).padStart(2, '0') + '-' + String(1 + (i % 28)).padStart(2, '0'), voided: i % 97 === 0, items: [{ spec: 'Φ20', weight: 1 + (i % 5) }], logs: [{ a: i }], photos: ['p' + i], ticketNo: i % 11 === 0 ? 'SJTH-202610-' + String(i % 999).padStart(3, '0') : '', salesManager: i % 5 === 0 ? '甲' : '', operator: i % 7 === 0 ? '乙' : '' });
  SPECIAL.forEach((s, k) => orders.push({ _id: s + (k > 14 ? '' : hexId(6)), code: 'SP' + k, mode: 'in', date: '2026-10-01', items: [], logs: [], photos: [] }));
  orders.push({ _id: 'a', code: 'EXACT-a', mode: 'in', date: '2026-10-01', items: [] }, { _id: 'f', code: 'EXACT-f', mode: 'in', date: '2026-10-01', items: [] }, { _id: '9', code: 'EXACT-9', mode: 'in', date: '2026-10-01', items: [] });
  const dedup = new Map(); orders.forEach(o => dedup.set(o._id, o));
  const prices = []; for (let i = 0; i < 1300; i++) prices.push({ _id: hexId(24), date: '2026-10-' + String(1 + (i % 28)).padStart(2, '0'), specs: { 'Φ20': 3000 + i }, reqId: 'r' + i });
  ['0', 'g', 'A', '~'].forEach(s => prices.push({ _id: s + hexId(5), date: '2026-10-01', specs: {} }));
  S.orders = Array.from(dedup.values()); S.prices = prices;
  S.users = []; S.counters = [];
  const FIELD = { logs: false, photos: false };

  // ③ 直走分段（不借兜底）与串行
  const ser = (await T.readAllSerial(T.ORDERS, {}, { field: FIELD })).data;
  const segRaw = await T.readAllSeg(T.ORDERS, {}, { field: FIELD, seg: true });
  ok('B1', !!segRaw && segRaw.data.length === ser.length && ser.length >= 3600, '订单：分段读直接得到全量，条数 ' + (segRaw ? segRaw.data.length : 'null（对账不过）') + ' = 串行 ' + ser.length);
  const idsS = ser.map(x => x._id), idsP = segRaw ? segRaw.data.map(x => x._id) : [];
  ok('B2', JSON.stringify(idsS) === JSON.stringify(idsP), '订单：_id 集合与顺序逐条相同');
  ok('B3', segRaw && JSON.stringify(ser) === JSON.stringify(segRaw.data), '订单：逐条 JSON 全等（排除 logs、photos 后）');
  ok('B4', segRaw && segRaw.data.every(x => x.logs === undefined && x.photos === undefined), '订单：字段排除照旧生效');
  const serV = (await T.readAllSerial(T.ORDERS, { voided: sdkNeq() }, { field: FIELD })).data;
  const segV = await T.readAllSeg(T.ORDERS, { voided: sdkNeq() }, { field: FIELD, seg: true });
  ok('B5', !!segV && JSON.stringify(serV) === JSON.stringify(segV.data) && serV.length < ser.length, '订单（带 voided≠true 条件）：分段与串行逐条相同，条数 ' + serV.length);
  const serP = (await T.readAllSerial(T.PRICES, {}, {})).data, segP = await T.readAllSeg(T.PRICES, {}, { seg: true });
  ok('B6', !!segP && JSON.stringify(serP) === JSON.stringify(segP.data) && serP.length === 1304, '价格表：分段与串行逐条相同，条数 ' + serP.length);

  // ④ 出口 getAllOrders / getAllPricesRaw 与「串行读＋同样后处理」
  const goBase = T.sortByField(ser.slice(), 'date', 'asc').map(T.withShowCode);
  const go = await T.getAllOrders({}, 'date', 'asc');
  ok('C1', JSON.stringify(goBase) === JSON.stringify(go), 'getAllOrders：逐条与「串行读＋排序＋显示号」相同（' + go.length + ' 条）');
  const gp = await T.getAllPricesRaw();
  const gpBase = T.sortByField(serP.slice(), 'date', 'desc').map(x => { const y = Object.assign({}, x); delete y.reqId; delete y.lastReqId; delete y.doneReqId; delete y.reqTrail; delete y.doneReqs; return y; });
  ok('C2', JSON.stringify(gpBase) === JSON.stringify(gp), 'getAllPricesRaw：逐条与串行读后处理相同（' + gp.length + ' 条）');
  const viaAll = await T.readAll(T.ORDERS, {}, { field: FIELD, seg: true });
  ok('C3', JSON.stringify(viaAll.data) === JSON.stringify(ser), 'readAll 总入口（seg:true）同串行');

  // ⑤ 读次数与耗时（桩上数据，不是线上实测）：每次读加 80ms 模拟往返
  const Q = Object.getPrototypeOf(stub.database().collection('orders'));
  const g0 = Q.get; let gets = 0; Q.get = async function () { gets++; await new Promise(r => setTimeout(r, 80)); return g0.apply(this, arguments); };
  const nOrd = S.orders.length, pagesNeeded = Math.ceil(nOrd / 1000);
  gets = 0; let t0 = Date.now(); await T.readAllSerial(T.ORDERS, {}, { field: FIELD }); const tS = Date.now() - t0, gS = gets;
  gets = 0; t0 = Date.now(); await T.readAll(T.ORDERS, {}, { field: FIELD, seg: true }); const tP = Date.now() - t0, gP = gets;
  Q.get = g0;
  console.log('    桩上对比（每次读模拟 80ms 往返，订单 ' + nOrd + ' 条）：串行 ' + gS + ' 次读、' + tS + 'ms；分段并行 ' + gP + ' 次读、' + tP + 'ms');
  ok('D1', gS === pagesNeeded && gP >= 16 && tP < tS, '串行 ' + gS + ' 次读 ' + tS + 'ms > 分段 ' + gP + ' 次读 ' + tP + 'ms（读总次数更多，往返串联数从 ' + gS + ' 降到约 ' + Math.ceil(gP / 8) + '）');
  console.log('\n' + (bad ? '❌ d2573 有 ' + bad + ' 条红（共 ' + n + ' 条）' : '✅ d2573 全部通过（' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
  function sdkNeq() { return require('wx-server-sdk').database().command.neq(true); }
})().catch(e => { console.log('❌ 异常 ' + (e && e.stack || e)); process.exit(1); });
