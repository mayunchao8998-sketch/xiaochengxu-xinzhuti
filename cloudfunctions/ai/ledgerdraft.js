// 2026-10-16 G07 出账稿：给公司领导交财务的账。数只认「封存周报快照」（api weeklyreport 封存）：收入、先进先出成本、毛利、本周亏损单、
// 在库跌价风险（复用 weekrisk.fromSnapshot 同一份封存事实）、已出库未开票（risk.unbilled）。读不到就写「暂不可用」，不回落实时数据，
// 不改估值、不挪成本、不改单、不延后确认；寄存货不在自营口径内（封存时已排除）；先款后货，没有「已开票未回款」。
// 亏损单的往来单位、业务经理只从账本订单按单号补（只读，不参与金额）。
'use strict';
const WK = require('./weekrisk.js');
const LD = require('./weeklive.js');   // 问094-6-24：实时快照也认

const NA = '暂不可用';
const yuan = f => Math.round(f / 100);
const money = n => String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const sgn = n => (n < 0 ? '-' : '') + money(n);
const money2 = fen => { const p = (Math.abs(fen) / 100).toFixed(2).split('.'); return money(p[0]) + '.' + p[1]; };   // 问160-续：元两位千分位
const md = d => String(d).slice(5).replace('-', '/');
const tons = m => (Math.round(m / 100) / 10).toFixed(1);   // 毫吨 → 吨，一位
const tons3 = m => (m / 1000).toFixed(3);   // 问085 G26：吨 3 位小数（CLAUDE.md）

