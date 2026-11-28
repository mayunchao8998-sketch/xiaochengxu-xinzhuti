// -*- coding: utf-8 -*-
// 问089-补-C（Fable 裁 A）：预付额度「已用」＝对建龙累计采购额，寄存货（stockOwner 非空）不是我们付的钱，不占额度；库龄也不含寄存层。
// 同一份含「自营＋寄存」的账：前端 fundUsed ＝ 各云函数镜像 fundUsed ＝ aitrade 运行副本 fundUsed ＝ AI credit_used；fundUses 合计 ＝ fundUsed；
// holdDaysOf 传原始 orders 与先剔寄存货的结果相同；breakeven_avg／cash_left 与 AI 对得上（思路取自 d3730_front_vs_ai 的 credit_used／cash_left／breakeven_avg 三行）。
// 撤修反证：把每处修复（price.js fundUsed、fundbatch.js fundUses、price.js holdDaysOf）在内存里撤掉，对应断言必须红；原文留在输出里。
// 环境：export UNITSTOCK_LEGACY_NEW=1 NODE_PATH=…/lab/node_modules；perl -e 'alarm 300; exec @ARGV' node lab/d3706_q089c_consign_not_fund.js
const fs = require('fs'), path = require('path'), Module = require('module');
const C = require('./d2690_fn_common');
const { S, asst, T, ai } = C;
const M = require('../cloudfunctions/ai/metrics.js');
const REPO = path.join(__dirname, '..');
const P = require('../miniprogram/utils/price.js');
const FB = require('../miniprogram/utils/fundbatch.js');
const TODAY = '2026-09-20', SPEC = 'Φ18×9000', KEY = P.specKey(SPEC), HOLD = P.HOLD_RATE;
const clone = o => JSON.parse(JSON.stringify(o));

// 内存里加载一份「撤了修复」的源文件（盘上不动）
function loadMut(rel, from, to) {
  const f = path.join(REPO, rel), src = fs.readFileSync(f, 'utf8');
  if (src.split(from).length !== 2) throw new Error('锚点不在或不唯一：' + rel + ' :: ' + from);
  const m = new Module(f, module); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f));
  m._compile(src.replace(from, to), f); return m.exports;
}
// 在乙账上加难例：自营多层 + 寄存货（入库 + 出库）+ 直发
function addHard(S) {
  const inn = (id, date, w, price, extra) => Object.assign({ _id: id, code: id, mode: 'in', voided: false, date, party: '山西建龙实业', truck: '晋M0' + id, settleStatus: 'settled', verified: true,
    items: [{ spec: SPEC, weight: w, pieces: Math.round(w * 0.4), settled: true, costPrice: price, costAmount: w * price }], totalWeight: w }, extra || {});
  S.orders.push(
    inn('in3', '2026-09-10', 100, 3120),
    Object.assign(inn('in5', '2026-09-12', 20, 3100), { mode: 'direct', party: '直发客户', salesOpenid: 'o-sA', totalSale: 20 * 3350, saleSettleStatus: 'settled', saleSettleDate: '2026-09-12',
      items: [{ spec: SPEC, weight: 20, pieces: 8, settled: true, costPrice: 3100, costAmount: 62000, salePrice: 3350, saleAmount: 67000 }] }),
    inn('in7', '2026-09-02', 60, 2800, { stockOwner: '某内部单位' }),     // 寄存货入库：很老的日期，混进库龄会拉高
    inn('in9', '2026-09-03', 30, 2900, { stockOwner: '某外部单位' })      // 外部单位寄存
  );
}
const REP = 'o-bT';
async function aiMetric(id) {
  const me = S.users.find(u => u._openid === REP);
  const row = M.ROWS.find(r => r.id === id), u = M.UNITS[row.unit];
  const q = await asst.answer(me, 'queryMetric', { metric: id, spec: SPEC, quote: 3400, tons: 10, days: 30, detail: 'full' }, TODAY, ai._t.envLazy(me));
  return { display: q.display, show: u.show };
}
const FILES = [
  ['miniprogram/utils/price.js', ['cloudfunctions/api/price.js', 'cloudfunctions/ai/price.js', 'cloudfunctions/export/price.js', 'cloudfunctions/settle/price.js', 'cloudfunctions/dailyExportMail/price.js']],
  ['miniprogram/utils/fundbatch.js', ['cloudfunctions/api/fundbatch.js', 'cloudfunctions/ai/fundbatch.js']]
];
const FIX_USED_FROM = "  bookOnly(orders, book).forEach(function (o) {\n    if (!o || o.voided === true) return;";   // 问1201／1203：额度已用按账取单（不传账＝混账里只算自营），反证＝不按账取
const FIX_USES_FROM = "o.voided !== true && String(o.stockOwner || '') === bk && (o.mode === 'in'";
const FIX_HOLD_FROM = "const live = bookOnly(orders, book).filter(";   // 问894-2／1201：holdDaysOf 取 stockLayers，按账取单的闸在引擎入口

