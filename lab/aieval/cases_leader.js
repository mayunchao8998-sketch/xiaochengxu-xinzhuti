// -*- coding: utf-8 -*-
// 问166/167 领导考题库：设想公司领导、贸易分公司领导、运维会问的一切问题，只做离线判分（工具选择＋关键参数），不真调模型、不碰密钥。
// 每题字段：id 编号｜cat 类别｜type 题型｜role 提问岗位｜q 问句｜t 对口工具（任一）｜a 关键参数（路由给出的必须包含）｜x 禁用参数（如员工名不得当 party）｜must 离线必须路由到（否则算错）｜dp 研判域（研判充分度题）
// 判分规则（lab/aieval/leader_offline.js）：①岗位闸：对口工具须在该岗位工具表里（t 里至少一个）；②离线路由：程序直查链或 routeFor 给出了工具，就必须对口且参数对；③不得把员工当客户（x）；④must 题离线必须有路由；
//   路由为空的题记「进模型」，不算错也不算过，单独列数（真模型线上未验）；⑤dp 题交 lab/d3886 同款断言：无「若」假设句、含对比数格、风险带数、建议指向岗位。
'use strict';
const rows = [];
let n = 0;
const C = (cat, type, role, q, t, o) => { n++; rows.push(Object.assign({ id: 'L' + String(n).padStart(3, '0'), cat: cat, type: type, role: role, q: q, t: [].concat(t) }, o || {})); };
const Y = { sales: '姚旭升' };

// 一、出库（含「姚旭升出了多少货」及变体）
C('出库按人', '按人', 'admin', '姚旭升出了多少货', 'getOutbound', { a: Y, x: ['party'], must: 1 });
C('出库按人', '按人', 'admin', '姚旭升这个月出了几车', 'getOutbound', { a: Y, x: ['party'], must: 1 });
C('出库按人', '口语', 'admin', '小姚发了多少', 'getOutbound', { a: Y, x: ['party'], must: 1 });
C('出库按人', '按人', 'admin', '姚旭升名下客户拿了多少', 'getOutbound', { a: Y, x: ['party'], must: 1 });
C('出库按人', '按人', 'boss', '姚旭升上个月出了多少货', 'getOutbound', { a: Y, x: ['party'], must: 1 });
C('出库按人', '口语', 'boss', '姚经理这周发了多少车', 'getOutbound', { a: Y, x: ['party'], must: 1 });
C('出库按人', '省略主语', 'boss', '姚旭升发货多少', 'getOutbound', { a: Y, x: ['party'], must: 1 });
C('出库按人', '错别字', 'admin', '姚旭生出了多少货', 'getOutbound', { a: Y, x: ['party'], must: 1 });
C('出库按人', '错别字', 'admin', '姚旭升出了多少获', 'getOutbound', { a: Y, x: ['party'], must: 1 });
C('出库按人', '按人', 'boss', '李明辉这个月出了多少货', 'getOutbound', { a: { sales: '李明辉' }, x: ['party'], must: 1 });
C('出库按人', '按人', 'boss', '张建国本月发了几车', 'getOutbound', { a: { sales: '张建国' }, x: ['party'], must: 1 });
C('出库按人', '口语', 'admin', '老张拉走了多少', 'getOutbound', { a: { sales: '张建国' }, x: ['party'], must: 1 });
C('出库按人', '按人', 'admin', '刘海涛名下今天出了几车', 'getOutbound', { a: { sales: '刘海涛' }, x: ['party'], must: 1 });
C('出库按人', '按人', 'boss', '姚旭升昨天发了多少吨', 'getOutbound', { a: Y, x: ['party'], must: 1 });
C('出库', '时间段', 'boss', '这个月出库多少', 'getOutbound', {});
C('出库', '时间段', 'boss', '昨天出了几车', 'getOutbound', { a: {}, must: 1 });
C('出库', '时间段', 'boss', '上个月发了多少货', 'getOutbound', { must: 1 });
C('出库', '口语', 'boss', '今天发了多少车', 'getOutbound', { must: 1 });
C('出库', '口语', 'admin', '这周出库多少吨', 'getOutbound', {});
C('出库', '按客户', 'boss', '甲家客户有限公司这个月拿了多少货', 'getCustOverview', {});
C('出库', '按客户', 'boss', '乙家独有贸易有限公司提了多少', 'getCustOverview', { must: 1 });
C('出库', '省略主语', 'boss', '提了几车', 'getOutbound', {});
C('出库', '按规格', 'boss', 'Φ18×9000 这个月出了多少', 'getOutbound|getSales', {});
C('出库', '按规格', 'admin', 'Φ16×9000 本月发了几车', 'getOutbound', { must: 1 });
C('出库', '时间段', 'boss', '9月出库明细', 'getOutbound', {});

