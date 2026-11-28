// d1180 周报 C/D/F（用户 10-09 定本版都做；Codex 20261009-0001 §五 + 审核 10-09 追加「缺版本旧快照＝版本不同」）
//   C 库龄货值：2026-10-11 起先进先出剩余层（剩余吨 × 该层进价，用户令在库成本改先进先出；原 10-09 为移动加权均价 × 库龄吨）；缺价吨单列不吞
//   D 较上周：期末点对期末点；inventoryValuationVersion 不同（含旧快照缺字段）库存不出差额、盈亏照出；零变化写持平
//   F 8 周走势：只读已封存周快照，缺周断开、版本不同断开、快照不可变、不实时重估
// 每条带「把实现改坏」的临时副本，必须报红。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const tmpFiles = [];
function mutate(rel, pairs) {   // pairs: [[from, to], ...]；锚点找不到直接失败，防反证空转
  let s = rd(rel);
  pairs.forEach(([from, to]) => { assert(s.includes(from), '反证锚点没找到：' + rel + ' ' + from); s = s.split(from).join(to); });
  return s;
}
function loadModule(rel, src) {
  const tmp = path.join(ROOT, path.dirname(rel), '_d1180_' + path.basename(rel));
  fs.writeFileSync(tmp, src); tmpFiles.push(tmp);
  delete require.cache[tmp];
  return require(tmp);
}
process.on('exit', () => tmpFiles.forEach(f => { try { fs.unlinkSync(f); } catch (e) {} }));
let n = 0, mutants = 0;
function ok(c, m) { n++; assert(c, m); console.log('PASS', m); }
async function red(fn, m) { n++; mutants++; let why = null; try { await fn(); } catch (e) { why = String(e && e.message || e).split('\n')[0]; } assert(why !== null, '反证应报红却通过：' + m); console.log('PASS 反证红：' + m + '  ← 抓到：' + why); }
const quiet = fn => { const l = console.log; console.log = () => {}; try { return fn(); } finally { console.log = l; } };

const WR = 'cloudfunctions/api/weeklyreport.js', TRU = 'miniprogram/pages/report/weeklytrend.js'   /* 2026-10-17 审核：eb07fe33 挪进 report 分包 */, PG = 'miniprogram/pages/report/index.js';
const src = rows => ({ complete: true, stable: true, rows });
const A = 'Φ16×9000', B = 'Φ20×12000';
const inp = (docs, extra) => Object.assign({ sources: { orders: src(docs), prices: src([]), plans: src([]), users: src([]), millstock: src([{ _id: 'CONFIG', fundBatches: [] }]) },
  today: '2026-10-03', asOfMs: Date.parse('2026-10-03T01:00:00Z'), approvalHours: 24, period: { kind: 'custom', start: '2026-09-30', end: '2026-09-30' } }, extra || {});
const IN = (id, date, spec, w, price) => ({ _id: id, code: id, mode: 'in', date, items: [price ? { spec, weight: w, settled: true, costPrice: price, costAmount: w * price } : { spec, weight: w, settled: false, costPrice: 0 }] });
const OUT = (id, date, spec, w, amt) => ({ _id: id, code: id, mode: 'out', wbConfirmed: true, date, payStatus: 'paid', items: [{ spec, weight: w, saleAmount: amt }] });
// Codex 反例：入 10@3000、入 10@3200、出 5 → 2026-10-11 起余货按先进先出 47000（原移动加权 46500）
const codex = (second, out) => [IN('a1', '2026-08-01', A, 10, 3000), IN('a2', second || '2026-08-05', A, 10, 3200), OUT('a3', out || '2026-08-10', A, 5, 17000)];

