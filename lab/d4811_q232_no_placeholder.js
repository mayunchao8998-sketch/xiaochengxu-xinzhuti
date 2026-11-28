// -*- coding: utf-8 -*-
// d4811 问232-⑨ 占位整类：回答正文和数格里缺项整项不出（不写「—」「未取到」），只有表格单元格缺值写「—」。
// 反证：把占位放回任一出口位置，核对器必须判红。
const K = require('./d4810_kit');
const O = require('../cloudfunctions/ai/outfmt1031.js');
const fs = require('fs');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const holdIn = dt => {
  const p = [];
  if (O.placeholderIn(dt.text)) p.push('正文占位');
  (dt.cells || []).forEach(c => { if (O.isMissing(c.v)) p.push('数格占位 ' + c.k); });
  const b = dt.brief; if (b && b.secs) b.secs.forEach((s, i) => (s.cells || []).forEach(c => { if (O.isMissing(c.v)) p.push('半屏数格占位 ' + i + c.k); }));
  const m = dt.morning; if (m && m.items) m.items.forEach((it, i) => (it.cells || []).forEach(c => { if (O.isMissing(c.value)) p.push('晨会占位 ' + i + c.label); }));
  return p;
};
(async () => {
  // ---- 单元 ----
  const cases = [
    ['小句', '发货 2 车，运费 —，共 50.000 吨。', '发货 2 车，共 50.000 吨。'],
    ['整句', '先说结论。毛利 — 万元。再说一句。', '先说结论。再说一句。'],
    ['未取到', '共 3 车，库龄未取到。', '共 3 车。'],
    ['破折号不动', '这是说明——不是占位。', '这是说明——不是占位。'],
    ['区间不动', '价格 3300-3400 元，2026-09-01 至 2026-09-20。', '价格 3300-3400 元，2026-09-01 至 2026-09-20。']
  ];
  cases.forEach(c => ok(O.dropDash(c[1]) === c[2], '正文（' + c[0] + '）：' + O.dropDash(c[1])));
  const cf = O.cellsFix([{ k: '发货（吨）', v: '12.5' }, { k: '运费（元）', v: '—' }, { k: '库龄', v: '未取到' }, { k: '空', v: '' }, { label: '货款（元）', value: '—' }]);
  ok(cf.length === 1 && cf[0].v === '12.500', '数格：缺项整格不出，有值的留 ' + JSON.stringify(cf));
  const tb = [{ 单号: 'A', 吨: '1', 运费: '', 车: null, 备注: '未取到' }]; O.tableFix(tb);
  ok(tb[0].运费 === '—', '表格：空串也写「—」（审核裁定-1）'); ok(tb[0].车 === '—' && tb[0].备注 === '—', '表格：缺值统一写「—」 ' + JSON.stringify(tb[0]));
  // ---- 反证 ----
  ok(O.placeholderIn('运费 — 元'), '反证：正文有占位判红'); ok(O.placeholderIn('库龄未取到'), '反证：正文「未取到」判红');
  ok(holdIn({ text: 'x', cells: [{ k: 'a', v: '—' }] }).length === 1, '反证：数格有占位判红');
  ok(holdIn({ text: 'x', morning: { items: [{ cells: [{ label: 'a', value: '—' }] }] } }).length === 1, '反证：晨会数格有占位判红');
  ok(holdIn({ text: 'x', brief: { secs: [{ cells: [{ k: 'a', v: '' }] }] } }).length === 1, '反证：半屏数格有占位判红');
  // ---- 源头：研判数格取不到的格整格不出 ----
  const jx = fs.readFileSync(__dirname + '/../cloudfunctions/ai/judgex.js', 'utf8');
  ok(/r\.cells = r\.cells\.filter/.test(jx), '源头：judgex 取不到的格整格过滤');
  // ---- 整链：模型答里夹占位，下发的回答不带 ----
  const from = K.d(40), to = K.d(0);
  const scripts = [
    ['一共进了几车货', [{ call: 'getArrivals', args: { from, to } }, { say: '到货 3 车、190 吨，运费 —，毛利 — 万元。' }, { say: '到货 3 车、190 吨，运费 —，毛利 — 万元。' }]],
    ['闻喜库一共出了多少货', [{ call: 'getOutbound', args: { warehouse: '闻喜库' } }, { say: '共出 2 车、50 吨，库龄未取到。' }, { say: '共出 2 车、50 吨，库龄未取到。' }]],
    ['库存还有多少', [{ call: 'getStock', args: {} }, { say: '库存 140 吨，均价 —。' }, { say: '库存 140 吨，均价 —。' }]]
  ];
  for (const s of scripts) {
    const x = await K.ask('o-ad', s[0], s[1]); const dt = (x.r && x.r.data) || {};
    console.log('【' + s[0] + '】' + String(dt.text || '').slice(0, 100).replace(/\n/g, ' | '));
    ok(holdIn(dt).length === 0, s[0] + '：下发的正文、数格零占位 ' + JSON.stringify(holdIn(dt)));
  }
  console.log(bad ? 'FAIL ' + bad : '全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('EXC', e && e.stack || e); process.exit(2); });
