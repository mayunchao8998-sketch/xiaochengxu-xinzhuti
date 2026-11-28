// 2026-10-23 问088 L434：财务 Excel 与系统货款的本机对比（纯函数）。表头自动找「单号」「金额」两列；只在手机里算，不上传。
const MAX_MB = 5;
function cell(v) { return v === undefined || v === null ? '' : String(v).trim(); }
function findCols(rows) {
  for (let i = 0; i < Math.min((rows || []).length, 30); i++) {
    const r = rows[i] || []; let code = -1, amt = -1;
    for (let j = 0; j < r.length; j++) {
      const s = cell(r[j]);
      if (code < 0 && /单号|编号|提货单|出库单/.test(s)) code = j;
      else if (amt < 0 && /金额|货款|合计|价税/.test(s)) amt = j;
    }
    if (code >= 0 && amt >= 0) return { hdr: i, code: code, amt: amt };
  }
  return null;
}
function fenOf(s) { const t = cell(s).replace(/[,，\s元￥¥]/g, ''); if (!/^-?\d+(\.\d+)?$/.test(t)) return null; return Math.round(Number(t) * 100); }
function yuan(fen) { const n = Math.round(Number(fen || 0)), a = Math.abs(n); return (n < 0 ? '-' : '') + String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + ('0' + (a % 100)).slice(-2); }
// sys：[{code, party, fen}]；只比两边都有的单号，差额＝系统 − 财务；差额非 0 算差异
function compare(rows, sys) {
  const cols = findCols(rows);
  if (!cols) return { ok: false, msg: '没认出「单号」和「金额」两列' };
  const by = {}; (sys || []).forEach(function (s) { by[s.code] = s; });
  const diffs = []; let okN = 0, seen = {};
  for (let i = cols.hdr + 1; i < rows.length; i++) {
    const r = rows[i] || [], code = cell(r[cols.code]), fin = fenOf(r[cols.amt]);
    if (!code || fin === null || seen[code] || !by[code]) continue;
    seen[code] = 1;
    const d = by[code].fen - fin;
    if (d === 0) okN++; else diffs.push({ code: code, party: by[code].party, sysFen: by[code].fen, finFen: fin, diffFen: d });
  }
  diffs.sort(function (a, b) { return Math.abs(b.diffFen) - Math.abs(a.diffFen); });
  const sum = diffs.reduce(function (t, x) { return t + Math.abs(x.diffFen); }, 0);
  return { ok: true, diffN: diffs.length, sumFen: sum, okN: okN, top: diffs.slice(0, 5) };
}
function view(r) {
  return {
    cells: [{ k: '差异项', v: String(r.diffN) }, { k: '差异金额（元）', v: yuan(r.sumFen), rd: r.sumFen > 0 }, { k: '对平（项）', v: String(r.okN), gn: true }],
    top: r.top.map(function (x) { return { title: x.code + ' ' + x.party, cells: [{ k: '系统（元）', v: yuan(x.sysFen) }, { k: '财务（元）', v: yuan(x.finFen) }, { k: '差额（元）', v: yuan(x.diffFen), rd: true }] }; })
  };
}
function limitView(bytes) { return { cells: [{ k: '文件大小（MB）', v: (bytes / 1048576).toFixed(1), am: true }, { k: '上限（MB）', v: MAX_MB.toFixed(1) }] }; }
module.exports = { MAX_MB: MAX_MB, findCols: findCols, compare: compare, view: view, limitView: limitView, yuan: yuan, fenOf: fenOf };
