// -*- coding: utf-8 -*-
// 问1091-06 反证：选工具词表层「按意图域收窄同屏候选」。
//   正例：只命中窄域词（销售/出库…）的问法，宽汇总工具 getBizSummary 不占常驻位、不展开（展开名单和目录都不列）；getPlanProgress 域不展开 getFunnel。
//   复合问法（同时命中宽工具自己的词，如「本月」「汇总」）两边都留。别的岗位、别的工具位一字不动。
//   拦在哪一层：选工具词表（toolsel.create 的展开名单），不是模型、不是提示词。
//   反证（把闸撤了必须红）：①清空 NARROW 表 ②去掉「宽工具自己的词命中就不收窄」的判断 ③去掉「从常驻位撤下」④去掉「意图域唯一才收窄」共 5 个变体，各自至少一项红。
'use strict';
const path = require('path'), fs = require('fs');
const R = path.join(__dirname, '..');
process.env.NODE_PATH = [path.join(R, 'node_modules'), path.join(R, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
require('./aitrade/fixtures');
const AI = path.join(R, 'cloudfunctions', 'ai');
const A = require(path.join(AI, 'assistant.js'));
const tools = Object.keys(A.TOOLS).map(n => ({ name: n, description: A.TOOLS[n].description, parameters: A.TOOLS[n].parameters }));
const vis = (T, role, q) => [...T.create(role, tools, q, [], null).vis];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('  ❌ ' + m); } };
function checks(T, tag) {
  const f0 = bad;
  ['admin', 'boss'].forEach(role => {
    ok(!vis(T, role, '最近销售情况').includes('getBizSummary') && vis(T, role, '最近销售情况').includes('getSales'), tag + ' ' + role + ' 最近销售情况：只留 getSales，不留 getBizSummary');
    ok(!vis(T, role, '最近发了多少车').includes('getBizSummary') && vis(T, role, '最近发了多少车').includes('getOutbound'), tag + ' ' + role + ' 最近发了多少车：只留 getOutbound');
  });
  ok(vis(T, 'admin', '本月销售情况').includes('getBizSummary') && vis(T, 'admin', '本月销售情况').includes('getSales'), tag + ' 复合问法（本月＋销售）两边都留');
  ok(vis(T, 'admin', '销售情况和整体汇总').includes('getBizSummary'), tag + ' 复合问法（汇总＋销售）两边都留');
  ok(vis(T, 'admin', '最近销售情况，在库还能撑几天').includes('getBizSummary') || !T.create('admin', tools, '最近销售情况，在库还能撑几天', [], null).plan.narrowed, tag + ' 多域问法（销售＋还能撑几天）不收窄');
  ok(vis(T, 'admin', '这个月经营怎么样').includes('getBizSummary'), tag + ' 纯汇总问法照旧展开 getBizSummary');
  ok(!T.create('admin', tools, '最近销售情况', [], null).view().index.includes('getBizSummary：'), tag + ' 收窄掉的 getBizSummary 目录里也不列');
  return bad === f0;
}
const T0 = require(path.join(AI, 'toolsel.js'));
console.log('— 正例（现行代码）');
const pos = checks(T0, '现行');
console.log(pos ? '  ✅ 正例全过' : '  ❌ 正例有红');
// 变体
const src = fs.readFileSync(path.join(AI, 'toolsel.js'), 'utf8');
const mutants = {
  清空NARROW: [/const NARROW = \[[^\n]*\];/, 'const NARROW = [];'],
  去掉自己词判断: ["if (!by[wide] || text.indexOf(wide) >= 0 || (KW[wide] && KW[wide].test(text))) return;", "if (!by[wide]) return;"],
  目录里不撤: ["const rest = names.filter(n => !vis.has(n) && !(plan.narrowed && plan.narrowed.indexOf(n) >= 0));", "const rest = names.filter(n => !vis.has(n));"],
  去掉唯一域判断: ["if (Object.keys(KW).some(n => n !== wide && narrow.indexOf(n) < 0 && res.indexOf(n) < 0 && by[n] && KW[n] && KW[n].test(text))) return;", ""],
  不从常驻位撤: ["if (vis.has(wide)) { vis.delete(wide); used -= size(by[wide]); }", ""],
};
let red = 0, n = 0;
const tmp = path.join(AI, 'toolsel_mut_tmp.js');
try {
  Object.keys(mutants).forEach(k => {
    n++;
    const [a, b] = mutants[k]; const m = src.replace(a, b);
    if (m === src) { console.log('  ❌ 变体「' + k + '」锚点没对上'); bad++; return; }
    fs.writeFileSync(tmp, m); delete require.cache[tmp];
    const before = bad; const T = require(tmp); checks(T, '变体' + k);
    const wasRed = bad > before; bad = before;   // 变体红＝反证成立，不计入失败
    console.log('  ' + (wasRed ? '🔴 红（反证成立）' : '❌ 没红') + ' ' + k); if (wasRed) red++;
  });
} finally { try { fs.unlinkSync(tmp); } catch (e) { /* 无 */ } }
ok(red === n, '反证 ' + red + '/' + n);
console.log(bad ? '❌ d7914 失败 ' + bad : '✅ d7914 反证 ' + red + '/' + n + ' 全红，正例全过');
process.exit(bad ? 1 : 0);