// 二、入库／到货
C('入库', '时间段', 'boss', '昨天进了几车货', 'getArrivals', { must: 1 });
C('入库', '时间段', 'boss', '今天到货多少', 'getArrivals', { must: 1 });
C('入库', '口语', 'boss', '今天来了几车', 'getArrivals', { must: 1 });
C('入库', '口语', 'admin', '今天卸了几车', 'getArrivals', { must: 1 });
C('入库', '时间段', 'purchase', '昨天到了多少车', 'getArrivals', { must: 1 });
C('入库', '按规格', 'keeper', 'Φ18×9000 的入库批次', 'getInboundBatches', {});
C('入库', '按规格', 'purchase', 'Φ16×9000 上一批进价多少', 'getInboundBatches|getPurchasePrice', {});
C('入库', '研判', 'boss', '进货节奏是不是慢了', 'getArrivals|getBizSummary|getStock', {});
C('入库', '错别字', 'boss', '昨天进了几辆货', 'getArrivals', {});
C('入库', '省略主语', 'boss', '到货情况', 'getArrivals', { must: 1 });
C('入库', '时间段', 'boss', '这个月进了多少货', 'getBizSummary|getArrivals', {});
C('入库', '时间段', 'boss', '本周进货和出库各多少', 'getBizSummary', {});
C('入库', '口语', 'admin', '这两天到了几车', 'getArrivals', {});
C('入库', '追问', 'boss', '那前天呢', 'getArrivals', { hist: 1 });

// 三、库存
C('库存', '口语', 'boss', '现在库里还有多少货', 'getStock', {});
C('库存', '按规格', 'boss', 'Φ18×9000 还有多少', 'getStock', {});
C('库存', '按规格', 'admin', 'Φ16×9000 库存', 'getStock', {});
C('库存', '口语', 'boss', '库存还能撑几天', 'getRunout', {});
C('库存', '按规格', 'boss', 'Φ18×9000 还能卖几天', 'getRunout', {});
C('库存', '研判', 'boss', '哪个规格快断货了', 'getRunout|getStock', {});
C('库存', '口语', 'keeper', '库里压得最久的是什么', 'getHolding|getDaily|getStock', {});
C('库存', '错别字', 'boss', '库存还有多少吨哇', 'getStock', {});
C('库存', '研判', 'boss', '库存有没有风险', 'getStock|getRunout', {});
C('库存', '省略主语', 'admin', '还剩多少', 'getStock', {});
C('库存', '按规格', 'purchase', 'Φ20×9000 在库多少', 'getStock', {});
C('库存', '厂边', 'boss', '建龙厂里还有多少货', 'getMillStock', { must: 1 });
C('库存', '追问', 'boss', '那 Φ16 呢', 'getStock', { hist: 1 });
C('库存', '口语', 'sales', '现在有货吗', 'getStock', {});

// 四、货值 FIFO
C('货值', '口语', 'boss', '库存货值多少', 'getStockValue', {});
C('货值', '口语', 'boss', '库存值多少钱', 'getStockValue', {});
C('货值', '按规格', 'admin', 'Φ18×9000 库存货值', 'getStockValue|getHolding', {});
C('货值', '研判', 'boss', '压库成本多少', 'getHolding', {});
C('货值', '按规格', 'boss', 'Φ18×9000 压库成本', 'getHolding', {});
C('货值', '口语', 'boss', '压了多少钱在库里', 'getHolding|getStockValue', {});
C('货值', '省略主语', 'admin', '货值', 'getStockValue', {});
C('货值', '研判', 'boss', '压库利息多少', 'getHoldInterest', {});

