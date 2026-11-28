// -*- coding: utf-8 -*-
// 问094-8：统一半屏数据层 + 服务端 detail 不封存 / 单位领导到分 / qReportInsight 闸
const assert = require('assert');
const fs = require('fs');
const DT = require('../miniprogram/pages/report/detail.js');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ✅ ' + m); };
const r = { ready: true, summary: { grossFen: 123456, saleFen: 1000000, cogsFen: 876544, fundingFen: 1000, afterFundingFen: 122456, quantityMilli: 12345, pendingMilli: 500 },
  comparison: { grossFen: 100000, saleFen: 900000, cogsFen: 800000, quantityMilli: 10000 },
  detail: { pendRows: [{ code: 'A1', cust: '甲', pendingMilli: 500 }], customers: [{ customerName: '甲', quantityMilli: 12345, saleFen: 1000000, grossFen: 123456 }] },
  inventory: { quantityMilli: 5000, bookValueFen: 5000000, specs: [] } };
const v = { factors: { cells: [{ id: 'vol', k: '量（元）', v: '+1.00', fen: 100 }, { id: 'price', k: '价（元）', v: '+5.00', fen: -500 }, { id: 'cost', k: '成本（元）', v: '+2.00', fen: 200 }] } };
const g = DT.build(r, v, 'gross');
ok(g && g.seg1.length === 3 && g.seg1[2].v === '+234.56', '毛利半屏三格，差额到分 +234.56');
ok(g.why.mainId === 'price' && /拉低/.test(g.why.main), '主因＝绝对值最大的一格（售价），符号拉低');
ok(DT.build(r, v, 'pend').fold.length === 1, '缺进价或售价半屏逐单一行（问1166 旧：「待核半屏逐单一行」）');
// 问1166 新增：半屏标题、两格标签、逐单表头改写真实缺项，整份半屏数据不得含 待核／磅差／‰
const pd = DT.build(r, v, 'pend');
ok(pd.title === '缺进价或售价吨' && pd.seg1[0].k === '缺进价或售价（吨）' && pd.seg1[0].v === '0.500' && pd.foldHead[2] === '缺进价或售价（吨）' && !/待核|磅差|‰/.test(JSON.stringify(pd)), '缺进价或售价半屏：标题、标签、逐单表头照新口径，且无 待核／磅差／‰');
ok(DT.build(r, v, 'fund') === null, '没有 fundDetail（单位领导）不出额度半屏');
ok(DT.build(Object.assign({}, r, { ready: false }), v, 'gross') === null, '数据没就绪不出半屏');
const ai = fs.readFileSync(__dirname + '/../cloudfunctions/ai/index.js', 'utf8');
ok(/qReportInsight:\s*\['boss', 'admin'\]/.test(ai) && !/NO_QUOTA = \[[^\]]*'qReportInsight'/.test(ai) && /ctx\.noModel = true;\s*return done\(Object\.assign\(base, \{ source: 'ai', cached: false/.test(ai), 'qReportInsight 仅 boss/admin、进额度表（不在 NO_QUOTA），读缓存 ctx.noModel = true 退还占位（10-25 Fable 裁）');
ok(/unitScope\(me\)\) return fail\('没有权限，请联系运维开通'\)/.test(ai.split('qReportInsight: async')[1].slice(0, 700)), '单位领导被拒');
const wr = fs.readFileSync(__dirname + '/../cloudfunctions/api/weeklyreport.js', 'utf8');
const wsl = fs.readFileSync(__dirname + '/../cloudfunctions/api/weeklyseal.js', 'utf8');
ok((wsl.match(/delete report\.detail/g) || []).length >= 2, '封存前删 detail（两处）');
ok(fs.readFileSync(__dirname + '/../cloudfunctions/ai/weeklyreport.js', 'utf8') === wr, 'ai 与 api 两份 weeklyreport.js 逐字一致');

// ===== 问094-8-08 并半屏：只剩一套、两本账、批完后在库、单位领导不漏外单位 =====
const rx = Object.assign({}, r, { inventory: { quantityMilli: 5000, approvingMilli: 2000, afterApprovalMilli: 3000, bookValueFen: 5000000, specs: [{ specKey: 'A', quantityMilli: 5000, valueFen: 5000000 }] }, specs: [{ specKey: 'A', grossFen: 123456, fundingFen: 1000 }] });
const lg = DT.build(rx, v, 'ledger');
ok(lg && lg.seg1.map(x => x.v).join('|') === '1,234.56|1,224.56|−10.00', '两本账三格：FIFO 1,234.56｜保本价 1,224.56｜差额 −10.00');
ok(Number(lg.seg1[0].v.replace(/,/g, '')) - Number(lg.seg1[1].v.replace(/,/g, '')) === 10 && /全是资金成本/.test(lg.why.main) && !/库龄加价/.test(JSON.stringify(lg)), '两本账只差资金成本一次，没有库龄加价');
const sk = DT.build(rx, v, 'stock');
ok(sk.seg1.length === 3 && sk.seg1[1].k === '批完后在库（吨，预计）' && sk.seg1[1].v === '3.000' && sk.line === undefined && !/待审批提货计划/.test(JSON.stringify(sk)), '在库半屏有「批完后在库（预计）」3.000＝5.000−2.000');
const ux = JSON.parse(JSON.stringify(rx)); delete ux.inventory.afterApprovalMilli; delete ux.inventory.approvingMilli;
const sku = DT.build(ux, v, 'stock');
ok(sku.seg1.length === 2 && !/批完后|待审批/.test(JSON.stringify(sku)), '单位领导没有批完后在库字段时不出该格也不漏待审批吨');
const wrs = fs.readFileSync(__dirname + '/../cloudfunctions/api/weeklyreport.js', 'utf8');
ok(/inv\.approvingMilli = q\.inScope \? undefined/.test(wrs) && /inv\.afterApprovalMilli = q\.inScope \? undefined/.test(wrs), '服务端单位领导不返回待审批吨（全库合计会漏外单位）');
const ULC = JSON.stringify(DT.build(Object.assign({}, rx, { detail: { pendRows: [], customers: [{ customerName: '本单位客户', quantityMilli: 1000, saleFen: 10, grossFen: 1 }] } }), v, 'gross')) + JSON.stringify(sku);
ok(!/外单位客户/.test(ULC), '单位领导返回里不含外单位客户名（入参里本就没有外单位行，半屏层不凭空生成）');
const idx = fs.readFileSync(__dirname + '/../miniprogram/pages/report/index.js', 'utf8');
const wxml = fs.readFileSync(__dirname + '/../miniprogram/pages/report/index.wxml', 'utf8');
ok(!/specOpen|mgrOpen|nsOpen|fxOpen/.test(idx + wxml), '老的四套半屏入口已并掉（specOpen/mgrOpen/nsOpen/fxOpen 全无）');
ok(!/<sheet[^>]*wx:if="\{\{(fx|ns)/.test(wxml) && /dtOpen/.test(wxml), 'wxml 无 fx/ns 独立半屏，入口统一走 dtOpen');
ok(/k: '批完后（吨）'/.test(idx) && /'毛利（元，未扣资金）'/.test(idx), '首页标签：批完后（吨）、毛利（元，未扣资金）');
// 反证：把同一份输入的资金成本改成 0，差额必须变；把 inScope 守卫抹掉，守卫断言必须失败
const lg0 = DT.build(Object.assign({}, rx, { summary: Object.assign({}, rx.summary, { fundingFen: 0, afterFundingFen: 123456 }) }), v, 'ledger');
ok(lg0.seg1[2].v !== lg.seg1[2].v && /^[+−]?0\.00$/.test(lg0.seg1[2].v), '反证：资金成本为 0 时差额为 0.00，不是写死的 −10.00');
ok(!/inv\.approvingMilli = q\.inScope \? undefined/.test(wrs.replace('q.inScope ? undefined : ', '')), '反证：抹掉单位领导守卫后守卫断言会失败');
ok(DT.build(Object.assign({}, rx, { inventory: Object.assign({}, rx.inventory, { afterApprovalMilli: 3000 }) }), v, 'stock').seg1.length === 3 && sku.seg1.length === 2, '反证：有无批完后字段，格数 3 与 2 不同');
// ===== 08-03：额度占用逐入库单（FIFO 层，仅公司领导与运维）；规格三因素 =====
const rf = JSON.parse(JSON.stringify(rx));
rf.detail.fundDetail = { usedFen: 3000000, limitFen: 10000000, occupancyPct: 30, specs: [{ specKey: 'A', quantityMilli: 5000, valueFen: 5000000 }] };
rf.inventory.fifoLayers = { n: 3, rows: [{ specKey: 'A', batch: 'JH-1001-01', date: '2026-10-01', leftMilli: 2000, leftFen: 2000000 }, { specKey: 'A', batch: 'JH-1002-01', date: '2026-10-05', leftMilli: 1000, leftFen: null }], rest: { n: 1, leftMilli: 500, leftFen: 500000, unpricedMilli: 0 } };
const fd = DT.build(rf, v, 'fund');
ok(fd.foldTitle === '逐入库单' && fd.fold.length === 3 && fd.fold[0].join('|') === 'JH-1001-01|10-01|2.000|2.000|20.00', '额度占用逐入库单：单号｜入库日｜吨｜货值｜占用 20.00%');
ok(fd.fold[1][3] === '—' && fd.fold[1][4] === '—' && /^更早 1 层/.test(fd.fold[2][0]) && fd.fold[2][4] === '5.00', '未计价层不编数，更早层合并一行 5.0%');
const fn = DT.build(Object.assign({}, rf, { inventory: Object.assign({}, rf.inventory, { fifoLayers: undefined }) }), v, 'fund');
ok(fn.foldTitle === '按规格', '旧封存没有层明细退回按规格');
ok(DT.build(Object.assign({}, rf, { detail: Object.assign({}, rf.detail, { fundDetail: undefined }) }), v, 'fund') === null, '没有 fundDetail（单位领导）不出额度半屏，也就不泄漏层明细');
ok(/fifoLayers: inScope \? undefined : layersOf\(pool\)/.test(wrs), '服务端 fifoLayers 单位领导不给');
console.log('通过 ' + n + ' 项');
