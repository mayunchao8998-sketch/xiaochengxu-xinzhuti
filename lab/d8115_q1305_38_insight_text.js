// -*- coding: utf-8 -*-
// d8115 · 问1305-38（问1196-06）：经营报告「为什么那一句」的 ai 是三句对象，页面不许显示 [object Object]。
// 反证：把 okV 改回 String(d.ai) 必红；去掉 insightText 里对象分支必红。
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/report/index.js'), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function build(src) {
  const m = src.match(/const insightText = [^\n]*\n/); const o = src.match(/const okV = [^\n]*\n/);
  if (!m || !o) return null;
  return new Function(m[0] + 'const d0 = x => x;\n' + o[0].replace('const okV', 'var okV') + '\nreturn okV;')();
}
function check(okV, tag) {
  const r1 = okV({ ai: { main: '主因一句。', second: '次因一句。', anomaly: '异常一句。' } }).ai;
  const r2 = okV({ ai: '一句话' }).ai, r3 = okV({ ai: null }).ai, r4 = okV({ ai: { main: '只有主因。' } }).ai;
  return [r1 === '主因一句。次因一句。异常一句。', r2 === '一句话', r3 === '', r4 === '只有主因。', r1.indexOf('[object') < 0];
}
const okV = build(SRC);
ok(!!okV, '静态：insightText 与 okV 原句都在');
const good = okV ? check(okV) : [false];
ok(good.every(Boolean), '对象三句拼成一段、字符串照旧、空给空、缺句不补「undefined」（' + good.join(',') + '）');
const m1 = SRC.replace("ai: insightText(d.ai) })", "ai: String(d.ai || '') })");
const r1 = build(m1); ok(r1 && check(r1).some(x => !x), '反证：okV 改回 String(d.ai) 后变红（显示 [object Object]）');
const m2 = SRC.replace("(a && typeof a === 'object') ?", "false ?");
const r2 = build(m2); ok(r2 && check(r2).some(x => !x), '反证：去掉对象分支后变红');
const wx = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/report/index.wxml'), 'utf8');
ok(wx.indexOf('{{dtAi.ai}}') >= 0, '静态：页面直接显示 dtAi.ai（已是字符串）');
console.log(bad ? '\n✗ d8115 有失败 ' + bad : '\n✓ d8115 全部通过');
process.exit(bad ? 1 : 0);
