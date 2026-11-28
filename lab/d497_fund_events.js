// 演练 d497 · 2026-10-03 V1-1 A2-3（审核「V1-1剩余-A1守恒与A2六条」、Codex 任务书 C4/C9、全量检查任务书 §2 A2-3）
// 预付负数按事件：录错冲回（原批原日）、退款（退款日＋凭证）、重分类（一对净 0）、历史没分类负数进待核（不参与分摊、不推用完日、不丢）。
// 北京日事件流稳定排序：同日 打款/冲回 → 重分类 → 退款 → 提货；同类按 id / 单号 / _id；打乱输入结果不变；反转决胜键的变异必须红。
// fundUsed 不变；看板 allocFundBatches 输出对 HEAD 不变；页面、qUnitCost fb 同一样本同数。
// 2026-10-03 195 补（审核 a759967 核后意见）：⑪ 新行把旧行挤进待核也拒（写前写后比待核集合）、日期话术分类型、报错不出「冲回」、fb 待核额和每批退款取千元；
//   反证 M5～M7（子进程，内存里改 api 源码）各红对应条；不是 git 仓库时 ⑧ k1、k2 明确跳过单计（同 d490、d496）。
// 2026-10-03 195 补二（审核 56aea19 核后意见）：⑫ 删批也比删前删后待核集合（y1 复现、y2 正常删照删）；fb 的 total、每批 amount 取千元（y3、y4）；
//   反证 M8～M10 各红对应条。u1 的 total、amount 期望随口径改成取千元（明示，审核 195 补二 2 定）。
// 用法：node lab/d497_fund_events.js        （D497_CHILD=1 不跑反证）
require('./clock_after_launch');
const fs = require('fs'), path = require('path'), Module = require('module'), cp = require('child_process');
if (process.env.D497_PATCH) {   // 反证：只在内存里改源码；[文件名正则, 原文, 改成]，可多组（同 d496）
  const PS = JSON.parse(process.env.D497_PATCH), rd = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = rd.apply(fs, arguments);
    let t = null;
    PS.forEach(function (P) {
      if (new RegExp(P[0]).test(String(f))) { t = t === null ? String(s) : t; if (t.indexOf(P[1]) < 0) throw new Error('反证找不到原文：' + P[1]); t = t.split(P[1]).join(P[2]); }
    });
    return t === null ? s : t;
  };
}
const CHILD = !!process.env.D497_CHILD;
let skip = 0;
const ROOT = path.join(__dirname, '..');
const FBP = path.join(ROOT, 'miniprogram', 'utils', 'fundbatch.js');
const F = require(FBP);
const { fundUsed } = require(path.join(ROOT, 'miniprogram', 'utils', 'price.js'));
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const J = x => JSON.stringify(x);

// 已结算入库单：lineCost 直接取 costAmount
const buy = (id, date, amount, mode) => ({ _id: id, code: 'RK-' + id, mode: mode || 'in', voided: false, date: date, party: '山西建龙实业',
  items: [{ spec: 'Φ12×9000', weight: amount < 0 ? -30 : 30, settled: true, costAmount: amount, costPrice: Math.abs(amount) / 30 }] });   // 负数订正单按负吨录（同 d268 Y29）
