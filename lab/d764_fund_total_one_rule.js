// 演练 d764 · R6 F1/F2 额度总数、剩余四处同一规则（2026-10-04，审核按缺陷修）
// 规则（同额度页）：没分类的负数＝待核，分类前不算进总数、不参与分摊。录入口 FUND_HOLD_MSG / classifyFund 已挡新的待核行。
// 四处：看板（stock/index.js 调 allocFundBatches，页面冻结不动）、云函数 getConfig（fundSum，记一笔 / 删一笔同函数）、
//       周报（weeklyreport fundLimitFen）、额度页（allocFundEvents / fundLedger）；另 AI fundLimitOf 同。全部落到 fundbatch.fundTotal。
// ① 一笔待核负数：总数、剩余四处相同（改前三处把负数减进去，额度页不减）。
// ② 已分类的冲回、退款：四处仍相同。
// ③ 生产形状（3 笔正数打款合计 7,950,000）：改前（bb30a1c）改后逐项相同。
// 退出码：任一项不对 → 1。
'use strict';
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const ROOT = path.join(__dirname, '..');
const BASE_SHA = 'bb30a1c';   // R6 F1/F2 改前
const { functions } = require('./r2scan.js');
let n = 0, bad = 0;
function ok(cond, msg) { n++; if (!cond) bad++; console.log((cond ? '  ✅ ' : '  ❌ ') + msg); }
const J = v => JSON.stringify(v);
const same = vals => { const v = Object.values(vals); return v.every(x => typeof x === 'number' && Math.abs(x - v[0]) < 0.001); };
const show = vals => Object.keys(vals).map(k => k + '=' + vals[k]).join('　');

// 从云函数源码摘函数（整个 index.js / data.js 要 wx-server-sdk，不加载）
function pickFn(root, rel, name, params, args) {
  const src = fs.readFileSync(path.join(root, 'cloudfunctions', rel), 'utf8');
  const f = functions(src).filter(x => x.name === name)[0];
  if (!f) throw Error(rel + ' 里找不到 ' + name);
  return new Function(...params, src.slice(f.start, f.end + 1) + '\nreturn ' + name + ';')(...args);
}
function load(root) {
  const C = p => path.join(root, 'cloudfunctions', p);
  const FB = require(C('api/fundbatch.js'));
  const aiReq = m => require(path.join(C('ai'), path.basename(m)));
  return {
    FB, PRICE: require(C('api/price.js')), WR: require(C('api/weeklyreport.js')),
    fundSum: pickFn(root, 'api/index.js', 'fundSum', ['FBATCH'], [FB]),
    fundLimitOf: pickFn(root, 'ai/data.js', 'fundLimitOf', ['require'], [aiReq])
  };
}
const NOW = load(ROOT);
const PRAW = [{ date: '2026-09-01', spread: 103, createTime: '2026-09-01T01:00:00Z', items: [{ diameter: 20, category: '螺纹钢', mill: 3600 }] }];
const S20 = '螺纹钢Φ20×12000';
const TODAY = '2026-10-04';
const ORD = [
  { _id: 'i1', code: 'IN-1', mode: 'in', date: '2026-09-03', party: 'FAKE_甲厂', items: [{ spec: S20, weight: 10, settled: true, costPrice: 3500, costAmount: 35000 }] },
  { _id: 'i2', code: 'IN-2', mode: 'in', date: '2026-09-14', party: 'FAKE_甲厂', items: [{ spec: S20, weight: 8, settled: true, costPrice: 3550, costAmount: 28400 }] },
  { _id: 'd1', code: 'DIR-1', mode: 'direct', date: '2026-09-20', party: 'FAKE_客一', items: [{ spec: S20, weight: 5, settled: true, costPrice: 3600, costAmount: 18000, salePrice: 3900, saleAmount: 19500 }] },
  { _id: 'o1', code: 'OUT-1', mode: 'out', wxStatus: 'done', date: '2026-09-25', party: 'FAKE_客一', items: [{ spec: S20, weight: 6, salePrice: 3900, saleAmount: 23400 }] }
];

