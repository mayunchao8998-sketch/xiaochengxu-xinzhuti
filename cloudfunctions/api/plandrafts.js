// 2026-11-04 问560＋问561：提计划草稿存云端（集合 plan_drafts，只经 api 读写），跟账号走；每人每本账最多 5 份，上限在服务端卡。
// 这里只放纯函数：表单清洗、摘要、上限判断；落库和隔离在 index.js 的 actQPlanDrafts／actSavePlanDraft／actDelPlanDraft。
const MAX = 5;
const MAX_BYTES = 60000;
// 提计划页草稿键（与 pages/plan/index.js 的 _draftKeys 一致）；多的键一律丢弃
const KEYS = ['mode', 'carCount', 'carCountInput', 'cars', 'planType', 'customerName', 'projectName', 'addrRegion', 'addrDetail', 'deliver', 'payMode', 'payTerm', 'ptTerms', 'lockMode', 'channel', 'planDate', 'salesManager', 'salesUid', 'region', 'freight', 'fri', 'schemeCode', 'intentId'];
function clean(v, depth) {
  if (depth > 6) return undefined;
  if (v === null || typeof v === 'number' || typeof v === 'boolean') return v;
  if (typeof v === 'string') return v.slice(0, 500);
  if (Array.isArray(v)) return v.slice(0, 60).map(function (x) { return clean(x, depth + 1); });
  if (typeof v === 'object') {
    const o = {};
    Object.keys(v).slice(0, 60).forEach(function (k) { const c = clean(v[k], depth + 1); if (c !== undefined) o[String(k).slice(0, 40)] = c; });
    return o;
  }
  return undefined;
}
// 清洗一份表单：只留已知键；过大拒收
function cleanForm(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = {};
  KEYS.forEach(function (k) { if (raw[k] !== undefined) { const c = clean(raw[k], 0); if (c !== undefined) o[k] = c; } });
  let s; try { s = JSON.stringify(o); } catch (err) { return null; }
  if (s.length > MAX_BYTES) return null;
  return o;
}
function num(v) { const n = Number(String(v === undefined || v === null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : 0; }
// 列表摘要：客户、车数、合计吨数（各车各行 weight（吨）），不含单价、地址
function summary(form) {
  const f = form || {};
  const cars = Array.isArray(f.cars) ? f.cars : [];
  let milli = 0;
  cars.forEach(function (c) {
    (Array.isArray(c && c.rows) ? c.rows : []).forEach(function (r) { milli += num(r && r.weight) * 1000; });
  });
  return { customer: String(f.customerName || '').slice(0, 40), cars: cars.length || num(f.carCount), tons: Math.round(milli) / 1000 };
}
// 要存的时候：返回 { act: 'update'|'insert'|'full', oldest }；own＝本人本账现有草稿（按 savedAt 升序）；keep＝覆盖时要留住的那份（正在载入的那份不能被当「最早」删掉）
function plan(own, id, keep) {
  if (id && own.some(function (d) { return String(d._id) === String(id); })) return { act: 'update' };
  if (own.length >= MAX) {
    const cand = own.filter(function (d) { return !keep || String(d._id) !== String(keep); });
    return { act: 'full', oldest: cand[0] || own[0] };
  }
  return { act: 'insert' };
}
module.exports = { MAX: MAX, KEYS: KEYS, cleanForm: cleanForm, summary: summary, plan: plan };
