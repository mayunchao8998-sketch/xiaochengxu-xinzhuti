// 单位寄存货（20 号规格）：服务端回包 → 页面视图。只记数量，不出现金额、成本、利润、额度。
// 规矩：读不到不回 0（调用方分 fail／ok）；吨数 3 位小数、件数整数、日期 MM-DD；动作按钮只认服务端 acts，页面不判角色。
const api = require('../../utils/api.js');
const { isCoil } = require('../../utils/speckey.js');   // 问139：盘螺不设件数，凡件数一律不含盘螺行

function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }
function tons(v) { const n = num(v); return n === null ? '—' : n.toFixed(3); }
function pcs(v) { const n = num(v); return n === null ? '—' : String(Math.round(n)); }
function when(v) {   // 服务端时间：字符串、毫秒、{$date}、Date（10-10 U路：Date 也认）
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date) { const d = v.getTime(); return isFinite(d) ? d : null; }
  const raw = typeof v === 'object' && v !== null && v.$date !== undefined ? v.$date : v;
  const t = typeof raw === 'number' ? raw : Date.parse(raw);
  return isFinite(t) ? t : null;
}
function md(v) {   // 日期 → MM-DD；已是 YYYY-MM-DD 的直接切
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v.slice(5);
  const t = when(v); if (t === null) return '—';
  const d = new Date(t + 8 * 3600e3), p = function (n) { return (n < 10 ? '0' : '') + n; };
  return p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
}
function mdhm(v) {
  const t = when(v); if (t === null) return '—';
  const d = new Date(t + 8 * 3600e3), p = function (n) { return (n < 10 ? '0' : '') + n; };
  return p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) + ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes());
}
function waited(v, now) {   // 「等了 N 天」「等了 N 小时」；不足一小时写「等了 不到 1 小时」
  const t = when(v); if (t === null) return '';
  const ms = Math.max(0, (now || Date.now()) - t), h = Math.floor(ms / 3600e3);
  if (h >= 24) return '等了 ' + Math.floor(h / 24) + ' 天';
  if (h >= 1) return '等了 ' + h + ' 小时';
  return '等了 不到 1 小时';
}
// 合计：空数组或任一行不是有效数字，一律回 null（页面显示「—」，不显示 0）
function sum(rows, k) { if (!Array.isArray(rows) || !rows.length) return null; let s = 0; for (let i = 0; i < rows.length; i++) { const n = num(rows[i] && rows[i][k]); if (n === null) return null; s += Math.round(n * 1000); } return s / 1000; }
function noCoil(rows) { return (Array.isArray(rows) ? rows : []).filter(function (r) { return !isCoil(r && r.spec); }); }   // 问139
function sumInt(rows, k) { if (!Array.isArray(rows) || !rows.length) return null; let s = 0; for (let i = 0; i < rows.length; i++) { const n = num(rows[i] && rows[i][k]); if (n === null) return null; s += n; } return s; }

// 结存一行：一规格一行；核对中（checking）不出数；可用小于账面＝琥珀
function balRow(b) {
  const checking = !!(b && b.checking), book = num(b && b.book), avail = num(b && b.available);
  return {
    spec: String((b && b.spec) || ''), coil: isCoil(b && b.spec), checking: checking,
    bigNum: checking ? '' : tons(avail), bookPieces: pcs(b && b.bookPieces), book: tons(book),
    avail: checking ? '—' : tons(avail),
    amber: !checking && book !== null && avail !== null && avail < book
  };
}