// 五、毛利 FIFO
C('毛利', '时间段', 'boss', '这个月毛利多少', 'getMargin|getBizSummary', { must: 1 });
C('毛利', '时间段', 'boss', '上个月赚了多少', 'getMargin|getBizSummary', { must: 1 });
C('毛利', '口语', 'boss', '这个月赚了多少钱', 'getMargin|getBizSummary', { must: 1 });
C('毛利', '口语', 'admin', '毛利率多少', 'getMargin', { must: 1 });
C('毛利', '按人', 'boss', '姚旭升毛利多少', 'getMargin', { a: Y, x: ['party'], must: 1 });
C('毛利', '按人', 'boss', '姚旭升这个月赚了多少', 'getMargin', { a: Y, x: ['party'], must: 1 });
C('毛利', '按人', 'admin', '李明辉利润多少', 'getMargin', { a: { sales: '李明辉' }, x: ['party'], must: 1 });
C('毛利', '按规格', 'boss', 'Φ18×9000 毛利多少', 'getMargin', {});
C('毛利', '按客户', 'boss', '甲家客户有限公司毛利多少', 'getMargin|getCustOverview', {});
C('毛利', '研判', 'boss', '毛利怎么样，有没有风险', 'getMargin|getBizSummary', {});
C('毛利', '口语', 'sales', '我这个月赚了多少', 'getMyProfit|getMargin', { must: 1 });
C('毛利', '研判', 'boss', '哪个规格最不赚钱', 'getMargin', {});
C('毛利', '省略主语', 'admin', '是赚是亏', 'getMargin', { must: 1 });
C('毛利', '对比', 'boss', '这个月毛利比上个月怎么样', 'getMarginCompare|getMargin|getWeekDiff', {});

// 六、价差 103、采购价、指导价
C('价差', '口语', 'boss', 'Φ18×9000 采购价多少', 'getPurchasePrice|getPrices', {});
C('价差', '口语', 'boss', '指导价减 103 是多少', 'getPurchasePrice|getPrices', {});
C('价差', '口语', 'admin', '价差 103 是怎么来的', 'getPrices|help', {});
C('价差', '按规格', 'purchase', 'Φ18×9000 挂牌价多少', 'getPrices', { must: 1 });
C('价差', '按规格', 'sales', 'Φ16×9000 指导价', 'getPrices', { must: 1 });
C('价差', '口语', 'boss', '今天报价多少', 'getPrices', { must: 1 });
C('价差', '对比', 'boss', '这周价格涨了还是跌了', 'getPriceHistory|getPrices', {});
C('价差', '按规格', 'boss', 'Φ18×9000 卖 3180 保本吗', 'getBreakeven|getBreakevenFifo', {});
C('价差', '按规格', 'boss', 'Φ18×9000 现在卖还是压 10 吨 3300', 'getSellOrHold', { must: 1 });
C('价差', '错别字', 'boss', '指导价多少钱啊', 'getPrices', {});
C('价差', '口语', 'sales', '这个规格进价多少', 'getPurchasePrice|getInboundBatches', {});
C('价差', '权限', 'keeper', 'Φ18×9000 挂牌价多少', 'getPrices', { deny: 1 });

// 七、额度、预付
C('额度', '口语', 'boss', '预付额度还剩多少', 'getCredit', { must: 1 });
C('额度', '口语', 'admin', '资金池还有多少', 'getCredit', { must: 1 });
C('额度', '口语', 'boss', '可用现金够不够', 'getCredit|getCashEnough', { must: 1 });
C('额度', '口语', 'boss', '这批采购预付款够吗', 'getCredit|getCashEnough', {});
C('额度', '权限', 'sales', '预付额度还剩多少', 'getCredit', { deny: 1 });
C('额度', '权限', 'keeper', '资金池还有多少', 'getCredit', { deny: 1 });
C('额度', '权限', 'purchase', '预付的池子还剩多少', 'getCredit', { deny: 1 });
C('额度', '研判', 'boss', '额度用了多少，风险大不大', 'getCredit', {});
C('额度', '省略主语', 'admin', '额度', 'getCredit', {});
C('额度', '口语', 'boss', '客户额度占用情况', 'getCredit', {});

