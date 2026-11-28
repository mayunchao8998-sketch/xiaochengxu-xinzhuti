// d1515 · Codex 20261009-0001《晚间方向核对与必修意见》第一节 2～5 条（冲销守恒、缺价与超卖分开、同日排序、计价版本号）逐条对演练。
//   （总清单写「Codex 0001 第一节 2～5 条」，该四项原文在 10-09 信，不在 10-10 的 0001 信；此处按 10-09 信原文。）
//   对照：2 → d1104 ②（整笔／部分／负入库／跨月／找不到原单／冲过头）＋本演练 A；3 → d1104 ③＋本演练 B；
//         4 → d1104 ④＋本演练 C；5 → d1102:90-94、d1180:85-92,176 ＋本演练 D。期望值全部手算。
// 用法：node lab/d1515_codex1009_s1_map.js
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const S = 'Φ12×12000';
const inn = (d, w, p, c) => ({ code: c, date: d, mode: 'in', items: [{ spec: S, weight: w, settled: true, costPrice: p, costPriceTax: p, costAmount: w * p }] });
const raw = (d, w, c) => ({ code: c, date: d, mode: 'in', items: [{ spec: S, weight: w }] });
const out = (d, w, c) => ({ code: c, date: d, mode: 'out', wbConfirmed: true, items: [{ spec: S, weight: w, salePrice: 3500, saleAmount: w * 3500 }] });
const os_ = require('os');
const load = (src) => { const f = path.join(ROOT, 'miniprogram/utils/_d1515_tmp.js'); fs.writeFileSync(f, src); try { delete require.cache[f]; return require(f); } finally { fs.unlinkSync(f); } };
const near = (a, b) => Math.abs(a - b) < 0.005;
let bad = 0;
const ok = (c, m) => { if (!c) { console.log('❌ ' + m); bad++; } };
const files = ['miniprogram/utils/price.js', 'cloudfunctions/api/price.js', 'cloudfunctions/ai/price.js', 'cloudfunctions/aitrade/runtime/price.js',
  'cloudfunctions/settle/price.js', 'cloudfunctions/export/price.js', 'cloudfunctions/dailyExportMail/price.js'];
