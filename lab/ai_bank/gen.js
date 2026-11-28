// -*- coding: utf-8 -*-
// 问197-6 · 问法生成器：规格（alias.js 的 SPEC_ALIAS 全部叫法）× 时间词 × 岗位 × 问法模板，内存里生成，不落大文件。
// 期望工具由本文件的「意图→工具」表给出（与 toolsel 的词表无关）；数字标准答案在实验室桩数据上由程序算：
//   采购价＝指导价−103（价差 103＝93 运费＋10 让价）；出库吨数＝闻喜库填数合计（一切出库以闻喜库所填为准）；毛利＝FIFO（先入先出）。
// 用法：const g = require('./gen'); g.generate({ seed: 1031 }) → { items, stub }
const alias = require('../../cloudfunctions/ai/alias.js');

const TIMES = ['今天', '昨天', '本周', '上周', '本月', '上月', '今年', '最近', '这几天'];
const ROLES = ['boss', 'admin', 'sales', 'purchase', 'keeper'];
// 意图：模板里 {s}＝规格叫法，{t}＝时间词；工具＝应当展开的工具；needTime＝句子里必须有时间词
const INTENTS = [
  { k: '库存', tools: ['getStock'], t: ['{s}{t}还有多少库存', '{t}{s}库存多少吨', '{s}{t}在库多少'] },
  { k: '指导价', tools: ['getPrices'], t: ['{s}{t}指导价多少', '{t}{s}今天挂牌价多少', '{s}{t}报价多少'] },
  { k: '采购价', tools: ['getPurchasePrice'], roles: ['boss', 'admin', 'purchase'], t: ['{s}{t}采购价多少', '{t}{s}进价是多少'] },
  { k: '走势', tools: ['getPriceHistory'], t: ['{s}{t}价格涨跌', '{s}{t}涨了还是跌了', '{s}{t}价格走势'] },
  { k: '出库', tools: ['getOutbound'], noTools: ['getArrivals'], t: ['{t}{s}发了多少', '{t}{s}出库多少吨', '{t}{s}拉走几车'] },
  { k: '到货', tools: ['getArrivals'], noTools: ['getOutbound'], t: ['{t}{s}到了几车', '{t}{s}到货多少', '{t}{s}入库多少'] },
  { k: '毛利', tools: ['getMargin'], roles: ['boss', 'admin'], t: ['{t}{s}毛利多少', '{t}{s}赚了多少', '{t}{s}利润多少'] },
  { k: '成交', tools: ['getSales'], t: ['{t}{s}成交多少', '{t}{s}卖了多少'] },
  { k: '保本', tools: ['getBreakeven'], t: ['{s}保本价多少', '{s}这个价能不能卖'] },
  { k: '待开票', tools: ['getDocStatus'], t: ['{t}{s}还有几单没开票', '我名下待开票多少单'] },
  { k: '额度', tools: ['getCredit'], roles: ['boss', 'admin'], t: ['{t}{s}预付额度还剩多少', '额度余额多少'] },
  { k: '断货', tools: ['getRunout'], t: ['{s}还能卖几天', '{s}够卖几天'] }
];

// 小随机数（固定种子，可复现）
const rng = seed => { let x = (seed >>> 0) || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; };

