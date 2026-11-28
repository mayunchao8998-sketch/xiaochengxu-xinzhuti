// -*- coding: utf-8 -*-
// 问1203-05：服务端 bookOfMe(me) 明确返回账本；没填单位、已撤单位（仓储物流、电商、智慧物联）只落自营，且碰不到集采、本部账。
// 钉法：从 cloudfunctions/api/index.js 抠出 bookOfMe／keeperBookDenied／purchaseBookDenied 原文真跑；反证＝撤掉闸后必红。
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
let bad = 0, total = 0;
const ok = (n, c) => { total++; if (!c) { bad++; console.log('  ❌', n); } else console.log('  ✅', n); };
const src = fs.readFileSync(path.join(root, 'cloudfunctions/api/index.js'), 'utf8');
const OU = require(path.join(root, 'cloudfunctions/api/orgunits.js'));
const cut = (name) => { const i = src.indexOf('function ' + name + '('); if (i < 0) throw new Error('锚点不在 ' + name); let d = 0, j = src.indexOf('{', i); for (let k = j; k < src.length; k++) { if (src[k] === '{') d++; if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); } };
const build = (muts) => {
  let code = ['bookOfMe', 'keeperBookDenied', 'purchaseBookDenied'].map(cut).join('\n');
  (muts || []).forEach(m => { if (code.indexOf(m[0]) < 0) throw new Error('反证锚点不在：' + m[0]); code = code.split(m[0]).join(m[1]); });
  return new Function('OU', code + '\nreturn {bookOfMe,keeperBookDenied,purchaseBookDenied};')(OU);
};
const run = (F, tag) => {
  const U = ['', '仓储物流', '电商', '智慧物联'];   // 没填单位＋已撤单位
  const C = OU.CONSIGN_UNITS[0], H = OU.CONSIGN_UNITS[1];
  ['sales', 'purchase', 'keeper', 'boss'].forEach(role => {
    U.forEach(u => ok(tag + '岗位 ' + role + ' 单位「' + (u || '空') + '」账本＝自营（空串，且是显式返回）', F.bookOfMe({ role, orgUnit: u }) === ''));
    [C, H].forEach(c => ok(tag + '岗位 ' + role + ' 单位「' + c + '」账本＝本单位全称', F.bookOfMe({ role, orgUnit: c }) === c));
  });
  ok(tag + '客户、运维、无身份账本＝自营', F.bookOfMe({ role: 'guest', orgUnit: C }) === '' && F.bookOfMe({ role: 'admin', orgUnit: C }) === '' && F.bookOfMe(null) === '');
  ['仓储物流', '电商', '智慧物联'].forEach(u => {
    [C, H].forEach(b => ok(tag + '已撤单位「' + u + '」库管碰不到「' + b + '」账', F.keeperBookDenied({ role: 'keeper', orgUnit: u }, { stockOwner: b }) === true));
    ok(tag + '已撤单位「' + u + '」库管仍能办自营账', F.keeperBookDenied({ role: 'keeper', orgUnit: u }, { stockOwner: '' }) === false);
    [C, H].forEach(b => ok(tag + '已撤单位「' + u + '」物采碰不到「' + b + '」账', F.purchaseBookDenied({ role: 'purchase', orgUnit: u }, { stockOwner: b }) === true));
  });
  ok(tag + '集采库管只办集采账、不办自营和本部', F.keeperBookDenied({ role: 'keeper', orgUnit: C }, { stockOwner: C }) === false && F.keeperBookDenied({ role: 'keeper', orgUnit: C }, { stockOwner: '' }) === true && F.keeperBookDenied({ role: 'keeper', orgUnit: C }, { stockOwner: H }) === true);
};
run(build(), '');
// 反证：把「其余单位名一律拒集采和本部账」撤成不拒，已撤单位库管就碰得到集采账，必红
const F2 = build([['return OU.isConsignUnit(so);', 'return false;']]);
ok('反证 撤掉已撤单位拒账闸：已撤单位库管碰得到集采账（该断言应翻转）', F2.keeperBookDenied({ role: 'keeper', orgUnit: '仓储物流' }, { stockOwner: OU.CONSIGN_UNITS[0] }) === false);
const F3 = build([["return OU.isConsignUnit(me.orgUnit) ? String(me.orgUnit) : '';", "return String(me.orgUnit || '');"]]);
ok('反证 bookOfMe 改成直接取单位名：已撤单位账本不再是自营（该断言应翻转）', F3.bookOfMe({ role: 'sales', orgUnit: '仓储物流' }) !== '');
// ── 问1203-11：qPlanTalk 按计划所在账取成交；导出「结算状态」三家同口径（反证：退回旧写法必红）
{
  const ix = src;
  ok('问1203-11 qPlanTalk 成交按计划所在账显式过滤', /String\(o\.stockOwner \|\| ''\) === String\(p\.stockOwner \|\| ''\) && \(!salesScope\(me\) \|\| ownsSales\(me, o\)\)/.test(ix));
  ok('问1203-11 反证 退回「货主非空即跳过」后上条断言翻转', !/String\(o\.stockOwner \|\| ''\) === String\(p\.stockOwner \|\| ''\)/.test(ix.replace("String(o.stockOwner || '') === String(p.stockOwner || '') && (!salesScope", '!o.stockOwner && (!salesScope')));
  ['dailyExportMail', 'export'].forEach(d => {
    const X = require(path.join(root, 'cloudfunctions/' + d + '/exportfmt.js'));
    ['集采分公司', '物资贸易总部', ''].forEach(b => ok('问1203-11 ' + d + ' 入库行（账「' + (b || '自营') + '」）已结算／未结算照行判', X.flowSettleText({ mode: 'in', stockOwner: b }, { settled: true }, false) === '已结算' && X.flowSettleText({ mode: 'in', stockOwner: b }, {}, false) === '未结算'));
    const t = fs.readFileSync(path.join(root, 'cloudfunctions/' + d + '/exportfmt.js'), 'utf8');
    ok('问1203-11 反证 ' + d + ' 加回「货主非空即留空」后集采入库行变空（该断言应翻转）', new Function('o', 'it', 'est', t.slice(t.indexOf('function flowSettleText'), t.indexOf('module.exports')).replace("if (o.mode === 'out')", "if (o.stockOwner && !o.stockHost) return '';\n  if (o.mode === 'out')") + '\nreturn flowSettleText(o,it,est);')({ mode: 'in', stockOwner: '集采分公司' }, { settled: true }, false) === '');
  });
}
console.log(bad ? '❌ d7999zzz ' + bad + ' 条未过' : '✅ d7999zzz 问1203-05 全部通过（' + total + ' 项）');
process.exit(bad ? 1 : 0);
