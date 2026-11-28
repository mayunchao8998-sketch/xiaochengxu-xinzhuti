// 拍照识别的格子标记（问044）：纯函数，页面把结果放进 data.ocr，wxml 按 ocr[fkey].st 出小标和染色。
// 状态：ai 识别（只挂小标，不整格染色，问078）／low 待核对（琥珀）／edit 已改（靛蓝）／miss 未识别（只挂灰小标；模型点名看不清而没读出字的，小标写「看不清」，其余同未识别）。
// 规矩：数字格（吨、件、元）要人确认——点一下该格或手改即算确认；提交时仍未确认的，照实记「未确认」，不拦。
function fk(path) { return String(path).replace(/\./g, '_'); }
function getPath(o, path) { return String(path).split('.').reduce((x, k) => (x == null ? undefined : x[k]), o); }
const NUM_RE = /(^|\.)(weight|pieces|inc|tax|price|mill|stock|e4|e5|ty|amount)$/;
function isNum(path) { return NUM_RE.test(String(path)); }
function empty(v) { return v === undefined || v === null || String(v).trim() === ''; }
function same(a, b, path) {
  if (isNum(path) && !empty(a) && !empty(b) && isFinite(Number(a)) && isFinite(Number(b))) return Math.abs(Number(a) - Number(b)) < 0.0005;
  return String(a == null ? '' : a).replace(/\s/g, '') === String(b == null ? '' : b).replace(/\s/g, '');
}
// 识别值给人看的写法：吨 3 位、元 2 位千分位、件整数
function show(path, v) {
  if (empty(v)) return '';
  const p = String(path);
  if (!isNum(p) || !isFinite(Number(v))) return String(v);
  if (/(^|\.)weight$/.test(p)) return Number(v).toFixed(3);
  if (/(^|\.)(pieces)$/.test(p)) return String(Math.round(Number(v)));
  return Number(v).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
// 识别结果 → 每格一条标记。touched：人事先手填过的格，不打标记也不覆盖
function fresh(paths, ai, low, touched, blur) {
  const out = {};
  const lows = low || [];
  (paths || []).forEach(p => {
    if (touched && touched[fk(p)]) return;
    const v = getPath(ai, p);
    const e = { path: p, num: isNum(p), ok: false, av: empty(v) ? '' : String(v), tx: '' };
    e.st = empty(v) ? 'miss' : (lows.indexOf(p) >= 0 || lows.indexOf(String(p).replace(/\.\d+\./, '.')) >= 0 ? 'low' : 'ai');
    e.low = e.st === 'low';
    if (e.st === 'miss' && (blur || []).indexOf(p) >= 0) e.tx = '看不清';   // 问044-⑩：模型点名看不清、没读出字；仍按「没认出」处理，只换小标文字
    out[fk(p)] = e;
  });
  return out;
}
// 单据上可能本来就没有的格（炉批号）：识别没读到、模型也没点名看不清，就是单据上没有这一项，不挂「未识别」、不计入未识别数（问044-⑯）
const OPTIONAL_RE = /(^|\.)heat$/;
function skipAbsent(paths, ai, blur) {
  return (paths || []).filter(p => !(OPTIONAL_RE.test(String(p)) && empty(getPath(ai, p)) && (blur || []).indexOf(p) < 0));
}
// 重拍：人改过的格（st 为 edit）和手填过的格不被新识别盖回，其余换成新的
function retake(old, next, touched) {
  const out = {};
  Object.keys(next || {}).forEach(k => {
    const o = old && old[k];
    if (o && o.st === 'edit') out[k] = o; else out[k] = next[k];
  });
  Object.keys(old || {}).forEach(k => { if (!out[k] && old[k].st === 'edit') out[k] = old[k]; });
  return out;
}
// 人改了某格：改回识别值＝按识别；不同＝已改（小标写「识别 12.480」）；识别没认出、人补上的＝去掉标记
function edit(marks, path, val) {
  const k = fk(path), e = marks && marks[k];
  if (!e) return marks;
  const out = Object.assign({}, marks);
  if (e.st === 'miss') { if (!empty(val)) delete out[k]; return out; }
  if (same(e.av, val, path)) out[k] = Object.assign({}, e, { st: e.low ? 'low' : 'ai', tx: '', ok: true });
  else out[k] = Object.assign({}, e, { st: 'edit', tx: '识别 ' + show(path, e.av), ok: true });
  return out;
}
// 点一下该格：算确认，待核对转成识别
function tap(marks, path) {
  const k = fk(path), e = marks && marks[k];
  if (!e || e.ok || e.st === 'miss') return marks;
  const out = Object.assign({}, marks);
  out[k] = Object.assign({}, e, { ok: true, st: e.st === 'low' ? 'ai' : e.st });
  return out;
}
function counts(marks) {
  const c = { ai: 0, low: 0, edit: 0, miss: 0, gap: 0 };
  Object.keys(marks || {}).forEach(k => { const s = marks[k].st; if (c[s] !== undefined) c[s]++; if (s === 'miss' && marks[k].num) c.gap++; });   // gap：没认出的数字格数，合计跟着显示「—」
  return c;
}
// 提交时仍未确认的数字格（字段路径）
function unconfirmed(marks) {
  const out = [];
  Object.keys(marks || {}).forEach(k => {
    const e = marks[k];
    if (e.num && !e.ok && (e.st === 'ai' || e.st === 'low')) out.push(e.path);
  });
  return out;
}
// 整格染色的格数（同色整格连成大片的检查用）：只有待核对、已改
function stained(marks) { const c = counts(marks); return c.low + c.edit; }
// 删掉第 i 行：该行的标记去掉，后面的行号前移（touched 同理）
function dropRow(map, i) {
  const out = {};
  Object.keys(map || {}).forEach(k => {
    const m = /^rows_(\d+)_(.+)$/.exec(k);
    if (!m) { out[k] = map[k]; return; }
    const n = Number(m[1]);
    if (n === i) return;
    if (n < i) { out[k] = map[k]; return; }
    const nk = 'rows_' + (n - 1) + '_' + m[2];
    out[nk] = typeof map[k] === 'object' ? Object.assign({}, map[k], { path: String(map[k].path).replace(/^rows\.\d+\./, 'rows.' + (n - 1) + '.') }) : map[k];
  });
  return out;
}
const LABEL = { ai: '识别', low: '待核对', edit: '已改', miss: '未识别' };
module.exports = {
  skipAbsent, dropRow, fk, isNum, show, fresh, retake, edit, tap, counts, unconfirmed, stained, same, LABEL };
