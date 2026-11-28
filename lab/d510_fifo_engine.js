// d510 · 2026-10-03 V1-2 先进先出盈亏引擎（shared/fifo.js 及六份镜像）
// 期望全部纸笔手算（金额单位：分；吨用毫吨），只用合成样本。覆盖手册 04 D05～D11、C3 反例、订正抵回原批、同日待定、缺价、无售价、直发、
// 截至日、规格键、影子分配（计划试算队列）、成本守恒；六个运行时的镜像同例同数；反证：撤掉关键保护后必须变红。
// 用法：node lab/d510_fifo_engine.js            跑六份镜像 + 反证
//       node lab/d510_fifo_engine.js <fifo.js>  只对指定那份跑断言（反证用），有红退出 1
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const MIRRORS = ['shared', 'miniprogram/utils', 'cloudfunctions/api', 'cloudfunctions/export', 'cloudfunctions/dailyExportMail', 'cloudfunctions/ai', 'cloudfunctions/settle'];

// 取价：合成样本里直接写 costAmount（元）；settled 标实际价，没有就算暂估
const costOf = it => { const a = Number(it.costAmount || 0); return { amount: a, priced: a > 0, settled: it.settled === true }; };
const IN = (code, date, items, x) => Object.assign({ _id: code, code, mode: 'in', date, items }, x || {});
const OUT = (code, date, items, x) => Object.assign({ _id: code, code, mode: 'out', wxStatus: 'done', date, items }, x || {});

