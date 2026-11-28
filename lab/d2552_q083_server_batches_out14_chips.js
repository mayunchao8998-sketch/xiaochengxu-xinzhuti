// d2552 · 2026-10-18 问083／问029-1 第二次退回：服务端口径与三件事、标签跳转
//   ① 「关注 N 批」＝FIFO 在库批次（入库层）里入库已超 30 天且仍有剩余的层数，与在库货值、库龄同一份层，周报接口下发 inventory.aged30Batches
//   ② 「近 14 天出库」＝截止日（不晚于今天）往前 14 天，已入账出库单逐规格吨数（毫吨整数）；待核整行不算、未来单不算；下发 out14，最大规格取吨数最大
//   ③ 出库单／批次标签：详情页 ?id= 只认单据 _id，服务端随明细下发 outId／inId；有 _id 才带 ›、才可点
//   ④ 「已超 30 天（规格）」一行显示不折行，标签文字不改
//   反证：逐条撤修再跑自己，必须全红（退出码非 0 且不是 3）。
// 用法：node lab/d2552_q083_server_batches_out14_chips.js
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const MUT = process.env.D2552_MUT ? JSON.parse(process.env.D2552_MUT) : null;
const ROOT = path.join(__dirname, '..');
const realRead = fs.readFileSync;
const rd = f => {
  let t = realRead.call(fs, path.join(ROOT, f), 'utf8');
  if (MUT && MUT.file === f) { if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到：' + f); process.exit(3); } t = t.split(MUT.from).join(MUT.to); }
  return t;
};
// 服务端改动只在本进程里生效：拦截 require 读到的 weeklyreport.js
if (MUT && MUT.file === 'cloudfunctions/api/weeklyreport.js') {
  fs.readFileSync = function (f, ...a) { const s = realRead.call(fs, f, ...a); return (typeof s === 'string' && path.relative(ROOT, String(f)) === MUT.file) ? rd(MUT.file) : s; };
}
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('不通过：' + m); } };
const W = require(path.join(ROOT, 'cloudfunctions/api/weeklyreport'));
const src = rows => ({ rows, complete: true, stable: true });
const A = 'Φ16×9000', B = 'Φ25×9000', C = 'Φ12×9000';
const inn = (code, date, sp, w, p) => ({ code, _id: 'id' + code, mode: 'in', date, items: [{ spec: sp, weight: w, costPrice: p, costAmount: w * p, settled: true }] });
const out = (code, date, sp, w, price) => ({ code, _id: 'id' + code, mode: 'out', wxStatus: 'done', date, items: [{ spec: sp, weight: w, saleAmount: w * price, salePrice: price, settled: true }] });
// 手算：A 先入 4 吨(8-01，被 9-20 的出库吃光，不算在库批次)，再入 12 吨(9-01)、3 吨(9-08，距 10-09 满 31 天)（两层都已超 30 天）、5 吨(10-01 未超)；C 入 3 吨(9-27 未超)；B 入 8 吨(9-05 已超)；
//   出：A 4 吨(9-20，14 天窗外)、B 2 吨(9-28)、A 3 吨(10-02)、C 7 吨只有 3 吨在库、缺 4 吨(问820：只缺的 4 吨待核，配上的 3 吨照计)、B 4 吨(10-08)；10-20 的 A 1 吨是未来单（截止日 10-09 后）
//   FIFO：A 的 8-01 层被 9-20 出 4 吨吃光（剩 0，不算批）、9-01 层被 10-02 出 3 吨剩 9 吨、9-08 层 3 吨未动，B 的 9-05 层剩 8−2−4＝2 吨 → 已超 30 天 3 个批次、2 个规格、合计 14.000 吨；A 本周成本 3000 比上周 2900 高，成本因素非零
//   近 14 天（9-26～10-09）：B 6.000、A 3.000、C 配上的 3.000 → 合计 12.000 吨、3 个规格、最大规格 B；C 缺的 4 吨待核不算、窗外 A 不算（问820；原整行待核时 9.000 吨、2 个规格）
const orders = [inn('I0', '2026-08-01', A, 4, 2900), inn('I4', '2026-09-08', A, 3, 3000), inn('C0', '2026-09-27', C, 3, 3000), inn('I1', '2026-09-01', A, 12, 3000), inn('I2', '2026-09-05', B, 8, 3100), inn('I3', '2026-10-01', A, 5, 3000),
  out('O3', '2026-09-20', A, 4, 4000), out('O2', '2026-09-28', B, 2, 4100), out('O1', '2026-10-02', A, 3, 4000), out('O5', '2026-10-06', C, 7, 4000), out('O6', '2026-10-08', B, 4, 4100), out('O4', '2026-10-20', A, 1, 4000)];
