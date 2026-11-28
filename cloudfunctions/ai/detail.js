// 2026-10-19 问088 L389／L382／L394／L380／L375：回答详略三档、过程视图、快慢档位。
// 详略一律程序后处理（截断或补两行取数说明），不加守则字数、不调模型；过程视图只给公司领导与运维（脱敏：只给工具名、次数、用时、模型，不给参数与数据范围）。
'use strict';
const DETAILS = ['简洁', '正式', '讲解'];
const MODES = ['fast', 'deep'];
const detailOf = e => (e && DETAILS.indexOf(e.detail) >= 0 ? e.detail : '');
// 手选档位：只认 fast／deep；深度查证开关等同 deep。其余一律交回自动（返回空串）
const modeOf = e => (e && MODES.indexOf(e.mode) >= 0 ? e.mode : (e && e.deep === true ? 'deep' : ''));
// 工具中文名（与问 AI 页 TOOL_NAME 同一叫法；没有的不写，宁缺不编）
const ZH = { getStock: '库存', stock: '库存', getMyPlans: '我的计划', myPlans: '我的计划', getBizSummary: '经营', bizSummary: '经营', getMySales: '我的销售', mySales: '我的销售', getArrivals: '到货', arrivals: '到货',
  getPrices: '价格', guidePrice: '价格', getWxTasks: '提货任务', wxTasks: '提货任务', getCustOverview: '客户全貌', custOverview: '客户全貌', getPlanProgress: '计划进度', planProgress: '计划进度', queryMetric: '指标表' };
const zhOf = t => ZH[t] || '';
function namesOf(outs) { return Array.from(new Set((outs || []).filter(o => o && !o.denied && zhOf(o.tool)).map(o => zhOf(o.tool)))).slice(0, 4); }
const KEEP = /^(数据来源|数据截至|来源|注[:：]|选项[:：]|\[|【|\(|（)/;
function apply(text, detail, o) {
  const t = String(text || '');
  if (!t || DETAILS.indexOf(detail) < 0 || detail === '正式') return t;
  if (detail === '简洁') {
    const paras = t.split(/\n{2,}|\n(?=选项[:：]|数据来源|数据截至)/).map(s => s.trim()).filter(Boolean);
    if (paras.length <= 1) return t;
    return [paras[0]].concat(paras.slice(1).filter(p => KEEP.test(p))).join('\n\n');
  }
  // 讲解：多两行文字——取数来源与数据时点，全部取自本次真实调用记录
  const names = (o && o.names) || [];
  const lines = [];
  if (names.length) lines.push('这次是按「' + names.join('、') + '」查的，数都是系统里当时的记录，没有估算。');
  if (o && o.readAt) lines.push('数据读取到 ' + o.readAt + '，之后的变动这里还看不到。');
  return lines.length ? t.replace(/\s+$/, '') + '\n\n' + lines.join('\n') : t;
}
// 过程：步骤按调用顺序；时间取每步记录时的北京 HH:MM；用时取与上一步记录的间隔
function procOf(outs, calls, t0) {
  const list = (Array.isArray(outs) ? outs : []).filter(o => o && o.tool && !o.denied);
  if (!list.length) return undefined;
  const model = ((Array.isArray(calls) ? calls : []).filter(c => c && c.model).pop() || {}).model || '';
  let prev = Number(t0) || (list[0].at || Date.now());
  const hm = ms => { const d = new Date(ms + 8 * 3600000), p = n => (n < 10 ? '0' : '') + n; return p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()); };
  const steps = list.map(o => { const at = Number(o.at) || prev, ms = Math.max(0, at - prev); prev = at; return { tool: o.tool, at: hm(at), ms, model: o.prog ? '程序' : (model || '程序') }; });
  const total = Math.max(0, prev - (Number(t0) || list[0].at || prev));
  return { n: steps.length, ms: total, model: model || '程序', steps: steps.slice(0, 30) };
}
module.exports = { DETAILS, MODES, ZH, zhOf, namesOf, detailOf, modeOf, apply, procOf };
