// -*- coding: utf-8 -*-
// d6021 · 问628 模糊找单（工具 findDoc 走线上同一份 envLazy 取数）：业务经理 sb 按客户／吨数／尾号／最近／最早／我提的找。
// 标准答案不写死：由本文件从同一份桩数据（q628_fixture）按「本人名下的出库单＋提货计划」独立算出，再和工具返回对。
// 撤修反证：m1 工具丢尾号参数；m2 工具丢最近／最早参数；m3 工具丢我提的参数；m4 工具丢吨数参数 → 对应断言必须变红。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const Q = require('./q628_fixture'), { ok, S } = Q;
const A = 'cloudfunctions/ai/assistant.js';
// 独立算法：sb 名下的单（出库单 mode=out/direct 且未作废；计划 _openid 是他）
function mineDocs(openid) {
  const o = S.orders.filter(x => (x.mode === 'out' || x.mode === 'direct') && !x.voided && x.salesOpenid === openid).map(x => ({ code: x.code, party: x.customerName, date: x.date || '', w: x.items.reduce((a, b) => a + b.weight, 0), specs: x.items.map(i => i.spec) }));
  const p = S.plans.filter(x => x._openid === openid).map(x => ({ code: x.schemeCode, party: x.customerName, date: x.planDate || '', w: x.totalWeight, specs: (x.rows || []).map(i => i.spec) }));
  return o.concat(p);
}
const codes = r => (r.table || []).map(x => x.单号).sort();
async function suite(mods) {
  Q.seed();
  const run = Q.runner(mods), sb = Q.meOf('sb'), mine = mineDocs('o-sb');
  const exp = f => mine.filter(f).map(d => d.code).sort();
  let r = await run(sb, { party: '乙家' });
  ok(r.docKind === 'one' && codes(r).join() === exp(d => d.party.indexOf('乙家') >= 0).join() && /^认的是 /.test(r.text), '乙家只一张：直接认，开头说清哪张（' + r.text.slice(0, 40) + '）');
  r = await run(sb, { party: '甲家', weight: 30 });
  ok(r.docKind === 'many' && codes(r).join() === exp(d => d.party.indexOf('甲家') >= 0 && Math.abs(d.w - 30) <= 0.6).join() && exp(d => d.party.indexOf('甲家') >= 0).length === 3, '甲家 30 吨对上三张：给候选（' + codes(r).join('、') + '）');
  r = await run(sb, { party: '甲家', weight: 12.5 });
  ok(r.docKind === 'closest' && r.table.length >= 1 && r.table.every(x => /不符/.test(x.差异)) && r.table.some(x => /吨数不符/.test(x.差异)) && /没有完全对上/.test(r.text), '甲家 12.5 吨对不上：照实说没完全对上，最接近的标吨数不符');
  r = await run(sb, { tail: '012' });
  ok(r.docKind === 'one' && codes(r).join() === 'CK-202610-012', '尾号 012 → CK-202610-012');
  const dated = mine.filter(d => d.date).sort((a, b) => (a.date < b.date ? -1 : 1));
  r = await run(sb, { order: 'latest' });
  ok(codes(r).join() === dated.filter(d => d.date === dated[dated.length - 1].date).map(d => d.code).sort().join(), '最近一张＝名下日期最晚的（' + codes(r).join('、') + '）');
  r = await run(sb, { order: 'earliest', mine: true });
  ok(codes(r).join() === dated.filter(d => d.date === dated[0].date).map(d => d.code).sort().join(), '我提的最早一张＝名下日期最早的（' + codes(r).join('、') + '）');
  r = await run(sb, { party: '甲家', order: 'latest' });
  ok(codes(r).join() === 'JH-202611-005', '甲家最近一张＝11-03 的计划');
  r = await run(sb, { spec: '18', date: '2026-10-10' });
  ok(r.docKind === 'one' && codes(r).join() === 'CK-202610-011', '只说「18」加日期：直径任意定尺都算');
  r = await run(sb, { party: '子虚乌有商贸' });
  ok(r.docKind === 'none' && !r.table.length && !/[A-Z]{2}-\d{6}/.test(r.text), '一张都对不上：照实说，不编单');
  const bm = Q.meOf('bm');
  r = await run(bm, { party: '家' }, 'findDoc');
  const cs = codes(r).join();
  ok(cs.indexOf('CK-202610-031') >= 0 && cs.indexOf('CK-202610-041') < 0, '领导看得到本单位其他业务经理的单（丙家），看不到别家账（丁家）');
  r = await run(bm, { mine: true, order: 'latest' });
  ok(r.docKind === 'none' && !r.table.length, '领导自己没提过单：「我提的」不把别人的单当成他的');
}
(async () => {
  await suite();
  console.log('\n══ 撤修反证 ══');
  const red = (n, from, to) => Q.proof(n, () => { const M = {}; M[A] = { replace: [{ from, to }] }; return suite(M); });
  await red('m1 丢尾号参数', "tail: a.tail || '',", "tail: '',");
  await red('m2 丢最近／最早参数', 'order: a.order }', "order: '' }");
  await red('m3 丢我提的参数', 'mine: a.mine === true,', 'mine: false,');
  await red('m4 丢吨数参数', 'weight: w > 0 && w < 10000 ? w : 0,', 'weight: 0,');
  const bad = Q.fails();
  console.log(bad ? '\n❌ d6021 有 ' + bad + ' 处不对' : '\n✅ d6021 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d6021 异常'); process.exit(1); });
