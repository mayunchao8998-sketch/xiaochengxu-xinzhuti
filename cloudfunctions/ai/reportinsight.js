// -*- coding: utf-8 -*-
// 问094-8-04 / 8-06：经营报告「为什么」——程序先出三句（主因／次因／异常）＋风险＋至多 3 条建议动作；模型只改写成人话，
//   改写后主因必须落在「量价成本三格里绝对值最大的那一格」，数字只许用给出的数，不过就只显示程序句。账本口径不动（先进先出）。
'use strict';
const crypto = require('crypto');
const NAME = { volume: '销量', price: '售价', cost: '成本' };
const money = n => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const yuan2 = fen => { const a = Math.abs(fen), y = Math.floor(a / 100), c = a % 100; return money(y) + '.' + String(c).padStart(2, '0'); };
const ton3 = milli => (Math.abs(milli) / 1000).toFixed(3);
const sgn = (n, s) => (n < 0 ? '减少' : '增加') + s;

// 取量价成本三格（分）。优先 displayFen（精确到分），没有就用元×100
function cells(doc) {
  const f = doc && doc.factors && doc.factors.displayFen ? doc.factors.displayFen : (doc && doc.factors && doc.factors.displayYuan ? { volume: doc.factors.displayYuan.volume * 100, price: doc.factors.displayYuan.price * 100, cost: doc.factors.displayYuan.cost * 100 } : null);
  if (!f || !['volume', 'price', 'cost'].every(k => Number.isSafeInteger(f[k]))) return null;
  return f;
}
// 事实：只从快照里取，取不到的项为 null
function facts(doc) {
  if (!doc || !doc.ready || !doc.summary) return null;
  const c = cells(doc);
  const cur = doc.summary, prev = doc.comparison;
  if (!c || !prev || !Number.isSafeInteger(cur.grossFen) || !Number.isSafeInteger(prev.grossFen)) return { ok: false, reason: 'NO_COMPARISON' };
  const order = ['volume', 'price', 'cost'].map(k => ({ k, fen: c[k] })).sort((a, b) => Math.abs(b.fen) - Math.abs(a.fen) || (a.k < b.k ? -1 : 1));
  const loss = doc.risk && doc.risk.lossOrders ? doc.risk.lossOrders : (doc.lossOrders && doc.lossOrders.rows) || [];
  const lossN = doc.lossOrders ? doc.lossOrders.count : loss.length;
  return { ok: true, grossFen: cur.grossFen, prevGrossFen: prev.grossFen, deltaFen: (doc.comparisonCurrent || cur).grossFen - prev.grossFen, cells: c, main: order[0], second: order[1], pendingMilli: cur.pendingMilli || 0, lossN, lossFen: doc.lossOrders ? doc.lossOrders.totalFen : null,
    agedMilli: doc.inventory ? doc.inventory.aged30Milli : null, fundPct: doc.inventory && Number.isFinite(doc.inventory.fundOccupancyPct) ? doc.inventory.fundOccupancyPct : null };
}
// 问1196-08：无缺进价、无亏损单时，异常一句固定为程序说法，模型改写不采用（防「基本正常」「整体平稳」等自由说法）
const NO_ANOMALY = '未见异常。';
function cellText(x) { return NAME[x.k] + '因素' + (x.fen < 0 ? '拉低' : '拉高') + '毛利 ' + yuan2(x.fen) + ' 元'; }
// 程序三句＋风险＋建议（最多 3 条，各带跳转目标 to，前端按 id 开对应半屏）
function program(f) {
  if (!f || !f.ok) return { main: '比较期数据不全，暂不分析原因。', second: '', anomaly: '', risks: [], actions: [] };
  const main = '毛利较比较期' + sgn(f.deltaFen, ' ' + yuan2(f.deltaFen) + ' 元') + '，主因是' + cellText(f.main) + '。';
  const second = f.second.fen === 0 ? '其余两项合计没有影响。' : '次因是' + cellText(f.second) + '。';
  const anomaly = f.pendingMilli > 0 ? '有 ' + ton3(f.pendingMilli) + ' 吨缺进价或售价，未计入毛利。' : (f.lossN > 0 ? '本期有 ' + f.lossN + ' 张亏损单。' : NO_ANOMALY);
  const risks = [], actions = [];
  if (f.pendingMilli > 0) { risks.push('缺进价或售价 ' + ton3(f.pendingMilli) + ' 吨未计入毛利'); actions.push({ text: '去补进价或售价', to: 'pend' }); }
  if (f.lossN > 0) { risks.push('亏损单 ' + f.lossN + ' 张'); actions.push({ text: '看亏损单', to: 'loss' }); }
  if (f.agedMilli > 0) { risks.push('库龄超 30 天 ' + ton3(f.agedMilli) + ' 吨'); actions.push({ text: '看压库批次', to: 'aged' }); }
  return { main, second, anomaly, risks: risks.slice(0, 3), actions: actions.slice(0, 3) };
}
// 允许模型引用的数字（程序句里出现过的格式）
function allowedNums(f, p) {
  const set = new Set();
  [p.main, p.second, p.anomaly].concat(p.risks).forEach(s => (String(s).match(/\d[\d,]*(?:\.\d+)?/g) || []).forEach(n => set.add(n)));
  return set;
}
function prompt(f, p) {
  return '把下面三句程序结论改写成更顺口的三句话（主因、次因、异常各一句，每句一行，共三行），' +
    '主因必须仍然是「' + NAME[f.main.k] + '」，不得换成别的；只能使用这些句子里已有的数字，不得新增数字、原因、客户；不要免责话。\n' +
    '主因：' + p.main + '\n次因：' + p.second + '\n异常：' + p.anomaly;
}
// 核模型输出：三行、主因行含主因名且不含另两个名、数字全在允许集内
function check(text, f, p) {
  const lines = String(text || '').split(/\n+/).map(s => s.replace(/^\s*(?:[1-3一二三][.、)）]|[-*•])\s*/, '').trim()).filter(Boolean);
  if (lines.length < 3) return null;
  const l1 = lines[0], others = Object.keys(NAME).filter(k => k !== f.main.k);
  if (l1.indexOf(NAME[f.main.k]) < 0) return null;
  if (others.some(k => l1.indexOf(NAME[k]) >= 0 && l1.indexOf(NAME[k]) < l1.indexOf(NAME[f.main.k]))) return null;   // 另一项排在主因前面，当作换了主因
  const ok = allowedNums(f, p);
  for (const l of lines.slice(0, 3)) for (const n of (l.match(/\d[\d,]*(?:\.\d+)?/g) || [])) if (!ok.has(n)) return null;
  return { main: lines[0], second: lines[1], anomaly: p.anomaly === NO_ANOMALY ? NO_ANOMALY : lines[2] };
}
function cacheKey(doc) {
  return 'ri_' + crypto.createHash('sha256').update(String(doc.sourceHash || '') + '|' + JSON.stringify(doc.period || {}) + '|' + String(doc.revision || '')).digest('hex').slice(0, 40);
}
module.exports = { facts, program, prompt, check, cacheKey, NAME, NO_ANOMALY };
