// -*- coding: utf-8 -*-
// 问652-②（照问197「先治慢」、问313 第 2、4 条）：同一问的取数轮数封顶、同参复用的键归一、工具结果送模型前压成短表。
// 纯函数，不读库、不调模型。
'use strict';
// 一问最多让模型自己选几轮工具（跨首答、重答、补问共数）；到数后一律用已取数成文，不再给工具
const CAP = 2;
// 按「截至今天」查的汇总类工具：end 写到今天以后（本月写到月底）没有更多数，换成今天，同问里不同写法的同一个区间才复用同一份结果
const TO_TODAY = ['getBizSummary', 'getMySales', 'getMyProfit'];
function clampEnd(name, safe, today) {
  if (!safe || TO_TODAY.indexOf(name) < 0 || !today) return false;
  const e = String(safe.end || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(e) && e > today) { safe.end = today; return true; }
  return false;
}
// 参数按键名排序后的串（键序不同的同参数算同一个）
function canon(v) { return Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : (v && typeof v === 'object') ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v === undefined ? null : v); }
const memoKey = (name, safe) => name + '|' + canon(safe);

// 送模型的表：对象数组每行重复列名，改成「列名一份＋每行只放值」；数一字不改，只去重复的列名。只对体积最大的三个工具＋漏斗（问1004-135：七行三列，去重复列名省约 110 字）做
const SQUEEZE = ['getSales', 'getOutbound', 'getStock', 'getFunnel'];
function squeezeTable(result, name) {
  if (SQUEEZE.indexOf(name) < 0 || !result || typeof result !== 'object' || !Array.isArray(result.table) || result.table.length < 3) return result;
  const rows = result.table;
  if (!rows.every(r => r && typeof r === 'object' && !Array.isArray(r))) return result;
  const cols = [];
  rows.forEach(r => Object.keys(r).forEach(k => { if (cols.indexOf(k) < 0) cols.push(k); }));
  const out = Object.assign({}, result);
  out.table = { 列: cols, 行: rows.map(r => cols.map(k => (r[k] === undefined ? null : r[k]))) };
  return out;
}
module.exports = { CAP, TO_TODAY, clampEnd, canon, memoKey, SQUEEZE, squeezeTable };
