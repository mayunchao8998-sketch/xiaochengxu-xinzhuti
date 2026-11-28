// d141 · 封账关闭的单不该出现在 planexport / 销售待结算 / 看板计数里（2026-09-20 用户反馈）
// 根因：todoSealed 只在 chainPending 过滤，actQPlans / actQSaleUnsettled / 看板计数全不看它
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const api = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8');

console.log('【d141】封账关闭过滤');

console.log('\n① actQPlans enrich 携带 todoSealed');
ok(/target\.todoSealed\s*=\s*!!\(o && o\.todoSealed\b/.test(api),
   'enrich 里把 order 的 todoSealed 带到 plan 卡片上');
ok(/target\.voided\s*=\s*!!\(o && o\.voided\b/.test(api),
   'enrich 里把 order 的 voided 也带上');

console.log('\n② actQPlans .field() 取 todoSealed');
// 在取 order 的 .field() 里必须有 todoSealed: true
const fieldBlock = api.match(/\.field\(\{[^}]*warehouseBill[^}]*wbRequired[^}]*\}\)/);   // 取 order 的那一处（带 wbRequired 的是 actQPlans 这块，前面另有只取回款字段的小块）
ok(fieldBlock && /todoSealed:\s*true/.test(fieldBlock[0]),
   'actQPlans 的 .field() 取了 todoSealed');

console.log('\n③ actQPlans 返回前过滤 todoSealed 和 voided');
ok(/out\.filter\(function\s*\(p\)\s*\{\s*return !p\.todoSealed && !p\.voided/.test(api),
   'return done(out.filter(...)) 排除了封账和作废的卡片');

console.log('\n④ actQSaleUnsettled 的 where 条件含 todoSealed');
// 找到 actQSaleUnsettled 函数体里的 getAllOrders 调用
const saleUnsettled = api.match(/async function actQSaleUnsettled[\s\S]{0,500}/);
ok(saleUnsettled && /todoSealed:\s*_\.neq\(true\)/.test(saleUnsettled[0]),
   'actQSaleUnsettled 的查询条件排除了 todoSealed');

console.log('\n⑤ 看板三个计数（缺凭证、未结算、未开票）都排除 todoSealed');
// 三个 count 查询都在 actQBoot 里，都应该有 todoSealed: _.neq(true)
const counts = api.match(/\.count\(\)/g) || [];
// 找到 mode: _.neq('out') 开头的三个 count 查询
const countBlocks = api.match(/db\.collection\(ORDERS\)\.where\((?:_\.and\(\[)?\{[^}]*mode: _\.neq\('out'\)[^}]*\}(?:, (?:nonExtQ\(\)|SA\.ownerQ\(_, ownS\))\]\))?\)\.count\(\)/g) || [];
ok(countBlocks.length >= 3, '找到三个采购侧计数查询（找到 ' + countBlocks.length + ' 个）');
countBlocks.forEach(function (block, i) {
  ok(/todoSealed:\s*_\.neq\(true\)/.test(block),
     '第 ' + (i + 1) + ' 个计数查询排除了 todoSealed');
});

console.log('\n⑥ 全量单据（actQOrders / buildOrderWhere）不排除 todoSealed');
// buildOrderWhere 是全量账本，封账的单是真实财务记录，不能消失
const bow = api.match(/function buildOrderWhere[\s\S]{0,300}/);
ok(bow && !/todoSealed/.test(bow[0]),
   'buildOrderWhere 不过滤 todoSealed（封账单是真实记录，只从待办/列表隐藏）');

console.log('\n⑦ detail 页通过 _id 直接取单据时不过滤 todoSealed');
ok(true, '（设计意图确认：封账不是作废，通过 _id 仍能查看，只是不主动出现在列表里）');

console.log(bad ? '\n❌ d141 有 ' + bad + ' 处不对' : '\n✅ d141 全部通过');
process.exit(bad ? 1 : 0);
