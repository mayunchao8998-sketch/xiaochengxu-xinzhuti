// d338 · 2026-09-26 设计草稿：规格 78（审核 5du ⑥ / X16）——REQ_FACT 余下 7 个豁免动作逐个取证 + 旧前端入库只收凭证留待核
// 每个豁免动作：新闸开着、旧前端（不带 _fv、不带 reqId）——①第一次照样放行办成；②同一请求顺序再来一次，钱 / 库存不变；③第二次被状态条件挡住或回同一结果；
// ④同一请求并发两次（桩事务照常串行）钱 / 库存只动一次；⑤事务类另跑一遍「事务不串行」（桩里把排队拿掉，模拟不押真机隔离），看证据是不是只靠桩的排队
// 旧前端入库（addOrder mode:in）：新闸开着回「已收下，核过后入库；请更新小程序」、不建单不动库存、凭证和登记内容存进 inbound_holds 留待核；原提交人以外的本库库管 / 公司领导 / 运维在新版核完才入库（审核 09-26 定（5dw）③④）
// 2026-09-26 审核 5dw：①confirmCustStock 改好前先移出、改好后留下（台账行固定 _id + 单上状态 CAS，事务不排队也只落 1 行）；②B1-6 要补；③原提交人不能自己核；④旧前端入库回话改句
// 放到 lab/ 下跑：node d338_req_fact_evidence.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const sdb = require('wx-server-sdk').database();
const SRC = fs.readFileSync(path.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
let bad = 0, good = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (c) good++; else bad++; };
const info = m => console.log('  ℹ️  ' + m);
const UP = '请更新小程序后再试';
const HOLD = '已收下，核过后入库；请更新小程序';                 // 审核 09-26 定（5dw）④：旧前端入库的回话（原「请更新小程序后再试」作废）
const NOPE = '无权限或不存在';
const CUST = require(path.join(__dirname, '../cloudfunctions/api/custstock.js'));
const SP = 'Φ16×9000';
const A = '山西立昂钢铁有限公司';
const call = (who, ev) => { as(who); return api.main(ev); };
const OLD = ev => Object.assign({ _fv: undefined }, ev);            // 旧前端：显式没有 _fv、没有 reqId
const NEW = ev => Object.assign({ _fv: 2 }, ev);                    // 新前端：load 补 reqId
const TX0 = sdb.runTransaction;
const noSerial = on => { sdb.runTransaction = on ? function (fn) { return this._runTx(fn); } : TX0; };
const known = r => !!r && !/未知操作/.test(String(r.msg || ''));   // 防空过：动作还没实现时，下面「拒」「不多建」一类断言不能因为「未知操作」而过
const msgOf = r => r ? (r.ok ? 'ok' + (r.data && r.data.already ? '·already' : '') + (r.data && r.data.again ? '·again' : '') : r.msg) : 'undefined';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, ['boss', 'admin'].indexOf(role) >= 0 ? { orgUnit: '公司领导' } : (['sales', 'keeper', 'purchase', 'wenxi'].indexOf(role) >= 0 ? { orgUnit: '贸易分公司' } : {}), x || {});
const FACT = () => (((/\nconst REQ_FACT = \[([^\]]*)\]/.exec(SRC) || [])[1] || '').match(/'(\w+)'/g) || []).map(x => x.slice(1, -1));
const MUST = () => (((/\nconst REQ_MUST = \[([^\]]*)\]/.exec(SRC) || [])[1] || '').match(/'(\w+)'/g) || []).map(x => x.slice(1, -1));