function run(F, quiet) {
  let bad = 0, n = 0;
  const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ❌ ' + m); } else if (!quiet) console.log('  ✅ ' + m); };
  const R = (orders, opt) => F.fifoBuild(orders, costOf, opt);
  const out = (r, code) => r.outs.find(x => x.code === code && x.line < 1000);

  // D05 同单两行两层：10 吨 @3000、10 吨 @3200，出 15 吨 → COGS 46000 元（不是均价 46500）
  {
    const r = R([IN('A', '2026-01-05', [{ spec: 'Φ16×9000', weight: 10, costAmount: 30000, settled: true }, { spec: 'Φ16×9000', weight: 10, costAmount: 32000, settled: true }]),
      OUT('B', '2026-01-10', [{ spec: 'Φ16×9000', weight: 15, saleAmount: 50000 }])]);
    const s = F.fifoSum(r);
    ok(s.cogsFen === 4600000 && s.grossFen === 400000 && s.quantityMilli === 15000, 'D05 COGS 4600000 分、毛利 400000 分（实得 ' + s.cogsFen + ' / ' + s.grossFen + '）');
    ok(s.costStatus === 'settled' && s.pendingMilli === 0, 'D05 全部已结算价 → settled，无待定');
  }
  // D06 / C3 反例：1/5 入 100@100、1/20 出 50；2/5 入 100@200、2/20 出 50 → 两月 COGS 都是 5000 元（旧 periodKpi 二月 7500）
  const d06 = [IN('I1', '2026-01-05', [{ spec: 'Φ18×12000', weight: 100, costAmount: 10000 }]), OUT('O1', '2026-01-20', [{ spec: 'Φ18×12000', weight: 50, saleAmount: 6000 }]),
    IN('I2', '2026-02-05', [{ spec: 'Φ18×12000', weight: 100, costAmount: 20000 }]), OUT('O2', '2026-02-20', [{ spec: 'Φ18×12000', weight: 50, saleAmount: 12000 }])];
  {
    const r = R(d06);
    const jan = F.fifoSum(r, x => x.date.slice(0, 7) === '2026-01'), feb = F.fifoSum(r, x => x.date.slice(0, 7) === '2026-02');
    ok(jan.cogsFen === 500000 && feb.cogsFen === 500000, 'D06 一月、二月 COGS 都是 500000 分（实得 ' + jan.cogsFen + ' / ' + feb.cogsFen + '）');
    ok(feb.grossFen === 700000 && feb.costStatus === 'estimated', 'D06 二月毛利 700000 分；未结算层标 estimated');
    const left = F.fifoLeft(r)['Φ18×12000'];
    ok(left && left.milli === 100000 && left.costFen === 2000000, 'D06 剩余：二月那批 100 吨、2000000 分（老批出完不留在均价里）');
    const r2 = R(d06, { asOf: '2026-01-31' });
    const s2 = F.fifoSum(r2), l2 = F.fifoLeft(r2)['Φ18×12000'];
    ok(s2.cogsFen === 500000 && r2.outs.length === 1 && l2.milli === 50000 && l2.costFen === 500000, '截至 1/31：只重放此前单据，出 1 笔、剩 50 吨 500000 分');
  }
  // D08 累计分配：一层 0.003 吨 1 分，分三次各出 0.001 吨 → [0,1,0]，合计 1 分
  {
    const r = R([IN('C', '2026-03-01', [{ spec: 'Φ10', weight: 0.003, costAmount: 0.01 }]),
      OUT('C1', '2026-03-02', [{ spec: 'Φ10', weight: 0.001, saleAmount: 1 }]), OUT('C2', '2026-03-03', [{ spec: 'Φ10', weight: 0.001, saleAmount: 1 }]), OUT('C3', '2026-03-04', [{ spec: 'Φ10', weight: 0.001, saleAmount: 1 }])]);
    const f = ['C1', 'C2', 'C3'].map(c => out(r, c).okCogsFen);
    ok(JSON.stringify(f) === '[0,1,0]', 'D08 三次分到 [0,1,0]（实得 ' + JSON.stringify(f) + '）');
  }
  // 入库负吨订正抵回原批（d506 待定 ②）：原单 10 吨 30000 元，订正 −1 吨 → 层 9 吨 27000 元；1/5 出 9.5 吨售 33250 元
  // → 9 吨对上（成本 2700000 分），0.5 吨此前无货列 UNMATCHED；收入按吨拆：3325000×9000/9500 = 3150000 分，待定 175000 分；1/6 后来的入库不回填
  {
    const r = R([IN('X', '2026-01-01', [{ spec: 'Φ20×9000', weight: 10, costAmount: 30000, settled: true }]),
      IN('XC', '2026-01-01', [{ spec: 'Φ20×9000', weight: -1 }], { correctsCode: 'X' }),
      OUT('XO', '2026-01-05', [{ spec: 'Φ20×9000', weight: 9.5, saleAmount: 33250 }]),
      IN('X2', '2026-01-06', [{ spec: 'Φ20×9000', weight: 5, costAmount: 15500, settled: true }])]);
    const x = out(r, 'XO');
    ok(x.okMilli === 9500 && x.okCogsFen === 2855000 && !(x.reasons.UNMATCHED > 0), '订正抵回原批：9 吨对上 2700000 分，缺的 0.5 吨由后到的 X2 借货补还 155000 分（问820 借货补还，取代 UNMATCHED）');
    ok(x.okSaleFen === 3325000 && x.pendSaleFen === 0, '借货补还后整行收入计入：3325000 / 待核 0 分');
    const L = F.fifoLeft(r)['Φ20×9000'];
    ok(L.milli === 4500 && L.costFen === 1395000, '后来 1/6 的入库先补还 0.5 吨借货：剩 4.5 吨 1395000 分');
    ok(r.layers.find(l => l.code === 'X').milli === 9000 && r.layers.find(l => l.code === 'X').costFen === 2700000, '原层 9 吨、2700000 分（层单价不变）');
  }
  // 出库负吨订正并回原出库行：入 10 吨 20000 元；出 4 吨售 10000 元，订正 −1 吨（没带售价 → 按原行售价同比例减）→ 3 吨 7500 元；再出 7 吨售 17500 元
  {
    const r = R([IN('Y0', '2026-01-01', [{ spec: 'Φ12', weight: 10, costAmount: 20000 }]),
      OUT('Y', '2026-01-03', [{ spec: 'Φ12', weight: 4, saleAmount: 10000 }]), OUT('YC', '2026-01-03', [{ spec: 'Φ12', weight: -1 }], { correctsCode: 'Y' }),
      OUT('Z', '2026-01-04', [{ spec: 'Φ12', weight: 7, saleAmount: 17500 }])]);
    const y = out(r, 'Y'), z = out(r, 'Z');
    ok(y.milli === 3000 && y.okSaleFen === 750000 && y.okCogsFen === 600000, '出库订正并回原行：3 吨、售 750000、成本 600000 分');
    ok(z.okMilli === 7000 && z.okCogsFen === 1400000 && !F.fifoLeft(r)['Φ12'], '再出 7 吨正好扣完：1400000 分，剩余空');
  }
  // 同日待定：1/10 入 5 吨 12500 元；1/10 出 3 吨（同日，先后不明 → SAME_DAY，扣住不算）；1/11 出 3 吨 → 2 吨对上 500000 分、1 吨 UNMATCHED
  {
    const r = R([IN('S', '2026-01-10', [{ spec: 'Φ22', weight: 5, costAmount: 12500 }]),
      OUT('S1', '2026-01-10', [{ spec: 'Φ22', weight: 3, saleAmount: 9000 }]), OUT('S2', '2026-01-11', [{ spec: 'Φ22', weight: 3, saleAmount: 9000 }])]);
    const a = out(r, 'S1'), b = out(r, 'S2');
    ok(a.okMilli === 0 && a.reasons.SAME_DAY === 3000 && a.okCogsFen === 0 && a.pendSaleFen === 900000, '同日出库整行待定 SAME_DAY 3 吨，不算成本毛利');
    ok(b.okMilli === 2000 && b.okCogsFen === 500000 && b.okSaleFen === 600000 && b.reasons.UNMATCHED === 1000, '次日只剩 2 吨：500000 分；售 600000；1 吨 UNMATCHED');
    const s = F.fifoSum(r);
    ok(s.costStatus === 'pending' && s.pendingMilli === 4000 && s.pendSaleFen === 1200000, '汇总 pending：待定 4 吨、待定收入 1200000 分');
  }
  // 缺价层：先 2 吨取不到价、后 2 吨 6000 元；出 3 吨售 10500 → 2 吨 UNPRICED，1 吨对上 300000 分、售 350000 分
  {
    const r = R([IN('U1', '2026-01-01', [{ spec: 'Φ25', weight: 2 }]), IN('U2', '2026-01-02', [{ spec: 'Φ25', weight: 2, costAmount: 6000 }]),
      OUT('U3', '2026-01-05', [{ spec: 'Φ25', weight: 3, saleAmount: 10500 }])]);
    const x = out(r, 'U3');
    ok(x.reasons.UNPRICED === 2000 && x.okMilli === 1000 && x.okCogsFen === 300000 && x.okSaleFen === 350000, '缺价层不拿有价层的单价顶：UNPRICED 2 吨，1 吨 300000 / 350000 分');
  }
  // 没录售价：整行 NO_SALE；层照扣
  {
    const r = R([IN('N1', '2026-01-01', [{ spec: 'Φ28', weight: 1, costAmount: 2000 }]), OUT('N2', '2026-01-02', [{ spec: 'Φ28', weight: 1 }])]);
    const x = out(r, 'N2');
    ok(x.okMilli === 0 && x.reasons.NO_SALE === 1000 && !F.fifoLeft(r)['Φ28'], '没录售价整行 NO_SALE、层照扣（不留给后面的出库）');
  }
  // 2026-10-03 审核返修建议 7：没录售价又碰上缺价层 / 没对上，只记一次 NO_SALE；各原因之和＝待核吨
  {
    const r = R([IN('N3', '2026-01-01', [{ spec: 'Φ32', weight: 1 }]), OUT('N4', '2026-01-02', [{ spec: 'Φ32', weight: 3 }])]);
    const x = out(r, 'N4'), sum = Object.keys(x.reasons).reduce((s, k) => s + x.reasons[k], 0);
    ok(x.reasons.NO_SALE === 3000 && !x.reasons.UNPRICED && !x.reasons.UNMATCHED && sum === x.pendMilli, '没录售价＋缺价层＋没对上：只记 NO_SALE 3 吨，原因合计＝待核 ' + sum + '/' + x.pendMilli);
  }
  // 直发：自己的取价当成本；取不到价 → UNPRICED；作废不算
  {
    const r = R([{ _id: 'D1', code: 'D1', mode: 'direct', date: '2026-01-03', items: [{ spec: 'Φ12', weight: 2, costAmount: 6000, settled: true, saleAmount: 6600 }] },
      { _id: 'D2', code: 'D2', mode: 'direct', date: '2026-01-03', items: [{ spec: 'Φ12', weight: 1, saleAmount: 3300 }] },
      { _id: 'D3', code: 'D3', mode: 'direct', voided: true, date: '2026-01-03', items: [{ spec: 'Φ12', weight: 9, costAmount: 1, saleAmount: 1 }] }]);
    const s = F.fifoSum(r);
    ok(s.direct.cogsFen === 600000 && s.direct.saleFen === 660000 && s.reasons.UNPRICED === 1000 && r.direct.length === 2, '直发：成本 600000、售 660000；缺价 1 吨待定；作废不算');
  }
  // 规格键：「Φ25×9米」「Ф25х9000mm」并进「Φ25×9000」
  {
    const r = R([IN('K1', '2026-01-01', [{ spec: 'Φ25×9000', weight: 5, costAmount: 15000 }]),
      OUT('K2', '2026-01-02', [{ spec: 'Φ25×9米', weight: 2, saleAmount: 7000 }]), OUT('K3', '2026-01-02', [{ spec: 'Ф25х9000mm', weight: 1, saleAmount: 3500 }])]);
    const L = F.fifoLeft(r)['Φ25×9000'];
    ok(L && L.milli === 2000 && L.costFen === 600000 && F.fifoSum(r).reasons.UNMATCHED === undefined, '规格键：三种写法同桶，剩 2 吨 600000 分，无假超卖');
  }
  // D09 资金成本：80 吨、持 14 天、45 分/吨/天 → 50400 分；没给费率 → null
  {
    const os = [IN('F1', '2026-01-01', [{ spec: 'Φ32', weight: 80, costAmount: 80 }]), OUT('F2', '2026-01-15', [{ spec: 'Φ32', weight: 80, saleAmount: 100 }])];
    ok(F.fifoSum(R(os, { rateFen: 45 })).fundingFen === 50400, 'D09 资金成本 50400 分');
    ok(F.fifoSum(R(os)).fundingFen === null, 'D09 没给费率 → null，不当 0');
  }
  // D11 异常输入：认不出的吨、不存在的日期、Infinity → issues，汇总里没有 NaN
  {
    const r = R([IN('E1', '2026-02-30', [{ spec: 'Φ10', weight: 1, costAmount: 1 }]), IN('E2', '2026-01-01', [{ spec: 'Φ10', weight: 'abc' }, { spec: 'Φ10', weight: Infinity }, { spec: '', weight: 1 }]),
      OUT('E3', '2026-01-02', [{ spec: 'Φ10', weight: -2, saleAmount: 1 }]), null, 'x']);
    const codes = r.issues.map(i => i.code).sort().join(',');
    ok(codes === 'BAD_DATE,BAD_QTY,BAD_QTY,BAD_SPEC,NEG_QTY', 'D11 异常进 issues：' + codes);
    const s = F.fifoSum(r);
    ok([s.saleFen, s.cogsFen, s.grossFen, s.quantityMilli].every(Number.isSafeInteger), 'D11 汇总全是安全整数（无 NaN / Infinity）');
  }
  // 订正找不到原单 → CORR_ORPHAN，不入账
  {
    const r = R([IN('Q', '2026-01-01', [{ spec: 'Φ14', weight: -1 }], { correctsCode: 'NOPE' })]);
    ok(r.issues.length === 1 && r.issues[0].code === 'CORR_ORPHAN' && r.layers.length === 0, '订正找不到原单 → CORR_ORPHAN');
  }
  // 影子分配（计划试算队列）：两层 10@3000、10@3200；P1 12 吨、P2 5 吨，按队列先后 → P1 3640000、P2 1600000 分；R 不变
  {
    const r = R([IN('P0', '2026-01-01', [{ spec: 'Φ28×12000', weight: 10, costAmount: 30000 }]), IN('P9', '2026-01-02', [{ spec: 'Φ28×12000', weight: 10, costAmount: 32000 }])]);
    const q = F.fifoShadow(r, [{ id: 'P1', rows: [{ spec: 'Φ28×12000', weight: 12, saleAmount: 42000 }] }, { id: 'P2', rows: [{ spec: 'Φ28×12000', weight: 5, saleAmount: 17500 }] }]);
    ok(q[0].cogsFen === 3640000 && q[1].cogsFen === 1600000, '影子分配按队列先后：3640000 / 1600000 分');
    ok(r.layers.every(L => L.used === 0), '影子分配不改实际重放结果');
    // D10：10 吨 @3000、预计售 3100/吨、持 14 天、45 分/吨/天 → 售 3100000、采购 3000000、毛利 100000、资金 6300、扣已知费用后 93700
    const r10 = R([IN('T0', '2026-01-01', [{ spec: 'Φ16', weight: 10, costAmount: 30000 }])], { rateFen: 45 });
    const p = F.fifoShadow(r10, [{ id: 'T', dayNo: r10.layers[0].dayNo + 14, rows: [{ spec: 'Φ16', weight: 10, saleAmount: 31000 }] }])[0];
    ok(p.saleFen === 3100000 && p.cogsFen === 3000000 && p.grossFen === 100000 && p.fundingFen === 6300 && p.grossFen - p.fundingFen === 93700, 'D10 3100000 / 3000000 / 100000 / 6300 / 93700');
    const p2 = F.fifoShadow(r10, [{ id: 'T2', rows: [{ spec: 'Φ16', weight: 11, saleAmount: 34100 }] }])[0];
    ok(p2.costStatus === 'pending' && p2.reasons.UNMATCHED === 1000, '试算超出剩余 → UNMATCHED 待定，不按最近批价补');
  }
  // 成本守恒：各层成本 = 扣出的（含同日扣住、无售价那部分）+ 剩余，逐规格到分
  {
    const r = R(d06.concat([IN('S', '2026-01-10', [{ spec: 'Φ22', weight: 5, costAmount: 12500 }]), OUT('S1', '2026-01-10', [{ spec: 'Φ22', weight: 3, saleAmount: 9000 }]),
      OUT('S2', '2026-01-11', [{ spec: 'Φ22', weight: 1.234, saleAmount: 1 }]), OUT('S3', '2026-01-12', [{ spec: 'Φ22', weight: 0.333 }])]));
    const used = {}, buy = {};
    r.layers.forEach(L => { if (L.costFen !== null) buy[L.key] = (buy[L.key] || 0) + L.costFen; });
    r.outs.forEach(X => X.allocs.forEach(a => { if (a.fen !== null) used[X.key] = (used[X.key] || 0) + a.fen; }));
    const left = F.fifoLeft(r);
    ok(Object.keys(buy).every(k => buy[k] === (used[k] || 0) + ((left[k] && left[k].costFen) || 0)), '守恒：采购额 = 扣出 + 剩余（逐规格到分）');
  }
  return { bad, n };
}

