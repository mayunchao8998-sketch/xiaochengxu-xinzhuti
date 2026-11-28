// d502 · 2026-10-03 代码：开销售结算单（issueSaleBill）没有盖章单时同规格多行按 spreadBySpec 分摊（改动清单 206，审核 205 核后必改①）
// 背景：老单、直发没有盖章出库单，开单页传的是规格合计吨（map[sp].w）；原来每行都取 m.w，同规格两行各贴一份合计，
//       合计吨数、金额翻倍。改后：没有盖章单、也不是库管改定（trustItems）时，按 spreadBySpec(src, {规格: 合计}, 'weight') 分摊。
// 一  直发两行同规格 1.105＋1.105、开单 2.21×3001.01：各行 1.105、合计 2.21 吨＝前端合计、金额 6,632.24＝逐行到分再加
// 二  老单（无 wbRequired、无盖章单）同规格 1＋3、开单 5：1.25／3.75；单行规格 27 不变；wFix 只列 Φ12 两行
// 三  三行同规格 1＋1＋1、开单 1：0.333／0.333／0.334（零头落最后一行），合计 1.000
// 四  不动的路：单行规格开单改吨（6→6.5）照旧；库管改定（wbKeeperFixed）照旧用明细吨；有盖章单照旧按盖章单分摊
// 五  只读查法 q206：本版开出的单一处不报；反证子进程（旧算法）开出的 a、b 两单报出（c 各行原吨＝合计，日志无订正记录，查不出——q206 局限）
// 反证：子进程把 (manEach ? manEach[i] : m.w) 改回 m.w——一、二、三必须红，且 q206 能把这些单全部查出
// 反证 N3（206 尾巴③）：quotedSale 回到合并吨×报价 → a5、b4（saleQuoteTotal）红
// 用法：node lab/d502_samespec_spread.js
require('./clock_after_launch');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const PS = process.env.D502_PATCH ? JSON.parse(process.env.D502_PATCH) : [];
const rd = fs.readFileSync;
fs.readFileSync = function (f) {
  const s = rd.apply(fs, arguments);
  let t = null;
  PS.forEach(function (P) {
    if (new RegExp(P[0]).test(String(f))) { t = t === null ? String(s) : t; if (t.indexOf(P[1]) < 0) throw new Error('改写找不到原文：' + P[1]); t = t.split(P[1]).join(P[2]); }
  });
  return t === null ? s : t;
};
const API_RE = '[\\\\/]cloudfunctions[\\\\/]api[\\\\/]index\\.js$';
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const { load } = require('./load');
require('./lossfix').auto();   // 问055～057：亏损闸算不出即送领导，造数补带成本底货，断言不动
const apiFn = load('cloudfunctions/api/index.js');
const Q = require('./q206_samespec_weight.js');
const r2 = require('../miniprogram/utils/price.js').r2;
['users', 'orders', 'plans', 'prices', 'requests', 'counters'].forEach(function (k) { if (!Array.isArray(S[k])) S[k] = []; });

S.prices = [{ _id: 'pr-lf', date: '2026-09-01', spread: 10, items: [12, 14, 16, 20, 22, 32].map(function (d) { return { diameter: d, category: '螺纹钢', mill: 2800, price: 2790 }; }), createTime: '2026-09-01T00:00:00.000Z' }];   // 问055～057：直发单靠价格表估成本，补一行价表（成本远低于演练售价，盈利不变）
let fail = 0, n = 0;
function ok(id, c, m) { n++; if (c) console.log('✅', id, m); else { fail++; console.log('❌', id, m); } }
S.users.push({ _id: 'u-lab-sales', _openid: 'lab-sales', name: '演练业务', role: 'sales', status: 'active' });
sdk.__setOpenid('lab-sales');
let seq = 0;
function mk(over) {
  seq++;
  const o = Object.assign({
    _id: 'o502-' + seq, code: 'SJTH-202610-5' + String(seq).padStart(2, '0'), saleCode: 'XS-202610-5' + String(seq).padStart(2, '0'),
    mode: 'out', wxStatus: 'done', channel: 'external', payStatus: 'unpaid', voided: false, salesOpenid: 'lab-sales',
    date: '2026-09-02', party: '山西超跃钢铁有限公司', truck: '晋M95868', grade: 'HRB400E',
    items: [], settleStatus: 'none', saleSettleStatus: 'none', logs: []
  }, over || {});
  o.totalWeight = Number((o.items || []).reduce(function (a, x) { return a + Number(x.weight || 0); }, 0).toFixed(3));
  S.orders.push(o);
  return o;
}
function it(spec, w, p) { return { spec: spec, grade: 'HRB400E', weight: w, pieces: 1, quotePrice: p, salePrice: p, saleAmount: r2(w * p) }; }
const find = function (id) { return S.orders.filter(function (x) { return x._id === id; })[0]; };
const R = function (id, rows) { return apiFn.main({ action: 'issueSaleBill', id: id, rows: rows }); };
const ws = function (o) { return o.items.map(function (x) { return x.weight; }).join('／'); };
const lineSum = function (o) { return Number((o.items.reduce(function (a, x) { return a + Math.round(r2(x.weight * x.salePrice) * 100); }, 0) / 100).toFixed(2)); };