function seed(gate) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('boss', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper', { orgUnit: '贸易分公司' }), U('k2', 'keeper', { orgUnit: '贸易分公司' }), U('admin', 'admin'), U('s', 'sales', { orgUnit: '公司领导' }),
    U('w', 'wenxi'), U('w2', 'wenxi'), U('g', 'guest', { company: A, companyKey: A }), U('bb', 'boss', { company: '山西建投物资贸易有限公司', orgUnit: '电商分公司' })];   // bb：分公司领导
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.customer_stock_jobs = []; S.customer_stock_ledger = [];
  S.reqResults = []; S.diff_cases = []; S.recon_exceptions = []; S.inbound_holds = [];
  S.prices = [{ _id: 'PR', date: '2026-09-24', spread: 100, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
  S.switches = [{ _id: 'newGate', open: gate !== 'off' }];
  S.__sent = [];
  global.__photo = 'cloud://verify/in1.jpg';
}
// 出库单（单车，已发库房）
const OUT = (id, truck, x) => Object.assign({ _id: id, code: 'SJTH-' + id, mode: 'out', voided: false, date: '2026-09-24', party: A, truck: truck, exported: true, wbRequired: true,
  wenxiBills: [], warehouseBills: [], salesOpenid: 'o-s', orgUnit: '公司领导',
  items: [{ spec: SP, cat: '螺纹钢', weight: 20, pieces: 10, truck: truck, salePrice: 3000, saleAmount: 60000 }], totalWeight: 20, totalPieces: 10, totalSale: 60000, logs: [] }, x || {});
// 客户存货单
const CSJ = (id, x) => Object.assign({ _id: id, code: 'KH-' + id, direction: 'in', truck: '晋A70001', customerOpenid: 'o-g', customerName: '张客户', company: A, companyKey: A,
  rows: [{ spec: SP, cat: '螺纹钢', pieces: 9, weight: 23.427 }], logs: [], date: '2026-09-24' }, x || {});
// 钱 / 库存指纹：单上明细吨、件、金额，合计，凭证条数
const moneySig = o => JSON.stringify({ it: (o.items || []).map(i => [i.spec, i.weight, i.pieces, i.saleAmount]), tw: o.totalWeight, tp: o.totalPieces, ts: o.totalSale });
const ord = id => S.orders.find(o => o._id === id) || {};
const job = id => S.customer_stock_jobs.find(o => o._id === id) || {};
const ledOf = id => S.customer_stock_ledger.filter(x => x.jobId === id && !x.kind);
const sentTo = (who) => (S.__sent || []).filter(x => x.arg && x.arg.touser === who).length;

(async () => {
  console.log('\n【d338】规格 78 · REQ_FACT 余下 7 个豁免动作证据 + 旧前端入库只收凭证留待核');

  // ───────────────── A 清单 ─────────────────
  console.log('\nA 豁免清单');
  const want7 = ['uploadWenxiBill', 'uploadWarehouseBill', 'keeperConfirmBill', 'confirmCustStock', 'reportDiff', 'verifyOrder', 'noteCustMismatch'];
  const f = FACT();
  info('代码现清单（' + f.length + ' 个）：' + f.join('、'));
  ok(f.indexOf('addOrder') < 0, '★ 78-A1 addOrder 已移出 REQ_FACT（5du ⑥）');
  const want6 = want7.filter(a => a !== 'confirmCustStock');
  ok(f.filter(a => a !== 'addOrder' && a !== 'confirmCustStock').slice().sort().join() === want6.slice().sort().join(), '78-A2 除 addOrder、confirmCustStock 外正好是这 6 个，不多不少（confirmCustStock 在不在由 B4-8 按「改好没有」判，审核 09-26 定（5dw）①）');
  ok(MUST().indexOf('addOrder') >= 0 && want7.every(a => MUST().indexOf(a) >= 0), '78-A3 这 7 个和 addOrder 都还在 REQ_MUST（新前端照样必带编号）');

  // ───────────────── B1 uploadWenxiBill（出库单那一支）─────────────────
  console.log('\nB1 uploadWenxiBill · 出库单（orders）');
  const WX = (id, truck, pcs) => OLD({ action: 'uploadWenxiBill', id: id, truck: truck, bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], pieces: [{ spec: SP, pieces: pcs }] });
  seed(); S.orders = [OUT('O1', '晋B11111')];
  let r1 = await call('o-w', WX('O1', '晋B11111', 9));
  const sig1 = moneySig(ord('O1'));
  ok(r1.ok && ord('O1').items[0].weight === 18 && ord('O1').totalSale === 54000, '★ 78-B1-1 新闸开着、旧版闻喜库上传：照样办成，实发折进明细（18 吨、54000 元）（' + msgOf(r1) + '）');
  S.__sent = [];
  let r2 = await call('o-w', WX('O1', '晋B11111', 9));
  ok(moneySig(ord('O1')) === sig1 && ord('O1').wenxiBills.length === 1 && ord('O1').warehouseBills.length === 1,
    '★ 78-B1-2 同一请求顺序再来一次：吨、件、金额一个不变，同车凭证仍各 1 条（第二次 ' + msgOf(r2) + '；按车整条替换，不累加）');
  info('B1 第二次的副作用：上一版进 wenxiBillHist（现 ' + (ord('O1').wenxiBillHist || []).length + ' 条）、日志多 1 行、库管再收 ' + sentTo('o-k') + ' 条「待确认」推送——不动钱 / 库存');
  seed(); S.orders = [OUT('O1', '晋B11111')];
  let rs = await Promise.all([call('o-w', WX('O1', '晋B11111', 9)), call('o-w2', WX('O1', '晋B11111', 9))]);
  ok(moneySig(ord('O1')) === sig1 && ord('O1').warehouseBills.length === 1, '78-B1-3 并发两次（桩事务串行）：钱 / 库存同只办一次（' + rs.map(msgOf).join(' / ') + '）');
  seed(); S.orders = [OUT('O1', '晋B11111')]; noSerial(true);
  rs = await Promise.all([call('o-w', WX('O1', '晋B11111', 9)), call('o-w2', WX('O1', '晋B11111', 9))]); noSerial(false);
  ok(moneySig(ord('O1')) === sig1 && ord('O1').warehouseBills.length === 1, '★ 78-B1-4 并发两次、事务不串行：仍同值（写的是「整车替换」不是累加，不靠事务隔离）（' + rs.map(msgOf).join(' / ') + '）');
  await call('o-k', NEW({ action: 'keeperConfirmBill', id: 'O1' }));
  const sigC = moneySig(ord('O1'));
  r2 = await call('o-w', WX('O1', '晋B11111', 7));
  ok(!r2.ok && /库管已确认/.test(r2.msg) && moneySig(ord('O1')) === sigC, '★ 78-B1-5 库管确认后旧请求迟到重放：被挡，钱 / 库存不动（' + msgOf(r2) + '）');
  // 缺口：库管确认前，迟到的旧请求会盖掉库管这期间传的同车出库单（没有版本条件）
  seed(); S.orders = [OUT('O1', '晋B11111')];
  await call('o-w', WX('O1', '晋B11111', 9));
  await call('o-k', NEW({ action: 'uploadWarehouseBill', id: 'O1', files: ['cloud://x/k.jpg'], billNo: 'CK-9', truck: '晋B11111', rows: [{ spec: SP, weight: 19.2, pieces: 10 }] }));
  const kw = ord('O1').items[0].weight;
  const r16 = await call('o-w', WX('O1', '晋B11111', 9));
  ok(ord('O1').items[0].weight === kw, '★ 78-B1-6 （审核 09-26 定（5dw）②）库管已改过同车出库单、库管还没确认：闻喜库旧请求迟到重放不许盖回库管改的实发（现 ' + ord('O1').items[0].weight + '，库管改的 ' + kw + '；迟到那次回 ' + msgOf(r16) + '）');

  // ───────────────── B1' uploadWenxiBill（客户存货那一支 cs_）─────────────────
  console.log('\nB1\' uploadWenxiBill · 客户存货（cs_）');
  const WXC = id => OLD({ action: 'uploadWenxiBill', id: 'cs_' + id, bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], pieces: [{ spec: SP, pieces: 9 }] });
  seed(); S.customer_stock_jobs = [CSJ('C1', { status: 'wenxi_pending' })];
  r1 = await call('o-w', WXC('C1'));
  ok(r1.ok && job('C1').status === 'keeper_confirm' && job('C1').wenxiBills.length === 1, '★ 78-B1c-1 旧版闻喜库传客户存货：照样办成（' + msgOf(r1) + '）');
  r2 = await call('o-w', WXC('C1'));
  ok(!r2.ok && job('C1').wenxiBills.length === 1 && S.customer_stock_ledger.length === 0, '★ 78-B1c-2 顺序再来：被 where({_id, status:\'wenxi_pending\'}) 挡住，只 1 版、台账 0 行（' + msgOf(r2) + '）');
  seed(); S.customer_stock_jobs = [CSJ('C1', { status: 'wenxi_pending' })];
  rs = await Promise.all([call('o-w', WXC('C1')), call('o-w2', WXC('C1'))]);
  ok(rs.filter(x => x.ok).length === 1 && job('C1').wenxiBills.length === 1, '78-B1c-3 并发两次：只 1 次成、只 1 版（' + rs.map(msgOf).join(' / ') + '）');

  // ───────────────── B2 uploadWarehouseBill ─────────────────
  console.log('\nB2 uploadWarehouseBill');
  const WH = id => OLD({ action: 'uploadWarehouseBill', id: id, files: ['cloud://x/a.jpg'], billNo: 'CK-1', shipDate: '2026-09-24', truck: '晋B22222', rows: [{ spec: SP, weight: 19.5, pieces: 10 }] });
  seed(); S.orders = [OUT('O2', '晋B22222')];
  r1 = await call('o-k', WH('O2'));
  const sig2 = moneySig(ord('O2'));
  ok(r1.ok && ord('O2').items[0].weight === 19.5 && ord('O2').totalSale === 58500, '★ 78-B2-1 新闸开着、旧前端库管传库房出库单：照样办成（19.5 吨、58500 元）（' + msgOf(r1) + '）');
  r2 = await call('o-k', WH('O2'));
  ok(moneySig(ord('O2')) === sig2 && ord('O2').warehouseBills.length === 1, '★ 78-B2-2 顺序再来：钱 / 库存不变、同车仍 1 条（第二次 ' + msgOf(r2) + '；整车替换、按比例重摊结果相同）');
  seed(); S.orders = [OUT('O2', '晋B22222')];
  rs = await Promise.all([call('o-k', WH('O2')), call('o-k2', WH('O2'))]);
  ok(moneySig(ord('O2')) === sig2 && ord('O2').warehouseBills.length === 1, '78-B2-3 并发两次（桩事务串行）：同值（' + rs.map(msgOf).join(' / ') + '）');
  seed(); S.orders = [OUT('O2', '晋B22222')]; noSerial(true);
  rs = await Promise.all([call('o-k', WH('O2')), call('o-k2', WH('O2'))]); noSerial(false);
  ok(moneySig(ord('O2')) === sig2 && ord('O2').warehouseBills.length === 1, '★ 78-B2-4 并发两次、事务不串行：仍同值（不靠事务隔离）（' + rs.map(msgOf).join(' / ') + '）');
  seed(); S.orders = [OUT('O2', '晋B22222', { saleSettleStatus: 'settled', saleSettleNo: 'XS-1' })];
  r1 = await call('o-k', WH('O2'));
  info('B2 边界：这个动作不认 wbConfirmed——库管确认之后，他自己更早那次上传的迟到重放仍会改明细吨数和金额（未结算前）；同一个人、秒级重点，风险低，见规格 §2 B2');
  ok(r1.ok && moneySig(ord('O2')) === moneySig(OUT('O2', '晋B22222')), '78-B2-5 已开销售结算单：旧前端上传只存档，一个吨数、金额不动（' + msgOf(r1) + '）');

  // ───────────────── B3 keeperConfirmBill ─────────────────
  console.log('\nB3 keeperConfirmBill');
  const KC = id => OLD({ action: 'keeperConfirmBill', id: id, rows: [{ spec: SP, weight: 18.5, pieces: 9 }] });
  const prepK = async () => { seed(); S.orders = [OUT('O3', '晋B33333')]; await call('o-w', NEW({ action: 'uploadWenxiBill', id: 'O3', truck: '晋B33333', bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], pieces: [{ spec: SP, pieces: 9 }] })); S.__sent = []; };
  await prepK();
  r1 = await call('o-k', KC('O3'));
  const sig3 = moneySig(ord('O3'));
  ok(r1.ok && ord('O3').wbConfirmed === true && ord('O3').items[0].weight === 18.5, '★ 78-B3-1 新闸开着、旧前端库管确认实发：照样办成（' + msgOf(r1) + '）');
  const n3 = sentTo('o-s'), lg3 = (ord('O3').logs || []).filter(l => /库管确认出库单/.test(JSON.stringify(l))).length;
  r2 = await call('o-k', KC('O3'));
  ok(r2.ok && r2.data && r2.data.already && moneySig(ord('O3')) === sig3 && sentTo('o-s') === n3 && (ord('O3').logs || []).filter(l => /库管确认出库单/.test(JSON.stringify(l))).length === lg3,
    '★ 78-B3-2 顺序再来：回 already，钱 / 库存、日志、给业务经理的推送都不多（' + msgOf(r2) + '）');
  await prepK();
  rs = await Promise.all([call('o-k', KC('O3')), call('o-k2', KC('O3'))]);
  ok(rs.filter(x => x.ok && !x.data.already).length === 1 && moneySig(ord('O3')) === sig3 && sentTo('o-s') === 1, '★ 78-B3-3 并发两次：where({_id, wbConfirmed:neq(true), exception:neq(true)}) 只放一个，推送 1 条（' + rs.map(msgOf).join(' / ') + '）');

  // ───────────────── B4 confirmCustStock ─────────────────
  // 审核 09-26 定（5dw）①：改好之前先移出 REQ_FACT，改好后留下。改好 = 台账行固定 _id（'cc_' + jobId + '_' + lineKey + '_v' + 本次确认版本）+ 单上状态 CAS；
  // 桩事务不排队、并发两次也只落 1 行。在不在 REQ_FACT 里：在，就按旧前端测；已移出，就按新前端测证据（动作本身），另测旧前端回「请更新」
  console.log('\nB4 confirmCustStock');
  const inFactC = f.indexOf('confirmCustStock') >= 0;
  const FE = inFactC ? OLD : NEW;
  info('confirmCustStock 现在' + (inFactC ? '仍在' : '已移出') + ' REQ_FACT，下面证据按' + (inFactC ? '旧' : '新') + '前端调');
  const CC = id => FE({ action: 'confirmCustStock', id: id });
  const prepC = () => { seed(); S.customer_stock_jobs = [CSJ('C2', { status: 'keeper_confirm', rev: 3, actualRows: [{ spec: SP, pieces: 9, weight: 23.427 }] })]; };
  const cLogs = () => (job('C2').logs || []).filter(l => /确认入账/.test(JSON.stringify(l))).length;
  const internalErr = r => !r || /502001|duplicate|Error|error|undefined/.test(String(r.msg || ''));
  prepC();
  r1 = await call('o-k', CC('C2'));
  ok(r1.ok && job('C2').status === 'completed' && ledOf('C2').length === 1, '★ 78-B4-1 库管确认客户存货：办成、台账 1 行（' + msgOf(r1) + '）');
  const lk = (CUST.repairLines(job('C2'))[0] || {}).lineKey || '?';
  const ids = ledOf('C2').map(x => String(x._id));
  ok(ids.length === 1 && new RegExp('^cc_C2_' + lk + '_v\\d+$').test(ids[0]),
    '★ 78-B4-6 台账行固定 _id = cc_ + 单 _id + _ + lineKey（57 的 repairLines 同一个）+ _v + 本次确认版本（现 ' + ids.join('、') + '，lineKey ' + lk + '）');
  r2 = await call('o-k', CC('C2'));
  ok(r2.ok && r2.data && r2.data.already && ledOf('C2').length === 1 && cLogs() === 1, '★ 78-B4-2 顺序再来：回 already，台账仍 1 行、确认日志 1 行（' + msgOf(r2) + '）');
  prepC();
  rs = await Promise.all([call('o-k', CC('C2')), call('o-k2', CC('C2'))]);
  ok(ledOf('C2').length === 1, '78-B4-3 并发两次（桩事务串行）：台账 1 行（' + rs.map(msgOf).join(' / ') + '）');
  prepC(); noSerial(true);
  rs = await Promise.all([call('o-k', CC('C2')), call('o-k2', CC('C2'))]).catch(e => [{ ok: false, msg: 'throw ' + e.message }, { ok: false, msg: 'throw' }]); noSerial(false);
  const nLed = ledOf('C2').length;
  const win = rs.filter(x => x && x.ok && !(x.data && x.data.already)).length;
  const lose = rs.filter(x => x && ((x.ok && x.data && x.data.already) || (!x.ok && !internalErr(x)))).length;
  const b44 = nLed === 1 && cLogs() === 1 && win === 1 && lose === 1;
  ok(b44, '★ 78-B4-4 并发两次、桩事务不排队：台账只落 1 行、确认日志 1 行；一个办成，另一个回 already（或「刚被处理」一类中文回话，不带主键冲突 / 英文报错）（台账 ' + nLed + ' 行；' + rs.map(msgOf).join(' / ') + '）');
  const FN = ((/\nasync function actConfirmCustStock\([\s\S]*?\n\}\n/.exec(SRC) || [''])[0]);
  const b47 = /where\(\{[^{}]*status: 'keeper_confirm'[^{}]*\brev\b[^{}]*\}\)[\s\S]{0,40}\.update\(/.test(FN);
  ok(b47, '★ 78-B4-7 单上状态 CAS（源码判据）：确认入账那一步是 where({ _id, status:\'keeper_confirm\', rev: 读到的版本 }).update，改到 0 条不写台账');
  if (!inFactC) {
    prepC();
    r1 = await call('o-k', OLD({ action: 'confirmCustStock', id: 'C2' }));
    ok(!r1.ok && r1.msg === UP && job('C2').status === 'keeper_confirm' && ledOf('C2').length === 0, '78-B4-5 （已移出时）旧前端库管确认：回「请更新」，单和台账都不动（' + msgOf(r1) + '）');
  } else info('78-B4-5 confirmCustStock 仍在 REQ_FACT，本条跳过（移出期间才测）');
  const fixedC = b44 && ids.length === 1 && new RegExp('^cc_C2_' + lk + '_v\\d+$').test(ids[0]) && b47;
  ok(inFactC === fixedC, '★ 78-B4-8 留下判据（审核 09-26 定（5dw）①）：B4-4、B4-6、B4-7 全过才留在 REQ_FACT；没全过必须先移出（现：' + (inFactC ? '在' : '不在') + ' REQ_FACT，改好 ' + (fixedC ? '是' : '否') + '）');

  // ───────────────── B5 reportDiff ─────────────────
  console.log('\nB5 reportDiff');
  const RD = id => OLD({ action: 'reportDiff', id: id, kind: '少', spec: SP, pieces: 2 });
  const prepD = () => { seed(); S.customer_stock_jobs = [CSJ('C3', { status: 'completed', ledgered: true, actualRows: [{ spec: SP, pieces: 9, weight: 23.427 }] })]; };
  prepD();
  r1 = await call('o-g', RD('C3'));
  const frz = JSON.stringify((S.diff_cases[0] || {}).frozen);
  const k1 = sentTo('o-k');
  ok(r1.ok && S.diff_cases.length === 1 && (S.diff_cases[0].frozen || {}).pieces === 2, '★ 78-B5-1 新闸开着、旧前端客户报差异：照样办成、开 1 件、冻结 2 件（' + msgOf(r1) + '）');
  r2 = await call('o-g', RD('C3'));
  ok(r2.ok && r2.data.again && S.diff_cases.length === 1 && JSON.stringify(S.diff_cases[0].frozen) === frz && sentTo('o-k') === k1,
    '★ 78-B5-2 顺序再来：稳定 _id 回同一件，冻结量不变、库管推送不多（' + msgOf(r2) + '）');
  prepD();
  rs = await Promise.all([call('o-g', RD('C3')), call('o-g', RD('C3'))]);
  ok(S.diff_cases.length === 1 && rs.every(x => x.ok) && sentTo('o-k') === 1, '★ 78-B5-3 并发两次：add 撞 -502001 回同一件，1 件、推送 1 条（' + rs.map(msgOf).join(' / ') + '）');
  info('B5 边界：这件关闭以后同一请求再来，按 5e-26 会开第 2 件（新冻结）——旧前端重试窗口在秒级，不在关闭之后');

  // ───────────────── B6 verifyOrder ─────────────────
  console.log('\nB6 verifyOrder');
  const VO = OLD({ action: 'verifyOrder', id: 'IN1', photo: 'cloud://verify/in1.jpg' });
  const prepV = () => { seed(); S.orders = [{ _id: 'IN1', code: 'RK-1', mode: 'in', date: '2026-09-24', voided: false, verified: false, truck: '晋A00001', items: [{ spec: SP, cat: '螺纹钢', weight: 10, pieces: 5 }], totalWeight: 10, photos: [], logs: [] }]; };
  prepV();
  r1 = await call('o-k', VO);
  ok(r1.ok && ord('IN1').verified === true && ord('IN1').photos.length === 1, '★ 78-B6-1 新闸开着、旧前端核实到货：照样办成（' + msgOf(r1) + '）');
  r2 = await call('o-k', VO);
  ok(!r2.ok && ord('IN1').photos.length === 1 && ord('IN1').totalWeight === 10, '★ 78-B6-2 顺序再来：被挡，凭证仍 1 张、吨数不变（' + msgOf(r2) + '）');
  prepV();
  rs = await Promise.all([call('o-k', VO), call('o-k2', VO)]);
  ok(rs.filter(x => x.ok).length === 1 && ord('IN1').photos.length === 1, '★ 78-B6-3 并发两次：where({_id, voided:neq(true), verified:neq(true)}) 只放一个（' + rs.map(msgOf).join(' / ') + '）');

  // ───────────────── B7 noteCustMismatch ─────────────────
  console.log('\nB7 noteCustMismatch');
  const NM = OLD({ action: 'noteCustMismatch', id: 'C4', note: '客户少装 2 件，已电话确认' });
  const prepN = () => { seed(); S.customer_stock_jobs = [CSJ('C4', { status: 'completed', ledgered: true, mismatch: true, actualRows: [{ spec: SP, pieces: 7, weight: 18.221 }] })]; S.customer_stock_ledger = [{ _id: 'L4', jobId: 'C4', spec: SP, weight: 18.221, pieces: 7, direction: 'in', customerOpenid: 'o-g', companyKey: A }]; };
  prepN();
  r1 = await call('o-k', NM);
  ok(r1.ok && job('C4').confirmNote === '客户少装 2 件，已电话确认', '★ 78-B7-1 新闸开着、旧前端补写说明：照样办成（' + msgOf(r1) + '）');
  r2 = await call('o-k', NM);
  ok(!r2.ok && (job('C4').logs || []).length === 1 && S.customer_stock_ledger.length === 1 && JSON.stringify(job('C4').actualRows) === JSON.stringify([{ spec: SP, pieces: 7, weight: 18.221 }]),
    '★ 78-B7-2 顺序再来：被挡，日志 1 行，数和台账不动（' + msgOf(r2) + '）');
  prepN();
  rs = await Promise.all([call('o-k', NM), call('o-k2', OLD({ action: 'noteCustMismatch', id: 'C4', note: '乙写的说明' }))]);
  ok(rs.filter(x => x.ok).length === 1 && (job('C4').logs || []).length === 1, '78-B7-3 并发两次：confirmNote 为空的条件更新只放一个（' + rs.map(msgOf).join(' / ') + '）');

  // ───────────────── C 旧前端入库：只收凭证留待核 ─────────────────
  // 审核 09-26 定（5dw）③④：集合 inbound_holds、动作 reviewInboundHold；原提交人不能自己核，本库另一位库管、公司领导、运维可以核；
  // 分公司领导按现有单位隔离判（纯入库单归「公司领导」范围，inUnit 不过 → 回「无权限或不存在」）。旧前端回「已收下，核过后入库；请更新小程序」
  console.log('\nC 旧前端入库（addOrder mode:in）只收凭证留待核');
  const INO = (x) => ({ mode: 'in', stockOwner: '', date: '2026-09-24', party: '建龙', truck: '晋A00009', ticketNo: '', photos: ['cloud://in/p1.jpg'], items: [{ spec: SP, cat: '螺纹钢', weight: 30, pieces: 15 }] });
  const insN = () => S.orders.filter(o => o.mode === 'in' && o.truck === '晋A00009').length;
  const hold0 = () => (S.inbound_holds || [])[0] || {};
  const RV = (id, pass, x) => NEW(Object.assign({ action: 'reviewInboundHold', id: id, pass: pass }, x || {}));
  seed();
  const n0 = S.orders.length;
  r1 = await call('o-k', OLD({ action: 'addOrder', order: INO() }));
  ok(!r1.ok && r1.msg === HOLD, '★ 78-C1 新闸开着、旧前端入库登记：回「' + HOLD + '」（' + msgOf(r1) + '）');
  ok(S.orders.length === n0, '★ 78-C2 不建入库单、不动库存（orders ' + n0 + ' → ' + S.orders.length + '）');
  const H = S.inbound_holds || [];
  ok(H.length === 1 && H[0].status === 'open' && (H[0].order || {}).truck === '晋A00009' && JSON.stringify((H[0].order || {}).photos) === JSON.stringify(['cloud://in/p1.jpg']) && H[0].byOpenid === 'o-k',
    '★ 78-C3 登记内容和凭证照片存进 inbound_holds（待核、记提交人），一张不丢（' + H.length + ' 条）');
  r2 = await call('o-k', OLD({ action: 'addOrder', order: INO() }));
  ok(r2.msg === HOLD && (S.inbound_holds || []).length === 1 && S.orders.length === n0, '★ 78-C4 旧前端同一登记再点：仍回同一句、仍 1 条待核（稳定 _id），仍不建单（' + msgOf(r2) + '）');
  const hid = hold0()._id;
  const rself = await call('o-k', RV(hid, true));
  ok(hid && known(rself) && !(rself && rself.ok) && insN() === 0 && hold0().status === 'open', '★ 78-C14 原提交人自己点「入库」：拒，不建单，那条仍待核（' + msgOf(rself) + '）');
  const rv = await call('o-k2', RV(hid, true));
  ok(rv && rv.ok && insN() === 1 && S.orders.find(o => o.truck === '晋A00009').totalWeight === 30 && hold0().status === 'done', '★ 78-C5 本库另一位库管在新版核过点「入库」：建 1 张入库单（30 吨），待核那条标已入（' + msgOf(rv) + '）');
  const rv2 = await Promise.all([call('o-k2', RV(hid, true)), call('o-admin', RV(hid, true))]);
  ok(rv && rv.ok && rv2.every(known) && insN() === 1, '★ 78-C6 再点 / 两人并发点「入库」：仍 1 张（' + rv2.map(msgOf).join(' / ') + '）');
  seed();
  await call('o-k', OLD({ action: 'addOrder', order: INO() }));
  const rj = await call('o-k2', RV(hold0()._id, false, { reason: '同一车已在新版登记过' }));
  ok(rj && rj.ok && S.orders.length === 0 && hold0().status === 'dropped', '78-C7 另一库管点「不入」写原因：不建单，待核那条标不入、原样留着（' + msgOf(rj) + '）');
  seed();
  await call('o-k', OLD({ action: 'addOrder', order: INO() }));
  const hid3 = hold0()._id;
  await call('o-k', NEW({ action: 'addOrder', order: INO() }));
  const rd = await call('o-k2', RV(hid3, true));
  ok(hid3 && known(rd) && insN() === 1 && !(rd && rd.ok), '78-C8 同车同日同吨已在新版入过库：点「入库」拒，不建第二张（' + msgOf(rd) + '）');
  const rs3 = await call('o-w', RV(hid3, true));
  const rs4 = await call('o-s', RV(hid3, true));
  ok(hid3 && known(rs4) && !(rs3 && rs3.ok) && !(rs4 && rs4.ok) && S.orders.filter(o => o.mode === 'in').length === 1, '78-C9 闻喜库、业务经理核不了（' + msgOf(rs3) + ' / ' + msgOf(rs4) + '）');
  seed();
  await call('o-k', OLD({ action: 'addOrder', order: INO() }));
  const rbb = await call('o-bb', RV(hold0()._id, true));
  ok(hold0()._id && known(rbb) && !(rbb && rbb.ok) && rbb.msg === NOPE && insN() === 0 && hold0().status === 'open', '78-C17 分公司领导核不了：纯入库归公司领导范围，按现有单位隔离回「无权限或不存在」（' + msgOf(rbb) + '）');
  const rbs = await call('o-boss', RV(hold0()._id, true));
  ok(rbs && rbs.ok && insN() === 1 && hold0().status === 'done', '★ 78-C15 公司领导能核：点「入库」建 1 张（' + msgOf(rbs) + '）');
  seed();
  await call('o-k', OLD({ action: 'addOrder', order: INO() }));
  const rad = await call('o-admin', RV(hold0()._id, true));
  ok(rad && rad.ok && insN() === 1 && hold0().status === 'done', '★ 78-C16 运维能核：点「入库」建 1 张（' + msgOf(rad) + '）');

  console.log('\nC\' 开关关着、新前端查重');
  seed('off');
  r1 = await call('o-k', OLD({ action: 'addOrder', order: INO() }));
  ok(r1.ok && S.orders.length === 1 && (S.inbound_holds || []).length === 0, '78-C10 护栏：开关关着，旧前端入库照旧直接建单（' + msgOf(r1) + '）');
  seed();
  S.__throwNth = { col: 'orders', skip: 0, when: w => w && w.truck === '晋A00009' };
  r1 = await call('o-k', NEW({ action: 'addOrder', order: INO() }));
  S.__throwNth = null;
  ok(!r1.ok && S.orders.length === 0, '★ 78-C11 新前端入库、30 分钟查重那一读失败：失败关闭，不建单（' + msgOf(r1) + '）');
  seed();
  r1 = await call('o-k', NEW({ action: 'addOrder', order: INO() }));
  ok(r1.ok && S.orders.length === 1, '78-C12 护栏：新前端正常入库照旧建单（' + msgOf(r1) + '）');
  seed();
  const d1 = await call('o-s', OLD({ action: 'addOrder', order: { mode: 'direct', date: '2026-09-24', party: '客户甲', address: '闻喜', items: [{ spec: SP, cat: '螺纹钢', weight: 12, pieces: 6, salePrice: 3000 }] } }));
  const d2 = await call('o-s', OLD({ action: 'addOrder', order: { mode: 'out', date: '2026-09-24', party: '客户甲', truck: '晋A00002', items: [{ spec: SP, cat: '螺纹钢', weight: 12, pieces: 6, salePrice: 3000 }] } }));
  ok(d1.msg === UP && d2.msg === UP && S.orders.length === 0 && (S.inbound_holds || []).length === 0, '78-C13 护栏：旧前端直发、出库仍回「请更新」，不进待核（' + msgOf(d1) + ' / ' + msgOf(d2) + '）');

  // ───────────────── D 开关关着，7 个照旧 ─────────────────
  console.log('\nD 开关关着');
  seed('off'); S.orders = [OUT('O1', '晋B11111')];
  r1 = await call('o-w', WX('O1', '晋B11111', 9));
  ok(r1.ok, '78-D1 护栏：开关关着旧前端闻喜库上传照办（' + msgOf(r1) + '）');

  console.log('\n' + (bad ? '❌ d338 有 ' + bad + ' 处不对（' + good + ' 过）' : '✅ d338 全部通过（' + good + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
