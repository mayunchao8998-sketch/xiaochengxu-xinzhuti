// -*- coding: utf-8 -*-
// d8120 · 问197 第 2 轮「选工具补词」：按「工具 × 同义说法／岗位口语」程序出题（不调真模型），标准答案＝应展开的工具，用 toolsel.create 离线判。
// 判法：每个岗位（boss／admin／sales／purchase／keeper）× 本岗位有的工具 × 该工具的各说法，期望工具必须在 vis（展开）里；CAP 仍是 3000。
// 三道只严不松的卡：
//   A 同义说法全中（基线：776 句红 60 句，补词后 0）；
//   B 误选：新补的词（toolsel.ADD0）不许命中别的工具的说法（只放行「点名客户问拿货量」同时展开全貌与出库）；与工作无关的闲聊不展开任何非常驻工具；
//   C 原有对的选择不退步：d4500／d4660／d2705 等相关旧演练另行回考（见交回）。
// 反证：D8120_MUT=addoff（撤掉补词）必红 A；noise_chat（补词里混进「你好」）必红 B；noise_wide（补词里混进「有什么」）必红 B。
// 工具 × 同义说法（岗位口语）。{C}＝客户名，{S}＝规格
const TABLE = {
getStock:['库里还有多少货','现在仓库里存了多少','{S}现在剩多少吨','咱库存多少','手里还有多少货','仓库存货量','现有存货多少','有多少现货可卖','{S}库里有没有货'],
getBizSummary:['这个月整体情况','本月业绩怎么样','经营情况汇总','这月干得咋样','公司这个月做了多少','月度总体数据','今年目标完成了多少','这周的整体情况'],
getArrivals:['今天进了几车货','货到了没有','昨天到了多少吨','今天有没有货到','今天入库了多少','今天进货多少车','刚到的货有多少'],
getPrices:['今天指导价多少','{S}今天什么价','建龙今天挂牌多少','今天钢价多少','出厂价多少','今天价格咋样'],
getDocStatus:['这张单到哪一步了','这个单号走到哪了','我的待办有哪些','单据状态怎么样'],
getRunout:['库存够卖几天','这些货能撑多久','啥时候该补货','还能卖多长时间','要不要进货了','断货风险大不大'],
getReceivables:['谁还欠着款','哪些客户没回款','应收多少','客户欠咱多少钱','哪些客户还没付款','拖欠的款有多少'],
getUnbilled:['哪些还没开发票','没开票的有多少','已结算没开票的','未开票清单'],
getCredit:['预付额度还有多少','账上还有多少钱能用','额度用了多少','资金池剩多少'],
getCustOverview:['{C}整体情况','{C}近况怎么样','{C}今年一共买了多少','{C}这个月拿了多少货'],
getPlanProgress:['在途的计划卡在哪','哪些计划还没提完','提货计划进度怎么样','提货计划走到哪了','哪些计划还没出完','款到了还没提的有哪些'],
getCustomer:['{C}的档案','{C}成交回款情况','{C}上次买的什么'],
getMyProfit:['我名下毛利多少','我这个月赚了多少','我的利润多少'],
getHolding:['哪批货压得最久','库龄多长','货压了多少天了','占用成本每天多少','有没有超期的货'],
getBinderStatus:['单据装订好了吗','四张单据拍齐没有','哪几车缺车头照片','出库单提货单装订状态'],
exportFile:['导出一个表格','给我导出这个月出库明细表','下载台账','生成汇报材料','把这个导出成文件'],
getPurchasePrice:['采购价多少','进价是多少','咱们的进货价','{S}进价多少'],
getQuoteRoom:['报价空间多少','这个价能让多少','报多少合适','最多能让到多少','报价的利润空间'],
getBreakevenFifo:['先进先出保本价多少','按先进先出的保本价是多少'],
getHoldInterest:['压货利息多少','压一个月利息多少','占用资金的利息'],
getLossJudge:['按这个报价卖亏不亏','这个价卖了会亏吗'],
getCashEnough:['现金够不够付','钱够不够付','可用现金够付500万吗'],
getWeekDiff:['比上周多少','环比怎么样','比上月差多少','和上周比怎么样'],
getMarginCompare:['各规格毛利对比一下','几个规格的毛利比较','对比一下毛利'],
getStockValue:['库存货值多少','在库货值是多少','库存压了多少钱','库存值多少钱'],
getMonthTrial:['月末试结','本月运费一共多少','迟到发票情况'],
getSummaryReport:['写个本月总结','做一份复盘','给我一份经营总览'],
getPriceCheck:['这个计划价格合适吗','这单报价行不行','这个价合算吗','这个价合理吗'],
getSellOrHold:['现在是该卖还是压','压货还是卖掉','要不要压着不卖'],
getProfitRemind:['盈利方面有什么要办的','有什么风险要处理','盈利上有什么异常'],
getSpecPriority:['先卖哪个规格','哪个规格优先处理','先处理哪个规格'],
getBreakeven:['保本价多少','卖多少钱不赔','到太原保本价是多少','含运费保本价'],
getPriceHistory:['价格走势怎么样','最近价格涨跌','上周最高价是多少','今天谁改了价','近三个月价格怎么走'],
getInboundBatches:['最近几批入库','上一批进货成本','入库批次明细','采购均价是多少','进货节奏是不是慢了'],
getOutbound:['今天发了多少车','昨天出库多少吨','谁家拉走了货','这周出货多少','今天提走多少','今天发运量多少','{C}拉了多少吨','{C}提了多少'],
getMargin:['各规格毛利怎么样','哪个业务经理毛利率最低','谁没开单','按客户算毛利','毛利排行'],
getSales:['客户都买了什么','每个客户的成交','销量排名','卖得最好的规格','成交均价多少'],
getCustChange:['新增了几个客户','哪些老客户很久没下单','客户流失情况','客户数变化'],
getLowSales:['哪些单卖得比指导价低','有没有低价卖的单','卖低了的单子有哪些'],
getPriceSim:['涨价50块毛利变多少','如果降20块毛利多少','调价后毛利会变多少'],
getApprovals:['有什么要我批的','待我审批的有哪些','等我办的有哪些','超时没批的有哪些'],
getVehicleTrips:['这辆车跑了几趟','晋A12345的趟次','磅单查一下'],
getMillStock:['建龙厂库存多少','钢厂库里有多少','厂库还有多少货'],
getMarketRef:['外面行情怎么样','期货今天涨还是跌','太原市场价多少','参考行情'],
getShipTrend:['各规格月度出货趋势','去年同月出货多少','出货同比怎么样','预付流入多少'],
getFunnel:['提计划到结算的漏斗','哪个环节卡得最多'],
getReconEx:['对账有没有异常','账实对不上的有哪些','库房差异记录'],
getApprovalStats:['审批平均多久','谁的计划被退回最多','批得慢不慢'],
getShipShift:['近几周出货异动','有什么备货提示','出货量在下滑吗'],
getMyPlans:['我的计划进度','我提的计划到哪了'],
draftPlan:['帮我提个计划','拟一个提货计划','给{C}提个计划'],
getMySales:['我的客户销售排行','我名下客户卖了多少'],
getDaily:['今天有什么提示','今日提醒','晨会先看什么']
};
const fs = require('fs'), path = require('path');
const MUT = process.env.D8120_MUT || '';
const SELF = 'cloudfunctions/ai/toolsel.js';
const MUTS = {
  addoff: [SELF, "Object.keys(ADD0).forEach(n => { KW0[n] = X(KW0[n], ADD0[n]); });", ''],
  noise_chat: [SELF, "getOutbound: '拉了|拉多少|提走|拿走'", "getOutbound: '拉了|拉多少|提走|拿走|你好|谢谢'"],
  noise_wide: [SELF, "getApprovals: '要我(?:批|审|办)|我(?:要|该|得|来)批|该我批'", "getApprovals: '要我(?:批|审|办)|我(?:要|该|得|来)批|该我批|有什么'"]
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    return t.split(m[1]).join(m[2]);
  };
  require('./load');
  const Module = require('module'), p = path.join(__dirname, '..', m[0]);
  const src = fs.readFileSync(p, 'utf8'); const mod = new Module(p, module); mod.filename = p; mod.paths = Module._nodeModulePaths(path.dirname(p)); mod._compile(src, p); mod.loaded = true; require.cache[p] = mod;
}
require('./load');
const asst = require('../cloudfunctions/ai/assistant.js');
const SEL = require('../cloudfunctions/ai/toolsel.js');
const ROLES = ['boss', 'admin', 'sales', 'purchase', 'keeper'];
const fill = q => q.replace('{C}', '宏达商贸').replace('{S}', '螺纹25');
let bad = 0; const fails = [];
const ok = (c, m) => { if (!c) { bad++; fails.push(m); } };
console.log('\n【d8120】问197-r2 选工具补词：工具 × 同义说法，程序判标准答案');
ok(SEL.CAP === 3000, 'CAP 必须仍是 3000（现 ' + SEL.CAP + '）');
// A 同义说法全中
let n = 0, miss = 0; const missTools = new Set();
Object.keys(TABLE).forEach(tool => ROLES.forEach(role => {
  const tl = asst.toolsFor(role); if (!tl.some(t => t.name === tool)) return;
  TABLE[tool].forEach(q0 => {
    const q = fill(q0); n++;
    const s = SEL.create(role, tl, q, []);
    if (!s.vis.has(tool)) { miss++; missTools.add(tool); ok(false, role + '「' + q + '」没展开 ' + tool); }
  });
}));
ok(n >= 700, '出题数不足 700（现 ' + n + '），不许缩题');
ok(Object.keys(TABLE).length >= 50, '覆盖工具不足 50 个（现 ' + Object.keys(TABLE).length + '）');
// B1 补词串到别的工具
let cross = 0;
Object.keys(TABLE).forEach(a => TABLE[a].forEach(q0 => {
  const q = fill(q0);
  Object.keys(SEL.ADD0 || {}).forEach(b => {
    if (b === a) return;
    if (a === 'getOutbound' && b === 'getCustOverview') return;   // 点名客户问拿货量：全貌与出库并存（考卷 L020／L021 期望全貌，D202 期望出库）
    if (new RegExp(SEL.ADD0[b]).test(q)) { cross++; ok(false, '串词：「' + q + '」（' + a + '）命中补词 ' + b); }
  });
}));
// B2 闲聊不展开任何非常驻工具
const CHAT = ['你好', '谢谢', '讲个笑话', '明天会下雨吗', '你是谁', '帮我想个名字', '一加一等于几', '早上好', '辛苦了', '再见'];
let chatBad = 0;
ROLES.forEach(role => { const tl = asst.toolsFor(role); CHAT.forEach(q => {
  const s = SEL.create(role, tl, q, []); const res = (SEL.RESIDENT[role] || []).concat(['queryMetric']);
  const extra = Array.from(s.vis).filter(x => res.indexOf(x) < 0);
  if (extra.length) { chatBad++; ok(false, role + '闲聊「' + q + '」误展开 ' + extra.join('、')); }
}); });
fails.slice(0, 30).forEach(f => console.log('  ❌ ' + f));
if (fails.length > 30) console.log('  …另 ' + (fails.length - 30) + ' 条');
console.log('  共 ' + n + ' 句，没展开 ' + miss + ' 句，涉及 ' + missTools.size + ' 个工具；串词 ' + cross + ' 处；闲聊误展开 ' + chatBad + ' 处');
if (MUT) { console.log(bad ? '\n❌ （反证 ' + MUT + '）有 ' + bad + ' 项不过' : '\n✅ 反证 ' + MUT + ' 没抓到'); process.exit(bad ? 1 : 0); }
console.log(bad ? '\n❌ d8120 有 ' + bad + ' 项不过' : '\n✅ d8120 全部通过：' + n + ' 句期望工具全展开，串词 0，闲聊误展开 0');
process.exit(bad ? 1 : 0);
