// -*- coding: utf-8 -*-
// d4810 问234-⑥ 金额格式整类钉死：元＝2 位小数＋千分位；吨、万元＝3 位小数。正文、数格、表格、半屏（文稿 brief、晨会 morning）一起核；
// 反证：把任意一处弄坏，核数器必须判红。
const K = require('./d4810_kit');
const O = require('../cloudfunctions/ai/outfmt1031.js');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
// 一个回答里所有出口位置的格式问题
function all(dt) {
  const p = [];
  O.auditText(dt.text).forEach(x => p.push('正文 ' + x));
  O.auditCells(dt.cells, '数格').forEach(x => p.push(x));
  O.auditTable(dt.table).forEach(x => p.push(x));
  const b = dt.brief; if (b && Array.isArray(b.secs)) b.secs.forEach((s, i) => { O.auditCells(s.cells, '半屏' + i).forEach(x => p.push(x)); O.auditTable(s.tbl || []).forEach(x => p.push('半屏表 ' + x)); (s.text ? O.auditText(s.text) : []).forEach(x => p.push('半屏文 ' + x)); });
  const m = dt.morning; if (m && Array.isArray(m.items)) m.items.forEach((it, i) => { O.auditCells(it.cells, '晨会' + i).forEach(x => p.push(x)); });
  return p;
}
(async () => {
  // ---- 单元：正文 ----
  const t = O.moneyText('售价 3320 元，区间 3300-3400 元/吨，共 12.5 吨，毛利 12.3 万元，货款 1234567.5 元，单号 SJTH-202609-001，规格 Φ16×9000，折合 0.5 元');
  console.log(t);
  ok(/3,320\.00 元/.test(t) && /3,300\.00-3,400\.00 元\/吨/.test(t) && /12\.500 吨/.test(t) && /12\.300 万元/.test(t) && /1,234,567\.50 元/.test(t) && /0\.50 元/.test(t), '正文：元 2 位千分位、吨万元 3 位');
  ok(/SJTH-202609-001/.test(t) && /Φ16×9000/.test(t), '正文：单号规格里的数不动');
  ok(O.moneyText(t) === t, '正文：格式化幂等');
  ok(O.auditText(t).length === 0, '核数器：格式化后的正文零问题');
  // ---- 反证：弄坏任一处就红 ----
  [['元少两位', '货款 3320 元'], ['元缺千分位', '货款 3320.00 元'], ['吨两位', '共 12.50 吨'], ['吨整数', '共 12 吨'], ['万元两位', '毛利 12.30 万元'], ['区间一端坏', '3,300.00-3400 元/吨']].forEach(c => {
    ok(O.auditText(c[1]).length > 0, '反证（' + c[0] + '）：核数器判红');
  });
  ok(O.auditCells([{ k: '货款（元）', v: '3320' }], 'x').length > 0, '反证：数格元缺格式判红');
  ok(O.auditCells([{ k: '发货（吨）', v: '12.5' }], 'x').length > 0, '反证：数格吨缺位判红');
  ok(O.auditCells([{ k: '毛利（万元）', v: '12.3' }], 'x').length > 0, '反证：数格万元缺位判红');
  ok(O.auditTable([{ 售价: '3320', 吨: '12.5' }]).length > 0, '反证：表格元吨缺格式判红');
  ok(O.auditCells([{ k: '货款（元）', v: '3,320.00' }, { k: '发货（吨）', v: '12.500' }, { k: '毛利（万元）', v: '12.300' }, { k: '发货（车）', v: '2' }], 'x').length === 0, '好数格零问题（车不套格式）');
  // ---- 出口收口：坏格式经 sweep 修正 ----
  const dt = O.sweep({ text: '货款 3320 元，共 12.5 吨。', cells: [{ k: '货款（元）', v: '1234567.5' }, { k: '发货（吨）', v: '12.5' }], table: [{ 单号: 'A', 吨: '12.5', 售价: '3320' }], brief: { secs: [{ cells: [{ k: '毛利（万元）', v: '12.3' }] }] }, morning: { items: [{ cells: [{ label: '货款（元）', value: '3320' }] }] } });
  ok(all(dt).length === 0, '出口收口：正文、数格、表格、半屏、晨会 一起修齐 ' + JSON.stringify(all(dt)));
  ok(dt.morning.items[0].cells[0].value === '3,320.00', '晨会 label/value 形态也格式化');
  // ---- 整链：几类真问法，所有出口位置零问题 ----
  const from = K.d(40), to = K.d(0);
  const cases = [
    ['o-ad', '一共进了几车货', [{ call: 'getArrivals', args: { from, to } }, { say: '到货 3 车、190 吨。' }, { say: '到货 3 车、190 吨。' }]],
    ['o-ad', '闻喜库一共出了多少货', [{ call: 'getOutbound', args: { warehouse: '闻喜库' } }, { say: '共出 2 车、50 吨，货款 1650000 元。' }, { say: '共出 2 车、50 吨，货款 1650000 元。' }]],
    ['o-ad', '库存还有多少', [{ call: 'getStock', args: {} }, { say: '库存 100 吨。' }, { say: '库存 100 吨。' }]],
    ['o-ad', '入库批次', [{ call: 'getInboundBatches', args: { from, to } }, { say: '共 3 批。' }, { say: '共 3 批。' }]]
  ];
  for (const c of cases) {
    const x = await K.ask(c[0], c[1], c[2]);
    const dt2 = (x.r && x.r.data) || {};
    const p = all(dt2);
    console.log('【' + c[1] + '】' + String(dt2.text || '').slice(0, 120).replace(/\n/g, ' | '));
    ok(p.length === 0, c[1] + '：正文、数格、表格、半屏零格式问题 ' + JSON.stringify(p.slice(0, 3)));
  }
  console.log(bad ? 'FAIL ' + bad : '全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('EXC', e && e.stack || e); process.exit(2); });
