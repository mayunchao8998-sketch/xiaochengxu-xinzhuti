// d1104 · 2026-10-09 晚 Codex 信《晚间方向核对与必修意见》第一节三处计算反例（审核写，期望值全部手算，不照实现抄）。
//   ① 看板出库成本逐笔：10-01 入 10@3000，10-02 全出，10-03 入 10@4000 → 本月出库成本 30,000（旧实现 40,000）
//   ② 订正守恒：入 10@3000、出 12、整笔冲回 −12 → 10 吨／30,000，有价吨 ≤ 实物吨（旧实现 10／36,000／有价 12）
//   ③ 缺价与卖超分开：无价入 60、有价入 40@3000、出 50、再入 10@4000 →
//      混堆按比例出：有价 20 吨（60,000）、未计价 30 吨待核；余 有价 30 吨 100,000＋未计价 30 吨（旧实现 0／0）
//   ④ 同日先入后出是假设：同日有入有出的出库吨记 dayAssumedW
//   2026-10-09 夜用户定「统一 FIFO」：看板 periodKpi 出库成本改走 fifo.fifoBuild＋fifoWin（同报告 bizWindow），库存在库货值仍移动加权。
//     kpi 断言按 FIFO 手算：层按（入库日、单号、行号）从老到新；待核吨与收入同组移出，毛利＝计毛利收入 − 成本。
//   另：Codex 样例 10@3000＋10@3200 出 5 → 46,500（不是 FIFO 的 47,000）；负入库／部分冲销／冲过头／找不到原单／跨月；
//   精度与大数；随机走账恒等式；变异测试（每个变异体至少被一条断言抓住）；7 份 price.js、4 份 kpi.js 同算。
// 用法：node lab/d1104_moving_cost_counterexamples.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const LEG = require('./legacy_moving_pool.js');   // 2026-10-11 移动加权对照件（生产 price.js 已不含 movingPool）
const LEGP = path.join(__dirname, 'legacy_moving_pool.js');
const PF = ['miniprogram/utils/price.js', 'cloudfunctions/api/price.js', 'cloudfunctions/ai/price.js', 'cloudfunctions/aitrade/runtime/price.js',
  'cloudfunctions/settle/price.js', 'cloudfunctions/export/price.js', 'cloudfunctions/dailyExportMail/price.js'];
const KF = ['miniprogram/utils/kpi.js', 'cloudfunctions/api/kpi.js', 'cloudfunctions/ai/kpi.js', 'cloudfunctions/dailyExportMail/kpi.js'];
const S = 'Φ12×12000';
const inn = (d, w, p, code) => ({ code: code || '', date: d, mode: 'in', items: [{ spec: S, weight: w, settled: true, costPrice: p, costPriceTax: p, costAmount: Math.round(w * p * 100) / 100 }] });
const raw = (d, w, code) => ({ code: code || '', date: d, mode: 'in', items: [{ spec: S, weight: w }] });   // 取不到价
const out = (d, w, code) => ({ code: code || '', date: d, mode: 'out', wxStatus: 'done', items: [{ spec: S, weight: w, salePrice: 3500, saleAmount: Math.round(w * 3500 * 100) / 100 }] });
const corr = (o, w, target) => Object.assign({}, o(target.date, w), { code: 'X' + target.code + w, correctsCode: target.code });
const near = (a, b, e) => Math.abs(a - b) <= (e === undefined ? 0.005 : e);

