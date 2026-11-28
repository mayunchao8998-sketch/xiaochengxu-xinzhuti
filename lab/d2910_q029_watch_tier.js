// -*- coding: utf-8 -*-
// d2910 · 2026-10-19 问029-4／029-5 压库关注档：服务端规则＋三件事＋半屏数据
//   关注档＝入库层库龄 21～30 天（含两端；超 30 天另归「已超 30 天」），且按近 14 天出货速度（吨/周＝14 天出库÷2）推算该规格在库够卖 ≥4 周（含 4.0）；近 14 天没出货的规格不关注
//   压库处置三格＝已超 30 天（批）／关注（批）／合计（吨），合计＝已超 30 天吨＋关注吨；右上「关注 N 批」只在有关注批时带
//   手算（截止日 2026-10-09）：
//     A 9-09 入 15 吨（库龄 30）、10-05 出 3 吨 → 剩 12 吨，周速 1.5，够卖 8.0 周 → 关注 12.000
//     F 9-18 入 12 吨（库龄 21）、10-05 出 4 吨 → 剩 8 吨，周速 2，够卖 4.0 周（恰好 4）→ 关注 8.000
//     G 9-18 入 11.999 吨、出 4 吨 → 剩 7.999 吨，够卖 3.9995 周 <4 → 不关注
//     J 9-18 入 6 吨（库龄 21）、9-25 入 6 吨（库龄 14）、10-05 出 2 吨 → FIFO 老层剩 4 吨、新层 6 吨，规格剩 10 吨，周速 1，够卖 10.0 周 → 只关注老层 4.000
//     H 9-08 入 10 吨（库龄 31）、出 1 吨 → 已超 30 天 9.000 吨 1 批，不算关注
//     I 9-19 入 10 吨（库龄 20）、出 1 吨 → 不到 21 天，不关注
//     D 9-12 入 5 吨（库龄 27）、没有出库 → 速度 0，不关注
//   关注共 3 批（A、F、J 老层）24.000 吨；已超 30 天 1 批 9.000 吨；合计 33.000 吨
//   反证：逐条撤修再跑自己，必须全红（退出码非 0 且不是 3）。
// 用法：node lab/d2910_q029_watch_tier.js
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const MUT = process.env.D2910_MUT ? JSON.parse(process.env.D2910_MUT) : null;
const ROOT = path.join(__dirname, '..');
const realRead = fs.readFileSync;
const rd = f => {
  let t = realRead.call(fs, path.join(ROOT, f), 'utf8');
  if (MUT && MUT.file === f) { if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到：' + f); process.exit(3); } t = t.split(MUT.from).join(MUT.to); }
  return t;
};
if (MUT && MUT.file === 'cloudfunctions/api/weeklyreport.js') {
  fs.readFileSync = function (f, ...a) { const s = realRead.call(fs, f, ...a); return (typeof s === 'string' && path.relative(ROOT, String(f)) === MUT.file) ? rd(MUT.file) : s; };
}
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('不通过：' + m); } };
const W = require(path.join(ROOT, 'cloudfunctions/api/weeklyreport'));
const src = rows => ({ rows, complete: true, stable: true });
const SP = { A: 'Φ16×9000', F: 'Φ25×9000', G: 'Φ12×9000', J: 'Φ14×9000', H: 'Φ18×9000', I: 'Φ20×9000', D: 'Φ22×9000' };
const inn = (code, date, sp, w, p) => ({ code, _id: 'id' + code, mode: 'in', date, items: [{ spec: sp, weight: w, costPrice: p, costAmount: Math.round(w * p), settled: true }] });
const out = (code, date, sp, w, price) => ({ code, _id: 'id' + code, mode: 'out', wxStatus: 'done', date, items: [{ spec: sp, weight: w, saleAmount: w * price, salePrice: price, settled: true }] });
const orders = [
  inn('IA', '2026-09-09', SP.A, 15, 3000), out('OA', '2026-10-05', SP.A, 3, 4000),
  inn('IF', '2026-09-18', SP.F, 12, 3000), out('OF', '2026-10-05', SP.F, 4, 4000),
  inn('IG', '2026-09-18', SP.G, 11.999, 3000), out('OG', '2026-10-05', SP.G, 4, 4000),
  inn('IJ1', '2026-09-18', SP.J, 6, 3000), inn('IJ2', '2026-09-25', SP.J, 6, 3000), out('OJ', '2026-10-05', SP.J, 2, 4000),
  inn('IH', '2026-09-08', SP.H, 10, 3000), out('OH', '2026-10-05', SP.H, 1, 4000),
  inn('II', '2026-09-19', SP.I, 10, 3000), out('OI', '2026-10-05', SP.I, 1, 4000),
  inn('ID', '2026-09-12', SP.D, 5, 3000)];