// ===================== C =====================
function checkC(W) {
  const r = W.build(inp(codex()));
  ok(r.ready, 'C 夹具就绪');
  const I = r.inventory;
  ok(I.bookValueFen === 4700000, '手算：先进先出在库货值 5×3000+10×3200 = 47,000 元（2026-10-11 起，原移动加权 46,500）');
  ok(I.aged30Milli === 15000 && I.aged30ValueFen === 4700000, 'C：两批都过 30 天，库龄 15.000 吨、货值 47,000 元（先进先出剩余层）');
  ok(I.aged30ValueFen !== 4650000, 'C：不是移动加权 46,500 元（2026-10-11 前口径）');
  // 新批次不满 30 天：09-10 入（距 09-30 共 20 天）、09-12 出 5 → 库龄只剩老批次 FIFO 余 5 吨；在库按先进先出剩 5×3000＋10×3200
  const r2 = W.build(inp(codex('2026-09-10', '2026-09-12'))), I2 = r2.inventory;
  ok(I2.aged30Milli === 5000, 'C：库龄吨＝FIFO 扣减后剩余入库层中 >30 天的 5.000 吨（来源 batchLots.left）');
  ok(I2.aged30ValueFen === 1500000 && I2.aged30ValueFen !== 1550000, 'C：库龄货值 5×3000 = 15,000 元（该层进价，先进先出），不是移动加权均价 5×3100 = 15,500（2026-10-11 前）');
  ok(/batchLots|先进先出/.test(I2.aged30TonBasis) && /先进先出/.test(I2.aged30ValueBasis) && !/移动加权|非 FIFO/.test(I2.aged30ValueBasis), 'C：吨与金额来源写进口径字段（给点开的说明用）');
  // 缺价单列：B 规格 10@3000 + 4 吨没价
  const r3 = W.build(inp(codex().concat([IN('b1', '2026-08-01', B, 10, 3000), IN('b2', '2026-08-02', B, 4, 0)]))), I3 = r3.inventory;
  const sb = I3.aged30Specs.filter(x => x.specKey === B)[0];
  ok(sb && sb.agedMilli === 14000 && sb.pricedMilli === 10000 && sb.unpricedMilli === 4000 && sb.valueFen === 3000000, 'C：没价的 4.000 吨单列未计价，有价 10 吨按均价 3000 计 30,000 元');
  ok(I3.aged30UnpricedMilli === 4000 && I3.aged30Milli === I3.aged30PricedMilli + I3.aged30UnpricedMilli, 'C：有价吨＋未计价吨＝库龄吨，没吞');
  ok(I3.aged30ValueFen === I3.aged30Specs.reduce((s, x) => s + x.valueFen, 0), 'C：合计＝各规格之和（每规格到分）');
  // 老批次没价、新批次有价（不满 30 天）：库龄 4 吨不能借新批次均价估成有价
  const r6 = W.build(inp([IN('e1', '2026-08-01', B, 4, 0), IN('e2', '2026-09-20', B, 10, 3000)])).inventory;
  ok(r6.aged30Milli === 4000 && r6.aged30UnpricedMilli === 4000 && r6.aged30ValueFen === 0, 'C：老批次没价 4.000 吨全进未计价，不借新到有价货的均价');
  // 全部没价：货值 0、未计价全额
  const r4 = W.build(inp([IN('c1', '2026-08-01', B, 7, 0)])).inventory;
  ok(r4.aged30Milli === 7000 && r4.aged30UnpricedMilli === 7000 && r4.aged30PricedMilli === 0 && r4.aged30ValueFen === 0, 'C：整规格没价，7.000 吨全进未计价，不估价');
  // 精度：均价除不尽，金额按整数分有理数四舍五入一次
  const r5 = W.build(inp([IN('d1', '2026-08-01', A, 3, 3333.33), OUT('d2', '2026-08-02', A, 1, 3400)])).inventory;
  ok(r5.aged30ValueFen === r5.bookValueFen && Number.isSafeInteger(r5.aged30ValueFen), 'C：全部过 30 天时库龄货值＝在库货值（同一批先进先出剩余层，整数分）');
}