function suite(P, K, tag, ok) {
  const k = P.specKey(S);
  const R = os => P.stockRemain(os, [])[k] || {};
  // ① 逐笔出库成本
  const o1 = [inn('2026-10-01', 10, 3000, 'R1'), out('2026-10-02', 10, 'C1'), inn('2026-10-03', 10, 4000, 'R2')];
  const m1 = K.periodKpi(o1, [], '2026-10-01', '2026-10-31');
  ok(near(m1.outCost, 30000), tag + ' ① 本月出库成本 30,000（实得 ' + m1.outCost + '）');
  ok(near(m1.gross, 35000 - 30000), tag + ' ① 毛利 5,000（实得 ' + m1.gross + '）');
  const a1 = R(o1);
  ok(a1.weight === 10 && near(a1.cost, 40000), tag + ' ① 在库 10 吨／40,000（实得 ' + a1.weight + '／' + a1.cost + '）');
  const m1b = K.periodKpi(o1, [], '2026-10-01', '2026-10-02');
  ok(near(m1b.outCost, 30000), tag + ' ① 截 10-02 区间同为 30,000（实得 ' + m1b.outCost + '）');
  // ② 订正守恒
  const I = inn('2026-09-01', 10, 3000, 'R1'), O = out('2026-09-02', 12, 'C1');
  const b1 = R([I, O, corr(out, -12, O)]);
  ok(b1.weight === 10 && near(b1.cost, 30000) && b1.pricedW === 10 && b1.over === 0, tag + ' ② 整笔冲回 10／30,000／有价 10／超 0（实得 ' + [b1.weight, b1.cost, b1.pricedW, b1.over].join('／') + '）');
  ok(b1.pricedW <= b1.weight, tag + ' ② 有价吨 ≤ 实物吨');
  const b2 = R([I, O, corr(out, -5, O)]);   // 出 7：在库 3 吨 × 3000
  ok(b2.weight === 3 && near(b2.cost, 9000) && b2.pricedW === 3, tag + ' ② 部分冲销 −5 → 3／9,000（实得 ' + [b2.weight, b2.cost, b2.pricedW].join('／') + '）');
  const b3 = R([I, corr(inn, -4, I)]);       // 负入库：原单 10 吨减 4，单价不变
  ok(b3.weight === 6 && near(b3.cost, 18000), tag + ' ② 负入库 −4 → 6／18,000（实得 ' + b3.weight + '／' + b3.cost + '）');
  // 跨月：9-28 入 10@3000，9-30 出 12，10-02 入 10@4000，订正把 9-30 那单冲回 2（订正单日期＝原单日期）
  const I9 = inn('2026-09-28', 10, 3000, 'R9'), O9 = out('2026-09-30', 12, 'C9'), I10 = inn('2026-10-02', 10, 4000, 'R10');
  const b4 = R([I9, O9, I10, corr(out, -2, O9)]);
  ok(b4.weight === 10 && near(b4.cost, 40000), tag + ' ② 跨月冲回 2 → 10／40,000（不冲 8／32,000；实得 ' + b4.weight + '／' + b4.cost + '）');
  const k4 = K.periodKpi([I9, O9, I10, corr(out, -2, O9)], [], '2026-09-01', '2026-09-30');
  // 2026-10-11 看板与周报同数（d1764）：9-30 那行 12 吨只配上 10 吨 → 整行待核，成本 0、待核 12，更正冲回 2 吨待核 → 净待核 10 吨（原：成本 30,000、待核 0 是只移出待核部分的旧口径，已不适用）
  ok(near(k4.outCost, 30000) && near(k4.noAvgW, 0), tag + ' ② 跨月 9 月：12 吨行缺 2 吨，10-02 才入库 10@4000 借货补还、再冲回 2 → 已计 10 吨成本 30,000、待核 0（问820：待核只算缺的、借货补还；原整行口径 0／10）（实得 ' + k4.outCost + '／' + k4.noAvgW + '）');
  const b5 = R([I, O, Object.assign(out('2026-09-02', -12), { code: 'XN', correctsCode: 'NOPE' })]);
  ok(b5.weight === 10 && b5.cost === 0 && b5.pricedW === 0 && b5.unpricedW === 10 && b5.corrPendW === 12,
    tag + ' ② 找不到原单：只动实物，10 吨未计价、成本 0、待核 12（实得 ' + [b5.weight, b5.cost, b5.pricedW, b5.unpricedW, b5.corrPendW].join('／') + '）');
  const b6 = R([I, O, corr(out, -15, O)]);   // 冲过头 3：原出库冲成 0，多 3 吨只动实物
  ok(b6.weight === 13 && near(b6.cost, 30000) && b6.pricedW === 10 && b6.unpricedW === 3 && b6.corrPendW === 3,
    tag + ' ② 冲过头 13／30,000／有价 10／未计价 3／待核 3（实得 ' + [b6.weight, b6.cost, b6.pricedW, b6.unpricedW, b6.corrPendW].join('／') + '）');
  // ③ 缺价与卖超分开
  const o3 = [raw('2026-09-01', 60, 'U1'), inn('2026-09-01', 40, 3000, 'R1'), out('2026-09-02', 50, 'C1'), inn('2026-09-03', 10, 4000, 'R2')];
  const c1 = R(o3);
  ok(c1.weight === 60 && near(c1.cost, 40000) && c1.pricedW === 10 && c1.unpricedW === 50 && c1.over === 0,
    tag + ' ③ 余 60 吨：有价 10／40,000＋未计价 50、未超卖（2026-10-11 改先进先出；原移动加权 30／100,000＋30）（实得 ' + [c1.weight, c1.cost, c1.pricedW, c1.unpricedW, c1.over].join('／') + '）');
  ok(c1.pendOutW === 10, tag + ' ③ 出库待核 10 吨（先进先出：出 50 先扣 R1 40 吨，再扣未计价 10 吨；原移动加权 30）（实得 ' + c1.pendOutW + '）');
  // 看板 FIFO：9-01 两层按单号 R1 < U1，出 50 先扣 R1 40@3000＝120,000，再扣 U1 10 吨无价 → 待核 10 吨（收入 10×3500 同组移出）
  //   毛利＝40×3500 − 120,000＝20,000（不是 50×3500 − 120,000＝55,000）
  const k3 = K.periodKpi(o3, [], '2026-09-01', '2026-09-30');
  // 2026-10-11 看板与周报同数（d1764）：50 吨行含 10 吨无价 → 整行待核（原期望 成本 120,000／待核 10 吨 是只移出待核部分的旧口径）
  ok(near(k3.outCost, 120000) && near(k3.noAvgW, 10), tag + ' ③ 看板：50 吨行含 10 吨无价 → 只缺的 10 吨待核，成本 120,000，待核 10 吨（问820 改回只算缺的那部分；整行口径作废）（实得 ' + k3.outCost + '／' + k3.noAvgW + '）');
  ok(near(k3.gross, 20000) && near(k3.pendSale, 35000) && near(k3.sale, 175000), tag + ' ③ 毛利 20,000、待核收入 35,000（缺的 10×3500）、销售额流水 175,000 不变，已计 140,000＋待核 35,000＝整行 175,000（实得 ' + [k3.gross, k3.pendSale, k3.sale].join('／') + '）');
  // 别单位出库（_other）只占层不算钱：R1 10@3000、R2 10@4000（同 9-01），C1 别单位出 4（扣 R1 4），C2 出 8 → R1 6×3000＋R2 2×4000＝26,000
  const o5 = [inn('2026-09-01', 10, 3000, 'R1'), inn('2026-09-01', 10, 4000, 'R2'), Object.assign(out('2026-09-02', 4, 'C1'), { _other: true }), out('2026-09-03', 8, 'C2')];
  const k5 = K.periodKpi(o5, [], '2026-09-01', '2026-09-30');
  ok(near(k5.outCost, 26000) && near(k5.sale, 28000) && near(k5.gross, 2000) && k5.outW === 12, tag + ' 别单位出库占层不算钱 26,000／28,000／2,000、出货 12 吨（实得 ' + [k5.outCost, k5.sale, k5.gross, k5.outW].join('／') + '）');
  // 实物真卖超：入 10@3000、出 12、入 10@3200 → 8 吨 @3200；出库待核 2 吨
  const e1 = R([inn('2026-09-01', 10, 3000), out('2026-09-02', 12), inn('2026-09-03', 10, 3200)]);
  ok(e1.weight === 8 && e1.pricedW === 8 && near(e1.cost, 25600) && e1.pendOutW === 0, tag + ' 卖超补欠 8／25,600；缺的 2 吨由 09-03 入库借货补还，待核 0（问820；原待核 2）（实得 ' + [e1.weight, e1.cost, e1.pendOutW].join('／') + '）');
  // Codex 样例：2026-10-11 起先进先出 47,000（原 10-09 为移动加权 46,500）
  const s1 = R([inn('2026-09-01', 10, 3000), inn('2026-09-02', 10, 3200), out('2026-09-03', 5)]);
  ok(s1.weight === 15 && near(s1.cost, 47000), tag + ' 10@3000＋10@3200 出 5 → 47,000（2026-10-11 改先进先出，原 46,500）（实得 ' + s1.cost + '）');
  // ④ 同日先入后出：9-02 先录出库再录入库，仍按先入后出（池 20 @3500 出 10 → 35,000），并记假设吨
  const d1 = R([inn('2026-09-01', 10, 3000, 'R1'), out('2026-09-02', 10, 'C1'), inn('2026-09-02', 10, 4000, 'R2')]);
  ok(near(d1.cost, 40000) && d1.dayAssumedW === 0, tag + ' ④ 同日先入后出：引擎实际扣的是更早的 R1，没用同日层 → 不标同日待核（问820：与引擎一致；原假设吨 10）；剩 R2 的 10@4000＝40,000（实得 ' + d1.cost + '／' + d1.dayAssumedW + '）');
  // 2026-10-11 新增：没指回原单的负出库（冲回）只动实物：10@3000 ＋ 出库 −3 → 13 吨／30,000／有价 10／未计价 3／出库待核 3
  const bk = R([inn('2026-09-01', 10, 3000, 'R1'), out('2026-09-02', -3, 'C1')]);
  ok(bk.weight === 13 && near(bk.cost, 30000) && bk.pricedW === 10 && bk.unpricedW === 3 && bk.pendOutW === 3, tag + ' ② 出库冲回 13／30,000／有价 10／未计价 3／待核 3（实得 ' + [bk.weight, bk.cost, bk.pricedW, bk.unpricedW, bk.pendOutW].join('／') + '）');
  // 2026-10-11 新增：未来业务日的入库单不进层（stockCutDay：≤ 今天北京日）
  const fu = R([inn('2026-09-01', 10, 3000, 'R1'), inn('2099-01-01', 10, 9000, 'RF')]);
  ok(fu.weight === 10 && near(fu.cost, 30000), tag + ' ④ 未来入库不进货值 10／30,000（实得 ' + fu.weight + '／' + fu.cost + '）');
  ok(s1.dayAssumedW === 0, tag + ' ④ 不同日不记假设（实得 ' + s1.dayAssumedW + '）');
  // 问820 补：盘螺先出后进（此前无货，不能借货）→ 出 12 先挂账 12，后到的 10 吨入库被削掉 10，超卖 2（卖超削最老层／削层减金额两条变异靠它抓）
  const CS = '盘螺Φ8', ck = P.specKey(CS);
  const cin = (d, w, p, code) => ({ code: code || '', date: d, mode: 'in', items: [{ spec: CS, weight: w, settled: true, costPrice: p, costPriceTax: p, costAmount: Math.round(w * p * 100) / 100 }] });
  const cout = (d, w, code) => ({ code: code || '', date: d, mode: 'out', wxStatus: 'done', items: [{ spec: CS, weight: w, salePrice: 3500, saleAmount: Math.round(w * 3500 * 100) / 100 }] });
  const cr = P.stockRemain([cout('2026-09-02', 12, 'C1'), cin('2026-09-03', 10, 3000, 'R1')], [])[ck] || {};
  ok(cr.weight === 0 && near(cr.cost, 0) && cr.over === 2, tag + ' 盘螺先出后进：后到 10 吨被先挂的出库削光，超卖 2（实得 ' + [cr.weight, cr.cost, cr.over].join('／') + '）');
  const cr2 = P.stockRemain([cout('2026-09-02', 4, 'C1'), cin('2026-09-03', 10, 3000, 'R1')], [])[ck] || {};
  ok(cr2.weight === 6 && near(cr2.cost, 18000), tag + ' 盘螺先出 4 后进 10：削最老层 6 吨／18,000（削层同减金额）（实得 ' + [cr2.weight, cr2.cost].join('／') + '）');
  // 问820 补：同日真用到同日层才标假设（入库 R1 在 09-01、出库 09-02 先录、同日再入 R2：扣的是 R1，不标；同日只有 R2 可扣才标）
  const sd = R([inn('2026-09-02', 10, 3000, 'R1'), out('2026-09-02', 4, 'C1')]);
  ok(sd.dayAssumedW === 4, tag + ' ④ 只有同日层可扣：假设吨 4（实得 ' + sd.dayAssumedW + '）');
  // 乱序输入结果不变（含订正）
  const all = [I9, O9, I10, corr(out, -2, O9), raw('2026-10-03', 5, 'U9'), out('2026-10-04', 7, 'C10')];
  const x1 = R(all), x2 = R(all.slice().reverse());
  ok(JSON.stringify(x1) === JSON.stringify(x2), tag + ' 乱序输入结果一致');
  // 精度与大数：100 万吨 @5000（50 亿元）出 333,333.333 吨 → 666,666.667 吨 × 5000＝3,333,333,335
  const g1 = R([inn('2026-09-01', 1000000, 5000), out('2026-09-02', 333333.333)]);
  ok(g1.weight === 666666.667 && near(g1.cost, 3333333335, 0.01), tag + ' 大数 666,666.667 吨／3,333,333,335（实得 ' + g1.weight + '／' + g1.cost + '）');
  const g2 = R([inn('2026-09-01', 10, 3000), out('2026-09-02', 3.333), out('2026-09-03', 3.333), out('2026-09-04', 3.333)]);
  ok(g2.weight === 0.001 && near(g2.cost, 3), tag + ' 三次 3.333 吨余 0.001 吨＝3.00（实得 ' + g2.weight + '／' + g2.cost + '）');
  const g3 = R([inn('2026-09-01', 0.0004, 3000), out('2026-09-02', 0.0004)]);
  ok(g3.weight === 0 && g3.cost === 0 && Number.isFinite(g3.cost), tag + ' 尾差吨清零无 NaN');
  // 随机走账恒等式：有价金额守恒（入池金额＝逐笔出库成本＋期末金额）、pw+uw−owe＝实物、有价吨 ≤ 实物
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  let inv = 0;
  for (let t = 0; t < 200; t++) {
    const os = []; let phys = 0, paid = 0;
    for (let i = 0; i < 12; i++) {
      const d = '2026-09-' + String(1 + Math.floor(i / 2)).padStart(2, '0');
      if (rnd() < 0.55 || phys < 1) {
        const w = Math.round((1 + rnd() * 40) * 1000) / 1000;
        if (rnd() < 0.2) os.push(raw(d, w)); else { const p = 2800 + Math.floor(rnd() * 600); os.push(inn(d, w, p)); paid += Math.round(w * p * 100) / 100; }
        phys += w;
      } else { const w = Math.round(rnd() * phys * 1000) / 1000; if (w > 0) { os.push(out(d, w)); phys -= w; } }
    }
    const g = LEG.bind(P).movingPool(os, [])[k];
    if (!g) continue;
    const sumOut = g.outs.reduce((s, e) => s + e.cost, 0);
    if (!near(g.pw + g.uw - g.owe, g.inW - g.outW, 1e-6)) inv++;
    if (g.pw > g.inW - g.outW + 1e-6) inv++;
    if (!near(sumOut + g.amt, paid, 0.02 + 1e-6 * paid)) inv++;
  }
  ok(inv === 0, tag + ' 随机 200 组走账恒等式全成立（违例 ' + inv + '）');
}

