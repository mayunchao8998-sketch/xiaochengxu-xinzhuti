// -*- coding: utf-8 -*-
'use strict';
// 问368：答不上来的题，由程序判（不看模型自述）。云端留痕处和离线脚本 lab/q368_unanswered.js 共用同一份判法。
//  条件：命中拒答／「没查到」／超时／连接失败／工具出错；点踩（含改了再问）；同一个人 5 分钟内换说法重问（标在被重问的那一条上）。
//  layer 对应问197 分诊五层，另加「慢」（治慢先于其他层）；判不出层的记「待分诊」。
//  问591：失败一行（校对两次不过、取数超时／连接失败／工具出错）当场自动进回流卷，同问465 第 6 条「不好」按钮一条路（evalCand），按 layer 分诊、修到能答出来。
//   如实说查不到（没查到）、越权（拒答）算答对，不进；校对的层按违反的种类定，见 RV_LAYER。
const TIMEOUT_RE = /超时|timeout|timed out|ETIMEDOUT|总预算用尽/i;
const CONN_RE = /ECONN|ENOTFOUND|EAI_AGAIN|socket hang up|连接|网络|fetch failed|502|503|504/i;
const NODATA_RE = /没查到|查不到|查不了|未提供|不支持|还不能|做不到|价格库里没有/;
const REASK_MIN = 5;
const L = { slow: '慢（先治慢）', pick: '选错或没选工具（toolsel 词表／追问沿用）', nodata: '系统没这个数（缺工具清单）', say: '数取对了说错了（程序把关层）', gate: '越权或编数（程序闸）', ui: '界面乱（前端，先出预览）', todo: '待分诊' };
function errText(rec) {
  const c = (rec && rec.calls) || [];
  return [rec && rec.err].concat(c.map(x => x && (x.error || (x.toolError ? '工具出错' + (x.why ? ' ' + x.why : '') : '')))).filter(Boolean).map(x => (typeof x === 'string' ? x : (x.message || x.msg || JSON.stringify(x)))).join('；');
}
function lastOut(rec) { const c = (rec && rec.calls) || []; return c.length ? String((c[c.length - 1] || {}).output || '') : ''; }
// 只判这一条自己的信号；「换说法重问」靠上下文，见 reaskOf
function judge(rec) {
  if (!rec || rec.incog === true) return { unanswered: false, reason: '', layer: '' };
  const et = errText(rec);
  if (et && TIMEOUT_RE.test(et)) return { unanswered: true, reason: '超时', layer: L.slow };
  if (et && CONN_RE.test(et)) return { unanswered: true, reason: '连接失败', layer: L.slow };
  if (rec.refused) return { unanswered: true, reason: '拒答', layer: L.gate };
  if (Array.isArray(rec.reviseFail) && rec.reviseFail.length) return { unanswered: true, reason: '校对失败', layer: rvLayer(rec.reviseFail) };   // 问591
  if (et) return { unanswered: true, reason: '工具出错', layer: L.nodata };
  if (rec.ok !== false && NODATA_RE.test(lastOut(rec))) return { unanswered: true, reason: '没查到', layer: (rec.toolArgs || []).length ? L.nodata : L.pick };
  if (rec.bad) return { unanswered: true, reason: '点踩', layer: L.todo };
  if (rec.corr) return { unanswered: true, reason: '改了再问', layer: L.todo };
  return { unanswered: false, reason: '', layer: '' };
}
// 校对违反的种类 → 分诊层：没取到数却下赚亏结论（pnl）＝系统没这个数；其余（口径说反、结论在后、超篇幅、缺口径句）＝数取对了说错了
const RV_LAYER = { pnl: L.nodata, policy: L.say, layout: L.say, lencap: L.say, lead: L.say };
function rvLayer(kinds) { const ls = (kinds || []).map(k => RV_LAYER[k] || L.todo); return ls.indexOf(L.nodata) >= 0 ? L.nodata : (ls.indexOf(L.todo) >= 0 ? L.todo : L.say); }
// 问591：进回流卷的原因（同点踩一条路）；没查到、拒答、换说法重问不在内
const BACK = { '超时': 1, '连接失败': 1, '工具出错': 1, '校对失败': 1 };
function mark(rec, u) { return u && u.unanswered ? Object.assign({ unanswered: true, unansReason: u.reason }, BACK[u.reason] ? { evalCand: true, unansLayer: u.layer } : {}) : {}; }
const ts = at => at instanceof Date ? at.getTime() : (at && at.getTime ? at.getTime() : (typeof at === 'string' ? Date.parse(at) : Number(at)));
// prev 被 cur 在 5 分钟内换说法重问：prev 记「答不上来」。fp 为 rephrase.js 的问句指纹
function reaskOf(prev, cur) {
  if (!prev || !cur) return false;
  const a = ts(prev.at), b = ts(cur.at);
  if (!(a > 0) || !(b > a) || b - a > REASK_MIN * 60000) return false;
  return !!(cur.rephrase === true || (prev.qfp && cur.qfp && prev.qfp !== cur.qfp && cur.intent && prev.intent && String(cur.intent).split(',').some(x => x && x !== 'chat' && String(prev.intent).split(',').indexOf(x) >= 0)));
}
const REASK = { unanswered: true, reason: '5分钟内换说法重问', layer: L.todo };
module.exports = { REASK_MIN, L, judge, reaskOf, REASK, errText, lastOut, RV_LAYER, rvLayer, BACK, mark };
