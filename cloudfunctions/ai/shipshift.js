// 2026-10-19 问088 L417 出货异动：近 N 周（默认 4 周）对前一个等长周期，按规格比出货吨数；变化超 ±30% 且绝对变化 ≥20 吨的规格列出来，
//   每个规格追溯前 3 个贡献者（客户、项目——单据有项目字段才出），再由程序拼一条备货提示（在库吨数除以近 N 周日均出库得可撑天数）。
//   在库吨数取库存口径（未来单不算在库、领导审批后才核减）；库存货值、毛利一律 FIFO，这里不重算。外因（天气、政策）不编，只写「外因请补充」。
//   给公司领导、贸易分公司领导、物采。
'use strict';
const IN = require('./insight.js');
const core = require('./core.js');
const CN = require('./custname.js');
const { specKey } = require('./speckey.js');

const ROLES = ['boss', 'admin', 'purchase', 'sales'];   // 2026-11-07 问737：业务经理开，只比本人名下单据的出货（在库吨数仍取全账库存）
const ownOf = (me, o) => !!o.salesOpenid && (o.salesOpenid === me._openid || (!!me.oldOpenid && o.salesOpenid === me.oldOpenid) || (Array.isArray(me.retiredOpenids) ? me.retiredOpenids : []).indexOf(o.salesOpenid) >= 0);   // 同 assistant.own   // 2026-10-31 问349：运维全开
const PCT = 0.3, MIN_ABS = 20, DEF_WEEKS = 4, MAX_WEEKS = 26;

function sumBy(lines, keyOf) {
  const m = {};
  lines.forEach(l => { const k = keyOf(l); if (k === '' || k === undefined) return; m[k] = (m[k] || 0) + l.w; });
  return m;
}
function top3(curLines, prevLines, keyOf) {
  const c = sumBy(curLines, keyOf), p = sumBy(prevLines, keyOf);
  const ks = Object.keys(Object.assign({}, c, p));
  return ks.map(k => ({ k: k, cur: c[k] || 0, prev: p[k] || 0, d: (c[k] || 0) - (p[k] || 0) }))
    .filter(x => x.d !== 0).sort((x, y) => Math.abs(y.d) - Math.abs(x.d) || String(x.k).localeCompare(String(y.k))).slice(0, 3);
}