let bad = 0;
const ok = (c, m) => { if (!c) { console.log('❌ ' + m); bad++; } };
PF.forEach((f, i) => {
  const P = require(path.join(ROOT, f));
  const K = require(path.join(ROOT, KF[Math.min(i, KF.length - 1)]));
  const before = bad;
  suite(P, K, f, ok);
  if (bad === before) console.log('✅ ' + f + '（配 ' + KF[Math.min(i, KF.length - 1)] + '）全过');
});

// 变异测试：每个变异体至少被一条断言抓住
const SRC = fs.readFileSync(path.join(ROOT, 'miniprogram/utils/price.js'), 'utf8');
const KSRC = fs.readFileSync(path.join(ROOT, 'miniprogram/utils/kpi.js'), 'utf8');
// 2026-10-11 在库货值改先进先出：stockRemain 不再走 movingPool，原 9 个打在 movingPool 上的变异体打不到被测代码，改打 stockLayers（旧 9 个：订正不并回原单／冲减不减入库金额／冲过头不记／混堆先扣有价货／卖超混进缺价／同日先出后入／不记日内假设／未计价不进池／冲回按当时均价回池）
const MUT = [
  ['订正不并回原单', 'const orphan = corr ? !(idx[corr] && idx[corr][o.mode + \'|\' + k]) : w < 0;', 'const orphan = true;'],
  ['卖超不削最老层', 'let shave = Math.min(pend, total);', 'let shave = 0;'],
  // 旧锚点原文（问894 续api 数字通查 9b560de70 把削层行改成 const d = ...; L.leftFen -= d; sf += d; 旧锚点落空）：
  // ['削层不减金额', 'L.leftFen -= Math.round(L.leftFen * t / L.left);', ''],
  // 现行锚点（问1000 尾）：同样是「削层时该层金额不减」，只去掉 L.leftFen -= d（保留 sf 记账），变异必须被抓住
  ['削层不减金额', 'L.leftFen -= d; sf += d;', 'sf += d;'],
  ['冲过头不记', 'if (o.mode === \'in\') st.negIn += is.left; else { st.back += is.left; st.backX += is.left; }', ''],
  ['不记日内假设', "if (al.kind === 'SAME_DAY') touch(X.key).dayAssumed += al.milli;", ''],
  ['未计价也进货值', 'ls.forEach(L => { wM += L.left; if (L.leftFen !== null) { pM += L.left; fen += L.leftFen; } });', 'ls.forEach(L => { wM += L.left; pM += L.left; fen += L.leftFen || 0; });'],
  ['冲回不记实物', 'else { st.back += m; extra(', 'else { extra('],
  ['未来单进层（过滤与引擎截止日两道同拆）', "(o.mode === 'in' || o.mode === 'out') && !(String(o.date || '') > cutDay)", "(o.mode === 'in' || o.mode === 'out')", "booking ? { attribution: 'booking', asOf: cutDay } : { asOf: cutDay }", "booking ? { attribution: 'booking' } : {}"],
];
const KMUT = [
  ['看板别单位出库也算钱', 'pred: function (o) { return !(o && o._other); }', 'pred: null'],
  ['看板待核不计', 'noAvgW = f.pendW', 'noAvgW = 0'],
  ['看板毛利按全部销售额', 'grossR = r2(gSaleR - costR)', 'grossR = r2(saleR - costR)'],
  ['看板出库成本回到移动加权', 'const outCost = f.cogs,', 'const outCost = (function () { let c = 0; const pl = require(' + JSON.stringify(LEGP) + ').movingPool(live.filter(function (o) { return String(o.date || \'\') <= b; }), prices); Object.keys(pl).forEach(function (k) { pl[k].outs.forEach(function (e) { if (e.date >= a && e.date <= b && !e.o._other) c += e.cost; }); }); return c; })(),'],
];
const tmpP = path.join(ROOT, 'miniprogram/utils/__d1104_mut_price.js');
const tmpK = path.join(ROOT, 'miniprogram/utils/__d1104_mut_kpi.js');
let alive = 0;
function tryMut(name, ps, ks) {
  fs.writeFileSync(tmpP, ps); fs.writeFileSync(tmpK, ks.replace("require('./price.js')", "require('./__d1104_mut_price.js')"));
  delete require.cache[require.resolve(tmpP)]; delete require.cache[require.resolve(tmpK)];
  let caught = 0;
  try { suite(require(tmpP), require(tmpK), name, c => { if (!c) caught++; }); } catch (e) { caught++; }
  if (caught) console.log('✅ 变异「' + name + '」被抓住（' + caught + ' 条）'); else { console.log('❌ 变异「' + name + '」没被抓住'); alive++; }
}
try {
  MUT.forEach(([n, a, b, a2, b2]) => { if (SRC.indexOf(a) < 0 || (a2 && SRC.indexOf(a2) < 0)) { console.log('❌ 变异锚点失效：' + n); alive++; return; } tryMut(n, a2 ? SRC.replace(a, b).replace(a2, b2) : SRC.replace(a, b), KSRC); });
  KMUT.forEach(([n, a, b]) => { if (KSRC.indexOf(a) < 0) { console.log('❌ 变异锚点失效：' + n); alive++; return; } tryMut(n, SRC, KSRC.replace(a, b)); });
} finally { try { fs.unlinkSync(tmpP); } catch (e) {} try { fs.unlinkSync(tmpK); } catch (e) {} }
bad += alive;
console.log(bad ? '❌ d1104 ' + bad + ' 项不过' : '✅ d1104 全过');
process.exit(bad ? 1 : 0);
