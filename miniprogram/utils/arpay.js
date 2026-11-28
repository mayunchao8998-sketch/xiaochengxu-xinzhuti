// -*- coding: utf-8 -*-
// 问499 付款方式与应收纯逻辑：口径见 cloudfunctions/api/arbook.js
'use strict';
const OU = require('./orgunits.js');
// 问499 E1：付款方式开放的单位读 orgunits 配置（UNIT_RULES 里 payTerm:true），这里不再手写单位名
const AR_UNITS = OU.CONSIGN_UNITS.slice();
const PAYTERM_UNITS = Object.keys(OU.UNIT_RULES).filter(OU.unitPayTerm);
const STARTS = [{ k: 'ship', t: '出库日' }, { k: 'invoice', t: '开票日' }, { k: 'month', t: '月结' }];


const isPayTermUnit = OU.unitPayTerm;
function payTermText(k) { return k === 'credit' ? '赊销' : k === 'cash' ? '预付' : ''; }   // 问597：现金改叫预付
function startText(k) { const f = STARTS.find(x => x.k === k); return f ? f.t : ''; }

function thousands(s) { return String(s).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function fmt(a, base, w) { return thousands(Math.floor(a / base)) + '.' + ('000' + (a % base)).slice(-w); }
function mny(fen, div, base, w) { const n = Math.round(Number(fen)); return !isFinite(n) ? '—' : (n < 0 ? '-' : '') + fmt(Math.round(Math.abs(n) / div), base, w); }
const yuan = fen => mny(fen, 1, 100, 2);
const wan = fen => mny(fen, 1000, 1000, 3);   // 三位小数 = 1/1000 万元 = 10 元 = 1000 分
function rt(v, t) { return (t.rateUnit === 'year' ? '年化 ' + v + '%' : '日息 ' + v + '‰'); }
function termsText(t) {
  if (!t || !t.days) return '';
  const o = t.overdueRate;   // 问529：免息只免账期内利息，摘要必带逾期利率（后端 arcalc.termsText 同口径）
  return t.days + ' 天，' + (startText(t.startBy) || '出库日') + '起算，' + (t.rate > 0 ? rt(t.rate, t) : '免息' + (o == null || o === '' ? '' : '，逾期' + rt(o, t)));
}
// 问1297-05（B5）：计划列表、导出、提货等处的付款方式文案——开付款方式的单位（集采、本部）计划带 payTerm，显示「预付／赊销」；没有 payTerm 的（自营）仍按 payMode 显示先款后货／先货后款
function planPayText(p) { const t = p && p.payTerm; return t === 'credit' || t === 'cash' ? payTermText(t) : (p && p.payMode === 'credit' ? '先货后款' : '先款后货'); }
function planIsCredit(p) { const t = p && p.payTerm; return t === 'credit' || t === 'cash' ? t === 'credit' : !!p && p.payMode === 'credit'; }
module.exports = { PAYTERM_UNITS, AR_UNITS, STARTS,
  isPayTermUnit, payTermText, planPayText, planIsCredit, startText, yuan, wan, termsText };
