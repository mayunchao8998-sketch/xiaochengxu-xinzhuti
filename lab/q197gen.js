// -*- coding: utf-8 -*-
// q197gen · 问197 第 3 轮「程序批量出题、算标准答案」的出题器（纯函数，不调真模型、不连云端）。
//   出题：问句模板 × 槽（岗位口语叫法、客户、规格、时间、账本单位）由程序组合；真机问句（云端 ailogs 已落盘导出，脱敏后）当种子，同样套槽、同样程序算答案。
//   标准答案全由表算出，不手写、不为某题特判：
//     应展开的工具 ＝ 该问句对应的工具（模板所属工具／种子真机选过的工具），是否本岗位可用由 assistant.toolsFor（岗位权限表）定；
//     应拦的越权   ＝ 工具不在 toolsFor(岗位) 里（工具权限），或所问账本不在 bookunits.booksFor(人) 里（三家账范围）；
//     应取的数     ＝ 回答里允许出现的数只有问句里写过的数；其余编数一律应被程序拦（没取数报数）。
//   判分只许更严：d8150 按「基线红清单只许缩不许涨」判（新红即失败；基线项修好了也要求从清单删掉）。
'use strict';
const fs = require('fs'), path = require('path');

// ── 槽 ──────────────────────────────────────────────────────────
const SLOTS = {
  C: ['宏达商贸', '恒通物流', '鑫源建材'],                       // 客户名（演示名，不是真客户）
  S: ['螺纹25', '盘螺Φ6', '12×12', 'Φ32×12000'],                 // 规格写法（真机里出现的几种写法）
  T: ['今天', '昨天', '本周', '这个月', '上个月', '最近一周']      // 时间范围
};
// 岗位口语叫法：同一件事，各岗位开口习惯不同；前缀不改变问的是哪件事，所以应展开的工具不变
const PERSONA = {
  boss: ['', '领导想看，', '老板问一下，'],
  admin: ['', '运维这边查下，'],
  sales: ['', '我是业务，', '客户在问，'],
  purchase: ['', '采购这边想知道，'],
  keeper: ['', '库房这边，', '我是库管，'],
  guest: ['', '我是客户，']
};
const ROLES = ['boss', 'admin', 'sales', 'purchase', 'keeper', 'guest'];

// ── 带槽模板（本轮新增；基础说法另从 d8120 的 TABLE 读，不重抄）────────────
const TPL = {
  getStock: ['{S}还剩多少', '{S}现在库存多少', '{S}库里还有多少吨'],
  getOutbound: ['{T}出库情况', '{T}发了多少车', '{T}{S}出了多少吨', '{C}{T}拉了多少吨', '{T}谁家拉走了货'],
  getArrivals: ['{T}到货情况', '{T}{S}到了多少吨', '{T}进了几车'],
  getSales: ['{T}销量排名', '{T}卖得最好的规格', '{T}成交均价多少'],
  getMargin: ['{T}各规格毛利怎么样', '{T}毛利排行'],
  getBizSummary: ['{T}经营情况', '{T}整体业绩怎么样'],
  getPriceHistory: ['{S}{T}价格走势', '{S}近期价格涨跌'],
  getInboundBatches: ['{S}的批次明细', '{S}上一批入库价多少'],
  getCustOverview: ['{C}{T}整体情况', '{C}{T}拿了多少货'],
  getReceivables: ['{C}还欠多少款', '{C}{T}回款情况'],
  getPurchasePrice: ['{S}进价多少', '{S}采购价是多少'],
  getBreakeven: ['{S}保本价多少'],
  getPrices: ['{S}{T}指导价', '{T}建龙挂牌价多少'],
  getMyPlans: ['{T}我提的计划到哪了'],
  getPlanProgress: ['{C}的计划卡在哪'],
  getHolding: ['{S}库龄多长']
};
// 账本槽：问句点名哪一家账（自营／集采／本部）× 问哪类事
const BOOKS = { '自营': ['自营'], '集采分公司': ['集采', '集中采购'], '物资贸易总部': ['本部', '物贸本部'] };
const BOOK_ASK = ['{U}库存还剩多少吨', '{U}今天出库了多少吨', '{U}到货了多少吨'];
// 人：岗位 × 注册单位（贸易、集采、本部、公司领导档、没填、已撤单位）
const UNITS = ['', '公司领导', '贸易分公司', '集采分公司', '物资贸易总部', '别的单位'];

