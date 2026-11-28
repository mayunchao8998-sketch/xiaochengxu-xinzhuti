// d268 · 定价技术修正（施工单 docs/定价技术修正-施工单-20260924.md 第三节 ①～⑫；2026-09-24 代码）
// 舍入同源、合计先舍后加、已结算回填、导出取价、附件录入人、负吨订正笔、超计划比计划吨、台账分组、均价同源、审批页取价失败、预付分批冲抵
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const R0 = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const R = R0;
const XLSX = require('xlsx-js-style');
const { load, stub, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const exFn = load('cloudfunctions/export/index.js');
const M = require('./mpreq');
const P = M.u('utils/price.js');
const KPI = M.u('utils/kpi.js');
// salebill.js 顶上 require 了 xls.js → user.js（要 wx），这里只抠出 money / calc 两个纯函数来跑，price.js 用正本
const SBsrc = R0('miniprogram/utils/salebill.js');
const SB = new Function('require', SBsrc.match(/function money\(v\) \{[^\n]*\}/)[0] + '\n' + SBsrc.slice(SBsrc.indexOf('function calc(rows) {'), SBsrc.indexOf('\n}\n', SBsrc.indexOf('function calc(rows) {')) + 3) + '\nreturn { calc: calc };')(function (p) { return /cents\.js$/.test(p) ? M.u('utils/cents.js') : P; });   // 206（bb3c4d3）起 calc 也引 cents.js
const FB = M.u('utils/fundbatch.js');
const AIC = require('../cloudfunctions/ai/core.js');

let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const near = (a, b, e) => Math.abs(Number(a) - Number(b)) < (e || 0.0051);

const files = {};
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const readX = (r) => {
  const wb = XLSX.read(files[String(r.fileID || '').replace('cloud://lab/', '')], { type: 'buffer' });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
};

function seedUsers() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-k', _openid: 'o-k', name: '张库管', role: 'keeper', status: 'active' },
    { _id: 'u-b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active' },
    { _id: 'u-s', _openid: 'o-s', name: '王业务', role: 'sales', status: 'active' }
  ];
  S.plans = []; S.requests = []; S.counters = []; S.prices = []; S.orders = [];
}

