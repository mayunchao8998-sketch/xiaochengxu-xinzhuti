// -*- coding: utf-8 -*-
// 问368：读云端 ailogs 导出（JSON，离线只读），按 cloudfunctions/ai/unans.js 同一份判法找出答不上来的题，
// 姓名／单号／手机号／车牌脱敏后写到 docs/AI答不上来/日期.md，每题带原因和问197 分诊层。
// 用法：node lab/q368_unanswered.js <ailogs导出.json> [日期YYYY-MM-DD，默认取最新一条的日期] [--out 目录]
'use strict';
const fs = require('fs'), path = require('path');
const U = require('../cloudfunctions/ai/unans.js');
let RP; try { RP = require('../cloudfunctions/ai/rephrase.js'); } catch (e) { RP = null; }
const CUST = /[一-龥]{2,8}(?:商贸|贸易|物资|建材|钢贸|实业|钢铁|集团|有限公司|公司)/g;
function scrub(s) {
  return String(s == null ? '' : s).replace(CUST, '〔客户〕').replace(/1[3-9]\d{9}/g, '〔手机〕')
    .replace(/[京津晋冀蒙辽吉黑沪苏浙皖闽赣鲁豫鄂湘粤桂琼渝川贵云藏陕甘青宁新][A-Z][A-Z0-9]{5,6}/g, '〔车牌〕')
    .replace(/[A-Za-z]{0,4}-?\d{6,}/g, '〔单号〕')
    .replace(/[一-龥]{2,3}(?=(?:本月|上月|今天|昨天|十月份|最近)?(?:出了|销售情况|发了|卖了|的出库|的销售|名下|拉走|的单|的车))/g, '〔人〕');
}
const tsOf = r => { const t = r.at instanceof Date ? r.at.getTime() : (r.at && r.at.$date ? (typeof r.at.$date === 'number' ? r.at.$date : Date.parse(r.at.$date)) : (typeof r.at === 'string' ? Date.parse(r.at) : Number(r.at))); return t > 0 ? t : 0; };
const qOf = r => String(((r.calls || [])[0] || {}).prompt || '');
const dayOf = t => { const d = new Date(t + 8 * 3600e3); return d.toISOString().slice(0, 10); };
// rows：已排好序的助手留痕；返回 [{row, u}]
function find(rows) {
  const by = {}, out = [];
  rows.forEach(r => { (by[r.openid || '?'] = by[r.openid || '?'] || []).push(r); });
  const flagged = new Map();
  Object.keys(by).forEach(k => {
    const a = by[k].slice().sort((x, y) => tsOf(x) - tsOf(y));
    a.forEach((r, i) => {
      const u = U.judge(r);
      if (u.unanswered) flagged.set(r, u);
      const nx = a[i + 1];
      if (nx && !flagged.has(r) && r.incog !== true) {
        const qf = x => (x.qfp || (RP ? RP.fp(qOf(x)) : ''));
        const cur = { at: tsOf(nx), qfp: qf(nx), intent: nx.intent, rephrase: nx.rephrase === true };
        if (U.reaskOf({ at: tsOf(r), qfp: qf(r), intent: r.intent }, cur)) flagged.set(r, U.REASK);
      }
    });
  });
  rows.forEach(r => { if (flagged.has(r)) out.push({ row: r, u: flagged.get(r) }); });
  return out;
}
function render(day, hits, total) {
  const L = ['# AI 答不上来 ' + day, '', '共 ' + hits.length + ' 条（当天助手留痕 ' + total + ' 条）。已脱敏；每天先读这份，按问197 分诊层修，不逐题特判。', ''];
  const by = {}; hits.forEach(h => { by[h.u.layer] = (by[h.u.layer] || 0) + 1; });
  L.push('| 分诊层 | 条数 |', '|---|---|'); Object.keys(by).forEach(k => L.push('| ' + k + ' | ' + by[k] + ' |'));
  L.push('', '| 时间 | 问句 | 原因 | 分诊层 | 走到的工具 |', '|---|---|---|---|---|');
  hits.forEach(h => {
    const r = h.row, tm = new Date(tsOf(r) + 8 * 3600e3).toISOString().slice(11, 16);
    const tools = (r.toolArgs || []).map(t => t && t.tool).filter(Boolean).join('、') || '无';
    L.push('| ' + tm + ' | ' + scrub(qOf(r)).replace(/\|/g, '/').replace(/\s+/g, ' ').slice(0, 80) + ' | ' + h.u.reason + ' | ' + h.u.layer + ' | ' + tools + ' |');
  });
  return L.join('\n') + '\n';
}
if (require.main === module) {
  const f = process.argv[2];
  if (!f) { console.error('用法：node lab/q368_unanswered.js <ailogs导出.json> [日期] [--out 目录]'); process.exit(2); }
  const raw = JSON.parse(fs.readFileSync(f, 'utf8'));
  const rows = (raw.data || raw).filter(r => r && r.action === 'assistant' && r.incog !== true);
  const oi = process.argv.indexOf('--out'), dir = oi > 0 ? process.argv[oi + 1] : path.join(__dirname, '..', 'docs', 'AI答不上来');
  const dArg = process.argv[3] && /^\d{4}-\d{2}-\d{2}$/.test(process.argv[3]) ? process.argv[3] : dayOf(Math.max.apply(null, rows.map(tsOf)));
  const dayRows = rows.filter(r => tsOf(r) && dayOf(tsOf(r)) === dArg);
  const hits = find(dayRows);
  fs.mkdirSync(dir, { recursive: true });
  const p = path.join(dir, dArg + '.md');
  fs.writeFileSync(p, render(dArg, hits, dayRows.length), 'utf8');
  console.log('写入 ' + p + '，共 ' + hits.length + ' 条');
}
module.exports = { scrub, find, render };