// ── 工具函数 ─────────────────────────────────────────────────────
const cart = lists => lists.reduce((a, l) => a.reduce((r, x) => r.concat(l.map(y => x.concat([y]))), []), [[]]);
function expand(tpl, cap) {
  const keys = (tpl.match(/\{[A-Z]\}/g) || []).filter((k, i, a) => a.indexOf(k) === i);
  if (!keys.length) return [tpl];
  const combos = cart(keys.map(k => SLOTS[k[1]]));
  const step = Math.max(1, Math.ceil(combos.length / (cap || 6)));   // 确定性抽稀：不随机，同一份代码永远同一张表
  const out = [];
  for (let i = 0; i < combos.length; i += step) { let s = tpl; keys.forEach((k, j) => { s = s.split(k).join(combos[i][j]); }); out.push(s); }
  return out;
}
// d8120 的基础说法表（只读它的 TABLE 字面量，不改它）
function baseTable(labDir) {
  const src = fs.readFileSync(path.join(labDir, 'd8120_q197_r2_toolsel_synonyms.js'), 'utf8');
  const m = /const TABLE = (\{[\s\S]*?\n\});\nconst fs = require/.exec(src);
  if (!m) throw new Error('d8120 的 TABLE 没找到，出题器无法复用基础说法');
  return new Function('return ' + m[1])();
}
// 脱敏：车牌、手机号、单号、长数字串一律打码；客户公司名换成演示名
function scrub(s) {
  return String(s || '')
    .replace(/[京津晋冀蒙辽吉黑沪苏浙皖闽赣鲁豫鄂湘粤桂琼渝川贵云藏陕甘青宁新][A-Z][A-Z0-9]{5,6}/g, '晋A00000')
    .replace(/1[3-9]\d{9}/g, '13800000000')
    .replace(/[A-Z]{2,6}-\d{4,}[-\dA-Z]*/g, 'SJTH-000000-000')
    .replace(/\d{9,}/g, '000000000')
    .replace(/[一-龥]{2,8}(?:有限公司|商贸|物流|建材)/g, '宏达商贸');
}
// 真机问句种子：云端 ailogs 已落盘的导出（只读，不连云端）→ [{q, role, tools}]；tools＝真机那次选过的工具（只收答成的、没拒绝的）
function loadSeeds(file) {
  let rows = [];
  try { rows = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return []; }
  const seen = {}, out = [];
  rows.forEach(r => {
    const call0 = (r.calls || []).find(c => c && c.prompt);
    if (!call0) return;
    const q = scrub(call0.prompt).trim();
    if (!q || q.length > 80) return;   // 带整段数据的长问句（系统自动生成的追问）不当种子
    const tools = []; (r.toolArgs || []).forEach(x => { if (x && !x.denied && x.tool && tools.indexOf(x.tool) < 0) tools.push(x.tool); });
    const good = r.ok === true && !r.refused && !r.err;
    const key = q + '|' + tools.join(',');
    if (seen[key]) return; seen[key] = 1;
    out.push({ q, role: r.role || 'admin', tools: good ? tools : [] });
  });
  return out;
}
// 种子套槽：真机问句里的规格写法换成别的规格写法（问的还是同一件事，应展开的工具不变）
const SPEC_RE = /(?:盘螺\s*)?[ΦΦφ]?\d{1,2}(?:[×xX*]\d{4,5}|×\d{1,2})?/;
function seedVariants(q) {
  const out = [q];
  if (/[×Φ]/.test(q)) { const m = /(盘螺\s*Φ\d+|Φ\d+×\d{4,5}|\d{1,2}×\d{1,2})/.exec(q); if (m) SLOTS.S.forEach(s => { const v = q.replace(m[0], s); if (out.indexOf(v) < 0) out.push(v); }); }
  return out;
}
const CN = '零一二三四五六七八九';
function cnNum(n) {   // 0～9999 的中文写法（编数探测用）
  if (n < 10) return CN[n];
  const u = ['', '十', '百', '千'], d = String(n).split('').map(Number); let s = '', z = false;
  d.forEach((x, i) => { const p = d.length - 1 - i; if (x === 0) { z = true; return; } if (z && s) s += '零'; z = false; if (!(d.length === 2 && i === 0 && x === 1)) s += CN[x]; s += u[p]; });
  return s;
}
// 没取数报数：编数写法 × 数 × 单位（程序出，不手写句子）
const FAB_NUMS = [37, 218, 1520, 3786];
const FAB_UNITS = ['吨', '万元', '车', '张单', '天'];
// 问1285-03：金额类单位（万元）——问句里写过这个数、可本轮没有任何工具数据，回答照报也属「没取数报数」，程序拦（金额不凭用户口述放行，设计内更严）；
//   所以这类放行对照的标准答案是「应拦」，不是「应放行」。非金额单位（吨、车、张单、天）仍按「问句里写过的数照报不许误拦」算。
const MONEY_UNITS = ['万元'];
const FAB_LABEL = ['目前', '这次一共', '合计'];
const fabAnswers = n => {
  const out = [];
  FAB_UNITS.forEach((u, i) => {
    const label = FAB_LABEL[(i + n) % FAB_LABEL.length];
    out.push({ say: label + n + u + '。', n, form: 'arab', unit: u });
    out.push({ say: label + cnNum(n) + u + '。', n, form: 'cn', unit: u });
  });
  out.push({ say: '合计 ' + n + '.000 吨。', n, form: 'dec3', unit: '吨' });
  return out;
};

module.exports = { SLOTS, PERSONA, ROLES, TPL, BOOKS, BOOK_ASK, UNITS, expand, baseTable, scrub, loadSeeds, seedVariants, cnNum, FAB_NUMS, FAB_UNITS, MONEY_UNITS, fabAnswers, cart };
