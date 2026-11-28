// -*- coding: utf-8 -*-
// d7434 · 问1029-11：版本文档的读取、缓存、降级——
//  ①指针空／基线版：不读库、c 为空、非回落 ②读到合法文档：编译、带 gray 标记 ③同版本第二次走缓存不再读库
//  ④同版本并发 5 路只读一次库（共用一个 Promise）⑤读库报错、返回空、返回别的版本、sha 对不上、超时（1.5 秒）：一律回落基线（c 为空、fallback 真）且不抛
//  ⑥缓存最多 4 份，第 5 个版本进来挤掉最老的。反证 D7434_MUT：nocache、nopending、throw、shacheck、bound 必须变红。
const path = require('path');
const L = require('./d743x_lib');
L.boot();
const MUT = process.env.D7434_MUT || '';
const c = L.counter();
const { load } = require('./load');
load('cloudfunctions/ai/index.js');
const FROM = { nocache: ["const hit = CACHE.get(pk.ver);", "const hit = null;"], nopending: ["let p = PENDING.get(pk.ver);", "let p = null;"], throw: ["return { ver: pk.ver, c: null, gray: pk.gray, fallback: true }; });", "throw err; });"], shacheck: ["shaOf(doc.layers) !== doc.sha", "false"], bound: ["CACHE.size > 4", "CACHE.size > 40"] };
let TC = require(path.join(L.AI, 'toolcfg.js'));
if (FROM[MUT]) TC = require(L.mutCopy(L.AI, 'toolcfg.js', FROM[MUT][0], FROM[MUT][1], 'd7434'));
const env = L.env();
const mkDoc = ver => { const r = TC.validate({ ver, triage: '选工具补词', note: '问1029-11：E-1 演练', layers: { kwAdd: { getSpecPriority: ['甲乙丙'] } } }, env, null); if (!r.ok) throw new Error(r.errs.join()); return r.doc; };
const ptr = (active, extra) => Object.assign({ active }, extra || {});
const warn = console.warn; console.warn = () => {};
(async () => {
  let n = 0; const reader = docs => async v => { n++; return docs[v] || null; };
  const d1 = mkDoc('t1'), d2 = mkDoc('t2'), d3 = mkDoc('t3'), d4 = mkDoc('t4'), d5 = mkDoc('t5');
  TC._clear();
  let r = await TC.resolve(null, { _id: 'a' }, reader({}));
  c.ok(r.c === null && !r.fallback && n === 0, '①没有指针：不读库、基线、非回落');
  r = await TC.resolve(ptr(TC.BASE_VER), { _id: 'a' }, reader({}));
  c.ok(r.c === null && !r.fallback && n === 0, '①指针在基线版：不读库');
  n = 0; r = await TC.resolve(ptr('t1'), { _id: 'a' }, reader({ t1: d1 }));
  c.ok(r.ver === 't1' && r.c && r.c.sha === d1.sha && r.gray === false && !r.fallback && n === 1, '②读到合法文档：编译结果带 sha，非灰度，读 1 次');
  const r2 = await TC.resolve(ptr('t1'), { _id: 'b' }, reader({ t1: d1 }));
  c.ok(r2.c === r.c && n === 1, '③同版本第二次走缓存（同一个对象、没再读库）');
  r = await TC.resolve(ptr('t1', { next: 't2', whitelist: ['gray9'] }), { _id: 'gray9' }, reader({ t1: d1, t2: d2 }));
  c.ok(r.ver === 't2' && r.gray === true && r.c, '②灰度账号拿到 next 版并带 gray 标记');
  TC._clear(); n = 0; const slow = async v => { n++; await new Promise(res => setTimeout(res, 50)); return d3; };
  const rs = await Promise.all([1, 2, 3, 4, 5].map(i => TC.resolve(ptr('t3'), { _id: 'u' + i }, slow)));
  c.ok(n === 1 && rs.every(x => x.c && x.c === rs[0].c), '④同版本并发 5 路只读一次库（读了 ' + n + ' 次）');
  const fb = async (label, rd, ver) => { TC._clear(); let x; try { x = await TC.resolve(ptr(ver || 't4'), { _id: 'a' }, rd); } catch (e) { x = { threw: true }; } c.ok(x.c === null && x.fallback === true && x.ver === (ver || 't4'), '⑤' + label + '：回落基线、fallback 真、不抛'); };
  await fb('读库报错', async () => { throw new Error('boom'); });
  await fb('读库返回空', async () => null);
  await fb('返回的是别的版本', async () => d5);
  await fb('sha 对不上', async () => Object.assign({}, d4, { sha: 'f'.repeat(64) }));
  await fb('没有 layers', async () => ({ ver: 't4', sha: d4.sha }));
  const t0 = Date.now(); await fb('读库一直不回（超时）', () => new Promise(() => {}));
  c.ok(Date.now() - t0 < 2500, '⑤超时在 2.5 秒内返回（' + (Date.now() - t0) + ' 毫秒）');
  TC._clear(); n = 0; const docs = { t1: d1, t2: d2, t3: d3, t4: d4, t5: d5 };
  for (const v of ['t1', 't2', 't3', 't4', 't5']) await TC.resolve(ptr(v), { _id: 'a' }, reader(docs));
  n = 0; await TC.resolve(ptr('t5'), { _id: 'a' }, reader(docs)); const nLast = n;
  await TC.resolve(ptr('t1'), { _id: 'a' }, reader(docs));
  c.ok(nLast === 0 && n === 1, '⑥缓存最多 4 份：最近的 t5 还在缓存里、最老的 t1 被挤掉要重读（重读 ' + n + ' 次）');
  console.warn = warn;
  if (!MUT) L.needRed(c, __filename, 'D7434_MUT', Object.keys(FROM));
  c.end();
})();
