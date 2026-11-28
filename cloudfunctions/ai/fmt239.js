// -*- coding: utf-8 -*-
'use strict';
// 2026-10-31 问234-⑥：统一金额格式出口。元＝2 位小数＋千分位；吨、万元＝3 位小数。表格单元格出口统一过一遍，各工具不再各写各的。
const grp = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
function yuan(n) { const v = Number(n); if (!isFinite(v)) return String(n); const s = Math.abs(v).toFixed(2); const [i, f] = s.split('.'); return (v < 0 ? '-' : '') + grp(i) + '.' + f; }
function fix3(n) { const v = Number(n); if (!isFinite(v)) return String(n); const a = Math.abs(v).toFixed(3).split('.'); return (v < 0 ? '-' : '') + grp(a[0]) + '.' + a[1]; }   // 落地A二 N3：吨、万元 3 位也加千分位
const NUM = /^-?\d+(?:\.\d+)?$/;
// 表头判类：含「万元」→3 位；含「吨」（数量）→3 位；含 价／金额／成本／元／款／额／毛利 等钱字 → 元 2 位。
//   「每吨…」「…/吨」里的「吨」是单价分母不是数量：先摘掉再判，「每吨测算毛利（未扣资金成本）」这类表头没写单位也按元出（问233-3，按规则判不逐列特判）；率、占比不动。
function kindOf(k) {
  const t = String(k || '');
  if (/率|占比|比例|%/.test(t)) return '';
  if (/调整(?:单|张数)?$/.test(t) && !/金额|额|元/.test(t)) return '';   // 落地A二 N2：价差调整是张数，不按钱字判
  if (/万元/.test(t)) return 'wan';
  const u = t.replace(/每吨|元?\s*[\/／]\s*吨/g, '');
  if (/吨/.test(u) && !/元|价/.test(u)) return 'ton';
  if (/价|金额|成本|额|款|货值|运费|元|毛利|利润|盈亏|差价|涨跌/.test(t)) return 'yuan';
  return '';
}
function fixTable(rows) {
  let n = 0;
  (rows || []).forEach(r => { if (r && typeof r === 'object') Object.keys(r).forEach(k => {
    const v = r[k]; if (!(typeof v === 'number' || (typeof v === 'string' && NUM.test(v.trim())))) return;
    const kd = kindOf(k); let out = v;
    if (kd === 'yuan') out = yuan(v); else if (kd === 'wan' || kd === 'ton') out = fix3(v);
    if (out !== v) { r[k] = out; n++; }
  }); });
  return n;
}
// 出口断言：表里还有没格式化的钱／吨数格，返回问题清单（演练和线上日志用）
function audit(rows) {
  const bad = [];
  (rows || []).forEach((r, i) => { if (r && typeof r === 'object') Object.keys(r).forEach(k => {
    const v = r[k]; if (!(typeof v === 'number' || (typeof v === 'string' && NUM.test(v.trim())))) return;
    const kd = kindOf(k);
    if (kd === 'yuan' && String(v) !== yuan(v)) bad.push(i + ':' + k);
    if ((kd === 'wan' || kd === 'ton') && String(v) !== fix3(v)) bad.push(i + ':' + k);
  }); });
  return bad;
}
module.exports = { yuan, fix3, fixTable, audit, kindOf };
