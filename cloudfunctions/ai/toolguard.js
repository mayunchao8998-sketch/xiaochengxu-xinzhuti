// 2026-10-19 问088 工具层纯函数（不读库、不调模型）：
//   L153 命名空间别名（stock_／plan_／settle_／cust_）与 L110 参数名去歧义的别名——对外工具名、参数名这一版不换，模型写新名也认，评测据此判同
//   L122 数字防呆（单位固定：吨、万元、元，认不出的不让模型猜）　L151 缺参数追问不填默认值
//   L106／L154 列表类工具：format=brief|detail、limit、offset 统一分页，默认值写在参数说明里
'use strict';

// 命名空间名 → 原名（原名永远可用；只增不删）
const NS_ALIAS = {
  stock_get: 'getStock', stock_mill: 'getMillStock', stock_runout: 'getRunout', stock_holding: 'getHolding', stock_value: 'getStockValue',
  stock_batches: 'getInboundBatches', stock_arrivals: 'getArrivals', stock_outbound: 'getOutbound',
  plan_mine: 'getMyPlans', plan_progress: 'getPlanProgress', plan_draft: 'draftPlan', plan_approvals: 'getApprovals', plan_status: 'getDocStatus',
  settle_receivables: 'getReceivables', settle_unbilled: 'getUnbilled', settle_credit: 'getCredit', settle_cash: 'getCashEnough', settle_binder: 'getBinderStatus',
  stock_trend: 'getShipTrend', plan_funnel: 'getFunnel', plan_approvalstats: 'getApprovalStats', stock_reconex: 'getReconEx', price_sim: 'getPriceSim', price_lowsale: 'getLowSales', cust_change: 'getCustChange', stock_shift: 'getShipShift',
  cust_profile: 'getCustomer', cust_overview: 'getCustOverview', cust_sales: 'getSales', cust_mysales: 'getMySales'
};
const own = Object.prototype.hasOwnProperty;
const canonName = n => (typeof n === 'string' && own.call(NS_ALIAS, n)) ? NS_ALIAS[n] : n;
const nsNameOf = old => Object.keys(NS_ALIAS).filter(k => NS_ALIAS[k] === old)[0] || '';

// 参数别名：新名 → 本工具实际有的那个旧名（按顺序取第一个存在的）
const ARG_ALIAS = { customer_name: ['party', 'cust', 'customerName'], date_from: ['from', 'start'], date_to: ['to', 'end'], spec_name: ['spec'], weight_tons: ['tons', 'weight'] };
function canonArgs(args, props) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return args;
  props = props || {};
  let out = null;
  Object.keys(ARG_ALIAS).forEach(k => {
    if (!own.call(args, k) || props[k]) return;
    const to = ARG_ALIAS[k].filter(x => props[x])[0];
    if (!to) return;
    out = out || Object.assign({}, args);
    if (out[to] === undefined || out[to] === null || String(out[to]).trim() === '') out[to] = args[k];
    delete out[k];
  });
  return out || args;
}

// L122：数字参数——吨数固定吨、金额固定元（amountWan 为万元）；认不出的回 bad，不让模型猜
const NUM_PARAMS = { tons: 't', weight: 't', pieces: 'n', quote: 'y', freight: 'y', guide: 'y', concede: 'y', amountWan: 'w', days: 'n', limit: 'n', offset: 'n', weeks: 'n', topN: 'n', slowHours: 'n' };
function numOf(key, v) {
  const kind = NUM_PARAMS[key];
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? { v } : { bad: true };
  if (typeof v !== 'string') return { bad: true };
  let s = v.trim().replace(/[,，\s]/g, '');
  if (!s) return { bad: true };
  let div = 1;
  if (kind === 't') { if (/(公斤|千克|kg)$/i.test(s)) { div = 1000; s = s.replace(/(公斤|千克|kg)$/i, ''); } else s = s.replace(/(吨|t)$/i, ''); }   // 公斤→吨由程序除 1000
  else if (kind === 'w') s = s.replace(/(万元|万块|万)$/, '');   // 问088 L116：口语「万块」也由程序归一，不让模型换算
  else if (kind === 'y') s = s.replace(/(元\/吨|元每吨|块钱|块|元)$/, '');   // 问088 L116：口语「块」「块钱」同上
  if (!/^\d+(\.\d+)?$/.test(s)) return { bad: true };
  return { v: Number(s) / div };
}
// 返回 { args, bad:[键] }；只处理本工具参数表里声明为 number 的键
function checkNums(args, props) {
  const out = Object.assign({}, args), bad = [];
  Object.keys(props || {}).forEach(k => {
    if (!props[k] || props[k].type !== 'number' || !own.call(NUM_PARAMS, k)) return;
    if (out[k] === undefined || out[k] === null || out[k] === '') return;
    const r = numOf(k, out[k]);
    if (r.bad) bad.push(k); else out[k] = r.v;
  });
  return { args: out, bad };
}
const NUM_HINT = { tons: '吨数（单位固定吨）', weight: '吨数（单位固定吨）', quote: '报价（元/吨）', freight: '运费（元/吨）', guide: '指导价（元/吨）', concede: '让价（元/吨）', amountWan: '金额（万元）', days: '天数', pieces: '件数', limit: '每页行数', offset: '起始行', weeks: '周数', topN: '线索个数', slowHours: '超时小时数' };
function badNumText(bad) {
  return '「' + bad.map(k => NUM_HINT[k] || k).join('、') + '」不是有效数字，没法按它查，请说清楚具体数字。';
}

