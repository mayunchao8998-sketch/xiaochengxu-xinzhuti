// 2026-10-23 问088 L437：访谈式建规则的固定问句与草稿生成（纯函数，不调模型）。步骤：rule（选哪条）→ value（门槛）→ caliber（口径对不对）→ who（谁看提醒）→ done。
// 口径文字只给「利润过低」一条有定稿（指导价减 103 之后的毛利）；其余规则用门槛页上那行条件原文，不另编。
const CALIBER = { lowProfit: '指导价减 103 之后的毛利' };
const WHO = { boss: '领导', purchase: '物采' };
function fmtN(n) { return String(Math.round(Number(n) * 1000) / 1000); }
function rowOf(rows, key) { return (rows || []).filter(function (r) { return r.key === key; })[0]; }
function question(step, rows, ans) {
  if (step === 'rule') return { text: '想让系统提醒哪一条？', opts: (rows || []).map(function (r) { return { v: r.key, t: r.name }; }) };
  const r = rowOf(rows, ans && ans.key);
  if (step === 'value') {
    const cur = Number(r && r.vals[0] && r.vals[0].v), o = [];
    [cur, cur * 0.75, cur * 1.25].forEach(function (x) { const s = fmtN(x); if (!o.some(function (y) { return y.v === s; })) o.push({ v: s, t: s + ' ' + (r && r.unit || '') }); });
    return { text: (r ? r.name + '，' + r.sub : '') + '多少？', opts: o.concat([{ v: '__own', t: '自己填' }]), input: false };
  }
  if (step === 'caliber') return { text: '这条口径是' + (CALIBER[r && r.key] || (r && r.sub) || '') + '吗？', opts: [{ v: 'yes', t: '是' }, { v: 'no', t: '不是' }] };
  if (step === 'who') return { text: '谁判断是否按这条执行？', opts: [{ v: 'boss', t: '领导' }, { v: 'purchase', t: '物采' }] };
  return { text: '', opts: [] };
}
function apply(step, v, ans, rows) {
  const a = Object.assign({}, ans);
  if (step === 'rule') { if (!rowOf(rows, v)) return { ok: false, msg: '没有这条规则' }; a.key = v; return { ok: true, ans: a, next: 'value' }; }
  if (step === 'value') {
    const r = rowOf(rows, a.key), m = /\d+(?:\.\d+)?/.exec(String(v)), n = m ? Number(m[0]) : NaN;
    if (!r || !isFinite(n)) return { ok: false, msg: '请填数字' };
    if (r.keys.length > 1) return { ok: false, msg: '这条有两档，请到门槛页直接改' };
    a.value = n; return { ok: true, ans: a, next: 'caliber' };
  }
  if (step === 'caliber') { a.caliberOk = v === 'yes'; return { ok: true, ans: a, next: 'who' }; }
  if (step === 'who') { if (!WHO[v]) return { ok: false, msg: '请选领导或物采' }; a.audience = v; return { ok: true, ans: a, next: 'done' }; }
  return { ok: false, msg: '步骤不对' };
}
function draftOf(ans, rows) {
  const r = rowOf(rows, ans && ans.key); if (!r) return null;
  const vals = {}; vals[r.keys[0]] = ans.value;
  return { key: r.key, name: r.name, unit: r.unit, vals: vals, value: fmtN(ans.value), caliber: ans.caliberOk === false ? '口径待运维核对' : (CALIBER[r.key] || r.sub), audience: ans.audience, audienceText: WHO[ans.audience] || '' };
}
module.exports = { question: question, apply: apply, draftOf: draftOf, CALIBER: CALIBER, WHO: WHO, fmtN: fmtN };
