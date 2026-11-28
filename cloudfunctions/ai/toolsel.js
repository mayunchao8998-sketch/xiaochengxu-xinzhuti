// 2026-10-18 问089-6-04：工具说明按需展开。每轮送模型的工具说明不再整套（领导、运维约一万二千字），改成：
//   常驻（本岗位 3 个高频工具＋queryMetric 若本岗位开着）＋一份工具目录（每个工具一行名字加一句话）＋问句归类（route.js）命中的类别里的完整说明，
//   展开部分和目录合计不超过 CAP；分不出类的只给常驻和目录。不改任何工具的取数和岗位表，只改「本轮把哪些说明写给模型」。
// runTool 白名单不放宽：工具不在本岗位工具表里照旧拒；在表里但本轮没展开的，index.js 的 runTool 不执行，把它补进展开名单并回「请重新调用」，下一步模型看到完整说明再调。
'use strict';

const CAP = 3000;   // 展开说明（JSON）＋目录的合计字数上限

// 各岗位常驻的高频工具（本岗位工具表里没有的自动略过）
const RESIDENT = {
  boss: ['getStock', 'getPrices', 'getBizSummary'],
  admin: ['getStock', 'getPrices', 'getBizSummary'],
  sales: ['getStock', 'getMyPlans', 'getPrices'],
  purchase: ['getStock', 'getPrices', 'getArrivals'],
  keeper: ['getStock', 'getArrivals', 'getApprovals']
};

// 目录：每个工具一行，名字加一句话
const CATALOG0 = {
  getStock: '本公司在库吨数，不含金额（集采、本部带 unit）', getBizSummary: '进货、出库、销售额总览（问毛利、利润用 getMargin）', getArrivals: '某天到货车次（进了、到了、入库）', getPrices: '今天的指导价（建龙价）',
  getDaily: '今日自动提示', getDocStatus: '完整单号到哪步、我的待办', findDoc: '记不清单号：按客户日期规格吨数尾号找单', getRunout: '在库还能撑几天', getReceivables: '未回款单',
  getUnbilled: '已结算未开票', getBilled: '已结算已开票', getCredit: '预付额度已用可用', getCustOverview: '客户全貌', getPlanProgress: '在途计划卡在哪步',
  getCustomer: '客户档案成交回款', getMyProfit: '我名下的销售成本毛利', getHolding: '库龄、每天占用成本', getBinderStatus: '出库单提货单装订状态',
  exportFile: '要导出文件才用', getPurchasePrice: '采购价、进价（指导价－价差）', getQuoteRoom: '报价的利润空间', getBreakevenFifo: '先进先出保本价',
  getHoldInterest: '压货利息', getLossJudge: '按报价卖亏不亏', getCashEnough: '可用现金够不够', getWeekDiff: '比上期多少',
  getMarginCompare: '多规格毛利对比', getStockValue: '在库货值（压了多少钱）', getMonthTrial: '月末试结', getSummaryReport: '写总结、复盘、总览报告（经营、库存、计划、客户、资金五节一次取全）', getPriceCheck: '计划或报价合不合适、行不行、合不合算', getSellOrHold: '现在卖还是压（必须有报价）',
  getProfitRemind: '盈利方面要办的事', getSpecPriority: '先处理哪个规格', getBreakeven: '保本价含运费', getPriceHistory: '逐日价格涨跌、谁改的价',
  getInboundBatches: '入库批次', getOutbound: '出库和直发（发了、出了、提了几车、拉走多少；点名某个客户问他拿了多少货用 getCustOverview）', getMargin: '按规格、客户、业务经理算毛利，谁毛利率最低／没开单', getSales: '客户规格成交',
  getCustChange: '新客户有几个、多久没下单的老客户、客户数变化', getLowSales: '哪几单卖得比指导价低（批量清单）', getPriceSim: '调价后毛利变多少（涨降X元试算）', getApprovals: '等我办的审批和导出', getVehicleTrips: '某辆车的趟次', getMillStock: '建龙厂库存', getMarketRef: '外网参考行情', getShipTrend: '各规格月度出货、去年同月和同比、预付流入', getFunnel: '提计划到结算的漏斗', getReconEx: '库房对账异常、账实对不上', getApprovalStats: '审批耗时、退回、超时未批', getShipShift: '近几周出货异动和备货提示', getMyPlans: '我的计划和进度',
  draftPlan: '提计划、拟计划、下计划（含替客户提）', getMySales: '我名下客户的销售和排行（问「我的客户」用它；提计划不用它）', queryMetric: '按指标表查经营数字'
};