function sealedOk(doc) {
  return LD.snapOk(doc)   // 问094-6-24：封存上周，或本进程现算的实时快照
    && !!doc.summary && Number.isSafeInteger(doc.summary.saleFen) && Number.isSafeInteger(doc.summary.cogsFen);
}
// 一期的出账事实（doc ＝ 封存周报快照原文；orderIdx ＝ 单号 → 订单，只补往来单位、业务经理）
function facts(doc, orderIdx) {
  if (!sealedOk(doc)) return { status: 'unavailable', label: NA };
  const s = doc.summary, p = doc.period.current;
  const out = { status: 'ok', live: LD.isLive(doc), period: p.slice(), revision: doc.revision || 1, saleFen: s.saleFen, cogsFen: s.cogsFen, grossFen: s.saleFen - s.cogsFen,
    pendingMilli: Number(s.pendingMilli) || 0, loss: null, drop: null, unbilled: null };
  const r = doc.risk && doc.risk.ver === WK.RISK_VER && doc.risk.status === 'ok' ? doc.risk : null;
  if (r) {
    out.loss = (r.lossOrders || []).map(x => {
      const o = (orderIdx && orderIdx[x.code]) || {};
      const party = String(o.customerName || o.party || o.company || ''), mgr = String(o.salesManager || '');
      return { code: x.code, who: [mgr, party].filter(Boolean).join('·'), grossYuan: yuan(x.grossFen), grossFen: x.grossFen, reason: '售价低于账面成本层' };
    });
    const w = WK.fromSnapshot(doc);
    if (w.status === 'ok') {
      const rows = (r.specs || []).map(sp => {
        const row = w.rows.find(x => x.spec === sp.specKey);
        if (!row) return null;
        const remM = row.tons * 1000;
        const costFen = Math.round(sp.markFen * remM / 1000) - row.floatFen;
        return { spec: row.spec, costPerTon: Math.round(costFen / row.tons) / 100, mark: row.mark, floatYuan: row.floatYuan, floatFen: row.floatFen };
      }).filter(Boolean).sort((a, b) => a.floatYuan - b.floatYuan);
      out.drop = { totalYuan: rows.reduce((a, x) => a + x.floatYuan, 0), totalFen: rows.reduce((a, x) => a + x.floatFen, 0), rows, skipped: w.skipped.length };
    }
    if (r.unbilled && Number.isSafeInteger(r.unbilled.count) && Number.isSafeInteger(r.unbilled.milli)) {
      const u = r.unbilled, ymd = x => /^\d{4}-\d{2}-\d{2}$/.test(String(x || ''));
      out.unbilled = { count: u.count, milli: u.milli, amountFen: Number.isSafeInteger(u.amountFen) && u.amountFen >= 0 ? u.amountFen : null,
        oldestDate: ymd(u.oldestDate) ? u.oldestDate : null, firstCode: u.firstCode ? String(u.firstCode) : null };
    }
  }
  return out;
}
// 2026-10-16 G26：已出库未开票——单数、吨数、金额（出库吨数×本单售价）、最久天数（封存周末减最早出库日）、出处「出库单 … 起」、动作「去开票」；取不到的写「暂不可用」
function unbilledOf(cur) {
  const u = cur.unbilled;
  if (u === null) return { status: 'unavailable', label: NA };
  const dn = d => Math.floor(Date.parse(d + 'T00:00:00Z') / 86400000);
  const days = u.oldestDate && cur.period && cur.period[1] ? Math.max(0, dn(cur.period[1]) - dn(u.oldestDate)) : null;
  const amountText = u.amountFen === null ? NA : money(yuan(u.amountFen)), daysText = u.count === 0 ? '0 天' : days === null ? NA : days + ' 天';
  return { status: 'ok', count: u.count, tons: tons3(u.milli), amountFen: u.amountFen, amountYuan: u.amountFen === null ? null : yuan(u.amountFen), amountText, days, daysText,   // 问160：多下发 amountFen，前端金额按元两位
    firstCode: u.firstCode, source: u.count === 0 ? '周报封存' : u.firstCode ? '出库单 ' + u.firstCode + ' 起' : NA, action: u.count > 0 ? '去开票' : '',
    cells: [{ k: '单数（单）', v: String(u.count) }, { k: '吨数（吨）', v: tons3(u.milli) }, { k: '金额（元）', v: u.count ? (u.amountFen === null ? NA : money2(u.amountFen)) : '0.00' }],
    alert: u.count > 0 ? { title: '已出库但还没开票的有 ' + u.count + ' 单', cells: [{ k: '单数（单）', v: String(u.count) }, { k: '吨数（吨）', v: tons3(u.milli) }, { k: '金额（元）', v: u.amountFen === null ? NA : money2(u.amountFen) }, { k: '最久（天）', v: days === null ? NA : String(days) }], source: u.firstCode ? '出库单 ' + u.firstCode + ' 起' : NA, action: '去开票' } : null,
    text: u.count + ' 单 · ' + tons3(u.milli) + ' 吨' };
}
const srcOf = f => f.live ? '周报实时快照 ' + md(f.period[0]) + '–' + md(f.period[1]) + '（未封存）' : '周报封存快照 ' + md(f.period[0]) + '–' + md(f.period[1]) + ' 第 ' + f.revision + ' 版';
// cur、prev ＝ facts() 的结果
function diffs(cur, prev) {
  const rows = [];
  const one = (k, unit, cv, pv, fmt, signed) => {
    const row = { k, source: cv === null ? NA : srcOf(cur) + (pv === null || !prev || prev.status !== 'ok' ? '' : '；上期取 ' + srcOf(prev)) };
    if (cv === null || pv === null || prev.status !== 'ok') { row.status = 'unavailable'; row.text = k + ' 较上期：' + NA; return rows.push(row); }
    const d = cv - pv;
    row.status = 'ok'; row.prev = fmt(pv); row.cur = fmt(cv); row.delta = (d > 0 ? '+' : d < 0 ? '-' : '') + (signed ? money(d) : String(Math.abs(d))) + unit;
    row.text = k + ' 较上期：上期 ' + fmt(pv) + ' → 本期 ' + fmt(cv) + '（' + row.delta + '）';
    rows.push(row);
  };
  const P = prev || { status: 'unavailable' };
  one('毛利', '', cur.grossFen === undefined ? null : yuan(cur.grossFen), P.status === 'ok' ? yuan(P.grossFen) : null, v => sgn(v), true);
  one('亏损单', ' 张', cur.loss ? cur.loss.length : null, P.status === 'ok' && P.loss ? P.loss.length : null, v => v + ' 张', false);
  one('跌价风险', '', cur.drop ? cur.drop.totalYuan : null, P.status === 'ok' && P.drop ? P.drop.totalYuan : null, v => sgn(v), true);
  one('已出库未开票', ' 单', cur.unbilled ? cur.unbilled.count : null, P.status === 'ok' && P.unbilled ? P.unbilled.count : null, v => v + ' 单', false);
  return rows;
}
function draft(curDoc, prevDoc, orderIdx) {
  const cur = facts(curDoc, orderIdx);
  if (cur.status !== 'ok') return { status: 'unavailable', label: NA, reason: 'NO_SEALED_WEEK' };
  const prev = facts(prevDoc, orderIdx);
  const periodText = md(cur.period[0]) + '–' + md(cur.period[1]);
  const cells = [{ k: '收入', v: money(yuan(cur.saleFen)) }, { k: '先进先出成本', v: money(yuan(cur.cogsFen)) }, { k: '毛利', v: sgn(yuan(cur.grossFen)), c: cur.grossFen < 0 ? 'neg' : '' }];
  const loss = cur.loss === null ? { status: 'unavailable', label: NA, rows: [] } : { status: 'ok', n: cur.loss.length, rows: cur.loss.map(x => ({ code: x.code, who: x.who, grossYuan: x.grossYuan, reason: x.reason, text: x.code + (x.who ? ' ' + x.who : '') + ' ' + sgn(x.grossYuan) + '：' + x.reason })) };
  const drop = cur.drop === null ? { status: 'unavailable', label: NA, rows: [] }
    : { status: 'ok', totalYuan: cur.drop.totalYuan, totalFen: cur.drop.totalFen, rows: cur.drop.rows.map(x => ({ spec: x.spec, text: x.spec + ' 在库成本 ' + x.costPerTon + '，现价 ' + x.mark, floatYuan: x.floatYuan, floatFen: x.floatFen })) };
  const unbilled = unbilledOf(cur);
  const diff = diffs(cur, prev);
  const L = ['出账稿 · ' + periodText + ' · 先进先出（单位：元；数来自' + srcOf(cur) + '，账面成本层口径，只算山晋国贸这本账）',
    '收入 ' + cells[0].v + '　先进先出成本 ' + cells[1].v + '　毛利 ' + cells[2].v];
  L.push('亏损单：' + (loss.status === 'ok' ? loss.n + ' 张' + loss.rows.map(x => '\n  ' + x.text).join('') : NA));
  L.push('跌价风险（在库成本高于现价，封存日指导价估算）：' + (drop.status === 'ok' ? (drop.rows.length ? sgn(drop.totalYuan) + drop.rows.map(x => '\n  ' + x.text + ' → ' + sgn(x.floatYuan)).join('') : '无') : NA));
  L.push('已出库未开票：' + (unbilled.status === 'ok' ? unbilled.text + '；金额 ' + unbilled.amountText + '；最久 ' + unbilled.daysText + '；出处 ' + unbilled.source : NA));
  L.push('与上期差异：' + diff.map(x => '\n  ' + x.text + '（出处：' + x.source + '）').join(''));
  return { status: 'ok', period: cur.period, periodText, revision: cur.revision, basis: '先进先出', src: srcOf(cur), asOfText: '数据截至 ' + (cur.live ? (typeof curDoc.asOfBJ === 'string' ? curDoc.asOfBJ : cur.period[1]) : cur.period[1] + ' 24:00') + (cur.live ? '（实时，未封存）' : '（已封存）'),
    cells, loss, drop, unbilled, diff, prevStatus: prev.status, saleFen: cur.saleFen, cogsFen: cur.cogsFen, grossFen: cur.grossFen, pendingMilli: cur.pendingMilli, text: L.join('\n') };
}
module.exports = { draft, facts, diffs, sealedOk, unbilledOf, NA };
