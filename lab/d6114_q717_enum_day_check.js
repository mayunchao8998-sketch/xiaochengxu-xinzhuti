// -*- coding: utf-8 -*-
// d6114 · 问717 O012cdc（审核 11-08 裁定，程序硬拦层）：「9月11日、16日、19日」这类月日后顿号并列的裸 N日，
//   原来只按「任一月有这个日」放过；现在按同一个月逐个核，出处里没有 9-16 就判出。只加严。
// 反证：D6114_MUT=noenum 撤掉新增检查 → 编造并列日那几条变红。末行「共 N 项，通过 M，失败 K」
const fs = require('fs'), path = require('path'), Module = require('module');
require('./d2050_common');
const FILE = path.join(__dirname, '..', 'cloudfunctions/ai/assistant.js');
const SRC = fs.readFileSync(FILE, 'utf8');
function loadWith(src) { const m = new Module(FILE, null); m.filename = FILE; m.paths = Module._nodeModulePaths(path.dirname(FILE)); m._compile(src, FILE); return m.exports; }
const MUT = process.env.D6114_MUT || '';
let src = SRC;
if (MUT) { const k = '// 问717 O012cdc：'; const i = src.indexOf(k); if (i < 0) { console.log('撤修锚点没找到'); process.exit(3); } const ls = src.lastIndexOf('\n', i) + 1; const le = src.indexOf('\n', i); src = src.slice(0, ls) + src.slice(le); }
const A = loadWith(src);
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const u = (t, s) => A.unverifiedNumbers(t, s, [], {});
// 出处：9 月 11 日一车，另有 8 月 16 日、10 月 19 日的别的日期（让「任一月有 16、19」成立，正是原漏洞）
const S = [{ rows: [{ date: '2026-09-11', t: 5 }, { date: '2026-08-16', t: 3 }, { date: '2026-10-19', t: 2 }] }];
let r;
r = u('三笔分别在9月11日、16日、19日。', S); ok(r.indexOf('9月16日') >= 0 && r.indexOf('9月19日') >= 0, 'a1 编造并列日 16、19 判出（' + JSON.stringify(r) + '）');
r = u('三笔分别在9月11日、16日。', S); ok(r.indexOf('9月16日') >= 0 && r.indexOf('9月19日') < 0, 'a2 只判没出处的那个');
const S2 = [{ rows: [{ date: '2026-09-11' }, { date: '2026-09-16' }, { date: '2026-09-19' }] }];
r = u('三笔分别在9月11日、16日、19日。', S2); ok(r.length === 0, 'b1 出处里真有这三天不误伤（' + JSON.stringify(r) + '）');
r = u('9月11日和16日各一车。', S2); ok(r.length === 0, 'b2 「和」连接的真日期不误伤');
r = u('9月11日到货。', S2); ok(r.length === 0, 'b3 单个真日期不误伤');
r = u('9月11日到货。', S); ok(r.length === 0, 'b4 单个真日期（别的日也在出处里）不误伤');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