const pay = (id, date, amount) => ({ id: id, date: date, amount: amount });
// 从源码造变异模块（相对 require 照常解析）
function mutant(rep) {
  let src = fs.readFileSync(FBP, 'utf8');
  for (const [a, b] of rep) { if (src.indexOf(a) < 0) throw new Error('变异找不到原文：' + a); src = src.split(a).join(b); }
  const m = new Module(FBP, null); m.filename = FBP; m.paths = Module._nodeModulePaths(path.dirname(FBP)); m._compile(src, FBP);
  return m.exports;
}
function shuffle(a, seed) { const r = a.slice(); let s = seed; for (let i = r.length - 1; i > 0; i--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor(s / 233280 * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; }

console.log('\n【d497】V1-1 A2-3 预付负数按事件');

// ── ① 历史没分类的负数：待核，不参与分摊、不推用完日、不丢 ──
console.log('\n① 历史没分类负数进待核');
const B0 = [pay('b1', '2026-09-01', 1000000), pay('b2', '2026-09-10', 500000)];
const O0 = [buy('x1', '2026-09-05', 900000), buy('x2', '2026-09-12', 300000)];
const a0 = F.allocFundEvents(B0, O0, []);
const a1 = F.allocFundEvents(B0.concat([{ id: 'n1', date: '2026-09-11', amount: -200000, note: '冲销' }]), O0, []);
ok('p1', J(a1.batches) === J(a0.batches) && a1.used === a0.used && a1.total === a0.total, '分批、已用、总额和没这条时一样（不参与分摊）：b1 用完 ' + a1.batches[0].doneDate + '、b2 剩 ' + a1.batches[1].remain);
ok('p2', a1.pending.length === 1 && a1.pending[0].id === 'n1' && a1.pending[0].why === '冲销未分类' && a1.pendingAmt === -200000, '列进待核，带原因（不丢）：' + J(a1.pending));
ok('p3', a1.batches[0].doneDate === '2026-09-12', '用完日只由提货推：b1 在 09-12 用完（旧算法冲销先扣、09-12 前就推满）');
const L1 = F.fundLedger(B0.concat([{ id: 'n1', date: '2026-09-11', amount: -200000 }]), O0, []);
const pe = L1.events.find(e => e.kind === 'pending');
ok('p4', pe && pe.label === '冲销未归类' && pe.before === pe.after && L1.balance === 300000, '流水照列「冲销未归类」（问1166 起不显待核），前后余额相同，结余 30 万：' + (pe && pe.before + '→' + pe.after));
const aOld = F.allocFundBatches(B0.concat([{ id: 'n1', date: '2026-09-11', amount: -200000 }]), O0, []);
// 2026-10-04 口径变更带出（R6 F1/F2，审核按缺陷修）：看板 allocFundBatches 改为 allocFundEvents 的投影，原断言「旧算法确有差别」改为「看板与额度页同数」；改前差别在 ⑧ k1 对 bb30a1c 证
ok('p5', aOld.total === a1.total && aOld.remain === a1.remain && aOld.negative === 0 && J(aOld.batches.map(b => [b.id, b.remain, b.doneDate])) === J(a1.batches.map(b => [b.id, b.remain, b.doneDate])), '看板 allocFundBatches 与额度页同数（总 ' + aOld.total + '、b2 剩 ' + aOld.batches[1].remain + '，额度页 ' + a1.batches[1].remain + '）');
const aT = F.allocFundEvents([pay('b1', '2026-09-01', 100), { id: 'k1', date: '2026-09-02', amount: -10, kind: 'reverse', of: 'b1' }, { id: 'k2', date: '2026-09-02', amount: -10, kind: 'refund', reason: 'x' }, { id: 'k3', date: '2026-09-02', amount: 5, kind: 'zz' }], [], []);
ok('p6', J(aT.pending.map(p => p.id + ':' + p.why)) === J(['k1:冲回缺原批或原因', 'k2:退款缺凭证或原因', 'k3:类型不明']), '缺字段、不认识的类型都进待核：' + J(aT.pending.map(p => p.why)));

// ── ② 录错冲回：在原批、原日减 ──
console.log('\n② 录错冲回');
const B2 = B0.concat([{ id: 'r1', date: '2026-09-20', amount: -200000, kind: 'reverse', of: 'b2', reason: '录多了' }]);
const a2 = F.allocFundEvents(B2, O0, []);
ok('r1', a2.batches[1].amount === 300000 && a2.batches[1].origAmount === 500000 && a2.batches[1].reversed === 200000, 'b2 从 50 万减到 30 万（原批上减）');
ok('r2', a2.batches[0].used === 1000000 && a2.batches[0].doneDate === '2026-09-12' && a2.batches[1].used === 200000 && a2.batches[1].remain === 100000, 'b1 照常 09-12 用完；b2 已用 20 万剩 10 万');
ok('r3', a2.total === 1300000 && a2.pending.length === 0, '总额 130 万（＝fundSum），无待核');
const L2 = F.fundLedger(B2, O0, []);
const iR = L2.events.findIndex(e => e.kind === 'reverse'), iP = L2.events.findIndex(e => e.kind === 'pay' && e.date === '2026-09-10');
ok('r4', iR === iP + 1 && L2.events[iR].date === '2026-09-10' && L2.events[iR].label === '更正', '流水：冲回记在原批那天、紧跟原批（不装成 09-20 新的一笔）');
const a2x = F.allocFundEvents(B0.concat([{ id: 'r1', date: '2026-09-20', amount: -600000, kind: 'reverse', of: 'b2', reason: 'x' }, { id: 'r2', date: '2026-09-20', amount: -1, kind: 'reverse', of: 'nope', reason: 'x' }]), O0, []);
ok('r5', a2x.pending.map(p => p.why).join('|') === '冲回超过原批|冲回找不到原批' && a2x.batches[1].amount === 500000, '冲回超过原批、找不到原批 → 待核，原批不动');

// ── ③ 退款：退款日、从没用的里退 ──
console.log('\n③ 退款');
const B3 = [pay('b1', '2026-09-01', 1000000), pay('b2', '2026-09-10', 500000), { id: 'f1', date: '2026-09-08', amount: -300000, kind: 'refund', refNo: 'TK001', reason: '厂里退回' }];
const O3 = [buy('x1', '2026-09-05', 600000), buy('x2', '2026-09-20', 200000)];
const a3 = F.allocFundEvents(B3, O3, []);
ok('f1', a3.batches[0].used === 700000 && a3.batches[0].refunded === 300000 && a3.batches[0].doneDate === '2026-09-20' && a3.batches[1].used === 100000, '09-08 退 30 万：b1 已用 60 + 退 30，09-20 再提 20 万扣光 b1（用完 09-20）、10 万进 b2');
ok('f2', a3.used === 800000 && a3.total === 1200000 && a3.refunded === 300000 && a3.remain === 400000, '已用只算提货 80 万，总额 120 万（＝fundSum），剩 40 万');
const B3m = [pay('b1', '2026-09-01', 1000000), { id: 'f1', date: '2026-10-08', amount: -300000, kind: 'refund', refNo: 'TK001', reason: 'x' }];
const a3m = F.allocFundEvents(B3m, [buy('x1', '2026-09-05', 600000), buy('x2', '2026-10-20', 200000)], []);
ok('f3', a3m.batches[0].refunded === 300000 && a3m.batches[0].used === 700000 && a3m.batches[0].remain === 0 && a3m.over === 100000 && a3m.batches[0].doneDate === '2026-10-20', '跨月：10-08 退 30 万后 10-20 提 20 万，只剩 10 万可扣，超 10 万');
const a3o = F.allocFundEvents([pay('b1', '2026-09-01', 100000), { id: 'f1', date: '2026-09-08', amount: -150000, kind: 'refund', refNo: 'T', reason: 'x' }], [], []);
ok('f4', a3o.refundOver === 50000 && a3o.refunded === 100000 && a3o.total === -50000 && a3o.batches[0].used === 0, '退款超过没用的：退满 10 万，多的 5 万记 refundOver');

// ── ④ 重分类：一对、净 0 ──
console.log('\n④ 重分类');
const RC = (neg, pos, pid, amt) => [{ id: pid + 'a', date: '2026-09-15', amount: -amt, kind: 'reclass', of: neg, pairId: pid, reason: '记错批' }, { id: pid + 'b', date: '2026-09-15', amount: amt, kind: 'reclass', of: pos, pairId: pid, reason: '记错批' }];
const a4 = F.allocFundEvents(B0.concat(RC('b1', 'b2', 'P1', 100000)), O0, []);
ok('c1', a4.total === a0.total && a4.batches[0].amount === 900000 && a4.batches[1].amount === 600000 && a4.batches[0].moved === -100000, '总额不变（净 0），b1 挪 10 万到 b2');
const a4b = F.allocFundEvents(B0.concat([RC('b1', 'b2', 'P1', 100000)[0]]), O0, []);
const a4c = F.allocFundEvents(B0.concat(RC('b1', 'b2', 'P1', 100000).map((x, i) => i ? Object.assign({}, x, { amount: 90000 }) : x)), O0, []);
const a4d = F.allocFundEvents(B0.concat(RC('b1', 'b1', 'P1', 100000)), O0, []);
ok('c2', a4b.pending.length === 1 && a4c.pending.length === 2 && a4d.pending.length === 2 && J(a4c.batches) === J(a0.batches), '缺一半、两边不等、挪给自己 → 整对待核，分批不动');

// ── ⑤ 部分 / 超额 / 负数订正 ──
console.log('\n⑤ 部分、超额、负数订正');
const a5 = F.allocFundEvents(B0, [buy('x1', '2026-09-05', 1600000)], []);
ok('o1', a5.over === 100000 && a5.used === 1500000 && a5.remain === 0, '提 160 万：两批扣光，超 10 万');
const a5b = F.allocFundEvents(B0, [buy('x1', '2026-09-05', 1600000), buy('x2', '2026-09-20', -300000)], []);
ok('o2', a5b.over === 0 && a5b.used === 1300000 && a5b.batches[1].remain === 200000 && a5b.batches[1].doneDate === '', '09-20 订正 −30 万：先冲超额 10 万，再从 b2 退回 20 万，b2 不再算用完');
ok('o3', a5b.used + a5b.over === fundUsed(O0.slice(0, 0).concat([buy('x1', '2026-09-05', 1600000), buy('x2', '2026-09-20', -300000)]), []), 'used＋over＝fundUsed（fundUsed 口径不变）');

// ── ⑥ 同日先后：打乱不变、unsureDays、反转决胜键必红 ──
console.log('\n⑥ 同日先后');
const B6 = [pay('b1', '2026-09-01', 1000000), pay('b2', '2026-09-01', 1000000), { id: 'f9', date: '2026-09-15', amount: -200000, kind: 'refund', refNo: 'T9', reason: 'x' }];
const O6 = [buy('a1', '2026-09-02', 900000), buy('a2', '2026-09-15', 500000), buy('a3', '2026-09-15', -50000), buy('a4', '2026-09-15', 30000, 'direct')];
const g6 = J(F.allocFundEvents(B6, O6, [])), gl6 = J(F.fundLedger(B6, O6, []));
let same = true, sameL = true;
for (let k = 1; k <= 30; k++) {
  if (J(F.allocFundEvents(shuffle(B6, k), shuffle(O6, k * 7), [])) !== g6) same = false;
  if (J(F.fundLedger(shuffle(B6, k), shuffle(O6, k * 7), [])) !== gl6) sameL = false;
}
ok('s1', same && sameL, '同日（两批同日打款、退款＋提货＋订正同日）输入打乱 30 次：分摊、流水逐字相同');
const a6 = JSON.parse(g6);
ok('s2', J(a6.unsureDays) === J(['2026-09-15']), '09-15 退款与提货同日、提货有正有负 → unsureDays：' + J(a6.unsureDays));
ok('s3', a6.batches[0].used === 900000 && a6.batches[0].refunded === 100000 && a6.batches[0].doneDate === '2026-09-15', '同日先退款后提货：b1 退 10 万用满（金样）');
// 变异甲：同日提货排到退款前面（业务优先级反了）
const M1 = mutant([["return { date: r.date, p: 2,", "return { date: r.date, p: 4,"]]);
const m1 = M1.allocFundEvents(B6, O6, []);
ok('M1', !(m1.batches[0].used === 900000 && m1.batches[0].refunded === 100000), '反证：退款排到提货后 → 金样 s3 不成立（b1 已用 ' + m1.batches[0].used + '、退 ' + m1.batches[0].refunded + '）');
// 变异乙：同类决胜键（单号）反过来
const B7 = [pay('b1', '2026-09-01', 100000)];
const O7 = [buy('a1', '2026-09-02', 100000), buy('a2', '2026-09-20', 50000), buy('a3', '2026-09-20', -30000)];
const g7 = F.allocFundEvents(B7, O7, []);
ok('s4', g7.batches[0].doneDate === '2026-09-02' && g7.over === 20000, '金样：09-20 先 RK-a2（＋5 万超额）后 RK-a3（−3 万冲超额），b1 用完日留 09-02');
const M2 = mutant([["return cmpKey([x.date, fs(x.p), x.k[0], x.k[1]], [y.date, fs(y.p), y.k[0], y.k[1]]);", "return cmpKey([x.date, fs(x.p), y.k[0], y.k[1]], [y.date, fs(y.p), x.k[0], x.k[1]]);"]]);
const m2 = M2.allocFundEvents(B7, O7, []);
ok('M2', m2.batches[0].doneDate !== '2026-09-02', '反证：单号决胜键反过来 → 用完日变成 ' + m2.batches[0].doneDate + '（金样 s4 不成立）');
// 流水同理：同日提货按单号排，反过来流水顺序就变
const gL7 = F.fundLedger(B7, O7, []).events.map(e => e.code || e.kind).join(',');
const M2L = mutant([["events.sort(function (x, y) { return cmpKey(x.sk, y.sk); });", "events.sort(function (x, y) { return x.sk[0] !== y.sk[0] || x.sk[1] !== y.sk[1] ? cmpKey(x.sk, y.sk) : cmpKey(y.sk, x.sk); });"]]);
const mL7 = M2L.fundLedger(B7, O7, []).events.map(e => e.code || e.kind).join(',');
ok('s5', gL7 === 'pay,RK-a1,RK-a2,RK-a3', '金样：流水 ' + gL7);
ok('M2L', mL7 !== gL7, '反证：流水同类决胜键反过来 → ' + mL7);
// 变异丙：批次同日不按 id 排（按输入顺序）→ 打乱就变
const M3 = mutant([["pays.sort(function (x, y) { return cmpKey([x.date, x.id], [y.date, y.id]); });", "pays.sort(function (x, y) { return x.date < y.date ? -1 : (x.date > y.date ? 1 : 0); });"]]);
let diff3 = false;
for (let k = 1; k <= 30; k++) if (J(M3.allocFundEvents(shuffle(B6, k), O6, [])) !== J(M3.allocFundEvents(B6, O6, []))) diff3 = true;
ok('M3', diff3, '反证：同日批次不用 id 决胜 → 打乱输入结果会变');
// 变异丁：没分类的负数照旧当打款前先扣
const M4 = mutant([["else hold(r, r.amount < 0 ? '冲销未分类' : '类型不明');", "else if (r.amount < 0) pays.push(Object.assign(r, { amount: r.amount })); else hold(r, '类型不明');"]]);
let m4ok = true; try { const m4 = M4.allocFundEvents(B0.concat([{ id: 'n1', date: '2026-09-11', amount: -200000 }]), O0, []); m4ok = J(m4.batches) === J(a0.batches) && m4.pending.length === 1; } catch (e) { m4ok = false; }
ok('M4', !m4ok, '反证：没分类负数不进待核 → p1/p2 不成立');

// ── ⑦ 重放、守恒 ──
console.log('\n⑦ 重放、守恒');
const samples = [[B0, O0], [B2, O0], [B3, O3], [B3m, [buy('x1', '2026-09-05', 600000), buy('x2', '2026-10-20', 200000)]], [B6, O6], [B0.concat(RC('b1', 'b2', 'P1', 100000)), O0], [B0, [buy('x1', '2026-09-05', 1600000), buy('x2', '2026-09-20', -300000)]]];
let rep = true, cons = true, sumOk = true;
samples.forEach(([b, o]) => {
  const x = F.allocFundEvents(b, o, []);
  if (J(F.allocFundEvents(JSON.parse(J(b)), JSON.parse(J(o)), [])) !== J(x) || J(F.allocFundEvents(b, o, [])) !== J(x)) rep = false;
  if (Math.abs(x.total - (x.used + x.remain - x.refundOver)) > 0.005) cons = false;
  const fsum = Math.round(b.reduce((s, r) => s + Number(r.amount), 0) * 100) / 100;
  if (Math.abs(fsum - (x.total + x.pendingAmt)) > 0.005) sumOk = false;
  if (Math.abs(F.fundTotal(b) - x.total) > 0.005) sumOk = false;   // 2026-10-04 R6 F1：fundSum（页头额度）＝fundTotal＝总额，不含待核
  const L = F.fundLedger(b, o, []);
  if (Math.abs(L.balance - (x.total - fundUsed(o, []))) > 0.005) sumOk = false;
});
ok('t1', rep, '重放：同一输入跑两遍、JSON 往返后再跑，逐字相同');
ok('t2', cons, '守恒：总额＝已用＋剩余−退款超出（7 个样本）');
ok('t3', sumOk, '总额＋待核＝全部行合计；fundSum（页头额度，R6 F1 起＝fundTotal）＝总额；流水结余＝总额−fundUsed（7 个样本）');

// ── ⑧ 看板旧算法对 HEAD 不变、页面不动 ──
console.log('\n⑧ 看板冻结');
// 195 补：不是 git 仓库（审核快照）时 k1、k2 明确跳过、单独计数，不抛
const GIT = (() => { try { cp.execSync('git rev-parse --verify -q HEAD^{commit}', { cwd: ROOT, stdio: 'ignore' }); return true; } catch (e) { return false; } })();
if (!GIT) { skip += 2; console.log('  ⏭  k1、k2 需 git（本目录不是仓库），跳过'); }
else {
  // 2026-10-04 口径变更带出（R6 F1/F2）：原「对 HEAD 逐字相同（8 个样本）」改为对改前 bb30a1c：
  //   只有正数打款的样本逐字相同（生产形状）；带负数的样本改为与额度页 allocFundEvents 同数（看板不再先扣冲销）
  const headSrc = cp.execSync('git show bb30a1c:miniprogram/utils/fundbatch.js', { cwd: ROOT }).toString();
  const hm = new Module(FBP, null); hm.filename = FBP; hm.paths = Module._nodeModulePaths(path.dirname(FBP)); hm._compile(headSrc, FBP);
  let boardSame = true, nPos = 0, nNeg = 0, nDiff = 0;
  const posOnly = [[B0, O0], [B0, [buy('x1', '2026-09-05', 1600000), buy('x2', '2026-09-20', -300000)]], [[pay('a', '2026-08-14', 4800000), pay('b', '2026-09-10', 1300000), pay('c', '2026-09-26', 1850000)], O0]];
  posOnly.forEach(([b, o]) => { nPos++; if (J(hm.exports.allocFundBatches(b, o, [])) !== J(F.allocFundBatches(b, o, []))) boardSame = false; });
  samples.concat([[B0.concat([{ id: 'n1', date: '2026-09-11', amount: -200000 }]), O0]]).filter(([b]) => b.some(r => Number(r.amount) < 0)).forEach(([b, o]) => {
    nNeg++; const nb = F.allocFundBatches(b, o, []), ev = F.allocFundEvents(b, o, []);
    if (J(hm.exports.allocFundBatches(b, o, [])) !== J(nb)) nDiff++;
    if (!(nb.total === ev.total && nb.used === ev.used && nb.remain === ev.remain && nb.over === ev.over && nb.pct === ev.pct && J(nb.batches.map(x => [x.id, x.used, x.remain, x.doneDate])) === J(ev.batches.map(x => [x.id, x.used, x.remain, x.doneDate])))) boardSame = false;
  });
  ok('k1', boardSame && nDiff > 0, 'allocFundBatches：只有正数的 ' + nPos + ' 个样本与 bb30a1c 逐字相同；带负数的 ' + nNeg + ' 个样本与额度页同数（其中 ' + nDiff + ' 个与改前不同＝R6 F1/F2 修的差）');
  const stockDiff = cp.execSync('git diff HEAD -- miniprogram/pages/stock/', { cwd: ROOT }).toString();
  ok('k2', stockDiff === '', '看板页 stock/ 无改动');
}

// ── ⑨ 服务端记一笔 ──
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const MSGS = [];   // 收集服务端回给用户的报错，⑪ x4 扫「冲回」
const call = async (o, ev) => { as(o); const r = await api.main(ev); if (r && r.ok === false && r.msg) MSGS.push(r.msg); return r; };
// 2026-10-03 口径随 V1-3 甲①（10dc971）变：分公司领导的 qUnitCost.fb 取上一整周封存快照（首次读封 v1、之后不变）。本演练每个小节自己重种额度，
//   所以 fb 每次读之前先清封存集合，让快照按当前小节的种子重封——期望值本身（千元、不倒推）一字没改。
const callFb = async () => { delete S.uc_week_snap; return call('o-bE', { action: 'qUnitCost', fb: true }); };
const CFG = () => S.millstock.find(x => x._id === 'CONFIG');
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active', phoneVerified: true },
             { _id: 'bE', _openid: 'o-bE', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '集采分公司' }];
  S.millstock = [{ _id: 'CONFIG', fundRev: 1, fundLimit: 1500000, fundBatches: [
    { id: 'b1', date: '2026-09-01', amount: 1000000, note: '第一批' }, { id: 'b2', date: '2026-09-10', amount: 500000, note: '第二批' },
    { id: 'n1', date: '2026-09-11', amount: -200000, note: '老冲销' }] }];
  S.orders = O0.map(o => Object.assign({}, o)); S.prices = []; S.oplogs = []; S.plans = [];
}
(async () => {
  console.log('\n⑨ 服务端');
  seed();
  let r = await call('o-b', { action: 'addFundBatch', date: '2026-09-20', amount: -1000 });
  ok('v1', !r.ok && r.msg === '没选类型' && CFG().fundBatches.length === 3, '不带类型的负数拒：' + r.msg);
  r = await call('o-b', { action: 'addFundBatch', date: '2026-09-20', amount: -1000, kind: 'zz' });
  ok('v2', !r.ok, '类型不认识拒：' + r.msg);
  r = await call('o-b', { action: 'addFundBatch', date: '2026-09-20', amount: 1000, kind: 'refund', refNo: 'T', reason: 'x' });
  ok('v3', !r.ok, '退款填正数拒：' + r.msg);
  r = await call('o-b', { action: 'addFundBatch', date: '2026-09-20', amount: -1000, kind: 'reverse', of: 'b2' });
  ok('v4', !r.ok && /原因/.test(r.msg), '冲回没原因拒：' + r.msg);
  r = await call('o-b', { action: 'addFundBatch', date: '2026-09-20', amount: -1000, kind: 'reverse', of: 'nope', reason: 'x' });
  ok('v5', !r.ok && r.msg === '原批找不到', '冲回原批不存在拒：' + r.msg);
  r = await call('o-b', { action: 'addFundBatch', date: '2026-09-20', amount: -1000, kind: 'reverse', of: 'n1', reason: 'x' });
  ok('v6', !r.ok && r.msg === '原批找不到', '冲回挂到老冲销（不是打款批）上拒：' + r.msg);
  r = await call('o-b', { action: 'addFundBatch', date: '2026-09-20', amount: -1000, kind: 'refund', reason: 'x' });
  ok('v7', !r.ok && /凭证/.test(r.msg), '退款没凭证拒：' + r.msg);
  r = await call('o-b', { action: 'addFundBatch', date: '2026-09-20', amount: 1000, kind: 'reclass', from: 'b1', to: 'b1', reason: 'x' });
  ok('v8', !r.ok, '重分类挪给自己拒：' + r.msg);
  r = await call('o-b', { action: 'addFundBatch', date: '2026-09-20', amount: 2000000, kind: 'reclass', from: 'b2', to: 'b1', reason: 'x' });
  ok('v9', !r.ok && r.msg === '调批次两批对不上' && CFG().fundBatches.length === 3, '重分类挪超原批拒：' + r.msg);
  r = await call('o-b', { action: 'addFundBatch', date: '2026-09-20', amount: -200000, kind: 'reverse', of: 'b2', reason: '录多了' });
  const rv = CFG().fundBatches.find(b => b.kind === 'reverse');
  // 2026-10-04 口径变更带出（R6 F1/F2）：fundSum 改走 fundTotal，老的未分类冲销 −20 万待核不算；原期望值减了这 20 万
  ok('w1', r.ok && rv && rv.of === 'b2' && rv.reason === '录多了' && CFG().fundLimit === 1300000, '冲回记上，带原批、原因；fundLimit＝fundSum 130 万（老的未分类冲销待核不算）');
  r = await call('o-b', { action: 'addFundBatch', date: '2026-09-25', amount: -50000, kind: 'refund', refNo: 'ｔｋ 01', reason: '退回' });
  const rf = CFG().fundBatches.find(b => b.kind === 'refund');
  ok('w2', r.ok && rf && rf.refNo === 'TK01' && rf.date === '2026-09-25', '退款记上，凭证规范化 TK01、日期＝退款日');
  r = await call('o-b', { action: 'addFundBatch', date: '2026-09-26', amount: 100000, kind: 'reclass', from: 'b1', to: 'b2', reason: '记错批' });
  const pr = CFG().fundBatches.filter(b => b.kind === 'reclass');
  ok('w3', r.ok && pr.length === 2 && pr[0].pairId === pr[1].pairId && pr[0].amount + pr[1].amount === 0 && CFG().fundLimit === 1250000, '重分类一次写一对（同 pairId、净 0），总额不变（125 万，R6 F1 起不含待核）');
  r = await call('o-b', { action: 'delFundBatch', id: 'b2' });
  ok('w4', !r.ok && r.msg === '这一批还有关联记录，删不了', '有冲回、重分类挂着的批删不了：' + r.msg);
  r = await call('o-b', { action: 'delFundBatch', id: pr[1].id });
  ok('w5', r.ok && CFG().fundBatches.filter(b => b.kind === 'reclass').length === 0, '删重分类一条 → 一对一起删');
  const ol = (S.oplogs || []).map(x => J(x)).join('\n');
  ok('w6', /更正/.test(ol) && /原批 b2/.test(ol) && /退款日 2026-09-25/.test(ol) && /凭证 TK01/.test(ol) && /b1 → b2/.test(ol), '账本记得类型、原批、退款日、凭证、挪向');

  // ⑩ 同一样本：页面（公司领导本地算）与 qUnitCost fb（分公司领导服务端算）同数；流水结余＝页头额度−已用＋待核
  console.log('\n⑩ 同样本同数');
  const cf = await call('o-b', { action: 'getConfig' });
  const uc = await callFb();
  const fb = uc.data && uc.data.fb;
  // 2026-10-03 口径随 V1-3 甲①（10dc971）变：fb 是上一整周封存快照，只认周日及以前的款和单；本地算对照也截到同一个周日。其余判据不动
  const SUNW = ((uc.data || {}).week || {}).weekTo || '9999-12-31';
  const locAll = F.allocFundEvents(cf.data.fundBatches, S.orders, []);   // 实时全量，u2（页头额度）用
  const loc = F.allocFundEvents(cf.data.fundBatches.filter(b => String(b.date || '') <= SUNW), S.orders.filter(o => String(o.date || '') <= SUNW), []);
  const k1 = v => Math.round(v / 1000) * 1000;
  // 195 补二 2 口径变更（明示）：total、每批 amount 原为原值，改成取千元
  // 2026-10-04 收口：额度只给公司领导、贸易分公司领导，分公司领导 qUnitCost 不再带 fb/used（原取千元判据随之作废）
  ok('u1', uc.ok && uc.data && uc.data.fb === undefined && uc.data.used === undefined, '分公司领导 qUnitCost 不再带额度：fb ' + typeof (uc.data || {}).fb + '、used ' + typeof (uc.data || {}).used);
  // 终版合并：u1/u3 取 wq 收口判据（分公司领导 qUnitCost 不带额度），u2 取 R6 F1/F2 统一规则（页头额度＝分摊总额，待核不算）
  // 2026-10-04 口径变更带出（R6 F1/F2）：原「页头额度＝分摊总额＋待核」改为「页头额度＝分摊总额」（待核分类前不算）
  ok('u2', Math.abs(cf.data.fundLimit - locAll.total) < 0.005 && locAll.pendingAmt !== 0, '页头额度 ' + cf.data.fundLimit + '＝分摊总额 ' + locAll.total + '（待核 ' + locAll.pendingAmt + ' 不算）');
  // 2026-10-04 收口：额度只给公司领导、贸易分公司领导，分公司领导 qUnitCost 不再带 fb/used（原取千元判据随之作废）
  ok('u3', uc.ok && !/fundLimit|fundBatches|"fb"/.test(J(uc.data)), 'qUnitCost 整包不出 fb、fundLimit、fundBatches');
  // ⑪ 195 补（审核 a759967 核后意见）
  console.log('\n⑪ 195 补');
  // x1 隔离审复现：A=100、B=100，重分类 K/Kb 从 A 挪 80 到 B；再冲 A 50——新行本身不待核，但 A 只剩 50，K、Kb 会被挤进待核 → 整笔不记
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active', phoneVerified: true },
             { _id: 'bE', _openid: 'o-bE', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '集采分公司' }];
  S.millstock = [{ _id: 'CONFIG', fundRev: 1, fundLimit: 200, fundBatches: [
    { id: 'A', date: '2026-09-01', amount: 100 }, { id: 'B', date: '2026-09-02', amount: 100 },
    { id: 'K', date: '2026-09-03', amount: -80, kind: 'reclass', of: 'A', pairId: 'K', reason: '挪批' },
    { id: 'Kb', date: '2026-09-03', amount: 80, kind: 'reclass', of: 'B', pairId: 'K', reason: '挪批' }] }];
  S.orders = []; S.prices = []; S.oplogs = []; S.plans = [];
  const pre = F.classifyFund(CFG().fundBatches).pending.length;
  r = await call('o-b', { action: 'addFundBatch', date: '2026-09-04', amount: -50, kind: 'reverse', of: 'A', reason: '录多了' });
  ok('x1', pre === 0 && !r.ok && r.msg === '调批次两批对不上' && CFG().fundBatches.length === 4 && CFG().fundLimit === 200 && F.classifyFund(CFG().fundBatches).pending.length === 0,
    '新冲减把旧重分类挤进待核 → 拒、不落库（' + (r.msg || 'ok') + '，批数 ' + CFG().fundBatches.length + '）');
  // x2 已经在待核里的旧行不挡无关的新一笔（只比「多出来的」）
  CFG().fundBatches.push({ id: 'n9', date: '2026-08-30', amount: -7, note: '老冲销' });
  r = await call('o-b', { action: 'addFundBatch', date: '2026-09-05', amount: -10, kind: 'reverse', of: 'B', reason: '录多了' });
  ok('x2', r.ok && CFG().fundBatches.length === 6, '原有待核的老冲销在，另冲 B 10 照记（' + (r.msg || 'ok') + '）');
  // x3 日期话术分类型
  const d1 = await call('o-b', { action: 'addFundBatch', date: '2026-02-30', amount: -10, kind: 'refund', refNo: 'T9', reason: 'x' });
  const d2 = await call('o-b', { action: 'addFundBatch', date: '2026-02-30', amount: -10, kind: 'reverse', of: 'B', reason: 'x' });
  const d3 = await call('o-b', { action: 'addFundBatch', date: '2026-02-30', amount: 10 });
  ok('x3', d1.msg === '退款日期不是有效日期' && d2.msg === '日期不是有效日期' && d3.msg === '打款日期不是有效日期', '日期话术：' + [d1.msg, d2.msg, d3.msg].join(' / '));
  const d4 = await call('o-b', { action: 'addFundBatch', date: '2026-09-06', amount: 10, kind: 'reverse', of: 'B', reason: 'x' });
  const d5 = await call('o-b', { action: 'addFundBatch', date: '2026-09-06', amount: -10, kind: 'reverse', reason: 'x' });
  const d6 = await call('o-b', { action: 'addFundBatch', date: '2026-09-06', amount: 10, kind: 'reclass', from: 'A', reason: 'x' });
  ok('x4', d4.msg === '金额方向不对' && d5.msg === '没选原批' && d6.msg === '调批次没选两批', '只说哪里不对：' + [d4.msg, d5.msg, d6.msg].join(' / '));
  ok('x5', MSGS.length >= 12 && MSGS.every(m => m.indexOf('冲回') < 0), '本演练服务端回的 ' + MSGS.length + ' 条报错都不出「冲回」' + (MSGS.filter(m => m.indexOf('冲回') >= 0).join('｜')));
  // x6 fb 给分公司领导：待核额取千元；每批 remain 用取整后的退款算（amount − remain 倒推不出精确退款）
  S.millstock = [{ _id: 'CONFIG', fundRev: 1, fundLimit: 864199, fundBatches: [
    { id: 'b1', date: '2026-09-01', amount: 1000000 },
    { id: 'n1', date: '2026-09-01', amount: -123456, note: '老冲销' },
    { id: 'r1', date: '2026-09-02', amount: -12345, kind: 'refund', refNo: 'T1', reason: '退回' }] }];
  S.orders = [Object.assign({}, O0[0])];
  const loc6 = F.allocFundEvents(CFG().fundBatches, S.orders, []);
  const fb6 = ((await callFb()).data || {}).fb || {};
  // 2026-10-04 收口：额度只给公司领导、贸易分公司领导，分公司领导 qUnitCost 不再带 fb/used（原取千元判据随之作废）
  ok('x6', fb6 && Object.keys(fb6).length === 0, '有待核也不给分公司领导 fb：' + J(fb6));
  const b6 = (fb6.batches || [])[0] || {};
  // 2026-10-04 收口：额度只给公司领导、贸易分公司领导，分公司领导 qUnitCost 不再带 fb/used（原取千元判据随之作废）
  ok('x7', !(fb6.batches || []).length, '分批余额不下发');
  // ⑫ 195 补二（审核 56aea19 核后意见）
  console.log('\n⑫ 195 补二');
  // y1 隔离审复现：A、B、C 各 100；K1 从 A 挪 80 到 B；K2 从 B 挪 150 到 C；删 K1 → K2 不成对 → 拒、不落库
  const Y1 = () => [{ id: 'A', date: '2026-09-01', amount: 100 }, { id: 'B', date: '2026-09-01', amount: 100 }, { id: 'C', date: '2026-09-01', amount: 100 },
    { id: 'K1', date: '2026-09-02', amount: -80, kind: 'reclass', of: 'A', pairId: 'K1', reason: '挪批' },
    { id: 'K1b', date: '2026-09-02', amount: 80, kind: 'reclass', of: 'B', pairId: 'K1', reason: '挪批' },
    { id: 'K2', date: '2026-09-03', amount: -150, kind: 'reclass', of: 'B', pairId: 'K2', reason: '挪批' },
    { id: 'K2b', date: '2026-09-03', amount: 150, kind: 'reclass', of: 'C', pairId: 'K2', reason: '挪批' }];
  S.millstock = [{ _id: 'CONFIG', fundRev: 1, fundLimit: 300, fundBatches: Y1() }];
  S.orders = []; S.oplogs = [];
  const pre1 = F.classifyFund(CFG().fundBatches).pending.length;
  r = await call('o-b', { action: 'delFundBatch', id: 'K1' });
  ok('y1', pre1 === 0 && !r.ok && r.msg === '调批次两批对不上' && CFG().fundBatches.length === 7 && F.classifyFund(CFG().fundBatches).pending.length === 0,
    '删 K1 会让 K2 不成对 → 拒、不落库（' + (r.msg || 'ok') + '，批数 ' + CFG().fundBatches.length + '）');
  // y2 不挤别的行的删照删：先删 K2（一对），再删 K1（一对）
  r = await call('o-b', { action: 'delFundBatch', id: 'K2b' });
  const r2y = await call('o-b', { action: 'delFundBatch', id: 'K1' });
  ok('y2', r.ok && r2y.ok && CFG().fundBatches.length === 3 && CFG().fundLimit === 300, '先删 K2 再删 K1 照删（批数 ' + CFG().fundBatches.length + '）');
  // y3、y4 fb 给分公司领导：total、每批 amount 取千元，Σamount − total 是千元整数倍（倒推不出精确退款总额 123456.78）
  S.millstock = [{ _id: 'CONFIG', fundRev: 1, fundLimit: 1177293.22, fundBatches: [
    { id: 'b1', date: '2026-09-01', amount: 1000500 }, { id: 'b2', date: '2026-09-03', amount: 300250 },
    { id: 'r1', date: '2026-09-02', amount: -123456.78, kind: 'refund', refNo: 'T1', reason: '退回' }] }];
  S.orders = [Object.assign({}, O0[0])];
  const loc8 = F.allocFundEvents(CFG().fundBatches, S.orders, []);
  const fb8 = ((await callFb()).data || {}).fb || {};
  const sa = (fb8.batches || []).reduce((t, b) => t + b.amount, 0), dd = Math.round((sa - fb8.total) * 100) / 100;
  // 2026-10-04 收口：额度只给公司领导、贸易分公司领导，分公司领导 qUnitCost 不再带 fb/used（原取千元判据随之作废）
  ok('y3', Object.keys(fb8).length === 0, '有退款也不给 fb：' + J(fb8));
  // 2026-10-04 收口：额度只给公司领导、贸易分公司领导，分公司领导 qUnitCost 不再带 fb/used（原取千元判据随之作废）
  ok('y4', !(fb8.batches || []).length, '每批 amount 不下发');
  // y7 2026-10-03 清单 202 尾巴 4：pct 分母也用千元 total——900000 ÷ 1177000 ＝ 76.5%（精确总额 1177293.22 算是 76.4%，能倒推）
  // 2026-10-04 收口：额度只给公司领导、贸易分公司领导，分公司领导 qUnitCost 不再带 fb/used（原取千元判据随之作废）
  ok('y7', fb8.pct === undefined && fb8.used === undefined, 'fb pct、已用不下发');
  // y5 公司领导仍拿精确：getConfig 原样
  const cf8 = await call('o-b', { action: 'getConfig' });
  const g8 = id => ((cf8.data && cf8.data.fundBatches) || []).find(b => b.id === id) || {};
  ok('y5', cf8.ok !== false && g8('b1').amount === 1000500 && g8('b2').amount === 300250 && g8('r1').amount === -123456.78 && cf8.data.fundLimit === 1177293.22, '公司领导 getConfig 照拿精确值');
  // y6 2026-10-03 195 补三（审核 c0336ea 核后复现）：每批 remain 也由千元 amount 算——一批 1234567.89、退款 200000.55、没提货，remain 与 amount − remain − used 都是千元整数倍
  S.millstock = [{ _id: 'CONFIG', fundRev: 1, fundLimit: 1034567.34, fundBatches: [
    { id: 'b1', date: '2026-09-01', amount: 1234567.89 },
    { id: 'r1', date: '2026-09-02', amount: -200000.55, kind: 'refund', refNo: 'T1', reason: '退回' }] }];
  S.orders = [];
  const loc9 = F.allocFundEvents(CFG().fundBatches, S.orders, []);
  const fb9 = ((await callFb()).data || {}).fb || {};
  const b9 = (fb9.batches || [])[0] || {};
  // 2026-10-04 收口：额度只给公司领导、贸易分公司领导，分公司领导 qUnitCost 不再带 fb/used（原取千元判据随之作废）
  ok('y6', Object.keys(fb9).length === 0, '一批带退款也不给 fb：' + J(fb9));
  if (!CHILD) {
    console.log('\n反证（内存里改源码，必须红）');
    const API = '[\\\\/]cloudfunctions[\\\\/]api[\\\\/]index\\.js$';
    const CASES = [
      ['M5 只查新行', ['x1'], [[API, 'return !was[p.id]; })[0];', 'return rows.some(function (x) { return x.id === p.id; }); })[0];']]],
      ['M6 qUnitCost 不去额度', ['u1'], [[API, 'return done(fundStripUc(UCW.serve(live, doc, week)));', 'return done(UCW.serve(live, doc, week));']]],
      ['M8 删批不比待核', ['y1'], [[API, "if (held) return { fail: fail(FUND_HOLD_MSG[held.why] || '这一笔删不了，请核对') };", '']]],
    ];
    CASES.forEach(([name, want, p]) => {
      const o = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D497_CHILD: '1', D497_PATCH: JSON.stringify(p) }), encoding: 'utf8', maxBuffer: 64 << 20 });
      const red = ((o.stdout || '').match(/❌ (\S+)/g) || []).map(s => s.slice(2));
      const hit = want.every(id => red.indexOf(id) >= 0);
      ok(name.split(' ')[0], o.status !== 0 && hit, name + ' → 红 ' + (red.join(',') || ('rc=' + o.status + ' ' + (o.stderr || '').slice(-200))) + (hit ? '' : '（应红 ' + want.join(',') + '）'));
    });
  }

  console.log((bad === 0 ? '\n✅ d497 全部通过' : ('\n❌ d497 有 ' + bad + ' 处不对')) + (skip ? '（跳过 ' + skip + ' 项，见上 ⏭）' : ''));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
