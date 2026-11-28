// -*- coding: utf-8 -*-
// 问1104-29：替换式反证的「命中闸」。演练首行 require('./_replace_gate')。
// 口径：演练里「改源码」的 .replace（调用行含 MUT／REVERT／mut／反证／撤修／撤掉／回写／undo／red( ）作用在
//   ≥200 字符的大段文本（读进来的源码）上，同一调用点整轮一次都没替换成功＝反证空转（锚点过期），
//   退出时记红（退出码 1）。同一调用点只要在某个文件上命中过一次即算命中（一条改动广播到多个文件的写法）。
// 自检：REPLGATE_FORCE_MISS=1 时把这类调用点一律当作没命中，演练必须因此变红，证明闸真在咬。
'use strict';
const path = require('path');
const fs = require('fs');
const orig = String.prototype.replace;
const sites = new Map();
const lineCache = new Map();
const CTX = /(MUT|REVERT|\bmut\b|撤修|反证|撤掉|回写|undo|\bred\()/;
const FORCE = process.env.REPLGATE_FORCE_MISS === '1';
const LAB = __dirname + path.sep;
function lineOf(file, n) {
  let ls = lineCache.get(file);
  if (!ls) { try { ls = fs.readFileSync(file, 'utf8').split('\n'); } catch (e) { ls = []; } lineCache.set(file, ls); }
  return ls[n - 1] || '';
}
String.prototype.replace = function (pat, rep) {
  let out = orig.call(this, pat, rep);
  if (typeof this === 'string' && this.length >= 200) {
    const st = (new Error().stack || '').split('\n');
    for (let i = 2; i < st.length; i++) {
      const m = st[i].match(/\(?(\/[^():]+):(\d+):\d+\)?$/);
      if (!m || m[1] === __filename) continue;
      if (m[1].indexOf(LAB) === 0 && CTX.test(lineOf(m[1], +m[2]))) {
        const key = path.basename(m[1]) + ':' + m[2] + ' ' + String(pat).slice(0, 60);
        const s = sites.get(key) || { hit: 0, miss: 0 };
        if (FORCE) out = this;
        if (out === this) s.miss++; else s.hit++;
        sites.set(key, s);
      }
      break;
    }
  }
  return out;
};
process.on('exit', () => {
  const bad = [];
  sites.forEach((s, k) => { if (s.hit === 0 && s.miss > 0) bad.push(k); });
  if (!bad.length) return;
  console.log('  ❌ 替换未命中（反证空转）' + bad.length + ' 处：');
  bad.slice(0, 10).forEach(x => console.log('     ' + x));
  process.exitCode = 1;
});
