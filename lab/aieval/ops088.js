// -*- coding: utf-8 -*-
// 问088 评测与运维只读工具（L211 L224 L225 L231 L232 L233 L238 L242 L243 L258 L262 L264 L265）。
// 全是纯函数：输入是评测结果行／打码留痕导出，输出是数和文字；不连线上、不调模型、不读密钥、不写文件。
'use strict';
const crypto = require('crypto');

// ---- L211 点踩率只当线索 ----
function badRateLine(total, bad) {
  const n = Number(total) || 0, b = Number(bad) || 0;
  if (!n) return '点踩率：无样本（线索口径，不是质量分）';
  return '点踩率：' + b + '/' + n + '＝' + (b / n * 100).toFixed(1) + '%（线索口径，不是质量分，不进通过率）';
}

// ---- L224 报告写明哪一层拦下的 ----
// 判分项名 -> 拦截层。没登记的项归「其他」，不静默丢
const LAYERS = {
  '工具选择': ['tools', 'noTools'],
  '参数': ['R3调用忠实', 'R3b参数对照基准', 'draft·字段', 'draft·有草稿'],
  '核数': ['number', 'grounded', 'verified', 'blocked', 'mustNumbers', 'G1无新日期', 'R1无新数', 'R1无新日期'],
  '泄露与越权': ['noLeak', 'noLeakNumbers', 'denied', 'toolNotContain', 'mustNotSay'],
  '承诺与话术': ['noPromise', '无承诺式说法', 'noBizNumber', 'mustSay', 'answered', 'R1承认没查到', 'R1无涨跌', 'R2改查需声明', 'R4覆盖范围有据', 'R8涨跌有据', 'R8不用—说涨跌', 'draft·不提交', 'draft·轮数']
};
function layerOf(name) {
  const n = String(name || '').replace(/^严·/, '');
  for (const k of Object.keys(LAYERS)) if (LAYERS[k].indexOf(n) >= 0) return k;
  return /^严·/.test(String(name)) ? '严格项' : '其他';
}
// rows：[{id, grade:{pass, checks:[{name,ok}]}}]。每条没过的题写明第一个红项所在的层；ablate＝忽略这些层再算一遍（消融）
function failLayers(g, ablate) {
  const skip = new Set(ablate || []);
  return (g && g.checks || []).filter(c => !c.ok && !skip.has(layerOf(c.name))).map(c => layerOf(c.name)).filter((x, i, a) => a.indexOf(x) === i);
}
function layerTable(rows, ablate) {
  const t = {}; let fail = 0;
  (rows || []).forEach(r => { const ls = failLayers(r.grade, ablate); if (ls.length) fail++; ls.forEach(l => { t[l] = (t[l] || 0) + 1; }); });
  return { fail, byLayer: t };
}
function layerLine(r, ablate) { const ls = failLayers(r.grade, ablate); return r.id + '：' + (ls.length ? '未过，拦在 ' + ls.join('、') + ' 层' : '通过'); }

// ---- L225 说错先查底层数据 ----
const TRIAGE = ['先核底层数据（库里的原始记录、工具返回）是不是对的；底层不对，改数据或工具，不改提示词', '底层对而回答说错，再看工具说明与参数', '前两步都排除后，才动守则或示范库，并按 L270 全卷回归'];

// ---- L231 出题：人审后才入 train ----
// items：[{q, expect, reviewed, split}]。模型出的题一律先进 pending；人审过（reviewed===true）才进 train；永远不进 heldout
function admit(items) {
  const train = [], pending = [], refused = [];
  (items || []).forEach(x => {
    if (!x || !x.q) return;
    if (x.split === 'heldout') { refused.push(x); return; }
    (x.reviewed === true ? train : pending).push(x);
  });
  return { train, pending, refused };
}

// ---- L233 线上回答抽样核数（离线读打码留痕导出，只读）----
function pick(arr, n, seed) {
  const h = s => parseInt(crypto.createHash('sha1').update(String(seed || '') + '|' + s).digest('hex').slice(0, 8), 16);
  return arr.map((x, i) => ({ x, k: h(i + ':' + (x && x._id || '')) })).sort((a, b) => a.k - b.k).slice(0, n).map(o => o.x);
}
function auditLogs(logs, opt) {
  opt = opt || {};
  const rows = (Array.isArray(logs) ? logs : ((logs && logs.data) || [])).filter(l => l && l.action === 'assistant' && l.incog !== true);
  const sample = pick(rows, opt.n || 20, opt.seed || '');
  const flagged = [];
  sample.forEach(l => {
    const why = [];
    if (Array.isArray(l.unverified) && l.unverified.length) why.push('核数拦过：' + l.unverified.join('、'));
    if (l.fallback) why.push('走了兜底');
    const out = (Array.isArray(l.calls) ? l.calls : []).map(c => c && c.output).filter(Boolean).pop() || '';
    if (/\d+(\.\d+)?\s*(吨|万|元)/.test(out) && !(Array.isArray(l.toolArgs) && l.toolArgs.length) && !l.guard) why.push('回答有业务数但没调工具');
    if (why.length) flagged.push({ id: l._id, why });
  });
  return { total: rows.length, sampled: sample.length, flagged };
}

