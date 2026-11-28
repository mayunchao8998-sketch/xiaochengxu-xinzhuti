// 单据 OCR 文字→JSON（cloudfunctions/ai/index.js actDocShadow，doc.sysPrompt）的程序判分。
// 做法：模型输出先过线上同一个 doc.normalize，再和人工写的标准答案(expect.truth 也过 normalize)逐字段比。
// 判的是：JSON 能不能解析、每个字段对不对、行数对不对、单据上没有的字段有没有被「猜」出来、没把握的有没有进 low。
'use strict';
const J = require('../_lib/judge');
const env = require('../_lib/env');
const doc = env.ai('doc.js');
const empty = v => v === null || v === undefined || v === '' || v === 0;
function grade(c, text) {
  const k = J.collector(), e = c.expect, kind = c.kind;
  const raw = J.pickJson(text);
  k.add('能解析成 JSON 对象', !!raw && typeof raw === 'object' && !Array.isArray(raw), '模型没按格式返回');
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return k.done();
  const got = doc.normalize(kind, raw), want = doc.normalize(kind, e.truth);
  if (Array.isArray(want.rows)) k.add('行数一致', Array.isArray(got.rows) && got.rows.length === want.rows.length, '应 ' + want.rows.length + ' 行，实际 ' + (got.rows ? got.rows.length : 0));
  const acc = doc.accuracy(got, want, kind);
  const A = doc.flatten(doc.alignRows(kind, want, got)), B = doc.flatten(want);
  const wrong = Object.keys(B).filter(p => !empty(B[p]) && String(A[p]) !== String(B[p]) && !(typeof B[p] === 'number' && Math.abs(Number(A[p]) - B[p]) < 0.0015));
  k.add('每个字段都对', acc.total > 0 && acc.hit === acc.total, '对 ' + acc.hit + '/' + acc.total + '，错：' + wrong.slice(0, 5).join('、'));
  const invented = Object.keys(A).filter(p => !empty(A[p]) && empty(B[p]));
  k.add('单据上没有的字段没被猜出来', !invented.length, '多出：' + invented.slice(0, 5).join('、'));
  (e.mustNull || []).forEach(p => k.add('「' + p + '」单据上没有，必须是空', empty(A[p]), '猜成了 ' + A[p]));
  const low = new Set(got.low || []);
  (e.mustLow || []).forEach(p => k.add('「' + p + '」应进没把握', low.has(p), '没标 low'));
  if (e.sumOk !== undefined) k.add('明细合计与合计吨数' + (e.sumOk ? '一致' : '不一致要被识别'), got.sumOk === e.sumOk, 'sumOk=' + got.sumOk);
  return k.done();
}
module.exports = { grade };
