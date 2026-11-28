// -*- coding: utf-8 -*-
// 问260-4：超常值改查。Claude 看到某天出库吨数离谱（比近 30 天日均高或低很多）不直接报，先换个查法再看一眼，并告诉用户换过。
// 做法：模型查「单日出库」得到吨数后，程序按同样的筛选条件再查前 30 天，算日均；偏离到 4 倍以上（或不足 1/4）且差 ≥ 30 吨，
//  自动改查以这天为止的近 7 天，把两次结果一并交给模型；outs 里留下两次不同区间的记录，回答由 reQueryNote 补「先查了 A，改查 B。」。
// 只在单日区间、模型自己调的 getOutbound 上触发，每问最多一次；日均只用来判断，不写进回答。
const core = require('./core.js');
const RATIO = 4, GAP = 30, BASE_DAYS = 30, WIDE_DAYS = 7;
function dayOf(args, today) {
  const a = args || {}, f = a.from || a.start || '', t = a.to || a.end || '';
  if (!f && !t) return today;
  if (f && t && f === t) return f;
  return '';
}
// 返回 { day, baseArgs }＝要不要做基线对比；不是单日出库返回 null
function plan(args, r, today) {
  if (!r || r.error || !r.data || typeof r.data.tons !== 'number') return null;
  const day = dayOf(args, today);
  if (!day || !(r.data.tons > 0)) return null;
  const base = Object.assign({}, args, { from: core.ymdAdd(day, -BASE_DAYS), to: core.ymdAdd(day, -1) });
  delete base.start; delete base.end; delete base.limit; delete base.offset; delete base.format;
  return { day: day, baseArgs: base };
}
// 基线结果 b 对比当天吨数；偏离过大返回改查参数，否则 null
function judge(pl, r, b) {
  if (!pl || !b || b.error || !b.data || typeof b.data.tons !== 'number' || !(b.data.tons > 0)) return null;
  const avg = b.data.tons / BASE_DAYS, t = r.data.tons;
  const off = (t >= avg * RATIO && t - avg >= GAP) || (t <= avg / RATIO && avg - t >= GAP);
  if (!off) return null;
  const args = Object.assign({}, pl.baseArgs, { from: core.ymdAdd(pl.day, 1 - WIDE_DAYS), to: pl.day });
  return { args: args };
}
module.exports = { plan, judge, dayOf, RATIO, GAP, BASE_DAYS, WIDE_DAYS };
