'use strict';
// 2026-10-25 问088补 L279：低风险动作静默记录，只有高风险才确认（纯函数）
// 低风险：设置提醒、提交草稿前的存草稿等小动作，回答下留一条「已记录」可撤销；
// 高风险（下发提货计划、导出、发通知、提交审批）照旧要确认，一条不减
const LOW = { remind: '设置提醒', remindSet: '设置提醒', note: '记一笔' };
const isLow = kind => Object.prototype.hasOwnProperty.call(LOW, String(kind || ''));
const label = kind => (isLow(kind) ? LOW[kind] : '');
const DAYS = ['日', '一', '二', '三', '四', '五', '六'];
// remindSet { days:[0-6], time:'09:00', what } → '周二 09:00'
function when(r) {
  if (!r) return '';
  const ds = (Array.isArray(r.days) ? r.days : []).filter(d => d >= 0 && d <= 6);
  const dd = !ds.length ? '每天' : (ds.length === 7 ? '每天' : '周' + ds.map(d => DAYS[d]).join('、'));
  return dd + (r.time ? ' ' + r.time : '');
}
function record(kind, r) { return isLow(kind) ? { k: label(kind), v: when(r) } : null; }
module.exports = { LOW, isLow, label, when, record };
