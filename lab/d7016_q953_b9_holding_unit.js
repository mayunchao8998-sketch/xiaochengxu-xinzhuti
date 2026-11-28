// -*- coding: utf-8 -*-
// d7016 问953-B9 getHolding 带 unit：集采、本部寄存货的库龄（按所点单位的寄存账取数，不给自营数）；越权单位拒；工具说明写明「系统没有寄存超期标准」。
// 反证：撤掉工具的 unit 参数、撤掉按单位换账、撤掉单位越权闸、撤掉说明里的「没有超期标准」，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  param: ['cloudfunctions/ai/assistant.js', "properties: { spec: SPEC, unit: UNIT_P } } },", "properties: { spec: SPEC } } },"],   // 问1091-17 审核裁：锚点改到现行 UNIT_P 写法，撤修仍须变红
  swap: ['cloudfunctions/ai/assistant.js', "['outbound', 'arrivals', 'inboundBatches', 'exportFile'].indexOf(intent) < 0) {", "['outbound', 'arrivals', 'inboundBatches', 'exportFile', 'holding'].indexOf(intent) < 0) {"],
  gate: ['cloudfunctions/ai/tools239.js', "  if (ledgerUnit) return { ok: false };\n  if (require('./bookgate.js')", "  if (ledgerUnit) return { ok: true };\n  if (require('./bookgate.js')"],
  doc: ['cloudfunctions/ai/assistant.js', "系统没有「寄存超期」的天数标准，问超期只给库龄天数，不判超没超", "问超期就判超没超"]
});
const { ai, asst, S, as, d, seed, fake } = require('./d2050_common');
const U = (id, name, role, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: name, role: role, status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }, extra || {});
const it = (w, extra) => Object.assign({ spec: 'Φ16×9000', weight: w, pieces: 1, costPrice: 3000, costAmount: w * 3000 }, extra || {});
function mk() {
  seed(S2 => {
    S2.users.push(U('ad', '运维', 'admin'), U('jc', '集采业务', 'sales', { orgUnit: '集采分公司' }));
    S2.orders = [
      { _id: 'i1', code: 'RK-1', mode: 'in', voided: false, date: d(20), warehouse: '闻喜一库', truck: '晋M00001', verified: true, items: [it(200)], totalWeight: 200 },
      { _id: 'c2', code: 'JC-IN1', mode: 'in', voided: false, date: d(40), stockOwner: '集采分公司', salesOpenid: 'o-jc', warehouse: '闻喜一库', truck: '晋B22222', totalWeight: 60, items: [it(60)] },
      { _id: 'b2', code: 'BB-IN1', mode: 'in', voided: false, date: d(70), stockOwner: '物资贸易总部', truck: '晋C22222', totalWeight: 30, items: [it(30)] }
    ];
  });
}
// 只看正文、表和模型收到的工具结果；出处 rsrc 另算（换账后出处仍按调用人自营账匹配，已有行为，见回执）
async function ask(who, q, script) { mk(); as(who); const rec = {}; fake(script, rec); const r = await ai.main({ action: 'assistant', question: q }); const dt = (r && r.data) || {}; return { r, t: String(dt.text || '') + '\n' + JSON.stringify(dt.table || []) + '\n' + rec.seen.join('\n') } }
(async () => {
  let x = await ask('o-ad', '寄存货库龄多少', [{ call: 'getHolding', args: { unit: '集采分公司' } }, { say: '好。' }]);
  L.ok(/60\.000/.test(x.t) && /40 天/.test(x.t) && !/200\.000/.test(x.t), '1 运维带 unit=集采：在库 60 吨、库龄 40 天，没有自营的 200 吨：' + x.t.slice(0, 300));
  x = await ask('o-ad', '寄存的货库龄多少', [{ call: 'getHolding', args: { unit: '物资贸易总部' } }, { say: '好。' }]);
  L.ok(/30\.000/.test(x.t) && /70 天/.test(x.t) && !/200\.000|60\.000/.test(x.t), '2 带 unit=本部：只见本部 30 吨、70 天');
  x = await ask('o-ad', '在库库龄', [{ call: 'getHolding', args: {} }, { say: '好。' }]);
  L.ok(/200\.000/.test(x.t) && !/60\.000/.test(x.t), '3 不带 unit：本公司自营账，不混入寄存账');
  x = await ask('o-jc', '贸易分公司库龄', [{ call: 'getHolding', args: { unit: '贸易分公司' } }, { say: '好。' }]);
  L.ok(/看不了/.test(x.t) && !/200\.000/.test(x.t), '4 集采业务问贸易分公司：拒，不见自营数');
  x = await ask('o-jc', '集采库龄', [{ call: 'getHolding', args: { unit: '物资贸易总部' } }, { say: '好。' }]);
  L.ok(/看不了/.test(x.t) && !/30\.000/.test(x.t), '5 集采业务问本部：拒');
  const T = asst.TOOLS.getHolding, KW = require('../cloudfunctions/ai/toolsel.js').KW.getHolding;
  L.ok(T && T.parameters.properties.unit && /系统没有「寄存超期」的天数标准/.test(T.description) && ['寄存货放得最久', '哪些货超期了'].every(s => KW.test(s)), '6 工具有 unit 参数，说明写明没有超期标准，选工具词表命中');
  L.done(__filename, { param: 1, swap: 1, gate: 1, doc: 1 });
})();
