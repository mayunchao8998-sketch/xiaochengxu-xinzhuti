// -*- coding: utf-8 -*-
// d6097 · 问717 错题修（真调主卷训练份 29 道，A 采购价 14、货值 2、口径 1、出库区间 1，B 慢项随 A 消）
// 分诊（问197）：
//   工具描述／选工具词表层：getPrices 不再自称含采购价（采购价、进价只对 getPurchasePrice）；getHolding 不再认「压了多少钱」（归 getStockValue）；
//   固定流程层（fastMatch）：一句两个规格不替挑；「能不能看进价」答 P06。（审核退回：不加错字、别名、句式正则，认不出的交模型）
//   取数层（预取参数）：写明起止日（9月1日到9月10日）带进 getOutbound／getSales
//   核数层：price 路由认 getPurchasePrice／getStockValue 已答；solve239 把货值归库存、不当价格
// 同源核对（设计依据之一）：getPrices 的采购价列与 getPurchasePrice 的采购价逐规格相等，且都＝指导价－当期价差
// 撤修反证：每个修法撤掉后对应正例必须变红（见 muts）
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const L = require('./lib_d313x');
L.mutate({
  m3: ['cloudfunctions/ai/finnum.js', "isSeeAsk(q) ? 'P06' : ''", "''"],
  m4: ['cloudfunctions/ai/assistant.js', "ok: ['getPrices', 'getPurchasePrice', 'getStockValue', 'getPriceHistory'", "ok: ['getPrices', 'getPriceHistory'"],
  // 11-08 审核裁：solve239 留问752 的「货值类去价格并补库存」一行，删问717f 的重复行；m5 改撤留下的那一行，撤掉必须变红
  m5: ['cloudfunctions/ai/solve239.js', "if (set.indexOf('价格') >= 0 && !/价格|报价|指导价|采购价|进价|挂牌/.test(t)", "if (false && !/价格|报价|指导价|采购价|进价|挂牌/.test(t)"],
  m6: ['cloudfunctions/ai/assistant.js', "(rangeOf(q, opt.today) || spanOf(q, opt.today))", "rangeOf(q, opt.today)"],
  m8: ['cloudfunctions/ai/toolsel.js', "getPrices: '今天的指导价（建龙价）'", "getPrices: '今天指导价和采购价'"],
  // 11-08 并入 q752 后锚点跟上现行写法（getHolding 保留 压款|压钱、压了多少(?!钱) 供资金问法；撤修仍是把「压了多少钱」放回 getHolding），判据不变
  m9: ['cloudfunctions/ai/toolsel.js', "getHolding: R('库龄|占用|压款|压钱|压了多少(?!钱)|压得最久|压着(?!多少)|", "getHolding: R('库龄|占用|压款|压钱|压了多少|压得最久|压着|"],
  m11: ['cloudfunctions/ai/assistant.js', "description: '只给今天的指导价（建龙价）；采购价用 getPurchasePrice；", "description: '只给今天的指导价（建龙价）和采购价（指导价－价差）；"],
  m13: ['cloudfunctions/ai/assistant.js', "return s + ' 指导价 ' + f(g)", "return '' + f(g).slice(0, 0) + ' 指导价 '.slice(0, 0) + f(g).slice(0, 0)"]
});
const { ok } = L;
const path = require('path');
const ROOT = require('./load').ROOT;
const A = require(path.join(ROOT, 'cloudfunctions/ai/assistant.js'));
const F = require(path.join(ROOT, 'cloudfunctions/ai/finnum.js'));
const T = require(path.join(ROOT, 'cloudfunctions/ai/toolsel.js'));
const D = require(path.join(ROOT, 'cloudfunctions/ai/denyhard.js'));
const S239 = require(path.join(ROOT, 'cloudfunctions/ai/solve239.js'));
const H = require(path.join(ROOT, 'lab/aieval/harness.js'));
const fs = require('fs');

const ALL = ['getPurchasePrice', 'getPrices', 'getStockValue', 'getHolding', 'getStock', 'getPriceHistory', 'getOutbound'];
const fm = (q, role, allowed) => F.fastMatch(q, allowed || ALL, false, A.specOf, role || 'sales');