// L151：缺参数追问，不填默认值（不取第一个仓库、第一个规格）。除参数表 required 外，这几个工具缺了就没法算
const NEED = { getVehicleTrips: ['truck'], getSellOrHold: ['spec', 'tons', 'quote'], getLossJudge: ['spec', 'tons', 'quote'] };
const NEED_NAME = { truck: '车牌', spec: '规格', tons: '吨数', quote: '报价', days: '天数', amountWan: '金额', kind: '导出哪张表', start: '起始日期', end: '结束日期' };
function missingOf(name, args, def) {
  const need = ((def && def.parameters && def.parameters.required) || []).concat(NEED[name] || []);
  const has = k => args && args[k] !== undefined && args[k] !== null && String(args[k]).trim() !== '';
  return need.filter((k, i) => need.indexOf(k) === i && !has(k));
}
function askText(miss) {   // 问1029-07：这句会原样到用户眼前，只写缺什么和怎么补，不写给模型的指令
  const k = miss.map(x => NEED_NAME[x] || x);
  return '还差' + k.map(x => '「' + x + '」').join('、') + '，补上后我就能接着算。';
}
// 问1029-07（问877）：问题里已经带了「卖／压 30 天／压 60 天」各档盈亏数，要的只是在几档里比，不必再要吨数和报价——
//   工具侧按问题里给的数直接比，输出格式统一（首句给结论、带数、带单位）；没给齐两档以上就返回 null，照常走追问
const TIER_RE = /(现在卖|立即卖|马上卖|直接卖|卖出|压\s*(?:30|60|三十|六十)\s*天|压库?\s*(?:30|60|三十|六十)\s*天)[^\d\-−+]{0,6}([\-−+]?\s*\d[\d,，]*(?:\.\d+)?)\s*(万元|万|元)?/g;
function tiersGiven(q) {
  q = String(q || '');
  const out = [], seen = {};
  let m; TIER_RE.lastIndex = 0;
  while ((m = TIER_RE.exec(q))) {
    const lab = /卖/.test(m[1]) && !/压/.test(m[1]) ? '现在卖' : (/60|六十/.test(m[1]) ? '压 60 天' : '压 30 天');
    if (seen[lab]) continue; seen[lab] = 1;
    let v = parseFloat(String(m[2]).replace(/[−\s,，]/g, m => m === '−' ? '-' : '').replace(/^\+/, ''));
    if (m[2].indexOf('−') >= 0 || /^\s*-/.test(m[2])) v = -Math.abs(v); else if (isNaN(v)) continue;
    if (m[3] && /万/.test(m[3])) v = v * 10000;
    out.push({ lab, v });
  }
  if (out.length < 2 || !seen['现在卖']) return null;
  const best = out.reduce((a, b) => (b.v > a.v ? b : a));
  const fmt = v => (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' 元';
  const allLoss = out.every(x => x.v < 0);
  return { tiers: out, best, text: (best.lab === '现在卖' ? '建议现在卖' : '建议' + best.lab) + '：' + out.map(x => x.lab + ' ' + fmt(x.v)).join('，') + '；' + (allLoss ? '给出的几档都亏，' + best.lab + '亏得最少（' + fmt(best.v) + '）。' : best.lab + '盈亏最好（' + fmt(best.v) + '）。') };
}

// L106／L154：列表类工具统一 format／limit／offset。brief 默认只给前 BRIEF 行，detail 默认一页 DETAIL 行；用 offset 取下一页
const BRIEF = 30, DETAIL = 100;
function pageOf(table, args) {
  const rows = Array.isArray(table) ? table : [];
  const detail = args && args.format === 'detail';
  const lim = detail ? DETAIL : BRIEF;   // 3b-a：limit／offset 不再收，传了照忽略
  const off = 0;
  if (rows.length <= lim && off === 0) return { rows, page: null };
  const part = rows.slice(off, off + lim), next = off + part.length;
  return { rows: part, page: { total: rows.length, offset: off, shown: part.length, next: next < rows.length ? next : null, format: detail ? 'detail' : 'brief' } };
}
function pageNote(page) {
  if (!page) return '';
  return '（共 ' + page.total + ' 行，本次给第 ' + (page.offset + 1) + '～' + (page.offset + page.shown) + ' 行' + (page.next !== null ? '；要更多行加 format=detail，或缩小日期、规格、客户范围再查' : '') + '）';
}

// L125：「刚才没调工具就答了，这一问必须先查」的强制重问，只用于明确要数的问题（问本公司的数、或带数量口吻）；
//   讲概念、问做法（怎么算、怎么填、是什么意思）、闲聊的不强制（不白花一次模型调用），模型直接答的话照旧过核数
const OURS = /库存|在库|结存|我的|我们|名下|本周|本月|今天|今日|昨天|计划|提货|出库|入库|客户|应收|回款|开票|发票|额度|预付|毛利|利润|成本|到货|台账|流水|单号|这单|那单|挂牌|报价|售价|进价|采购价|指导价|批次|价差|走势|发了|发货|发车|拉了|拉走|车号|车牌|趟|分公司|业务/;
const QTY = /多少|几吨|几车|几单|几天|几笔|几个|多少钱|多少吨|多少万|是多少|有没有|还剩|还有|撑|合计|总共|一共|平均|明细|列出|哪些|哪几|看看|查一?下|查查|报一?下|占比|涨了|跌了/;
const CONCEPT = /^(什么是|啥是|怎么|如何|为什么|为啥|能不能|可以不可以|是什么意思)|是什么意思|怎么算的?[吗？?]?$|口径是|怎么理解|怎么操作|怎么填/;
const mustLookup = q => { q = String(q || ''); return (OURS.test(q) || QTY.test(q)) && !CONCEPT.test(q.trim()); };

// 问1000-6：模型第一次调一个「说明还没展开」的工具（程序补展开后照常执行）时，执行前先按说明里的参数表核形状——
//   类型不对（字符串参数给了对象／数组、布尔给了字符串）、取值不在 enum 里，都算「参数不符合说明」：不执行、不进 outs，只回模型一句话让它按说明重调。
//   不认的键、数字参数交给原有白名单和 checkNums 处理，这里不重复。返回 [{k, why}]
function checkShape(args, props) {
  const bad = [];
  Object.keys(props || {}).forEach(k => {
    const d = props[k], v = args && args[k];
    if (!d || v === undefined || v === null || v === '') return;
    if (Array.isArray(d.enum) && d.enum.indexOf(v) < 0) { bad.push({ k, why: '取值只能是 ' + d.enum.join('／') }); return; }
    if (d.type === 'string' && typeof v === 'object') bad.push({ k, why: '应为文字' });
    else if (d.type === 'boolean' && typeof v !== 'boolean') bad.push({ k, why: '应为 true／false' });
    else if (d.type === 'array' && !Array.isArray(v)) bad.push({ k, why: '应为数组' });
    else if (d.type === 'number' && typeof v === 'object') bad.push({ k, why: '应为数字' });
  });
  return bad;
}
module.exports = { mustLookup, NS_ALIAS, ARG_ALIAS, canonName, nsNameOf, canonArgs, NUM_PARAMS, numOf, checkNums, checkShape, badNumText, NEED, missingOf, askText, tiersGiven, BRIEF, DETAIL, pageOf, pageNote };