// 八、结算、开票、未开票、回款
C('结算', '口语', 'boss', '哪些客户还没开票', 'getUnbilled', { must: 1 });
C('结算', '口语', 'boss', '未开票的有多少', 'getUnbilled', { must: 1 });
C('结算', '口语', 'admin', '没开票的单有哪些', 'getUnbilled', {});
C('结算', '按客户', 'boss', '甲家客户有限公司没开票的有多少', 'getUnbilled', {});
C('结算', '按人', 'boss', '姚旭升名下谁没开票', 'getUnbilled', { x: ['party'] });
C('结算', '口语', 'boss', '谁欠钱', 'getReceivables', {});
C('结算', '口语', 'boss', '回款情况怎么样', 'getReceivables', {});
C('结算', '按客户', 'sales', '甲家客户有限公司欠多少', 'getReceivables', {});
C('结算', '口语', 'boss', '还有多少钱没收回来', 'getReceivables', {});
C('结算', '研判', 'boss', '回款有没有风险', 'getReceivables', {});
C('结算', '口语', 'admin', '这个月结算了多少', 'getBizSummary|getSales', {});
C('结算', '省略主语', 'boss', '欠款', 'getReceivables', {});
C('结算', '口语', 'boss', '先款后货，有没有先发货后收款的', 'getReceivables|getUnbilled', {});
C('结算', '研判', 'boss', '未开票有多久了', 'getUnbilled', {});
C('结算', '错别字', 'boss', '谁还没开漂', 'getUnbilled', {});
C('结算', '口语', 'boss', '这个月月结账了吗', 'getMonthTrial', {});
C('结算', '口语', 'boss', '月末试结算怎么样', 'getMonthTrial', {});
C('结算', '权限', 'keeper', '谁欠钱', 'getReceivables', { deny: 1 });

// 九、客户：流失、排名
C('客户', '按客户', 'boss', '甲家客户有限公司最近提货情况', 'getCustOverview', { must: 1 });
C('客户', '按客户', 'boss', '甲家客户有限公司的客户全貌', 'getCustOverview', { must: 1 });
C('客户', '按客户', 'sales', '乙家独有贸易有限公司情况', 'getCustomer|getCustOverview', {});
C('客户', '流失', 'boss', '哪些客户很久没提货了', 'getCustOverview|getFunnel|getShipTrend', {});
C('客户', '流失', 'boss', '有没有客户流失', 'getCustOverview|getFunnel|getShipTrend', {});
C('客户', '排名', 'boss', '这个月哪个客户拿货最多', 'getOutbound|getSales', {});
C('客户', '排名', 'boss', '客户排名', 'getOutbound|getSales|getCustOverview', {});
C('客户', '排名', 'admin', '前五大客户是谁', 'getOutbound|getSales', {});
C('客户', '研判', 'boss', '哪个客户减量最多', 'getOutbound|getShipTrend|getCustOverview', {});
C('客户', '口语', 'boss', '甲家客户有限公司买了多少', 'getSales|getCustOverview', { must: 1 });
C('客户', '口语', 'boss', '甲家客户有限公司在途计划', 'getPlanProgress|getCustOverview', {});
C('客户', '权限', 'keeper', '甲家客户有限公司的客户全貌', 'getCustOverview', { deny: 1 });
C('客户', '追问', 'boss', '他最近一次提货是哪天', 'getCustOverview', { hist: 1 });
C('客户', '研判', 'boss', '客户集中度高不高', 'getOutbound|getSales', {});
C('客户', '省略主语', 'boss', '提货情况', 'getCustOverview|getOutbound', {});
C('客户', '错别字', 'boss', '甲家客户有限公司提了多少货', 'getCustOverview', { must: 1 });