const base = { today: '2026-10-09', asOfMs: Date.parse('2026-10-09T02:00:00Z'), period: { kind: 'custom', start: '2026-10-01', end: '2026-10-09' }, comparePeriod: ['2026-09-20', '2026-09-30'] };
const build = os => W.build(Object.assign({}, base, { sources: { orders: src(os), prices: src([]), users: src([]), plans: src([]), millstock: src([{ _id: 'CONFIG', fundLimit: 4800000 }]) } }));
const r = build(orders);
ok(r.ready === true, '0 周报能算出');
const I = r.inventory || {}, Wt = I.watch || {};
const rows = Wt.rows || [];
ok(Wt.minDays === 21 && Wt.minWeeks === 4, '1 规则写在数据里：库龄 ≥21 天、够卖 ≥4 周');
ok(rows.length === 3 && Wt.batches === 3 && Wt.quantityMilli === 24000, '2 关注 3 批、24.000 吨（手算）');
ok(rows.map(x => x.specKey).join('|') === [SP.A, SP.F, SP.J].join('|'), '2b 顺序：库龄大者在前，同龄吨数大者在前（A 30 天、F 8 吨、J 4 吨）');
ok(rows.map(x => x.ageDays).join('|') === '30|21|21', '2c 库龄 30、21、21 天（两端含）');
ok(rows.map(x => x.weeks).join('|') === '8|4|10', '2d 够卖周数 8.0、4.0（恰好 4 算）、10.0');
ok(rows.map(x => x.quantityMilli).join('|') === '12000|8000|4000', '2e 在库毫吨 12.000／8.000／4.000（J 只算老层）');
ok(rows.map(x => x.batch).join('|') === 'idIA|idIF|idIJ1'.replace(/id/g, '') || rows.map(x => x.batch).join('|') === 'IA|IF|IJ1', '2f 批号取入库单编号');
ok(!rows.some(x => x.specKey === SP.G), '3 G：够卖 3.9995 周不关注');
ok(!rows.some(x => x.specKey === SP.H) && !rows.some(x => x.specKey === SP.I) && !rows.some(x => x.specKey === SP.D), '3b H 库龄 31（已超）、I 库龄 20、D 没出货，都不关注');
ok(I.aged30Batches === 1 && I.aged30Milli === 9000, '4 已超 30 天：1 批 9.000 吨（H）');
ok(I.watchBatches === 3 && I.watchMilli === 24000, '5 标量 watchBatches／watchMilli 随 inventory 下发（单位投影、封存校验认）');
const srv = rd('cloudfunctions/api/weeklyreport.js');
ok(/'aged30Batches', 'watchBatches', 'watchMilli', 'grossFen'/.test(srv) && /'aged30UnpricedMilli', 'aged30Batches', 'watchBatches', 'watchMilli', 'unpricedMilli'/.test(srv), '5b 封存校验与单位投影认新字段');
// 前端
const js = rd('miniprogram/pages/report/index.js'), wxml = rd('miniprogram/pages/report/index.wxml');
const c = { require: m => /weeklysay/.test(m) ? require('../miniprogram/pages/report/weeklysay.js') : /hitrate/.test(m) ? require('../miniprogram/pages/report/hitrate.js') : (/reportjump/.test(m) ? { canJump: () => false } : { specShort: s => s }), Page(o) { c.page = o; } };
vm.runInNewContext(js + '\nthis.todoOf = todoOf;', c, { filename: 'report.js' });
const td = c.todoOf(Object.assign({}, r, { lossOrders: null })), aged = td.filter(x => x.id === 'aged')[0];
ok(aged && aged.tag === '关注 3 批', '6 右上带「关注 3 批」');
ok(aged && aged.cells.map(x => x.k).join('|') === '已超 30 天（批）|关注（批）|合计（吨）', '6b 三格标签：已超 30 天（批）｜关注（批）｜合计（吨）');
ok(aged && aged.cells.map(x => x.v).join('|') === '1|3|33.000', '6c 三格数：1｜3｜33.000（合计＝已超 9.000＋关注 24.000）');
const noW = JSON.parse(JSON.stringify(r)); delete noW.inventory.watch; delete noW.inventory.watchBatches; delete noW.inventory.watchMilli;
const tdo = c.todoOf(Object.assign({}, noW, { lossOrders: null })).filter(x => x.id === 'aged')[0];
ok(tdo && tdo.tag === '' && tdo.cells[2].v === '9.000', '6d 旧封存没有关注字段：不编关注批，三格退回原样');
const only = JSON.parse(JSON.stringify(r)); only.inventory.aged30Milli = 0; only.inventory.aged30Batches = 0;
const tdw = c.todoOf(Object.assign({}, only, { lossOrders: null })).filter(x => x.id === 'aged')[0];
ok(tdw && tdw.cells.map(x => x.v).join('|') === '0|3|24.000', '6e 没有已超 30 天、只有关注时三件事仍出，合计 24.000');
// 半屏：pressOpen 的数据
const st = { _r: r, setData(o) { this.d = o; }, agedOpen() { this.fell = true; } };
c.page.pressOpen.call(st);
const P = st.d && st.d.sd && st.d.sd.press;
ok(st.d && st.d.sheet === true && st.d.sheetTitle === '压库处置' && P, '7 点压库处置打开「压库处置」半屏');
ok(P && P.cnt === 3 && P.tons === '24.000' && P.agedBatches === '1' && P.agedTons === '9.000', '7b 关注 3 批 24.000 吨；已超 30 天 1 批 9.000 吨');
ok(P && P.rows.map(x => x.age + '/' + x.weeks + '/' + x.tons).join(' ') === '30/8.0/12.000 21/4.0/8.000 21/10.0/4.000', '7c 每批：库龄／够卖周／在库吨（周保留 1 位小数，吨 3 位）');
ok(P && P.rows.every(x => x.batch && x.name), '7d 每批带规格与批号');
const st2 = { _r: noW, setData(o) { this.d = o; }, agedOpen() { this.fell = true; } };
c.page.pressOpen.call(st2);
ok(st2.fell === true && !st2.d, '7e 没有关注数据（旧封存）退回按规格库龄半屏');
// 模板
ok(/wx:elif="\{\{sd\.press\}\}"/.test(wxml) && /库龄（天）/.test(wxml) && /够卖（周）/.test(wxml) && /在库（吨）/.test(wxml) && /已超 30 天（批）/.test(wxml), '8 半屏模板：库龄（天）／够卖（周）／在库（吨）／已超 30 天（批），标签在上、单位进括号');
ok(/bindtap="pressAsk">问 AI</.test(wxml) && /bindtap="pressPlan">去提计划</.test(wxml), '8b 底部两枚胶囊：问 AI、去提计划');
ok(/todoTap[\s\S]{0,200}id === 'aged'\) this\.pressOpen\(\)/.test(js), '8c 点三件事「压库处置」走 pressOpen');
ok(!/[·]/.test((wxml.match(/<view class="pw"[\s\S]*?<\/view>\s*<\/view>\s*<view class="card list" wx:elif="\{\{sd\.cust\}\}">/) || [''])[0]), '8d 半屏不用「·」串数字');