// ===================== D =====================
function snapOf(W, docs, week, scope, mutateDoc) {   // 拿 build 出一份「封存过」的快照（只做夹具，不调 sealSnapshot）
  const r = W.build(inp(docs, { period: { kind: 'custom', start: week[0], end: week[1] }, scopeKey: scope || 'role:boss' }));
  const d = JSON.parse(JSON.stringify(Object.assign({}, r, { scopeKey: scope || 'role:boss', snapshotStatus: 'sealed', revision: 1, period: Object.assign({}, r.period, { kind: 'lastWeek' }) })));
  return mutateDoc ? mutateDoc(d) : d;
}
function checkD(W) {
  const docs = codex().concat([OUT('o9', '2026-09-28', A, 2, 7000)]);
  const pw = { kind: 'custom', start: '2026-09-28', end: '2026-10-03' }, prev = ['2026-09-21', '2026-09-27'];
  const cs = snapOf(W, codex(), prev);
  const same = W.build(inp(docs, { period: pw, comparePeriod: prev, comparisonSnapshot: cs }));
  ok(same.inventoryComparable === true && same.inventoryComparison.source === 'sealed', 'D：比较期止日用封存点（source sealed）');
  ok(same.inventoryComparison.quantityMilli === same.inventory.quantityMilli - cs.inventory.quantityMilli && same.inventoryComparison.quantityMilli === -2000, 'D：期末对期末 13.000−15.000 = −2.000 吨，不是期间流量');
  ok(same.inventoryComparison.bookValueFen === -600000, 'D：在库货值差 −6,000 元（先进先出扣最老一层 2 吨 × 3000；2026-10-11 前移动加权 −6,200）');
  // 封存后补录了比较期内的单（09-25 入 5 吨）：比较点仍用封存时的 15 吨，不按今天数据重算成 20 吨
  const late = W.build(inp(docs.concat([IN('lt', '2026-09-25', A, 5, 3100)]), { period: pw, comparePeriod: prev, comparisonSnapshot: cs }));
  ok(late.inventoryComparison.quantityMilli === late.inventory.quantityMilli - 15000 && late.inventoryComparison.quantityMilli === 3000, 'D：比较点取封存值（期末 18.000 − 封存 15.000 = +3.000），不实时重估比较期');
  // 旧快照缺 inventoryValuationVersion → 一律版本不同
  const old = snapOf(W, codex(), prev, null, d => { delete d.inventoryValuationVersion; return d; });
  const o = W.build(inp(docs, { period: pw, comparePeriod: prev, comparisonSnapshot: old }));
  ok(o.inventoryComparable === false && o.inventoryComparison === null, 'D（审核追加）：缺版本的旧快照 → 库存差额不出');
  ok(o.comparison !== null && o.calculationVersion === 'weekly-fifo-v1' && o.factors !== null, 'D（审核追加）：同一份旧快照，FIFO 盈亏比较照出');
  const other = snapOf(W, codex(), prev, null, d => { d.inventoryValuationVersion = 'inv-old-v0'; return d; });
  const x = W.build(inp(docs, { period: pw, comparePeriod: prev, comparisonSnapshot: other }));
  ok(x.inventoryComparable === false && x.inventoryComparison === null && x.comparison !== null, 'D：版本号不同 → 库存不比、盈亏照比');
  // 零变化
  const z = W.build(inp(codex(), { period: pw, comparePeriod: prev, comparisonSnapshot: cs }));
  ok(z.inventoryComparison.quantityMilli === 0 && z.inventoryComparison.bookValueFen === 0, 'D：两端相同 → 差额 0（不是 null）');
  // 无封存点：按现行口径重算
  const re = W.build(inp(docs, { period: pw, comparePeriod: prev }));
  ok(re.inventoryComparable === true && re.inventoryComparison.source === 'recomputed' && re.inventoryComparison.quantityMilli === -2000, 'D：没有封存点 → 现行同一口径重算比较期止日（source recomputed）');
  return { same, o, z };
}
async function checkDServe(W) {
  // 全公司领导 lastWeek 未封存：按 compare 周读封存点；比较周是旧快照（缺版本）→ 库存不比
  const today = '2026-10-03', calls = [];
  const lastPrev = ['2026-09-14', '2026-09-20'];
  const old = snapOf(W, codex(), lastPrev, null, d => { delete d.inventoryValuationVersion; return d; });
  const deps = { today, asOfMs: Date.parse('2026-10-03T01:00:00Z'), approvalHours: 24,
    readSnapshot: async (scope, week) => { calls.push(scope + '|' + week.join('|')); return scope === 'role:boss' && week.join('|') === lastPrev.join('|') ? old : null; },
    loadSources: async () => inp(codex().concat([OUT('o9', '2026-09-22', A, 2, 7000)])).sources };
  const r = await W.serve({ role: 'boss', status: 'active', orgUnit: '公司领导' }, { period: { kind: 'lastWeek' } }, deps);
  ok(calls.includes('role:boss|' + lastPrev.join('|')), 'D：服务端按比较期止日（周日）读同范围封存点');
  ok(r.ready && r.inventoryComparable === false && r.inventoryComparison === null && r.comparison !== null, 'D：serve 路径缺版本旧快照 → 库存不比、盈亏照比');
  const a = await W.serve({ role: 'admin', status: 'active' }, { period: { kind: 'lastWeek' } }, Object.assign({}, deps, { readSnapshot: async () => null }));
  // 2026-10-11 用户令①（运维看和改都放开）：原 fundUsedFen === undefined（运维裁掉）→ 现运维同公司领导一样拿到额度已用及其差额（safe integer）；
  // 负例说明：运维是原来唯一的负例；放开后分公司领导走 projectUnit 封存快照那条路（结构上不含任何 fund 字段，且未封存时直接 WEEK_NOT_SEALED），
  // 在这里造不出有意义的负例，反证改由下面变异体『fundSee 不认运维』（运维被误裁必红）担着
  ok(a.inventoryComparison && Number.isSafeInteger(a.inventoryComparison.fundUsedFen) && Number.isSafeInteger(a.inventory.fundUsedFen), 'D：额度已用的差额同额度一起给运维（2026-10-11 用户令①，原为运维裁掉）');
  const b = await W.serve({ role: 'boss', status: 'active', orgUnit: '公司领导' }, { period: { kind: 'lastWeek' } }, Object.assign({}, deps, { readSnapshot: async () => null }));
  ok(Number.isSafeInteger(b.inventoryComparison.fundUsedFen), 'D：公司领导看得到额度已用差额');
}

