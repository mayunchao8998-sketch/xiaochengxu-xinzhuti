// -*- coding: utf-8 -*-
'use strict';
// 2026-10-31 问234-②：统一的「时间口径」模块。日期由程序定，模型不决定起止。
//  「截止目前／至今／累计／一共／总共／迄今／到现在」没说起点＝从有数据的第一天算起，回答首句必须写明起点；
//  今年／本月／上月／本周等有明确范围的，仍走 assistant.rangeOf，不在这里改。
const OPEN_RE = /截止(?:到)?(?:目前|现在|今天|当前|此刻)?|迄今|至今|到现在|到目前|累计|累积|总共|一共|共计|历史上|从来|所有时间|全部时间/;
const EXPLICIT_RE = /今年|本年|去年|上年|本月|这个月|上个?月|本周|这周|上周|昨天|今天(?!.*(?:截止|至今))|前天|\d{1,2}\s*月|\d{4}\s*[-年]|最近|近\d+\s*[天日周月]/;
// 问句是不是「开放起点」：有累计类词，且没有给出明确起止
function isOpen(q) { const t = String(q || ''); return OPEN_RE.test(t) && !EXPLICIT_RE.test(t.replace(/截止(?:到)?(?:目前|现在|今天)/g, '')); }
// 「今年至今」「今年一共」：起点＝今年 1 月 1 日
function isYtd(q) { return /今年|本年/.test(String(q || '')) && OPEN_RE.test(String(q || '')); }
// 有数据的第一天（只看这几类单据的日期）
function dataStart(os, modes) {
  let m = '';
  (os || []).forEach(o => { if (o && !o.voided && (!modes || modes.indexOf(o.mode) >= 0) && o.date && (!m || String(o.date) < m)) m = String(o.date); });
  return m;
}
// 返回 { from, to, kind, words }；不属于这几类返回 null
function resolve(q, today, startDate) {
  const t = String(q || '');
  if (isYtd(t)) return { from: today.slice(0, 4) + '-01-01', to: today, kind: '今年至今', words: (t.match(/今年|本年/) || [''])[0] };
  if (isOpen(t)) return { from: startDate || today.slice(0, 4) + '-01-01', to: today, kind: '累计', open: true, words: (t.match(OPEN_RE) || [''])[0] };
  return null;
}
module.exports = { isOpen, isYtd, dataStart, resolve, OPEN_RE };