function places(L, batches, orders) {
  const ps = L.PRICE.expandPrices(PRAW);
  const used = L.PRICE.fundUsed(orders, ps);
  const board = L.FB.allocFundBatches(batches, orders, ps);
  const page = L.FB.allocFundEvents(batches, orders, ps);
  const led = L.FB.fundLedger(batches, orders, ps);
  const cfg = L.fundSum(batches);
  const ai = L.fundLimitOf({ fundBatches: batches });
  const wk = L.WR.build({ sources: {
    orders: { complete: true, stable: true, rows: orders }, prices: { complete: true, stable: true, rows: PRAW },
    plans: { complete: true, stable: true, rows: [] }, users: { complete: true, stable: true, rows: [] },
    millstock: { complete: true, stable: true, rows: [{ _id: 'CONFIG', fundBatches: batches, fundLimit: 1 }] } },
    period: { kind: 'custom', start: '2026-09-01', end: TODAY }, today: TODAY, asOfMs: Date.parse(TODAY + 'T12:00:00+08:00') });
  if (!wk.ready) throw Error('周报未就绪 ' + wk.code + ' ' + J(wk.missing));
  return {
    used, board, page, led, cfg, ai, wk,
    total: { '看板 allocFundBatches.total': board.total, '云函数 getConfig fundSum': cfg, '周报 fundLimitFen': wk.inventory.fundLimitFen / 100, '额度页 allocFundEvents.total': page.total, 'AI fundLimitOf': ai },
    remain: { '看板 allocFundBatches.remain': board.remain, '云函数 fundSum − fundUsed（额度页 / 看板可用）': L.PRICE.r2(cfg - used), '周报 fundLimitFen − fundUsedFen': (wk.inventory.fundLimitFen - wk.inventory.fundUsedFen) / 100, '额度页 allocFundEvents.remain': page.remain, '额度流水 fundLedger.balance': led.balance }
  };
}

// ---------- ① 一笔待核负数 ----------
console.log('\n【d764】① 一笔没分类的负数（待核）');
const B1 = [
  { id: 'FAKE_b1', date: '2026-09-01', amount: 100000 },
  { id: 'FAKE_b2', date: '2026-09-10', amount: 30000 },
  { id: 'FAKE_n1', date: '2026-09-12', amount: -5000 }
];
const r1 = places(NOW, B1, ORD);
ok(same(r1.total) && Math.abs(r1.page.total - 130000) < 0.001, '总数四处相同＝130000（待核 −5000 不算）：' + show(r1.total));
ok(same(r1.remain), '剩余四处相同：' + show(r1.remain));
ok(Math.abs(r1.page.pendingAmt + 5000) < 0.001 && r1.page.pending.length === 1 && r1.page.pending[0].why === '冲销未分类', '额度页照列待核 1 笔 −5000（' + (r1.page.pending[0] || {}).why + '）');
ok(r1.board.negative === 0, '看板不再「先扣冲销」（negative=' + r1.board.negative + '）');
ok(r1.led.events.some(e => e.pending && e.before === e.after), '流水里待核那条照列、前后余额相同');

// ---------- ② 已分类的冲回、退款 ----------
console.log('\n② 已分类的冲回、退款');
const B2 = B1.slice(0, 2).concat([
  { id: 'FAKE_r1', date: '2026-09-11', amount: -2000, kind: 'reverse', of: 'FAKE_b2', reason: 'FAKE_录错' },
  { id: 'FAKE_f1', date: '2026-09-28', amount: -3000, kind: 'refund', refNo: 'FAKE_REF1', reason: 'FAKE_退回' }
]);
const r2 = places(NOW, B2, ORD);
ok(same(r2.total) && Math.abs(r2.page.total - 125000) < 0.001, '总数四处相同＝125000（打款 130000 − 冲回 2000 − 退款 3000）：' + show(r2.total));
ok(same(r2.remain), '剩余四处相同：' + show(r2.remain));

