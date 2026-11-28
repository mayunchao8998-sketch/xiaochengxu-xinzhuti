// -*- coding: utf-8 -*-
// d3405 · 问088 L062：每条前加一句背景（适用谁、口径、生效），背景只参与检索，回答和引用只取正文。
const L = require('./lib_d313x');
L.mutate({
  body_leak: ['cloudfunctions/ai/ragsrc.js', 'return { id: e.id, ctx: e.ctx || \'\', body: String(e.body)', 'return { id: e.id, ctx: e.ctx || \'\', body: String((e.ctx ? e.ctx + \'。\' : \'\') + e.body)'],
  ctx_off: ['cloudfunctions/ai/ragsrc.js', "const search = (e.ctx ? e.ctx + '。' : '') + e.body;", 'const search = e.body;']
});
require('./load');
const R = require('../cloudfunctions/ai/ragsrc.js'), P = require('../cloudfunctions/ai/policy.js');
const idx = R.buildIndex([{ id: 'A', ctx: '适用岗位：矿山统计；生效：长期有效', body: '吨位按过磅单算。' }, { id: 'B', ctx: '适用岗位：财务', body: '付款按月结算。' }]);
const h = R.search(idx, '矿山统计怎么算', { k: 3 });
L.ok(h.length === 1 && h[0].id === 'A', '1 背景里的词能把条目搜出来（正文里没有「矿山」）');
L.ok(h[0].body === '吨位按过磅单算。' && R.kbText(h) === '· 吨位按过磅单算。', '2 回答只取正文，背景一个字不进');
L.ok(P.find({ role: 'boss' }, '额度只给谁').every(x => x.text.indexOf('适用岗位') < 0), '3 口径库命中项的 text 不带背景句');
L.ok(/适用岗位：领导、运维/.test(P.ctxOf(P.ENTRIES[4])), '4 背景句由岗位表生成，不手写');
L.done(__filename, { body_leak: 1, ctx_off: 1 });
