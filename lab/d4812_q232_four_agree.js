// -*- coding: utf-8 -*-
// d4812 问232-⑦／问234-④ 数格、结论、出处、行数 四处一致，逐类钉死；不一致判错（verified=false、不亮已核对）。
// 类：出库、到货、入库批次、库存。每类：真链路答案必须一致；篡改任一处（数格吨、结论车数、出处单据、行数）必须判红。
const K = require('./d4810_kit');
const O = require('../cloudfunctions/ai/outfmt1031.js');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const clone = o => JSON.parse(JSON.stringify(o));
(async () => {
  const from = K.d(40), to = K.d(0);
  const classes = [
    ['出库', '闻喜库一共出了多少货，列出明细', [{ call: 'getOutbound', args: { warehouse: '闻喜库' } }, { say: '共出 2 车、50 吨。' }, { say: '共出 2 车、50 吨。' }]],
    ['到货', '一共进了几车货，列出明细', [{ call: 'getArrivals', args: { from, to } }, { say: '到货 3 车、190 吨。' }, { say: '到货 3 车、190 吨。' }]],
    ['入库批次', '入库批次有哪些', [{ call: 'getInboundBatches', args: { from, to } }, { say: '共 3 批。' }, { say: '共 3 批。' }]],
    ['库存', '库存还有多少', [{ call: 'getStock', args: {} }, { say: '库存 140 吨。' }, { say: '库存 140 吨。' }]]
  ];
  const got = {};
  for (const c of classes) {
    const x = await K.ask('o-ad', c[1], c[2]); const dt = (x.r && x.r.data) || {}; got[c[0]] = dt;
    const a = O.audit(dt, null);
    console.log('【' + c[0] + '】' + String(dt.text || '').slice(0, 90).replace(/\n/g, ' | ') + ' 行' + (dt.table || []).length + ' 格' + JSON.stringify((dt.cells || []).map(z => z.k + '=' + z.v)).slice(0, 160) + ' verified=' + dt.verified);
    ok(a.length === 0, c[0] + '：数格、结论、出处、行数一致 ' + JSON.stringify(a));
    ok(!dt.consistBad, c[0] + '：未被收口判错');
  }
  // ---- 反证：篡改任一处判红 ----
  const o = got['出库'];
  const hasCell = (o.cells || []).some(c => /^(发货|出库)（吨）$/.test(c.k));
  const hasRows = (o.table || []).length > 0;
  ok(hasRows, '出库：有明细行可供对账');
  const t1 = clone(o); (t1.cells || []).forEach(c => { if (/^(发货|出库)（吨）$/.test(c.k)) c.v = '999.000'; });
  ok(!hasCell || O.audit(t1, null).length > 0, '反证①：数格吨被改成 999.000 判红');
  const t2 = clone(o); t2.text = String(t2.text).replace(/(\d+)\s*车/, '99 车');
  ok(O.audit(t2, null).length > 0, '反证②：结论车数被改成 99 车判红 ' + String(t2.text).slice(0, 30));
  const t3 = clone(o); t3.table = t3.table.slice(0, 1);
  ok(O.audit(t3, null).length > 0, '反证③：表格行数少一行判红');
  const t4 = clone(o); if (t4.table[0]) { Object.keys(t4.table[0]).forEach(k => { if (/吨/.test(k)) t4.table[0][k] = '888.000'; }); }
  ok(O.audit(t4, null).length > 0, '反证④：表格吨列被改判红');
  const t5 = clone(o); if (t5.csrc) { Object.keys(t5.csrc).forEach(k => { if (Array.isArray(t5.csrc[k]) && t5.csrc[k].length) t5.csrc[k] = t5.csrc[k].slice(0, 1); }); }
  ok(!o.csrc || O.audit(t5, null).length > 0, '反证⑤：出处少一张单判红');
  const t6 = clone(o); const t6o = O.sweep(Object.assign(t6, { verified: true, chk: { ok: 1 } }, { text: '共 99 车、50.000 吨。' }), null);
  ok(t6o.verified === false && !t6o.chk && t6o.consistBad && t6o.consistBad.length > 0, '出口：不一致 → verified=false、撤已核对、带问题清单');
  const t7 = O.sweep(Object.assign(clone(o), { verified: true }), null);
  ok(t7.verified === true, '出口：一致的回答 verified 不被动');
  // 各类各自的反证
  const ar = clone(got['到货']); ar.text = ar.text.replace(/(\d+)\s*车/, '9 车');
  ok(O.audit(ar, null).length > 0, '到货：结论车数与行数不一致判红');
  const ar2 = clone(got['到货']); ar2.text = ar2.text.replace(/190\.000/, '19.000');
  ok(O.audit(ar2, null).length > 0, '到货：结论吨数与表格吨合计不一致判红');
  const bt = clone(got['入库批次']); bt.text = '共 9 批。';
  ok(O.audit(bt, null).length > 0, '入库批次：结论批数与行数不一致判红');
  const st = clone(got['库存']); st.cells.forEach(c => { c.v = '1.000'; });
  ok(O.audit(st, null).length > 0, '库存：数格在库吨与表格不一致判红');
  const st2 = clone(got['库存']); st2.table[0]['在库吨'] = '14.000';
  ok(O.audit(st2, null).length > 0, '库存：表格在库吨被改，与数格不一致判红');
  // 被截断（more.total > 行数）时，行数按 total 对结论
  const t8 = clone(o); t8.text = '共 30 车、50.000 吨。'; t8.cells = [];
  ok(O.audit(t8, { total: 30, shown: 20 }).filter(z => /车/.test(z)).length === 0, '截断：行数取 more.total 对结论车数');
  console.log(bad ? 'FAIL ' + bad : '全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('EXC', e && e.stack || e); process.exit(2); });
