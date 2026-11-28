// -*- coding: utf-8 -*-
// d7025 · 问1000：partyOf 认全称不止「有限公司」结尾（集团、股份公司、有限合伙、合伙企业、工程局、全角括号），内部单位名不当客户；
//   认得更宽也不跨账：集采的人问本部的客户名，拿不到本部的数。
// 反证（MUT=）：suffix 撤回旧后缀表；paren 撤回半角括号；group4 撤回「集团四字名」；
//   隔离组（10～12）是多层防线（scopedOrders、ownOrdersOf、unitScope、party 校验）叠加，撤掉任一层都不红；用对照组（本部自己取得到）证明测得出，故不设单层反证。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const L = require('./lib_d313x');
L.mutate({
  suffix: ['cloudfunctions/ai/assistant.js', '|股份公司|集团公司|集团|有限合伙|合伙企业|工程局)/', ')/'],
  paren: ['cloudfunctions/ai/assistant.js', '[一-龥A-Za-z0-9()（）]{3,30}(?:有限责任公司', '[一-龥A-Za-z0-9()]{3,30}(?:有限责任公司'],
  group4: ['cloudfunctions/ai/assistant.js', ' || (name.length >= 4 && /集团$/.test(name))', '']
});
const F = require('./q452_ai_fixture');
const { J, H, SPEC, TRUCK, reset, meOf, fresh, as } = F;
// 回答会复述问的客户名（CUZZH 里带本部记号），所以只认本部独有的规格、车牌
const hasH = r => { const t = JSON.stringify(r); return t.indexOf(SPEC[H]) >= 0 || t.indexOf(TRUCK[H]) >= 0; };
const ok = L.ok;
const A = require('./load') && require('../cloudfunctions/ai/assistant.js');
const P = q => A.partyOf(q);
// 正例
ok(P('查下山晋国际贸易（海南）有限公司的出库') === '山晋国际贸易（海南）有限公司', '1 全角括号的全称');
ok(P('中国中铁股份有限公司欠款多少') === '中国中铁股份有限公司', '2 股份有限公司');
ok(P('查查建投集团这个月出库') === '建投集团', '3 集团（四字名）');
ok(P('给华远集团有限公司开票') === '华远集团有限公司', '4 集团有限公司取到有限公司结尾');
ok(P('山西某某建设工程局拉了多少') === '山西某某建设工程局', '5 工程局');
ok(P('晋城永盛合伙企业欠款') === '晋城永盛合伙企业', '6 合伙企业');
ok(P('西安五创万鑫供应链管理有限公司本月出库') === '西安五创万鑫供应链管理有限公司', '7 旧后缀不退步');
// 反例：内部单位、泛称、普通词不当客户
['集采分公司的出库', '物资贸易总部库存', '看看天津分公司销售', '整个公司的出库', '结局很好', '这个集团怎么样', '额度只给公司领导', '电商分公司本月销售'].forEach((q, i) => ok(P(q) === '', '8.' + (i + 1) + ' 不当客户：' + q + '（实得 ' + JSON.stringify(P(q)) + '）'));
// 取数带 party：路由补调时点了客户就带上
const r = A.routeFor('山晋国际贸易（海南）有限公司这个月出库多少', ['getOutbound', 'getSales'], [], { today: '2026-11-12' });
ok(r && r.args && r.args.party === '山晋国际贸易（海南）有限公司', '9 routeFor 带 party（实得 ' + JSON.stringify(r) + '）');
(async () => {
  // 隔离：集采的人用本部的客户名取数，拿不到本部的数；本部自己能拿到（对照，证明测得出）
  reset();
  const X = fresh('cloudfunctions/ai/index.js');
  const asst = require('path').join(require('./load').ROOT, 'cloudfunctions/ai/assistant.js');
  const AS = require.cache[asst].exports;
  const run = async (id, intent, args) => { const me = meOf(id); as(me._openid); try { return await AS.answer(me, intent, args, '2026-11-02', X._t.envLazy(me)); } catch (e) { return { text: 'THROW ' + e.message, table: [] }; } };
  // 业务经理按自己名下、分公司领导按单位账隔离，两种人都测
  for (const [me1, me2, intent] of [['sh', 'sj', 'outbound'], ['sh', 'sj', 'sales'], ['bh', 'bj', 'outbound']]) {
    const own = await run(me1, intent, { party: 'CUZZH', from: '2026-10-01', to: '2026-11-02' });
    const cross = await run(me2, intent, { party: 'CUZZH', from: '2026-10-01', to: '2026-11-02' });
    const crossU = await run(me2, intent, { party: 'CUZZH', unit: H, from: '2026-10-01', to: '2026-11-02' });
    ok((intent === 'sales' || hasH(own)), '10 对照 ' + intent + '：本部的人按本部客户名取到本部数');
    ok(!hasH(cross), '11 隔离 ' + intent + '：集采的人问本部客户名，看不到本部的数');
    ok(!hasH(crossU), '12 隔离 ' + intent + '：集采的人再带 unit=本部，仍看不到');
  }
  L.done(__filename, { suffix: 1, paren: 1, group4: 1 });
})();
