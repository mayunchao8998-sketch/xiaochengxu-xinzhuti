// 2026-10-19 问088 L408 历史趋势：各规格月度出货（出库＋直发，作废不算，更正单按负吨并入）＋预付款流入（预付额度的入账流水）
//   只陈述事后事实，不预测。范围最长 24 个月，按月分页（行数分页走 toolguard.pageOf）。只给公司领导、贸易分公司领导。
//   预付来源：millstock/CONFIG 的 fundBatches（额度页同一份），经 fundbatch.classifyFund 归类（冲回后的打款批按打款日入账，退款另列）
'use strict';
const data = require('./data.js');
const IN = require('./insight.js');
const FB = require('./fundbatch.js');
const { specKey } = require('./speckey.js');
const T2 = require('./tools2.js');

const MAX_MONTHS = 24;
const ROLES = ['boss', 'admin', 'sales'];   // 2026-11-07 问737：业务经理开，只算本人名下的月度出货；预付流入是公司整体数，不给   // 2026-10-31 问349：运维全开

async function prepayByMonth(book) {   // 问1298-03：预付流入按提问人所在账读（自营 CONFIG／集采、本部 CONFIG#单位），不出合计
  let cfg;
  try { cfg = await data.config(book); } catch (e) { return { state: 'down' }; }
  if (!cfg || cfg.fundDown) return { state: 'down' };
  const raw = Array.isArray(cfg.fundBatches) ? cfg.fundBatches : [];
  if (!raw.length) return { state: 'none' };
  let c;
  try {
    c = FB.classifyFund(raw.map(x => ({ id: x.id, date: String(x.date || '').slice(0, 10), amount: Number(x.amount), kind: x.kind, of: x.of, pairId: x.pairId, reason: x.reason, refNo: x.refNo, note: x.note, byName: x.byName })));
  } catch (e) { return { state: 'down' }; }
  const inflow = {}, refund = {};
  (c.pays || []).forEach(p => { const m = String(p.date).slice(0, 7); inflow[m] = (inflow[m] || 0) + Number(p.amount || 0); });
  (c.refunds || []).forEach(r => { const m = String(r.date).slice(0, 7); refund[m] = (refund[m] || 0) - Number(r.amount || 0); });
  return { state: 'ok', inflow: inflow, refund: refund };
}