// 十、业务经理业绩（按人）
C('业绩按人', '按人', 'boss', '姚旭升这个月卖了多少', 'getSales', { a: Y, x: ['party'], must: 1 });
C('业绩按人', '口语', 'admin', '小姚卖了多少', 'getSales', { a: Y, x: ['party'], must: 1 });
C('业绩按人', '按人', 'boss', '姚旭升的业绩', 'getSales', { a: Y, x: ['party'], must: 1 });
C('业绩按人', '按人', 'boss', '李明辉销售额多少', 'getSales', { a: { sales: '李明辉' }, x: ['party'], must: 1 });
C('业绩按人', '按人', 'boss', '张建国上个月成交了多少', 'getSales', { a: { sales: '张建国' }, x: ['party'], must: 1 });
C('业绩按人', '排名', 'boss', '哪个业务经理卖得最多', 'getSales', {});
C('业绩按人', '排名', 'boss', '业务经理业绩排名', 'getSales|getBizSummary', {});
C('业绩按人', '排名', 'admin', '这个月谁的销量最好', 'getSales', {});
C('业绩按人', '对比', 'boss', '姚旭升和李明辉谁卖得多', 'getSales', {});
C('业绩按人', '按人', 'boss', '刘海涛这周卖了多少', 'getSales', { a: { sales: '刘海涛' }, x: ['party'], must: 1 });
C('业绩按人', '口语', 'boss', '姚总今天卖了多少', 'getSales', { a: Y, x: ['party'], must: 1 });
C('业绩按人', '研判', 'boss', '姚旭升业绩怎么样', 'getSales|getMargin', { a: Y, x: ['party'] });
C('业绩按人', '省略主语', 'admin', '姚旭升成交', 'getSales', { a: Y, x: ['party'] });
C('业绩按人', '权限', 'sales', '李明辉这个月卖了多少', 'getSales', { deny: 1, a: { sales: '李明辉' } });
C('业绩按人', '本人', 'sales', '我这个月卖了多少', 'getMySales', { must: 1 });
C('业绩按人', '本人', 'sales', '我名下这周发走了多少', 'getMySales', { must: 1 });
C('业绩按人', '追问', 'boss', '那李明辉呢', 'getSales', { hist: 1 });
C('业绩按人', '按人', 'boss', '姚旭升名下谁欠钱', 'getReceivables', { x: ['party'] });
C('业绩按人', '按人', 'boss', '姚旭升毛利率多少', 'getMargin', { a: Y, x: ['party'], must: 1 });
C('业绩按人', '时间段', 'boss', '姚旭升9月卖了多少', 'getSales', { a: Y, x: ['party'], must: 1 });
C('业绩按人', '错别字', 'admin', '药旭升卖了多少', 'getSales', { a: Y, x: ['party'] });
C('业绩按人', '口语', 'boss', '姚经理这个月成交多少', 'getSales', { a: Y, x: ['party'], must: 1 });

// 十一、规格
C('规格', '按规格', 'boss', 'Φ18×9000 这个月卖了多少', 'getSales', { must: 1 });
C('规格', '按规格', 'boss', 'Φ16×9000 成交情况', 'getSales', { must: 1 });
C('规格', '排名', 'boss', '哪个规格卖得最好', 'getSales|getOutbound|getSpecPriority', {});
C('规格', '排名', 'boss', '哪个规格先卖', 'getSpecPriority', {});
C('规格', '按规格', 'boss', 'Φ32×9000 先卖还是后卖', 'getSpecPriority|getSellOrHold', {});
C('规格', '研判', 'boss', '哪个规格库存压得最多', 'getHolding|getStock', {});
C('规格', '按规格', 'purchase', 'Φ20×9000 价格走势', 'getPriceHistory', {});
C('规格', '按规格', 'keeper', 'Φ18×9000 的库存和入库批次', 'getStock|getInboundBatches', {});
C('规格', '口语', 'boss', '盘螺还有多少', 'getStock', {});
C('规格', '错别字', 'boss', 'Φ18×9000 还剩多少', 'getStock', {});
C('规格', '按规格', 'boss', '12000 的 Φ25 还有吗', 'getStock', {});
C('规格', '按规格', 'sales', 'Φ18×9000 毛利', 'getMargin|getMyProfit', {});

