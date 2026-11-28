// 【按审核 11-03 裁定改判据（读价格表在服务端、回包不泄露），更严不是放宽】库管 qBoot 原来「不读价格表」（期望遍数 1、0），现在库管看板要出本单位利润汇总，
//   FIFO 估价必须在服务端读一遍价格表（期望 1、1）；判据改成管结果：库管回包按键名扫不得有任何价格类字段、按值扫价格表里每个单价／加价和逐行成本都不得出现在回包任何位置（数字、带千分位字符串都扫），
//   只许出 kpiBook 里本单位利润、毛利率、销售额、周转汇总；撤修反证：往回包塞一条价格，两道扫描都必须红。
// d2575 · 2026-10-18 问084-A（⑦）：qBoot 一次请求内订单、价格表只读一遍，各消费方共用且互不污染
//   钉：①按岗位数全量读遍数（每遍＝一次总数探针）：公司领导、运维、物采、业务经理、库管各 订单 1 遍＋价格 1 遍；
//       分公司／科室领导（要多算 unitCostCalc）封存周快照已有时仍各 1 遍，快照缺失要现算封存时也仍各 1 遍（原来是 2 遍、3 遍）；
//       ②共用的是同一份：消费方改自己拿到的拷贝（含嵌套的明细行），别的消费方、共用原件都不变；③qBoot 跑完后共用原件与不共用的现读逐条相同（没被就地改写）。
//   反证（D2575_MUT 内存替换，逐条撤掉后必须变红）：去掉共用（回到各读各的）、拷贝改成直接给原件、拷贝改成只拷一层。
// 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d2575_boot_share_reads.js
const MUT = process.env.D2575_MUT ? JSON.parse(process.env.D2575_MUT) : [];
const { load, S, as, stub } = require('./load');
const { seedAll, ROLES } = require('./d2575_boot_seed');
const SC = require('./_keeper_reply_scan');
const API = 'cloudfunctions/api/index.js';
const TAIL = { from: '\nfunction emptyUnlessTooMany(', to: '\nmodule.exports.__t = { newBootShare, sharedOrdersCopy, sharedPricesCopy, getAllOrders, getAllPricesRaw };\nfunction emptyUnlessTooMany(' };
const SPY = { from: 'const pre = newBootShare();', to: 'const pre = (globalThis.__lastShare = newBootShare());' };
const api = load(API, { replace: [TAIL, SPY].concat(MUT) });
const T = api.__t;
let bad = 0, n = 0;
const ok = (id, c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const EV = { action: 'qBoot', start: '2026-09-01', end: '2026-09-30', today: '2026-09-23' };
const Q = Object.getPrototypeOf(stub.database().collection('orders'));
const c0 = Q.count; let passes = {};
Q.count = function () { const nm = this.name; const st = new Error().stack; if (/getAllOrders|getAllPricesRaw/.test(st)) passes[nm] = (passes[nm] || 0) + 1; return c0.apply(this, arguments); };   // 只数「全量读订单／价格表」那条路（actQStock 等按条件读的不在本件范围）
(async function () {
  seedAll(40);
  const want = { boss: [1, 1], admin: [1, 1], purchase: [1, 1], sales: [1, 1], keeper: [1, 1], bossTJ: [1, 1], bossKS: [1, 1] };
  // ① 读遍数：快照缺失（现算封存）与已封存两种
  for (const seal of ['缺失', '已封存']) {
    for (const k of Object.keys(want)) {
      if (seal === '缺失') S.uc_week_snap = [];
      passes = {}; as(ROLES[k]);
      const r = await api.main(EV);
      const o = passes.orders || 0, p = passes.prices || 0;
      ok('A-' + seal + '-' + k, r.ok === true && o === want[k][0] && p === want[k][1], k + '（快照' + seal + '）订单 ' + o + ' 遍、价格表 ' + p + ' 遍（期望 ' + want[k][0] + '、' + want[k][1] + '）');
    }
  }
  ok('A-seal', (S.uc_week_snap || []).length >= 1, '分公司／科室领导现算封存确实走到了（快照集合有 ' + (S.uc_week_snap || []).length + ' 份）');
  // ② 共用的是同一份、拷贝互不污染
  const pre = T.newBootShare();
  const o1 = await T.sharedOrdersCopy(pre), o2 = await T.sharedOrdersCopy(pre), p1 = await T.sharedPricesCopy(pre), p2 = await T.sharedPricesCopy(pre);
  const snapO = JSON.stringify(o2), snapP = JSON.stringify(p2);
  ok('B1', o1 !== o2 && o1[0] !== o2[0] && o1[0].items !== o2[0].items && p1[0] !== p2[0] && o1.length === o2.length && o1.length > 30, '两个消费方拿到的是各自的拷贝（数组、单据、明细行都不是同一个对象）');
  o1.forEach(x => { x.mine = true; delete x.party; x.items.forEach(it => { it.weight = -1; it.spec = 'X'; }); });
  p1.forEach(x => { x.items.forEach(it => { it.mill = 1; }); x.date = 'X'; });
  ok('B2', JSON.stringify(o2) === snapO && JSON.stringify(p2) === snapP, '一方就地改写（含嵌套明细行）后，另一方拿到的不变');
  const o3 = await T.sharedOrdersCopy(pre), p3 = await T.sharedPricesCopy(pre);
  ok('B3', JSON.stringify(o3) === snapO && JSON.stringify(p3) === snapP, '改写后再取，共用原件仍是读回时的样子');
  // ③ 整个 qBoot 跑完，共用原件与不共用的现读逐条相同
  for (const k of ['boss', 'purchase', 'sales', 'keeper', 'bossTJ']) {
    S.uc_week_snap = []; globalThis.__lastShare = null; as(ROLES[k]);
    await api.main(EV);
    const sh = globalThis.__lastShare;
    if (!sh) { ok('C-' + k, false, k + '：这次请求没有建共用读取'); continue; }
    const shared = JSON.stringify(await sh.orders()), fresh = JSON.stringify(await T.getAllOrders({ voided: stub.database().command.neq(true) }, 'date', 'asc'));
    const sp = JSON.stringify(await sh.prices()), fp = JSON.stringify(await T.getAllPricesRaw());
    ok('C-' + k, !!sh && shared === fresh && sp === fp, k + '：qBoot 跑完后共用原件（订单 ' + (sh ? JSON.parse(shared).length : '无') + ' 条、价格 ' + (sh ? JSON.parse(sp).length : '无') + ' 条）没被任何消费方改写');
  }
  // ④ 库管回包管结果：不泄露价格表（按键名、按值各扫一遍），只许本单位汇总（问520、审核 11-03）
  {
    S.uc_week_snap = []; seedAll(40); as(ROLES.keeper);
    const r = await api.main(EV), d = r && r.data;
    const nums = SC.priceNums(await T.getAllPricesRaw(), await T.getAllOrders({ voided: stub.database().command.neq(true) }, 'date', 'asc'));
    ok('D0', r.ok === true && !!d && !!d.kpiBook && nums.length > 20, '库管 qBoot 有本单位汇总 kpiBook，且盯的价格数 ' + nums.length + ' 个');
    const k1 = SC.scanKeys(d), v1 = SC.scanVals(d, nums), kp = SC.scanKpi(d);
    ok('D1', !k1.length, '库管回包没有任何价格类字段名' + (k1.length ? '：' + k1.slice(0, 5).join('、') : ''));
    ok('D2', !v1.length, '价格表每个单价、加价和逐行成本、逐单金额都没出现在库管回包任何位置（数字、千分位字符串）' + (v1.length ? '：' + v1.slice(0, 5).join('、') : ''));
    ok('D3', kp.ok, '汇总只许本单位利润、毛利率、销售额、周转那几个键' + (kp.extra.length ? '，多出：' + kp.extra.join('、') : ''));
    // 撤修反证：往回包塞一条价格，两道扫描都必须红
    const bad = JSON.parse(JSON.stringify(d)); bad.kpiBook.unitPrice = nums[0]; bad.hidden = { note: String(nums[1]).replace(/\B(?=(\d{3})+(?!\d))/g, ',') };
    ok('D4', SC.scanKeys(bad).length > 0 && SC.scanVals(bad, nums).length > 0 && !SC.scanKpi(bad).ok, '反证：往回包塞一个单价字段和一个千分位价格，键名扫描、取值扫描、汇总键名单三道都变红');
    const boss = (as(ROLES.boss), await api.main(EV)).data;
    ok('D5', SC.scanVals(boss, nums).length > 0 || SC.scanKeys(boss).length > 0, '反证：公司领导回包本来就带价格，同一扫描必红（扫描没有睡着）');
  }
  console.log('\n' + (bad ? '❌ d2575 有 ' + bad + ' 条红（共 ' + n + ' 条）' : '✅ d2575 全部通过（' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常 ' + (e && e.stack || e)); process.exit(1); });
