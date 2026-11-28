// -*- coding: utf-8 -*-
// d6020 · 问628 模糊找单（纯函数 finddoc.js）：按客户、日期、规格、吨数、单号尾号、最近／最早、我提的找；
//   对上一张直接认、对上多张给候选、一张都对不上给最接近并标差异、连相近都没有就说没有且不编单。
// 撤修反证（内存换原文重装）：m1 撤尾号条件；m2 撤最近／最早；m3 撤我提的；m4 放宽「最接近」把零命中也塞候选（编单）；m5 撤规格只说直径。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const L = require('./load'), Q = require('./q628_fixture'), { ok } = Q;
const F = 'cloudfunctions/ai/finddoc.js';
const mk = (code, party, date, spec, w, mine, kind) => ({ code, kind: kind || '出库单', party, date, ts: Date.parse(date), specs: [{ k: spec, n: spec }], weight: w, status: '待开结算单', mine: mine !== false });
const DOCS = [mk('CK-1', '甲家商贸有限公司', '2026-10-10', 'Φ18×9000', 30), mk('CK-2', '甲家商贸有限公司', '2026-10-18', 'Φ18×12000', 30), mk('CK-3', '乙家物资有限公司', '2026-10-25', 'Φ25×9000', 12.5),
  mk('JH-4', '乙家物资有限公司', '2026-11-02', 'Φ25×9000', 20, true, '提货计划'), mk('CK-5', '丙家钢贸有限公司', '2026-10-20', 'Φ20×9000', 8, false)];
function suite(M) {
  const D = L.load(F, M && M[F]);
  const codes = r => (r.table || []).map(x => x.单号);
  const a = D.find({ party: '乙家', weight: 12.5 }, DOCS);
  ok(a.docKind === 'one' && codes(a)[0] === 'CK-3' && /^认的是 CK-3/.test(a.text), '客户＋吨数只对上一张：直接认，开头说清哪张（' + a.text + '）');
  const b = D.find({ party: '甲家', weight: 30 }, DOCS);
  ok(b.docKind === 'many' && codes(b).length === 2 && /是哪张/.test(b.text), '客户＋吨数对上两张：给候选问是哪张（' + codes(b).join('、') + '）');
  const t = D.find({ tail: '5' }, DOCS), t2 = D.find({ tail: 'CK-3' }, DOCS);
  ok(t.docKind === 'one' && codes(t)[0] === 'CK-5' && codes(t2)[0] === 'CK-3', '单号尾号：一位也认，带前缀也认');
  const lt = D.find({ order: 'latest', party: '甲家' }, DOCS), er = D.find({ order: 'earliest', party: '甲家' }, DOCS);
  ok(codes(lt)[0] === 'CK-2' && lt.docKind === 'one' && codes(er)[0] === 'CK-1' && er.docKind === 'one', '甲家最近＝CK-2、最早＝CK-1');
  const mi = D.find({ mine: true, order: 'latest' }, DOCS);
  ok(codes(mi)[0] === 'JH-4', '我提的最近一张＝JH-4（' + codes(mi).join('、') + '）');
  const mi2 = D.find({ mine: true, party: '丙家' }, DOCS);
  ok(mi2.docKind !== 'one' && codes(mi2).indexOf('CK-5') < 0 || mi2.docKind === 'closest', '别人提的单：我提的条件下不当成对上（' + mi2.docKind + '）');
  const sp = D.find({ spec: undefined, specKey: 'Φ18' }, DOCS), sp2 = D.find({ specKey: 'Φ18×9000' }, DOCS);
  ok(codes(sp).length === 2 && codes(sp2).join() === 'CK-1', '只说直径＝任意定尺；说全定尺＝精确（' + codes(sp) + ' / ' + codes(sp2) + '）');
  const dt = D.find({ from: '2026-10-18', to: '2026-10-18' }, DOCS);
  ok(codes(dt).join() === 'CK-2', '按日期');
  const near = D.find({ party: '甲家', weight: 50 }, DOCS);
  ok(near.docKind === 'closest' && near.table.length <= 3 && near.table.every(r => /吨数/.test(r.差异)) && /没有完全对上/.test(near.text), '吨数对不上：照实说没有完全对上，给最接近并标「吨数不符」');
  const none = D.find({ party: '子虚乌有商贸', weight: 999 }, DOCS);
  ok(none.docKind === 'none' && none.table.length === 0 && !/[A-Z]{2}-\d/.test(none.text), '一张都对不上也没有相近：说没找到，不带任何单号，不编单');
  ok(D.find({}, DOCS).docKind === 'none' && /客户、日期、规格/.test(D.find({}, DOCS).text), '什么条件都没给：说明能用什么找');
  ok(D.find({ party: '甲家' }, []).docKind === 'none', '范围内一张单都没有：不编单');
}
(async () => {
  suite();
  const red = (name, from, to) => Q.proof(name, () => { const M = {}; M[F] = { replace: [{ from, to }] }; suite(M); });
  console.log('\n══ 撤修反证 ══');
  await red('m1 撤尾号', "if (t && !tailOf(d.code).endsWith(t)) f.push('尾号');", '');
  await red('m2 撤最近／最早', 'if (order && hit.length) hit = pickEdge(hit, order);', 'if (false) hit = pickEdge(hit, order);');
  await red('m3 撤我提的', "if (args.mine === true && !d.mine) f.push('我提的');", '');
  await red('m4 零命中也塞候选（编单）', 'x.f.length < total)', 'x.f.length <= total)');
  await red('m5 撤只说直径', "(a.indexOf('×') < 0 && k.indexOf(a + '×') === 0)", 'false');
  const bad = Q.fails();
  console.log(bad ? '\n❌ d6020 有 ' + bad + ' 处不对' : '\n✅ d6020 全过');
  process.exit(bad ? 1 : 0);
})();
