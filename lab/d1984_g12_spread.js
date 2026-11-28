// d1984 · 2026-10-16 G12 同周同规格业务经理价差（周报封存事实 spread → ai qLossRisk → 周报一节）
// 1 封存带 spread：Φ20 两位经理 960／910，价差 50、门槛 30、触发；2 周报一节三格＋提醒条（最高 名／最低 名／门槛、出处「本周成交 … 共 N 笔」、看测算）；
// 3 没触发（960／950）：三格在、条不出；4 只有一位经理成交：整块不出（null，不写 0）；5 旧快照没 spread：不出；
// 6 qLossRisk 只给公司领导／运维，业务经理被拒且返回里没有任何经理名／价；7 周报页接线：pages/report/weekrisk 带 sp、页面挂 remind-strip。
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const F = require('./g56_fixture');
const { load, S, as } = require('./load');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const OUTM = (id, mgr, w, price) => ({ _id: id, code: id, mode: 'out', date: '2026-10-08', voided: false, payStatus: 'paid', salesManager: mgr, totalWeight: w, items: [{ spec: F.P20, weight: w, salePrice: price, saleAmount: w * price }] });
const ordersOf = (a, b, c) => F.orders().concat([OUTM('X1', 'FAKE_张一', 5, a), OUTM('X2', 'FAKE_张二', 5, b)], c ? [OUTM('X3', 'FAKE_张二', 4, c)] : []);
const seal = (orders) => F.sealed({ orders });
const doc = () => { const d = seal(ordersOf(960, 910)); return d; };
async function suite() {
  const WRK = require('../cloudfunctions/ai/weekrisk.js');
  const d = doc(), sp = d.risk && d.risk.spread;
  ok(sp && sp.top && sp.top.hi === 960 && sp.top.lo === 910 && sp.top.spread === 50 && sp.th === 30 && sp.specs.length === 1, '1 封存带 spread：960／910 价差 50、门槛 30、触发（实得 ' + JSON.stringify(sp && [sp.top, sp.th, sp.specs.length]) + '）');
  const r = WRK.fromSnapshot(d).spread, st = r && r.strip;
  ok(r && r.title === 'Φ20×12000 本周成交价（元/吨）' && r.cells.map(c => c.l + c.n).join() === '最高价960,最低价910,价差50', '2 一节标题与三格（实得 ' + JSON.stringify(r && [r.title, r.cells.map(c => c.l + c.n)]) + '）');
  ok(st && st.title === '同周同规格，业务经理之间报价差得多' && !/\d/.test(st.title) && st.cells.map(c => c.l + c.n).join() === '最高 FAKE_张一960,最低 FAKE_张二910,门槛30,价差（元/吨）50' && /本周成交 Φ20×12000 共 \d+ 笔/.test(st.label) && st.act === '看测算', '2b 提醒条：最高 名／最低 名／门槛、出处、看测算（实得 ' + JSON.stringify(st && [st.title, st.cells.map(c => c.l + c.n), st.label, st.act]) + '）');
  const r3 = WRK.fromSnapshot(seal(ordersOf(960, 950))).spread;
  ok(r3 && r3.cells.map(c => c.n).join() === '960,950,10' && r3.strip === null, '3 没触发：三格 960／950／10 在、提醒条不出（实得 ' + JSON.stringify(r3 && [r3.cells.map(c => c.n), r3.strip]) + '）');
  const only = WRK.fromSnapshot(seal(F.orders().concat([OUTM('X1', 'FAKE_张一', 5, 960)]))).spread;
  ok(only === null, '4 只有一位经理成交：整块不出（实得 ' + JSON.stringify(only) + '）');
  const old = doc(); delete old.risk.spread;
  ok(WRK.fromSnapshot(old).spread === null, '5 旧快照没 spread：不出');
  // 6 越权
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }, { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'u-bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' }, { _id: 'u-s', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true }];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.weekly_report_snap = [d]; S.orders = ordersOf(960, 910); S.plans = F.plans();
  const ai = load('cloudfunctions/ai/index.js');
  for (const o of ['o-s', 'o-bE']) { as(o); const x = await ai.main({ action: 'qLossRisk' }); ok(!x.ok && !/FAKE_|960|910/.test(JSON.stringify(x)), '6 ' + o + ' 被拒，返回里没有经理名与价');
  }
  for (const o of ['o-b', 'o-a']) { as(o); const x = await ai.main({ action: 'qLossRisk' }); ok(x.ok && x.data.spread && x.data.spread.cells.length === 3, '6b ' + o + ' 读得到价差一节'); }
  // 7 页面接线
  const V = require('../miniprogram/pages/report/weekrisk.js').view;
  as('o-b'); const full = (await ai.main({ action: 'qLossRisk' })).data, v = V(full);
  ok(v && v.sp && v.sp.title === 'Φ20×12000 本周成交价（元/吨）' && v.sp.strip && v.sp.strip[0].id === 'g12', '7 pages/report/weekrisk.view 带 sp＋提醒条');
  const wx = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/report/index.wxml'), 'utf8'), js = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/report/index.json'), 'utf8');
  // 2026-10-17：fd67a058 N17 经营报告 AI 建议置顶，把周报页的 remind-strip 提醒条并进置顶建议卡（report/aicards.js 取 rk.sp.strip[0] 出「价差」卡，按钮走 onSpreadAct）；
  //   改判：页里仍有价差一节（rk.sp），且用真实 view 出的 rk 喂 aicards.build 能出价差卡、动作是 spread，页面 js 把 spread 接到 onSpreadAct
  // 2026-11-05 问583：问566／569（858a79c04，台账问566「点击后问 AI 要自动生成文字并回答」）起看测算要带这张价差卡，原钉 onSpreadAct() 无参与口径冲突，改钉恰好 onSpreadAct(c) 且函数按卡标题拼问题；其余判据不动
  const AC = require('../miniprogram/pages/report/aicards.js'), pj = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/report/index.js'), 'utf8');
  const spc = (AC.build({ rk: v }) || []).find(c => c.id === 'spread');
  ok(/rk\.sp/.test(wx) && !!spc && spc.act === 'spread' && spc.title === v.sp.strip[0].title && /else if \(c\.act === 'spread'\) this\.onSpreadAct\(c\);/.test(pj) && /\n  onSpreadAct\(c\) \{[^\n]*\n    const t = c && c\.title \? String\(c\.title\)/.test(pj), '7b 周报页挂了价差一节，价差提醒进了置顶建议卡（N17）');
}
(async () => {
  console.log('\n【d1984】G12 业务经理价差');
  await suite();
  console.log(bad ? ('\n❌ d1984 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d1984 全部通过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
