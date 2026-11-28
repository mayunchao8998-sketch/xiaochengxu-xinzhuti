// d503 · 2026-10-03 代码：开单面板合计按原行到分（utils/salebill.js calc，改动清单 206，审核 205 核后必改②）
// 背景：面板按规格合并成一行，原来金额＝r2(合并吨×单价)；服务端开单（206 必改①后）按 spreadBySpec 摊回各原行、每行 r2(w×p) 再相加，
//       同规格多行时两边差 1 分（1.105×3001.01 两行：面板 6,632.23，服务端 6,632.24）。改后合并行带 srcW（合并前各行吨数），
//       calc 用和服务端同一算法摊回、逐行 r2 到分、整数分相加；confirmText 用的合计跟着变。服务端不动。
// 一  calc：两行 1.105×3001.01 → 行金额、合计 6,632.24；单行规格照旧 r2(吨×价)；无 srcW 的老调用按一行算
// 二  三处同一个数：提货页 saleRowsOf→展开面板（calc）、详情页 openSale（calc）、审批页 planpl.quoteSumCents、服务端 issueSaleBill 落库 totalSale，都是 6,632.24；
//     confirmText 正文带「合计 2.210 吨 · 6,632.24 元」
// 三  算法一致：从 api 真本抠 spreadBySpec，随机 3000 组（1～4 行、三位小数吨、两位小数价、改吨）和 calc 的 spreadW 逐项相等、合计分相等；
//     再随机 40 组走服务端 issueSaleBill（直发，无盖章单），面板合计＝落库 totalSale
// 反证（子进程改源码，D503_PATCH）：N1 calc 回合并吨×价 → 一、二、三红；N2 提货页不带 srcW → 二 提货页红；N3 详情页不带 srcW → 二 详情页红
// 二b（206 尾巴①）：提货页 srcW 取 actualRows（order.items）不取 plan.rows；同规格多行实发相加。反证 N4、N5
// 用法：node lab/d503_salebill_line_cents.js
require('./clock_after_launch');
const fs = require('fs'), path = require('path'), cp = require('child_process'), vm = require('vm'), Module = require('module');
const ROOT = path.join(__dirname, '..');
const PS = process.env.D503_PATCH ? JSON.parse(process.env.D503_PATCH) : [];
const rd = fs.readFileSync;
fs.readFileSync = function (f) {
  const s = rd.apply(fs, arguments);
  let t = null;
  PS.forEach(function (P) {
    if (new RegExp(P[0]).test(String(f))) { t = t === null ? String(s) : t; if (t.indexOf(P[1]) < 0) throw new Error('改写找不到原文：' + P[1]); t = t.split(P[1]).join(P[2]); }
  });
  return t === null ? s : t;
};
const SB_RE = '[\\\\/]utils[\\\\/]salebill\\.js$', PE_RE = '[\\\\/]pages[\\\\/]planexport[\\\\/]index\\.js$', DT_RE = '[\\\\/]pages[\\\\/]detail[\\\\/]index\\.js$';
// salebill.js 按真路径编译（源码经上面的 readFileSync，反证改写能生效）；它引的 xls.js、salebillpdf.js 用不着，给空桩
function loadSB() {
  const f = path.join(ROOT, 'miniprogram/utils/salebill.js');
  const m = new Module(f, null); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f));
  const req = m.require.bind(m);
  m.require = function (id) { if (/xls\.js$|salebillpdf\.js$/.test(id)) return {}; return req(id); };
  m._compile(fs.readFileSync(f, 'utf8'), f);
  return m.exports;
}
const SB = loadSB();
const PL = require(path.join(ROOT, 'miniprogram/utils/planpl.js'));
const CENTS = require(path.join(ROOT, 'miniprogram/utils/cents.js'));
const specShort = require(path.join(ROOT, 'miniprogram/utils/specs.js')).specShort;
const r2 = require(path.join(ROOT, 'miniprogram/utils/price.js')).r2;
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const { load } = require('./load');
require('./lossfix').auto();   // 问055～057：亏损闸算不出即送领导，造数补带成本底货，断言不动
const apiFn = load('cloudfunctions/api/index.js');
['users', 'orders', 'plans', 'prices', 'requests', 'counters'].forEach(function (k) { if (!Array.isArray(S[k])) S[k] = []; });
S.users.push({ _id: 'u-lab-sales', _openid: 'lab-sales', name: '演练业务', role: 'sales', status: 'active' });
sdk.__setOpenid('lab-sales');