(async () => {
  console.log('【d268】定价技术修正');

  console.log('\n① 舍入同源（30.005 × 2855）');
  const x = 30.005 * 2855;
  ok(P.r2(x) === 85664.28, '正本 r2 = 85,664.28');
  ok(Number(x.toFixed(2)) === 85664.27, '反证：toFixed(2) 会得 85,664.27（所以不许再用）');
  ['cloudfunctions/api/price.js', 'cloudfunctions/export/price.js', 'cloudfunctions/dailyExportMail/price.js', 'cloudfunctions/ai/price.js']
    .forEach(f => ok(R(f) === R('miniprogram/utils/price.js'), f + ' 与正本逐字一致'));
  ok(require('../cloudfunctions/api/price.js').r2(x) === 85664.28 && AIC.r2(x) === 85664.28, '服务端、AI 用的 r2 同一个数');
  ok(/function n2\(v\) \{ return require\('\.\/price\.js'\)\.r2\(v\); \}/.test(R('cloudfunctions/export/index.js')), '导出表 n2 走镜像 r2');
  ok(/if \(d === 2\) return r2\(n\)/.test(R('cloudfunctions/dailyExportMail/brief.js')), '日报两位舍入走镜像 r2');
  ok(/c2 = r2|r2\(/.test(R('miniprogram/utils/kpi.js')), '看板利润 kpi 走正本 r2');
  // 2026-09-25 审核 5g-8：settle 镜像 price.js 正本，money2 就是正本 r2（不再本地抄一个）
  const money2 = require('../cloudfunctions/settle/price.js').r2;
  ok(/const money2 = require\('\.\/price\.js'\)\.r2;/.test(R('cloudfunctions/settle/index.js')) && R('cloudfunctions/settle/price.js') === R('miniprogram/utils/price.js') && money2(x) === 85664.28 && money2(-1.005) === -1.01, '结算回填 money2 = 镜像正本 r2（85,664.28；负数对称）');

  console.log('\n② 合计先舍后加（三行各正好半分）');
  const rows = [1, 2, 3].map(() => ({ wText: '1.001', pText: '1005' }));
  const c = SB.calc(rows);
  const perRow = P.r2(1.001 * 1005);
  ok(perRow === 1006.01, '每行到分 1,006.01');
  ok(String(c.saleAmt).replace(/,/g, '') === (perRow * 3).toFixed(2), '确认框合计 = 逐行到分再相加 = ' + c.saleAmt);
  ok(/合计 = 逐行先到分/.test(R('cloudfunctions/api/index.js')), '服务端 totalsOf 注明同一口径');
  const addJs = R('miniprogram/pages/add/index.js');
  ok(/totalSale = items\.reduce\(\(s, i\) => r2\(s \+ i\.saleAmount\), 0\)/.test(addJs), '录出库页合计也是逐行到分再相加');

  console.log('\n③ 已结算回填（settle）');
  const st = R('cloudfunctions/settle/index.js');
  ok(/it\.costAmount = sg \* money2\(fw \* Number\(it\.costPrice\)\); it\.amountFilled = true;/.test(st), '有单价缺含税金额 → r2(吨 × 单价) 补、记 amountFilled');
  ok(/Number\(x\.row\.amountNoTax\) !== 0\)\)/.test(st), '只有不含税金额的行不再整行拒');

  console.log('\n④ 导出取价认节假日');
  const ex = R('cloudfunctions/export/index.js');
  ok(/function priceOf\(prices, spec, date\) \{ return PRICE\.priceOf\(prices, spec, date\); \}/.test(ex) && /const PRICE = require\('\.\/price\.js'\)/.test(ex) && !/function isWeekend/.test(ex), '导出不再自带取价，priceOf 只转给镜像正本（含节假日、补班日）');
  ok(R('cloudfunctions/export/holiday.js') === R('miniprogram/utils/holiday.js'), '导出带节假日表（与正本逐字一致）');

  console.log('\n⑤ 指导价附件录入人');
  ok(/by: String\(d\.byName \|\| d\.operator \|\| d\.by \|\| ''\)/.test(R('cloudfunctions/dailyExportMail/prices.js')), '附件录入人先读服务端存的 byName');
  ok(/byName: me\.name, createTime: now, mirrorOf/.test(R('cloudfunctions/api/index.js')), '服务端存价写的就是 byName');

  console.log('\n⑥ 负吨订正笔（入 30、出 10、出库订正 −2 → 在库 22）');
  const od6 = [
    { _id: 'I', mode: 'in', date: '2026-09-01', code: 'RK1', items: [{ spec: 'Φ12×9000', weight: 30, settled: true, costPrice: 3000, costAmount: 90000 }] },
    { _id: 'O', mode: 'out', wxStatus: 'done', date: '2026-09-05', code: 'TH1', items: [{ spec: 'Φ12×9000', weight: 10, salePrice: 3300 }] },
    // 2026-10-09 晚 Codex 必修②（审核改）：线上订正单都带 correctsCode 指回原单（api 批准追加订正），样例补上；按原单并回走账
    { _id: 'F', mode: 'out', wxStatus: 'done', date: '2026-09-06', code: 'TH1-订正', correctsCode: 'TH1', items: [{ spec: 'Φ12×9000', weight: -2, salePrice: 3300 }] }
  ];
  const rem = P.stockRemain(od6, []);
  ok(near(rem['Φ12×9000'].weight, 22, 0.001) && near(rem['Φ12×9000'].cost, 66000), '取价正本 stockRemain：22 吨 / 66,000');
  // 找不到原单的负吨：实物照回 22 吨，回来的 2 吨成本不明不凭空按均价生成（20 吨 × 3000＝60,000，未计价 2、待核 2）
  const remO = P.stockRemain(od6.slice(0, 2).concat([Object.assign({}, od6[2], { correctsCode: '' })]), [])['Φ12×9000'];
  ok(near(remO.weight, 22, 0.001) && near(remO.cost, 60000) && near(remO.unpricedW, 2, 0.001) && near(remO.corrPendW, 2, 0.001), '无原单号负吨：22 吨 / 60,000、未计价 2、待核 2');
  const ai6 = AIC.stockBySpec(od6, [], '2026-09-10');
  ok(ai6['Φ12×9000'] && near(ai6['Φ12×9000'].bal, 22, 0.001) && near(ai6['Φ12×9000'].avg, 3000), 'AI 保本价：在库 22、均价 3,000');
  // 2026-09-25 审核 5g-7：AI 保本价和取价正本同一份数据、结果相等（入库侧负数订正、有没价的吨都在里面）
  { const od7 = [
      { _id: 'a', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ14×9000', weight: 10, settled: true, costPrice: 3000, costAmount: 30000 }] },
      { _id: 'b', mode: 'in', date: '2026-09-03', items: [{ spec: 'Φ14×9000', weight: 6, settled: true, costPrice: 3100, costAmount: 18600 }] },
      { _id: 'c', mode: 'in', date: '2026-09-04', items: [{ spec: 'Φ14×9000', weight: -2, settled: true, costPrice: 3000, costAmount: 0 }] },
      { _id: 'd', mode: 'in', date: '2026-09-05', items: [{ spec: 'Φ14×9000', weight: 3 }] },
      { _id: 'e', mode: 'out', wxStatus: 'done', date: '2026-09-06', items: [{ spec: 'Φ14×9000', weight: 4 }] }];
    const rm = P.stockRemain(od7, [])['Φ14×9000'], ai = AIC.stockBySpec(od7, [], '2026-09-10')['Φ14×9000'];
    ok(ai && rm && ai.bal === rm.weight && ai.avg === P.r2(rm.cost / rm.pricedW) && near(ai.noPriceW, Math.max(0, rm.weight - rm.pricedW), 0.001),
      '5g-7 AI 保本价和取价正本同一份数据结果相等（在库 ' + (ai && ai.bal) + ' / ' + rm.weight + '，均价 ' + (ai && ai.avg) + ' / ' + P.r2(rm.cost / rm.pricedW) + '）'); }
  const sfc = exFn._t.sfcRows(od6, [], '2026-09-01', '2026-09-30');
  const sfcTxt = JSON.stringify(sfc.rows);
  ok(sfcTxt.indexOf('22') >= 0 && !(sfc.over && sfc.over['Φ12×9000'] > 0), '收发存：负数出库照扣（期末 22、不挂超出）');
  ok(/if \(!w\) return/.test(R('miniprogram/pages/inventory/index.js')), '库存页不再跳负吨');

  console.log('\n⑦ 超计划比计划吨（计划 30，实发 30.8，单据总吨已是 30.8）');
  seedUsers();
  S.orders = [
    { _id: 'IN1', mode: 'in', voided: false, verified: true, date: '2026-09-01', totalWeight: 100, items: [{ spec: 'Φ12×9000', weight: 100, pieces: 50 }] },
    { _id: 'O1', mode: 'out', wxStatus: 'done', voided: false, exported: true, wbRequired: true, wbDone: true, date: '2026-09-12', code: 'SJTH-202609-050',
      party: '西安五创', truck: '晋M12345', salesManager: '王业务', salesOpenid: 'o-s', totalWeight: 30.8, totalPieces: 15,
      warehouseBills: [{ truck: '晋M12345', rows: [{ spec: 'Φ12×9000', weight: 30.8, pieces: 15 }], by: '张库管', at: new Date() }],
      items: [{ spec: 'Φ12×9000', weight: 30.8, planWeight: 30, pieces: 15, truck: '晋M12345', salePrice: 3300 }] }
  ];
  as('o-k');
  let r = await api.main({ action: 'keeperConfirmBill', id: 'O1', rows: [{ spec: 'Φ12×9000', weight: 30.8, pieces: 15 }] });
  const o1 = S.orders.find(o => o._id === 'O1');
  ok(r.ok && (o1.actualAlerts || []).some(t => /比计划多拉 0\.800 吨/.test(t)), '库管确认时提醒超计划 0.8 吨：' + (o1.actualAlerts || []).join('；'));

  console.log('\n⑧ 台账分组（Φ12×9000 / φ12x9000 合成一行，均价到分）');
  seedUsers();
  S.orders = [
    { _id: 'A', mode: 'in', voided: false, date: '2026-09-02', code: 'RK-A', items: [{ spec: 'Φ12×9000', weight: 10, settled: true, costPrice: 3001, costAmount: 30010 }] },
    { _id: 'B', mode: 'in', voided: false, date: '2026-09-03', code: 'RK-B', items: [{ spec: 'φ12x9000', weight: 20, settled: true, costPrice: 3002.5, costAmount: 60050 }] }
  ];
  as('o-b');   // 2026-10-10 M 路 K-5：库管导台账不带均价，均价核对改用公司领导
  r = await exFn.main({ type: 'ledger', start: '2026-09-01', end: '2026-09-30' });
  const la = r.ok ? readX(r) : [];
  const lrows = la.filter(x => typeof x[0] === 'number');
  const avg8 = P.r2(90060 / 30);
  ok(r.ok && lrows.length === 1 && near(lrows[0][3], 30, 0.001), '两种写法合成一行、入库 30 吨（' + lrows.length + ' 行）');
  // 问502：问448/496 起台账不再有在库均价，分组行「该批进价」留空，进价写在其下按先进先出拆的入库批次行里；两种写法合成一行的口径不变，批次进价逐条到分、采购金额合计 90060 不变
  const brows = la.filter(x => /^　第\d+批$/.test(String(x[1] || '')));
  ok(lrows[0] && lrows[0][7] === '' && near(lrows[0][8], 90060, 0.001), '分组行不再带均价（该批进价留空）、本期采购金额合计 90060（得 ' + (lrows[0] || [])[7] + '／' + (lrows[0] || [])[8] + '）');
  ok(brows.length === 2 && brows[0][7] === 3001 && brows[1][7] === 3002.5 && near(brows[0][11] + brows[1][11], 30, 0.001), '入库批次行按先进先出拆开：该批进价 3001、3002.5（得 ' + brows.map(x => x[7]).join('、') + '）');

  console.log('\n⑨ 均价同源');
  // 2026-10-03 V1-2（C3）口径改：经营报告出库成本改先进先出，不再引 avgAsOf；改判「引 shared/fifo 引擎＋kpi.fifoWin、不再自算均价」（期望值随口径改，已报审核）
  // 10-04 18 号周报新页：FIFO 改在服务端 qWeeklyReport 跑（api/fifo.js 的 fifoBuild，成本取 api/price.js lineCost），页面不再自算均价或 FIFO
  ok(/FIFO\.fifoBuild\(orders, \(i, o\) => PRICE\.lineCost\(/.test(R('cloudfunctions/api/weeklyreport.js')) && !/avgAsOf\(/.test(R('cloudfunctions/api/weeklyreport.js')) && !/fifoBuild|fifoWin|avgAsOf|lineCost/.test(R('miniprogram/pages/report/index.js')), '经营报告由服务端 FIFO 出成本（V1-2 起不再按均价），页面不自算');
  // 2026-10-03 审核返修建议 9 判据改（口径变化，V1-2 起日报成本走先进先出）：原判「日报引 kpi.avgAsOf」只碰上导出用的 avgAsOf 包装，不证成本口径；改判日报出库成本引 shared/fifo＋kpi.fifoWin
  // 2026-10-11 审核（终审修复后判据对齐）：P1-3 后日报经 kpi.fifoPeriod 取引擎（里头仍是 shared/fifo 的 fifoBuild，booking 口径），不再直接调 FF.fifoBuild；判据改认 fifoPeriod，并核 kpi.js 的 fifoPeriod 确实调 FIFO.fifoBuild
  // 2026-10-11 终审 P1-X2：日报改先取 FP（带 ready 状态）再取 FP.R，判据随写法改认 `const FP = …, FR = FP.R`，其余两项（fifoPeriod 调 FIFO.fifoBuild、fifoWin(FR,…)）不变。
  ok(/const FP = KPI\.fifoPeriod\(orders, prices, D, MAIL_BOOK\), FR = FP\.R/.test(R('cloudfunctions/dailyExportMail/brief.js')) && (R('cloudfunctions/dailyExportMail/kpi.js').split('function fifoPeriod')[1] || '').split('\nfunction ')[0].indexOf('FIFO.fifoBuild(') >= 0 && /KPI\.fifoWin\(FR,/.test(R('cloudfunctions/dailyExportMail/brief.js')), '日报出库成本引 shared/fifo＋kpi.fifoWin');
  // 2026-10-03 审核 9938f10 两审查员建议 G（防放水）：上面只验源码里有这两个名字；这里真跑 buildBrief，断言当日 / 累计出库成本那一行是先进先出分层的数，
  //   不是均价×吨——种子：09-01 进 10 吨 3000、09-02 进 10 吨 4000、09-03 出 10 吨 → 先进先出 30000，均价×吨口径 40000（2026-10-11 前 35000）。反证 G1 把出库成本改回 avgAsOf×吨必须红
  const BRF = 'cloudfunctions/dailyExportMail/brief.js';
  const odG = [
    { _id: 'g1', code: 'RK-G1', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ12×9000', weight: 10, settled: true, costPrice: 3000, costAmount: 30000 }] },
    { _id: 'g2', code: 'RK-G2', mode: 'in', date: '2026-09-02', items: [{ spec: 'Φ12×9000', weight: 10, settled: true, costPrice: 4000, costAmount: 40000 }] },
    { _id: 'g3', code: 'CK-G3', mode: 'out', wxStatus: 'done', date: '2026-09-03', items: [{ spec: 'Φ12×9000', weight: 10, salePrice: 5000, saleAmount: 50000 }] }
  ];
  const Mod = require('module');
  const briefOf = mut => {
    const f = path.join(ROOT, BRF); let src = R0(BRF);
    if (mut) { if (src.indexOf(mut.from) < 0) throw new Error('反证锚点没找到：' + mut.from); src = src.split(mut.from).join(mut.to); }
    const m = new Mod(f, module); m.filename = f; m.paths = Mod._nodeModulePaths(path.dirname(f)); m._compile(src, f); return m.exports;
  };
  const gOk = B => { const b = B.buildBrief(odG, [], { fundLimit: 1000000 }, '2026-09-03'); return { pass: near(b.out.cost, 30000) && near(b.cum.cost, 30000) && near(b.out.gross, 20000), b: b }; };
  const g0 = gOk(briefOf(null));
  ok(g0.pass, '日报真跑：当日出库成本 ' + g0.b.out.cost + '、累计 ' + g0.b.cum.cost + '、毛利 ' + g0.b.out.gross + '（先进先出应 30000 / 30000 / 20000，均价×吨口径会是 40000，2026-10-11 前移动加权为 35000）');
  const G1 = { from: 'const outCost = fd.cogs, noCostSpecs = fd.pendSpec;',
    to: 'const _av = avgAsOf(all, prices, D); let outCost = 0; dayOut.forEach(function (o) { (o.items || []).forEach(function (it) { outCost += Number(it.weight || 0) * Number(_av[it.spec] || 0); }); }); const noCostSpecs = fd.pendSpec;' };
  const g1 = gOk(briefOf(G1));
  ok(!g1.pass && near(g1.b.out.cost, 40000), '反证 G1 出库成本改回 avgAsOf×吨 → 判据红（2026-10-11 起均价也是先进先出，剩余层 4000×10＝40000，原移动加权 35000）（得 ' + g1.b.out.cost + '）');
  ok(/require\('\.\/kpi\.js'\)\.avgAsOf/.test(R('cloudfunctions/ai/core.js')), 'AI 经营问答引 kpi.avgAsOf');
  const a1 = KPI.avgAsOf(od6, [], '2026-09-30'), a2 = AIC.avgAsOf(od6, [], '2026-09-30');
  ok(JSON.stringify(a1) === JSON.stringify(a2) && near(a1['Φ12×9000'], 3000), '看板与 AI 同一份数据均价逐规格相等');

  console.log('\n⑩ 审批页取价失败');
  const pa = R('miniprogram/pages/planapprove/logic.js');
  ok(!/fetchPricesFor\(\)\.catch/.test(pa) && !/call\('qOrders', \{\}\)\.catch/.test(pa), '取价、取单据失败不再吞成空（走「加载失败，重试」）');

  console.log('\n⑫ 预付分批冲抵同口径（Y29）');
  const od12 = [
    { _id: 'a', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ12×9000', weight: 10, settled: true, costPrice: 10000, costAmount: 100000 }] },
    { _id: 'b', mode: 'in', date: '2026-09-02', items: [{ spec: 'Φ12×9000', weight: 6, settled: true, costPrice: 10000, costAmount: 60000 }] },
    { _id: 'c', mode: 'in', date: '2026-09-03', items: [{ spec: 'Φ12×9000', weight: -1, settled: true, costPrice: 10000, costAmount: 0 }] }
  ];
  const lc = P.lineCost(od12[2].items[0], '2026-09-03', []);
  ok(lc.amount === -10000, '已结算负数订正行 lineCost = −10,000（得 ' + lc.amount + '）');
  const fu = P.fundUsed(od12, []);
  const al = FB.allocFundBatches([{ date: '2026-08-30', amount: 200000 }], od12, []);
  const lg = FB.fundLedger([{ date: '2026-08-30', amount: 200000 }], od12, []);
  ok(fu === 150000 && al.used === 150000 && near(lg.balance, 50000), 'fundUsed、分批冲抵、额度流水都是 150,000（' + fu + ' / ' + al.used + ' / 余 ' + lg.balance + '）');
  ok(lg.events.some(e => e.label === '提货订正' && e.amount === 10000), '额度流水记一笔「提货订正」+10,000');

  // 2026-09-25 审核 5p 第 45 条：1b 几种录法和正负号冲突要有演练盯着（Codex 第八轮「正 / 负金额录法和单价金额符号冲突都要测」）
  console.log('\n⑫-b 负数订正行录法与冲突（审核 5p-45）');
  const L = x => P.lineCost(Object.assign({ spec: 'Φ12×9000', settled: true }, x), '2026-09-03', []);
  const c1 = L({ weight: -1, costAmount: -10000 });
  ok(c1.price === 10000 && c1.amount === -10000 && c1.priced && !c1.priceConflict, '只录负金额：w=−1、金额 −10000 → 单价 10000、金额 −10000（' + JSON.stringify(c1) + '）');
  const c2 = L({ weight: -2, costPrice: 3400 });
  ok(c2.price === 3400 && c2.amount === -6800 && c2.priced && !c2.priceConflict, '缺金额：w=−2、单价 3400 → 金额 −6800（' + JSON.stringify(c2) + '）');
  const c3 = L({ weight: -3, costPrice: 3400, costAmount: 10200 });
  ok(c3.priceConflict === true && c3.priced === false && c3.amount === 0, '金额 +10200 配负吨 → 冲突进待核，不取任一列（' + JSON.stringify(c3) + '）');
  const c4 = L({ weight: -2, costPrice: 3400, costAmount: -6800.02 }), c4ok = L({ weight: -2, costPrice: 3400, costAmount: -6800 });
  ok(c4.priceConflict === true && c4.priced === false && !c4ok.priceConflict && c4ok.amount === -6800, '|金额| 和 |吨|×单价 差 2 分 → 冲突；正好相等不冲突（' + JSON.stringify(c4) + '）');
  const c5 = L({ weight: -2, costPrice: -3400 }), c5b = L({ weight: -2, costPrice: -3400, costAmount: -6800 });
  ok(c5.price === 3400 && c5.amount === -6800 && !c5.priceConflict && c5b.price === 3400 && !c5b.priceConflict, '负单价录法 → 单价取正，金额 −6800（' + JSON.stringify(c5) + '）');

  console.log('\n' + (bad ? '❌ d268 有 ' + bad + ' 处不对' : '✅ d268 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
