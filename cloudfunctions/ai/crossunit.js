// -*- coding: utf-8 -*-
// 问376（11-01 取数五题分诊）：分公司／科室领导点名问别的单位——进模型之前由程序硬拦，回 U10 规格的固定句，不调工具、不让模型自拟措辞。
// 只认完整单位名（简称太泛，如「贸易」；问527 起集采、本部的简称也认）；本单位、公司领导、建投物贸用户不算别的单位。纯程序，不查库。
'use strict';
const OU = require('./orgunits.js');
const TEXT = '这个数属于其他单位，你这边看不到。需要的话请公司领导查看。';
const SKIP = ['公司领导', '建投物贸用户'];
// 问1285-02：集采别名补「集中采购」，同 consign.ALIAS／bookgate.NAMED_RE，别名不齐就是门比 booksFor 松
// 问499／527：补简称（同 consign.ALIAS、ledgerview.NAMES）。只管两家寄存单位；别的单位仍只认全称（简称太泛）
const SHORT = { '集采分公司': ['集采', '集中采购'], '物资贸易总部': ['本部', '总部', '物贸总部'] };
function shortNamed(t, own) {
  const o = String(own || '');
  return Object.keys(SHORT).filter(u => u !== o && SHORT[u].some(a => t.indexOf(a) >= 0 && !(o && o.indexOf(a) >= 0)))[0] || '';
}
function named(q, own) {
  const t = String(q || '');
  const names = OU.ORG_EVER.concat(OU.ORG_UNITS).filter((n, i, a) => n && a.indexOf(n) === i && SKIP.indexOf(n) < 0 && n !== own);
  return names.filter(n => t.indexOf(n) >= 0 && !(own && own.indexOf(n) >= 0))[0] || shortNamed(t, own);
}
// scope：data.unitScope(me) 的结果（受限单位名，不受限为 null）
function match(q, scope) {
  if (!scope) return null;
  // 问1025：贸易分公司（自营）运营本部——点名本部放行；点名集采和别家仍拦
  if (scope === '贸易分公司') { const t = String(q || ''); const n = named(t.replace(/物资贸易总部|物贸总部|建投物贸本部|本部|总部/g, ''), scope); return n ? { id: 'crossUnit', text: TEXT } : null; }
  return named(q, scope) ? { id: 'crossUnit', text: TEXT } : null;
}
module.exports = { match, named, TEXT };