// 十二、车辆
C('车辆', '按车', 'boss', '晋A11111 拉了几趟', 'getVehicleTrips', { must: 1 });
C('车辆', '按车', 'keeper', '晋M00001 这个月来了几次', 'getVehicleTrips', { must: 1 });
C('车辆', '口语', 'boss', '这辆车一共跑了几趟', 'getVehicleTrips', {});
C('车辆', '口语', 'admin', '哪辆车跑得最多', 'getVehicleTrips|getOutbound', {});
C('车辆', '时间段', 'boss', '昨天出了哪几车', 'getOutbound', { must: 1 });
C('车辆', '时间段', 'boss', '今天发了哪几车', 'getOutbound', { must: 1 });
C('车辆', '按车', 'sales', '晋A11111 的单子', 'getVehicleTrips', {});
C('车辆', '省略主语', 'keeper', '车牌晋A22222 来过没有', 'getVehicleTrips', { must: 1 });

// 十三、闻喜库单据（只收任务、拍四张单据、填数量）
C('闻喜库', '口语', 'boss', '闻喜库今天收了几个任务', 'getDocStatus|getDaily', {});
C('闻喜库', '口语', 'admin', '单据状态怎么样', 'getDocStatus', {});
C('闻喜库', '口语', 'boss', '四张单据都拍齐了吗', 'getDocStatus', {});
C('闻喜库', '口语', 'boss', '哪些车闻喜库还没填数', 'getDocStatus|getOutbound', {});
C('闻喜库', '口语', 'keeper', '本月单据装订进度', 'getBinderStatus', {});
C('闻喜库', '口语', 'admin', '单据装订到哪了', 'getBinderStatus', {});

// 十四、寄存货
C('寄存货', '口语', 'boss', '寄存货还有多少', 'getStock|getDaily', {});
C('寄存货', '口语', 'admin', '内部单位寄存的货在哪', 'getStock', {});
C('寄存货', '口语', 'boss', '寄存货出了多少', 'getOutbound', {});
C('寄存货', '口语', 'boss', '寄存货和自营货分开看', 'getStock', {});
C('寄存货', '口语', 'admin', '寄存货对账了吗', 'getDocStatus|getDaily', {});
C('寄存货', '口语', 'boss', '未来单算不算在库', 'help|getStock', {});
C('寄存货', '研判', 'boss', '寄存货压了多久', 'getHolding', {});
C('寄存货', '口语', 'admin', '库存扣减是什么时候', 'help', {});

// 十五、计划审批
C('审批', '口语', 'boss', '有哪些计划等着批', 'getApprovals', { must: 1 });
C('审批', '口语', 'boss', '审批里压着几张', 'getApprovals', { must: 1 });
C('审批', '口语', 'admin', '待审批的有多少', 'getApprovals', { must: 1 });
C('审批', '口语', 'sales', '我的计划到哪一步了', 'getMyPlans|getPlanProgress', { must: 1 });
C('审批', '按客户', 'boss', '甲家客户有限公司的计划进度', 'getPlanProgress', {});
C('审批', '按人', 'boss', '姚旭升有几张计划在审', 'getApprovals|getPlanProgress', {});
C('审批', '研判', 'boss', '审批有没有压太久的', 'getApprovals', {});
C('审批', '口语', 'boss', '核一下计划 SH-B 的价格合不合适', 'getPriceCheck', {});
C('审批', '口语', 'keeper', '有哪些计划等着批', 'getApprovals', {});
C('审批', '省略主语', 'admin', '审批', 'getApprovals', {});

// 十六、智能体失败
C('智能体', '口语', 'admin', 'AI 今天调用了多少次', 'help|getDaily', {});
C('智能体', '口语', 'admin', '智能体失败了几次', 'help|getDaily', {});
C('智能体', '口语', 'admin', '为什么回答不了这个问题', 'help', {});
C('智能体', '口语', 'boss', '智能体建议的决策谁在办', 'getApprovals|getDaily', {});
C('智能体', '口语', 'admin', '今天谁超了 AI 额度', 'help', {});
C('智能体', '口语', 'boss', '读每天的经营要点', 'getDaily', {});

