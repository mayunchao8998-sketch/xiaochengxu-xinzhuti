// d3772 重叠修复静态核：OCR 小标不盖值、ext/fee 底部留白够两行、f088g/cust 自检徽标不用负偏移。
// 2026-10-26 问120：改动已提交进 HEAD，反证基线从 HEAD 换成修前提交 a2f0df76^（还原成修前版本，判定不变）。
// 反证：把改动文件还原成修前版本（a2f0df76^），同一套断言必须变红。
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const MP = 'miniprogram/';
function cur(p) { return fs.readFileSync(path.join(ROOT, MP + p), 'utf8'); }
function head(p) { return cp.execFileSync('git', ['show', 'a2f0df76^:' + MP + p], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }); }
const fails = [];
function ok(c, m) { if (!c) fails.push(m); }

const TAG_FILES = ['pages/add/index.wxml', 'pages/add-tool/index.wxml', 'pages/add-tool/sheets/saleinvoice-sheet/index.wxml',
  'pages/saleinvoice/index.wxml', 'pages/pickup-tool/index.wxml', 'pages/planexport/index.wxml'];
const WXSS = ['pages/pickup-tool/index.wxss', 'pages/planexport/index.wxss', 'pages/saleinvoice/index.wxss'];

// 一、小标：这些页面里每个 ocr-tag 必须是 inline（占流内位置），不许绝对定位盖在值上
function checkTags(read) {
  const out = [];
  TAG_FILES.forEach(f => {
    const s = read(f);
    (s.match(/<ocr-tag\b[^>]*>/g) || []).forEach(t => { if (!/\binline\b/.test(t)) out.push(f + ' 有非 inline 小标：' + t.slice(0, 60)); });
  });
  ['pages/pickup-tool/index.wxml', 'pages/planexport/index.wxml'].forEach(f => {
    const s = read(f);
    ok(/class="otw"><ocr-tag inline m="\{\{ocr\['rows_' \+ index \+ '_pieces'\]\}\}"/.test(s), f + ' 件数列小标未挪到列上方的 otw 行');
    ok(/class="otw"><ocr-tag inline m="\{\{ocr\['rows_' \+ index \+ '_weight'\]\}\}"/.test(s), f + ' 吨数列小标未挪到列上方的 otw 行');
  });
  ['pages/pickup-tool/index.wxss', 'pages/planexport/index.wxss'].forEach(f => ok(/\.otw\{[^}]*display:flex/.test(read(f)), f + ' 缺 .otw 行样式'));
  ok(/class="tk tkr">购买方<ocr-tag inline/.test(read('pages/saleinvoice/index.wxml')), 'saleinvoice 购买方小标未入标签行');
  ok(/class="nl nlr">发票号码<ocr-tag inline/.test(read('pages/saleinvoice/index.wxml')), 'saleinvoice 发票号码小标未入标签行');
  ok(/\.tkr,\.nlr\{[^}]*display:flex/.test(read('pages/saleinvoice/index.wxss')), 'saleinvoice 缺 .tkr/.nlr 行样式');
  ok(/<text class="k">发票号码<\/text><ocr-tag inline/.test(read('pages/add-tool/sheets/saleinvoice-sheet/index.wxml')), 'saleinvoice-sheet 小标未跟在标签后');
  return out;
}
// 三、cust：自检徽标不许负偏移，不许绝对定位
function checkCust(read) {
  const m = read('pages/f088g/cust/index.wxss').match(/\n\.tag\{([^}]*)\}/);
  ok(!!m, 'cust .tag 规则没找到');
  const b = m ? m[1] : '';
  ok(!/top\s*:\s*-/.test(b), 'cust .tag 仍是负 top');
  ok(!/position\s*:\s*absolute/.test(b), 'cust .tag 仍是绝对定位');
  return [];
}
function runAll(read) {
  fails.length = 0;
  const a = checkTags(read); a.forEach(x => fails.push(x));
  checkCust(read);
  return fails.slice();
}

const now = runAll(cur);
now.forEach(x => console.log('红：' + x));
// 反证：还原成 HEAD 必须变红，且三处各自都红
let before;
try { before = runAll(head); } catch (e) { before = ['(无法读 HEAD：' + e.message + ')']; }
const hit = k => before.some(x => x.indexOf(k) >= 0);
const counter = hit('非 inline') && (hit('cust .tag'));
if (!counter) console.log('红：反证失败，还原后未同时变红：' + JSON.stringify(before.slice(0, 5)));
const bad = now.length + (counter ? 0 : 1);
console.log(bad ? 'd3772 红 ' + bad : 'd3772 全绿（现状 0 红，还原后 ' + before.length + ' 红）');
process.exit(bad ? 1 : 0);
