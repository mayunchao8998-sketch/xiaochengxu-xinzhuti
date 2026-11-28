// -*- coding: utf-8 -*-
// d7999t · 问1299-09／11：台账导出（export）与日报邮件（dailyExportMail）排层必须带本账；日报简报三家各取各账；回退必须变红。
const fs = require('fs');
const R = p => fs.readFileSync(__dirname + '/../cloudfunctions/' + p, 'utf8');
const EXP = R('export/index.js'), MAIL = R('dailyExportMail/exportCore.js'), BR = R('marketBrief/brief.js'), DK = R('briefDesk/facts.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const check = (e, m, b, d) => [
  ['09a 台账导出排层带本账', /PRICE\.stockLayers\(allIO, prices, undefined, owner \|\| ''\)/.test(e)],
  ['09b 日报邮件排层带本账', /stockLayers\(allIO, prices, undefined, MB\.get\(\)\.owner \|\| ''\)/.test(m)],
  ['09c 日报邮件取单按本账', (m.match(/MB\.ownerWhere\(_\)/g) || []).length >= 4],
  ['09d 简报按账取单（stockOwner === 账）', /String\(o\.stockOwner \|\| ''\) === String\(owner \|\| ''\)/.test(b)],
  ['09e 简报桌按账取单', /String\(o\.stockOwner \|\| ''\) === owner/.test(d)],
];
console.log('\n【d7999t 问1299-09 台账导出、日报邮件、简报按账】');
check(EXP, MAIL, BR, DK).forEach(x => ok(x[1], x[0]));
const muts = [
  ['台账导出去账', () => [EXP.replace("undefined, owner || '')", 'undefined)'), MAIL, BR, DK]],
  ['日报邮件去账', () => [EXP, MAIL.replace("undefined, MB.get().owner || '')", 'undefined)'), BR, DK]],
  ['日报邮件取单去账', () => [EXP, MAIL.split('MB.ownerWhere(_)').join('{}'), BR, DK]],
  ['简报退回只取自营', () => [EXP, MAIL, BR.replace("String(o.stockOwner || '') === String(owner || '')", '!o.stockOwner'), DK]],
  ['简报桌退回只取自营', () => [EXP, MAIL, BR, DK.replace("String(o.stockOwner || '') === owner", '!o.stockOwner')]],
];
muts.forEach(m => { const t = m[1](); const n = check(t[0], t[1], t[2], t[3]).filter(x => !x[1]).length; ok(n >= 1, '反证 ' + m[0] + '：变红 ' + n + ' 项'); });
console.log(bad ? '\n✗ d7999t 有失败 ' + bad : '\n✓ d7999t 全部通过');
process.exit(bad ? 1 : 0);