// 实验室桩数据：每个规格一个指导价、两批入库（FIFO 用）、两张出库单（闻喜库填数）
function stubData(seed) {
  const r = rng(seed), specs = Object.keys(alias.SPEC_ALIAS), stub = {};
  specs.forEach(sp => {
    const guide = 3200 + Math.floor(r() * 400);
    const lots = [{ t: 20 + Math.floor(r() * 30), cost: guide - 103 - Math.floor(r() * 40) }, { t: 20 + Math.floor(r() * 30), cost: guide - 103 + Math.floor(r() * 40) }];
    const outs = [{ planT: 10 + Math.floor(r() * 10), filledT: 8 + Math.floor(r() * 10) }, { planT: 5 + Math.floor(r() * 10), filledT: 5 + Math.floor(r() * 10) }];
    // 问197-3 补：出库单带日期（距今天数）与结算／开票状态；第三张是 14 天外的老出库；pend＝领导还没批的出库单（有闻喜库填数也不核减）；voidedLot＝作废入库单（不进在库、不进已用额度）
    outs.forEach((o, i) => { o.dayAgo = i === 0 ? Math.floor(r() * 3) : 3 + Math.floor(r() * 10); o.settled = r() < 0.7; o.invoiced = o.settled && r() < 0.4; o.approved = true; });
    outs.push({ planT: 3, filledT: 2 + Math.floor(r() * 5), dayAgo: 20 + Math.floor(r() * 20), settled: true, invoiced: true, approved: true });
    const pend = [{ planT: 6 + Math.floor(r() * 5), filledT: 4 + Math.floor(r() * 5), dayAgo: 1, settled: false, invoiced: false, approved: false }];
    const voidedLot = { t: 15 + Math.floor(r() * 10), cost: guide - 103, voided: true };
    stub[sp] = { guide, lots, outs, pend, voidedLot, sellPrice: guide + 20 };
  });
  stub.__fund = { limit: 9000000000 + Math.floor(r() * 500000000) };   // 公司预付额度（元）；已用＝全部规格未作废入库采购额之和（销售额、应收一律不进）
  return stub;
}
const r3 = n => Math.round(n * 1000) / 1000;
// 标准答案
const answers = {
  purchasePrice: d => d.guide - 103,                                // 指导价−103
  outboundTons: d => r3(d.outs.reduce((a, o) => a + o.filledT, 0)),   // 闻喜库填数为准，不看计划吨
  // 核减只认领导批过的出库单（d.outs 全是已批；d.pend 未批，不减）
  stockTons: d => r3(d.lots.reduce((a, l) => a + l.t, 0) - d.outs.filter(o => o.approved).reduce((a, o) => a + o.filledT, 0)),   // 问197-3：在库＝入库合计−闻喜库填数合计（桩数据里出库都视为已审批核减）
  fifoMargin: d => {                                                 // 先入先出：按入库先后消耗批次，出库吨数＝闻喜库填数合计
    let left = d.outs.reduce((a, o) => a + o.filledT, 0), m = 0;
    d.lots.forEach(l => { const u = Math.min(left, l.t); m += u * (d.sellPrice - l.cost); left -= u; });
    return r3(m);
  }
};
answers.billCount = d => d.outs.concat(d.pend).filter(o => o.settled && !o.invoiced).length;   // 待开票＝已结算未开票（未批的不算）
answers.billCountAll = stub => Object.keys(stub).filter(k => k !== '__fund').reduce((a, k) => a + answers.billCount(stub[k]), 0);
answers.runoutDays = d => { const o14 = d.outs.filter(o => o.approved && o.dayAgo <= 13).reduce((a, o) => a + o.filledT, 0); return o14 > 0 ? Math.round(answers.stockTons(d) / (o14 / 14)) : 0; };   // 在库÷近14天日均出库
answers.fundLeft = stub => { const used = Object.keys(stub).filter(k => k !== '__fund').reduce((a, k) => a + stub[k].lots.reduce((b, l) => b + l.t * 1000 * l.cost, 0), 0); return Math.round((stub.__fund.limit - used) * 100) / 100; };   // 额度余额（元）＝额度−入库采购额
const ANS = { 断货: d => answers.runoutDays(d), 待开票: (d, st) => answers.billCountAll(st), 额度: (d, st) => answers.fundLeft(st),  库存: d => answers.stockTons(d), 采购价: d => answers.purchasePrice(d), 出库: d => answers.outboundTons(d), 毛利: d => answers.fifoMargin(d) };

function generate(opt) {
  opt = opt || {}; const seed = opt.seed || 1031, stub = stubData(seed), items = [];
  const toolsOf = opt.toolsOf || (() => null);   // role → 该岗位全部工具名（缺省不过滤）
  Object.keys(alias.SPEC_ALIAS).forEach(main => {
    const names = [main].concat(alias.SPEC_ALIAS[main]);
    names.forEach((s, si) => {
      TIMES.forEach((t, ti) => ROLES.forEach(role => INTENTS.forEach((it, ii) => {
        if (it.roles && it.roles.indexOf(role) < 0) return;
        const all = toolsOf(role);
        if (all && !it.tools.every(x => all.indexOf(x) >= 0)) return;
        // 每个（规格叫法×时间×岗位×意图）轮换一个模板，保证模板都出现且总量够大
        const tpl = it.t[(si + ti + ii) % it.t.length];
        const q = tpl.replace('{s}', s).replace('{t}', t);
        const ans = ANS[it.k] ? ANS[it.k](stub[main], stub) : null;
        items.push({ 岗位: role, 意图: it.k, 规格: main, 问句: q, 期望: it.tools, 不应展开: it.noTools || [], 答: ans });
      })));
    });
  });
  return { items, stub };
}
module.exports = { generate, stubData, answers, TIMES, ROLES, INTENTS };
