// -*- coding: utf-8 -*-
// d4925 · 问368 答不上来由程序判：拒答／没查到／超时／连接失败／工具出错／点踩／5 分钟内换说法重问；脱敏；云端留痕处写 unanswered。
// 反证 D4925_MUT=loose 把「没查到」判定放宽（只认「没查到」三字外全不认且超时不认），必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const fs = require('fs'), path = require('path');
const U = require('../cloudfunctions/ai/unans.js');
const Q = require('./q368_unanswered.js');
let N = 0, K = 0;
const ok = (c, m) => { N++; if (!c) K++; console.log((c ? '通过 ' : '失败 ') + m); };
const loose = process.env.D4925_MUT === 'loose';
const J = r => { const u = U.judge(r); return loose ? (u.reason === '没查到' || u.reason === '超时' ? { unanswered: false } : u) : u; };
const row = (q, out, x) => Object.assign({ action: 'assistant', ok: true, openid: 'o1', at: 1e12, calls: [{ prompt: q, output: out }], toolArgs: [{ tool: 'getStock' }] }, x || {});
ok(J(row('库存', '这个我没查到')).reason === '没查到', '答「没查到」判答不上来');
ok(J(row('库存', '好', { ok: false, err: '模型调用超时（总预算用尽）' })).reason === '超时', '超时判答不上来');
ok(J(row('库存', '', { calls: [{ prompt: 'x', error: 'ECONNRESET' }] })).reason === '连接失败', '连接失败判答不上来');
ok(J(row('库存', '', { refused: true })).reason === '拒答', '拒答判答不上来');
ok(J(row('库存', '', { calls: [{ prompt: 'x', error: '工具 getX 参数错' }] })).reason === '工具出错', '工具出错判答不上来');
ok(J(row('库存', '共 12 吨', { bad: { at: 1 } })).reason === '点踩', '点踩判答不上来');
ok(J(row('库存', '共 12 吨')).unanswered === false, '正常回答不判');
ok(U.judge(row('库存', '没查到', { incog: true })).unanswered === false, '无痕不判');
ok(U.judge(row('库存', '没查到', { toolArgs: [] })).layer === U.L.pick, '没走到工具归「选错或没选工具」');
const a = { at: 1e12, qfp: 'a', intent: 'getStock' }, b = { at: 1e12 + 4 * 60000, qfp: 'b', intent: 'getStock' }, c = { at: 1e12 + 6 * 60000, qfp: 'b', intent: 'getStock' };
ok(U.reaskOf(a, b) === true && U.reaskOf(a, c) === false, '5 分钟内换说法算重问，超 5 分钟不算');
const rows = [row('张三本月出了多少 13812345678 晋A12345 单号 CK20261030001', '共 3 吨', { at: 1e12, qfp: 'a', intent: 'getOutbound' }), row('张三这个月发了多少', '共 3 吨', { at: 1e12 + 3 * 60000, qfp: 'b', intent: 'getOutbound' })];
const hits = Q.find(rows);
ok(hits.length === 1 && hits[0].u.reason === '5分钟内换说法重问', '离线脚本：重问标在前一条');
const md = Q.render('2026-10-31', hits, 2);
ok(!/13812345678|晋A12345|CK20261030001|张三/.test(md) && /〔手机〕/.test(md), '输出脱敏：手机号、车牌、单号、人名不出现');
ok(/分诊层/.test(md) && /5分钟内换说法重问/.test(md), '输出带原因和分诊层');
const src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/index.js'), 'utf8');
ok(/require\('\.\/unans\.js'\)\.judge\(rec0\)/.test(src) && /unanswered: true, unansReason: '点踩'/.test(src), '云端留痕处写 unanswered 和原因（含点踩）');
console.log('共 ' + N + ' 项，通过 ' + (N - K) + '，失败 ' + K);
process.exit(K ? 1 : 0);
