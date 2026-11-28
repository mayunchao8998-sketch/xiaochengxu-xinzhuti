// -*- coding: utf-8 -*-
// d7022 问953 A 组统一答「系统里没有」：A1 目标进度、A2 同比（金额毛利）、A3 补货量／月底预测、B6 在途／到货计划、B10 违例清单。
// 程序直答不进模型，不编数；岗位闸：违例清单只给领导和运维。反例：今天到货、在途单、库存撑几天等有数的问法不被吞。
// 反证：撤在途接线、撤补货接线、撤违例岗位闸、撤年度进度，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  transit: ['cloudfunctions/ai/capq.js', "  if (CAP.transit.test(s)) return 'transit';", ""],
  repl: ['cloudfunctions/ai/capq.js', "  if (CAP.replenish.test(s)) return 'replenish';", ""],
  gate: ['cloudfunctions/ai/capq.js', "  violate: ['boss', 'admin'],", "  violate: ['boss', 'admin', 'sales', 'keeper', 'purchase'],"],
  adoptfp: ['cloudfunctions/ai/capq.js', "采(?!纳))", "采)"],
  year: ['cloudfunctions/ai/capq.js', "|(年度|全年|今年|本年|年内)[^，。？?]{0,3}(完成|达成)(进度|度|情况)", ""]
});
require('./load');
const CQ = require('../cloudfunctions/ai/capq.js');
const asst = require('../cloudfunctions/ai/assistant.js');
const data = require('../cloudfunctions/ai/data.js');
const T = '2026-11-12';
const bank = require('./ai_bank/leader179.json');
const qsOf = id => (bank.find(x => x.id === id).说法 || []).map(s => s.问句);
(async () => {
  const ask = (role, q) => CQ.answer({ me: { role, name: 'x' }, q, env: {}, asst, data, today: T, aiLogs: async () => [], aiRecent: async () => [] });
  const all = async (role, ids, want, re) => {
    for (const id of ids) for (const q of qsOf(id)) { const r = await ask(role, q); L.ok(r && r.id === want && re.test(r.text), `${want} 题${id} ${role}「${q}」→ ${r ? r.id + '：' + r.text.slice(0, 24) : '回原流程'}`); }
  };
  await all('boss', [149, 150, 152], 'goal', /没有录目标/);
  await all('boss', [151], 'replenish', /没有在途货量/);
  await all('boss', [45], 'transit', /没有在途货量/);
  await all('purchase', [47, 136], 'replenish', /没有在途货量/);
  await all('purchase', [140], 'transit', /没有在途货量/);
  await all('boss', [154, 155], 'violate', /没有留超额度发货/);
  await all('admin', [154, 155], 'violate', /没有留超额度发货/);
  // A2 同比：毛利、金额没有；145 无出货字样也是同比，同一句说明白
  await all('boss', [67, 145], 'yoy', /没有去年同期/);
  // 岗位闸：违例清单带额度款项口径，非领导运维回原流程（原流程有各自的拒答），不在这里露口径
  for (const role of ['sales', 'keeper', 'purchase']) { const r = await ask(role, '有没有超额度发货的'); L.ok(!r || r.id !== 'violate', '岗位闸 ' + role + ' 不答违例清单'); }
  // 有数的问法不被吞
  for (const q of ['AI建议被采纳了多少', 'AI的建议采纳了多少', '今天到货几车', '本月进货多少吨', '库存还能撑几天', '我名下在途计划', '在途单有几张', '今天进了多少吨', '价格还会涨吗', '本月计划完成率']) {
    const r = await ask('boss', q); L.ok(!r || !['transit', 'replenish', 'violate', 'goal'].includes(r.id), '不误吞：' + q + (r ? ' → ' + r.id : ''));
  }
  L.done(__filename, { transit: 1, repl: 1, gate: 1, year: 1, adoptfp: 1 });
})();
