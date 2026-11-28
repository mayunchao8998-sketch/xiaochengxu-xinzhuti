// -*- coding: utf-8 -*-
// d7999o · 问1300-01／05：读接口定类后补进 FOLLOW 的 12 项，前端带 book；qPolicyScan、qReconAmounts、qRemind 服务端按所选账收窄，切账视图放行。
const fs = require('fs');
const SRC = fs.readFileSync(__dirname + '/../cloudfunctions/api/index.js', 'utf8');
const CB = fs.readFileSync(__dirname + '/../miniprogram/utils/curbook.js', 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const NEED = ['qApproveSug', 'qBinder', 'qCustHeld', 'qInvDraft', 'qMonthTrial', 'qSaleUnsettled', 'qSettled', 'qQuoteStock', 'qReconExceptions', 'qPolicyScan', 'qReconAmounts', 'qRemind', 'qTaskIndex', 'qTempGrants', 'qTriDiff', 'qLeadStrip'];
const check = (cb, t) => {
  const r = [];
  NEED.forEach(a => r.push(['FOLLOW 含 ' + a, new RegExp('\\b' + a + ': 1').test(cb)]));
  r.push(['冻结项不跟（闻喜库三接口不在 FOLLOW）', !/qWenxi/.test(cb)]);
  r.push(['qPolicyScan 按所选账', /async function polLoad\(me\)[\s\S]{0,300}?filter\(ownBook\(me\)\)/.test(t) && !/polLoad\(\)/.test(t)]);
  r.push(['切账视图过 polOk', /function polOk\(me\)[^\n]*_bookView === true/.test(t)]);
  r.push(['qReconAmounts 按所选账', /actQReconAmounts[\s\S]{0,500}?filter\(ownBook\(me\)\)/.test(t)]);
  r.push(['qRemind 计划、价差、磅差都按所选账', /return inBk\(p\)/.test(t) && /mode: _\.in\(\['out', 'direct'\]\) \}\)\)\.filter\(ownBook\(me\)\);\n      const f = RMD\.spreadFacts/.test(t) && /if \(!inBk\(o\)\) return;   \/\/ 问1300-05/.test(t)]);
  r.push(['qSaleUnsettled 自营也收窄', /BOOK_ROW_ACTIONS = \{[^}]*qSaleUnsettled: 1/.test(t) && /ownedByCsu\(me, o\) && bookRowOk\(me, o\)/.test(t)]);
  return r;
};
console.log('\n【d7999o 问1300-01／05 FOLLOW 补项与服务端收窄】');
check(CB, SRC).forEach(x => ok(x[1], x[0]));
// 反证
const muts = [
  ['去掉 FOLLOW 一项', CB.replace(/qRemind: 1,? ?/, ''), SRC],
  ['polLoad 不收窄', CB, SRC.replace(/(async function polLoad\(me\)[^\n]*\n[^\n]*?)\.filter\(ownBook\(me\)\)/, '$1')],
  ['reconAmounts 不收窄', CB, SRC.replace(/(actQReconAmounts[\s\S]{0,400}?)\.filter\(ownBook\(me\)\)/, '$1')],
  ['qRemind 计划退回自营', CB, SRC.replace('return inBk(p) &&', 'return !p.stockOwner &&')],
];
muts.forEach(m => { const n = check(m[1], m[2]).filter(x => !x[1]).length; ok(n >= 1, '反证 ' + m[0] + '：变红 ' + n + ' 条'); });
console.log(bad ? '\n✗ d7999o 有失败 ' + bad : '\n✓ d7999o 全部通过');
process.exit(bad ? 1 : 0);
