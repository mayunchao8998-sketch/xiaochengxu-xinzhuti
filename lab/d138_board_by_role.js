// d138 · 看板按角色分内容（2026-09-20 用户提）。
//
// 做法：**只加 wx:if，不动结构、不动取数** —— 数据照常全量加载，
// 运维切视角时所有数都在，不用重新请求。
//
// ★ 这条演练**驱动页面真本**（mkPage）按五个岗位各跑一遍，不是静态搜 wx:if：
// 搜字符串只能证明"写了条件"，证不了"这个岗位算出来是真还是假" ——
// 而这次最要紧的一条恰恰是算出来的：`role.js` 的 `isSales()` 对 **admin 也返回 true**，
// 照规格直接用它，**运维会被当成业务经理、看板整个空掉**。
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const W = globalThis.wx;
let role = 'boss';
W.getStorageSync = k => (k === 'user_role' ? role : '');
W.setStorageSync = () => {};
W.removeStorageSync = () => {};
W.pageScrollTo = () => {};
W.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => cb([null]) }) }) });
W.cloud.callFunction = async () => ({ result: { ok: false } });

async function viewOf(r) {
  role = r;
  const pg = mkPage('pages/stock/index.js', { call: async () => [], alert: () => {}, askNotice: async () => true });
  pg.onLoad && pg.onLoad({});
  pg.onShow && pg.onShow();
  await sleep(60);
  return pg.data;
}