const yoyText = (cur, last) => { const r = (cur - last) / last; return (r > 0 ? '+' : '') + IN.pct1(r); };   // 同比：本月比去年同月，一位小数
async function answer(me, args, today, env) {
  const g = IN.gate(me, ROLES, '历史趋势'); if (g) return g;
  args = args || {};
  const notes = [];
  let to = T2.ucYmdOk(String(args.to || args.end || '')) ? String(args.to || args.end) : today;
  if (to > today) { to = today; notes.push('止日在今天之后，按今天算'); }
  let fromYm = T2.ucYmdOk(String(args.from || args.start || '')) ? String(args.from || args.start).slice(0, 7) : IN.addMonths(to.slice(0, 7), -11);
  let toYm = to.slice(0, 7);
  if (fromYm > toYm) { const x = fromYm; fromYm = toYm; toYm = x; to = toYm + '-31'; if (to > today) to = today; notes.push('起止日期给反了，已对调'); }
  let months = 1; while (IN.addMonths(fromYm, months - 1) < toYm) months++;
  if (months > MAX_MONTHS) { fromYm = IN.addMonths(toYm, -(MAX_MONTHS - 1)); months = MAX_MONTHS; notes.push('范围最长 ' + MAX_MONTHS + ' 个月，只取最近 ' + MAX_MONTHS + ' 个月'); }
  if (!args.from && !args.start) notes.push('没指定起日，按最近 12 个月算');
  const a = fromYm + '-01';
  const sk = args.spec ? specKey(String(args.spec)) : '';
  const isS = me.role === 'sales';
  let os = await env.orders();
  if (isS) os = (os || []).filter(o => !!o.salesOpenid && (o.salesOpenid === me._openid || (!!me.oldOpenid && o.salesOpenid === me.oldOpenid) || (Array.isArray(me.retiredOpenids) ? me.retiredOpenids : []).indexOf(o.salesOpenid) >= 0));
  const lines = IN.shipLines(os, a, to, sp => !sk || specKey(sp) === sk);
  // 问197-1112 同比：每月再带「去年同月出货吨」和同比；去年那月早于最早一张出库单就写「无去年数据」，不当 0 吨比
  const yoyFrom = IN.addMonths(fromYm, -12) + '-01', yoyTo = IN.addMonths(toYm, -12) + '-31';
  const lastLines = IN.shipLines(os, yoyFrom, yoyTo, sp => !sk || specKey(sp) === sk);
  let firstDay = ''; (os || []).forEach(o => { if (IN.isShip(o)) { const d = String(o.date || ''); if (d && (!firstDay || d < firstDay)) firstDay = d; } });
  const lastTot = {}; lastLines.forEach(l => { const m = l.date.slice(0, 7); lastTot[m] = (lastTot[m] || 0) + l.w; });
  const pp = isS ? { state: 'skip' } : await prepayByMonth(data.fundBookOf(me));

  const ms = []; for (let i = 0; i < months; i++) ms.push(IN.addMonths(fromYm, i));
  const bySpec = {}, tot = {}, dir = {};
  lines.forEach(l => { const m = l.date.slice(0, 7); (bySpec[m] = bySpec[m] || {})[l.spec] = (bySpec[m][l.spec] || 0) + l.w; tot[m] = (tot[m] || 0) + l.w; if (l.direct) dir[m] = (dir[m] || 0) + l.w; });
  const rows = []; let allW = 0, allD = 0, allIn = 0, allRef = 0;
  const ppNote = pp.state === 'ok' ? '' : '暂无数据源';
  ms.forEach(m => {
    allW += tot[m] || 0; allD += dir[m] || 0;
    const row = { 月份: m, 规格: '全部规格', '出货（吨）': IN.t3(tot[m] || 0) };
    const pm = IN.addMonths(m, -12), hasLast = !!firstDay && (pm + '-01') >= firstDay.slice(0, 7) + '-01';
    if (hasLast) { const lw = lastTot[pm] || 0; row['去年同月（吨）'] = IN.t3(lw); row['同比'] = lw > 0 ? yoyText((tot[m] || 0), lw) : '去年同月没出货'; }
    else row['去年同月（吨）'] = '无去年数据';
    if (pp.state === 'ok') { const iv = pp.inflow[m] || 0, rf = pp.refund[m] || 0; allIn += iv; allRef += rf; row['预付流入（万元）'] = IN.w3(iv); if (rf) row['预付退款（万元）'] = IN.w3(rf); }
    else if (!isS) row['预付流入（万元）'] = ppNote;
    rows.push(row);
    Object.keys(bySpec[m] || {}).sort((x, y) => bySpec[m][y] - bySpec[m][x]).forEach(s => rows.push({ 月份: m, 规格: s, '出货（吨）': IN.t3(bySpec[m][s]) }));
  });
  const nz = ms.filter(m => (tot[m] || 0) > 0).length;
  const head = ms[0] + ' 至 ' + ms[ms.length - 1] + (sk ? ' ' + String(args.spec) : '') + (isS ? ' 名下' : ' ') + '月度出货（出库加直发，作废不算，更正单按负吨并入）：合计 ' + IN.t3(allW) + ' 吨，其中直发 ' + IN.t3(allD) + ' 吨。共 ' + ms.length + ' 个月，有出货 ' + nz + ' 个月，没出货 ' + (ms.length - nz) + ' 个月。';
  const ppText = isS ? '' : pp.state === 'ok' ? '预付款流入合计 ' + IN.w3(allIn) + ' 万元' + (allRef ? '，另有退款 ' + IN.w3(allRef) + ' 万元' : '') + '（按打款日入账，是公司整体数，不分规格）。'
    : pp.state === 'none' ? '预付款流入：暂无数据源（还没有登记预付批次）。' : '预付款流入：暂无数据源（预付配置这次没读到）。';
  const yoyOf = m => { const pm = IN.addMonths(m, -12); if (!firstDay || (pm + '-01') < firstDay.slice(0, 7) + '-01') return '，去年同月无数据'; const lw = lastTot[pm] || 0; return lw > 0 ? '，去年同月 ' + IN.t3(lw) + ' 吨，同比 ' + yoyText(tot[m] || 0, lw) : '，去年同月没出货'; };
  const per = ms.map(m => m + ' 出货 ' + IN.t3(tot[m] || 0) + ' 吨' + yoyOf(m) + (pp.state === 'ok' ? '，预付流入 ' + IN.w3(pp.inflow[m] || 0) + ' 万元' : '')).join('\n');
  const text = head + '\n' + (ppText ? ppText + '\n' : '') + '分月：\n' + per + '\n以上只是已发生的事实，不含预测。' + (notes.length ? '（' + notes.join('；') + '）' : '');
  return { text: text, table: rows, data: { from: ms[0], to: ms[ms.length - 1], months: months, tons: Math.round(allW * 1000) / 1000, prepay: pp.state } };
}
module.exports = { answer, ROLES, MAX_MONTHS };
