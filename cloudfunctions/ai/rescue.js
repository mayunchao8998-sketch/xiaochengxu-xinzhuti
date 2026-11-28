// -*- coding: utf-8 -*-
// 问885（11-11 用户令「AI 这次不准有无法使用的情况」）：模型任何一步超时、报错、乱回，都不准再出「AI 这会儿连不上」。
// 线上证据：选工具窗口放到 20 秒后 06:10 仍超时（20.7 秒）；失败的问句若不命中问法路由（assistant.ROUTES）、又没有已取到的数，原流程就走到 AIDOWN。
// 本模块只做「程序按选工具词表接着选工具」：用问句归类（route.js cats）＋本岗位工具表，挑出无必填参数的读数工具，由 index.js 并行取数、用工具自己的话作答。
//   数全来自工具（工具侧统一输出，问197「数对说错→工具侧统一输出格式」），不编数、不为哪道题写特判；取不到才说缺什么并给候选（问628）。
//   取数仍走 runTool：工具白名单、岗位权限、隔离闸一律不绕过。本模块是纯函数，不读库、不调模型。
'use strict';

const ROUTE = require('./route.js');

// 类别 → 候选读数工具（有序；子规则先到先得）。只放「无必填参数」的工具；要名字、规格、单号、金额的不在内（缺参数交候选提示）
const BY_CAT = {
  '价格': [{ re: /进价|采购价|入库价/, tool: 'getPurchasePrice' }, { re: /涨|跌|走势|趋势|历史/, tool: 'getPriceHistory' }, { re: /.*/, tool: 'getPrices' }],
  '库存': [{ re: /到货|进货|进了|到了|入库/, tool: 'getArrivals' }, { re: /出库|发货|发了|发走|拉走|直发/, tool: 'getOutbound' }, { re: /批次/, tool: 'getInboundBatches' }, { re: /货值|压了多少钱/, tool: 'getStockValue' }, { re: /撑|够卖|够用/, tool: 'getRunout' }, { re: /库龄|压货|压库/, tool: 'getHolding' }, { re: /建龙|厂库/, tool: 'getMillStock' }, { re: /库里|在库|库存|多少货|还有多少|剩多少|存货|现货/, tool: 'getStock' }],
  '盈利': [{ re: /现金|够不够/, tool: 'getCashEnough' }, { re: /额度|预付/, tool: 'getCredit' }, { re: /毛利|利润|赚|亏/, tool: 'getBizSummary' }, { re: /.*/, tool: 'getBizSummary' }],
  '计划': [{ re: /审批|批准|待办|待确认/, tool: 'getApprovals' }, { re: /装订/, tool: 'getBinderStatus' }, { re: /.*/, tool: 'getMyPlans' }],
  '客户': [{ re: /欠款|应收|回款|收款|付款|到账/, tool: 'getReceivables' }, { re: /开票|未开/, tool: 'getUnbilled' }, { re: /.*/, tool: 'getSales' }],
  '运费': [],
  '行情': [{ re: /.*/, tool: 'getMarketRef' }]
};
const MAX_TOOLS = 2;   // 一问最多并行取两样，宁少勿滥：多取不会更准，只会让成稿变长

// 内部提示句不外露（问877）：工具给模型的「先问用户补全再查／不要替用户填默认值」这类话是写给模型的，不能原样递给用户
const INTERNAL = /先问用户|问用户补全|不要替用户|不要.{0,6}(猜|默认值)|请重新调用|本轮没展开|再调用一次/;

// 兜底能带的参数（照工具定义）：带不了的参数，问句里又点了，就不取
const TOOL_ARGS = { getOutbound: { from: 1, party: 1, spec: 1 }, getSales: { from: 1, party: 1, spec: 1 }, getReceivables: { party: 1 }, getUnbilled: { party: 1 },
  getBizSummary: { start: 1 }, getMyProfit: { start: 1 }, getArrivals: { date: 1 }, getPrices: { date: 1, spec: 1 }, getMillStock: { spec: 1 } };
// 问句里的具体日子：今天＝工具默认，不算；昨天／前天／YYYY-MM-DD／M月D日＝算出具体日子；其余带日期口气但算不出的＝none（不取）
function dateRef(q, today) {
  const s = String(q == null ? '' : q);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(today || ''))) return null;
  const add = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  let m;
  if ((m = s.match(/(\d{4})[-\/.年](\d{1,2})[-\/.月](\d{1,2})/))) return { day: m[1] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[3]).padStart(2, '0') };
  if ((m = s.match(/(\d{1,2})月(\d{1,2})[日号]/))) return { day: today.slice(0, 4) + '-' + String(m[1]).padStart(2, '0') + '-' + String(m[2]).padStart(2, '0') };
  if (/大前天/.test(s)) return { day: add(today, -3) };
  if (/前天/.test(s)) return { day: add(today, -2) };
  if (/昨天|昨日/.test(s)) return { day: add(today, -1) };
  if (/明天|后天|上上周|去年|前年|上季度|第[一二三四1-4]季度|前几天|那天|当天|那几天/.test(s)) return { none: true };
  return null;
}