// ---------- ③ 生产形状：改前改后逐项相同 ----------
console.log('\n③ 生产形状（3 笔正数打款合计 7,950,000）：改前（' + BASE_SHA + '）与改后逐项相同');
const B3 = [
  { id: 'FAKE_FB-0814', date: '2026-08-14', amount: 4800000, note: 'FAKE_第一批' },
  { id: 'FAKE_FB-0910', date: '2026-09-10', amount: 1300000, note: 'FAKE_第二批' },
  { id: 'FAKE_FB-0926', date: '2026-09-26', amount: 1850000, note: 'FAKE_第三批' }
];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd764-'));
try {
  const tar = path.join(tmp, 'b.tar');
  cp.execFileSync('git', ['archive', '-o', tar, BASE_SHA, 'cloudfunctions/api', 'cloudfunctions/ai'], { cwd: ROOT });
  cp.execFileSync('tar', ['-xf', tar, '-C', tmp]);
  const OLD = load(tmp);
  const big = ORD.concat([{ _id: 'i9', code: 'IN-9', mode: 'in', date: '2026-09-27', party: 'FAKE_甲厂', items: [{ spec: S20, weight: 1500, settled: true, costPrice: 3400, costAmount: 5100000 }] }]);
  const a = places(OLD, B3, big), b = places(NOW, B3, big);
  ok(Math.abs(b.cfg - 7950000) < 0.001, '改后 getConfig 总数 ' + b.cfg);
  [['看板 allocFundBatches（整份输出）', x => x.board], ['额度页 allocFundEvents（整份输出）', x => x.page], ['额度流水 fundLedger（整份输出）', x => x.led],
   ['云函数 fundSum', x => x.cfg], ['AI fundLimitOf', x => x.ai], ['周报 inventory（额度、吨数，不含货值与口径标签；应收 10-16 W 组删了，见下）', x => { const i = x.wk.inventory, v = {}; ['quantityMilli', 'fundUsedFen', 'fundLimitFen', 'fundOccupancyPct'].forEach(f => { v[f] = i[f]; }); return v; }] /* 2026-10-09 锚点过时（不是额度回归）：58cab7bc「周报服务端：在库口径版本独立、在库货值口径」给 inventory 新增/改了 valueLabel、valueBasis、cutoff、unpricedMilli（货值口径标签，bb30a1c 时没有），整对象比对必红；本演练只守额度口径，故只比额度/吨数/应收五个字段。手算：生产形状 3 笔正数打款 7,950,000 元 → fundLimitFen = 795000000（下面「改后 getConfig 总数」已钉 7950000 元） */ /* 10-09 审核：bookValueFen 随 stockRemain 改移动加权（杨总均价 3073→3122，d1092/d600）合法变化，本演练只守额度口径 */, ['四处总数', x => x.total], ['四处剩余', x => x.remain]].forEach(([k, f]) => {
    const A = J(f(a)), B = J(f(b));
    ok(A === B, k + ' 相同' + (A === B ? '（' + A.length + ' 字）' : '　改前=' + A.slice(0, 200) + '　改后=' + B.slice(0, 200)));
  });
  // 2026-10-17 审核：9612951e 周报 W 组「删未结清订单金额」（先款后货，不做应收类），改后 inventory 不再带 receivableFen
  ok(!('receivableFen' in b.wk.inventory), '周报 inventory 不再带应收（W 组删）');
  // 反证：改前在 ① 的数据上确实四处不一（演练不是恒等）
  const o1 = places(OLD, B1, ORD);
  ok(!same(o1.total), '反证：改前 ① 四处总数不一：' + show(o1.total));
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }

// ---------- ④ 调用点 ----------
console.log('\n④ 调用点（静态）');
const src = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
ok(/const r = allocFundBatches\(raw, orders \|\| \[\], prices \|\| \[\]\);/.test(src('miniprogram/pages/stock/index.js')), '看板页面原样调 allocFundBatches（页面冻结不动；函数内部走 allocFundEvents）');
ok(/function allocFundBatches[\s\S]{0,900}const e = allocFundEvents\(batches, orders, prices, book\);/.test(src('miniprogram/utils/fundbatch.js')), 'allocFundBatches＝allocFundEvents 的投影');
ok(/const total = fundTotalOf\(c\);/.test(src('miniprogram/utils/fundbatch.js')), 'allocFundEvents.total 走 fundTotalOf');
ok(/function fundSum\(list\) \{\s*return FBATCH\.fundTotal\(list\);\s*\}/.test(src('cloudfunctions/api/index.js')), '云函数 fundSum 调 fundTotal（getConfig、记一笔、删一笔同用）');
// 10-09 审核：Codex 10-07 收尾把周报改为先 classifyFund 拦待核正数（读不全回 null），仍走 fundTotal；原正则只认旧一行写法
ok(/fundLimitFen = toCents\(FBATCH\.fundTotal\((cfg\[0\]\.fundBatches|raw)\)\)/.test(src('cloudfunctions/api/weeklyreport.js')), '周报 fundLimitFen 调 fundTotal');
// 2026-10-17 审核：fundLimitOf 算法 10-16 挪进 ai/fundbatch.js（b7fd08dc，智能体可用现金同源），ai/data.js 只留一行转调；fundTotal 改在 fundbatch.js 里核
ok(/function fundLimitOf\(cfg\) \{ return require\('\.\/fundbatch\.js'\)\.fundLimitOf\(cfg\); \}/.test(src('cloudfunctions/ai/data.js')) && /if \(b\.length\) return fundTotal\(b\);/.test(src('cloudfunctions/ai/fundbatch.js')), 'AI fundLimitOf 调 fundTotal（ai/data.js 转调 fundbatch.js）');
const md = f => require('crypto').createHash('md5').update(fs.readFileSync(path.join(ROOT, f))).digest('hex');
ok(md('miniprogram/utils/fundbatch.js') === md('cloudfunctions/api/fundbatch.js') && md('miniprogram/utils/fundbatch.js') === md('cloudfunctions/ai/fundbatch.js'), 'fundbatch.js 三份逐字一致（utils / api / ai）');

console.log('\n' + (bad ? '❌' : '✅') + ' d764 额度总数同一规则：' + n + ' 项、通过 ' + (n - bad) + '、不通过 ' + bad);
process.exit(bad ? 1 : 0);