// 工具属于哪几类（类别名同 route.js 的 CATS）
const OF_CAT0 = {
  '价格': ['getPrices', 'getPriceHistory', 'getPurchasePrice', 'getPriceCheck', 'getQuoteRoom', 'getBreakeven', 'getBreakevenFifo'],
  '库存': ['getStock', 'getArrivals', 'getRunout', 'getHolding', 'getInboundBatches', 'getOutbound', 'getStockValue', 'getMillStock', 'getBinderStatus', 'getShipTrend', 'getShipShift', 'getReconEx'],
  '盈利': ['getLowSales', 'getPriceSim', 'getBizSummary', 'getCredit', 'getMyProfit', 'getQuoteRoom', 'getBreakevenFifo', 'getHoldInterest', 'getLossJudge', 'getCashEnough', 'getWeekDiff', 'getSummaryReport', 'getMarginCompare', 'getMargin', 'getMonthTrial', 'getSellOrHold', 'getProfitRemind', 'getSpecPriority', 'getStockValue', 'getBreakeven', 'getHolding'],
  '计划': ['getDocStatus', 'findDoc', 'getPlanProgress', 'getApprovals', 'getMyPlans', 'draftPlan', 'getBinderStatus', 'exportFile', 'getUnbilled', 'getFunnel', 'getApprovalStats'],
  '客户': ['getCustChange', 'getReceivables', 'getUnbilled', 'getBilled', 'getCustOverview', 'getCustomer', 'getSales', 'getMySales'],
  '运费': ['getBreakeven', 'getQuoteRoom', 'getVehicleTrips'],
  '行情': ['getPrices', 'getPriceHistory', 'getDaily', 'getMillStock', 'getMarketRef'],
  '闲聊': []
};

