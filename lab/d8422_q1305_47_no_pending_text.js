// -*- coding: utf-8 -*-
// d8422 · 问1305-47（问1166：单据不待核）：AI 系出数函数遇到没有数时写页面通用的「—」，不写「待核」。
//   1 运行：dailybrief.programText 本期／上期全空 → 句子里没有「待核」，有「—」；有数照旧 3 位小数＋单位
//   2 静态扫：AI 系（cloudfunctions/ai、briefDesk、marketBrief、dailyExportMail、expertIngest 的 .js，不含 runtime 副本）
//     代码里（去掉注释）凡含「待核」的字符串字面量，必须在白名单（禁词表／守则／业务状态名）里；新冒出一处就红
// 反证 D8422_MUT=wan（dailybrief 空值改回「待核」）→ 运行项红；D8422_MUT=leak（给 ai/core.js 加一句出数「待核」字面量）→ 静态扫红。
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/d8422_q1305_47_no_pending_text.js
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
const CF = path.join(__dirname, '..', 'cloudfunctions');
const MUT = process.env.D8422_MUT || '';
const rd = fs.readFileSync;
const MUTS = {
  wan: [path.join(CF, 'ai', 'dailybrief.js'), "!Number.isFinite(Number(v)) ? '—' : t3(v) + ' 万元'", "!Number.isFinite(Number(v)) ? '待核' : t3(v) + ' 万元'"],
  leak: [path.join(CF, 'ai', 'core.js'), "const r2 = require('./price.js').r2;", "const r2 = require('./price.js').r2; const _leak = x => (x == null ? '待核' : x);"]
};
let mutHit = false;
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('未知反证 ' + MUT); process.exit(3); }
  const edit = (f, t) => { if (path.resolve(String(f)) !== m[0] || typeof t !== 'string') return t; if (t.indexOf(m[1]) < 0) { console.log('反证锚点不在：' + MUT); process.exit(3); } mutHit = true; return t.split(m[1]).join(m[2]); };
  fs.readFileSync = function (f, ...r) { return edit(f, rd.call(this, f, ...r)); };
  const Mod = require('module'), js = Mod._extensions['.js'];
  Mod._extensions['.js'] = function (mod, fn) { if (path.resolve(fn) !== m[0]) return js(mod, fn); mod._compile(edit(fn, rd.call(fs, fn, 'utf8')), fn); };
  process.on('exit', () => { if (!mutHit) console.log('反证没生效'); });
}
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };

// 1 运行
const DB = require(path.join(CF, 'ai', 'dailybrief.js'));
const txt = DB.programText('week', { 本期: {}, 上期: { 销售额万元: null, 毛利万元: undefined } });
ok(!/待核/.test(txt) && txt.indexOf('销售额 —，毛利 —') >= 0 && txt.indexOf('入库 —、出库 —、直发 —') >= 0, '1a 没有数时写「—」不写「待核」 ← ' + txt.slice(0, 60));
const t2 = DB.programText('month', { 本期: { 销售额万元: 10.73, 毛利万元: 0.1, 入库吨: 5, 出库吨: 0, 直发吨: 2.5 }, 上月同期: { 销售额万元: 8, 毛利万元: 1 } });
ok(/销售额 10\.730 万元，毛利 0\.100 万元/.test(t2) && /入库 5\.000 吨、出库 0\.000 吨、直发 2\.500 吨/.test(t2) && !/待核/.test(t2), '1b 有数照旧 3 位小数＋单位 ← ' + t2.slice(0, 70));

// 2 静态扫
const FILES = [];
['ai', 'briefDesk', 'marketBrief', 'dailyExportMail', 'expertIngest'].forEach(d => {
  const dir = path.join(CF, d);
  (function walk(p) { fs.readdirSync(p, { withFileTypes: true }).forEach(e => { const q = path.join(p, e.name); if (e.isDirectory()) { if (e.name !== 'node_modules' && e.name !== 'runtime') walk(q); } else if (/\.js$/.test(e.name)) FILES.push(q); }); })(dir);
});
// 去注释并取字符串字面量（状态机：'' "" `` 与 // /* */；正则字面量里的引号极少，按字符串处理不致漏判「待核」）
function literals(src) {
  const out = []; let i = 0, n = src.length;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++; i += 2; continue; }
    if (c === "'" || c === '"' || c === '`') {
      let j = i + 1, s = '';
      while (j < n && src[j] !== c) { if (src[j] === '\\') { s += src[j + 1]; j += 2; continue; } if (c !== '`' && src[j] === '\n') break; s += src[j]; j++; }
      out.push(s); i = j + 1; continue;
    }
    i++;
  }
  return out;
}
// 白名单：[文件后缀, 字面量里必含的片段]——禁词表、写稿守则、业务状态名、专家来源标记，都不是「出数的空值兜底」
const ALLOW = [
  ['ai/claimcheck.js', '待核'],                       // STATUS 状态词表（核对模型断言用，不输出）
  ['ai/dailybrief.js', '不写「待核」「磅差」'],       // 写稿守则：禁写
  ['briefDesk/facts.js', '不写「待核」「磅差」'],     // 写稿守则：禁写
  ['briefDesk/gate.js', '待核'], ['expertIngest/gate.js', '待核'],   // FORBID 禁词表
  ['briefDesk/sim.js', '另有待核吨数'],               // 闸门反证用的坏稿
  ['expertIngest/core.js', '待核'],                   // 专家来源机构标记（不是数）
  // 问1305-49：改单状态名已改「待确认」，state12 不再白名单
  // 问1305-48：导出表回款列已去「·待核」，exportCore 不再白名单
];
const hits = [];
FILES.forEach(f => {
  let src; try { src = rd.call(fs, f, 'utf8'); } catch (e) { return; }
  if (MUT && path.resolve(f) === MUTS[MUT][0]) src = fs.readFileSync(f, 'utf8');   // 反证：经钩子读到改过的源码
  literals(src).forEach(s => { if (s.indexOf('待核') >= 0) hits.push([path.relative(CF, f).split(path.sep).join('/'), s]); });
});
const bad = hits.filter(([f, s]) => !ALLOW.some(([af, frag]) => f === af && s.indexOf(frag) >= 0));
ok(FILES.length > 100 && hits.length > 5, '2a 静态扫覆盖 ' + FILES.length + ' 个文件，见到 ' + hits.length + ' 处白名单内字面量（防空扫）');
ok(bad.length === 0, '2b 出数代码里没有白名单外的「待核」字面量' + (bad.length ? ' ← ' + bad.map(b => b[0] + '：' + b[1].slice(0, 30)).join('；') : ''));
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0);