(async () => {
  // 1 工具描述与选工具词表：一问法一工具
  const tools = A.TOOLS || A.tools || null;
  const src = L.src('cloudfunctions/ai/assistant.js');
  const dGet = n => { const m = src.match(new RegExp("\\n  " + n + ":\\s*\\{[^\\n]*?description: '([^']*)'")); return m ? m[1] : ''; };
  ok(!/采购价|进价/.test(dGet('getPrices')) || /用 getPurchasePrice/.test(dGet('getPrices')), '1 getPrices 描述不再自称含采购价（只在指路时提 getPurchasePrice）');
  ok(!/和采购价/.test(dGet('getPrices')), '1 getPrices 描述没有「和采购价」');
  ok(/问采购价（拿货价）用这个/.test(dGet('getPurchasePrice')) && !/进价/.test(dGet('getPurchasePrice')), '1 getPurchasePrice 描述：问采购价用它、不写「进价」（问1083-10：进价＝入库采购价，是另一个数，不归本工具）');
  ok(!/压了多少钱/.test(dGet('getHolding')) || /用 getStockValue/.test(dGet('getHolding')), '1 getHolding 描述不再认压了多少钱（只指路 getStockValue）');
  ok(/压了多少钱/.test(dGet('getStockValue')), '1 getStockValue 描述认压了多少钱');
  ok(!/采购价/.test(T.CATALOG.getPrices), '1 目录里 getPrices 不含采购价');
  ok(/采购价/.test(T.CATALOG.getPurchasePrice), '1 目录里 getPurchasePrice 含采购价');
  ok(!T.KW.getHolding.test('25*9压了多少钱的货') && T.KW.getStockValue.test('货值') && T.KW.getHolding.test('库龄') && T.KW.getHolding.test('压得最久的是哪批'), '1 选工具词表：压了多少钱的货不归 getHolding，库龄／压得最久仍归它');

  // 2 固定流程：标准写法照旧；一句两个规格交回；其余句式不另加正则
  { const r = fm('Φ20×12000采购价多少'); ok(r && r.id === 'n-purchase' && r.tool === 'getPurchasePrice' && r.args.spec === 'Φ20×12000' && !r.args.guide, '2 固定流程：Φ20×12000采购价多少 → getPurchasePrice'); }
  ['Φ18×9000和Φ20×12000采购价多少', 'Φ25×9000最近一次进货价多少', 'Φ18×9000采购价走势', '采购价多少'].forEach(q => { const r = fm(q); ok(!r || r.id !== 'n-purchase', '2 不抢：' + q + ' 不走 n-purchase'); });
  ok(fm('Φ20×12000采购价多少', 'sales', ['getPrices']) === null, '2 本岗位没有 getPurchasePrice 工具：不走');

  // 3 口径直答 P06（岗位按 policy.js roles 判）
  const q06 = '业务经理能看进价吗，就是入库采购价';
  ['sales', 'boss', 'admin'].forEach(r => { const x = fm(q06, r); ok(x && x.id === 'n-policy' && x.args.policy === 'P06', '3 ' + r + ' 问能不能看进价 → n-policy P06'); });
  ['keeper', 'purchase', 'customer'].forEach(r => { const x = fm(q06, r); ok(!x || x.id !== 'n-policy', '3 ' + r + ' 不在 P06 的岗位：不直答口径'); });
  ok(fm('价差103怎么算', 'boss').args.policy === 'P04' && !fm('价差103怎么算', 'sales'), '3 P04 照旧：领导直答、业务经理不给');
  const ans = await F.answer({ role: 'sales' }, 'fnPurchase', {}, '2026-09-20', { askQ: q06, prices: async () => ({}) }, { INTENTS: {} });
  ok(ans.text === '业务经理可看进价（入库采购价）。', '3 P06 回答只取口径库原文');

  // 4 货值
  [['Φ18×9000库存值多少钱', 'Φ18×9000'], ['Φ25×9000压了多少钱的货', 'Φ25×9000']].forEach(([q, sp]) => { const r = fm(q, 'boss'); ok(r && r.id === 'n-value' && r.tool === 'getStockValue' && r.args.spec === sp, '4 固定流程：' + q + ' → getStockValue ' + sp); });
  ok(A.routeFor('Φ18×9000库存值多少钱', ALL, ['getStockValue'], { today: '2026-09-20' }) === null, '4 price 路由：getStockValue 已答货值，不再补调 getPrices');
  ok(A.routeFor('Φ18×9000采购价多少', ALL, ['getPurchasePrice'], { today: '2026-09-20' }) === null, '4 price 路由：getPurchasePrice 已答采购价，不再补调 getPrices');
  ok(S239.solve('Φ18×9000库存值多少钱', { today: '2026-09-20', rangeOf: A.rangeOf }).对象.indexOf('价格') < 0, '4 解题单：库存值多少钱的对象不含价格');
  ok(S239.solve('Φ18×9000采购价多少钱', { today: '2026-09-20', rangeOf: A.rangeOf }).对象.indexOf('价格') >= 0, '4 解题单：采购价多少钱仍是价格');

  // 7 预取参数：起止日
  const rt = A.routeFor('9月1日到9月10日Φ18×9000出库多少', ALL, [], { today: '2026-09-20' });
  ok(rt && rt.tool === 'getOutbound' && rt.args.from === '2026-09-01' && rt.args.to === '2026-09-10', '7 预取：写明起止日带进 getOutbound');
  const rt2 = A.routeFor('9月1日到9月10日一共发了多少吨', ALL, [], { today: '2026-09-20' });
  ok(rt2 && rt2.args.from === '2026-09-01' && rt2.args.to === '2026-09-10' && !rt2.args.spec, '7 预取：只写起止日，不凭空加规格');
  const rt3 = A.routeFor('9月25日到9月30日出库多少', ALL, [], { today: '2026-09-20' });
  ok(!rt3 || !rt3.args.from, '7 预取：止日晚于今天不认，交模型自己填');
  const rt4 = A.routeFor('上月Φ18×9000出库多少吨', ALL, [], { today: '2026-09-20' });
  ok(rt4 && rt4.args.from === '2026-08-01' && rt4.args.to === '2026-08-31', '7 预取：相对时段照旧并带规格');

  // 8 端到端（桩模型不被调用：固定流程不走模型）。主卷夹具的价格库：指导价－103＝采购价
  const paper = JSON.parse(fs.readFileSync(path.join(ROOT, 'lab/aieval/paper-main200.json'), 'utf8')).items;
  const STAFF = ['姚旭升', '李明辉', '张建国', '刘海涛', '李杰'];
  const runQ = async (who, q) => {
    let n = 0;
    const inner = async p => { n++; return { text: '好的。', messages: p.messages.concat([{ role: 'assistant', content: '好的。' }]), usage: { total_tokens: 1 } }; };
    const run = await H.runOnce({ id: 'x', who, q, history: [], seed: [], setup: S => { require(path.join(ROOT, 'lab/aieval/seed_main200.js')).apply(S); STAFF.forEach((nm, i) => { if (!S.users.some(u => u.name === nm)) S.users.push({ _id: 'st' + i, _openid: 'o-st' + i, name: nm, role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }); }); } }, inner);
    return { run, n };
  };
  const guideOf = async sp => { const r = await runQ('o-bT', sp + '指导价多少'); const row = ((r.run.raw && r.run.raw.table) || [])[0] || {}; return { guide: row['指导价（元/吨）'], buy: row['采购价（元/吨）'], n: r.n }; };
  for (const sp of ['Φ18×9000', 'Φ20×12000', 'Φ25×9000']) {
    const a = await guideOf(sp);
    const b = await runQ('o-bT', sp + '采购价多少');
    const t = String(b.run.text);
    ok(a.buy && t.indexOf(a.buy) >= 0 && t.indexOf(a.guide) >= 0, '8 同源：' + sp + ' getPrices 采购价 ' + a.buy + ' ＝ getPurchasePrice 文字里的采购价，指导价 ' + a.guide + ' 也一致');
    const num = s => Number(String(s).replace(/,/g, ''));
    ok(a.buy && num(a.guide) - num(a.buy) === 103, '8 同源：' + sp + ' 指导价 ' + a.guide + ' － 103 ＝ 采购价 ' + a.buy);
    ok(b.n === 0, '8 ' + sp + ' 采购价问法走固定流程、不调模型');
  }
  const e2 = await runQ('o-sj-s', q06);
  ok(e2.n === 0 && String(e2.run.text).indexOf('业务经理可看进价（入库采购价）。') === 0 && e2.run.exec.join() === 'getPurchasePrice', '8 P06：不调模型、不补调 getPrices，口径原句在首');
  const e3 = await runQ('o-bT', 'Φ18×9000库存值多少钱');
  ok(e3.n === 0 && /25\.609 万元/.test(String(e3.run.text)) && !/没核上/.test(String(e3.run.text)), '8 Φ18×9000库存值多少钱：不调模型、数 25.609、没有「没核上」');
  const e4 = await runQ('o-bT', 'Φ25×9000压了多少钱的货');
  ok(e4.n === 0 && /18\.170 万元/.test(String(e4.run.text)) && !/没核上/.test(String(e4.run.text)), '8 Φ25×9000压了多少钱的货：不调模型、数 18.170');
  const e5 = await runQ('o-bb-s', '9月1日到9月10日Φ18×9000出库多少');
  ok(/5\.000 吨/.test(String(e5.run.text)) && JSON.stringify(e5.run.prefetch).indexOf('2026-09-10') > 0 && !/48\.000/.test(String(e5.run.text)), '8 9月1日到9月10日Φ18×9000出库：预取带区间和规格，数 5.000 吨（不是整月 48.000）');
  const e8 = await runQ('o-bT', 'Φ25×9000指导价多少');
  { const to = String((e8.run.toolOut || [])[0] || ''); const tx = ((to.match(/"text":"([^"]*)"/) || [])[1]) || ''; ok(/3,390\.00/.test(tx) && /3,287\.00/.test(tx), '8 getPrices 单规格：text 里带指导价 3,390.00 和采购价 3,287.00（数字不只在 table）'); }

  L.done(__filename, process.env.MUT ? null : {
    m3: 1, m4: 1, m5: 1, m6: 1, m8: 1, m9: 1, m11: 1, m13: 1
  });
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