// ===================== F =====================
const WEEKS = ['2026-08-03', '2026-08-10', '2026-08-17', '2026-08-24', '2026-08-31', '2026-09-07', '2026-09-14', '2026-09-21'].map(s => [s, null]);
function weekOf(s) { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 6); return [s, d.toISOString().slice(0, 10)]; }
function store(W, scope, missing, oldVer, docs) {
  const box = {};
  WEEKS.forEach((w, i) => {
    if (missing.includes(i)) return;
    const wk = weekOf(w[0]);
    box[scope + '|' + wk.join('|')] = snapOf(W, docs || codex(), wk, scope, d => { if (oldVer.includes(i)) delete d.inventoryValuationVersion; return d; });
  });
  return box;
}
async function checkF(W, TRm) {
  let reads = 0;
  const box = store(W, 'role:boss', [2, 3], [5]);
  const rs = async (scope, week) => { reads++; return box[scope + '|' + week.join('|')] || null; };
  const t = await W.trendOf(rs, 'role:boss', '2026-10-03', false);
  ok(t.points.length === 8 && reads === 8 && t.points[7].week.join('|') === '2026-09-21|2026-09-27' && t.points[0].week[0] === '2026-08-03', 'F：上周往前共 8 个完整周，各读一次封存快照');
  ok(!t.points[2].sealed && !t.points[3].sealed && t.points[2].why === 'missing' && t.points[2].profit === null && t.points[2].inv === null, 'F：缺周如实缺，不补算');
  ok(t.points[5].sealed && t.points[5].profit !== null && t.points[5].inv === null && t.points[5].invWhy === 'version', 'F（审核追加）：缺版本旧快照点 → 在库货值为空（盈亏仍在）');
  const g = TRm.layout(t, 'gross'), v = TRm.layout(t, 'value');
  const segI = L => L.segs.map(s => s.i).join(',');
  ok(segI(g) === '0,4,5,6', 'F：毛利线 1-2 连、2-3/3-4/4-5 断（缺周）、5-6-7-8 连');
  ok(segI(v) === '0,6', 'F：在库货值线在缺版本那周两侧也断开（旧口径点不与新口径点相连）');
  ok(g.cells.filter(c => c.k === '缺周（周）')[0].v === '2' && v.cells.filter(c => c.k === '口径不同')[0].v === '1', 'F：数格写缺周（周）2、口径不同 1');
  const cbox = Object.assign({}, box), k7 = 'role:boss|2026-09-14|2026-09-20';
  cbox[k7] = Object.assign({}, box[k7], { calculationVersion: 'weekly-fifo-v0' });
  const tc = await W.trendOf(async (sc, w) => cbox[sc + '|' + w.join('|')] || null, 'role:boss', '2026-10-03', false);
  ok(tc.points[6].sealed && tc.points[6].profit === null && tc.points[6].why === 'version' && TRm.layout(tc, 'gross').segs.map(x => x.i).join(',') === '0,4', 'F：盈亏 FIFO 版本不同的周，毛利线两侧断开');
  // 范围／周不符的快照不认（桩对任意 key 都回同一份）
  const one = Object.values(box)[0];
  const t2 = await W.trendOf(async () => one, 'role:boss', '2026-10-03', false);
  ok(t2.points.filter(p => p.sealed).length === 1, 'F：别周的快照不冒充本周（只有周对得上的那一份算）');
  const t3 = await W.trendOf(async () => one, 'unit:集采分公司', '2026-10-03', true);
  ok(t3.points.every(p => !p.sealed), 'F：别范围的快照不冒充');
  // 不实时重估：serve 路径改动业务数据后，走势点不变；单位领导路径不读 loadSources
  let loads = 0;
  const depsOf = docs => ({ today: '2026-10-03', asOfMs: Date.parse('2026-10-03T01:00:00Z'), approvalHours: 24, readSnapshot: rs, loadSources: async () => { loads++; return inp(docs).sources; } });
  const s1 = await W.serve({ role: 'boss', status: 'active', orgUnit: '公司领导' }, { period: { kind: 'week' } }, depsOf(codex()));
  const s2 = await W.serve({ role: 'boss', status: 'active', orgUnit: '公司领导' }, { period: { kind: 'week' } }, depsOf(codex().concat([IN('zz', '2026-08-04', A, 100, 9999), OUT('zy', '2026-09-01', A, 50, 999999)])));
  ok(JSON.stringify(s1.trend) === JSON.stringify(s2.trend) && JSON.stringify(s1.trend) === JSON.stringify(t), 'F：业务数据改了，走势仍是封存时的值（不实时重估）');
  const ubox = store(W, 'unit:集采分公司', [1], []);
  ubox['unit:集采分公司|2026-09-21|2026-09-27'] = ubox['unit:集采分公司|2026-09-21|2026-09-27'] || snapOf(W, codex(), ['2026-09-21', '2026-09-27'], 'unit:集采分公司');
  loads = 0;
  const u = await W.serve({ role: 'boss', status: 'active', orgUnit: '集采分公司' }, {}, { today: '2026-10-03', readSnapshot: async (s, w) => ubox[s + '|' + w.join('|')] || null, loadSources: async () => { loads++; throw Error('should_not_read'); } });
  // 2026-10-17 审核：9612951e 周报 W3「封存周读现在的卡点」——serve 为卡点读一次 loadSources（读不全就去掉卡点、标 LIVE_STUCK_UNAVAILABLE）；走势仍只读封存点
  const uOnly = await W.trendOf(async (s, w) => ubox[s + '|' + w.join('|')] || null, 'unit:集采分公司', '2026-10-03', true);
  ok(u.ready && loads <= 1 && (u.missing || []).indexOf('LIVE_STUCK_UNAVAILABLE') >= 0 && u.trend.points.length === 8 && !u.trend.points[1].sealed && JSON.stringify(u.trend) === JSON.stringify(uOnly), 'F：单位领导走势只读本单位封存点（与只读封存算出的逐字相同），源数据只为卡点读、读失败不影响走势');
  ok(u.trend.points.filter(p => p.profit).every(p => p.profit.grossFen % 100000 === 0 && p.profit.saleFen % 100000 === 0), 'F：单位领导走势金额同快照取整到千元');
  // 快照不可变：同一键内容不同 → SNAPSHOT_CONFLICT
  const mem = {};
  const db = { collection: () => ({ add: async ({ data }) => { if (mem[data._id]) { const e = Error('dup'); e.errCode = -502001; throw e; } mem[data._id] = data; },
    doc: id => ({ get: async () => ({ data: mem[id] }) }) }) };
  const rep = W.build(inp(codex(), { period: { kind: 'lastWeek' }, scopeKey: 'role:boss' }));
  await W.sealSnapshot(db, rep, 'role:boss', 1);
  await W.sealSnapshot(db, rep, 'role:boss', 1);
  let conflict = '';
  try { await W.sealSnapshot(db, Object.assign({}, rep, { summary: Object.assign({}, rep.summary, { saleFen: rep.summary.saleFen + 1 }) }), 'role:boss', 1); } catch (e) { conflict = e.message; }
  ok(conflict === 'SNAPSHOT_CONFLICT', 'F：已封存周快照不可改写（同键不同内容报 SNAPSHOT_CONFLICT，同内容重放幂等）');
  const sealedDoc = Object.values(mem)[0];
  ok(sealedDoc.calculationVersion === 'weekly-fifo-v1' && sealedDoc.inventoryValuationVersion === 'inv-fifo-v1' && Number.isSafeInteger(sealedDoc.inventory.aged30ValueFen), 'F：封存快照带两个版本号与库龄货值');
  return t;
}

