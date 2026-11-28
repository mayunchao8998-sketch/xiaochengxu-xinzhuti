// -*- coding: utf-8 -*-
// 问1226-11 d8078：问AI 一句话导出的 xlsx 表头带账本名（自营／集采／本部）。
// 行为：①ai 侧 bookTag(me) 按点名账／本人单位给名；②index.js 的 exportCall 把 bookTag 带给 export；③export 抠出真代码跑：每页 A1 标题补「（X账）」，不重复补、非白名单不补、非 AI 路径（无 withSrc）不动。
'use strict';
const fs = require('fs'), path = require('path');
const Mod = require('module'), _ld = Mod._load; Mod._load = function (r) { return r === 'wx-server-sdk' ? require('./stubs/wx-server-sdk.js') : _ld.apply(this, arguments); };   // 只借桩把 ai 模块拉起来，不连云
const XLSX = require('./node_modules/xlsx-js-style');
const EX = require('../cloudfunctions/ai/exportx.js');
const OU = require('../cloudfunctions/ai/orgunits.js'), [CS, HQ] = OU.CONSIGN_UNITS;
const expSrc = fs.readFileSync(path.join(__dirname, '../cloudfunctions/export/index.js'), 'utf8');
const idxSrc = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/index.js'), 'utf8');
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL ' + m); } };

// ① bookTag
ok(EX.bookTag({ role: 'sales', orgUnit: '山晋国际' }) === '自营', '山晋业务应是自营');
ok(EX.bookTag({ role: 'keeper', orgUnit: CS }) === '集采', '集采库管应是集采');
ok(EX.bookTag({ role: 'boss', orgUnit: '山晋国际', _lv: HQ }) === '本部', '点名本部应是本部');
ok(EX.bookTag({ role: 'boss', orgUnit: '山晋国际', _lv: CS }) === '集采', '点名集采应是集采');
ok(EX.bookTag(null) === '自营', '无人按自营');

// ② exportCall 带 bookTag
ok(/exportCall: data => ITK\.callAs\(cloud, db\(\), 'export', Object\.assign\(\{\}, data, \{ bookTag: require\('\.\/exportx\.js'\)\.bookTag\(me\) \}\)/.test(idxSrc), 'exportCall 没带 bookTag');

// ③ export 补标题：抠真代码段
const blk = text => { const m = /    \/\/ 问1226-11[^\n]*\n    if \(event\.withSrc === true[\s\S]*?\n    \}\n/.exec(text); if (!m) throw new Error('没找到补标题段'); return m[0]; };
const mk = (title) => { const wb = XLSX.utils.book_new(); const ws = XLSX.utils.aoa_to_sheet([[title], ['x']]); XLSX.utils.book_append_sheet(wb, ws, 'a'); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['出处', '数据截至']]), '出处'); return wb; };
const run = (text, event, title) => { const wb = mk(title); new Function('event', 'wb', blk(text))(event, wb); return wb; };
let wb = run(expSrc, { withSrc: true, bookTag: '集采' }, '出入库流水表');
ok(wb.Sheets.a.A1.v === '出入库流水表（集采账）', '集采表头：' + wb.Sheets.a.A1.v);
ok(wb.Sheets['出处'].A1.v === '出处', '出处页标题不该变');
wb = run(expSrc, { withSrc: true, bookTag: '自营' }, '库存台账'); ok(wb.Sheets.a.A1.v === '库存台账（自营账）', '自营表头');
wb = run(expSrc, { withSrc: true, bookTag: '本部' }, '库存台账（本部账）'); ok(wb.Sheets.a.A1.v === '库存台账（本部账）', '已带不重复补：' + wb.Sheets.a.A1.v);
wb = run(expSrc, { withSrc: true, bookTag: '乱写' }, '库存台账'); ok(wb.Sheets.a.A1.v === '库存台账', '非白名单不补');
wb = run(expSrc, { bookTag: '集采' }, '库存台账'); ok(wb.Sheets.a.A1.v === '库存台账', '非 AI 路径（无 withSrc）不动');
wb = run(expSrc, { withSrc: true, bookTag: '集采' }, ''); ok(wb.Sheets.a.A1 === undefined || !wb.Sheets.a.A1.v, '空标题不补');

// MUT
const mut = (label, f, bound) => { const m = f(expSrc); if (m === expSrc) throw new Error('变异没命中：' + label); let red = 0; try { const w = run(m, { withSrc: true, bookTag: '集采' }, '库存台账'), w2 = run(m, { withSrc: true, bookTag: '乱写' }, '库存台账'), w3 = run(m, { bookTag: '集采' }, '库存台账'), w4 = run(m, { withSrc: true, bookTag: '本部' }, '库存台账（本部账）'); if (w.Sheets.a.A1.v !== '库存台账（集采账）') red++; if (w2.Sheets.a.A1.v !== '库存台账') red++; if (w3.Sheets.a.A1.v !== '库存台账') red++; if (w4.Sheets.a.A1.v !== '库存台账（本部账）') red++; } catch (e) { red++; } ok(red >= 1, '变异应变红：' + label); };
mut('去掉白名单', s => s.replace("['自营', '集采', '本部'].indexOf(event.bookTag) >= 0", 'true'));
mut('不限 AI 路径', s => s.replace('event.withSrc === true && [', 'true && ['));
mut('不去重', s => s.replace(" && String(c.v).indexOf('账）') < 0", ''));
mut('不补标题', s => s.replace("c.v = String(c.v) + '（' + event.bookTag + '账）'", 'c.v = c.v'));
const mutI = (label, f) => { const m = f(idxSrc); if (m === idxSrc) throw new Error('变异没命中：' + label); ok(!/exportCall: data => ITK\.callAs\(cloud, db\(\), 'export', Object\.assign\(\{\}, data, \{ bookTag: require\('\.\/exportx\.js'\)\.bookTag\(me\) \}\)/.test(m), '变异应变红：' + label); };
mutI('exportCall 不带账本', s => s.replace("Object.assign({}, data, { bookTag: require('./exportx.js').bookTag(me) })", 'data'));
console.log('共 ' + n + ' 项，通过 ' + (n - bad) + '，失败 ' + bad);
process.exit(bad ? 1 : 0);