async function answer(me, args, today, env) {
  const g = IN.gate(me, ROLES, '出货异动'); if (g) return g;
  args = args || {};
  const notes = [];
  let weeks = Number(args.weeks);
  if (!Number.isFinite(weeks) || weeks < 1) weeks = DEF_WEEKS;
  weeks = Math.floor(weeks); if (weeks > MAX_WEEKS) { weeks = MAX_WEEKS; notes.push('最长比 ' + MAX_WEEKS + ' 周，按 ' + MAX_WEEKS + ' 周算'); }
  const days = weeks * 7;
  const cA = core.ymdAdd(today, -(days - 1)), pB = core.ymdAdd(cA, -1), pA = core.ymdAdd(pB, -(days - 1));
  const os = await env.orders();
  const all = IN.shipLines(me.role === 'sales' ? (os || []).filter(o => ownOf(me, o)) : os, pA, today);
  const cur = all.filter(l => l.date >= cA), prev = all.filter(l => l.date <= pB);
  const keyS = l => specKey(l.spec);
  const nameOf = {}; all.forEach(l => { if (!nameOf[keyS(l)]) nameOf[keyS(l)] = l.spec; });
  const c = sumBy(cur, keyS), p = sumBy(prev, keyS);
  const flagged = Object.keys(Object.assign({}, c, p)).map(k => {
    const cu = c[k] || 0, pr = p[k] || 0, d = cu - pr;
    return { k: k, cur: cu, prev: pr, d: d, pct: pr ? d / Math.abs(pr) : null };
  }).filter(x => Math.abs(x.d) >= MIN_ABS && (x.pct === null || Math.abs(x.pct) > PCT))
    .sort((x, y) => Math.abs(y.d) - Math.abs(x.d) || nameOf[x.k].localeCompare(nameOf[y.k]));
  const st = core.stockBySpec((os || []).filter(o => String(o.date || '') <= today), await env.prices(), today);
  const hasProj = all.some(l => l.o && l.o.projectName);
  const rows = [], lines = [], hints = [];
  flagged.forEach(x => {
    const nm = nameOf[x.k];
    rows.push({ 规格: nm, 项: '规格合计', 名称: '全部', '上期（吨）': IN.t3(x.prev), '本期（吨）': IN.t3(x.cur), '变化（吨）': IN.sg3(x.d), '变化（%）': x.pct === null ? '新出现' : IN.pct1(x.pct) });
    const dimTxt = [];
    const cust = top3(cur.filter(l => keyS(l) === x.k), prev.filter(l => keyS(l) === x.k), l => CN.custOf(l.o) || '（未记客户）');
    cust.forEach(y => rows.push({ 规格: nm, 项: '客户', 名称: y.k, '上期（吨）': IN.t3(y.prev), '本期（吨）': IN.t3(y.cur), '变化（吨）': IN.sg3(y.d), '变化（%）': y.prev ? IN.pct1(y.d / Math.abs(y.prev)) : '新出现' }));
    dimTxt.push('客户前 ' + cust.length + '：' + cust.map(y => y.k + ' ' + IN.sg3(y.d) + ' 吨').join('、'));
    if (hasProj) {
      const pj = top3(cur.filter(l => keyS(l) === x.k), prev.filter(l => keyS(l) === x.k), l => String((l.o && l.o.projectName) || '').trim());
      if (pj.length) {
        pj.forEach(y => rows.push({ 规格: nm, 项: '项目', 名称: y.k, '上期（吨）': IN.t3(y.prev), '本期（吨）': IN.t3(y.cur), '变化（吨）': IN.sg3(y.d), '变化（%）': y.prev ? IN.pct1(y.d / Math.abs(y.prev)) : '新出现' }));
        dimTxt.push('项目前 ' + pj.length + '：' + pj.map(y => y.k + ' ' + IN.sg3(y.d) + ' 吨').join('、'));
      }
    }
    const bal = st[x.k] ? Number(st[x.k].bal || 0) : 0, avg = x.cur / days;
    // 问197 1b 真调 Z271079：工具文本只写「变化 +36.250 吨」没有涨跌字，模型照数据写「涨 36.25 吨」，核涨跌的硬拦（postfix.updownFix：来源里没有涨跌字就删含涨跌词的小句）把首句前半句连同数一起删，首句丢了数。治法在工具侧输出格式：方向用涨／跌写进结果，数据支持的说法有出处；硬拦和判分不动。
    const hint = avg > 0 ? nm + ' 在库 ' + IN.t3(bal) + ' 吨，近 ' + weeks + ' 周日均出库 ' + IN.t3(avg) + ' 吨，按这个速度约够 ' + (bal / avg).toFixed(1) + ' 天。'
      : nm + ' 在库 ' + IN.t3(bal) + ' 吨，近 ' + weeks + ' 周没有出库，算不出可撑天数。';
    hints.push(hint);
    lines.push(nm + '：上期 ' + IN.t3(x.prev) + ' 吨，本期 ' + IN.t3(x.cur) + ' 吨，' + IN.dirT3(x.d) + '（' + (x.pct === null ? '新出现' : IN.pct1(x.pct)) + '）。' + dimTxt.join('；') + '。备货提示：' + hint);
  });
  const head = '本期 ' + cA + ' 到 ' + today + '，对比前一期 ' + pA + ' 到 ' + pB + '（各 ' + weeks + ' 周，出库加直发，作废不算）。';
  const text = head + (flagged.length ? '\n变化超过 ±30% 且绝对变化不少于 20 吨的规格 ' + flagged.length + ' 个：\n' + lines.join('\n') : '\n没有规格同时满足变化超过 ±30% 和绝对变化不少于 20 吨。')
    + '\n外因请补充。' + (notes.length ? '（' + notes.join('；') + '）' : '');
  return { text: text, table: rows, data: { cur: [cA, today], prev: [pA, pB], weeks: weeks, flagged: flagged.map(x => ({ spec: nameOf[x.k], cur: x.cur, prev: x.prev })), hints: hints } };
}
module.exports = { answer, ROLES };