const MUTS = [
  ['1 关注不要库龄下限', 'cloudfunctions/api/weeklyreport.js', 'age >= WATCH_MIN_DAYS && age <= AGE_DAYS', 'age >= 0 && age <= AGE_DAYS'],
  ['2 库龄下限 21 改 22', 'cloudfunctions/api/weeklyreport.js', 'const WATCH_MIN_DAYS = 21', 'const WATCH_MIN_DAYS = 22'],
  ['3 把已超 30 天也算关注', 'cloudfunctions/api/weeklyreport.js', 'age >= WATCH_MIN_DAYS && age <= AGE_DAYS', 'age >= WATCH_MIN_DAYS'],
  ['4 上限 30 天改成不含 30', 'cloudfunctions/api/weeklyreport.js', 'age >= WATCH_MIN_DAYS && age <= AGE_DAYS', 'age >= WATCH_MIN_DAYS && age < AGE_DAYS'],
  ['5 够卖周数门槛 4 改 3', 'cloudfunctions/api/weeklyreport.js', 'WATCH_MIN_WEEKS = 4', 'WATCH_MIN_WEEKS = 3'],
  ['6 恰好 4 周不算', 'cloudfunctions/api/weeklyreport.js', '!(weeks >= WATCH_MIN_WEEKS)', '!(weeks > WATCH_MIN_WEEKS)'],
  ['7 周速按 14 天÷1', 'cloudfunctions/api/weeklyreport.js', 'perWeek = out / 2', 'perWeek = out / 1'],
  ['8 没出货也算够卖', 'cloudfunctions/api/weeklyreport.js', 'if (!(perWeek > 0)) return;', 'if (false) return;'],
  ['9 整规格库龄层全算（J 新层也进）', 'cloudfunctions/api/weeklyreport.js', 'tonMilli = sum(tonMilli, l.leftMilli);', 'tonMilli = sum(tonMilli, sp.layers.reduce((t, z) => t + z.leftMilli, 0));'],
  ['10 排序倒过来', 'cloudfunctions/api/weeklyreport.js', 'y.ageDays - x.ageDays', 'x.ageDays - y.ageDays'],
  ['11 撤封存校验白名单', 'cloudfunctions/api/weeklyreport.js', "'aged30Batches', 'watchBatches', 'watchMilli', 'grossFen'", "'aged30Batches', 'grossFen'"],
  ['12 合计只算已超', 'miniprogram/pages/report/index.js', "tonsOf((num(I.aged30Milli) ? I.aged30Milli : 0) + wM)", "tonsOf(num(I.aged30Milli) ? I.aged30Milli : 0)"],
  ['13 关注格取已超批数', 'miniprogram/pages/report/index.js', "{ k: '关注（批）', v: String(wB) }, { k: '合计（吨）'", "{ k: '关注（批）', v: String(num(I.aged30Batches) ? I.aged30Batches : 0) }, { k: '合计（吨）'"],
  ['14 点压库处置仍走旧半屏', 'miniprogram/pages/report/index.js', "else if (id === 'aged') this.pressOpen();", "else if (id === 'aged') this.agedOpen();"],
  ['15 周数不留一位小数', 'miniprogram/pages/report/index.js', "(Math.round(x.weeks * 10) / 10).toFixed(1)", "String(x.weeks)"],
  ['16 去提计划胶囊撤掉', 'miniprogram/pages/report/index.wxml', 'bindtap="pressPlan">去提计划<', 'bindtap="pressPlan">计划<'],
  ['17 标签单位挪出括号', 'miniprogram/pages/report/index.wxml', '<text class="cl">库龄（天）</text>', '<text class="cl">库龄 天</text>']
];
if (!MUT) {
  console.log('d2910：通过 ' + (n - bad) + '、失败 ' + bad);
  if (bad) process.exit(1);
  let red = 0;
  for (const [nm, file, from, to] of MUTS) {
    const q = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2910_MUT: JSON.stringify({ file, from, to }) }), encoding: 'utf8' });
    const hit = q.status !== 0 && q.status !== 3; if (hit) red++; else console.log('  反证没红：' + nm + '（退出码 ' + q.status + '）');
  }
  console.log('d2910 反证 ' + red + '/' + MUTS.length);
  if (red !== MUTS.length) process.exit(1);
} else { if (bad) process.exit(1); }
