// -*- coding: utf-8 -*-
// 问752 资金类问法清单（选工具层、缺工具层共用）。只列「问法 → 该落到的工具（任一个都算对）」，不为某句写特判；
// 同一能力的近义说法放在一起：额度／预付／资金池／打款批次／现金够不够，收款／到账／回款／欠款／付款，资金占用。
// gap 项＝系统里没有这个数（逐笔收款流水、客户预付余额与流水），不该落到取数工具，该由 capq 统一答「系统里没有」，不编数。
'use strict';
const CREDIT = ['getCredit'], CASH = ['getCredit', 'getCashEnough'], RECV = ['getReceivables'], HOLD = ['getHolding'];
const POS = [
  // 额度、预付、资金池、可用现金
  ['额度还剩多少', CREDIT], ['预付额度还有多少', CREDIT], ['预付还剩多少', CREDIT], ['预付余额多少', CREDIT], ['资金池还有多少', CREDIT], ['池子里还剩多少钱', CREDIT],
  ['账上还有多少钱能用', CREDIT], ['能用的钱还有多少', CREDIT], ['可用现金多少', CREDIT], ['现金还剩多少', CREDIT], ['手头还有多少钱', CREDIT], ['额度已用多少', CREDIT],
  ['预付的钱花了多少', CREDIT], ['预付款还有多少', CREDIT], ['周转资金还剩多少', CREDIT], ['本月资金使用情况', CREDIT], ['资金还够用多久', CASH], ['额度够不够进200吨', CASH],
  ['钱够不够进一批货', CASH], ['够不够付50万', CASH],
  // 打款批次（我们对建龙的预付）
  ['打款了多少', CREDIT], ['最近一次打款是哪天', CREDIT], ['第一批打款还剩多少', CREDIT], ['哪批预付用完了', CREDIT], ['给建龙预付了多少', CREDIT], ['资金流水给我看看', CREDIT],
  // 收款、到账、回款、欠款、付款
  ['谁还欠钱', RECV], ['哪些客户欠款', RECV], ['应收多少', RECV], ['未回款多少', RECV], ['回款情况怎么样', RECV], ['甲家商贸款到了没', RECV], ['收到多少款了', RECV], ['谁还没付钱', RECV], ['谁还没打款过来', RECV], ['客户付款了吗', RECV],   ['谁的款没到', RECV], ['有没有客户没付款', RECV],
  // 资金占用
  ['压了多少资金', HOLD], ['资金占用多少', HOLD], ['压款多少', HOLD], ['每天占用多少钱', HOLD]
];
// 不该乱开资金工具的普通问法（反向）：问了价格、库存、出库，不该把 getCredit／getReceivables 挤进展开名单
const NEG = ['今天库存还有多少', '螺纹25挂牌多少钱一吨', '昨天出了几车', '公司卖多少钱一吨合适', '到货了几车'];
const NEG_TOOLS = ['getCredit', 'getReceivables'];
// 系统里没有的数（缺工具层）
const GAP = [
  ['今天收了多少笔款', 'recvLog'], ['这个月回款多少', 'recvLog'], ['本月回款率', 'recvLog'], ['昨天到账几笔', 'recvLog'], ['这周逐笔收款流水', 'recvLog'], ['收款记录发我看看', 'recvLog'], ['甲家商贸哪天打的款', 'recvLog'], ['最近一笔回款是哪天', 'recvLog'], ['到账明细给我', 'recvLog'], ['今天收款多少', 'recvLog'], ['今天到账多少', 'recvLog'],
  ['客户预付余额', 'custPrepay'], ['甲家商贸预付了多少', 'custPrepay'], ['客户预付流水', 'custPrepay'], ['哪个客户预付最多', 'custPrepay'], ['客户存了多少预付款', 'custPrepay']
];
module.exports = { POS, NEG, NEG_TOOLS, GAP };
