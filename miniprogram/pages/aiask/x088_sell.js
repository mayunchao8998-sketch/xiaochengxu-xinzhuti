'use strict';

const STEP = 10;   // 每点一下 ±10 元/吨
const fm2 = n => Number(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

const canStep = role => role === 'boss' || role === 'admin';

function nextQuote(cur, dir) {
  const n = Math.round(Number(cur) * 100) + (dir > 0 ? STEP : -STEP) * 100;
  return n > 0 ? n / 100 : null;
}

function overlay(sh, res, shape) {
  if (!sh || !sh.ok || !res || res.ok !== true || !res.sellhold || !res.delta) return null;
  const s = shape(res.sellhold);
  if (!s || !s.ok) return null;
  const chg = res.delta.pnl.some(x => x !== '+0.00' && x !== '0.00');
  return {
    hq: fm2(res.quote), qv: res.quote,
    cells: s.cells.map((c, i) => Object.assign({}, c, { d: chg ? res.delta.pnl[i] : '', dn: String(res.delta.pnl[i]).charAt(0) === '−' })),
    ints: s.ints, chg: chg
  };
}

module.exports = { STEP, canStep, nextQuote, overlay };