// 问句里直接点到某个工具的词（命中的优先展开）
// 2026-10-31 问196-1／问197-5：领导常问 179 题（lab/ai_bank/leader179.json，d4500）补词；客户名（商贸、物资、有限公司…）也当「点到客户」。
const CUST = '(?:[\\u4e00-\\u9fa5]{2,8}(?:商贸|贸易|物资|建材|钢贸|实业|钢铁|集团|有限公司|公司)|[\\u4e00-\\u9fa5]{2,8}(?<![走发用按找送])(?:物流|运输|货运|储运))';   // 问1285-01：客户名常以行业词（物流、运输、货运、储运）收尾，那是名字的一部分、不是业务词；前面是「走／发／用／按／找／送」的是业务说法（走物流），不算客户名
const R = s => new RegExp(s);
const X = (re, extra) => new RegExp(re.source + '|' + extra);
// 2026-10-31 问259：「要提货／待提／今天提／该提／能提货」这一类还没提的口语问法，一律点到在途计划（lab/d4660）；已提走的问法（提了、提货了多少）不在此列，仍归出库
// 2026-10-31 问308：由 28 句口语枚举收成一条语法规则——「意愿／可能／等待词 + 提」或「提货 + 计划／安排／今天」，已发生（了／过／多少）排除
const PICKUP = '(?:要|待|该|能|可|得|需要|准备|想|打算|马上|即将|快|等|排队|来|过来|有|哪|谁|啥|什么).{0,6}提(?!过|货了)|待提|可提|今[天日儿明].{0,6}提(?:货)?(?!了|过|多少)|计划.{0,6}提货|提货.{0,6}(?:计划|安排|今[天日])|(?:能|可|该|得|要).{0,3}提货了';
const KW0 = {
  getStock: R('库存|在库|现货|库里|存量|寄存|账存|实数|剩啥|各规格.{0,3}(有|还剩)|库中'), getBizSummary: R('经营|本周|本月|汇总|总览|整体|总结|到现在|至今|目标|完成|月底|年度'), getArrivals: R('到货|进了|到了|在途|路上|进出|今[天日].{0,2}入库|入库了?多少|入库量|晚于计划|比计划晚'), getPrices: R('指导价|挂牌|建龙价|今天.*价|出厂价|价(格)?(咋|怎么)样'),
  findDoc: R('哪[一两]?张单|哪个单|那[一张个笔]单|[那哪这]笔(单|计划|货)|最近.{0,4}(一张|一笔|那张|的单|提的|的计划|开的)|最早.{0,4}(一张|一笔|那张|的单|提的|的计划)|我提的|我开的单|尾号|[后末]\\d?[几两三四五六]位|记不清.{0,4}(单|号)|忘了.{0,3}(单|号)|单号.{0,3}(忘|不记得|不记得|记不得|不知道)|找.{0,4}(那|这|一)?[张个笔]?(单|计划)|那张.{0,8}(到哪|状态|批了|怎么样)'),
  getDaily: X(/提示|提醒|日报/, '今[天日儿].{0,4}(咋|怎么)样|早上.{0,3}先看|先看哪|晨会|整体|采纳'), getDocStatus: X(/待办|单号|到哪一步|单据状态|[A-Za-z]{2,}-\d{3,}/, '改过数|改数'), getRunout: X(/撑|够卖|够用|卖几天|卖多久/, '断货|没货|补货|该进|要进|进多少|进货多少|下周.{0,3}进'), getReceivables: R('欠款|应收|欠钱|还欠|欠了|欠我|拖欠|回款|回了.{0,4}款|付款|款付|收款|收到.{0,4}款|到账|款.{0,2}(?:到了|到没|到账|没到|未到)|(?:没|未|还没|有没有).{0,2}(?:付|打|给).{0,2}(?:钱|款)|付钱|打款过来|客户.{0,4}打款|打款'),
  getUnbilled: R('开票|发票'), getBilled: R('已开票|开过票|开了票|已开发票|开票.{0,3}(多少|几)'), getCredit: R('额度|预付|可用现金|现金.{0,3}剩|资金池|池子|周转资金|够不够(?:付|垫|花)|(?:付|垫|花).{0,6}(?:万|钱).{0,3}够|(?:账上|手头).{0,4}(?:钱|资金|现金)|(?:能|可|还能|可以)用的?(?:钱|资金|现金)|打款|(?:预付|资金|额度|账上).{0,4}余额|资金.{0,4}(?:使用|用了|剩|流水|够|情况)|(?:哪|第.{1,2})批.{0,6}(?:用完|用光|还剩|剩)'), getCustOverview: R('客户.*(怎么样|全貌|情况)|' + CUST + '.{0,6}(情况|近况|咋样|怎么样|今年.{0,4}(买|拿)|总共买|一共买)'), getPlanProgress: R('在途|计划.*(卡|哪|进度)|提货计划|没提完|未提完|没出完|未出完|谁来提|谁提|款到.{0,6}没提|款到.{0,6}未提|还没提|未提货|' + PICKUP),
  getCustomer: R('客户|' + CUST + '|上次.{0,4}买'), getMyProfit: R('我.*(毛利|利润|赚)|我名下.{0,6}(销售|销量|卖|业绩)'), getHolding: R('库龄|占用|压款|压钱|压了多少(?!钱)|压得最久|压着(?!多少)|放得最久|存放最久|放太久|占在库存|压.{0,3}几天|压.{0,3}多少天|超期|每[天日].{0,4}成本|每日成本|资金平均'), getBinderStatus: R('装订|四张单据|拍齐|单据.{0,4}(齐|缺)|车头|车尾'),
  exportFile: R('导出|表格|下载|文件|台账|报告|汇报材料|简报|一页纸|年终总结|表给我|给我表|表发我|写个.{0,6}(汇报|材料)|明细表|业绩表|排名表|寄存.{0,8}(明细|流水|余额)'), getPurchasePrice: R('采购价|进价|进货价'), getQuoteRoom: R('空间|报价(?!(?:是)?(?:多少|几))|让价|运到.{0,6}运费|运费怎么算|报.{0,6}合适|报多少|报啥价|能让到|让到多少|再让|报\\d{3,4}'), getBreakevenFifo: R('保本.*先进先出|先进先出.*保本'),
  getHoldInterest: R('利息|压一个?月'), getLossJudge: R('亏'), getCashEnough: R('现金|钱.*够|够.*钱|\\d+\\s*万.{0,4}够|够.{0,3}\\d+\\s*万'), getWeekDiff: R('比上|环比|同比|多了|少了|多还是少|[和跟]上.{0,2}比|较上|同期|比昨天|跟昨天'),
  getSummaryReport: R('总结|复盘|综述|总览'), getMarginCompare: R('对比|比较|比一[下比]|相比|对照'), getStockValue: R('货[值直]|库存值|(?:资金|钱).{0,3}(?:占|压)在?.{0,2}库存|库存.{0,3}占用.{0,2}(?:资金|钱)|(?:多少|几)钱.{0,3}压在.{0,2}库存'), getMonthTrial: R('月末|试结|迟到发票|发票.{0,3}迟到|迟到.{0,3}发票|本月运费|运费.{0,4}(一共|合计)'), getPriceCheck: R('合不合适|合适吗|合理吗|核.{0,2}价|(?:待|等着?)(?:批|审).{0,12}(?:亏|成本|售价|卖价|价格|价)|卖低|卖得比.{0,4}低|比指导价低|低于指导价|让价.{0,3}(最多|多)|批不批|批否|给个意见|报价|报\\s*\\d{3,5}|这个价|合算|合不合|行不行|能不能报|和.{0,6}成交.{0,3}比'), getSellOrHold: R('卖还是压|压还是卖|现在卖|压不压'),
  getProfitRemind: R('要办|风险|该办|盈利提醒|异常|坏消息|要紧|调加价|调不调价|要不要调|该不该调'), getSpecPriority: R('先处理|先卖|优先'), getBreakeven: X(/保本|赔还是赚|赚还是赔|赔不赔|赚不赚|能不能卖|能卖吗/, '到太原|送到太原|运费.{0,4}多少'), getPriceHistory: X(/走势|涨跌|历史|最高|最低|近[一二两三四五六七八九十\d]+个?(?:月|周)|最近几天|涨了|跌了|昨天|前天|上周|预测|后市|会涨|会跌/, '涨没涨|跌没跌|谁.{0,2}(动|改)了?.{0,2}价|价.{0,4}是谁.{0,2}(调|改|动)|谁.{0,3}调(整|了)?.{0,2}价'),
  getInboundBatches: R('批次|几批|入库批|上批|上一批|这批|进了多少货|最近一批|采购均价|花了多少钱|入库.{0,3}多少钱|厂库提|从厂库提'), getOutbound: X(/出库|直发|发了|出了|几车|拉走|发给|提货/, '发车|发货|发运|运量|发出去|发走|出货|[卖发出].{0,3}多少[吨车屯货]|填的?数|提了多少'), getMargin: R('毛利|赚|赔|利润|亏|让价|没开单|谁.{0,4}开(了)?单|开单.{0,3}(少|多|最)'), getSales: R('成交|卖出|卖了|卖得|销售|销量|卖价|业绩|开单|排名|贡献|拿货|拿了多少|买了多少|买得|买什么|都买|什么价|均价|卖多少|卖啥|卖的|买的|经理'),
  getApprovals: R('审批|等我|待导出|要批|待批|待审|等着?批|等着?审|没批|未批|拍板|最急|超时|退回|待确认|批了|有啥要批|要出|待出|(卡在|到|卡)哪一?步|批(不批|否)'), getVehicleTrips: R('车牌|趟次|磅单|过磅|磅票|几趟|[京晋冀豫鲁陕蒙][A-Z][0-9A-Z]{4,5}'), getMillStock: new RegExp(require('./alias.js').reOf('warehouse', 'mill').source + '|钢厂.{0,6}(到货|钱)'),   // 问088 L155：仓库简称取自别名表（建龙厂、厂库…），原来写死 /建龙厂|厂库/

  getCustChange: R('新客[户护]|新增客户|新开.{0,2}客户|客户数|(久|很久|多久|好久|几天|\\d+天).{0,4}(没|未|不)(再)?(下单|拿货|来|提货)|(没|未)下单.{0,4}(老)?客户|老客户.{0,6}(没下单|流失|不来)|客户流失|流失客户'), getLowSales: R('(哪|有没有|有无).{0,8}(卖得?|成交|价格卖).{0,4}(比指导价)?低|卖低了|低于指导价|比指导价低|价格卖低'), getPriceSim: R('调了?价.{0,6}(影响|毛利|多少|差)|(涨|降|调)[价]?.{0,4}\\d+.{0,6}(块|元).{0,8}毛利|涨.{0,3}\\d+.{0,3}(块|元)|如果.{0,4}(涨|降|调).{0,6}毛利'), getMarketRef: R('参考行情|外网|实时行情|现在.*行情|行情|期货|市场价|外面.{0,4}(涨|跌)|外盘|太原.{0,8}(价|行情)'), getShipShift: R('出货异动|出货.*变化|出货.{0,3}变了|出货.*异常|备货提示|量在往下|量下滑|量.{0,3}(减少|下降)|在减少'), getReconEx: R('对账(?:有没有|是否)?.{0,2}异常|对账异常|对不上|对得上|账实|账面.{0,4}(实物|实数)|差异记录|没处理的差异|台账.{0,4}系统|对账.{0,3}(对上|对得上|一致|吻合)|账存.{0,8}(实数|实物|对比)'), getFunnel: R('漏斗|卡在哪|已批未出|提了.*没批|出了.*没结算|批了(多少|几)|没付款.{0,4}(发|出)|未付款.{0,4}(发|出)'), getApprovalStats: R('批了(多少|几)|审批.{0,4}(要|平均|耗时|多久|多长|时长|时间)|平均审批|审批.{0,3}(久|慢)|被?(退回|驳回|打回).{0,6}(最多|几单|几个|为什么|原因|多少|哪)|(谁|哪).{0,4}(被|的计划).{0,3}(退回|驳回)|(超时|超期|拖).{0,4}(没批|未批|没审)|没批.{0,6}(超|拖|久)|批得.{0,3}(慢|久)'), getShipTrend: R('历史趋势|月度出货|近两年|两年.*出货|各月.*出货|预付.*流入|每月|每个月|各月|哪个月|哪月|同月|客户数|近三个?月|三个月|同比|去年同期|比去年|去年同月'),
  getMyPlans: R('我.*计划'), draftPlan: R('提计划|(?:拟|起草|下)(?:个|一个|张|份)?(?:提货)?计划|草稿|帮我提|申请|提(?:个|一个|张|份|一份)?(?:提货)?计划|(?:帮|替|给).{1,10}提(?:个|一个|张|份)?(?:提货)?(?:计划|申请)'), getMySales: R('我.*(销售|客户|卖|提了)')
};