const r = W.build({ today: '2026-10-09', asOfMs: Date.parse('2026-10-09T02:00:00Z'), period: { kind: 'custom', start: '2026-10-01', end: '2026-10-09' }, comparePeriod: ['2026-09-20', '2026-09-30'],
  sources: { orders: src(orders), prices: src([]), users: src([]), plans: src([]), millstock: src([{ _id: 'CONFIG', fundLimit: 4800000 }]) } });
ok(r.ready === true, '0 周报能算出');
const I = r.inventory || {}, O = r.out14 || {};
ok(I.aged30Batches === 3 && I.aged30Specs.length === 2 && I.aged30Milli === 14000, '1 已超 30 天：3 批（吃光的层不算）、2 个规格、14.000 吨（手算）');
ok(Array.isArray(I.aged30Specs) && I.aged30Specs.every(x => x.batches === (x.specKey === A ? 2 : 1)), '1b A 规格 2 批、B 规格 1 批');
ok(O.days === 14 && O.range && O.range[0] === '2026-09-26' && O.range[1] === '2026-10-09', '2 近 14 天窗口 9-26～10-09');
ok(O.quantityMilli === 12000 && O.specs === 3, '2b 合计 12.000 吨、3 个规格（C 只计配上的 3 吨，缺的 4 吨待核、窗外 A、未来单都不算；原 9.000／2）');
ok(O.top && O.top.specKey === B && O.top.quantityMilli === 6000, '2c 最大规格 B、6.000 吨');
const det = [].concat.apply([], r.specs.map(s => s.details));
ok(det.length === 3 && det.every(d => typeof d.outId === 'string' && typeof d.inId === 'string') && det.some(d => d.outId === 'idO6' && d.inId === 'idI2') && det.some(d => d.outId === 'idO1' && d.inId === 'idI1'), '3 明细带 outId／inId（单据 _id）');
// 前端：三件事与标签
const js = rd('miniprogram/pages/report/index.js'), wxml = rd('miniprogram/pages/report/index.wxml'), wxss = rd('miniprogram/pages/report/index.wxss');
const c = { require: m => /weeklysay/.test(m) ? require('../miniprogram/pages/report/weeklysay.js') : (/reportjump/.test(m) ? { canJump: () => false } : { specShort: s => s }), Page() {} };
vm.runInNewContext(js + '\nthis.todoOf = todoOf; this.fxSheet = fxSheet;', c, { filename: 'report.js' });
const td = c.todoOf(Object.assign({}, r, { lossOrders: null })), aged = td.filter(x => x.id === 'aged')[0], plan = td.filter(x => x.id === 'plan')[0];
// 问029-4（10-19 改）：三格＝已超 30 天（批）／关注（批）／合计（吨），关注＝库龄 21～30 天且够卖 ≥4 周（本例无这样的层，关注 0、不带标签）；已超 30 天批数仍是 3
ok(aged && aged.tag === '' && aged.cells.map(x => x.k).join('|') === '已超 30 天（批）|关注（批）|合计（吨）' && aged.cells.map(x => x.v).join('|') === '3|0|14.000', '4 压库处置：已超 30 天 3 批、关注 0 批、合计 14.000 吨')
ok(plan && plan.cells[1].k === '近 14 天出库（吨）' && plan.cells[1].v === '12.000' && plan.cells[2].v === B, '5 补货：近 14 天出库 12.000、最大规格 B（原 9.000）');
const fx = c.fxSheet(r, 'cost', -145435, ['上周', '本周']);
const chips = fx ? [].concat.apply([], fx.items.map(i => i.outs.concat(i.ins))) : [];
ok(chips.length >= 2 && chips.every(x => x.t && /^id/.test(x.id)), '6 出库单／批次标签带 _id');
const stripId = a => (a || []).map(s => Object.assign({}, s, { details: (s.details || []).map(d => Object.assign({}, d, { outId: undefined, inId: undefined })) }));   // 前端现取 comparisonCurrentSpecs || specs 的明细，两处都去掉 _id（问1081-13 夹具修）
const fxOld = c.fxSheet(Object.assign({}, r, { specs: stripId(r.specs), comparisonCurrentSpecs: r.comparisonCurrentSpecs ? stripId(r.comparisonCurrentSpecs) : r.comparisonCurrentSpecs }), 'cost', -145435, ['上周', '本周']);
ok(fxOld && [].concat.apply([], fxOld.items.map(i => i.outs.concat(i.ins))).every(x => x.id === ''), '6b 旧封存没有 _id：标签只显示、id 为空');
// 模板与样式
ok(/class="dtk"[^>]*data-act="\{\{item\.act\}\}" data-id="\{\{item\.id\}\}" bindtap="dtLink"/.test(wxml) && /act === 'ref'\) this\.fxRef\(e\)/.test(js) && /if \(id\)/.test(js.slice(js.indexOf('fxRef(e)'), js.indexOf('fxRef(e)') + 120)), '7 半屏单据标签经 dtLink 走 ref，无 id 不跳');
ok(/fxRef\(e\)[^\n]*'\/pages\/detail\/index\?id=' \+ id \+ '&from=report'/.test(js), '7b 跳转走详情页 ?id=');
ok(/"pages\/detail"[\s\S]{0,40}"index"/.test(rd('miniprogram/app.json')), '7c 详情页路由存在');
ok(/\.fxc::before\{[^}]*top:-16rpx;bottom:-16rpx;/.test(wxss), '7d 标签热区向外扩到 ≥88rpx');
ok(/\.tdr \.fk\{[^}]*white-space:nowrap/.test(wxss) && /\.tdr \.fc\{[^}]*flex:1 1 auto/.test(wxss), '8 三件事标签一行不折行、列宽随内容');
ok(/class="cgt tdg" wx:if="\{\{item\.tag\}\}"/.test(wxml), '8b 压库处置右上带「关注 N 批」（有关注批才带）');
// 服务端：封存校验与单位投影认得新字段
const srv = rd('cloudfunctions/api/weeklyreport.js');
ok(/'aged30Batches', 'watchBatches', 'watchMilli', 'grossFen'/.test(srv) && /'aged30UnpricedMilli', 'aged30Batches', 'watchBatches', 'watchMilli', 'unpricedMilli'/.test(srv), '9 封存校验与单位投影认 aged30Batches');

