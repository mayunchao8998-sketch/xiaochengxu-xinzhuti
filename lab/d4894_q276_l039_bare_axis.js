// -*- coding: utf-8 -*-
// d4894 问276 L039（审核裁定 10-31）：无上文的裸时间追问（「那前天呢」）不许只反问，按岗位默认口径先查再答，首句写明口径。
// 默认口径表 6 处：领导、运维、库管、采购→到货；业务经理→我的销售；客户→我的计划。有上文的不走这条。
// 反证：D4894_MUT=nolead → 红（不补口径、不改问句）。末行「共 N 项，通过 M，失败 K」。
const MUT = process.env.D4894_MUT || '';
const Module = require('module');
if (MUT === 'nolead') {
  const orig = Module.prototype._compile;
  Module.prototype._compile = function (c, f) {
    if (/carry219\.js$/.test(f)) c = c.replace('function bareAxis(q, history, role) {', 'function bareAxis(q, history, role) { return null;');
    return orig.call(this, c, f);
  };
}
const C = require('../cloudfunctions/ai/carry219.js');
const { ai, as, seed, fake } = require('./d2050_common');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
(async () => {
  const want = { boss: ['前天到货多少', '按到货算：'], admin: ['前天到货多少', '按到货算：'], keeper: ['前天到货多少', '按到货算：'], purchase: ['前天到货多少', '按到货算：'], sales: ['前天我的销售有多少', '按我的销售算：'], guest: ['前天我的提货计划有哪些', '按我的计划算：'] };
  Object.keys(want).forEach(r => { const b = C.bareAxis('那前天呢', [], r); ok(b && b.q === want[r][0] && b.lead === want[r][1], '①' + r + ' 口径 ' + (b && b.lead)); });
  ok(Object.keys(C.AXIS).length === 6, '②口径表 6 处（闻喜库无 AI 不列）');
  ok(C.bareAxis('那前天呢', [{ role: 'user', content: '甲家上周发货多少' }], 'boss') === null, '③有上文不走默认口径');
  ok(C.bareAxis('前天到货多少', [], 'boss') === null, '④完整问句不动');
  ok(C.bareAxis('那前天呢', [], 'wenxi') === null, '⑤闻喜库不动');
  const run = async (uid, q) => {
    seed(() => {}); as(uid); const rec = {}; fake([{ call: 'getArrivals', args: {} }, { say: '前天到货 2 车。' }, { say: '好的。' }], rec);
    const r = await ai.main({ action: 'assistant', question: q, history: [] });
    const msgs = (rec.last && rec.last.messages) || [];
    return { text: String((r.data && r.data.text) || ''), user: [].concat(msgs).reverse().find(m => m.role === 'user') };
  };
  let x = await run('o-bT', '那前天呢');
  ok(/^按到货算：/.test(x.text) && x.user && /前天到货多少/.test(String(x.user.content)), '⑥领导：模型看到「前天到货多少」，首句「按到货算：」（' + x.text.slice(0, 20) + '）');
  x = await run('o-k', '那前天呢');
  ok(/^按到货算：/.test(x.text), '⑦库管：首句口径');
  x = await run('o-bT', '那前天呢');
  ok(x.text.indexOf('按到货算：按到货算：') < 0, '⑧口径不重复');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
