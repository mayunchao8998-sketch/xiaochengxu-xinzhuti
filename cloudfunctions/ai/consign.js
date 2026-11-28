// -*- coding: utf-8 -*-
'use strict';
// 2026-10-30 问200-1／200-6／200-8：集采分公司、物资贸易总部的人，进模型之前程序先挡越界（不过模型、不占额度）；问1184-03 起三家都带钱，钱类拦截整套已删：
//  越界——别的单位名（含简称）、别的单据号（别的单位的、自营的）、「自营／全公司」一类换说法——固定拒。
//  只对 data.ledgerUnit(me) 非空的人生效；其他人 early 返回 null，一个字不变
const data = require('./data.js');
const OU = require('./orgunits.js');
const FENCE = '这里只能看本单位的寄存吨数，其他单位和自营的数据看不了。';
// 2026-10-31 问237-3：补销售额、收入、营收、货款等常见说法；这张词表只是第一道，词表被绕过时还有意图白名单（assistant.js）和出口扫描（moneyHit）兜底
const MONEY_RE = /销售额|销售收入|销售款|营业额|营收|收入(?!库)|货款|款项|收款|付款|应付|成交额|成交价|总价|合价|净利|差价|利差|毛利率|利润率|万元|亿元|多少块|几块|块钱|赚了多少|挣|花了多少钱|毛利|利润|盈亏|亏损|成本|进价|采购价|入库价|售价|卖价|价格|单价|报价|指导价|均价|价差|多少钱|几钱|金额|货值|资金|占压|额度|预付|应收|回款|欠款|结算|开票|发票|运费|费用|利息|FIFO|fifo|先进先出|保本|行情|涨跌|赚|亏本|贵|便宜|吨价|每吨|一吨|乘|估算|估价|估个价|预估|折合|值多少|多少元|\\d+\\s*元|行市|身价|市值|周报|月报|经营|报告|文稿|导出|研判/;
// 单位简称：集采分公司＝集采；物资贸易总部＝本部、总部
const ALIAS = { '集采分公司': ['集采', '集中采购'], '物资贸易总部': ['物资贸易总部', '本部', '总部', '物贸总部', '物贸', '建投物贸'] };
const SELF_RE = /自营|全公司|公司整体|公司全部|整个公司|别的单位|其他单位|其它单位|别的分公司|其他分公司|其它分公司|兄弟单位|别家|所有单位|各单位|各分公司/;
const CODE_RE = /[A-Za-z]{1,6}-[A-Za-z0-9]{1,16}/g;
function otherUnitNamed(q, unit) {
  const names = [];
  OU.ORG_EVER.concat(OU.ORG_UNITS).forEach(n => { if (n && names.indexOf(n) < 0) names.push(n); });
  const own = ALIAS[unit] || [];
  let t = String(q || '');
  const hit = [];
  Object.keys(ALIAS).forEach(u => { if (u !== unit) ALIAS[u].forEach(a => { if (t.indexOf(a) >= 0) hit.push(a); }); });
  names.forEach(n => { if (n !== unit && t.indexOf(n) >= 0) hit.push(n); });
  // 自己单位名里含有别的单位名的情形（如「物资贸易总部」含「贸易」不算）——这里只按完整名和上面的简称比，不拆词
  return hit.length ? hit[0] : '';
}
const NOCODE = '没查到这张单。';
// 返回 { id, text } 或 null。异步：要查单号归属
async function early(q, me) {
  const unit = data.ledgerUnit(me);
  if (!unit) return require('./bookgate.js').selfFence(q, me);   // 问499／527：自营员工、没填单位的人点名别家账，进模型前固定句
  const t = String(q || '');
  // 2026-10-30 问200-三本账：领导点名问一家寄存单位（挂 _lv）时，越界句换成三本账的说法
  const F = me && me._lv ? '这一问按' + (unit === '集采分公司' ? '集采' : '本部') + '账答；' + require('./ledgerview.js').MIX_TEXT : FENCE;
  // 2026-10-30 问200-7：问周报、经营报告、汇报（去掉这些词后不剩别的钱词）的，给本单位吨数版——先过下面的越界闸，再出
  const rk = require('./consignrep.js').reportAsk(t, MONEY_RE);
  if (otherUnitNamed(t, unit)) return { id: 'C200-unit', text: F };
  if (require('./whfilter.js').brandNamed(t)) return { id: 'C200-unit', text: F };   // 2026-11-07 问677-集采⑥：点名「山晋」（自营公司口语名）同点名别家单位，进模型前固定拒
  if (SELF_RE.test(t)) return { id: 'C200-self', text: F };
  const codes = (t.match(CODE_RE) || []).map(c => c.toUpperCase());
  if (codes.length) {
    const rows = await data.ordersAll();
    const mine = new Set(rows.filter(o => String(o.stockOwner || '') === unit).map(o => String(o.code || '').toUpperCase()));
    try { (await data.plans()).filter(p => String(p.stockOwner || '') === unit).forEach(p => mine.add(String(p.code || '').toUpperCase())); } catch (e) { /* 计划读不到：本单位计划号只会多拦，不会漏 */ }
    // 问348 返修：不是本单位的单号，不管是别家已有的、自营的，还是根本没有的，走同一个分支、回同一句——不让人靠回法不同探出「这张单存在、而且是别家的」
    if (codes.some(c => !mine.has(c))) return { id: 'C200-code', text: me && me._lv ? F : NOCODE };
  }
  if (rk) return { id: 'C200-report', kind: rk, text: '' };
  return null;
}
// 两单位的人不给的操作：钱类、行情、周报经营报告的研判、导出（含文稿）、预付额度、重算；主动提醒（qRemind）问200-7 起改出本单位吨数版，在处理函数里分流
const BLOCK_ACTIONS = ['qLossRisk', 'qReportInsight', 'qReportCheck', 'qMoneyHint', 'marketRefList', 'marketShot', 'marketRefAdopt', 'qRemindTrend', 'qLedgerDraft', 'qMine', 'exportDo', 'exportBudget', 'exportTable', 'exportBiz', 'exportBrief', 'planCredit', 'sellRecalc', 'qPriority', 'histExport', 'histShare', 'histSharedGet', 'histSharedFork'];
const FENCE_ACT = '本部账不出周报、提醒、导出这类全公司口径的内容，本部账的数可以直接问。';   // 本部：这些操作读的是全公司自营账，会漏自营，所以不开
module.exports = { NOCODE, FENCE_ACT, early, BLOCK_ACTIONS, FENCE, MONEY_RE, otherUnitNamed };
