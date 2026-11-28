// -*- coding: utf-8 -*-
// d5942 · 问592 后续②：回流卷脱敏 scrub 不把时间词、代词当人名换成〔人〕；真人名照换，手机、车牌、数照脱。
// 反证 D5942_MUT=noguard（撤掉 NOT_NAME 判断）→ 第 1～4 项变红。末行「共 N 项，通过 M，失败 K」。
'use strict';
const path = require('path');
const MUT = process.env.D5942_MUT || '';
const P = path.join(__dirname, 'ai_bank/backflow.js');
if (MUT === 'noguard') {
  const fs = require('fs'), rd = fs.readFileSync;
  fs.readFileSync = function (f, ...r) { const t = rd.call(this, f, ...r); return String(f) === P && typeof t === 'string' ? t.replace("m => (NOT_NAME.test(m) ? m : '〔人〕')", "'〔人〕'") : t; };
  const Mod = require('module'), js = Mod._extensions['.js'];
  Mod._extensions['.js'] = function (m, f) { if (f === P) { const src = fs.readFileSync(f, 'utf8'); if (src.indexOf("NOT_NAME.test(m)") >= 0) { console.log('撤修没生效'); process.exit(3); } return m._compile(src, f); } return js(m, f); };
}
const { scrub } = require(P);
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const eq = (q, want, tag) => { const g = scrub(q); ok(g === want, tag + '：「' + q + '」→「' + g + '」'); };
eq('最近出了多少货', '最近出了多少货', '1 最近 不当人名');
eq('近期发了几车', '近期发了几车', '2 近期 不当人名');
eq('这个月出了多少货', '这个月出了多少货', '3 这个月 不当人名');
eq('我们最近卖了多少', '我们最近卖了多少', '4 我们最近 不当人名');
eq('王五出了多少货', '〔人〕出了多少货', '5 真人名照换');
eq('张三本月出了多少', '〔人〕本月出了多少', '6 人名带时间词照换');
eq('13800001111 晋A12345 出了 30 吨', '〔手机〕 〔车牌〕 出了 〔数〕', '7 手机、车牌、数照脱');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