if (process.argv[2]) {
  const r = run(require(path.resolve(process.argv[2])), true);
  console.log('断言 ' + (r.n - r.bad) + '/' + r.n);
  process.exit(r.bad ? 1 : 0);
}

let bad = 0;
console.log('—— 正本 shared/fifo.js ——');
const base = run(require(path.join(ROOT, 'shared/fifo.js')), false);
bad += base.bad;
// 六个运行时镜像同例同数：同一份样本，汇总结果逐字相同
const strip = r => JSON.stringify(r, (k, v) => (k === 'src' || k === 'item') ? undefined : v);
const sample = F => {
  const os = [IN('A', '2026-01-05', [{ spec: 'Φ16×9000', weight: 10, costAmount: 30000 }, { spec: 'Φ16×9000', weight: 10, costAmount: 32000, settled: true }]),
    IN('AC', '2026-01-05', [{ spec: 'Φ16×9000', weight: -0.5 }], { correctsCode: 'A' }), OUT('B', '2026-01-10', [{ spec: 'Ф16х9000mm', weight: 15.333, saleAmount: 51234.56 }]),
    OUT('B2', '2026-01-05', [{ spec: 'Φ16×9000', weight: 1, saleAmount: 3000 }])];
  const r = F.fifoBuild(os, costOf, { rateFen: 45 });
  return strip({ r, s: F.fifoSum(r), l: F.fifoLeft(r), q: F.fifoShadow(r, [{ id: 'q', rows: [{ spec: 'Φ16×9000', weight: 3, saleAmount: 9999 }] }]) });
};
console.log('—— 六个运行时镜像 ——');
const want = sample(require(path.join(ROOT, 'shared/fifo.js')));
MIRRORS.slice(1).forEach(m => {
  const F = require(path.join(ROOT, m, 'fifo.js'));
  const r = run(F, true);
  const same = sample(F) === want;
  console.log((r.bad || !same ? '  ❌ ' : '  ✅ ') + m + '：断言 ' + (r.n - r.bad) + '/' + r.n + '，同例同数 ' + (same ? '是' : '否'));
  if (r.bad || !same) bad++;
});

