// d468 · 2026-10-02 代码：分公司领导拿到全公司入库单（审核报越权 1、越权 2；待办 1.7）。
// 原来 api scopeOrdersFor 入库单照原样放行、scrubOrder 对领导原样返回：qOrders、qBoot（单据 + 最近 5 车）、qSettled
//   把全公司的供应商、进价、成本金额、单号、车牌、通知单号给了分公司/科室领导；AI 入库批次、到货问答拿 env.orders() 全量照答。
// 修法：分公司领导的入库单只留实物（_id、mode、日期、作废、总吨件、items 规格/牌号/吨/件）；qSettled 已结算入库单整单不给（结算页他进不去）；
//   AI 入库批次、到货一律「无权限或不存在。」。总公司领导、运维一个字段不变。
// 依据：待办总表 1.7 细则 D9 第 3 条（用户 09-23）——无业务经理的单（纯入库、调拨）归公司领导范围，只有公司领导和运维看；另，审核 10-02 对 D9 1.7 第 3 条的解读：汇总成本可给，入库单据层面（单号、供应商、车牌、逐批进价，以及能把日期对上批次成本的批次明细）不给。
// 看板首屏（在库合计、规格结存、走势、月进出）是服务端聚合，分公司领导和总公司领导一样；审批卡库龄只用实物字段，两人一样。
// 反证（临时副本改坏，子进程重跑）：A1 入库单照原样 → a1、a2 红；A2 qSettled 不滤入库 → s1 红；A3 去 AI 入库批次闸 → i1 红；A4 去 AI 到货闸 → i2 红。
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
require('./clock_fixed');   // 10-04 月初设防补口：固定月中（月初头 7 天本月停在上月末，另见 d880），本演练验的是月中常态，不随真实日期漂
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, ROOT } = require('./load');
const CHILD = process.env.D468_CHILD === '1';
const CF = process.env.D468_CF || path.join(ROOT, 'cloudfunctions');
const PR = require(path.join(ROOT, 'miniprogram', 'utils', 'price.js'));
const PLPL = require(path.join(ROOT, 'miniprogram', 'utils', 'planpl.js'));
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const m1 = today.slice(0, 8) + '01';
// 2026-11-23 问1305-62：问1085 撤销了电商、天津等分公司（ORG_CANCELLED），其领导按「没填单位」得 EMPTY_SCOPE、什么单都不归——旧夹具因此全红；夹具单位改用现存的贸易分公司（本单位）与集采分公司（别单位），断言一字不动
const E = '贸易分公司', TJ = '集采分公司';
// 2026-10-02 待办 1.7 补丁乙（审核令 E）：inUnitMin 多一个 _trim:true 标记（无数据，只给前端认「瘦身单不可点、不进对账」），不是业务字段
// 2026-10-02 待办 1.7 越5（审核 10-02 隔离审 81dbac4 下令，不是为变绿改期望）：分公司/科室领导拿到的入库单不带 date、_id 换成不透明 t_ 号，按 _trim+规格认
const LITE = ['_id', '_trim', 'items', 'mode', 'totalPieces', 'totalWeight', 'voided'];
const SECRET = ['建龙供应商甲', 'RK-0001', '晋M12345', 'TZ-77', '3123', '312300', 'JS-9'];

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'bT', _openid: 'o-bT', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
    { _id: 'sE', _openid: 'o-sE', name: '电商业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E },
    { _id: 'sJ', _openid: 'o-sJ', name: '天津业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: TJ }];
  S.orders = [
    { _id: 'in1', code: 'RK-0001', mode: 'in', voided: false, date: m1, party: '建龙供应商甲', truck: '晋M12345', noticeNo: 'TZ-77', settleStatus: 'settled', settleNo: 'JS-9',
      items: [{ spec: 'Φ16×9000', grade: 'HRB400E', weight: 100, pieces: 40, settled: true, costPrice: 3123, costAmount: 312300, truck: '晋M12345' }], totalWeight: 100, totalPieces: 40, createTime: new Date() },
    { _id: 'oE', code: 'CK-E', mode: 'out', voided: false, date: today, party: '电商客户', truck: '晋AE', salesOpenid: 'o-sE', orgUnit: E, totalWeight: 10, exported: true,
      items: [{ spec: 'Φ16×9000', weight: 10, pieces: 4, salePrice: 4000, saleAmount: 40000 }], createTime: new Date() },
    { _id: 'oJ', code: 'CK-J', mode: 'out', voided: false, date: today, party: '天津客户', truck: '晋AJ', salesOpenid: 'o-sJ', orgUnit: TJ, totalWeight: 10, exported: true,
      items: [{ spec: 'Φ16×9000', weight: 10, pieces: 4, salePrice: 5550, saleAmount: 55500 }], createTime: new Date() },
    { _id: 'dE', code: 'ZF-E', mode: 'direct', voided: false, date: today, party: '电商直发客户', salesOpenid: 'o-sE', orgUnit: E, settleStatus: 'settled', totalWeight: 5,
      items: [{ spec: 'Φ18×9000', weight: 5, pieces: 2, costPrice: 3200, costAmount: 16000, salePrice: 3900, saleAmount: 19500 }], createTime: new Date() }];
  S.prices = []; S.requests = []; S.counters = []; S.oplogs = []; S.plans = [];
  S.config = [{ _id: 'subscribe' }];
}

async function main() {
  const api = load(path.relative(ROOT, path.join(CF, 'api', 'index.js')));
  const asst = require(path.join(CF, 'ai', 'assistant.js'));
  const call = async (who, ev) => { seed(); as(who); return api.main(ev); };
  const leaks = o => SECRET.filter(x => JSON.stringify(o).indexOf(x) >= 0);

  console.log('\n① qOrders：分公司领导的入库单只剩实物；总公司领导原样');
  const rE = await call('o-bE', { action: 'qOrders' }), rT = await call('o-bT', { action: 'qOrders' });
  const isIn1 = o => o && o._trim === true && o.items && o.items[0] && o.items[0].spec === 'Φ16×9000' && o.items[0].weight === 100;
  const inE = (rE.data || []).find(isIn1) || {}, inT = (rT.data || []).find(o => o._id === 'in1') || {};
  const keysE = Object.keys(inE).filter(k => k !== 'mine').sort().join(',');
  ok('a1', rE.ok && keysE === LITE.join(',') && /^t_/.test(inE._id) && inE.date === undefined && inE.items[0].weight === 100 && inE.items[0].spec === 'Φ16×9000' && Object.keys(inE.items[0]).sort().join(',') === 'grade,pieces,spec,weight' && !leaks(inE).length,
    '分公司领导 in1：字段 ' + keysE + '；漏出 ' + (leaks(inE).join('、') || '无'));
  ok('a3', inT.party === '建龙供应商甲' && inT.items[0].costAmount === 312300 && inT.code === 'RK-0001', '总公司领导 in1：供应商、进价、单号照原样');
  const oE = (rE.data || []).find(o => o._id === 'oE') || {};
  ok('a4', oE.items && oE.items[0].saleAmount === 40000 && !oE._other, '分公司领导本单位出库单照原样（不受这次影响）');

  console.log('\n② qBoot：单据和最近 5 车同一道边界；看板首屏聚合两人一样');
  const bE = await call('o-bE', { action: 'qBoot', start: m1, end: today }), bT = await call('o-bT', { action: 'qBoot', start: m1, end: today });
  const recIn = ((bE.data && bE.data.stock && bE.data.stock.recent) || (bE.data && bE.data.recent) || []).find(isIn1);
  const ordIn = ((bE.data && bE.data.orders) || []).find(isIn1);
  ok('a2', !!recIn && !!ordIn && !leaks(recIn).length && !leaks(ordIn).length,
    '分公司领导 qBoot：最近 5 车里的 in1 漏出 ' + (recIn ? (leaks(recIn).join('、') || '无') : '（没拿到）') + '；单据里的 in1 漏出 ' + (ordIn ? (leaks(ordIn).join('、') || '无') : '（没拿到）'));
  const pick = b => { const s = (b.data && b.data.stock) || {}; return JSON.stringify({ specAgg: s.specAgg, trend: s.trend, monAgg: s.monAgg }); };
  // 2026-10-03 改期望（审核 10-03 清单 187 补 越A，改动清单 189 口径变更）：分公司领导的在库走势去掉 inW、只在固定时点出值，不再和总公司领导逐点相同；
  //   规格结存、月进出两人仍须一样；走势改核「每个点只有 date、tons，且 tons 等于总公司领导同日或之前最近一点的结存」
  const pick2 = b => { const s = (b.data && b.data.stock) || {}; return JSON.stringify({ specAgg: s.specAgg, monAgg: s.monAgg }); };
  const trE = (bE.data && bE.data.stock && bE.data.stock.trend) || [], trT = (bT.data && bT.data.stock && bT.data.stock.trend) || [];
  const balT = d => { let v = null; trT.forEach(p => { if (p.date <= d) v = p.tons; }); return v; };
  const trOk = trE.length > 0 && trE.every(p => Object.keys(p).sort().join(',') === 'date,tons' && p.tons === balT(p.date));
  ok('f1', bE.ok && bT.ok && pick2(bE) === pick2(bT) && pick2(bE).indexOf('Φ16') >= 0 && trOk, '看板首屏聚合（规格结存、月进出）：分公司领导 = 总公司领导；在库走势只有固定时点、无 inW、结存同数（' + JSON.stringify(trE) + '）');
  // 越5：库龄改服务端算——分公司领导取 qUnitCost {hold:true}，对总公司领导按原单算的 holdDaysOf
  const uh = await call('o-bE', { action: 'qUnitCost', hold: true });
  // 2026-10-02 待办 1.7 越4（审核 10-02 清单 187 下令改口径，不是为变绿）：分公司领导只拿分档，对总公司领导按原单算的天数分档后比
  const hE = uh.data && uh.data.hold, hT = PR.holdDaysOf(rT.data);
  ok('f2', uh.ok && JSON.stringify(hE) === JSON.stringify(PLPL.holdBands(hT)) && JSON.stringify(hT) !== '{}' && Object.keys(hE).every(k => typeof hE[k] === 'string'), '审批卡库龄（服务端 hold）：分公司领导只拿分档、与总公司领导天数分档后一样 ' + JSON.stringify(hE));

  console.log('\n③ qSettled：分公司领导拿不到已结算入库单；本单位直发照给；总公司领导照旧');
  const sE = await call('o-bE', { action: 'qSettled' }), sT = await call('o-bT', { action: 'qSettled' });
  const idsE = (sE.data || []).map(o => o._id).sort().join(','), idsT = (sT.data || []).map(o => o._id).sort().join(',');
  ok('s1', sE.ok && idsE === 'dE' && !leaks(sE.data).length, '分公司领导：' + (idsE || '空') + '；漏出 ' + (leaks(sE.data || []).join('、') || '无'));
  ok('s2', sT.ok && idsT === 'dE,in1', '总公司领导：' + idsT);

  console.log('\n④ AI：入库批次、到货，分公司领导拒；总公司领导照答');
  seed();
  const env = { orders: async () => S.orders, prices: async () => [], asOf: () => '' };
  const meE = S.users[1], meT = S.users[0];
  const ib = await asst.answer(meE, 'inboundBatches', {}, today, env), ar = await asst.answer(meE, 'arrivals', { date: m1 }, today, env);
  ok('i1', ib && ib.refused === true && ib.text === '无权限或不存在。' && !leaks(ib).length, '分公司领导问入库批次：' + (ib && ib.text));
  ok('i2', ar && ar.refused === true && ar.text === '无权限或不存在。' && !leaks(ar).length, '分公司领导问到货：' + (ar && ar.text));
  const ibT = await asst.answer(meT, 'inboundBatches', {}, today, env), arT = await asst.answer(meT, 'arrivals', { date: m1 }, today, env);
  ok('i3', ibT && !ibT.refused && JSON.stringify(ibT).indexOf('RK-0001') >= 0 && arT && !arT.refused && /1 车/.test(arT.text), '总公司领导：入库批次带单号、到货「' + (arT && arT.text) + '」');
}

const rep = (f, a, b) => ({ f: f, a: a, b: b });
const MUTS = {
  A1: { want: ['a1', 'a2'], e: rep('api/index.js', "return inUnit(me, o) ? o : (o.mode === 'in' ? inUnitMin(o, salt) : otherUnitMin(o));", "return (o.mode === 'in' || inUnit(me, o)) ? o : otherUnitMin(o);") },
  A2: { want: ['s1'], e: rep('api/index.js', "const vis0 = unitScope(me) ? rows.filter(function (o) { return o.mode !== 'in' || inUnit(me, o); }) : rows;", 'const vis0 = rows;') },
  A3: { want: ['i1'], e: rep('ai/tools2.js', "  if (me.role === 'boss' && data.unitScope(me) && !data.ledgerUnit(me)) return { text: '无权限或不存在。', table: [], refused: true };\n  //   2026-10-10 隔离必修 F3", '  //   2026-10-10 隔离必修 F3') },
  A4: { want: ['i2'], e: rep('ai/assistant.js', "    if (me.role === 'boss' && data.unitScope(me) && !data.ledgerUnit(me)) return { text: '无权限或不存在。', table: [], refused: true };   // 审核裁1：两单位领导查本单位寄存货入库吨数放行（取数已换成本单位账）\n    // 问235-③", '    // 问235-③') }
};
function mutate(k) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd468-'));
  ['api', 'ai'].forEach(d => { fs.mkdirSync(path.join(tmp, d)); fs.readdirSync(path.join(CF, d)).filter(f => /\.(js|json)$/.test(f)).forEach(f => fs.copyFileSync(path.join(CF, d, f), path.join(tmp, d, f))); });
  const e = MUTS[k].e, fp = path.join(tmp, e.f), src = fs.readFileSync(fp, 'utf8');
  const found = src.indexOf(e.a) >= 0 ? 1 : 0;
  if (found) fs.writeFileSync(fp, src.replace(e.a, e.b));
  const r = found ? cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D468_CHILD: '1', D468_CF: tmp }), encoding: 'utf8', maxBuffer: 1 << 26 }) : { stdout: '' };
  fs.rmSync(tmp, { recursive: true, force: true });
  const out = r.stdout || '';
  return { found, red: MUTS[k].want.filter(id => out.indexOf('RESULT ' + id + '=0') >= 0), tail: (out + (r.stderr || '')).trim().split('\n').slice(-2).join(' | ') };
}

(async () => {
  console.log('\n【d468】分公司领导拿到的入库单只剩实物，AI 入库批次、到货拒');
  try { await main(); } catch (e) { console.error(e); bad++; }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：改坏后目标项必须报红 ══');
  Object.keys(MUTS).forEach(k => {
    const x = mutate(k);
    ok('m' + k, x.found && x.red.length === MUTS[k].want.length, k + (x.found ? '' : '（没找到要改的行）') + ' 报红 ' + x.red.length + '/' + MUTS[k].want.length + '（' + MUTS[k].want.join('、') + '）' + (x.red.length === MUTS[k].want.length ? '' : ' 子进程末行：' + x.tail));
  });
  console.log(bad ? `\n❌ d468 有 ${bad} 处不对` : '\n✅ d468 全部通过');
  process.exit(bad ? 1 : 0);
})();