// 申请卡：节点进度、现在在谁手里、等了多久
function jobCard(j, now) {
  const rows = (j && (j.rows || [])) || [];
  const first = rows[0] || {};
  const shown = (j && j.direction === 'out' && Array.isArray(j.actualRows) && j.actualRows.length) ? j.actualRows : rows;
  const st = (j && j.state) || {};
  const nodes = Array.isArray(j && j.nodes) ? j.nodes : null;
  const cur = nodes ? nodes.filter(function (n) { return n.cur; })[0] : null;
  const logs = (j && j.logs) || [], last = logs.length ? logs[logs.length - 1] : null;
  return {
    id: String((j && j._id) || ''), code: String((j && j.code) || ''), typeText: String((j && j.typeText) || ''),
    dir: j && j.direction, tag: String((j && j.tag) || ''), stLabel: String(st.label || ''),
    spec: String(first.spec || '') + (rows.length > 1 ? ' 等 ' + rows.length + ' 项' : ''),
    // 问363（用户：出库最后必须以闻喜库为准）：出库单闻喜库填了数（actualRows）后，吨数、件数一律用闻喜库填的数，不再用申请数；没填之前仍是申请数
    tons: tons(sum(shown, 'weight')), pieces: pcs(sumInt(noCoil(shown), 'pieces')), pcsOn: noCoil(shown).length > 0,
    truck: String((j && j.truck) || ''), unit: String((j && j.unit) || ''),
    date: md(j && j.date), byName: String((j && j.createdName) || ''),
    nodes: nodes || [], curName: cur ? cur.name : '',
    waitLine: cur ? ('现在在 ' + cur.name) : '', waitFor: waited(last ? last.at : (j && j.createdAt), now),
    done: !!st.done
  };
}

// 更正流水：只出改了的那一项，一格一个数（重量／件数 前值｜后值）；两项都改了出两行
// 10-10 U路：待审批／已拒绝的不算生效数，前后数取 proposal 并带状态字；没有 status 的旧回包按已生效
function fixRow(f) {
  const pending = !!(f && f.status && f.status !== 'approved'), src = pending ? ((f && f.proposal) || {}) : (f || {});
  const b = src.before || {}, a = src.after || {}, cells = [];
  if (num(b.weight) !== num(a.weight)) cells.push({ label: '重量', before: tons(b.weight), after: tons(a.weight), unit: '吨' });
  if (!isCoil(f && f.spec) && num(b.pieces) !== num(a.pieces)) cells.push({ label: '件数', before: pcs(b.pieces), after: pcs(a.pieces), unit: '件' });
  return {
    byName: String((f && (f.byName || f.proposedName)) || ''), at: mdhm(f && (f.at || f.proposedAt)),
    spec: String((f && f.spec) || ''), cells: cells, reason: String((f && f.reason) || ''),
    kind: String((f && f.kind) || ''), unit: String((f && f.unit) || ''), id: String((f && f._id) || ''), rev: f && Number.isInteger(f.rev) ? f.rev : 0, pending: pending,
    stText: pending ? String((f && f.stText) || '') : '', revoked: !!(f && f.revokedBy),
    acts: Array.isArray(f && f.acts) ? f.acts : [], reviewNote: String((f && f.reviewNote) || '')
  };
}
// 主页「流水」：本单位全部入出库＋更正追加条
function ledgerRow(l) {
  const byDir = l && l.direction === 'in' ? '入库' : l && l.direction === 'out' ? '出库' : '记账';
  const kindText = (l && l.kind === 'confirm') ? byDir : ({ in: '入库', out: '出库', fix: '更正', open: '期初' }[l && l.kind] || byDir);
  return {
    id: String((l && l._id) || ''), kind: kindText, spec: String((l && l.spec) || ''), coil: isCoil(l && l.spec), code: String((l && l.code) || ''),
    truck: String((l && l.truck) || ''), byName: String((l && l.byName) || ''), at: mdhm(l && l.at),
    pieces: pcs(l && l.pieces), weight: tons(num(l && l.weight) === null ? null : Math.abs(l.weight)), neg: !!(l && l.direction === 'out'), reason: String((l && l.reason) || '')
  };
}

// ---- 读写口：读失败如实回 { ok:false }，不回空；写走共用 submitFlow ----
function read(action, data) {
  return api.call(action, data).then(function (d) { return { ok: true, data: d }; }, function (e) { return { ok: false, code: e && e.code, msg: String((e && e.message) || '读取失败') }; });
}
function pageRows(res) { return res && res.ok && res.data && Array.isArray(res.data.rows) ? res.data.rows : null; }
const lite = require('../../utils/lite.js').lite;   // P084：降级判定全站一处

module.exports = { when: when, tons: tons, pcs: pcs, md: md, mdhm: mdhm, waited: waited, balRow: balRow, jobCard: jobCard, fixRow: fixRow, ledgerRow: ledgerRow, read: read, pageRows: pageRows, lite: lite, sum: sum, sumInt: sumInt, noCoil: noCoil };
