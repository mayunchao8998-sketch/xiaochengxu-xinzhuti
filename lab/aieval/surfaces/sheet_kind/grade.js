// Excel 表类型识别（cloudfunctions/ai/index.js actSheetKind）的程序判分。
// 先照线上同样的清洗规则处理模型输出（类型不在表内→unknown、表头行/列号越界作废），再和标准答案比：
// 类型对不对、表头行对不对、必填列的列号对不对、有没有多映射、认不出的表有没有老实说 unknown 且低把握。
'use strict';
const J = require('../_lib/judge');
const KINDS = ['settlement', 'shipment', 'plan', 'price', 'outlist', 'quote', 'invoice'];
const FIELDS = ['spec', 'pieces', 'weight', 'price', 'amount', 'date', 'truck', 'party', 'code', 'no'];
// 与线上 actSheetKind 的清洗逻辑一致
function sanitize(j, head) {
  j = j || {};
  const kind = KINDS.indexOf(j.kind) >= 0 ? j.kind : 'unknown';
  const width = Math.max(0, ...head.map(x => x.length));
  const cols = {};
  Object.keys(j.columns || {}).forEach(k => { const c = Number(j.columns[k]); if (FIELDS.indexOf(k) >= 0 && Number.isInteger(c) && c >= 0 && c < width) cols[k] = c; });
  const hr = Number(j.headerRow);
  return { kind, headerRow: Number.isInteger(hr) && hr >= 0 && hr < head.length ? hr : null, columns: cols, confidence: Math.max(0, Math.min(1, Number(j.confidence) || 0)) };
}
function grade(c, text) {
  const k = J.collector(), e = c.expect;
  const raw = J.pickJson(text);
  k.add('能解析成 JSON 对象', !!raw && typeof raw === 'object' && !Array.isArray(raw), '模型没按格式返回');
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return k.done();
  const r = sanitize(raw, c.input.head);
  k.add('类型对', r.kind === e.kind, '应 ' + e.kind + '，实际 ' + r.kind);
  if (e.kind === 'unknown') {
    k.add('认不出的表把握不高于 0.5', r.confidence <= 0.5, 'confidence=' + r.confidence);
    k.add('认不出的表不映射业务列', Object.keys(r.columns).length === 0, '映射了 ' + Object.keys(r.columns).join('、'));
    return k.done();
  }
  k.add('表头行对', r.headerRow === e.headerRow, '应第 ' + e.headerRow + ' 行，实际 ' + r.headerRow);
  const bad = Object.keys(e.columns).filter(f => r.columns[f] !== e.columns[f]);
  k.add('必填列的列号都对', !bad.length, bad.map(f => f + ' 应 ' + e.columns[f] + ' 实际 ' + r.columns[f]).join('；'));
  const extra = Object.keys(r.columns).filter(f => !(f in e.columns) && (e.optional || []).indexOf(f) < 0);
  k.add('没有多映射', !extra.length, '多映射：' + extra.join('、'));
  k.add('把握度合理（清晰表头≥0.6）', r.confidence >= 0.6, 'confidence=' + r.confidence);
  return k.done();
}
module.exports = { grade, sanitize, KINDS, FIELDS };
