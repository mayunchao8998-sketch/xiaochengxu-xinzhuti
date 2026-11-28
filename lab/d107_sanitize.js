// d107 · 写库前净化 stripUndef 穿透断言（2026-09-19，aa审核 盯的最高风险块）
// sanitize 坐在所有写库路径上，命令/serverDate/Date/嵌套/null 被改坏是**静默**的（不报错、只写错数据）。
// 这里逐个断言：该丢的丢（undefined）、该留的原样留（null/0/''/Date/命令/serverDate），结构不错位。
const { load, S } = require('./load');
const api = load('cloudfunctions/api/index.js');
const strip = api._stripUndef;
const sdk = require('wx-server-sdk');
const _ = sdk.database().command;
const rawdb = sdk.database();
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

(async () => {
  console.log('【d107】stripUndef 穿透断言');

  console.log('\n① 对象：只丢 undefined 键，null/0/""/false 一律留');
  ok(eq(strip({ a: 1, b: undefined, c: null, d: 0, e: '', f: false }), { a: 1, c: null, d: 0, e: '', f: false }),
     '{b:undefined} 被删，null/0/""/false 都在');
  ok(eq(strip({ x: { y: undefined, z: 2 } }), { x: { z: 2 } }), '嵌套对象里的 undefined 也删');

  console.log('\n② 数组：undefined→null（不删元素、不改长度）');
  ok(eq(strip([1, undefined, 3]), [1, null, 3]), '[1,undefined,3] → [1,null,3]');
  ok(eq(strip({ arr: [undefined, { k: undefined, m: 5 }] }), { arr: [null, { m: 5 }] }),
     '嵌套数组里的 undefined→null，数组里对象的 undefined 键仍删');
  ok(strip([1, undefined, 3]).length === 3, '数组长度不变（不是删成 2）');

  console.log('\n③ Date：原样保留（还是同一个 Date 实例）');
  const dt = new Date('2026-09-19T00:00:00Z');
  ok(strip({ t: dt }).t === dt, 'Date 引用不变、没被拆成 {}');

  console.log('\n④ 数据库命令 inc：穿过净化后仍是能用的命令（行为验证）');
  S.probe = [{ _id: 'p1', v: 10 }];
  await rawdb.collection('probe').doc('p1').update({ data: { v: strip(_.inc(5)) } });
  ok((S.probe.find(x => x._id === 'p1') || {}).v === 15,
     'inc(5) 穿过净化后仍做加法（15），没被写成对象/NaN　得 ' + (S.probe.find(x => x._id === 'p1') || {}).v);

  console.log('\n⑤ 命令 push：穿过净化后仍是追加，不是覆盖');
  S.probe = [{ _id: 'p2', arr: [1] }];
  await rawdb.collection('probe').doc('p2').update({ data: { arr: strip(_.push([2])) } });
  ok(eq((S.probe.find(x => x._id === 'p2') || {}).arr, [1, 2]),
     'push([2]) 穿过净化后追加成 [1,2]　得 ' + JSON.stringify((S.probe.find(x => x._id === 'p2') || {}).arr));

  console.log('\n⑥ serverDate：穿过净化后引用原样（不被拆成 {}）');
  // 真机 serverDate() 是特殊对象（constructor !== Object），桩里是 Date；两种 strip 都该原样返回、不重建。
  // 注：桩的 clone 走 JSON，会把 Date 序列化成 ISO 串——那是桩写库的老行为、跟 sanitize 无关，这里只验 strip 不动它。
  const sd = rawdb.serverDate();
  ok(strip(sd) === sd, 'serverDate/Date 对象穿过净化后是同一个引用，没被重建　得 ' + (strip(sd) === sd));

  console.log('\n⑦ 顶层就是 undefined / null / 基本类型');
  ok(strip(undefined) === undefined, 'undefined 原样（由写库层决定丢弃）');
  ok(strip(null) === null, 'null 原样');
  ok(strip(5) === 5 && strip('x') === 'x' && strip(false) === false, '数字/字符串/布尔 原样');

  console.log('\n⑧ setWhole（2026-10-12）：整体写对象用 _.set，先净化 undefined；null / 数组 / Date 原样');
  const sw = api._setWhole, stubSdk = sdk;
  const dtw = new Date();
  ok(sw(null) === null && sw(undefined) === undefined && sw(5) === 5 && sw(dtw) === dtw, 'null / undefined / 标量 / Date 原样返回，不包 _.set');
  { const arr = [1, undefined]; ok(sw(arr) === arr, '数组原样返回（不包 _.set）'); }
  { const w = sw({ a: 1, b: undefined, c: { d: undefined, e: null } });
    S.d107 = [{ _id: 'w1', f: null }];
    const flat0 = stubSdk.__FLATTEN; stubSdk.__FLATTEN = true;
    let thrown = null;
    try { await rawdb.collection('d107').doc('w1').update({ data: { f: w } }); } catch (e) { thrown = e; }
    stubSdk.__FLATTEN = flat0;
    ok(!thrown && eq(S.d107[0].f, { a: 1, c: { e: null } }), 'f 原为 null：包 _.set 后整体写成对象，undefined 键已净化，null 保留（' + (thrown ? thrown.message : JSON.stringify(S.d107[0].f)) + '）'); }
  { const w = sw({ x: 1 }), same = strip({ data: w }).data;
    S.d107 = [{ _id: 'w2', f: { old: 1, keep: 2 } }];
    await rawdb.collection('d107').doc('w2').update({ data: { f: same } });
    ok(eq(S.d107[0].f, { x: 1 }), '净化层（stripUndef）不拆 _.set 命令；整体替换，旧子键不残留'); }

  console.log(bad ? '\nd107 不通过：' + bad + ' 项' : '\nd107 通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('drv 崩了', e); process.exit(1); });