(async () => {
  C.seed(S); addHard(S);
  const orders = clone(S.orders), prices = clone(S.prices), cfg = S.millstock.find(x => x._id === 'CONFIG');
  const own = orders.filter(o => !o.stockOwner);
  T.ok(orders.some(o => o.stockOwner) && own.length < orders.length, '账里有寄存货（' + (orders.length - own.length) + ' 张）也有自营');

  // 一、前端 fundUsed：寄存货不占
  const used = P.fundUsed(orders, prices), usedOwn = P.fundUsed(own, prices);
  T.ok(used === usedOwn && used > 0, '前端 fundUsed 含寄存货的账 ＝ 只算自营的账：' + used + ' ＝ ' + usedOwn);
  // 二、各镜像 fundUsed 同数 + 逐字一致
  FILES.forEach(([src, mirrors]) => mirrors.forEach(m => T.ok(fs.readFileSync(path.join(REPO, src), 'utf8') === fs.readFileSync(path.join(REPO, m), 'utf8'), '镜像逐字一致 ' + m)));
  ['api', 'ai', 'export', 'settle', 'dailyExportMail'].forEach(c => T.ok(require('../cloudfunctions/' + c + '/price.js').fundUsed(orders, prices) === used, c + ' 镜像 fundUsed 同数'));
  const RT = require('../cloudfunctions/aitrade/runtime/price.js');
  T.ok(RT.fundUsed(orders, prices) === used, 'aitrade 运行副本 fundUsed（cashOf 的取数口）同数');
  // 三、AI credit_used / cash_left 与前端
  const acu = await aiMetric('credit_used'), acl = await aiMetric('cash_left');
  const feCu = acu.show(used / 10000), feCl = acl.show((cfg.fundLimit - used) / 10000);
  T.ok(acu.display === feCu, 'AI credit_used ＝ 前端 fundUsed：' + acu.display + ' ＝ ' + feCu);
  T.ok(acl.display === feCl, 'AI cash_left ＝ 前端 额度−已用：' + acl.display + ' ＝ ' + feCl);
  // 四、fundUses 合计 ＝ fundUsed
  // fundUses 本体不导出，经 fundLedger 的「提货」流水（kind=use）和 allocFundBatches 的已用观察它
  const BATCH = [{ id: 'b1', date: '2026-01-01', amount: 99999999, kind: 'pay' }];
  const useSum = (FBm, od) => FBm.fundLedger(BATCH, od, prices).events.filter(e => e.kind === 'use').reduce((a, e) => a - e.amount, 0);
  const useN = (FBm, od) => FBm.fundLedger(BATCH, od, prices).events.filter(e => e.kind === 'use').length;
  const sum = useSum(FB, orders), nOwn = own.filter(o => (o.mode === 'in' || o.mode === 'direct') && o.voided !== true).length;
  T.ok(Math.abs(sum - used) < 0.005 && useN(FB, orders) === nOwn, 'fundUses（额度流水提货合计）＝ fundUsed，条数不含寄存货：' + sum.toFixed(2) + ' ＝ ' + used + '，' + nOwn + ' 条');
  T.ok(Math.abs(FB.allocFundBatches(BATCH, orders, prices).used - used) < 0.005, '分批已用 ＝ fundUsed');
  ['api', 'ai'].forEach(c => T.ok(useSum(require('../cloudfunctions/' + c + '/fundbatch.js'), orders) === sum, c + ' fundbatch 镜像流水提货合计同数'));
  // 五、holdDaysOf 不含寄存层，且 breakeven_avg 与 AI 一致
  const hd = P.holdDaysOf(orders), hdOwn = P.holdDaysOf(own);
  T.ok(JSON.stringify(hd) === JSON.stringify(hdOwn) && hd[KEY] > 0, 'holdDaysOf 传原始 orders ＝ 传自营：' + hd[KEY]);
  // 问770：AI 不再输出均价口径保本价，指标行已删；只认先进先出（breakeven_fifo）
  T.ok(!M.ROWS.some(r => r.id === 'breakeven_avg'), 'AI 指标表已无 breakeven_avg（问770 均价口径不再输出）');

  // 撤修反证
  const U0 = loadMut('miniprogram/utils/price.js', FIX_USED_FROM, "  (orders || []).forEach(function (o) {\n    if (!o || o.voided === true) return;");
  const uBad = U0.fundUsed(orders, prices);
  T.ok(uBad > used, '反证① 撤 price.js fundUsed 的剔寄存货 → 已用多出 ' + (uBad - used).toFixed(2) + '，红：' + uBad + ' 对 ' + used);
  T.ok(acu.display !== acu.show(uBad / 10000), '反证① 撤后前端与 AI credit_used 不再一致');
  const F0 = loadMut('miniprogram/utils/fundbatch.js', FIX_USES_FROM, "o.voided !== true && (o.mode === 'in'");
  const sBad = useSum(F0, orders);
  T.ok(Math.abs(sBad - used) > 0.005 && Math.abs(F0.allocFundBatches(BATCH, orders, prices).used - used) > 0.005, '反证② 撤 fundbatch.js fundUses 的剔寄存货 → 流水提货合计、分批已用都与 fundUsed 对不上，红：' + sBad.toFixed(2) + ' 对 ' + used);
  const H0 = loadMut('miniprogram/utils/price.js', FIX_HOLD_FROM, "const live = (orders || []).filter(");
  const hBad = H0.holdDaysOf(orders);
  T.ok(JSON.stringify(hBad) !== JSON.stringify(hdOwn), '反证③ 撤 price.js holdDaysOf 的剔寄存货 → 库龄含寄存层，红：' + hBad[KEY] + ' 对 ' + hdOwn[KEY]);
  T.end();
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