// ===================== 页面 =====================
function pageView(srcTxt, TRm) {
  const c = { require: m => /weeklysay/.test(m) ? require('../miniprogram/pages/report/weeklysay.js') : (/weeklytrend/.test(m) ? TRm : (/reportjump/.test(m) ? { canJump: () => true } : { specShort: s => s, today: () => '2026-10-03' })), Page() {} };
  vm.runInNewContext(srcTxt + '\nthis.render = view;', c, { filename: 'report.js' });
  return c.render;
}
function checkPage(view, D, t, W) {
  // 2026-10-17 审核：962106ab N22「较比较期」按所选期改说，周报默认「比上周」
  const inv = (v, k) => v.inv.filter(x => x.k === k)[0];
  const cmpCell = row => (row.cells.filter(c => /^比上周同期/.test(c.k))[0] || {});   // 问965 C：对比句改数格，标签「比上周同期（单位）」，数格里只放差额或「持平」
  const r3 = W.build(inp(codex().concat([IN('b1', '2026-08-01', B, 10, 3000), IN('b2', '2026-08-02', B, 4, 0)])));
  const a = inv(view(r3, { fundOk: true }), 'aged');
  // 2026-10-17 审核：9612951e W 组万元统一三位，7.7 → 7.700
  ok(a.cells.map(c => c.k).join('|') === '在库（吨）|货值（万元）|未计价（吨）' && a.cells[0].v === '29.000' && a.cells[1].v === '7.700' && a.cells[2].v === '4.000' && a.cells[2].c === 'warn', '页面 C：库龄行三格 吨 29.000／货值 7.700 万／未计价 4.000 吨（数格，不用·串）');
  ok(!/·/.test(JSON.stringify(a)), '页面 C：没有·串数');
  const vs = view(D.o, { fundOk: true });
  ok(cmpCell(inv(vs, 'stock')).k === '比上周同期（吨）' && cmpCell(inv(vs, 'stock')).v === '版本不同，暂不比较' && cmpCell(inv(vs, 'value')).k === '比上周同期（万元）' && cmpCell(inv(vs, 'value')).v === '版本不同，暂不比较' && /比上周/.test(vs.cards[0].cmp), '页面 D：版本不同 → 库存两行写「版本不同，暂不比较」、毛利卡照出比上周');
  const vz = view(D.z, { fundOk: true });
  ok(cmpCell(inv(vz, 'stock')).k === '比上周同期（吨）' && cmpCell(inv(vz, 'stock')).v === '持平' && cmpCell(inv(vz, 'value')).k === '比上周同期（万元）' && cmpCell(inv(vz, 'value')).v === '持平', '页面 D：零变化写「比上周同期 持平」（问094-6-02）');
  const v1 = view(D.same, { fundOk: true });
  ok(cmpCell(inv(v1, 'stock')).k === '比上周同期（吨）' && cmpCell(inv(v1, 'stock')).v === '−2.000' && cmpCell(inv(v1, 'stock')).c === 'dn', '页面 D：差额吨三位小数');
  const vt = view(Object.assign({}, D.same, { trend: t }), { fundOk: true, trendK: 'gross' });
  ok(vt.trend && vt.trend.segs.length === 4 && vt.trend.dots.filter(d => d.has).length === 6, '页面 F：走势块按封存点画 6 点 4 段');
  ok(view(D.same, { fundOk: true }).trend === null, '页面 F：服务端没给 trend 整块不出');
}

