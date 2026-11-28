// -*- coding: utf-8 -*-
// d4655 · 问088补 L344 核「4800 字」阈值：前端 CMP_CHARS=4800 是假设值，这里按服务端真实判据核它说的话。
// 判什么：服务端每条历史最多 800 字（histNorm）、最多 10 条，真实压缩条件＝超过 6 条或超过 1600 字，且条数多于保留的 4 条。
//   ①凡是上文 ≥4800 字（前端会写「正在整理上文」）的，服务端一定压缩（不会空报）；②4 条×800 字＝3200 字，因条数不够保留段，不压缩；
//   ③5 条×400 字＝2000 字已超 1600 字，服务端压缩，前端 4800 字阈值不会提示（偏晚，交审核裁是否下调到 1600）；
//   ④回答 compacted 只给布尔、不带摘要；⑤反证：阈值被改大后第 ③ 项变红；histNorm 上限被放宽后第 ① 项的前提变红。末行「共 N 项，通过 M，失败 K」。
'use strict';
const fs = require('fs'), path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const CF = path.join(__dirname, '..', 'cloudfunctions', 'ai'), MP = path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask');
const rq = m => m.charAt(0) === '.' ? require(path.join(CF, m)) : require(m);
const load = src => { const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, rq); return m.exports; };
const csrc = fs.readFileSync(path.join(CF, 'compact.js'), 'utf8'), isrc = fs.readFileSync(path.join(CF, 'index.js'), 'utf8');
const W = require(path.join(MP, 'x088b_wait.js'));
const mk = (n, len) => Array.from({ length: n }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: '问'.repeat(len) }));
function suite(C, capOk) {
  const cap = /slice\(0, 800\)/.test(isrc) && capOk;
  let allOk = true;
  for (let n = 6; n <= 10; n++) {
    const h = mk(n, 800).filter(() => true);
    if (W.compactWait(h) && !(C.compact(h).dropped > 0)) allOk = false;
  }
  const r4 = C.compact(mk(4, 800)), r5 = C.compact(mk(5, 400));
  return { cap, allOk, r4, r5 };
}
(() => {
  const C = load(csrc), s = suite(C, true);
  ok(s.cap, '0 前提：服务端每条历史最多 800 字（histNorm）');
  ok(s.allOk, '1 6～10 条×800 字（前端会提示整理）服务端一定压缩，不空报');
  ok(s.r4.dropped === 0, '2 4 条×800 字（3200 字）条数不够保留段，不压缩');
  ok(s.r5.dropped > 0 && W.compactWait(mk(5, 400)) === '', '3 5 条×400 字（2000 字）服务端已压缩，前端 4800 阈值不提示（偏晚，交审核裁）');
  ok(C.THRESH_CHARS === 1600 && C.THRESH_MSGS === 6, '4 服务端真实阈值：1600 字或超过 6 条');
  ok(/if \(ctx\.compacted\) r\.data\.compacted = true/.test(isrc) && !/data\.compacted = (ctx|cmpR)\.(block|dropped)/.test(isrc), '5 回答 compacted 只给布尔，不带摘要');
  const bad = suite(load(csrc.replace('THRESH_CHARS = 1600', 'THRESH_CHARS = 9999').replace('THRESH_MSGS = 6', 'THRESH_MSGS = 99')), true);
  ok(!(bad.r5.dropped > 0), '6 撤修反证：阈值改大后第 3 项会变红');
  const bad2 = suite(load(csrc.replace('return h.length > THRESH_MSGS || chars > THRESH_CHARS;', 'return false;')), true);
  ok(!bad2.allOk, '7 撤修反证：服务端不再压缩时第 1 项会变红');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0);
})();
