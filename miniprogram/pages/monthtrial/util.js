// 月末试结两页共用：整数千分位（负号 U+2212）、月份加减、当月
function yuan(n) {
  const v = Math.round(Number(n) || 0);
  return (v < 0 ? '−' : '') + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
function curMonth() { return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 7); }
function shiftMonth(m, k) {
  const y = Number(m.slice(0, 4)), mo = Number(m.slice(5, 7)) - 1 + k;
  const yy = y + Math.floor(mo / 12), mm = ((mo % 12) + 12) % 12 + 1;
  return yy + '-' + (mm < 10 ? '0' : '') + mm;
}
function monthText(m) { return Number(m.slice(5, 7)) + ' 月'; }
function dayText(d) { return d ? String(d).slice(5) : ''; }
module.exports = { yuan, curMonth, shiftMonth, monthText, dayText };
