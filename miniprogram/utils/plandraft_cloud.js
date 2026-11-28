// 2026-11-04 问560＋问561：提计划草稿存云端（跟账号走，服务端按人按账隔离，每人最多 5 份）。提计划页、客户需求表导入页共用这一份。
const api = require('./api.js');
const { submitFlow } = require('./submitFlow.js');

function p2(n) { return (n < 10 ? '0' : '') + n; }
function fmtAt(ms) { const d = new Date(Number(ms) || Date.now()); return p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
// 列表里一行：客户、车数、合计吨数（3 位）、保存于
function viewOf(d) {
  return { id: String(d.id), customer: String(d.customer || '') || '未填客户', cars: Number(d.cars || 0) || 1, tons: Number(d.tons || 0).toFixed(3), at: fmtAt(d.savedAt), savedAt: d.savedAt, kind: d.kind || 'plan', form: d.form };
}
// 当前表单的摘要（与服务端 plandrafts.summary 同口径）
function summaryOf(form) {
  const cars = Array.isArray(form && form.cars) ? form.cars : [];
  let t = 0;
  cars.forEach(function (c) { (Array.isArray(c && c.rows) ? c.rows : []).forEach(function (r) { t += Number(r && r.weight) || 0; }); });
  return { customer: String((form && form.customerName) || '') || '未填客户', cars: cars.length || Number(form && form.carCount) || 1, tons: t.toFixed(3) };
}
function hasContent(form) { return !!(form && Array.isArray(form.cars) && form.cars.length); }
function list() {
  return api.call('qPlanDrafts', {}).then(function (d) { return { max: (d && d.max) || 5, list: ((d && d.drafts) || []).map(viewOf) }; }).catch(function () { return null; });   // 读不到（旧后端、断网）回 null，页面保持原样
}
// opt：{ id（更新这份）, replaceOldest, keepId, savedAt（撤销删除时带回原时间）, kind }；返回 { full, oldest, count } 或 { id, list }
function save(form, opt) {
  const o = opt || {};
  const data = { form: form };
  if (o.id) data.id = o.id;
  if (o.replaceOldest) data.replaceOldest = true;
  if (o.keepId) data.keepId = o.keepId;
  if (o.savedAt) data.savedAt = o.savedAt;
  if (o.kind) data.kind = o.kind;
  return submitFlow('savePlanDraft', data).then(function (d) {
    if (d && d.full) return { full: true, max: d.max, count: d.count, oldest: viewOf(Object.assign({}, d.oldest, { form: null })) };
    return { id: d && d.id, max: d && d.max, list: ((d && d.drafts) || []).map(viewOf) };
  });
}
function del(id) { return submitFlow('delPlanDraft', { id: id }); }
module.exports = { fmtAt: fmtAt, viewOf: viewOf, summaryOf: summaryOf, hasContent: hasContent, list: list, save: save, del: del };