// 反证：撤掉保护后必须变红
console.log('—— 反证 ——');
const TMP = path.join(ROOT, 'lab/_tmp/d510');
fs.mkdirSync(TMP, { recursive: true });
['speckey.js', 'cents.js', 'bjday.js'].forEach(f => fs.copyFileSync(path.join(ROOT, 'shared', f), path.join(TMP, f)));
const src = fs.readFileSync(path.join(ROOT, 'shared/fifo.js'), 'utf8');
const MUTS = [
  ['行级成本层改成同单同规格并一层（均价）', "const L = Object.assign(base, { costFen: lc.priced ? toCents(lc.amount) : null, est: lc.settled !== true });",
    "const L = Object.assign(base, { costFen: lc.priced ? toCents(lc.amount) : null, est: lc.settled !== true }); const pv = (lotBy[code] || []).find(z => z.key === key); if (pv && pv.costFen !== null && L.costFen !== null) { pv.milli += milli; pv.costFen += L.costFen; return; }"],
  ['逐次各自四舍五入（不累计分配）', 'if (take <= 0) return;\n      const fen = L.costFen === null ? null : cumCents(L.costFen, L.milli, L.used, take);', 'if (take <= 0) return;\n      const fen = L.costFen === null ? null : Math.round(L.costFen * take / L.milli);'],
  ['后来的入库回填早先的出库', 'if (lots[i].dayNo < X.dayNo) takeFrom(lots[i], \'ok\');', 'takeFrom(lots[i], \'ok\');'],
  ['同日按单号猜先后', "if (lots[i].dayNo === X.dayNo) takeFrom(lots[i], 'SAME_DAY');", "if (lots[i].dayNo === X.dayNo) takeFrom(lots[i], 'ok');"],
  ['订正不抵回原批（当独立一批）', 'corrs.push(Object.assign(base, { mode: o.mode, target: corr })); return;', 'if (milli < 0) return;'],
  ['缺价层拿 0 顶', "kind: kind === 'ok' && fen === null ? 'UNPRICED' : kind", 'kind: kind'],
  ['无售价照算毛利', 'const noSale = X.saleFen === null || X.saleFen === 0;', 'const noSale = false; if (X.saleFen === null) X.saleFen = 0;'],
  ['规格键改回逐字比', "const key = specKey(it && it.spec);\n      if (!key)", "const key = String((it && it.spec) || '');\n      if (!key)"],
  ['资金成本没给费率当 0', 'const rateFen = isInt(o0.rateFen) && o0.rateFen >= 0 ? o0.rateFen : null;', 'const rateFen = isInt(o0.rateFen) && o0.rateFen >= 0 ? o0.rateFen : 0;'],
  ['无售价行叠记分配原因', "if (!noSale) reasons[a.kind] = (reasons[a.kind] || 0) + a.milli;", 'reasons[a.kind] = (reasons[a.kind] || 0) + a.milli;'],
  ['影子分配改了实际结果', 'used[L.id] += take; need -= take;', 'used[L.id] += take; L.used += take; need -= take;']
];
let red = 0;
MUTS.forEach(([name, a, b]) => {
  const cnt = src.split(a).length - 1;
  if (cnt !== 1) { console.log('  ❌ 反证「' + name + '」原文出现 ' + cnt + ' 次（应 1 次）'); bad++; return; }
  const p = path.join(TMP, 'fifo.js');
  fs.writeFileSync(p, src.replace(a, b));
  delete require.cache[p];
  let r;
  try { r = run(require(p), true); } catch (e) { r = { bad: 1, n: 0 }; }
  if (r.bad) { red++; console.log('  ✅ 反证「' + name + '」变红 ' + r.bad + ' 条'); } else { console.log('  ❌ 反证「' + name + '」没变红'); bad++; }
});
fs.rmSync(TMP, { recursive: true, force: true });
console.log('\n正本断言 ' + (base.n - base.bad) + '/' + base.n + '；镜像 ' + (MIRRORS.length - 1) + ' 份；反证 ' + red + '/' + MUTS.length);
console.log(bad ? '❌ 有红 ' + bad : '✓ d510 全过');
process.exit(bad ? 1 : 0);