(async function () {
  // 一 直发
  const a = mk({ mode: 'direct', items: [it('Φ12×9000', 1.105, 3001.01), it('Φ12×9000', 1.105, 3001.01)] });
  let r = await R(a._id, [{ spec: 'Φ12×9000', weight: 2.21, price: 3001.01 }]);
  let a1 = find(a._id);
  ok('a1', r.ok && ws(a1) === '1.105／1.105', '直发同规格两行按 spreadBySpec 分摊：' + ws(a1) + (r.ok ? '' : '（' + r.msg + '）'));
  ok('a2', r.ok && a1.totalWeight === 2.21 && r.data.totalWeight === 2.21, '合计 ' + a1.totalWeight + ' 吨＝开单页合计 2.21');
  ok('a3', r.ok && a1.totalSale === 6632.24 && a1.totalSale === lineSum(a1), '金额 ' + a1.totalSale + '＝逐行到分再加 6632.24');
  ok('a4', r.ok && (r.data.wFix || []).length === 0, '吨数没变不报订正（' + JSON.stringify(r.data && r.data.wFix) + '）');
  // 清单 206 尾巴（审核 bb3c4d3 核后③）：报价合计也按分摊后的行吨逐行到分
  ok('a5', r.ok && a1.saleQuoteTotal === 6632.24 && a1.saleDiffAmount === 0, '报价合计 saleQuoteTotal ' + a1.saleQuoteTotal + '＝逐行到分 6632.24、价差 ' + a1.saleDiffAmount);

  // 二 老单
  const b = mk({ items: [it('Φ12×9000', 1, 3160), it('Φ14×9000', 27, 3160), it('Φ12×9000', 3, 3160)] });
  r = await R(b._id, [{ spec: 'Φ12×9000', weight: 5, price: 3160 }, { spec: 'Φ14×9000', weight: 27, price: 3160 }]);
  const b1 = find(b._id);
  ok('b1', r.ok && ws(b1) === '1.25／27／3.75', '老单同规格 1＋3 开单 5 → ' + ws(b1) + '；单行规格 27 不变' + (r.ok ? '' : '（' + r.msg + '）'));
  ok('b2', r.ok && b1.totalWeight === 32 && b1.totalSale === lineSum(b1) && b1.totalSale === 101120, '合计 ' + b1.totalWeight + ' 吨、' + b1.totalSale + ' 元（32 吨 × 3160）');
  ok('b4', r.ok && b1.saleQuoteTotal === 101120 && b1.saleDiffAmount === 0, '报价合计 saleQuoteTotal ' + b1.saleQuoteTotal + '＝32 吨 × 3160、价差 ' + b1.saleDiffAmount);
  ok('b3', r.ok && JSON.stringify(r.data.wFix) === JSON.stringify(['Φ12×9000 1.000→1.250', 'Φ12×9000 3.000→3.750']), 'wFix 只列 Φ12 两行：' + JSON.stringify(r.data && r.data.wFix));

  // 三 三行零头
  const c = mk({ items: [it('Φ16×9000', 1, 3200), it('Φ16×9000', 1, 3200), it('Φ16×9000', 1, 3200)] });
  r = await R(c._id, [{ spec: 'Φ16×9000', weight: 1, price: 3200 }]);
  const c1 = find(c._id);
  ok('c1', r.ok && ws(c1) === '0.333／0.333／0.334' && c1.totalWeight === 1, '三行开单 1 吨 → ' + ws(c1) + '，合计 ' + c1.totalWeight);

  // 四 不动的路
  const d = mk({ items: [it('Φ12×9000', 6, 3160)] });
  r = await R(d._id, [{ spec: 'Φ12×9000', weight: 6.5, price: 3160 }]);
  ok('d1', r.ok && ws(find(d._id)) === '6.5' && JSON.stringify(r.data.wFix) === JSON.stringify(['Φ12×9000 6.000→6.500']), '单行规格开单改吨照旧：' + ws(find(d._id)));
  const e = mk({ wbKeeperFixed: true, items: [it('Φ12×9000', 1, 3160), it('Φ12×9000', 3, 3160)] });
  r = await R(e._id, [{ spec: 'Φ12×9000', weight: 9, price: 3160 }]);
  ok('d2', r.ok && ws(find(e._id)) === '1／3', '库管改定（wbKeeperFixed）照旧用明细吨：' + ws(find(e._id)));
  const f = mk({ items: [it('Φ12×9000', 1, 3160), it('Φ12×9000', 3, 3160)],
    warehouseBill: { at: new Date(), by: '张库管', billNo: 'x', files: ['cloud://wb.jpg'], rows: [{ spec: 'Φ12×9000', weight: 4.4 }] } });
  r = await R(f._id, [{ spec: 'Φ12×9000', weight: 9, price: 3160 }]);
  ok('d3', r.ok && ws(find(f._id)) === '1.1／3.3', '有盖章单照旧按盖章单 4.4 分摊：' + ws(find(f._id)));

  // 五 只读查法
  const hits = Q.scan(S.orders);
  if (process.env.D502_CHILD) {
    console.log('Q206=' + JSON.stringify(hits.map(function (h) { return h.code + '|' + h.spec + '|' + h.sumNew + '|' + h.sumOld; })));
  } else {
    ok('q1', hits.length === 0, '本版开出的 6 张单，q206 一处不报（' + JSON.stringify(hits) + '）');
    const synth = [{ code: 'L1', mode: 'direct', saleSettleStatus: 'settled', saleSettleBy: 'bill', items: [{ spec: 'Φ20', weight: 2 }, { spec: 'Φ20', weight: 2 }], logs: [] }];
    ok('q2', Q.scan(synth).length === 1 && Q.scan(synth)[0].note === '日志缺、只能人工核', '没有开单日志的可疑单列为「日志缺、只能人工核」');
  }

  // 反证
  if (!process.env.D502_CHILD) {
    const p = [[API_RE, ': (manEach ? manEach[i] : m.w));', ': m.w);']];
    const o = cp.spawnSync(process.execPath, [__filename], { cwd: __dirname, env: Object.assign({}, process.env, { D502_CHILD: '1', D502_PATCH: JSON.stringify(p) }), encoding: 'utf8', maxBuffer: 64 << 20 });
    const red = ((o.stdout || '').match(/❌ (\S+)/g) || []).map(function (s) { return s.slice(2); });
    const want = ['a1', 'a2', 'a3', 'b1', 'b2', 'c1'];
    ok('N1', o.status !== 0 && want.every(function (k) { return red.indexOf(k) >= 0; }) && ['d1', 'd2', 'd3'].every(function (k) { return red.indexOf(k) < 0; }),
      '反证：改回每行取 m.w → 红 ' + (red.join(',') || ('rc=' + o.status + ' ' + (o.stderr || '').slice(-300))) + '（应红 ' + want.join(',') + '，d1～d3 不红）');
    const m = /Q206=(.*)/.exec(o.stdout || '');
    const qh = m ? JSON.parse(m[1]) : [];
    ok('N2', qh.length === 2 && qh.indexOf('SJTH-202610-501|Φ12×9000|4.42|2.21') >= 0 && qh.indexOf('SJTH-202610-502|Φ12×9000|10|4') >= 0 && qh.indexOf('SJTH-202610-503|Φ16×9000|3|3') < 0,
      '反证：旧算法开出的单 q206 查出 ' + qh.length + ' 处（三行 1＋1＋1 开 1 吨那张各行原本就等于合计、日志无订正，查不出，见 q206 局限）：' + JSON.stringify(qh));
    // 10-10 随 F2 A6（560ef8f8 行金额取整）：quotedSale 的原文由 PRICE.r2(吨×价) 改为 saleLineYuan(吨,价)，反证改写的原文同步
    // 清单 206 尾巴③：报价合计 quotedSale 回到每行取合并吨×报价（行吨仍按分摊）→ a5、b4 必须红，a1～a3、b1、b2 不红
    // （同一行文字 actSettleSale 也有、那里没有 map，用 typeof 守住，只影响开单这一处）
    const p3 = [[API_RE, 'return a + saleLineYuan(Number(x.weight || 0), Number(x.quotePrice || 0));',
      "return a + saleLineYuan(Number((typeof map !== 'undefined' && map[String(x.spec || '')]) ? map[String(x.spec || '')].w : (x.weight || 0)), Number(x.quotePrice || 0));"]];
    const o3 = cp.spawnSync(process.execPath, [__filename], { cwd: __dirname, env: Object.assign({}, process.env, { D502_CHILD: '1', D502_PATCH: JSON.stringify(p3) }), encoding: 'utf8', maxBuffer: 64 << 20 });
    const red3 = ((o3.stdout || '').match(/❌ (\S+)/g) || []).map(function (s) { return s.slice(2); });
    ok('N3', o3.status !== 0 && ['a5', 'b4'].every(function (k) { return red3.indexOf(k) >= 0; }) && ['a1', 'a2', 'a3', 'b1', 'b2'].every(function (k) { return red3.indexOf(k) < 0; }),
      '反证：quotedSale 回到合并吨×报价 → 红 ' + (red3.join(',') || ('rc=' + o3.status + ' ' + (o3.stderr || '').slice(-300))) + '（应红 a5,b4；a1～a3、b1、b2 不红）');
  }
  console.log(fail ? '❌ d502 有 ' + fail + ' 处不对（' + (n - fail) + ' 过）' : '✅ d502 全部通过（' + n + ' 条）');
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(2); });