S.prices = [{ _id: 'pr-lf', date: '2026-09-01', spread: 10, items: [12, 14, 16, 20, 22, 32].map(function (d) { return { diameter: d, category: '螺纹钢', mill: 1800, price: 1790 }; }), createTime: '2026-09-01T00:00:00.000Z' }];   // 问055～057：直发单靠价格表估成本，补一行价表（随机售价最低 2000，成本压到 1790 以下，盈利不变）
let fail = 0, n = 0;
function ok(id, c, m) { n++; if (c) console.log('✅', id, m); else { fail++; console.log('❌', id, m); } }
function cut(src, head) {
  const i = src.indexOf(head); if (i < 0) throw new Error('找不到 ' + head);
  let j = src.indexOf('{', i), dep = 0;
  for (; j < src.length; j++) { if (src[j] === '{') dep++; else if (src[j] === '}') { dep--; if (dep === 0) break; } }
  return src.slice(i, j + 1);
}
const money = function (v) { return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
const panelOf = function (rows) { return SB.calc(rows.map(function (r) { return Object.assign({}, r, { wText: r.planW.toFixed(3), pText: r.planP > 0 ? String(r.planP) : '' }); })); };
let seq = 0;
async function issue(items, rows) {
  seq++;
  const o = { _id: 'o503-' + seq, code: 'SJTH-202610-6' + String(seq).padStart(3, '0'), saleCode: 'XS-202610-6' + String(seq).padStart(3, '0'),
    mode: 'direct', channel: 'external', payStatus: 'unpaid', voided: false, salesOpenid: 'lab-sales', date: '2026-09-02', party: '演练客户',
    items: items, settleStatus: 'none', saleSettleStatus: 'none', logs: [] };
  S.orders.push(o);
  const r = await apiFn.main(Object.assign({ action: 'issueSaleBill' }, SB.payload(o._id, rows)));
  return r.ok ? r.data.totalSale : ('ERR ' + r.msg);
}

(async function () {
  // 一 calc
  const two = SB.calc([{ spec: 'Φ20×12000', wText: '2.210', pText: '3001.01', srcW: [1.105, 1.105] }]);
  ok('c1', two.rows[0].amtText === '6,632.24' && two.saleAmt === '6,632.24' && two.saleW === '2.210', '两行 1.105×3001.01 合并：行 ' + two.rows[0].amtText + '、合计 ' + two.saleAmt + '（合并吨×价是 6,632.23）');
  const one = SB.calc([{ spec: 'Φ20', wText: '2.210', pText: '3001.01', srcW: [2.21] }, { spec: 'Φ22', wText: '0.25', pText: '4000.99' }]);
  ok('c2', one.rows[0].amtText === money(r2(2.21 * 3001.01).toFixed(2)) && one.rows[1].amtText === '1,000.25' && one.saleAmt === money(r2(r2(2.21 * 3001.01) + 1000.25).toFixed(2)),
    '单行规格、无 srcW 的行照旧 r2(吨×价)：' + one.rows[0].amtText + '＋' + one.rows[1].amtText + '＝' + one.saleAmt);

  // 二 三处同一个数
  const plan = [{ cat: '螺纹钢', spec: 'Φ20×12000', weight: 1.105, quotePrice: 3001.01 }, { cat: '螺纹钢', spec: 'Φ20×12000', weight: 1.105, quotePrice: 3001.01 }];
  const pe = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/planexport/index.js'), 'utf8');
  const ctx = { PLPL: PL, CENTS: CENTS, specShort: specShort, money: money, Number: Number, String: String, out: null, arg: null };
  vm.runInNewContext(cut(pe, 'function saleRowsOf(') + '\nout = saleRowsOf(arg);', Object.assign(ctx, { arg: { rows: plan } }));
  const pPanel = panelOf(ctx.out);
  const dt = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/detail/index.js'), 'utf8');
  const dctx = { SB: SB, specShort: specShort, Number: Number, String: String, page: null };
  dctx.page = { data: { o: { wbDone: false } }, _items: plan.map(function (r) { return { spec: r.spec, weight: r.weight, quotePrice: r.quotePrice }; }), setData: function (d) { Object.assign(this.data, d); } };
  vm.runInNewContext('(function () { const o = { ' + cut(dt, 'openSale() {') + ' }; o.openSale.call(page); })();', dctx);
  const dPanel = dctx.page.data;
  const appr = PL.quoteSumCents(plan).c;
  const srv = await issue(plan.map(function (r) { return { spec: r.spec, weight: r.weight, quotePrice: r.quotePrice, salePrice: r.quotePrice }; }), pPanel.rows);
  ok('t1', pPanel.saleAmt === '6,632.24', '提货页展开面板合计 ' + pPanel.saleAmt);
  ok('t2', dPanel.sbAmt === '6,632.24', '详情页就地开单面板合计 ' + dPanel.sbAmt);
  ok('t3', appr === 663224, '审批页 planpl.quoteSumCents ' + appr + ' 分');
  ok('t4', srv === 6632.24, '服务端开单落库 totalSale ' + srv);
  ok('t5', SB.confirmText(pPanel.rows, pPanel.saleW, pPanel.saleAmt).startsWith('合计 2.210 吨\n6,632.24 元\n'), '确认弹窗按数格规则分行，吨数和金额仍精确一致');

  // 二b（206 尾巴①，审核 bb3c4d3 核后）：计划转单后行吨会变（改单申请、全车实发折回 items），服务端 spreadBySpec 按 order.items 摊——
  //   提货页 srcW 取 actualRows（qPlans 下发的 order.items 逐行），不取 plan.rows；同规格多行实发吨相加，不是后一行覆盖前一行
  const acts = [{ spec: 'Φ20×12000', weight: 0.9 }, { spec: 'Φ20×12000', weight: 1.31 }];
  const ctx6 = Object.assign({}, ctx, { out: null, arg: { rows: plan, actualRows: acts } });
  vm.runInNewContext(cut(pe, 'function saleRowsOf(') + '\nout = saleRowsOf(arg);', ctx6);
  const p6 = panelOf(ctx6.out);
  const srv6 = await issue(acts.map(function (r) { return { spec: r.spec, weight: r.weight, quotePrice: 3001.01, salePrice: 3001.01 }; }), p6.rows);
  ok('t6', p6.saleAmt === '6,632.23' && srv6 === 6632.23, '行吨改成 0.9＋1.31 后：提货页面板 ' + p6.saleAmt + '＝服务端落库 ' + srv6 + '（按 plan.rows 摊是 6,632.24）');
  const ctx7 = Object.assign({}, ctx, { out: null, arg: { rows: plan, actualRows: acts, wbDone: true } });
  vm.runInNewContext(cut(pe, 'function saleRowsOf(') + '\nout = saleRowsOf(arg);', ctx7);
  ok('t7', ctx7.out.length === 1 && ctx7.out[0].wText === '2.210', '盖章单到了、同规格两行实发 0.9＋1.31：面板吨数 ' + (ctx7.out[0] && ctx7.out[0].wText) + '（原来后一行覆盖成 1.310）');

  // 三 算法一致
  const api = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');
  const sctx = { Number: Number, String: String, Object: Object, out: null, a: null };
  vm.runInNewContext(cut(api, 'function spreadBySpec(') + '\nthis.f = spreadBySpec;', sctx);
  let seed = 20261003;
  const rnd = function () { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  let bad = 0, firstBad = '';
  for (let k = 0; k < 3000; k++) {
    const nr = 1 + Math.floor(rnd() * 4), ws = [];
    for (let i = 0; i < nr; i++) ws.push(Number((rnd() < 0.1 ? 0 : 0.2 + rnd() * 40).toFixed(3)));
    const tot = Number((rnd() < 0.5 ? ws.reduce(function (a, x) { return a + x; }, 0) : 0.5 + rnd() * 60).toFixed(3));
    const p = Number((1000 + rnd() * 4000).toFixed(2));
    const src = ws.map(function (w) { return { spec: 'X', weight: w }; });
    const sv = sctx.f(src, { X: tot }, 'weight'), fv = SB.spreadW(tot, ws);
    const sCents = Math.round(sv.reduce(function (a, w) { return a + Math.round(r2(w * p) * 100); }, 0));
    const res = SB.calc([{ spec: 'X', wText: tot.toFixed(3), pText: String(p), srcW: ws }]);
    if (JSON.stringify(sv) !== JSON.stringify(fv) || res.saleAmt !== money((sCents / 100).toFixed(2))) { bad++; if (!firstBad) firstBad = JSON.stringify({ ws: ws, tot: tot, p: p, sv: sv, fv: fv, fe: res.saleAmt, sv2: sCents }); }
  }
  ok('a1', bad === 0, '随机 3000 组：spreadW＝服务端 spreadBySpec、面板合计＝服务端逐行到分之和（不一致 ' + bad + ' 组' + (firstBad ? '，首例 ' + firstBad : '') + '）');
  let bad2 = 0, fb2 = '';
  for (let k = 0; k < 40; k++) {
    const nr = 2 + Math.floor(rnd() * 3), items = [];
    for (let i = 0; i < nr; i++) { const q = Number((2000 + rnd() * 3000).toFixed(2)); items.push({ spec: i % 2 ? 'Φ22' : 'Φ20', weight: Number((0.5 + rnd() * 30).toFixed(3)), quotePrice: q, salePrice: q }); }
    const seen = {}, rows = [];
    items.forEach(function (it) {
      if (seen[it.spec] !== undefined) { rows[seen[it.spec]].planW += it.weight; rows[seen[it.spec]].srcW.push(it.weight); return; }
      seen[it.spec] = rows.length; rows.push({ spec: it.spec, disp: it.spec, planW: it.weight, planP: it.quotePrice, srcW: [it.weight] });
    });
    const pn = panelOf(rows);
    if (rnd() < 0.5) pn.rows.forEach(function (r) { r.wText = (Number(r.wText) * 1.07).toFixed(3); r.pText = String(Number(r.pText) + 1.37); });
    const re = SB.calc(pn.rows);
    const sv = await issue(items, re.rows);
    if (re.saleAmt !== money(Number(sv).toFixed(2))) { bad2++; if (!fb2) fb2 = re.saleAmt + ' vs ' + sv; }
  }
  ok('a2', bad2 === 0, '随机 40 组走服务端开单（同规格多行、一半改吨改价）：面板合计＝落库 totalSale（不一致 ' + bad2 + ' 组' + (fb2 ? '，首例 ' + fb2 : '') + '）');

  // 反证
  if (!process.env.D503_CHILD) {
    const CASES = [
      ['N1 calc 回合并吨×价', ['c1', 't1', 't2', 'a1'], [[SB_RE, "    const parts = Array.isArray(r.srcW) && r.srcW.length > 1 ? spreadW(rw, r.srcW) : [rw];", '    const parts = [rw];']]],
      ['N2 提货页不带 srcW', ['t1'], [[PE_RE, '      srcW: [w]   // 2026-10-03 清单 206', '      srcW: undefined   // 2026-10-03 清单 206'], [PE_RE, 'out[seen[sp]].srcW.push(w); ', '']]],
      ['N4 提货页 srcW 取 plan.rows', ['t6'], [[PE_RE, '    if (actW[x.spec]) x.srcW = actW[x.spec];\n', '']]],
      ['N5 实发后一行覆盖前一行', ['t7'], [[PE_RE, 'act[k] = Number((Number(act[k] || 0) + w).toFixed(3));', 'act[k] = w;']]],
      ['N3 详情页不带 srcW', ['t2'], [[DT_RE, '        srcW: [w] });', '        srcW: null });'], [DT_RE, 'rows[seen[sp]].srcW.push(w); ', '']]]
    ];
    CASES.forEach(function (C) {
      const o = cp.spawnSync(process.execPath, [__filename], { cwd: __dirname, env: Object.assign({}, process.env, { D503_CHILD: '1', D503_PATCH: JSON.stringify(C[2]) }), encoding: 'utf8', maxBuffer: 64 << 20 });
      const red = ((o.stdout || '').match(/❌ (\S+)/g) || []).map(function (s) { return s.slice(2); });
      const hit = C[1].every(function (k) { return red.indexOf(k) >= 0; });
      ok(C[0].split(' ')[0], o.status !== 0 && hit, '反证：' + C[0] + ' → 红 ' + (red.join(',') || ('rc=' + o.status + ' ' + (o.stderr || '').slice(-300))) + (hit ? '' : '（应红 ' + C[1].join(',') + '）'));
    });
  }
  console.log(fail ? '❌ d503 有 ' + fail + ' 处不对（' + (n - fail) + ' 过）' : '✅ d503 全部通过（' + n + ' 条）');
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(2); });
