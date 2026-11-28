// -*- coding: utf-8 -*-
// 问1226-03 d8076：问AI 复制、对话导出（histExport 正文、研判报告头和文件名）带账本名（自营／集采／本部）。
// 行为：aiText.tagCopy、histx.exportText 直接跑；源码钉：三处复制、askEx 传 book、服务端 e.book 透传。反证：撤掉任一处必红且有命中闸。
'use strict';
const fs = require('fs'), path = require('path');
const R = f => path.join(__dirname, '..', f), read = f => fs.readFileSync(R(f), 'utf8');
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL ' + m); } };
const OU = require('../cloudfunctions/ai/orgunits.js'), [CS, HQ] = OU.CONSIGN_UNITS;
const aiText = require('../miniprogram/pages/aiask/aiText.js'), HX = require('../cloudfunctions/ai/histx.js');
const files = { idx: 'miniprogram/pages/aiask/index.js', hist: 'miniprogram/pages/aiask/hist/index.js', srv: 'cloudfunctions/ai/index.js', hx: 'cloudfunctions/ai/histx.js', at: 'miniprogram/pages/aiask/aiText.js' };
const check = T => {
  const r = [];
  r.push([T.at.indexOf("'账本：'") >= 0, '复制头没带账本名']);
  r.push([(T.idx.match(/aiText\.tagCopy\(/g) || []).length === 2 && /curbook\.js'\)\.get\(\)/.test(T.idx), '问AI 两处复制没都套 tagCopy 取当前所选账']);
  r.push([/askFull\('histExport', \{ sid, book: require\('\.\.\/\.\.\/\.\.\/utils\/curbook\.js'\)\.get\(\) \}\)/.test(T.hist), '导出没把当前所选账传给服务端']);
  r.push([/HISTX\.exportText\(me, x, e\.book\)/.test(T.srv), '服务端导出正文没透传 book']);
  r.push([/head: '对话研判报告（' \+ HISTX\.bookLabel\(e\.book\) \+ '）'/.test(T.srv) && /'-研判报告-' \+ HISTX\.bookLabel\(e\.book\)/.test(T.srv), '研判报告头或文件名没带账本名']);
  r.push([/\+ '（' \+ bookLabel\(book\) \+ '）'\);/.test(T.hx), '导出正文首行没带账本名']);
  return r;
};
const T0 = {}; Object.keys(files).forEach(k => T0[k] = read(files[k]));
check(T0).forEach(x => ok(x[0], x[1]));
// 行为
ok(aiText.tagCopy('正文', 'self') === '账本：自营\n正文', '自营复制头不对');
ok(aiText.tagCopy('正文', CS) === '账本：集采\n正文', '集采复制头不对：' + aiText.tagCopy('正文', CS));
ok(aiText.tagCopy('正文', HQ) === '账本：本部\n正文', '本部复制头不对');
ok(aiText.tagCopy('正文', undefined) === '账本：自营\n正文', '没选账应按自营');
ok(aiText.tagCopy('', CS) === '', '空文不该只剩账本头');
const x = { title: '问库存', turns: [{ q: '看库存', text: '共 10 吨', at: '' }] }, me = { role: 'boss', orgUnit: '' };
[[undefined, '自营'], ['self', '自营'], [CS, '集采'], [HQ, '本部'], ['乱写的单位', '自营']].forEach(([b, t]) => {
  const out = HX.exportText(me, x, b).text; ok(out.split('\n')[0] === '问库存（' + t + '）', '导出首行不对 book=' + b + '：' + out.split('\n')[0]);
});
// 反证
const mut = (label, k, f) => { const T = Object.assign({}, T0); const m = f(T0[k]); if (m === T0[k]) throw new Error('变异没命中：' + label); T[k] = m; const red = check(T).filter(x => !x[0]).length; n++; if (red !== 1) { bad++; console.log('FAIL 反证 ' + label + ' 红数 ' + red + '≠1'); } };
mut('复制头去掉', 'at', s => s.replace("'账本：'", "''"));
mut('问AI 一处复制不套', 'idx', s => s.replace('data: aiText.tagCopy(aiText.copyText(m.text, m.tbl), require(\'../../utils/curbook.js\').get()), success', 'data: aiText.copyText(m.text, m.tbl), success'));
mut('导出不传 book', 'hist', s => s.replace("{ sid, book: require('../../../utils/curbook.js').get() }", '{ sid }'));
mut('服务端不透传', 'srv', s => s.replace('HISTX.exportText(me, x, e.book)', 'HISTX.exportText(me, x)'));
mut('报告头去账本', 'srv', s => s.replace("'对话研判报告（' + HISTX.bookLabel(e.book) + '）'", "'对话研判报告'"));
mut('正文首行去账本', 'hx', s => s.replace("+ '（' + bookLabel(book) + '）');", ");"));
console.log('共 ' + n + ' 项，通过 ' + (n - bad) + '，失败 ' + bad);
process.exit(bad ? 1 : 0);