const MUTS = [
  ['1 撤批数累加', 'cloudfunctions/api/weeklyreport.js', 'nb += 1;', 'nb += 0;'],
  ['2 批数每规格只记一批', 'cloudfunctions/api/weeklyreport.js', 'if (l.leftMilli > 0) nb += 1;', 'nb = 1;'],
  ['3 近 14 天把待核算进去', 'cloudfunctions/api/weeklyreport.js', 'Math.abs(Number(x.okMilli) || 0)', 'Math.abs(Number(x.milli) || 0)'],
  ['4 窗口放大', 'cloudfunctions/api/weeklyreport.js', 'addDays(cut, -(OUT14_DAYS - 1))', 'addDays(cut, -(OUT14_DAYS + 5))'],
  ['5 撤 outId', 'cloudfunctions/api/weeklyreport.js', "outId: typeof x.src._id === 'string' ? x.src._id : undefined, ", ''],
  ['6 最大规格取最小', 'cloudfunctions/api/weeklyreport.js', 'top: rows[0] || null', 'top: rows[rows.length - 1] || null'],
  ['7 补货退回本期出库', 'miniprogram/pages/report/index.js', "o14 ? { k: '近 '", "false ? { k: '近 '"],
  ['8 压库去掉关注批', 'miniprogram/pages/report/index.js', "{ k: '关注（批）', v: String(wB) }", "{ k: '货值（万元）', v: wanOf(I.aged30ValueFen, 3) }"],
  ['9 标签永远不可点', 'miniprogram/pages/report/index.wxml', 'data-id="{{item.id}}" bindtap="dtLink"', 'data-id="{{item.id}}" bindtap=""'],
  ['10 跳转改走错路由', 'miniprogram/pages/report/index.js', "'/pages/detail/index?id=' + id + '&from=report', { what: '单据详情'", "'/pages/detail/index?code=' + id + '&from=report', { what: '单据详情'"],
  ['11 标签文字被改短', 'miniprogram/pages/report/index.js', "k: '已超 30 天（批）'", "k: '超 30 天（批）'"],
  ['12 撤不折行', 'miniprogram/pages/report/index.wxss', '.tdr .fk{font-size:var(--fs-1);white-space:nowrap;}', '.tdr .fk{font-size:var(--fs-1);}'],
  ['13 撤热区外扩', 'miniprogram/pages/report/index.wxss', 'top:-16rpx;bottom:-16rpx;', 'top:0;bottom:0;'],
  ['14 单位投影不认批数', 'cloudfunctions/api/weeklyreport.js', "'aged30UnpricedMilli', 'aged30Batches', 'watchBatches', 'watchMilli', 'unpricedMilli'", "'aged30UnpricedMilli', 'unpricedMilli'"]
];
if (!MUT) {
  console.log('d2552：通过 ' + (n - bad) + '、失败 ' + bad);
  if (bad) process.exit(1);
  let red = 0;
  for (const [nm, file, from, to] of MUTS) {
    const q = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2552_MUT: JSON.stringify({ file, from, to }) }), encoding: 'utf8' });
    const hit = q.status !== 0 && q.status !== 3; if (hit) red++; else console.log('  反证没红：' + nm + '（退出码 ' + q.status + '）');
  }
  console.log('d2552 反证 ' + red + '/' + MUTS.length);
  if (red !== MUTS.length) process.exit(1);
} else { if (bad) process.exit(1); }