function suite(P, tag) {
  const R = os => P.stockRemain(os, [])[P.specKey(S)] || {};
  // A 冲销守恒（混堆：无价 20＋有价 10@3000，出 15 再整笔冲回）：回到 30 吨／30,000／有价 10／未计价 20／待核 0，出库待核 0
  const O = out('2026-09-02', 15, 'C1'), X = Object.assign(out('2026-09-02', -15), { code: 'XC1', correctsCode: 'C1' });
  const base = [raw('2026-09-01', 20, 'U1'), inn('2026-09-01', 10, 3000, 'R1')];
  const a = R(base.concat([O, X]));
  ok(a.weight === 30 && near(a.cost, 30000) && a.pricedW === 10 && a.unpricedW === 20 && a.pendOutW === 0 && a.corrPendW === 0, tag + ' A 混堆整笔冲回：30／30,000／有价 10／未计价 20／待核 0（实得 ' + [a.weight, a.cost, a.pricedW, a.unpricedW, a.pendOutW, a.corrPendW].join('／') + '）');
  // B 缺价与超卖分开：出 15 未冲回，物理余 15（有价 5＋未计价 10），没超卖，出库待核 10 吨，未卖超
  const b = R(base.concat([O]));
  ok(b.weight === 15 && b.over === 0 && b.pricedW === 0 && b.unpricedW === 15 && b.pendOutW === 5 && near(b.cost, 0), tag + ' B 缺价不算超卖（2026-10-11 改先进先出：出 15 先扣 R1 有价 10 吨，再扣未计价 5 吨；原移动加权 有价 5／未计价 10／待核 10／15,000）：15／超 0／有价 0／未计价 15／出库待核 5／0（实得 ' + [b.weight, b.over, b.pricedW, b.unpricedW, b.pendOutW, b.cost].join('／') + '）');
  // B2 真卖超：入 10@3000、出 12、入 10@3200 → 8 吨 25,600，出库待核 2（卖超补欠，不与缺价混）
  const e = R([inn('2026-09-01', 10, 3000), out('2026-09-02', 12), inn('2026-09-03', 10, 3200)]);
  ok(e.weight === 8 && e.pricedW === 8 && near(e.cost, 25600) && e.pendOutW === 0 && e.unpricedW === 0, tag + ' B2 真卖超：缺的 2 吨由后到的 09-03 入库借货补还 → 8／25,600／待核 0（问820；原待核 2）（实得 ' + [e.weight, e.cost, e.pendOutW].join('／') + '）');
  // B3 Codex 原样例：无价入 60、有价入 40@3000、出 50、再入 10@4000 → 余 60 吨：有价 30（100,000）＋未计价 30，未超卖
  const g = R([raw('2026-09-01', 60, 'U1'), inn('2026-09-01', 40, 3000, 'R1'), out('2026-09-02', 50, 'C1'), inn('2026-09-03', 10, 4000, 'R2')]);
  ok(g.weight === 60 && near(g.cost, 40000) && g.pricedW === 10 && g.unpricedW === 50 && g.over === 0, tag + ' B3 Codex 样例（2026-10-11 先进先出，原移动加权 100,000／有价 30／未计价 30）60／40,000／有价 10／未计价 50／超 0（实得 ' + [g.weight, g.cost, g.pricedW, g.unpricedW, g.over].join('／') + '）');
  // C 同日排序：9-01 入 10@3000；9-02 出 12、入 10@3200、入 10@3400 → 同日先入后出：池 30 吨 96,000 ＝均价 3200，出 12 → 18 吨 57,600，假设吨 12；乱序输入同
  const c = [inn('2026-09-01', 10, 3000, 'R1'), out('2026-09-02', 12, 'C1'), inn('2026-09-02', 10, 3200, 'R2'), inn('2026-09-02', 10, 3400, 'R3')];
  const c1 = R(c), c2 = R(c.slice().reverse());
  ok(c1.weight === 18 && near(c1.cost, 59600) && c1.dayAssumedW === 2, tag + ' C 同日先入后出（2026-10-11 先进先出：出 12 扣 10@3000＋2@3200，剩 8@3200＋10@3400；原移动加权 57,600）18／59,600／假设 2（问820：只标引擎真用同日层的 2 吨，原整行 12）（实得 ' + [c1.weight, c1.cost, c1.dayAssumedW].join('／') + '）');
  ok(JSON.stringify(c1) === JSON.stringify(c2), tag + ' C 乱序输入同结果');
  // 问820 补：盘螺先出后进（此前无货不能借货）→ 后到的 10 吨被先挂的出库 12 削光，超卖 2；削 4 则余 6／18,000（卖超削最老层变异靠它抓）
  const CS = '盘螺Φ8', ck = P.specKey(CS);
  const ci = (d, w, p0) => ({ code: '', date: d, mode: 'in', items: [{ spec: CS, weight: w, settled: true, costPrice: p0, costPriceTax: p0, costAmount: Math.round(w * p0 * 100) / 100 }] });
  const co = (d, w) => ({ code: '', date: d, mode: 'out', wbConfirmed: true, items: [{ spec: CS, weight: w, salePrice: 3500, saleAmount: Math.round(w * 3500 * 100) / 100 }] });
  const cr = P.stockRemain([co('2026-09-02', 12), ci('2026-09-03', 10, 3000)], [])[ck] || {};
  ok(cr.weight === 0 && near(cr.cost, 0) && cr.over === 2, tag + ' 盘螺先出后进：后到 10 吨被削光、超卖 2（实得 ' + [cr.weight, cr.cost, cr.over].join('／') + '）');
  const cr2 = P.stockRemain([co('2026-09-02', 4), ci('2026-09-03', 10, 3000)], [])[ck] || {};
  ok(cr2.weight === 6 && near(cr2.cost, 18000), tag + ' 盘螺先出 4 后进 10：余 6／18,000（实得 ' + [cr2.weight, cr2.cost].join('／') + '）');
  const sd = R([inn('2026-09-02', 10, 3000, 'R1'), out('2026-09-02', 4, 'C1')]);
  ok(sd.dayAssumedW === 4, tag + ' 只有同日层可扣：假设吨 4（实得 ' + sd.dayAssumedW + '）');
}
files.forEach(f => { const b = bad; suite(require(path.join(ROOT, f)), f); if (bad === b) console.log('✅ ' + f); });
// D 计价版本号：周报在库计价版本独立于 FIFO 盈亏版本，快照读写与比较闸在 d1102/d1180 已锁；此处只核常量与两套同在
const WR = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/weeklyreport.js'), 'utf8');
ok(/const VERSION = 'weekly-fifo-v1'/.test(WR) && /INV_VERSION = 'inv-fifo-v1'/.test(WR), 'D 两个版本号并存：weekly-fifo-v1 不动、inv-fifo-v1 独立（2026-10-11 由 inv-moving-v1 改）');
ok(/inventoryValuationVersion: INV_VERSION/.test(WR), 'D 周报输出带 inventoryValuationVersion');
// 变异：改坏后 A／B／C 至少一条红（临时副本，不落盘）
const SRC = fs.readFileSync(path.join(ROOT, 'miniprogram/utils/price.js'), 'utf8');
// 2026-10-11 在库货值改先进先出，stockRemain 不再走 movingPool：原 4 个打在 movingPool 的变异体改打 stockLayers
//   （订正不并回原单／卖超混进缺价／同日先出后入／不记日内假设 → 订正不并回原单／卖超不削最老层／未计价也进货值／不记日内假设；「同日先出后入」的排序现由共用引擎 fifo.js 负责，引擎层演练 d510／d1432 守）
const MUT = [
  ['订正不并回原单', "const orphan = corr ? !(idx[corr] && idx[corr][o.mode + '|' + k]) : w < 0;", 'const orphan = true;'],
  ['卖超不削最老层', 'let shave = Math.min(pend, total);', 'let shave = 0;'],
  ['未计价也进货值', 'ls.forEach(L => { wM += L.left; if (L.leftFen !== null) { pM += L.left; fen += L.leftFen; } });', 'ls.forEach(L => { wM += L.left; pM += L.left; fen += L.leftFen || 0; });'],
  ['不记日内假设', "if (al.kind === 'SAME_DAY') touch(X.key).dayAssumed += al.milli;", ''],
];
MUT.forEach(([n, from, to]) => {
  if (SRC.indexOf(from) < 0) { ok(false, '变异锚点丢失：' + n); return; }
  const before = bad;
  const P = load(SRC.replace(from, to));
  const keep = console.log; console.log = () => {};
  try { suite(P, 'mut'); } catch (e) { bad++; }
  console.log = keep;
  const caught = bad > before; bad = before;
  ok(caught, '变异未被抓住：' + n);
  if (caught) console.log('✅ 变异「' + n + '」被抓住');
});
console.log(bad ? 'd1515 失败 ' + bad : 'd1515 全过');
process.exit(bad ? 1 : 0);