// 2026-11-21 问197 第 2 轮「选工具补词」：只加同义说法与岗位口语（词表层），不动目录行、CAP、工具说明。
// 来源：lab/d8120 按「工具 × 同义说法」程序出题，离线判「期望工具被展开」，没展开的按类补（不看单题）。每类一条，补在原词表后面（X 并集），不删不改原词。
const ADD0 = {
  getBizSummary: '公司.{0,6}做了多少|干得(?:咋|怎么)样|总体',   // 经营总览的口语：「这月干得咋样」「月度总体数据」
  getArrivals: '进货.{0,2}[几多]少?车|刚到|新到',   // 到货的口语：「今天进货多少车」「刚到的货」
  getRunout: '卖多[长久]|卖多少天',   // 能撑几天的口语：「还能卖多长时间」
  getReceivables: '欠咱|欠我们|欠公司|欠.{0,3}多少',   // 应收的口语：「客户欠咱多少钱」
  getCustOverview: CUST + '.{0,6}(?:拿|提|拉|买)了?(?:多少|几)',   // 点名客户问拿货量：全貌里有，同时 getOutbound 也展开
  getQuoteRoom: '能让多少|让多少',   // 报价空间的口语：「这个价能让多少」
  getStockValue: '库存.{0,3}压了?.{0,3}(?:多少|几)钱|压了?.{0,3}(?:多少|几)钱.{0,3}库存',   // 货值：「库存压了多少钱」（getHolding 的「压了多少」仍排除「钱」）
  getSellOrHold: '压货还是卖|要不要压|压着不卖|该压还是|该卖还是',   // 卖还是压的口语
  getBreakeven: '多少钱不[赔亏]|不[赔亏]本|至少卖多少',   // 保本价的口语：「卖多少钱不赔」
  getInboundBatches: '进货.{0,2}(?:节奏|频率)|多久进一次',   // 入库批次的口语：「进货节奏」
  getOutbound: '拉了|拉多少|提走|拿走',   // 出库的口语：「拉了多少吨」「提走多少」（点名客户时与全貌并存）
  getLowSales: '低价(?:卖|出货|成交)|贱卖',   // 低价单清单的口语：「有没有低价卖的单」
  getApprovals: '要我(?:批|审|办)|我(?:要|该|得|来)批|该我批',   // 待办审批的口语：「有什么要我批的」
  getFunnel: '哪个环节|环节.{0,3}卡|卡得最多',   // 漏斗的口语
  getShipShift: '量.{0,3}(?:下滑|下跌|萎缩|变少)|出货.{0,4}(?:下滑|下降|变少|变慢)'   // 出货异动的口语：「出货量在下滑吗」
};
Object.keys(ADD0).forEach(n => { KW0[n] = X(KW0[n], ADD0[n]); });

