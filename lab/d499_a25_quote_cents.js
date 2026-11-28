// d499 · 2026-10-03 代码：A2-5 审批行金额与总额舍入一致（审核 V1-1 剩余 A2 六条第 5 条；Codex 任务书 20261002 §56，改动清单 204）
// 口径：每行 吨 × 客户报价 按十进制整数先到分（shared/cents.js lineCents），总额＝行分之和，不在合计上另取整；
//       审批页（planapprove，pg-approve 同一份 logic）、计划页、本单盈亏小票（planpl.calcPL）、服务端 qPlanDoc 审批卡、批准生成销售单（planRowsToItems）读同一份 planpl.quoteLineCents。
// 一  纯函数：两行各 1000.2475 元 → 行各 100025 分、合计 200050 分（原来未取整加总 2000.495 再取整＝2000，行分之和＝2000.50）；正负半分远离零；多规格合计＝行分之和
// 二  服务端：qPlanDoc review.amt 与审批页卡上金额同一个数；calcPL 销售额＝行分之和；planRowsToItems 行金额＝行分（含大额行 r2 浮点会差 1 分的例子）
// 三  审批页：卡上总额、行金额
// 反证（子进程里改源码，必须红）：N1 审批页总额回未取整加总；N2 服务端审批卡回未取整加总；N3 生成销售单回 r2(w×p)；N4 calcPL 销售额回浮点累加
// 显示：金额仍按定稿写整元（planpl.amtText 一处），带不带角分待审核定
// 用法：node lab/d499_a25_quote_cents.js        （D499_CHILD=1 不跑反证）
const path = require('path'), fs = require('fs'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();

const PS = process.env.D499_PATCH ? JSON.parse(process.env.D499_PATCH) : [];
let EXTRA = [];
const rd = fs.readFileSync;
fs.readFileSync = function (f) {
  const s = rd.apply(fs, arguments);
  let t = null;
  PS.concat(EXTRA).forEach(function (P) {
    if (new RegExp(P[0]).test(String(f))) { t = t === null ? String(s) : t; if (t.indexOf(P[1]) < 0) throw new Error('改写找不到原文：' + P[1]); t = t.split(P[1]).join(P[2]); }
  });
  return t === null ? s : t;
};
const API_RE = '[\\\\/]cloudfunctions[\\\\/]api[\\\\/]index\\.js$', PA_RE = '[\\\\/]pages[\\\\/]planapprove[\\\\/]logic\\.js$', PL_RE = '[\\\\/]planpl\\.js$';
const PE_RE = '[\\\\/]pages[\\\\/]planexport[\\\\/]index\\.js$';   // 清单 205
EXTRA = [[API_RE, '\nfunction planRowsToItems(rows) {', '\nmodule.exports.__p = { planRowsToItems: function (r) { return planRowsToItems(r); } };\nfunction planRowsToItems(rows) {']];
const ROOT = path.join(__dirname, '..');
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const api = load('cloudfunctions/api/index.js');
EXTRA = [];
const CHILD = !!process.env.D499_CHILD;
const C = require(path.join(ROOT, 'shared/cents.js'));
const PL = require(path.join(ROOT, 'cloudfunctions/api/planpl.js'));
const sleep = ms => new Promise(r => setTimeout(r, ms));

let bad = 0, n = 0;
const ok = (id, c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };

(async () => {
  console.log('\n【d499】A2-5 审批行金额按行到分、总额＝行分之和');

  console.log('\n一 · 纯函数');
  const two = [{ cat: '螺纹钢', spec: 'Φ20×12000', weight: 0.25, quotePrice: 4000.99 }, { cat: '螺纹钢', spec: 'Φ22×9000', weight: 0.25, quotePrice: 4000.99 }];
  const l0 = PL.quoteLineCents(two[0]), s0 = PL.quoteSumCents(two);
  ok('l1', l0 === 100025 && s0.c === 200050 && s0.n === 2 && PL.amtText(s0.c) === '2,001' && Math.round(0.25 * 4000.99 * 2) === 2000,
    '两行各 0.25 吨 × 4000.99（1000.2475）：行 ' + l0 + ' 分、合计 ' + s0.c + ' 分 → 显示 ' + PL.amtText(s0.c) + '（原来未取整加总再取整得 2000）');
  ok('l2', C.lineCents(0.001, 5) === 1 && C.lineCents(-0.001, 5) === -1 && C.lineCents(0.001, 4.99) === 0 && C.lineCents(-0.001, 4.99) === 0,
    '正负半分远离零：+0.005→' + C.lineCents(0.001, 5) + '、−0.005→' + C.lineCents(-0.001, 5) + '、±0.00499→' + C.lineCents(0.001, 4.99) + '/' + C.lineCents(-0.001, 4.99));
  const multi = [{ spec: 'Φ12×9000', weight: 1.5, quotePrice: 1000.17 }, { spec: 'Φ14×9000', weight: 2.333, quotePrice: 3333.33 }, { spec: 'Φ16×9000', weight: 7.777, quotePrice: 2999.99 },
    { spec: 'Φ18×9000', weight: 3, quotePrice: 0 }, { spec: 'Φ20×9000', weight: 0, quotePrice: 3000 }];
  const ms = PL.quoteSumCents(multi), each = multi.map(PL.quoteLineCents);
  ok('l3', ms.n === 3 && ms.c === each[0] + each[1] + each[2] && each[3] === null && each[4] === null && ms.c === 150026 + 777666 + 2333092,
    '多规格：合计 ' + ms.c + ' 分＝行分 ' + each.slice(0, 3).join('＋') + '；报价 0、吨数 0 的行不计（' + each[3] + '、' + each[4] + '）');

  console.log('\n二 · 服务端');
  const ITEMS = [{ diameter: 20, category: '螺纹钢', mill: 3205 }, { diameter: 22, category: '螺纹钢', mill: 3200 }];
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' }];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: 'Φ20×12000', weight: 40 }, { spec: 'Φ22×9000', weight: 40 }], totalWeight: 80 }];
  S.prices = [{ _id: 'P', date: '2026-08-27', spread: 103, createTime: '2026-08-27T01:00:00Z', items: ITEMS }];
  S.plans = []; S.requests = []; S.counters = []; S.oplogs = [];
  S.plans.push({ _id: 'p1', schemeCode: 'FA-p1', status: 'pending', _openid: 'o-s', salesOpenid: 'o-s', salesManager: '业务甲',
    customerName: '演练客户', projectName: '项目', address: '山西省运城市', planDate: '2026-09-29', delivery: 'self', payMode: 'cash',
    rows: two, trucks: [{ truckNo: '晋A12345', driver: '司机', rows: two }], totalWeight: 0.5, logs: [], createTime: new Date() });
  as('o-b'); const dr = await api.main({ action: 'qPlanDoc', id: 'p1' });
  const rv = dr.ok && dr.data.plan.review || {};
  ok('s1', rv.amt === '2,001', '领导 qPlanDoc 审批卡金额 ' + (dr.ok ? rv.amt : dr.msg) + '（应 2,001＝行分之和 200050 分）');
  const PRC = require(path.join(ROOT, 'cloudfunctions/api/price.js')), hold0 = {};
  two.forEach(r => { hold0[PRC.specKey(r.spec)] = 0; });   // 问894-12：库龄表里要有这个规格（没有＝取不到库龄，不出盈亏）
  const pl = PL.calcPL({ rows: two, delivery: 'self' }, PRC.expandPrices(S.prices), '2026-09-29', hold0);
  ok('s2', pl.has && pl.saleText === '2,000.50', '本单盈亏小票销售额 ' + pl.saleText + '（应 2,000.50＝行分之和；原来浮点加总 2000.495）');
  const its = api.__p.planRowsToItems(two.concat([{ cat: '螺纹钢', spec: 'Φ25×9000', weight: 36255.98, quotePrice: 3844.76 }, { cat: '螺纹钢', spec: 'Φ16×9000', weight: 2, quotePrice: 0 }]));
  const sc = its.map(x => Math.round(x.saleAmount * 100));
  ok('s3', its[0].saleAmount === 1000.25 && its[1].saleAmount === 1000.25 && its[2].saleAmount === 139395541.66 && its[3].saleAmount === 0
    && sc[0] + sc[1] === s0.c && sc[2] === C.lineCents(36255.98, 3844.76),
    '批准生成销售单行金额：' + its.map(x => x.saleAmount).join('、') + '（大额行 r2 浮点会得 139395541.67；前两行之和＝审批合计 ' + s0.c + ' 分）');

  console.log('\n三 · 审批页');
  const W = globalThis.wx; W.pageScrollTo = () => {}; W.getStorageSync = k => (k === 'user_role' ? 'boss' : undefined);
  const pg = mkPage('pages/planapprove/logic.js', {
    me: Object.assign({}, S.users[0]),
    call: async (action, data) => { as('o-b'); const r = await api.main(Object.assign({ action: action }, data || {})); if (!r.ok) throw new Error(r.msg); return r.data; },
    alert: () => {}, askNotice: async () => true
  });
  pg.getTabBar = () => ({ setData() {}, refresh() {} });
  pg.onLoad && pg.onLoad({}); pg.onShow && pg.onShow(); await sleep(200);
  const c = ((pg.data.list || [])[0]) || {};
  const rows = c.rows || c.sp2 || [];
  ok('p1', c.amt === '2,001' && c.amt === rv.amt, '审批卡总额 ' + c.amt + '，与服务端审批卡 ' + rv.amt + ' 同一个数');
  ok('p2', rows.length >= 2 && rows[0].amtText === '1,000' && rows[1].amtText === '1,000', '行金额 ' + rows.map(r => r.amtText).join('、') + '（行 100025 分，整元显示）');

  // 四 · 清单 205（审核 ec3d46a 核后）：提货页 saleRowsOf 销售单行金额按行到分，多行同规格＝审批页行分之和
  console.log('\n四 · 提货页销售单行金额（saleRowsOf）');
  const vm = require('vm');
  const pe = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/planexport/index.js'), 'utf8');
  const i0 = pe.indexOf('function saleRowsOf('), i1 = pe.indexOf('\n}\n', i0) + 3;
  const ctx = { PLPL: require(path.join(ROOT, 'miniprogram/utils/planpl.js')), CENTS: require(path.join(ROOT, 'miniprogram/utils/cents.js')),
    specShort: require(path.join(ROOT, 'miniprogram/utils/specs.js')).specShort, money: v => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ','), Number: Number, String: String, out: null, arg: null };
  const runSR = p0 => { ctx.arg = p0; vm.runInNewContext(pe.slice(i0, i1) + '\nout = saleRowsOf(arg);', ctx); return ctx.out; };
  const same = [{ cat: '螺纹钢', spec: 'Φ20×12000', weight: 1.105, quotePrice: 3001.01 }, { cat: '螺纹钢', spec: 'Φ20×12000', weight: 1.105, quotePrice: 3001.01 }];
  const sr = runSR({ rows: same });
  ok('e1', sr.length === 1 && PL.quoteSumCents(same).c === 663224 && sr[0].amtText === '6,632.24',
    '两行同规格 1.105 吨 × 3001.01：合并一行金额 ' + (sr[0] || {}).amtText + '＝审批页行分之和 ' + PL.quoteSumCents(same).c + ' 分（按合并吨 2.21 × 价算是 6,632.23）');
  const mix = same.concat([{ cat: '螺纹钢', spec: 'Φ22×9000', weight: 0.25, quotePrice: 4000.99 }]);
  const sr2 = runSR({ rows: mix });
  ok('e2', sr2.length === 2 && sr2[1].amtText === '1,000.25' && C.sumCents([663224, 100025]) === PL.quoteSumCents(mix).c, '再加一规格：行金额 ' + sr2.map(x => x.amtText).join('、') + '，两行分合计＝审批页 ' + PL.quoteSumCents(mix).c + ' 分');
  const sr3 = runSR({ rows: same, wbDone: true, actualRows: [{ spec: 'Φ20×12000', weight: 2.2 }] });
  ok('e3', sr3[0].amtText === '6,602.22' && sr3[0].wText === '2.200', '盖章单实发 2.2 吨：金额按实发吨 × 报价到分 ' + sr3[0].amtText);
  const sr4 = runSR({ rows: [{ cat: '螺纹钢', spec: 'Φ20×12000', weight: 1, quotePrice: 0 }] });
  ok('e4', sr4[0].amtText === '', '没填报价的行金额空着（不写 0.00 冒充算出来了）：「' + sr4[0].amtText + '」');
  // 清单 206（审核 205 核后顺手）：合并两行、其中一行缺报价 → 本行金额空着（不能拿有报价那行的分冒充整行）
  const sr5 = runSR({ rows: [same[0], { cat: '螺纹钢', spec: 'Φ20×12000', weight: 1, quotePrice: 0 }] });
  ok('e5', sr5.length === 1 && sr5[0].amtText === '', '合并两行其中一行缺报价：金额空着「' + (sr5[0] || {}).amtText + '」');

  if (!CHILD) {
    console.log('\n反证（子进程里改源码，必须红）');
    const CASES = [
      ['N1 审批页总额回未取整加总', ['p1'], [[PA_RE, "      return n > 0 ? amtText(quoteSumCents(rows).c) : '';",
        "      let a = 0; rows.forEach(function (r) { const q = Number(r.quotePrice) || 0; if (q > 0) a += (Number(r.weight) || 0) * q; }); return n > 0 ? money(Math.round(a)) : '';"]]],
      ['N2 服务端审批卡回未取整加总', ['s1', 'p1'], [[API_RE, '  const amtS = PLPL.quoteSumCents(rows);',
        '  const amtS = { c: Math.round(rows.reduce(function (a, r) { return a + (Number(r.weight) || 0) * (Number(r.quotePrice) || 0); }, 0)) * 100 };']]],
      ['N3 生成销售单回 r2', ['s3'], [[API_RE, 'saleAmount: sp > 0 ? lineYuan(w, sp) : 0,', 'saleAmount: PRICE.r2(w * sp),']]],
      ['N4 calcPL 销售额回按行取整累加（Math.floor，与行分之和差 2 分）', ['s2'], [[PL_RE, '    saleC += lc;\n', '    saleC += Math.floor(t * q * 100);\n']]],
      ['N5 提货页销售单行金额回合并吨×价', ['e1'], [[PE_RE, "    x.amtText = Number.isSafeInteger(c) ? money((c / 100).toFixed(2)) : '';", '    x.amtText = money((x.planW * x.planP).toFixed(2));']]],
      // 清单 206（审核 205 核后顺手）：再补两条反证
      ['N6 去掉实发吨分支（锁了也按计划行分）', ['e3'], [[PE_RE, "    const c = (locked && act[x.spec] > 0) ? PLPL.quoteLineCents({ weight: x.planW, quotePrice: x.planP })\n      : (", "    const c = ("]]],
      ['N7 去掉缺报价分支（缺的按 0 分加）', ['e5'], [[PE_RE, "(x.lcs.some(function (v) { return v === null; }) ? null : CENTS.sumCents(x.lcs))", "CENTS.sumCents(x.lcs.map(function (v) { return v === null ? 0 : v; }))"]]]
    ];
    for (const [name, want, p] of CASES) {
      const o = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D499_CHILD: '1', D499_PATCH: JSON.stringify(p) }), encoding: 'utf8', maxBuffer: 64 << 20 });
      const red = ((o.stdout || '').match(/❌ (\S+)/g) || []).map(s => s.slice(2));
      const hit = want.every(id => red.indexOf(id) >= 0);
      ok(name.split(' ')[0], o.status !== 0 && hit, name + ' → 红 ' + (red.join(',') || ('rc=' + o.status + ' ' + (o.stderr || '').slice(-300))) + (hit ? '' : '（应红 ' + want.join(',') + '）'));
    }
  }
  console.log(bad === 0 ? '\n✅ d499 全部通过（' + n + ' 条）' : ('\n❌ d499 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
