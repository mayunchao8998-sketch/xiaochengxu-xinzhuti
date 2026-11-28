// -*- coding: utf-8 -*-
// d2691 · 问089-2-2：报价空间（保本价、每吨空间、再让价后、整单毛利、比指导价高多少、亏本要领导确认）
//   种子：Φ18×9000 最老批 RK-1 成本 3000、库龄 20 天，先进先出保本 3009；今天指导价 3190
//   r1 报价 3400 再让 50、30 吨：每吨空间 391、让价后 341、整单 10230；报价高过指导价 210 → 开头「不建议」
//   r2 报价 3150：空间 141，不亏、不带「须领导确认」；比指导价低 40
//   r3 报价 3150 再让 200：每吨亏 59 → 「亏本」「须领导确认」「事后只能记账」；整单亏 59×10
//   r4 和现成保本价工具同一个数（先进先出保本 3009）
//   r5 权限：业务经理、物采给；库管、客户拒
//   r6 反证：D2691_MUT=1 让价不扣、=2 去掉亏本提示、=3 去掉「不建议」，各自必须变红
const { mutate } = require('./d2690_common');
const MUT = process.env.D2691_MUT || '';
const FN = /cloudfunctions\/ai\/finnum\.js$/;
if (MUT === '1') mutate(FN, [['roomC = core.r2(quote - concede - x.cost)', 'roomC = core.r2(quote - x.cost)']]);
if (MUT === '2') mutate(FN, [["if (loss) t += '亏本单事前可以拦，须领导确认后再报；成交后只能记账，不能撤。';", '']]);
if (MUT === '3') mutate(FN, [["if (above !== null && above > 0) t = '不建议：", "if (false) t = '不建议：" ]]);
const { run, T } = require('./d2690_fn_common');
(async () => {
  const cell = (r, k) => ((r.table || []).find(x => x.项目 === k) || {});
  let r = await run('o-bT', 'getQuoteRoom', { spec: 'Φ18×9000', quote: 3400, concede: 50, tons: 30 });
  T.ok(cell(r, '保本价').元每吨 === '3,009.00' && cell(r, '每吨空间').元每吨 === '391.00' && cell(r, '让价后每吨').元每吨 === '341.00' && cell(r, '整单毛利').元 === '10,230.00', 'r1 保本 3009、空间 391、让价后 341、整单 10230：' + JSON.stringify(r.table));
  T.ok(/^不建议：报价高过今天指导价 210\.00 元\/吨/.test(r.text || ''), 'r1 高过指导价 210：开头「不建议」');
  T.ok(/再让 50\.00 元\/吨/.test(r.text) && /30\.000 吨/.test(r.text) && /3,400\.00/.test(r.text), 'r1 用户给的报价、让价、吨数在文字里回显（核数闸认）');
  r = await run('o-bT', 'getQuoteRoom', { spec: 'Φ18×9000', quote: 3150 });
  T.ok(cell(r, '每吨空间').元每吨 === '141.00' && !/须领导确认/.test(r.text) && /低 40\.00 元/.test(r.text) && !/^不建议/.test(r.text), 'r2 报价 3150：空间 141、不亏、比指导价低 40');
  r = await run('o-bT', 'getQuoteRoom', { spec: 'Φ18×9000', quote: 3150, concede: 200, tons: 10 });
  T.ok(/这个价亏本，每吨亏 59\.00 元/.test(r.text) && /须领导确认/.test(r.text) && /成交后只能记账/.test(r.text) && cell(r, '整单毛利').元 === '-590.00', 'r3 让价后每吨亏 59、整单 -590、须领导确认、事后只能记账：' + String(r.text).slice(0, 60));
  const b = await run('o-bT', 'getBreakeven', { spec: 'Φ18×9000', quote: 3400 });
  T.ok((b.table || []).some(x => x.项目 === '保本价' && x.元每吨 === '3,009.00'), 'r4 现成保本价工具保本价（先进先出）也是 3009（同一函数）');
  for (const [w, nm, want] of [['o-sA', '业务经理', true], ['o-p', '物采', true], ['o-k', '库管', false], ['o-g', '客户', false]]) {
    const q = await run(w, 'getQuoteRoom', { spec: 'Φ18×9000', quote: 3400 });
    T.ok(want ? !!cell(q, '每吨空间').元每吨 : !!q.error, 'r5 ' + nm + (want ? ' 能看' : ' 拒绝'));
  }
  T.end();
})();
