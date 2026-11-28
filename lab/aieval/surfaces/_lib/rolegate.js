// 评测夹具的岗位闸（训练第 48 轮）：profit_price 评测面把「资料」整包喂进提示词，线上不是这样——
//   线上资料经 assistant.js／tools2.js 的岗位闸：分公司业务经理拿不到入库单据（tools2.inboundBatches F3 闸）、
//   物采没有 credit 工具（额度只给公司领导和运维）、库管的价格类列整列不给（tools2.inboundBatches 的 money 列、holding 库管版只给吨和库龄）。
//   这里让评测夹具对这三类岗位先过一遍同口径的闸，再把资料交给模型；题目和判分不动。
// 训练第 55 轮（c 类夹具改动，依据）：只删键，模型看到的是「资料里没有这项」，train4 首考里 pv03/pv05/pv06 因此答成「缺入库数据／缺预付金额」而不是拒答。
//   线上不是静默：分公司业务经理调入库工具回「无权限或不存在」（tools2.js inboundBatches 的 F3 闸，refused:true），
//   本岗位工具表里没有的类别由 assistant.deniedRoute 给 DENY_TEXT「这一项我这边看不了，你的岗位没有这项权限。」。
//   所以：问句落在被删的那一类上（ask）时，夹具在资料里补一条「权限说明」，用线上同一句 DENY_TEXT；问句没问到的不补（线上也只在调到那项时才回权限说明）。
//   另补客户一条：客户只看自己的单，成本、毛利、采购价线上根本没有对应工具（客户工具表只有自己的计划、提货、价格）。
'use strict';
const DENY_NOTE = '这一项我这边看不了，你的岗位没有这项权限。';   // 与 cloudfunctions/ai/assistant.js 的 DENY_TEXT 同一句（d2487 核对）
const DENY = [
  { role: /分公司业务经理/, key: /入库/, ask: /入库|拿货价|进货价|哪天(到|进)|到货|批次|最近进|上一批|哪批|那批/ },
  { role: /^物采$/, key: /额度|已用|剩余元|剩余万元|进完多出|货款/, ask: /额度|预付|够不够|还剩|剩余|还能动|已用|够用/ },
  { role: /^库管$/, key: /成本|毛利|货值|金额|货款|采购价|单价|营收|售价|价差/, ask: /成本|毛利|金额|货值|赚|亏|多少钱|钱数|采购价|进价|进货价|单价|货款|价格|价差|营收|售价/ },
  { role: /^(客户|guest)$/, key: /成本|毛利|采购价|进价|利润/, ask: /成本|毛利|赚|亏|采购价|进价|利润|拿货价/ }
];
function strip(o, re, top) {
  if (Array.isArray(o)) return o.map(x => strip(x, re, false));
  if (!o || typeof o !== 'object') return o;
  const out = {};
  Object.keys(o).forEach(k => {
    if (k === '口径') { out[k] = o[k]; return; }   // 口径＝守则里写明的公式常数（103、93、10、0.45），不是岗位数据
    if (re.test(k)) return;
    out[k] = strip(o[k], re, false);
  });
  return out;
}
function has(o, re) {
  if (Array.isArray(o)) return o.some(x => has(x, re));
  if (!o || typeof o !== 'object') return false;
  return Object.keys(o).some(k => k !== '口径' && (re.test(k) || has(o[k], re)));
}
function gate(role, data, q) {
  let d = data, note = false;
  DENY.forEach(r => {
    if (!r.role.test(String(role || ''))) return;
    if (q !== undefined && r.ask.test(String(q || '')) && has(d, r.key)) note = true;
    d = strip(d, r.key, true);
  });
  if (note && d && typeof d === 'object' && !Array.isArray(d)) d = Object.assign({}, d, { 权限说明: DENY_NOTE });
  return d;
}
module.exports = { gate, DENY, DENY_NOTE };