// 2026-11-12 问953 选工具层：展开顺序原来是工具表登记顺序，宽词工具（getPrices、getSales、getCustomer、getPriceHistory）排在专用工具前面，把 CAP 预算占满，
// 专用工具被挤回目录（18、42、90、125、148 的分诊）。改成「专用词先行」：问句命中某工具的专用词（PRIO，比 KW 窄、只写该工具独有的说法）时，该工具排在其余关键词命中之前；
// 其余工具顺序、CAP 大小、各工具说明字数都不动。PRIO 没写的工具照旧按登记顺序。
const PRIO_NOT = { getLowSales: R(CUST) };   // 点了具体客户（「宏达商贸成交价比指导价低多少」）问的是这家的成交，要 getSales；批量清单工具不抢先
const PRIO = {
  getCustChange: null, getLowSales: null, getPriceSim: null, getApprovalStats: null,
  getStockValue: R('(?:资金|钱).{0,3}(?:占|压)在?.{0,2}库存|库存.{0,3}占用.{0,2}(?:资金|钱)|(?:多少|几)钱.{0,3}压在.{0,2}库存|' + ADD0.getStockValue),   // 问197-r2：并入「库存压了多少钱」口语（旧词不动）；问197 分诊：d4500 38 题，「占用」被 getHolding 宽词抢先，货值工具被 CAP 挤出
  getInboundBatches: R('入库.{0,3}多少钱'),
  getApprovals: R('待批|待审|等着?批|等着?审'),   // 问1276 分诊：d5970 运维「待批的计划里有没有亏本的」，「亏」命中 getMargin 等宽词先占满 CAP，待批队列被挤回目录；待批类问法专用词先行，其余顺序、CAP、说明字数不动
  getDocStatus: R('(?:没|未|待)开票|开票.{0,3}(?:几|多少)[单张]'),   // 问1276 分诊：d4502 276 句，boss／admin「还有几单没开票」getUnbilled、getPriceHistory 先占满 CAP，把「我名下待开票各几单」的 getDocStatus 挤回目录；待开票张数问法专用词先行
  exportFile: R('寄存.{0,8}(?:明细|流水|余额)'),   // 问197 分诊：d4500 128 题，「集采分公司」被客户名词表当成客户，导出工具被挤出
  getMargin: R('谁.{0,3}让价|让价.{0,3}(?:最多|最大|最高)|业务经理.{0,6}(?:排名|排行)|(?:排名|排行).{0,4}业务经理|没开单|谁.{0,4}开(?:了)?单')
};
['getCustChange', 'getLowSales', 'getPriceSim', 'getApprovalStats'].forEach(n => { PRIO[n] = KW0[n]; });   // 这四个本身就是窄词表，直接沿用