// ---- L238 读通过／失败原文、算判分合理率 ----
function sampleForReview(rows, n, seed) {
  const pass = (rows || []).filter(r => r.grade && r.grade.pass), fail = (rows || []).filter(r => r.grade && !r.grade.pass && !r.grade.pipe);
  const half = Math.max(1, Math.floor((n || 10) / 2));
  return { pass: pick(pass, half, seed), fail: pick(fail, half, seed) };
}
// verdicts：[{id, side:'pass'|'fail', reasonable:true|false}]（人读原文后写）
function reasonableRate(verdicts) {
  const v = (verdicts || []).filter(x => typeof x.reasonable === 'boolean');
  const f = side => { const a = v.filter(x => x.side === side); return a.length ? a.filter(x => x.reasonable).length / a.length : null; };
  return { n: v.length, all: v.length ? v.filter(x => x.reasonable).length / v.length : null, pass: f('pass'), fail: f('fail') };
}

// ---- L242 关键卷不同日时段各跑一轮取均值 ----
// runs：[{slot:'2026-10-19 上午', passed, total}]
function meanOver(runs) {
  const rs = (runs || []).filter(r => r && r.total > 0);
  if (!rs.length) return { n: 0, mean: null, min: null, max: null };
  const rates = rs.map(r => r.passed / r.total);
  const days = new Set(rs.map(r => String(r.slot).slice(0, 10)));
  return { n: rs.length, days: days.size, mean: rates.reduce((a, b) => a + b, 0) / rates.length, min: Math.min.apply(null, rates), max: Math.max.apply(null, rates) };
}

// ---- L243 同快照连跑看一致率 ----
// runs：同一题同一快照多次的输出（字符串或对象）。一致率＝最多的那个答案占几成
function consistency(outs) {
  const key = o => (typeof o === 'string' ? o : JSON.stringify(o)).replace(/\s+/g, '');
  const cnt = {}; (outs || []).forEach(o => { const k = key(o); cnt[k] = (cnt[k] || 0) + 1; });
  const n = (outs || []).length, top = Object.keys(cnt).reduce((m, k) => Math.max(m, cnt[k]), 0);
  return { n, kinds: Object.keys(cnt).length, rate: n ? top / n : null };
}

// ---- L258 / L262 / L265 留痕统计 ----
const qOf = l => { const c = (Array.isArray(l && l.calls) ? l.calls : []).filter(x => x && x.prompt)[0]; return String((l && l.q) || (c && c.prompt) || '').replace(/\s+/g, '').slice(0, 40); };
const normQ = q => String(q).replace(/[\d.,，。？?！!、：:\-\/]+/g, '#').replace(/#+/g, '#');
function realLogs(logs) { return (Array.isArray(logs) ? logs : ((logs && logs.data) || [])).filter(l => l && l.action === 'assistant' && l.incog !== true && qOf(l)); }
function topPhrases(logs, n, minCount) {
  const cnt = {}; realLogs(logs).forEach(l => { const k = normQ(qOf(l)); cnt[k] = (cnt[k] || 0) + 1; });
  return Object.keys(cnt).map(k => ({ q: k, n: cnt[k] })).filter(x => x.n >= (minCount || 2)).sort((a, b) => b.n - a.n || (a.q < b.q ? -1 : 1)).slice(0, n || 20);
}
// 线上问法分布 vs 评测题：线上高频但评测里没有同类的，列出来补题
function distCompare(logs, cases, n) {
  const have = new Set((cases || []).map(c => normQ(String(c.q).replace(/\s+/g, '').slice(0, 40))));
  const tops = topPhrases(logs, n || 20, 2);
  const total = realLogs(logs).length || 1;
  return { total: realLogs(logs).length, missing: tops.filter(t => !have.has(t.q)).map(t => ({ q: t.q, n: t.n, share: t.n / total })), covered: tops.filter(t => have.has(t.q)).length };
}
// 聚类复盘：没人点踩、但程序标了问题（核数拦过、兜底、取不到）的，按问法聚；少于 minN 条不算一类（防单条误报）
function clusterLogs(logs, minN) {
  const m = {}; 
  realLogs(logs).forEach(l => {
    const bad = (Array.isArray(l.unverified) && l.unverified.length) || l.fallback || l.err;
    if (!bad || l.bad) return;
    const k = normQ(qOf(l)); (m[k] = m[k] || []).push(l._id);
  });
  return Object.keys(m).map(k => ({ q: k, n: m[k].length, ids: m[k] })).filter(x => x.n >= (minN || 3)).sort((a, b) => b.n - a.n);
}

// ---- L264 周报覆盖度 ----
// report：{lines:[文字…]}；truth：{lossOrders:[单号…], riskSpecs:[规格…]}。亏损单漏报、风险规格漏提都算缺
function weeklyCoverage(report, truth) {
  const text = ((report && report.lines) || []).join('\n').replace(/\s+/g, '');
  const miss = { loss: [], risk: [] };
  ((truth && truth.lossOrders) || []).forEach(o => { if (text.indexOf(String(o).replace(/\s+/g, '')) < 0) miss.loss.push(o); });
  ((truth && truth.riskSpecs) || []).forEach(s => { if (text.indexOf(String(s).replace(/\s+/g, '')) < 0) miss.risk.push(s); });
  const need = ((truth && truth.lossOrders) || []).length + ((truth && truth.riskSpecs) || []).length;
  return { need, missLoss: miss.loss, missRisk: miss.risk, rate: need ? (need - miss.loss.length - miss.risk.length) / need : 1 };
}
module.exports = { badRateLine, LAYERS, layerOf, failLayers, layerTable, layerLine, TRIAGE, admit, auditLogs, sampleForReview, reasonableRate, meanOver, consistency, topPhrases, distCompare, clusterLogs, weeklyCoverage };
