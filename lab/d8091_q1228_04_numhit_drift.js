// -*- coding: utf-8 -*-
// d8091 · 问1228-04 审核裁：draftjudge 的数核对（numsIn／decOf／hit）与 marketBrief/brief.js 的 numHit 同法，防两份各改各的漂移。
//   a 从两边源码里按函数名原文取出三个函数（不改产品代码、不加导出），同一批程序出的数（含小数位、四舍五入边界、千分位字符串）两边结果必须逐条一致
//   b 反证：把 draftjudge 的 hit 改成向下取整／改成只认全等／去掉千分位处理，本检查必须变红（带命中闸：改动确实落在源码里才算数）
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/d8091_q1228_04_numhit_drift.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = p => path.join(__dirname, '..', p);
const SRC_B = fs.readFileSync(R('cloudfunctions/marketBrief/brief.js'), 'utf8'), SRC_J = fs.readFileSync(R('cloudfunctions/ai/draftjudge.js'), 'utf8');
let bad = 0; const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
// 取出：brief.js 的 numsIn／decOf／numHit（function 或 const 写法），draftjudge.js 的 numsIn／decOf／hit
const grab = (src, name) => {
  const a = src.match(new RegExp('^(?:const|function)\\s+' + name + '\\b[^\\n]*(?:\\n(?![A-Za-z/])[^\\n]*)*', 'm'));
  return a ? a[0] : null;
};
function load(src, names, hitName) {
  const parts = names.map(n => grab(src, n)); if (parts.some(x => !x)) return null;
  const ctx = {}; vm.createContext(ctx); try { vm.runInContext(parts.join('\n') + '\nthis.__numsIn = numsIn; this.__hit = ' + hitName + ';', ctx); } catch (e) { return null; }
  return { numsIn: ctx.__numsIn, hit: ctx.__hit };
}
function drift(srcB, srcJ) {
  const B = load(srcB, ['numsIn', 'decOf', 'numHit'], 'numHit'), J = load(srcJ, ['numsIn', 'decOf', 'hit'], 'hit');
  if (!B || !J) return { err: '取不到函数原文' };
  let seed = 20261122; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const diffs = []; let n = 0;
  for (let i = 0; i < 4000; i++) {
    const dec = Math.floor(rnd() * 4), base = Math.round(rnd() * 100000) / Math.pow(10, Math.floor(rnd() * 4));
    const pool = [base, Math.round(rnd() * 5000) / 100, 3126, 11.762];
    const cand = [base, Math.abs(+(base + (rnd() - 0.5) * 0.01).toFixed(dec)), +base.toFixed(dec), +(base + Math.pow(10, -dec)).toFixed(dec), 11.76, 11.8, 3130, 3126];
    cand.forEach(c => { n++; if (B.hit(c, pool) !== J.hit(c, pool)) diffs.push(['hit', c, pool.join(',')]); });
    const txt = ['合计 ' + (base * 1000).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' 元', '约' + base + '吨，较上周' + dec + '%', '无数字'][i % 3];
    n++; if (JSON.stringify(B.numsIn(txt)) !== JSON.stringify(J.numsIn(txt))) diffs.push(['numsIn', txt]);
  }
  return { n, diffs };
}
const r = drift(SRC_B, SRC_J);
ok('a1', !r.err, '两边函数原文都取得到' + (r.err ? '：' + r.err : ''));
ok('a2', r.n > 30000 && r.diffs.length === 0, '程序出 ' + r.n + ' 条核对，两边结果逐条一致（不一致 ' + (r.diffs ? r.diffs.length : '?') + '）' + (r.diffs && r.diffs[0] ? ' 首例 ' + JSON.stringify(r.diffs[0]) : ''));
// b 反证（命中闸：replace 前后文本必须不同）
const mut = (name, from, to) => {
  const m = SRC_J.replace(from, to); const hitOk = m !== SRC_J; const d = hitOk ? drift(SRC_B, m) : null;
  ok(name, hitOk && d && (d.err || d.diffs.length > 0), '改 draftjudge ' + name.slice(3) + (hitOk ? '：漂移检查变红' : '：命中闸失败（源码里没找到要改的那句）'));
};
mut('b1 向下取整', 'Math.round(x * f) / f === n', 'Math.floor(x * f) / f === n');
mut('b2 只认全等', 'x === n || Math.round(x * f) / f === n', 'x === n');
mut('b3 去千分位', "replace(/(\\d),(?=\\d{3}\\b)/g, '$1')", "replace(/(\\d),(?=\\d{3}\\b)/g, '$1$1')");
console.log(bad ? '❌ d8091 有 ' + bad + ' 项不过' : '✅ d8091 全过');
process.exit(bad ? 1 : 0);
