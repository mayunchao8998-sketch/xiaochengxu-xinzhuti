// -*- coding: utf-8 -*-
// d7999n · 问1299-03／04：成本利润（批次盈亏、单笔毛利、计划保底价、对账）、计划检查不再写死自营，按所选账收单；
//   计划盈亏 planPl4 不传账本按计划自己的账算，集采、本部计划不再落「待核」。三家混货桩 × 三家，别家货主出现 0 次；每条配反证。
const fs = require('fs');
const SRC = fs.readFileSync(__dirname + '/../cloudfunctions/api/index.js', 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const body = (t, head, len) => { const i = t.indexOf(head); return i < 0 ? '' : t.slice(i, i + (len || 6000)); };
const fnBody = (t, name) => { const i = t.search(new RegExp('(async )?function ' + name + '\\(')); if (i < 0) return ''; const j = t.slice(i + 10).search(/\n(async )?function /); return t.slice(i, j < 0 ? undefined : i + 10 + j); };
const check = (t) => {
  const r = [];
  r.push(['03a qBatchPnl 按所选账收单', /async function actQBatchPnl[\s\S]{0,1500}?filter\(ownBook\(me\)\)/.test(t) && !/orders0\.filter\(selfOwned\)/.test(t)]);
  r.push(['03b qOrderGross 单据与配次都按所选账', /!ownBook\(me\)\(o\)/.test(t) && /getAllOrders\(\{ voided: _\.neq\(true\) \}\)\)\.filter\(ownBook\(me\)\)/.test(t) && !/!selfOwned\(o\) \|\| \(o\.mode !== 'out'/.test(t)]);
  r.push(['03c qPlanFloor 按所选账并把账传给层引擎', /actQPlanFloor[\s\S]{0,1400}?filter\(ownBook\(me\)\)[\s\S]{0,200}?stockLayers\(allOrd, prices, beijingToday\(\), bookOfMe\(me\)\)/.test(t)]);
  r.push(['03d 看板对账按所选账', /sharedOrdersCopy\(pre\)\)\.filter\(ownBook\(me\)\)/.test(t)]);
  r.push(['04a planPl4 不传账本按计划自己的账', /const ow = String\(owner !== undefined && owner !== null \? owner : \(\(p && p\.stockOwner\) \|\| ''\)\)/.test(t)]);
  r.push(['04b planPl4 自营也按账收窄、库龄只算本账', /const bookOrd = \(selfOrders \|\| \[\]\)\.filter\(inBook\)/.test(t) && /hold = unitScope\(me\) \? PLPL\.holdBands\(PRICE\.holdDaysOf\(bookOrd\)\)/.test(t)]);
  r.push(['04c 计划检查、审批卡取全量单不再只留自营', !/selfOrd = orders\.filter\(function \(o\) \{ return selfOwned\(o\)/.test(t) && !/const ao = \(await getAllOrders\([^\n]*\)\)\.filter\(selfOwned\)/.test(t)]);
  r.push(['05a 总览提醒（inventory 条）按所选账', /remind_stock\.js'\), orders = [^\n]*filter\(ownBook\(me\)\)/.test(t)]);
  const ob = fnBody(t, 'ownedBy');
  r.push(['00 ownedBy／ownBook 在', /function ownedBy\(book\)/.test(t) && /function ownBook\(me\) \{ return ownedBy\(bookOfMe\(me\)\); \}/.test(t) && ob.length > 0]);
  return r;
};
console.log('\n【d7999n 问1299-03／04 按账收单】');
check(SRC).forEach(x => ok(x[1], x[0]));
// 运行时：ownedBy 三家混货桩
const m = SRC.match(/function ownedBy\(book\) \{[^\n]*\n/);
const ownedBy = new Function(m[0] + 'return ownedBy;')();
const orders = [{ stockOwner: '' }, {}, { stockOwner: '集采分公司' }, { stockOwner: '物资贸易总部' }, { stockOwner: '物资贸易总部' }];
ok(orders.filter(ownedBy('')).length === 2 && orders.filter(ownedBy('集采分公司')).length === 1 && orders.filter(ownedBy('物资贸易总部')).length === 2, '06 三家混货桩：自营 2、集采 1、本部 2，互不串');
ok(orders.filter(ownedBy('集采分公司')).every(o => o.stockOwner === '集采分公司'), '07 集采账里别家货主出现 0 次');
// 反证
const muts = [
  ['qBatchPnl 改回 selfOwned', t => t.replace('orders0.filter(ownBook(me))', 'orders0.filter(selfOwned)')],
  ['qOrderGross 改回 selfOwned', t => t.replace('!ownBook(me)(o) || (o.mode', '!selfOwned(o) || (o.mode')],
  ['qPlanFloor 改回 selfOwned', t => t.replace("mode: _.in(['in', 'out']) })).filter(ownBook(me));   // 问1299-03：按所选账", "mode: _.in(['in', 'out']) })).filter(selfOwned);")],
  ['planPl4 去掉按计划账默认', t => t.replace("(p && p.stockOwner) || ''))", "'')) ")],
  ['planPl4 自营不收窄', t => t.replace('(selfOrders || []).filter(inBook);', 'selfOrders;')],
  ['计划检查改回只留自营', t => t.replace("selfOrd = orders.filter(function (o) { return o.mode === 'in' || o.mode === 'out'; });", "selfOrd = orders.filter(function (o) { return selfOwned(o) && (o.mode === 'in' || o.mode === 'out'); });")],
  ['对账改回 selfOwned', t => t.replace("sharedOrdersCopy(pre)).filter(ownBook(me));", 'sharedOrdersCopy(pre)).filter(selfOwned);')],
];
muts.forEach(x => { const t2 = x[1](SRC); const red = t2 === SRC ? false : check(t2).some(y => !y[1]); ok(red, '反证 ' + x[0] + ' → 必红'); });
console.log(bad ? '\n❌ ' + bad + ' 条未过' : '\n✓ d7999n 全部通过');
process.exit(bad ? 1 : 0);