(async () => {
  console.log('\n【d138】看板按角色分内容');

  const d = {};
  for (const r of ['boss', 'admin', 'keeper', 'sales', 'purchase']) d[r] = await viewOf(r);

  console.log('\n══ ① 三个标算得对（**这一段是这条演练的由来**）══');
  ok(d.boss.bossOnly === true && d.admin.bossOnly === false, 'bossOnly 只认领导本人，运维不算');
  ok(d.keeper.isKeeperV === true && d.admin.isKeeperV === false, 'isKeeperV 只认库管本人');
  ok(d.sales.isSalesV === true, 'isSalesV 认业务经理');
  ok(d.admin.isSalesV === false,
     '★ **运维不能被算成业务经理** —— role.js 的 isSales() 对 admin 也返回 true，' +
     '照规格直接用它，运维的看板会整个空掉（规格里写着「运维看全部，不受影响」）');
  ok(d.admin.isPur === true || d.purchase.isPur === true, '（对照：isPur 这类 helper 确实把 admin 算进去了）');

  console.log('\n══ ② 运维看全部，一项不少 ══');
  ok(d.admin.bossOnly === false && d.admin.isKeeperV === false && d.admin.isSalesV === false,
     '★ 运维三个标全是 false —— wxml 里所有 !bossOnly / !isKeeperV / !isSalesV 对他都成立');

  console.log('\n══ ③ 首帧不许先闪一屏"全都显示"再收回去 ══');
  // wxml 里到处是 !bossOnly / !isSalesV。首帧若是 undefined，!undefined 为真 → 先全显示再收。
  const raw = mkPage('pages/stock/index.js', { call: async () => [], alert: () => {}, askNotice: async () => true });
  ok(raw.data.bossOnly === false && raw.data.isKeeperV === false && raw.data.isSalesV === false,
     '★ 三个标都有初值 false（若是 undefined，!undefined 为真，会先闪一屏全显示）');

  console.log('\n══ ④ wxml 那一半：各区块挂对了条件 ══');
  const fs = require('fs'), path = require('path');
  const w = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'stock', 'index.wxml'), 'utf8')
    .replace(/<!--[\s\S]*?-->/g, '');   // 判据只读渲染出来的东西，先剥注释
  const has = (re) => new RegExp(re).test(w);
  // 2026-09-22 马超「业务经理看不到库存了」：在库合计与规格结存放回给业务经理（只有吨和件）
  ok(has('class="hero">') && !has('class="hero" wx:if="[^"]*isSalesV'), '在库合计：业务经理看得到（下单要知道还剩多少）');
  ok(has('class="kpiwrap" wx:if="\\{\\{kpiReady && !error && \\(canReport \\|\\| kfront\\)\\}\\}"') && has('class="kpiwrap" wx:if="\\{\\{kpiReady && !error && isStaffV && !canReport && !kfront\\}\\}"'), 'KPI：领导/运维（canReport）或分公司领导前卡（kfront）看丙卡，员工只走 isStaffV 且非 canReport 非 kfront 那块（复用 canReport，不另造；新口径问499）');
  ok(has('class="grid" wx:if="\\{\\{!isSalesV \\|\\| salesInv\\}\\}"'), 'grid：业务经理不看，只有贸易分公司业务经理（salesInv）看得到（10-15 用户令，d1820）');
  // 2026-09-23 待办 0.6 用户定：领导看板加库存入口
  ok(has('class="gi" bindtap="goInventory"'), 'grid 库存：领导也看得到入口');
  // 2026-10-25 红基线 A：问108-15（8651d34b，Fable 裁 C、台账 482 行）进货价格格撤 !bossOnly，领导运维看得到；库管、业务经理仍不看。改钉新写法，条件不松：库管、业务经理两道仍在，且 bossOnly 不得回头
  // 2026-11-05 问583：问564（694f45689，用户原话「领导看板要求都一样，为什么本部和集采什么都没有？」，台账 1075 行；问577 审核认可同改动）三本账领导看板同一套，进货价格格去 !noMoney。锚点改为恰好等于现行写法（整条 wx:if 全文匹配，多一道少一道都红），库管、业务经理两道仍钉，bossOnly 不得回头
  ok(has('wx:if="\\{\\{priceReady && !isKeeperV && !isSalesV\\}\\}" bindtap="togglePrice"') && !has('bossOnly[^"]*"\\s+bindtap="togglePrice"'), 'grid 进货价：领导运维看得到（问108-15），三本账都给（问564），库管和业务经理不看');
  // 2026-10-17 审核：用户 10-16 令删「今日进出」车流块（56fc9646，全岗位都不出，d2128 守），改钉删了
  ok(!has('class="lanewrap"'), '今日进出车流块已删（用户 10-16 令，全岗位）');
  ok(has('class="card fund" wx:if="\\{\\{fund && !isSalesV && !noMoney\\}\\}"'), '预付额度卡：业务经理不看，集采无钱也不画（问199 noMoney）');
  // 问093-6（2026-10-24）：用价对账区由 .diag 换成 .rc 数格，显示条件原样（!bossOnly、showCov && !bossOnly），锚点跟着新标记
  // 2026-09-23 待办 1.15（用户定）：领导看板直接看库存——规格结存对领导放开，原位原样；导出按钮领导不给
  // 11-11 问879 用户令「领导库存也得导出」：导出按钮不再挂 !bossOnly
  ok(has('class="card speccard">') && has('<view class="expbtn" bindtap="exportCard">'), '规格结存：人人看得到（1.15 领导放开），问879 导出按钮领导也有');
  // 问447 方案一（4f3a96a2）：月度翻牌撤掉，三数直接落页面底；业务经理仍不看——标题和三数块两处都得挂 !isSalesV，翻牌机件不许回来
  ok(has('class="glabel mmg" wx:if="\\{\\{!isSalesV\\}\\}"') && has('class="mm [^"]*\\{\\{b4\\.lite \\? \'lite\' : \'\'\\}\\}" wx:if="\\{\\{!isSalesV\\}\\}"') && !has('fflap|mflip|class="mrow"'), '月度进出：业务经理不看（标题和三数块两处都挂 !isSalesV），翻牌机件已撤（问447）');
  // 问108-41：开关改由服务端 fundSeeOk（qBoot.fundSee）决定——公司领导和运维看得到，分公司领导、其他岗拿不到 fund.rc；不再按「角色是 boss」一刀切
  ok(has('class="covtoggle rctg" wx:if="\\{\\{fund\\.rc\\}\\}"') && !has('class="covtoggle rctg" wx:if="\\{\\{!bossOnly\\}\\}"'), '「用价对账」开关跟服务端 fundSee（fund.rc），不再按 bossOnly');
  ok(has('<block wx:if="\\{\\{showCov && fund\\.rc\\}\\}">\\s*<view class="rc '), '诊断明细同上（开关和明细同一个条件）');

  console.log('\n══ ⑤ 不许动的两件 ══');
  const js = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'stock', 'index.js'), 'utf8');
  const jsNc = js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  ok(/canReport: r === 'boss' \|\| r === 'admin'/.test(jsNc), 'canReport 定义一个字没改');
  ok(/isPur: require\('\.\.\/\.\.\/utils\/role\.js'\)\.isPurchase\(r\)/.test(jsNc), 'isPur 定义一个字没改');
  // 取数不许跟着条件走：不渲染 ≠ 不请求，否则运维切视角还得重新拉一遍
  ok(!/bossOnly[^\n]{0,40}(load|call)\(/.test(jsNc) && !/isSalesV[^\n]{0,40}(load|call)\(/.test(jsNc),
     '★ 取数逻辑没被这几个标动过 —— 数据照常全量加载，只是不渲染');

  console.log(bad ? '\n❌ d138 有 ' + bad + ' 处不对' : '\n✅ d138 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