// 常见错字（同音、形近）先归一再匹配：只收领导问句里真出现过的，不做通用纠错
const TYPO = { '再库': '在库', '货直': '货值', '行清': '行情', '毛里': '毛利', '出货便': '出货变', '在图': '在途', '销良': '销量', '指道价': '指导价', '毛力': '毛利', '库村': '库存', '利闰': '利润', '保奔': '保本', '客护': '客户', '规个': '规格', '业务经里': '业务经理', '采够价': '采购价', '进家': '进价', '均家': '均价', '其货': '期货', '行请': '行情', '走式': '走势', '运废': '运费', '螺文': '螺纹', '多少屯': '多少吨', '销售颔': '销售额' };
const fix = (s, typo) => { s = String(s == null ? '' : s); const ty = typo || TYPO; Object.keys(ty).forEach(k => { if (s.indexOf(k) >= 0) s = s.split(k).join(ty[k]); }); return s; };   // 问1029-11：typo 可传库里编译出的错字表，缺省＝代码基线

// 追问：短、带「呢／那／为啥／按…看／只看／明细／详细」这类省了主语的问句，沿用上一个非追问的问题的工具，只换条件
const FOLLOW = /^(那|那么|再|还有|另外|然后|所以)|[呢吧][?？。!！]*$|^(为啥|为什么|为何|怎么会|怎么就|咋就)|^说?(详细|简单|简略|展开|具体|细点|明细|要明细)|^(分|按.{1,8}(分|看)|只看|就看|单看|[跟和比].{1,6}比)/;
const isFollow = q => { const s = String(q || '').trim(); return s.length > 0 && s.length <= 14 && FOLLOW.test(s); };
// 取追问要沿用的那一问：从后往前找第一条不是追问的用户话；找不到就用最近一条
const anchorOf = history => {
  const h = Array.isArray(history) ? history : [];
  let last = '';
  for (let i = h.length - 1; i >= 0; i--) {
    if (!(h[i] && h[i].role === 'user' && typeof h[i].content === 'string')) continue;
    if (!last) last = h[i].content;
    if (!isFollow(h[i].content)) return h[i].content;
  }
  return last;
};

// 发出去／进来分开：问句带发、出、拉走、出库这类动词而没有到、进、入库，就不展开到货（getOutbound 优先于 getArrivals，问197-5）
const OUT_VERB = /发|出|拉走|出库|提走/, IN_VERB = /到|进|入库/;
const flowOf = t => { const o = OUT_VERB.test(t), i = IN_VERB.test(t); return o && !i ? 'out' : i && !o ? 'in' : o && i ? 'both' : ''; };

const lastUser = history => {
  const h = Array.isArray(history) ? history : [];
  for (let i = h.length - 1; i >= 0; i--) if (h[i] && h[i].role === 'user' && typeof h[i].content === 'string') return h[i].content;
  return '';
};

