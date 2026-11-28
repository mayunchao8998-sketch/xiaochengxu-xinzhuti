// -*- coding: utf-8 -*-
// 问1091-12：续问折成完整问句后带了时间词（「我的计划到哪了，明天」），但程序兜底取数用的工具本身没有任何日期／时段参数——
// 兜底原样贴出工具的整体结果，用户看到的像是答了「明天」，其实是答非所问。通则：带时间词、而取数工具没有时间类参数时，兜底答复开头明说这点，不装作按时段取过。
// 纯程序，不进模型；开头不含数字，不碰核数。
'use strict';
const { T } = require('./carry219.js');
const TIME_RE = new RegExp(T);
const PARAM_RE = /^(?:from|to|start|end)$|date|day|month|week|period|range|since|until|when|time|年|月|日|周/i;   // from／to／start／end 只认整个键名（stock 里的 to 不算）
// 工具有没有能接时间的参数
function takesTime(tool, toolsAll) {
  const t = (toolsAll || []).find(x => x && x.name === tool);
  if (!t) return true;   // 查不到定义就不下结论
  const props = (t.parameters && t.parameters.properties) || {};
  return Object.keys(props).some(k => PARAM_RE.test(k));
}
// 返回要加在兜底答复前的一句；不需要加返回 ''
function lead(q, tools, toolsAll) {
  const m = String(q || '').match(TIME_RE);
  if (!m) return '';
  const list = [].concat(tools || []);
  if (!list.length || list.some(t => takesTime(t, toolsAll))) return '';
  const w = /\d/.test(m[0]) ? '你问的那个时段' : '「' + m[0] + '」';
  return '这一项没法单独按' + w + '取，下面是现有的整体情况：\n';
}
module.exports = { lead, takesTime };
