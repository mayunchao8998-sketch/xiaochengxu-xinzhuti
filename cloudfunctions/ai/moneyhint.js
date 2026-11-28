// -*- coding: utf-8 -*-
// 问108-P：资金页顶一句、本月利润半屏一句的「混元句」。数全由程序算好（fundForecast／flowSum），混元只把程序句改写得顺口；
//   核数：改写后的数字必须全在程序句里出现过，方向词（增加／减少）不得反向；不过或模型挂了就返回空，界面照旧不显示。
'use strict';
const crypto = require('crypto');
const nums = s => String(s || '').match(/\d[\d,]*(?:\.\d+)?/g) || [];
const t3 = n => (Math.round(Math.abs(n) * 1000) / 1000).toFixed(3);

// kind：fund＝预付额度页顶；profit＝本月利润半屏。返回 null＝没有可说的（不调模型）
function facts(kind, x) {
  if (kind === 'fund') {
    const f = x && x.fund;
    if (!f || f.down || f.pct == null || f.daysLeft == null || !(f.daysLeft >= 0) || f.daysLeft > 30) return null;
    return { kind, pct: Math.round(f.pct), days: f.daysLeft };
  }
  if (kind === 'profit') {
    const m = x && x.month, p = x && x.monthPrev;
    if (!m || !p || typeof m['毛利万元'] !== 'number' || typeof p['毛利万元'] !== 'number') return null;
    const d = m['毛利万元'] - p['毛利万元'];
    return { kind, gross: t3(m['毛利万元']), gneg: m['毛利万元'] < 0, delta: t3(d), up: d >= 0 };
  }
  return null;
}
function program(f) {
  if (!f) return '';
  if (f.kind === 'fund') return '预付额度已用 ' + f.pct + '%，照近两周的提货速度，约 ' + f.days + ' 天后用完。';
  return '本月毛利' + (f.gneg ? '为 −' : ' ') + f.gross + ' 万元，比上月同期' + (f.up ? '增加 ' : '减少 ') + f.delta + ' 万元。';
}
function prompt(f) {
  return '把下面这句程序结论改写成一句更顺口的话（不超过 40 个字，只写一句）；只能使用句子里已有的数字，不得新增数字、原因、客户、建议之外的事实；不要免责话。\n' + program(f);
}
function check(text, f) {
  const s = String(text || '').split(/\n+/).map(v => v.trim()).filter(Boolean);
  if (s.length !== 1) return '';
  const t = s[0].replace(/^[-*•]\s*/, '');
  if (!t || t.length > 60) return '';
  const ok = new Set(nums(program(f)));
  if (nums(t).some(n => !ok.has(n))) return '';
  if (f.kind === 'profit') {
    // 10-29 口径审存疑 2 收严：方向词扩到口语说法，且必须写出与程序句同向的方向词；毛利为负必须写出负号或「负／亏」，为正不许出现
    const DN = /减少|下降|下滑|降低|回落|下跌|少了|缩水/, UP = /增加|上升|增长|提高|回升|上涨|多了/;
    if (f.up && (DN.test(t) || !UP.test(t))) return '';
    if (!f.up && (UP.test(t) || !DN.test(t))) return '';
    if (f.gneg !== /[−-]\s*\d|负|亏/.test(t)) return '';
    if (nums(t).indexOf(f.gross) < 0 || nums(t).indexOf(f.delta) < 0) return '';
  } else if (nums(t).indexOf(String(f.days)) < 0 || nums(t).indexOf(String(f.pct)) < 0) return '';   // 10-29 收严：资金句已用百分比也必须在
  return t;
}
function cacheKey(f, day) {
  return 'mh_' + f.kind + '_' + crypto.createHash('sha256').update(String(day) + '|' + JSON.stringify(f)).digest('hex').slice(0, 32);
}
module.exports = { facts, program, prompt, check, cacheKey };
