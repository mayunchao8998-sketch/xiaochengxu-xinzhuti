'use strict';
// -*- coding: utf-8 -*-
// d5210 · aiask 回答对象字段不被行内注释吞掉（审核 11-01 插单；来源 2f4b6f7b 的 // 注释吞掉 pk/tbl/grid/rows/done/foot 等字段）
//   用词法扫描（跳过字符串、注释）取 this.push({ who:'ai', kind:'answer' … }) 对象字面量的顶层键，必须含 REQ 里每一项。
//   反证：node lab/d5210_aiask_push_fields.js --bug  把一段行内注释塞回字段中间，必须红（退出码 1）
const fs = require('fs'), path = require('path');
const REQ = ['who', 'kind', 'blocks', 'pk', 'tbl', 'tbv', 'grid', 'rows', 'done', 'foot', 'links'];
const bug = process.argv.includes('--bug');
let s = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.js'), 'utf8');
const head = "this.push({ who: 'ai', kind: 'answer'";
let at = s.indexOf(head);
if (at < 0) { console.log('❌ 找不到回答 push'); process.exit(1); }
if (bug) { const k = s.indexOf(' pk:', at); s = s.slice(0, k) + '   // 反证：行内注释' + s.slice(k); }
// 词法扫描：从 { 起，收顶层键
function topKeys(t, i) {
  const keys = []; let depth = 0, expectKey = true;
  for (; i < t.length; i++) {
    const c = t[i], d = t[i + 1];
    if (c === '/' && d === '/') { while (i < t.length && t[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { i = t.indexOf('*/', i + 2) + 1; continue; }
    if (c === "'" || c === '"' || c === '`') { const q = c; for (i++; i < t.length && t[i] !== q; i++) if (t[i] === '\\') i++; continue; }
    if ('({['.includes(c)) { depth++; if (depth === 1) expectKey = true; continue; }
    if (')}]'.includes(c)) { depth--; if (depth === 0) break; continue; }
    if (depth === 1) {
      if (c === ',') { expectKey = true; continue; }
      if (expectKey) { const m = /^\s*([A-Za-z_$][\w$]*)\s*:/.exec(t.slice(i, i + 80)); if (m) { keys.push(m[1]); i += m[0].length - 1; expectKey = false; } else if (!/\s/.test(c)) expectKey = false; }
    }
  }
  return keys;
}
const keys = topKeys(s, s.indexOf('{', at));
let bad = 0;
REQ.forEach(k => { const o = keys.includes(k); if (!o) bad++; console.log((o ? '  ✅ ' : '  ❌ ') + '回答对象含字段 ' + k); });
console.log('  顶层键共 ' + keys.length + ' 个');
console.log(bad ? '❌ d5210 失败 ' + bad + ' 项' : '✅ d5210 全部通过');
process.exit(bad ? 1 : 0);
