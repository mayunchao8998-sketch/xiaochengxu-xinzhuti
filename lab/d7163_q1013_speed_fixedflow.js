// -*- coding: utf-8 -*-
// 问1013 治慢：①单规格纯问法走固定流程（程序取数、模型只成文一轮）；②兜底（成文超时）多规格都答；③FAST 总预算 12 秒。
// 反证：复合问法、带范围、无期限出库、多规格、无工具岗位一律不走固定流程；兜底只答最后一个规格的文字喂判错器必须判错。
const C = require('./d7150_q1004_common.js');
const { ok, finish } = C;
const asst = C.asst, PR = require(C.REPO + '/cloudfunctions/ai/preroute.js');
const pick = (role, q) => PR.pick(q, { role, allowed: asst.toolsFor(role).map(t => t.name), hasHistory: false, hasFile: false, today: '2026-09-20', asst, staff: [] });
(async () => {
  C.reset();
  const yes = [
    ['boss', 'Φ18×9000还有多少', 'getStock', { spec: 'Φ18×9000' }],
    ['boss', '问下Φ25×9000在库量', 'getStock', { spec: 'Φ25×9000' }],
    ['boss', '查下Φ20×12000本月出库', 'getOutbound', { from: '2026-09-01', to: '2026-09-20', spec: 'Φ20×12000' }],
    ['boss', '上月Φ25×9000发了多少', 'getOutbound', { from: '2026-08-01', to: '2026-08-31', spec: 'Φ25×9000' }],
    ['boss', 'Φ20×12000出库明细', 'getOutbound', { spec: 'Φ20×12000', format: 'detail' }],
    ['boss', '看下Φ18×9000的指导价', 'getPrices', { spec: 'Φ18×9000' }],
    ['sales', '查下Φ32×9000的报价', 'getPrices', { spec: 'Φ32×9000' }]
  ];
  for (const [role, q, tool, args] of yes) {
    const p = pick(role, q);
    ok(p && p.calls.length === 1 && p.calls[0].tool === tool && JSON.stringify(p.calls[0].args) === JSON.stringify(args), '走固定流程：' + role + '「' + q + '」→ ' + tool + (p ? JSON.stringify(p.calls[0].args) : ' 未命中'));
  }
  const no = [
    ['boss', 'Φ18×9000和Φ20×12000各还有多少吨', '多规格'],
    ['boss', 'Φ18×9000库存还有多少，毛利呢', '带别的要求'],
    ['boss', 'Φ18×9000还有多少，比上月多了还是少了', '对比'],
    ['boss', '太原库Φ18×9000还有多少', '带仓库范围'],
    ['boss', '天津分公司Φ18×9000本月出库', '带单位范围'],
    ['boss', 'Φ20×12000出库了吗', '不是纯问法'],
    ['boss', 'Φ20×12000出库多少', '没有期限的出库量'],
    ['boss', '李杰的Φ18×9000还有多少', '带人名'],
    ['purchase', 'Φ20×12000本月出库', '岗位没有出库工具'],
    ['keeper', '看下Φ18×9000的指导价', '库管没有价格工具'],
    ['guest', 'Φ18×9000还有多少', '客户有自己的闸']
  ];
  for (const [role, q, why] of no) ok(pick(role, q) === null, '反证 不走固定流程（' + why + '）：' + role + '「' + q + '」');

  // 整条：走固定流程后模型只调一次（成文），数来自程序取数
  // 问1091-16 已批的直出设计：单规格在库纯问法、取数后行数≤8，程序原样交出工具的话，模型 0 次（routed :direct、noModel）
  { const rec = {}; C.fake([{ say: '库存见上。' }, { say: '库存见上。' }], rec); C.as('o-a');
    const r = await C.ai.main({ action: 'assistant', question: 'Φ25×9000还有多少' });
    ok(r && r.ok && rec.n === 0, '「Φ25×9000还有多少」程序直出、模型 0 次，实得 ' + rec.n + ' 次'); }
  // 反证：撤掉直出（directOk 恒假）后，同一问法必须回到模型成文 1 次——上面「模型 0 次」的断言在这条路径上必红
  { const dok = PR.directOk; PR.directOk = () => false;
    try { const rec = {}; C.fake([{ say: '库存见上。' }, { say: '库存见上。' }], rec); C.as('o-a');
      const r = await C.ai.main({ action: 'assistant', question: 'Φ25×9000还有多少' });
      ok(r && r.ok && rec.n === 1, '反证 撤掉直出后模型成文 1 次（「模型 0 次」断言会红），实得 ' + rec.n + ' 次'); } finally { PR.directOk = dok; } }
  // 兜底：两规格各一份、成文超时，两个规格都要答
  const lim = () => { const e = new Error('超时'); e.code = 'LLM_BUDGET'; throw e; };
  const two = async () => { const rec = {}; C.fake([{ call: 'getPrices', args: { spec: 'Φ12×9000' } }, { call: 'getPrices', args: { spec: 'Φ25×9000' } }, { fn: lim }, { fn: lim }], rec); C.as('o-a');
    const r = await C.ai.main({ action: 'assistant', question: 'Φ12×9000和Φ25×9000指导价各多少' }); return String(r.data.text || ''); };
  const bad = t => (/Φ12×9000 指导价/.test(t) && /Φ25×9000 指导价/.test(t)) ? '' : '兜底缺一个规格';
  const t2 = await two();
  ok(bad(t2) === '', '成文超时兜底两个规格都答：' + t2.replace(/\n/g, '｜').slice(0, 80));
  ok(bad('截至 2026-09-20 的价格如下。Φ25×9000 指导价 3,320.00 元/吨') !== '', '反证 只答最后一个规格的兜底被判错');
  // 总预算
  const bm = C.llm.budgetMs();
  ok(bm <= 12000, 'FAST 总预算 ≤12 秒（整题最长硬顶），实得 ' + bm);
  // 问1020-01：带上文的追问，自己说全了照走固定流程；带指代的仍交模型
  {
    const ph = (role, q) => PR.pick(q, { role, allowed: asst.toolsFor(role).map(t => t.name), hasHistory: true, hasFile: false, today: '2026-09-20', asst, staff: [] });
    const full = ph('boss', '25×9000 现在库存多少');
    ok(full && full.calls && full.calls[0].tool === 'getStock', '带上文：点名规格的问法照走固定流程取数（' + (full && full.id) + '）');
    for (const q of ['那本部呢', '它的库存呢', '25×9000 的呢', '再看看 25×9000 库存']) ok(ph('boss', q) === null, '带上文：带指代的「' + q + '」仍交模型');
    ok(PR.pick('25×9000 现在库存多少', { role: 'boss', allowed: asst.toolsFor('boss').map(t => t.name), hasHistory: true, hasFile: true, today: '2026-09-20', asst, staff: [] }) === null, '带文件的仍不走固定流程');
  }
  finish('d7163');
})();
