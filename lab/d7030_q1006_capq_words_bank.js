// -*- coding: utf-8 -*-
// d7030 问1006（问197 选工具词表层＋题库期望订正）：
// A 组 capq 词表：「谁动了价格」归改数留痕 edit，「回款」归 recvLog；岗位闸不动；不误吞「谁没回款／未回款」。
// B 组 题库期望订正：33／63／129→getReconEx，38→getStockValue，43→getApprovalStats，148→getCustChange。
//   反证口径：现在的回答＝按工具说明（模型读到的 registry 描述）里写了该问法主题的那个工具；旧期望判它必红、新期望判它必绿。
//   判分只许更严：d4500 不改判法，仍要展开工具全中。
// 反证：撤 edit「谁动了」、撤 recvLog「回款」、把题库六条期望写回旧值，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  edit: ['cloudfunctions/ai/capq.js', '|谁动[^，。？?]{0,3}(价|数|吨|单价|日期)', ''],
  recv: ['cloudfunctions/ai/capq.js', '|到账|回款|回了|收了|收到)', '|到账|收了|收到)'],
  bank33: ['lab/ai_bank/leader179.json', '"期望": [\n   "getReconEx"\n  ],\n  "说法": [\n   {\n    "种类": "标准",\n    "问句": "账上库存和闻喜库', '"期望": [\n   "getStock"\n  ],\n  "说法": [\n   {\n    "种类": "标准",\n    "问句": "账上库存和闻喜库'],
  bank43: ['lab/ai_bank/leader179.json', '"getApprovalStats"', '"getFunnel"'],
  bank148: ['lab/ai_bank/leader179.json', '"getCustChange"', '"getShipTrend"'],
  bank38: ['lab/ai_bank/leader179.json', '"getStockValue"', '"getHolding"']
});
require('./load');
const CQ = require('../cloudfunctions/ai/capq.js');
const asst = require('../cloudfunctions/ai/assistant.js');
const data = require('../cloudfunctions/ai/data.js');
const bank = JSON.parse(L.fs.readFileSync(L.path.join(__dirname, 'ai_bank', 'leader179.json'), 'utf8'));
const qsOf = id => bank.find(x => x.id === id).说法.map(s => s.问句);
(async () => {
  const ask = (role, q) => CQ.answer({ me: { role, name: 'x' }, q, env: { orders: async () => [], ownOrders: async () => [], ledgerOrders: async () => [] }, asst, data, today: '2026-11-12', aiLogs: async () => [], aiRecent: async () => [] });
  // A1 谁动了价格
  for (const q of qsOf(157).concat(['谁动了指导价', '谁动了单价'])) { const r = await ask('boss', q); L.ok(r && r.id === 'edit' && !r.refused, 'A1 boss「' + q + '」→ edit'); }
  for (const role of ['sales', 'keeper', 'purchase']) { const r = await ask(role, '谁动了价格'); L.ok(r && r.refused, 'A1 岗位闸 ' + role + ' 仍硬拦'); }
  // A2 回款
  for (const q of qsOf(36).concat(['上周回款多少', '今天回款了吗'])) { const r = await ask('boss', q); L.ok(r && r.id === 'recvLog', 'A2 boss「' + q + '」→ recvLog'); }
  for (const q of ['谁没回款', '未回款有哪些', '谁动了我的奶酪', '价格动了吗']) { const r = await ask('boss', q); L.ok(!r || (r.id !== 'recvLog' && r.id !== 'edit'), 'A3 不误吞「' + q + '」'); }
  // B 题库期望订正
  const tl = asst.toolsFor('boss'), desc = n => (tl.find(t => t.name === n) || {}).description || '';
  const spec = [[[33, 63, 129], 'getReconEx', 'getStock', '对不上'], [[38], 'getStockValue', 'getHolding', '在库货值'], [[43], 'getApprovalStats', 'getFunnel', '批准、驳回几单'], [[148], 'getCustChange', 'getShipTrend', '客户数变化']];
  const judge = (exp, called) => exp.every(n => called.includes(n));
  spec.forEach(([ids, nw, old, topic]) => {
    L.ok(desc(nw).includes(topic) && !desc(old).includes(topic), 'B 说明里「' + topic + '」只在 ' + nw + '、不在 ' + old);
    const answer = [nw, old].filter(n => desc(n).includes(topic));   // 现在的回答：按说明认主题的那个工具
    ids.forEach(id => {
      const exp = bank.find(x => x.id === id).期望;
      L.ok(judge(exp, answer), 'B 题' + id + ' 期望 ' + exp.join('、') + ' 判现在的回答（' + answer.join('、') + '）绿');
      L.ok(!judge([old], answer), 'B 题' + id + ' 旧期望 ' + old + ' 判现在的回答必红');
    });
  });
  L.done(__filename, { edit: 1, recv: 1, bank33: 1, bank43: 1, bank148: 1, bank38: 1 });
})();
