// -*- coding: utf-8 -*-
'use strict';
// d7380 问1004-35 前端半：miniprogram/ 里除 utils/orgunits.js、pages/aiask、pages/wxtask 外，不再手写「集采分公司」「物资贸易总部」两个单位名字面量。
//   单位名取自 orgunits.CONSIGN_UNITS（经 utils/bookunits.js），界面简称（集采／本部）只在 bookunits.js 定义一次。
//   断言：①扫描所有 js／wxml／wxs 的引号字面量，除三处豁免外零命中（注释里的字不算）；②bookunits 的值与 orgunits 一致、界面简称不变（集采／本部）；
//         ③自检：扫描器对「手写字面量」样例真能报出来（防空扫假绿）。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'miniprogram');
const SKIP = [path.join('utils', 'orgunits.js'), path.join('pages', 'aiask') + path.sep, path.join('pages', 'wxtask') + path.sep];
let bad = 0, n = 0;
function ok(c, m) { n++; if (c) console.log('  ✓ ' + m); else { bad++; console.log('  ✗ ' + m); } }
const LIT = /(['"`])(?:集采分公司|物资贸易总部)\1/;
function strip(src) { return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').split('\n').map(l => l.replace(/(^|[^:'"])\/\/.*$/, '$1')).join('\n'); }
function hits(src) { return strip(src).split('\n').filter(l => LIT.test(l)); }
function walk(d, out) {
  for (const f of fs.readdirSync(d)) {
    if (f === 'node_modules' || f.startsWith('.')) continue;
    const p = path.join(d, f), st = fs.statSync(p);
    if (st.isDirectory()) walk(p, out); else if (/\.(js|wxml|wxs)$/.test(f)) out.push(p);
  }
  return out;
}
console.log('【一】miniprogram 里没有手写单位名字面量');
const files = walk(ROOT, []).filter(p => !SKIP.some(s => path.relative(ROOT, p).indexOf(s) === 0 || path.relative(ROOT, p) === s));
ok(files.length > 100, '扫到 ' + files.length + ' 个文件');
const found = [];
for (const p of files) { const h = hits(fs.readFileSync(p, 'utf8')); if (h.length) found.push(path.relative(ROOT, p) + '：' + h[0].trim().slice(0, 60)); }
ok(found.length === 0, '零手写字面量' + (found.length ? '（命中：' + found.join('；') + '）' : ''));
console.log('【二】bookunits 与 orgunits 一致、界面简称不变');
const OU = require(path.join(ROOT, 'utils/orgunits.js')), B = require(path.join(ROOT, 'utils/bookunits.js'));
ok(JSON.stringify(B.UNITS) === JSON.stringify(OU.CONSIGN_UNITS), 'UNITS ＝ CONSIGN_UNITS');
ok(B.CS === OU.CS_UNIT && B.HQ === OU.CONSIGN_UNITS[1], 'CS／HQ 取自 orgunits');
ok(B.short(B.CS) === '集采' && B.short(B.HQ) === '本部' && B.short('别的') === '别的' && B.short('') === '', '界面简称：集采／本部，其余原样');
console.log('【三】自检：扫描器能抓到手写');
ok(hits("const a = '集采分公司';").length === 1 && hits('x = "物资贸易总部"').length === 1, '手写样例报出');
ok(hits("// const a = '集采分公司';").length === 0 && hits("/* '物资贸易总部' */").length === 0, '注释样例不报');
console.log(bad ? '共 ' + bad + ' 项红' : '全部通过 ' + n + ' 项');
process.exit(bad ? 1 : 0);
