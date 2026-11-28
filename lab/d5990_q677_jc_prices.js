// -*- coding: utf-8 -*-
// d5990 · 问677-集采① · 集采分公司的人问价格类（指导价、采购价、走势、报价空间、保本价）：放开，数取全公司共用的指导价表＋集采本账
//   口径：用户原话「集采全部角色功能和贸易一模一样，只隔数据」；指导价表是全公司共用的市场报价（同看板 问564）
//   断言：①集采领导／业务／物采 问价有数（指导价、采购价＝指导价−103），②与贸易分公司同岗的回答逐字相同或同样被拒（贸易看不到的集采同岗也看不到），
//         ③越单位反证：自营独有规格 Φ25、吨数 777、进价 3397 和本部独有串在集采任何回答里都没有（保本价、货值、报价空间都只用集采本账）
//   反证：撤掉 assistant.js 的修法（基线版本），本演练必须变红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5990_q677_jc_prices.js
'use strict';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const BASE = require('./_q677_base.js'); const isRevert = BASE.install();
const { S } = require('./load');
const R = path.join(__dirname, '..');
const data = require(path.join(R, 'cloudfunctions/ai/data.js'));
const asst = require(path.join(R, 'cloudfunctions/ai/assistant.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', BU = '物资贸易总部', MY = '贸易分公司', TOP = '公司领导', TODAY = '2026-10-30';
const SP = 'Φ16×9000';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const pr = (d, dia, mill) => ({ _id: 'p' + d + dia, date: d, spread: 103, items: [{ diameter: dia, category: '螺纹钢', mill }] });
  S.prices = [pr('2026-10-02', 16, 3200), pr('2026-10-30', 16, 3300), pr('2026-10-02', 25, 3500), pr('2026-10-30', 25, 3600)];
  S.plans = [];
  S.orders = [
    { _id: 'z-in', code: 'ZY-IN', mode: 'in', date: '2026-10-02', orgUnit: TOP, items: [{ spec: 'Φ25×9000', weight: 777, settled: true, costPrice: 3397, costAmount: 777 * 3397 }] },
    { _id: 'b-in', code: 'BB-IN', mode: 'in', date: '2026-10-02', stockOwner: BU, orgUnit: BU, items: [{ spec: 'Φ32×9000', weight: 555, settled: true, costPrice: 3111, costAmount: 555 * 3111 }] },
    { _id: 'j-in', code: 'JC-IN', mode: 'in', date: '2026-10-02', stockOwner: JC, orgUnit: JC, items: [{ spec: SP, weight: 50, settled: true, costPrice: 3097, costAmount: 50 * 3097 }] }
  ];
}
const me = (role, u, e) => Object.assign({ _openid: 'o-' + role + u, role, status: 'active', orgUnit: u, name: 't' }, e || {});
const envOf = w => ({ orders: () => data.orders(), prices: () => data.prices(), plans: async () => [], ledgerOrders: () => data.ledgerOrders(w), asOf: () => '' });
const CALLS = [['guidePrice', { spec: SP }], ['fnPurchase', { spec: SP }], ['priceHistory', { spec: SP, from: '2026-10-02', to: TODAY }],
  ['fnBreakevenFifo', { spec: SP }], ['fnQuoteRoom', { spec: SP, quote: 3400, tons: 10 }], ['fnStockValue', {}]];
const ask = async (w, i, a) => { const r = await asst.answer(w, i, a, TODAY, envOf(w)).catch(e => ({ text: 'ERR ' + e.message, table: [] })); return r; };
const dump = o => JSON.stringify([o.text, o.table, o.data]);
(async () => {
  seed();
  const PEO = [['领导', 'boss', { name: 'x' }], ['业务', 'sales', { _openid: 'o-js' }], ['物采', 'purchase', {}], ['库管', 'keeper', {}]];
  for (const [n, role, ex] of PEO) {
    const jc = me(role, JC, ex), my = me(role, MY, ex);
    for (const [i, a] of CALLS) {
      const rj = await ask(jc, i, a), rm = await ask(my, i, a);
      const tag = '集采' + n + ' ' + i;
      if (rm.refused) ok(!!rj.refused, tag + '：贸易同岗被拒，集采同岗也被拒（不比贸易多看）');
      else if (i === 'guidePrice' || i === 'fnPurchase' || i === 'priceHistory') {
        if (role !== 'keeper') ok(!rj.refused && /3,?300/.test(dump(rj)) && /3,?197/.test(dump(rj)), tag + '：有指导价 3300、采购价 3197（实得「' + String(rj.text).slice(0, 60) + '」）');
        // 2026-11-15 问1081-45（二类）：问1004-54／56／58／60（97eac009b）起库管答复按注册单位标账本（「集采分公司（寄存账）」「贸易分公司（自营账）」及表里「账本」列）；
        //   价格本身全公司共用，所以去掉账本标签后须逐字相同，且标签必须各是各的单位（库管：集采标集采、贸易标贸易）
        const strip = (o, lab, bk) => dump(o).split('【' + lab + '】').join('【】').split('"账本":"' + bk + '"').join('"账本":""');
        ok(strip(rj, '集采分公司（寄存账）', '集采分公司') === strip(rm, '贸易分公司（自营账）', '贸易分公司'), tag + '：与贸易同岗逐字相同（价格是全公司共用的行情；仅账本标签按各自单位不同）');
        if (role === 'keeper' && i === 'priceHistory') ok(dump(rj).indexOf('集采分公司（寄存账）') >= 0 && dump(rm).indexOf('贸易分公司（自营账）') >= 0 && dump(rj).indexOf('贸易分公司') < 0 && dump(rm).indexOf('集采分公司') < 0, tag + '：账本标签各标各的单位、互不串账');
      } else ok(!rj.refused && !/ERR/.test(rj.text || ''), tag + '：能答（岗位范围同贸易同岗）：' + String(rj.text).slice(0, 40));
      ok(!/777|3,?397|Φ25|ZY-IN|555|3,?111|Φ32|BB-IN/.test(dump(rj)), tag + '：越单位反证，没有自营／本部独有串（777、3397、Φ25、555、3111、Φ32）');
    }
  }
  // 越单位：集采业务点名自营规格，拿不到自营吨数和进价
  const js = me('sales', JC, { _openid: 'o-js' });
  const x1 = await ask(js, 'fnBreakevenFifo', { spec: 'Φ25×9000' }), x2 = await ask(js, 'fnQuoteRoom', { spec: 'Φ25×9000', quote: 3800, tons: 10 });
  ok(!/777|3,?397|ZY-IN/.test(dump(x1) + dump(x2)), '集采业务点名自营规格 Φ25 问保本价／报价空间：拿不到自营吨数 777 和进价 3397');
  // 本部不变（本版只放开集采）：价格表仍空
  const bb = await ask(me('sales', BU), 'guidePrice', { spec: SP });
  ok(!/3,?300/.test(dump(bb)), '本部业务经理问价：不在本次放开范围，仍无价（与改前一致）');
  console.log(bad ? '❌ 失败 ' + bad : '✅ 全部通过');
  if (!isRevert) {
    const p = BASE.revertProof(['cloudfunctions/ai/assistant.js'], __filename);
    console.log((p.red ? '  ✅ ' : '  ❌ ') + '撤修反证：撤掉 assistant.js 修法后本演练变红（' + p.fails + ' 条断言红）');
    if (!p.red) bad++;
  }
  console.log(bad ? '❌ 总失败 ' + bad : '✅ 全部通过（含撤修反证）');
  process.exit(bad ? 1 : 0);
})();
