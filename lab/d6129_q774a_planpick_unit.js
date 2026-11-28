// 演练 d6129（问774a 步2）：planpick.pickPlans 盈利／保本两案纯函数，逐条带反证
//   ① 盈利案按「保本线 be 升序」取、保本案按「be 降序」取；与手算净盈亏对上（391,600／289,900 分）
//   ② 不按进价排：压库久的便宜批利息高，be 反而高于新批（反证：改成按进价排，取批变）
//   ③ 暂估层、无价层不参与，计入 excludedMilli，结论算待核（反证：放行暂估层，excludedMilli 变 0）
//   ④ 两案取批相同 same:true（反证：撤掉比较，same 变 false）
//   ⑤ 两案都亏 verdict:bothLoss（反证：撤掉判断，变 ok）；任一案≥0 不是 bothLoss
//   ⑥ tierOf 档位边界，与 remind_stock.tier30 逐点对拍（反证：边界 < 改 <=，对拍变红）
// 只用演示数，不读线上。
'use strict';
const fs = require('fs'), path = require('path');
const API = path.join(__dirname, '..', 'cloudfunctions/api');
const P = require(path.join(API, 'planpick.js'));
const RS = require(path.join(__dirname, '..', 'cloudfunctions/ai/remind_stock.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
// 撤修：把 planpick.js 里的一段文字换掉，写成同目录临时兄弟文件再 require，用完即删
function rev(from, to) {
  const src = fs.readFileSync(path.join(API, 'planpick.js'), 'utf8');
  if (src.indexOf(from) < 0) throw new Error('反证没改到代码：' + from);
  const tmp = path.join(API, '__rev_planpick.js');
  fs.writeFileSync(tmp, src.split(from).join(to));
  try { delete require.cache[tmp]; return require(tmp); } finally { try { fs.unlinkSync(tmp); } catch (e) {} delete require.cache[tmp]; }
}
const L = (id, code, date, unitYuan, t, x) => Object.assign({ id, code, date, dayNo: 0, leftMilli: t * 1000, leftFen: unitYuan * 100 * t, est: false, priced: true }, x || {});
const base = () => ({ layers: [L('a', 'RK-A001', '2026-10-12', 3310, 25), L('e', 'RK-A004', '2026-10-30', 3320, 20), L('b', 'RK-A002', '2026-10-28', 3385, 30), L('c', 'RK-A003', '2026-11-03', 3452, 25)], price: 345000, qty: 60000, freight: 4500, rate: 45, outDate: '2026-11-08' });
const sig = p => p.allocs.map(a => a.code + ':' + a.milli).join('|');

console.log('\n【d6129】① 两案取批与净盈亏');
{
  const r = P.pickPlans(base());
  ok(sig(r.profit) === 'RK-A001:25000|RK-A004:20000|RK-A002:15000', '盈利案取批＝A001 25 吨、A004 20 吨、A002 15 吨（实 ' + sig(r.profit) + '）');
  ok(sig(r.breakeven) === 'RK-A002:30000|RK-A004:20000|RK-A001:10000', '保本案取批＝A002 30 吨、A004 20 吨、A001 10 吨（实 ' + sig(r.breakeven) + '）');
  ok(r.profit.netFen === 391600 && r.profit.grossFen === 707500 && r.profit.freightFen === 270000 && r.profit.interestFen === 45900, '盈利案 毛利 7,075.00／运费 2,700.00／利息 459.00／净 3,916.00（手算）');
  ok(r.breakeven.netFen === 289900 && r.breakeven.grossFen === 595000 && r.breakeven.interestFen === 35100, '保本案 毛利 5,950.00／利息 351.00／净 2,899.00（手算）');
  ok(r.same === false && r.verdict === 'ok' && r.profit.tone === 'profit' && r.shortMilli === 0, '两案不同、结论 ok、盈利案 tone＝profit、不缺货');
  ok(r.profit.allocs[0].breakevenFen === 336715 && r.profit.allocs[0].marginFen === 8285 && r.profit.allocs[0].days === 27 && r.profit.allocs[0].interestPerTonFen === 1215, '逐批：A001 保本线 3,367.15、余量 82.85、27 天、吨息 12.15（手算）');
  const w = P.pickPlans(Object.assign(base(), { qty: 150000 }));
  ok(w.shortMilli === 50000 && w.verdict === 'pending', '要 150 吨只有 100 吨：缺 50 吨、结论待核');
}

console.log('\n【d6129】② 不按进价排');
{
  const inp = { layers: [L('x', 'RK-X', '2026-07-11', 3300, 10), L('y', 'RK-Y', '2026-11-06', 3340, 10)], price: 345000, qty: 10000, freight: 4500, rate: 45, outDate: '2026-11-08' };
  const r = P.pickPlans(inp);
  ok(sig(r.profit) === 'RK-Y:10000', '老批 X 进价 3,300 压了 120 天（保本线 3,399.00），新批 Y 进价 3,340（保本线 3,385.90）：盈利案选 Y（实 ' + sig(r.profit) + '）');
  const m = rev('a.be - b.be || key2(a, b));\n  const bp', 'a.unit - b.unit || key2(a, b));\n  const bp');
  ok(sig(m.pickPlans(inp).profit) === 'RK-X:10000', '反证：盈利案改按进价排，选了老批 X → 与上面不同，变红');
}

console.log('\n【d6129】③ 暂估层、无价层不参与');
{
  const inp = Object.assign(base(), { layers: base().layers.concat([L('z', 'RK-Z', '2026-11-05', 3000, 10, { est: true }), L('n', 'RK-N', '2026-11-05', 0, 10, { priced: false, leftFen: null })]) });
  const r = P.pickPlans(inp);
  ok(r.excludedMilli === 20000 && r.excluded.join() === 'z,n' && r.verdict === 'pending', '暂估 10 吨＋无价 10 吨不参与：excludedMilli 20,000、结论待核');
  ok(!r.profit.allocs.concat(r.breakeven.allocs).some(a => a.code === 'RK-Z' || a.code === 'RK-N') && r.profit.netFen === 391600, '两案都没用暂估价（3,000 的便宜价没被拿来冒充），净盈亏不变');
  const m = rev('L.est === true || ', 'false || ');
  ok(m.pickPlans(inp).excluded.indexOf('z') < 0, '反证：放行暂估层，z 不再被排除 → 变红');
}

console.log('\n【d6129】④ 两案取批相同');
{
  const inp = { layers: [L('s', 'RK-S', '2026-10-30', 3300, 30)], price: 345000, qty: 10000, freight: 4500, rate: 45, outDate: '2026-11-08' };
  const r = P.pickPlans(inp);
  ok(r.same === true && sig(r.profit) === sig(r.breakeven), '只有一批：same:true');
  ok(P.pickPlans(base()).same === false, '对照：多批不同取法：same:false');
  const m = rev('const same = sig(profit) === sig(breakeven);', 'const same = false;');
  ok(m.pickPlans(inp).same === false, '反证：撤掉比较，同批也报 same:false → 变红');
}

console.log('\n【d6129】⑤ 两案都亏');
{
  const lose = Object.assign(base(), { price: 336000 });
  const r = P.pickPlans(lose);
  ok(r.profit.netFen < 0 && r.breakeven.netFen < 0 && r.verdict === 'bothLoss', '售价 3,360：盈利案净 ' + r.profit.netFen + '、保本案净 ' + r.breakeven.netFen + ' 都亏 → bothLoss');
  const edge = P.pickPlans(Object.assign(base(), { price: 338900 }));
  ok(edge.verdict === 'ok' && edge.profit.netFen === 25600 && edge.profit.allocs.some(a => a.marginFen < 0), '对照：售价 3,389 单有一批余量为负，但整规格净 256.00 元 ≥ 0 → 不算 bothLoss，结论 ok');
  const edge2 = P.pickPlans(Object.assign(base(), { price: 338400 }));
  ok(edge2.verdict === 'bothLoss' && edge2.profit.netFen === -4400, '边界：售价 3,384 整规格净 -44.00 元 → bothLoss（差 1 分钱的另一侧）');
  ok(P.pickPlans(base()).verdict === 'ok', '对照：正常价结论 ok');
  const m = rev('profit.netFen < 0 && breakeven.netFen < 0', 'false');
  ok(m.pickPlans(lose).verdict !== 'bothLoss', '反证：撤掉判断，两案都亏也不报 → 变红');
  ok(P.pickPlans({}).verdict === 'unavailable' && P.pickPlans(Object.assign(base(), { price: 0 })).verdict === 'unavailable', '入参不全、价格为 0：unavailable，不编数');
}

console.log('\n【d6129】⑥ tierOf 边界与 tier30 对拍');
{
  const pts = [-100, -1, 0, 1, 44, 45, 46, 314, 315, 316, 1000];
  const want = { '-100': 'below', '-1': 'below', '0': 'at', '1': 'at', '44': 'at', '45': 'near', '46': 'near', '314': 'near', '315': 'near', '316': 'profit', '1000': 'profit' };
  ok(pts.every(v => P.tierOf(v, 45, 7) === want[v]), '边界逐点：<0 below／0～44 at／45～315 near／≥316 profit');
  ok(pts.every(v => P.tierOf(v, 45, 7) === RS.tier30(v, 7)), 'planpick.tierOf 与 remind_stock.tier30 在 ' + pts.length + ' 个点上一致');
  ok([1, 3, 14].every(nd => pts.every(v => P.tierOf(v, 45, nd) === RS.tier30(v, nd))), '近天数改 1／3／14 天，两边仍一致');
  const m = rev('if (marginFen < rateFen) return \'at\';', 'if (marginFen <= rateFen) return \'at\';');
  ok(!pts.every(v => m.tierOf(v, 45, 7) === RS.tier30(v, 7)), '反证：边界 < 改 <=，45 分落进 at，对拍变红');
}
console.log(bad ? '\n❌ d6129：' + bad + ' 红' : '\n✅ d6129：全绿');
process.exit(bad ? 1 : 0);