// 返回 { cats, picks:[{tool,args}], asks:[候选工具名] }
// o：{ allowed 本岗位工具名单, today, rangeOf（assistant.rangeOf）, specOf }
function plan(q, o) {
  o = o || {};
  const s = String(q == null ? '' : q);
  const allowed = Array.isArray(o.allowed) ? o.allowed : [];
  const cats = ROUTE.cats(s).filter(c => c !== '闲聊');
  const picks = [];
  const rg = typeof o.rangeOf === 'function' && o.today ? o.rangeOf(s, o.today) : null;
  const sp = typeof o.specOf === 'function' ? o.specOf(s) : '';
  const party = typeof o.partyOf === 'function' ? o.partyOf(s) : '';
  const dref = dateRef(s, o.today);
  let scoped = false;
  // 归类没命中（词表之外的说法）：按各类的具体用词再扫一遍（不含兜底行），仍是同一份词表、不为哪句写特判
  const scan = cats.length ? cats : Object.keys(BY_CAT);
  for (const c of scan) {
    const row = (BY_CAT[c] || []).find(x => (cats.length || String(x.re) !== String(/.*/)) && x.re.test(s) && allowed.indexOf(x.tool) >= 0);
    if (!row || picks.some(p => p.tool === row.tool)) continue;
    // 问1000-4（越权／编数硬拦）：问句点了客户或具体日子，就必须带进取数；工具带不了的，宁可不取、改说缺什么，不拿全公司或默认日期的数顶替
    const args = {};
    const CAP = TOOL_ARGS[row.tool] || {};
    if (party) { if (!CAP.party) { scoped = true; continue; } args.party = party; }
    if (dref) {
      if (dref.none) { scoped = true; continue; }
      if (dref.day) {
        if (CAP.from) { args.from = dref.day; args.to = dref.day; }
        else if (CAP.start) { args.start = dref.day; args.end = dref.day; }
        else if (CAP.date) args.date = dref.day;
        else { scoped = true; continue; }
      }
    } else if (rg) {
      if (CAP.from) { args.from = rg[0]; args.to = rg[1]; }
      else if (CAP.start) { args.start = rg[0]; args.end = rg[1]; }
      else if (row.tool === 'getArrivals' || row.tool === 'getPrices') { /* 只有单日参数：区间说法不拿单日顶替 */ scoped = true; continue; }
    }
    if (sp && (CAP.spec)) args.spec = sp;
    picks.push({ tool: row.tool, args });
    if (picks.length >= MAX_TOOLS) break;
  }
  return { cats, picks, scoped: scoped && !picks.length };
}

// 乱回判定：数据类问句、回的话里汉字不足 4 个、没有数字、且夹着 3 个以上乱符号（如「＠＃￥％……嗯嗯」）。只在模型自己答（没取数）时用；拒答、问候不在此列（cats 不含闲聊、汉字够数）
function garbage(q, text) {
  const t = String(text == null ? '' : text);
  if (/\d/.test(t)) return false;
  if ((t.match(/[\u4e00-\u9fa5]/g) || []).length >= 4) return false;
  // 11-12 审查裁定：markdown 标记（* # _ ` ~ > |）是排版不是乱码，「**好的**」不算
  // 乱码特征：夹着 3 个以上既非汉字、字母数字、也非常见标点的符号（「好的。」这类短而正常的话不算）
  if ((t.match(/[^\u4e00-\u9fa5A-Za-z0-9\s。，、！？：；（）「」“”‘’.,!?:;()\-*#_`~>|]/g) || []).length < 3) return false;
  return dataish(q);
}
// 是数据类问句：问句归类有非闲聊类，或命中任一类的具体用词
function dataish(q) {
  const s = String(q == null ? '' : q);
  if (ROUTE.cats(s).some(c => c !== '闲聊')) return true;
  return Object.keys(BY_CAT).some(c => BY_CAT[c].some(x => String(x.re) !== String(/.*/) && x.re.test(s)));
}

// 取不到数时的话：说缺什么（问628），给本岗位真能问的候选；候选取自本岗位工具表的目录（toolsel.CATALOG），不是写死的某几句
const LABEL = { getStock: '现在库存多少', getPrices: '今天的价格', getArrivals: '最近到货', getOutbound: '最近出库', getMyPlans: '我的计划', getApprovals: '待我审批的', getBizSummary: '本月经营情况', getReceivables: '客户欠款' };
function askText(q, allowed) {
  const names = Object.keys(LABEL).filter(n => (allowed || []).indexOf(n) >= 0).slice(0, 4);
  const lines = names.map(n => '「' + LABEL[n] + '」');
  return '这一问我没取到数，也没听出具体要查哪一项。' + (lines.length ? '可以直接问：' + lines.join('、') + '。' : '请说一下想查哪一项（价格、库存、到货、出库、计划、审批）。');
}

module.exports = { plan, askText, garbage, dataish, BY_CAT, MAX_TOOLS, INTERNAL };