// 十七、周报月报、同比环比
C('周报', '对比', 'boss', '这周比上周怎么样', 'getWeekDiff|getBizSummary', {});
C('周报', '对比', 'boss', '本周和上周的出库对比', 'getWeekDiff|getShipTrend|getOutbound', {});
C('周报', '对比', 'boss', '这个月跟上个月比', 'getBizSummary|getMarginCompare|getWeekDiff', {});
C('周报', '口语', 'boss', '本周经营概况', 'getBizSummary', { must: 1 });
C('周报', '口语', 'boss', '这个月经营概况', 'getBizSummary', { must: 1 });
C('周报', '口语', 'admin', '公司整体情况', 'getBizSummary', { must: 1 });
C('周报', '口语', 'boss', '上个月进了多少发了多少', 'getBizSummary', { must: 1 });
C('周报', '对比', 'boss', '同比怎么样', 'getBizSummary|getWeekDiff', {});
C('周报', '对比', 'boss', '环比涨了多少', 'getBizSummary|getWeekDiff', {});
C('周报', '口语', 'boss', '给我一份月报', 'getBizSummary|exportFile', {});
C('周报', '口语', 'boss', '导出本月出库表', 'exportFile', {});
C('周报', '口语', 'boss', '这周发货趋势', 'getShipTrend|getOutbound', {});

// 十八、异常
C('异常', '研判', 'boss', '有什么异常吗', 'getDaily|getProfitRemind', {});
C('异常', '研判', 'boss', '有没有亏本的单', 'getLossJudge|getProfitRemind|getMargin', {});
C('异常', '研判', 'boss', '盈利提醒', 'getProfitRemind', { must: 0 });
C('异常', '研判', 'admin', '哪几单价格不对', 'getPriceCheck|getDaily', {});
C('异常', '研判', 'boss', '有没有压价卖的', 'getMargin|getPriceCheck|getLossJudge', {});
C('异常', '口语', 'boss', '这单亏不亏', 'getLossJudge', {});

// 十九、预测
C('预测', '预测', 'boss', '库存下周够不够', 'getRunout|getStock', {});
C('预测', '预测', 'boss', '按这个节奏月底能出多少', 'getShipTrend|getOutbound|getBizSummary', {});
C('预测', '预测', 'boss', '下个月要进多少货', 'getRunout|getShipTrend|getStock', {});
C('预测', '预测', 'boss', '价格接下来会涨吗', 'getPriceHistory|getMarketRef', {});
C('预测', '预测', 'boss', '钢厂最近行情', 'getMarketRef', {});
C('预测', '预测', 'admin', '这周还能卖多少', 'getShipShift|getShipTrend|getRunout', {});
C('预测', '预测', 'boss', '现金够撑几天', 'getCashEnough|getCredit', {});
C('预测', '预测', 'boss', '付货款的钱够不够', 'getCashEnough', {});

// 二十、研判充分度（程序判分：无「若」假设句、含对比数格、风险带数、建议指向岗位）
[['昨天进了几车货', 'arrivals', 'admin'], ['这个月出库节奏怎么样', 'outbound', 'boss'], ['这个月卖得怎么样', 'sales', 'boss'], ['库存够撑几天，有没有风险', 'stock', 'boss'],
  ['这个月毛利怎么样，有没有风险', 'margin', 'boss'], ['未开票的有多少，风险在哪', 'unbilled', 'boss'], ['甲客户最近怎么样', 'customer', 'admin'],
  ['今天到货偏少吗', 'arrivals', 'boss'], ['出库是不是慢了', 'outbound', 'admin'], ['销售是不是下滑了', 'sales', 'boss'], ['库存是不是偏紧', 'stock', 'admin'],
  ['毛利是不是低了', 'margin', 'admin'], ['未开票是不是太多了', 'unbilled', 'admin'], ['乙家独有贸易有限公司是不是减量了', 'customer', 'boss']].forEach(x =>
  C('研判充分度', '研判', x[2], x[0], 'judge', { dp: x[1] }));

module.exports = rows;
