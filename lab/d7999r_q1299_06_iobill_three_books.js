// -*- coding: utf-8 -*-
// d7999r · 问1299-06：出入库单三本账都开、各记各的（运行时见 d5999／d5995），这里钉写法并做反证：改回只集采必须变红。
const fs = require('fs');
const R = p => fs.readFileSync(__dirname + '/../' + p, 'utf8');
const ST = R('cloudfunctions/settle/index.js'), BU = R('miniprogram/utils/bookunits.js'), CARD = R('miniprogram/pages/add-tool/sheets/iob-card/index.js'), IOE = R('miniprogram/pages/add-tool/sheets/ioe/index.js'), WX = R('miniprogram/pages/settle/index.wxml');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const check = (st, bu, card, ioe, wx) => [
  ['06a 回填不再只记集采', /if \(_lines\.length\) \{\s*try \{ await ioBatchSave\(_csScope \|\| IOB_SELF, _lines/.test(st) && !/_csScope === require\('\.\/orgunits\.js'\)\.CS_UNIT && _lines\.length/.test(st)],
  ['06b 取批、导出按所属账定范围（点名别账拒）', /scope = \(CONSIGN_UNITS_X\.indexOf\(evU\) >= 0 \|\| evU === IOB_SELF\) \? evU : ''/.test(st) && /\(!evU \|\| evU === cu\)\) \? cu : ''/.test(st) && /\(!evU \|\| evU === IOB_SELF\) \? IOB_SELF : ''/.test(st)],
  ['06c 单据池自营不按等值查货主', /if \(iobStockOwner\(scope\)\) cond\.stockOwner = scope;/.test(st) && /docInScope\(o, iobStockOwner\(scope\)\)/.test(st)],
  ['06d 三本账单号前缀各一套', /function iobNoPrefix\(scope\)/.test(st) && /replace\(\/\^JC-RK\/, iobNoPrefix\(scope\) \+ '-RK'\)/.test(st)],
  ['06e 前端按 ioUnitOf 判当前账，换账重取', /function ioUnitOf\(me0, as, cur\)/.test(bu) && /ioUnitOf\(me, as, cur\)/.test(card) && /bk\(\) \{ if \(this\._on\)/.test(card) && /ioUnitOf\(me, as, cur\)/.test(ioe)],
  ['06f 结算页把当前账传给两个组件', /<iob-card bk="\{\{bk\}\}"/.test(wx) && /<ioe bk="\{\{bk\}\}" \/>/.test(wx)],
];
console.log('\n【d7999r 问1299-06 出入库单三本账】');
check(ST, BU, CARD, IOE, WX).forEach(x => ok(x[1], x[0]));
const muts = [
  ['回填退回只记集采', () => [ST.replace("if (_lines.length) {\n      try { await ioBatchSave(_csScope || IOB_SELF", "if (_csScope === require('./orgunits.js').CS_UNIT && _lines.length) {\n      try { await ioBatchSave(_csScope || IOB_SELF"), BU, CARD, IOE, WX]],
  ['运维范围退回只集采', () => [ST.replace("(CONSIGN_UNITS_X.indexOf(evU) >= 0 || evU === IOB_SELF) ? evU : ''", "evU === CONSIGN_UNITS_X[0] ? evU : ''"), BU, CARD, IOE, WX]],
  ['物采不判点名别账', () => [ST.replace("(!evU || evU === cu)", "true"), BU, CARD, IOE, WX]],
  ['自营按等值查货主', () => [ST.replace("if (iobStockOwner(scope)) cond.stockOwner = scope;", "cond.stockOwner = scope;"), BU, CARD, IOE, WX]],
  ['单号前缀去掉', () => [ST.replace("iobNoPrefix(scope) + '-RK'", "'JC-RK'"), BU, CARD, IOE, WX]],
  ['组件退回只集采', () => [ST, BU, CARD.replace('ioUnitOf(me, as, cur)', "(me && me.orgUnit === '集采分公司')"), IOE, WX]],
  ['结算页不传当前账', () => [ST, BU, CARD, IOE, WX.replace('<iob-card bk="{{bk}}"', '<iob-card')]],
];
muts.forEach(m => { const t = m[1](); const same = t[0] === ST && t[1] === BU && t[2] === CARD && t[3] === IOE && t[4] === WX; const n = same ? -1 : check.apply(null, t).filter(x => !x[1]).length; ok(n >= 1, '反证 ' + m[0] + '：变红 ' + n + ' 条'); });
// 问1299-08：三家单号前缀取值——集采沿用线上已有的 JC（历史单号不动），本部 BB、山晋 SJ，三家互不相同；取值写死在函数里，改一个就红
const pfx = t => { const m = t.match(/function iobNoPrefix\(scope\) \{ return scope === IOB_SELF \? '([A-Z]+)' : \(scope === require\('\.\/twobooks\.js'\)\.HQ_UNIT \? '([A-Z]+)' : '([A-Z]+)'\); \}/); return m ? { sj: m[1], bb: m[2], jc: m[3] } : null; };
const P = pfx(ST);
ok(!!P && P.jc === 'JC' && P.bb === 'BB' && P.sj === 'SJ' && new Set([P.jc, P.bb, P.sj]).size === 3, '08 三家单号前缀＝集采 JC（线上已有，不改）／本部 BB／山晋 SJ，互不相同');
{ const Q1 = pfx(ST.replace("? 'BB' :", "? 'JC' :")), Q2 = pfx(ST.replace("scope === IOB_SELF ? 'SJ'", "scope === IOB_SELF ? 'BB'")), Q3 = pfx(ST.replace("? 'BB' :", "? 'XX' :"));
  const good = q => !!q && q.jc === 'JC' && q.bb === 'BB' && q.sj === 'SJ' && new Set([q.jc, q.bb, q.sj]).size === 3;
  ok(!good(Q1) && !good(Q2) && !good(Q3), '08 反证：本部改成与集采同前缀、山晋与本部同前缀、本部换别的字母，三种都变红'); }
console.log(bad ? '\n✗ d7999r 有失败 ' + bad : '\n✓ d7999r 全部通过');
process.exit(bad ? 1 : 0);
