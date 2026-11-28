// -*- coding: utf-8 -*-
// 问499 应收页专用逻辑（分包内，不占主包）：在 utils/arpay.js 的付款条件逻辑上加回款方式、元转分、对账明细、月份。
'use strict';
const base = require('../../utils/arpay.js');
const yuan = base.yuan;
const WAYS = ['转账', '承兑', '现金'];
const FOLLOW_WAYS = ['电话', '上门', '函件'];
const DAYS = [7, 15, 30, 45, 60, 90];
const RATE_UNITS = [{ k: 'day', t: '日息‰' }, { k: 'year', t: '年化%' }];
const RATES = { day: [0.3, 0.5, 1], year: [6, 9, 12] };
const RATE_MAX = { day: 10, year: 36 };
const num = v => { const n = Number(v); return isFinite(n) ? n : NaN; };
// 校验赊销条件；返回错误文案，空串通过。服务端仍是最终判定
function checkTerms(t) {
  const d = num(t.days); if (!(d >= 1 && d <= 365) || Math.floor(d) !== d) return '账期天数填 1～365 的整数';
  if (['ship', 'invoice', 'month'].indexOf(t.startBy) < 0) return '请选账期起算';
  if (['day', 'year'].indexOf(t.rateUnit) < 0) return '请选利率单位';
  const r = num(t.rate); if (!(r >= 0) || r > RATE_MAX[t.rateUnit]) return '利率超出上限（日息 10‰、年化 36%）';
  if (r === 0 && !(num(t.overdueRate) > 0)) return t.rateUnit === 'year' ? '利率为 0 时须自己填大于 0 的逾期年化' : '利率为 0 时须自己填大于 0 的逾期日息';   // 问499 复查1：免息与自填 0 同口径，逾期利率不得留空或填 0
  if (t.overdueRate !== '' && t.overdueRate != null) { const o = num(t.overdueRate); if (!(o >= 0) || o > RATE_MAX[t.rateUnit]) return '逾期利率超出上限'; }
  return '';
}
function packTerms(t) {
  if (checkTerms(t)) return null;
  const r = num(t.rate), o = (t.overdueRate === '' || t.overdueRate == null) ? r : num(t.overdueRate);
  return { days: num(t.days), startBy: t.startBy, rateUnit: t.rateUnit, rate: r, overdueRate: o };
}
// 元（用户键入）→ 分；非正或非数返回 0
function fenOf(txt) {
  const s = String(txt == null ? '' : txt).replace(/[,，\s]/g, ''); if (!/^\d+(\.\d{1,2})?$/.test(s)) return 0;
  const p = s.split('.'); return Number(p[0]) * 100 + Number(((p[1] || '') + '00').slice(0, 2));
}
// 逾期天数标签：1～30 黄、31 起红
function overdueTag(days) { const d = Number(days) || 0; return d <= 0 ? '' : (d > 30 ? 'red' : 'amber'); }
function sumOf(rows, key) { return (rows || []).reduce((s, r) => s + (Number(r[key]) || 0), 0); }
// 对账明细：把后端 lines 变成 日期/单号/发货/回款/余额 行（余额按期初滚动）；sub 行：发货写规格与吨数，回款写方式，调整写原因
function stmtRows(st) {
  let bal = Number(st && st.openingFen) || 0, sw = 0;
  const out = [{ k: 'open', date: '', code: '期初', sub: '', ship: '', pay: '', bal: yuan(bal) }];
  ((st && st.lines) || []).forEach(l => {
    const a = Number(l.amountFen) || 0, kind = l.kind === 'pay' ? 'pay' : (l.kind === 'adjust' ? 'adjust' : 'ship'), w = Number(l.weight) || 0;
    bal += kind === 'pay' ? -Math.abs(a) : a; if (kind === 'ship') sw += w;
    out.push({ k: kind, date: String(l.date || '').slice(5), code: kind === 'pay' ? '回款' : (kind === 'adjust' ? '调整' : (l.outCode || l.planCode || '')),
      sub: kind === 'pay' ? (l.way || '') : (kind === 'adjust' ? (l.reason || '') : ((l.spec || '') + (w ? '　' + w.toFixed(3) + ' 吨' : ''))),
      ship: kind === 'pay' ? '' : yuan(a), pay: kind === 'pay' ? yuan(Math.abs(a)) : '', bal: yuan(bal) });
  });
  out.push({ k: 'sum', date: '', code: '合计', sub: sw ? sw.toFixed(3) + ' 吨' : '', ship: yuan(st && st.shipFen), pay: yuan(st && st.payFen), bal: yuan(st && st.closingFen) });
  return out;
}
// 客户确认状态：来自 qArStatement.confirm；没有＝未确认；金额在确认之后又变了＝确认后有变动
function confirmView(c) {
  if (!c) return { state: '未确认', tone: '', who: '—', way: '—', at: '—' };
  return { state: c.changedSince ? '确认后有变动' : '已确认', tone: c.changedSince ? 'amb' : 'cel', who: c.contact || '—', way: c.way || '—', at: String(c.at || '').slice(5, 10) || '—', by: c.byName || '' };
}
function monthNow(d) { d = d || new Date(); const m = d.getMonth() + 1; return d.getFullYear() + '-' + (m < 10 ? '0' + m : m); }
function monthShift(ym, n) { const p = String(ym).split('-'); const d = new Date(Number(p[0]), Number(p[1]) - 1 + n, 1); return monthNow(d); }

module.exports = Object.assign({}, base, { WAYS, FOLLOW_WAYS, DAYS, RATE_UNITS, RATES, RATE_MAX, checkTerms, packTerms, fenOf, overdueTag, sumOf, stmtRows, monthNow, monthShift, confirmView });
