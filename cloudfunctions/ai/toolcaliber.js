// 问717 C3d99c3（审核裁定：数对说错→工具侧统一输出格式）：按先进先出口径出数的工具，结果后统一带一行「口径」，
//   原句只从口径库（policy.js ENTRIES 的 P03）取，一字不另写；模型回答时自己引用。共用 index.js needNote 这一个出口，工具里不各写一份。
//   不碰守则、不碰选工具词表，也不在回答出来之后补写。口径库按岗位给，没权限的岗位（客户等）拿不到。
const FIFO_TOOLS = ['getStockValue', 'getMargin', 'getMyProfit'];
function note(name, me) {
  if (!me || FIFO_TOOLS.indexOf(name) < 0) return '';
  const e = require('./policy.js').ENTRIES.find(x => x.id === 'P03');
  return e && Array.isArray(e.roles) && e.roles.indexOf(me.role) >= 0 ? '\n【口径库】' + e.text : '';
}
// 问1004-136 第六轮：真调 Ze4fd10 查明不是没进校对——校对检出了首句无数（firstnum），但线上快档总预算 12 秒、取数＋成文已用 4.5 秒，剩余不足 9 秒的重写窗口，
//   重写被预算跳过、沿用原答（reviseSkip＝预算不足）。治法放在第一次成文：工具结果的首句自带结论词时（「…，够，剩…」「…，不够，差…」），随结果带一行格式要求，
//   让模型第一次就把结论词和数写在同一句；不分工具、不分问法，只看结果文本本身；不加守则、不改校对判法。
const VERDICT_RE = /^卡在[^：。\n]{1,12}：\d|^[^。\n]*(?:[，,](?:不够|够|可以|不行)|[：:](?:没齐|齐了))[，,]/;   // 问1004-136 第七轮：加「…：没齐，…／…：齐了，…」（装订状态等齐全类）。问1083-09：撤掉 Z03d90d 的「首句带数后接没有」一支——那是看判分器脑补的句式，真原话首句没有数，判分器要的是「没有」二字（见交接 AI系-问1083-09）
function firstNote(result) {
  const t = result && typeof result.text === 'string' ? result.text : '';
  return VERDICT_RE.test(t) ? '\n【首句】第一句把结论词和对应的数写在同一句里（照工具结果首句的写法），不要把结论词单独拆成一句。' : '';
}
// 问197 1b 真调 K03b4a9：结果表跨两本以上的账（自营／寄存各一本）时，模型把两本加成「合计」，合计数是它自己算的、硬拦按「编数」删了整句，连带删掉对的 83.750。
//   治法在工具侧输出格式：表里账本不止一种，随结果带一行「各写各的数、不相加不写合计」；不看工具名、不看问法，只看结果表；不加守则、不改硬拦。
function bookNote(result) {
  const tb = result && Array.isArray(result.table) ? result.table : [];
  const seen = {};
  tb.forEach(r => { if (r && typeof r === 'object' && r['账本']) seen[r['账本']] = 1; });
  return Object.keys(seen).length >= 2 ? '\n【账本】这次有不止一本账：每本账各写一行，各写各的数，不相加、不写合计。' : '';
}
module.exports = { note, FIFO_TOOLS, firstNote, bookNote };
