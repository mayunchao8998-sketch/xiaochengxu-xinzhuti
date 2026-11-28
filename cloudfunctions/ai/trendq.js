// -*- coding: utf-8 -*-
// 回考修二 项3（问197 补充④「常问题走固定流程」）：走势／涨跌／后市类问法的程序直答。
// 流程固定：程序认规格＋时间词 → 并行外的单次取数（走调用方 runTool，白名单、岗位权限、隔离闸不绕）→ 结论句用工具自己的话原样给出
//   （千分位、最高最低哪天、均价、变价次数全是工具写好的，程序不改写、不重算）→ 只有问「后市／预测／怎么看」时，才让模型写「后市看法」一段（不带数字、不报点位）。
// 命中条件很窄：单轮、规格点名（标准名或别名）、时间词明确（本周／本月…）、岗位有 getPriceHistory 且不是客户／库管；其余一律回原流程。
'use strict';
const alias = require('./alias.js');

const TREND = /走势|涨了还是跌了|涨还是跌|涨没涨|跌没跌|涨跌|后市|预测|会涨|会跌/;
const OUTLOOK = /后市|预测|会涨|会跌|怎么看|行情/;
const MAX_LEN = 40;

// 问句里点名的规格：标准名、别名都认，取最长的写法；没点名返回 ''
function specIn(q) {
  const S = require('./specs.js').SPECS || [];
  let best = '', bl = 0;
  S.forEach(s => { if (q.indexOf(s.name) >= 0 && s.name.length > bl) { best = s.name; bl = s.name.length; } });
  Object.keys(alias.SPEC_ALIAS).forEach(m => alias.SPEC_ALIAS[m].forEach(a => { if (a.length >= 4 && q.indexOf(a) >= 0 && a.length > bl) { best = m; bl = a.length; } }));
  if (!best) { const m = /[Φφ]?\s*(\d{2})\s*[×xX*乘]\s*(\d{4,5})(?!\d)/.exec(q); if (m) best = 'Φ' + m[1] + '×' + m[2]; }
  return best;
}

// 返回 { spec, from, to, outlook } 或 null。rangeOf＝assistant.rangeOf（本周、本月等换成起止日）
function match(q, allowed, hasHistory, role, today, rangeOf) {
  if (hasHistory) return null;
  const s = String(q == null ? '' : q).trim();
  if (!s || s.length > MAX_LEN || !TREND.test(s)) return null;
  if (!Array.isArray(allowed) || allowed.indexOf('getPriceHistory') < 0) return null;
  if (role === 'guest' || role === 'keeper') return null;   // 客户、库管版只给涨跌额，不走这条
  if (/和|与|比较|对比|分别|各|哪个|所有|全部/.test(s)) return null;   // 多规格、对比：交原流程
  const sp = specIn(s);
  if (!sp) return null;
  const r = typeof rangeOf === 'function' ? rangeOf(s, today) : null;
  if (!r) return null;
  return { id: 'trend', tool: 'getPriceHistory', args: { spec: sp, from: r[0], to: r[1] }, outlook: OUTLOOK.test(s) };
}

const OUTLOOK_SYSTEM = '你是钢材贸易公司的数据助手。下面是程序已查好的某规格指导价走势结论。请只写一段「后市看法」，一到两句、全段不超过 60 字（回答总长有岗位上限，结论句已占了大半）：'
  + '先说未来没法确定；再顺着走势给方向和条件（如果……可能……）和一个要盯的信号。'
  + '全段不出现任何数字、日期和具体价位，不重复走势里的数，不写标题，只作参考。';

module.exports = { match, specIn, OUTLOOK_SYSTEM, OUTLOOK };