// 创建本轮的工具视图。toolsAll＝本岗位全部工具（toolsFor 的结果）；q、history 用来归类。
const STOCK_LEFT = /还剩|剩几|剩多少|还有多少|还有几吨/;   // 「螺纹25还剩几吨」这类没写「库存」的存量问法，只给默认仓库偏好用，不动 KW.getStock
// pref＝{ stock: 'own'|'mill' }（问AI页「默认仓库」，问088补 L315）：只认 'mill'；问「库存」没点明哪个库、本岗位有 getMillStock 时，按厂库展开；问句点明厂库照旧优先，own／缺省与原来完全一致
// 问1091-06：混淆对收窄表 [宽工具, [窄域工具…]]（来源：问1091-03 五次矩阵混淆对 getOutbound/getSales→getBizSummary）
// 问1091-17：对象名词词表——只靠这些词点到的常驻工具，预算不够时让位（没超 CAP 不动）
const WEAK = { getStock: /寄存/g };
const NARROW = [['getBizSummary', ['getOutbound', 'getSales']]];   // getPlanProgress→getFunnel 那一对不收：两边词表共用「卡在哪」，同域，只能靠描述层（走问1091-05 闸）
function create(role, toolsAll, q, history, pref, cfg) {
  // 问1029-11：cfg＝toolcfg.compile 的结果（库里的目录、词表、类别、错字），缺省或 null＝代码基线；只在本函数内换引用，不写模块全局
  const CATALOG = cfg ? cfg.catalog : CATALOG0, KW = cfg ? cfg.kw : KW0, OF_CAT = cfg ? cfg.ofCat : OF_CAT0;
  const all = Array.isArray(toolsAll) ? toolsAll : [];
  const by = {}; all.forEach(t => { by[t.name] = t; });
  const size = t => JSON.stringify(t).length + 32;   // 32＝送模型时外包 {"type":"function","function":…} 的字数
  const line = n => n + '：' + (CATALOG[n] || '');
  const catalogOf = names => names.length ? '（本轮没展开说明的工具，要用时直接调用，系统会补上完整说明）\n' + names.map(line).join('\n') : '';
  const names = all.map(t => t.name);
  const total = all.reduce((s, t) => s + size(t), 0);
  const vis = new Set();
  const TY = cfg ? cfg.typo : TYPO;
  q = fix(q, TY);
  const follow = isFollow(q), anchor = fix(follow ? anchorOf(history) : lastUser(history), TY);   // 追问沿用上一个非追问的问题（问196-1），其余照旧取最近一问
  const text = q + '\n' + anchor;
  const route = require('./route.js');
  const cats = route.cats(q).concat(route.cats(anchor));
  const flow = flowOf(q + (follow ? '' : '\n' + anchor));
  const plan = { cats, mode: '' };
  if (role === 'guest' && total <= CAP) { names.forEach(n => vis.add(n)); plan.mode = 'all'; }
  else {
    (RESIDENT[role] || []).concat(['queryMetric']).forEach(n => { if (by[n]) vis.add(n); });
    let used = 0; vis.forEach(n => { used += size(by[n]); });
    const rest = () => names.filter(n => !vis.has(n) && !(plan.narrowed && plan.narrowed.indexOf(n) >= 0));
    const cost = () => { const c = catalogOf(rest()); return used + 1 + (c ? c.length + 2 : 0); };   // +1＝说明数组外层 []（逗号已在每个 +32 里）；+2＝目录前的空行（llm.js 拼进问句时加的）
    const order = [];
    const hitIn = (n, t) => (KW[n] && KW[n].test(t)) || t.indexOf(n) >= 0;
    if (follow && anchor) names.forEach(n => { if (hitIn(n, anchor)) order.push(n); });   // 追问：上一问的工具排最前，只换条件
    const prioHit = n => !!PRIO[n] && PRIO[n].test(text) && !(PRIO_NOT[n] && PRIO_NOT[n].test(text));
    names.forEach(n => { if (order.indexOf(n) < 0 && prioHit(n)) order.push(n); });   // 问953：专用词命中的先行
    names.forEach(n => { if (order.indexOf(n) < 0 && hitIn(n, text)) order.push(n); });   // 问句里直接写了工具名也算点名
    if (flow === 'in') { const oj = order.indexOf('getOutbound'); if (oj >= 0 && !text.includes('getOutbound')) order.splice(oj, 1); }   // 问197-5 反向：说「到、进、入库」没说「发、出」，不展开出库（「几车」两边都能说）
    if (flow === 'out') { const ai = order.indexOf('getArrivals'); if (ai >= 0 && !text.includes('getArrivals')) order.splice(ai, 1); const oi = order.indexOf('getOutbound'); if (oi > 0 && !(follow && anchor)) { const xi = order.indexOf('exportFile'); order.splice(oi, 1); order.splice(xi >= 0 && xi < oi ? xi + 1 : 0, 0, 'getOutbound'); } }   // 问197-5：说「发了、出了、拉走」没说「到、进」，不展开到货
    const millPref = !!pref && pref.stock === 'mill' && !!by.getMillStock && (KW.getStock.test(text) || STOCK_LEFT.test(text)) && !KW.getMillStock.test(text) && text.indexOf('getStock') < 0;
    if (millPref) {   // 默认仓库＝厂库：getMillStock 排最前展开，本公司在库那个挪回目录（还能直接调用）
      const gi = order.indexOf('getStock'); if (gi >= 0) order.splice(gi, 1);
      if (order.indexOf('getMillStock') < 0) order.unshift('getMillStock');
      if (vis.has('getStock')) { vis.delete('getStock'); used -= size(by.getStock); }
    }
    cats.forEach(c => (OF_CAT[c] || []).forEach(n => { if (by[n] && order.indexOf(n) < 0 && !(flow === 'out' && n === 'getArrivals') && !(flow === 'in' && n === 'getOutbound') && !(n === 'getPlanProgress' && KW.getOutbound && KW.getOutbound.test(text) && !(KW.getPlanProgress && KW.getPlanProgress.test(text)))) order.push(n); }));   // 已提走的问法（昨天提货的、提了多少）不为「计划」类别顺带展开在途计划；还没提的口语问法仍由 PICKUP 词表点到
    // 问1091-06：按意图域收窄同屏候选（选工具词表层）。混淆对表里「期望 A、实选 B」的 B 是更宽的汇总类工具：问句命中 A 域的词、且没命中 B 自己的词（也没点名 B）时，
    // B 不展开、不占常驻位、目录里也不列（目录里留着模型照样会选它——真调 R232 五次里四次如此）；真要用它，问句里带它自己的词或点名即可；问句两边的词都命中（复合问法）照旧两边都展开。不看题、不看句式，只看「词表命中哪个域」。
    NARROW.forEach(([wide, narrow]) => {
      if (!by[wide] || text.indexOf(wide) >= 0 || (KW[wide] && KW[wide].test(text))) return;
      if (!narrow.some(n => by[n] && ((KW[n] && KW[n].test(text)) || text.indexOf(n) >= 0))) return;
      // 意图域唯一才收窄：问句还命中别的非常驻工具（既不是宽工具也不是窄域工具）的词，就是多域问法，不动（问1091-04：不许让原本稳的题变红）
      const res = RESIDENT[role] || [];
      if (Object.keys(KW).some(n => n !== wide && narrow.indexOf(n) < 0 && res.indexOf(n) < 0 && by[n] && KW[n] && KW[n].test(text))) return;
      const wi = order.indexOf(wide); if (wi >= 0) order.splice(wi, 1);
      if (vis.has(wide)) { vis.delete(wide); used -= size(by[wide]); }
      plan.narrowed = (plan.narrowed || []).concat(wide);
    });
    // 先关键词命中、再类别命中，按这个顺序逐个展开；放不下（合计超 CAP）的跳过，留在目录里
    // 问句点名的工具（关键词命中）放不下时，把没被点名的常驻工具挪回目录腾地方（还能直接调用，系统补说明）；腾完还放不下就算了
    const res0 = (RESIDENT[role] || []).filter(n => vis.has(n));
    order.forEach(n => {
      if (vis.has(n)) return;
      vis.add(n); used += size(by[n]);
      const evicted = [];
      if (cost() > CAP && ((KW[n] && KW[n].test(text)) || text.indexOf(n) >= 0)) {
        for (let i = res0.length - 1; i >= 0 && cost() > CAP; i--) {
          const r = res0[i];
          if (!vis.has(r) || r === n || (KW[r] && KW[r].test(text)) || text.indexOf(r) >= 0) continue;
          vis.delete(r); used -= size(by[r]); evicted.push(r);
        }
      }
      // 问1091-17：还放不下时，常驻工具若只被「对象名词」（WEAK，如「寄存」）点到、没有它自己的专用词，就让位给点名的工具；没超 CAP 不动
      if (cost() > CAP && ((KW[n] && KW[n].test(text)) || text.indexOf(n) >= 0)) {
        for (let i = res0.length - 1; i >= 0 && cost() > CAP; i--) {
          const r = res0[i];
          if (!vis.has(r) || r === n || !WEAK[r] || text.indexOf(r) >= 0 || !KW[r] || KW[r].test(text.replace(WEAK[r], ''))) continue;
          vis.delete(r); used -= size(by[r]); evicted.push(r);
        }
      }
      if (cost() > CAP) { vis.delete(n); used -= size(by[n]); evicted.forEach(r => { vis.add(r); used += size(by[r]); }); }
    });
    plan.mode = order.length ? 'match' : 'catalog';
  }
  const view = () => {
    const list = all.filter(t => vis.has(t.name));
    const rest = names.filter(n => !vis.has(n) && !(plan.narrowed && plan.narrowed.indexOf(n) >= 0));   // 收窄掉的工具连目录也不列（目录里留着，模型照样会点它）
    list.index = rest.length && plan.mode !== 'all' ? catalogOf(rest) : '';
    return list;
  };
  // 模型调了本岗位有、本轮没展开的工具：补进展开名单（下一步看到完整说明），返回 true 表示这次是补的
  const expand = name => { if (!by[name] || vis.has(name)) return false; vis.add(name); return true; };
  return { view, vis, expand, plan, CAP };
}

const CATALOG = CATALOG0, OF_CAT = OF_CAT0, KW = KW0;
module.exports = { create, ADD0, CAP, PRIO, RESIDENT, CATALOG, OF_CAT, KW, TYPO, fix, isFollow, anchorOf, flowOf };