(async () => {
  const W = Object.assign({}, require('../' + WR), require('../cloudfunctions/api/weeklyseal')), TRm = require('../' + TRU);
  checkC(W);
  const D = checkD(W);
  await checkDServe(W);
  const t = await checkF(W, TRm);
  const view = pageView(rd(PG), TRm);
  checkPage(view, D, t, W);

  // ===================== 变异体：改坏必须报红 =====================
  const srv = (pairs, m, which) => red(async () => { const M = loadModule(WR, mutate(WR, pairs)); if (which === 'C') checkC(M); else if (which === 'D') { checkD(M); await checkDServe(M); } else await checkF(M, TRm); }, m);
  await srv([['    let priced = poolPw > 0 ? Math.min(aged - lotUnpriced, poolPw) : 0;', '    let priced = poolPw > 0 ? Math.min(aged - lotUnpriced, poolPw) : 0; let fifoFen = 0; s.lots.forEach(l => { if (endNo - bjDayNo(l.inDate) > AGE_DAYS) fifoFen += Math.round(l.cost * 100 * l.left); });'],
    ['    const fen = priced > 0 ? roundFen(rat(BigInt(poolFen) * BigInt(priced), poolPw)) : 0;', '    const fen = fifoFen;']], 'C 用 FIFO 剩余批次进价当库龄货值', 'C');
  await srv([['if (!(endNo - bjDayNo(l.inDate) > AGE_DAYS)) return;', 'if (!(endNo - bjDayNo(l.inDate) >= 0)) return;']], 'C 不满 30 天的也算库龄', 'C');
  await srv([['lotUnpriced = sum(lotUnpriced, Math.min(left, Math.max(0, inW - pw)));', '']], 'C 缺价吨被吞进有价', 'C');
  await srv([["const csVer = cs ? (typeof cs.inventoryValuationVersion === 'string' ? cs.inventoryValuationVersion : null) : INV_VERSION;", "const csVer = cs ? (typeof cs.inventoryValuationVersion === 'string' ? cs.inventoryValuationVersion : INV_VERSION) : INV_VERSION;"]], 'D 旧快照缺版本按相同', 'D');
  await srv([['const invComparable = csVer === INV_VERSION &&', 'const invComparable = true &&']], 'D 版本不同仍出库存差额', 'D');
  await srv([["const prev = cs ? (cs.inventory || {}) : inventory(", "const prev = inventory("]], 'D 有封存点却用实时重算', 'D');
  // 2026-10-11 用户令①：原变异体『stripFund 不裁差额（漏给运维）』随运维放开失去意义（能走到 stripFund 的人已不存在），改成『fundSee 不认运维』必红
  await srv([["function fundSee(a) { return !!a && (a.role === 'admin' ||", "function fundSee(a) { return !!a && (false ||"]], 'D 额度已用差额误裁运维', 'D');
  await srv([['const doc = await readSealed(readSnapshot, scope, week);', 'const doc = await readSnapshot(scope, week);']], 'F 不核范围与周，别周快照冒充', 'F');
  await srv([['const inv = im && doc.inventoryValuationVersion === INV_VERSION ?', 'const inv = im ?']], 'F 缺版本旧点与新口径点连线', 'F');
  await srv([['const profit = doc.calculationVersion === VERSION ?', 'const profit = true ?']], 'F 盈亏版本不同的周也连线', 'F');
  await red(() => checkF(W, loadModule(TRU, mutate(TRU, [['if (!dots[i].has || !dots[i + 1].has) continue;', 'if (!dots[i].has) continue;']]))), 'F 缺周不断开');
  await red(() => checkPage(pageView(mutate(PG, [["(d === 0 ? { t: CW + ' 持平', c: '' } :", '(false ? 0 :']]), TRm), D, t, W), '页面 D 零变化写成 0.000');
  await red(() => checkPage(pageView(mutate(PG, [["{ k: '未计价吨', v: agedU === null ? '—' : tonsOf(agedU), c: agedU > 0 ? 'warn' : '' }", "{ k: '未计价吨', v: '0.000', c: '' }"]]), TRm), D, t, W), '页面 C 未计价吨被抹成 0');

  // ===================== 冻结边界 =====================
  const { execSync } = require('child_process');
  // 冻结边界两层：① 加入本演练的那次提交（Y 路 C/D/F）本身不碰冻结路径；② 冻结路径磁盘内容逐文件等于基线 blob。
  //   基线：仓里有 HEAD 就用 HEAD（合并后别的路经批准改了看板等，不算本件越界）；没有提交历史的副本退回 7308943e。不依赖索引。
  const FROZEN = ['miniprogram/utils/role.js', 'miniprogram/pages/wxtask', 'miniprogram/pages/millstock', 'miniprogram/pages/stock', 'miniprogram/pages/customer', 'cloudfunctions/uploadWarehouseBill', 'cloudfunctions/uploadWenxiBill'];
  const sh = c => execSync(c, { cwd: ROOT, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] });
  let baseRev = '7308943e', mine = '';
  try { sh('git rev-parse --verify -q HEAD'); baseRev = 'HEAD'; mine = sh('git log --diff-filter=A --format=%H -- lab/d1180_weekly_cdf.js').toString().trim().split('\n').pop(); } catch (e) {}
  if (mine) ok(sh('git diff --name-only ' + mine + '^ ' + mine + ' -- ' + FROZEN.join(' ')).toString().trim() === '', '冻结：本件提交 ' + mine.slice(0, 8) + ' 不碰 ROLE_TABS、闻喜库页、millstock、看板、客户现货、闻喜上传云函数');
  const files = sh('git ls-tree -r --name-only ' + baseRev + ' -- ' + FROZEN.join(' ')).toString().trim().split('\n').filter(Boolean);
  const bad = files.filter(f => { let disk; try { disk = fs.readFileSync(path.join(ROOT, f)); } catch (e) { return true; } if (f === 'miniprogram/pages/customer/index.wxml' || f === 'miniprogram/pages/customer/index.json') { /* 用户 10-12 令授权：客户页加渐进模糊，唯一差异是一行挂载+一行注册，先断言恰好一处再剔除后逐字节比 */ const MNT = '<fade-blur bar="{{true}}" anchor="156" after="120" />\n', REG = '    "fade-blur": "/components/fade-blur/index",\n'; const t = disk.toString('utf8'), tok = f.endsWith('.wxml') ? MNT : REG; if (t.split(tok).length !== 2) return true; disk = Buffer.from(t.replace(tok, ''), 'utf8'); return !Buffer.from(sh('git show ' + baseRev + ':' + f).toString('utf8').replace(tok, ''), 'utf8').equals(disk); /* 基线若已含该行（提交后 HEAD 即含）也剔除再比 */ } return !sh('git show ' + baseRev + ':' + f).equals(disk); });
  ok(files.length > 10 && bad.length === 0, '冻结：上述路径逐文件零差异（对 ' + baseRev + '，' + files.length + ' 个文件）' + (bad.length ? ' 不同：' + bad.join(',') : ''));
  console.log('\nd1180 周报 C/D/F：' + n + ' 项全部通过（其中反证 ' + mutants + ' 个变异体全部报红）');
})().catch(e => { console.error('FAIL', e && e.stack || e); process.exit(1); });
