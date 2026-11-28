// -*- coding: utf-8 -*-
// d3886 问167：研判充分度——研判输出不含「若」开头的假设句，含至少一组对比数格、一个带数的风险点、一条指向具体岗位的建议
// 只走离线桩和脚本化假模型，不调真模型、不碰密钥
const { ai, asst, S, as, d, seed, fake } = require('./d2050_common');
const JX = require('../cloudfunctions/ai/judgex.js');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
function mkSeed() {
  seed(S2 => {
    S2.users.push({ _id: 'ad', _openid: 'o-ad', name: '运维', role: 'admin', status: 'active', phoneVerified: true });
    for (let i = 1; i <= 25; i++) S2.orders.push({ _id: 'in' + (10 + i), code: 'RK-' + (10 + i), mode: 'in', voided: false, date: d(i), party: '山西建龙实业', truck: '晋M' + (10000 + i), totalWeight: 30 + i % 7, verified: true, settleStatus: 'settled',
      items: [{ spec: 'Φ16×9000', weight: 30 + i % 7, pieces: 12, settled: true, costPrice: 3000, costAmount: (30 + i % 7) * 3000 }] });
    for (let i = 1; i <= 25; i++) S2.orders.push({ _id: 'ou' + i, code: 'SJTH-' + (10 + i), mode: 'out', wxStatus: 'done', voided: false, date: d(i), party: '甲客户有限公司', truck: '晋A' + (10000 + i), salesOpenid: 'o-sA', salesManager: '业务甲', channel: 'external',
      saleSettleStatus: 'settled', saleInvoiceStatus: 'none', payStatus: 'unpaid', totalWeight: 20 + i % 5, totalSale: (20 + i % 5) * 3300, items: [{ spec: 'Φ16×9000', weight: 20 + i % 5, pieces: 8, salePrice: 3300, saleAmount: (20 + i % 5) * 3300 }] });
  });
}
const HYP = /(^|[。！？；\n])\s*(理由[:：]\s*)?(若|如果|假如|倘若|要是)/;
// 域 → 假模型调的工具、参数、带假设句的一句话（模拟线上模型的「偏少＋若……」）
const DOM = {
  arrivals: ['getArrivals', () => ({ date: d(1) }), '单日到货偏少，进货节奏慢。理由：若近几日日均出库高于这个数，库存会往下走。'],
  outbound: ['getOutbound', () => ({}), '出库偏慢，建议关注。若下周还是这样，库存会积压。'],
  sales: ['getSales', () => ({}), '销售偏弱。理由：如果客户不提货，销售额上不去。'],
  stock: ['getStock', () => ({}), '库存偏紧。假如出库加快，会断货。'],
  margin: ['getMargin', () => ({}), '毛利偏低。要是价差再缩，就亏了。'],
  unbilled: ['getUnbilled', () => ({}), '未开票偏多。倘若迟迟不开，回款会拖。'],
  customer: ['getCustOverview', () => ({ party: '甲客户有限公司' }), '该客户提货偏少。如果继续下滑，要关注。']
};
// 研判充分度题取自考题库 lab/aieval/cases_leader.js 里 dp 标记的 14 题（问句各异、七个域各两题）
const CASES = require('./aieval/cases_leader.js').filter(r => r.dp).map(r => [r.q, DOM[r.dp][0], DOM[r.dp][1], DOM[r.dp][2], r.role]);
(async () => {
  // 单元：stripHyp 只剔假设句，不动其他
  const s0 = '单日到货偏少。理由：若近几日日均出库高于这个数，库存会往下走。\n建议：找物采。';
  ok(!HYP.test(JX.stripHyp(s0)) && /单日到货偏少/.test(JX.stripHyp(s0)) && /建议：找物采/.test(JX.stripHyp(s0)), 'stripHyp 剔假设句、留其余');
  ok(JX.hasHyp(s0) && !JX.hasHyp('库存在降。'), 'hasHyp 判定');
  for (const [q, tool, args, say, role] of CASES) {
    mkSeed(); const rc = {};
    // 工具说明按需展开（089-6-04）：没展开的工具第一次调用会收到「请重新调用」，脚本要像真模型一样重调一次
    const again = { fn: p => { const lastTool = p.messages.filter(m => m.role === 'tool').pop(); return lastTool && /重新调用/.test(String(lastTool.content)) ? { call: tool, args: args() } : { say: say }; } };
    fake([{ call: tool, args: args() }, again, again, { say: say }], rc);
    as(role === 'boss' ? 'o-bT' : 'o-ad');
    const r = await ai.main({ action: 'assistant', question: q });
    const text = String((r.data && r.data.text) || ''), cells = (r.data && r.data.cells) || [];
    const dump = '【' + q + '】';
    ok(r.ok, dump + '回答成功');
    ok(!HYP.test(text), dump + '无「若」开头假设句');
    const cmp = cells.filter(c => /日均|上周|上月|上期|前 30|同期|环比|同比|可撑|缺口|占比/.test(c.k));
    ok(cells.length >= 2 && cmp.length >= 1, dump + '含对比数格（' + cmp.length + ' 项）');
    ok(/风险[:：][^\n]*\d/.test(text), dump + '风险点带数');
    ok(/建议[:：][^\n]*(物采|采购|业务经理|财务|领导|库管|运维|销售)/.test(text), dump + '建议指向具体岗位');
    cells.forEach(c => { if (/（吨）/.test(c.k) && !/^-?\d+\.\d{3}$/.test(c.v)) ok(false, dump + '吨须 3 位：' + c.k + '=' + c.v); });
  }
  // 非研判句、拒答不补
  mkSeed(); let rc = {}; fake([{ call: 'getArrivals', args: { date: d(1) } }, { say: '昨天到货 1 车。' }], rc);
  as('o-ad');
  let r = await ai.main({ action: 'assistant', question: '昨天到了几车' });
  ok(r.ok && !/风险[:：]/.test(String(r.data.text)), '纯查数句不硬补研判');
  console.log(bad ? '红 ' + bad : 'd3886 全绿');
  process.exit(bad ? 1 : 0);
})();
