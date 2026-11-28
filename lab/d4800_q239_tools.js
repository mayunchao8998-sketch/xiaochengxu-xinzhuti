// -*- coding: utf-8 -*-
// d4800 问235／237／239 工具层：仓库、单位两个范围参数；到货收起止日；入库区间合计；三本账分开不相加；越权拒。先红（基线无 warehouse／unit 参数、到货只收单日）后绿。
const { ai, asst, S, as, d, seed, fake } = require('./d2050_common');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const U = (id, name, role, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: name, role: role, status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }, extra || {});
const it = (w, extra) => Object.assign({ spec: 'Φ16×9000', weight: w, pieces: 1, salePrice: 3300, saleAmount: w * 3300, costPrice: 3000, costAmount: w * 3000 }, extra || {});
function mk() {
  seed(S2 => {
    S2.users.push(U('ad', '运维', 'admin'), U('jc', '集采业务', 'sales', { orgUnit: '集采分公司' }), U('bj', '领导甲', 'boss', { orgUnit: '公司领导' }));
    S2.orders = [
      { _id: 'i1', code: 'RK-1', mode: 'in', voided: false, date: d(30), warehouse: '闻喜一库', truck: '晋M00001', verified: true, items: [it(100)], totalWeight: 100 },
      { _id: 'i2', code: 'RK-2', mode: 'in', voided: false, date: d(10), warehouse: '闻喜承岳库', truck: '晋M00002', verified: true, items: [it(50)], totalWeight: 50 },
      { _id: 'i3', code: 'RK-3', mode: 'in', voided: false, date: d(9), warehouse: '太原库', truck: '晋M00003', verified: true, items: [it(40)], totalWeight: 40 },
      { _id: 'o1', code: 'SJTH-1', ticketNo: 'SJTH-202609-001', mode: 'out', wxStatus: 'done', voided: false, date: d(3), party: '甲客户有限公司', truck: '晋A11111', salesOpenid: 'o-bj', orgUnit: '公司领导', totalWeight: 30, items: [it(30, { truck: '晋A11111' })] },
      { _id: 'o2', code: 'SJTH-2', ticketNo: 'SJTH-202609-002', mode: 'out', wxStatus: 'done', voided: false, date: d(2), party: '乙客户有限公司', truck: '晋A22222', salesOpenid: 'o-bj', orgUnit: '公司领导', totalWeight: 20, items: [it(20, { truck: '晋A22222' })] },
      // 集采寄存账：出 12 吨、入 60 吨；本部寄存账：出 8 吨
      { _id: 'c1', code: 'JC-OUT1', mode: 'out', wxStatus: 'done', voided: false, date: d(2), stockOwner: '集采分公司', salesOpenid: 'o-jc', party: '集采客户', truck: '晋B11111', totalWeight: 12, items: [it(12, { truck: '晋B11111' })] },
      { _id: 'c2', code: 'JC-IN1', mode: 'in', voided: false, date: d(5), stockOwner: '集采分公司', salesOpenid: 'o-jc', warehouse: '闻喜一库', truck: '晋B22222', totalWeight: 60, items: [it(60)] },
      { _id: 'b1', code: 'BB-OUT1', mode: 'out', wxStatus: 'done', voided: false, date: d(2), stockOwner: '物资贸易总部', party: '本部客户', truck: '晋C11111', totalWeight: 8, items: [it(8, { truck: '晋C11111' })] }
    ];
  });
}
const txt = r => JSON.stringify(r);
async function ask(who, q, script) { mk(); as(who); const rec = {}; fake(script, rec); const r = await ai.main({ action: 'assistant', question: q }); return { r, t: txt(r) + '\n' + rec.seen.join('\n'), rec }; }
(async () => {
  const from = d(40), to = d(0);
  // ① 出库按仓库：出库单不填仓库＝闻喜库；问闻喜库＝2 车 50 吨；问太原库＝0（没有）
  let x = await ask('o-ad', '闻喜库出了多少货', [{ call: 'getOutbound', args: { from, to, warehouse: '闻喜库' } }, { say: '闻喜库共出库 2 车、50.000 吨。' }]);
  ok(/2 车/.test(x.t) && /50\.000/.test(x.t) && /闻喜库/.test(x.t), '①出库 warehouse=闻喜库：2 车 50.000 吨且开头标仓库');
  x = await ask('o-ad', '太原库出了多少货', [{ call: 'getOutbound', args: { from, to, warehouse: '太原库' } }, { say: '没有出库。' }]);
  ok(/没查到符合条件的数据/.test(x.t) && !/50\.000/.test(x.t), '①出库 warehouse=太原库：没有，不会落回全仓');   // 单工具答复现由程序直接用工具原话（empty-direct），不再经模型说「没有出库」
  // ② 到货收起止日、仓库：闻喜库（闻喜一库＋闻喜承岳库）150 吨 2 车；不限仓库 3 车 190 吨
  x = await ask('o-ad', '闻喜库一共进了几车', [{ call: 'getArrivals', args: { from, to, warehouse: '闻喜库' } }, { say: '闻喜库 2 车。' }]);
  ok(/到货 2 车、150\.000 吨/.test(x.t), '②到货 from/to＋warehouse：2 车 150.000 吨');
  x = await ask('o-ad', '一共进了几车，列出明细', [{ call: 'getArrivals', args: { from, to } }, { say: '3 车。' }]);
  { const tb = ((x.r.data || {}).table || []); const sum = tb.reduce((a, r) => a + Number(String(r['吨'] || 0).replace(/,/g, '')), 0);   // 问412 数格口径：回答文字由模型成文，数以工具表为准——3 行、合计 190.000
    ok(tb.length === 3 && Math.abs(sum - 190) < 1e-9 && /3 车/.test(x.t), '②到货区间不限仓库：3 车 190.000 吨（工具表 3 行合计 190.000）'); }
  // ③ 入库批次：区间合计由程序算
  x = await ask('o-ad', '闻喜库今年进了多少', [{ call: 'getInboundBatches', args: {} }, { call: 'getInboundBatches', args: { from, to, warehouse: '闻喜库', n: 1 } }, { say: '共 2 车。' }]);
  ok(/入库共 2 车、150\.000 吨/.test(x.t), '③入库批次带区间合计 2 车 150.000 吨');
  // ④ 单位三本账：全公司分三行、不相加
  x = await ask('o-ad', '全公司出了多少货', [{ call: 'getOutbound', args: { from, to, unit: '全公司' } }, { say: '见下。' }]);
  ok(/(贸易分公司|自营)：[^\n]*?50\.000/.test(x.t) && /(集采分公司|集采)：[^\n]*?12\.000/.test(x.t) && /(物资贸易总部|本部)：[^\n]*?8\.000/.test(x.t), '④全公司：三行各自 50／12／8 吨');
  ok(!/70\.000/.test(x.t), '④三本账不相加（没有 70.000）');
  ok(/销售额 3\.960 万元/.test((x.t.match(/集采分公司：[^\\]*/) || [''])[0]), '④集采带钱数：问449 集采资金照本部放开，12 吨×3,300 元＝3.960 万元');
  // ⑤ 越权：集采的人问贸易分公司、问本部，一律拒
  x = await ask('o-jc', '贸易分公司出了多少货', [{ call: 'getOutbound', args: { from, to, unit: '贸易分公司' } }, { say: '好。' }]);
  ok(/看不了/.test(x.t) && !/50\.000/.test(x.t), '⑤集采业务问贸易分公司：拒');
  x = await ask('o-jc', '集采分公司出了多少货', [{ call: 'getOutbound', args: { from, to, unit: '集采分公司' } }, { say: '好。' }]);
  ok(/12\.000/.test(x.t) && /销售额 3\.960 万元/.test(x.t) && !/没查到符合条件/.test(x.t), '⑤集采业务问本单位：查到本单位出库 12 吨、销售额 3.960 万元（问449 放开）');
  { const x2 = await ask('o-jc', '集采分公司出了多少货', [{ call: 'getOutbound', args: { from, to } }, { say: '好。' }]);   // 问495 d4870：不带 unit＝本单位，回包须与带本单位 unit 逐字一致
    const tb = r => JSON.stringify(((r.r.data || {}).table || []));
    ok(tb(x2) === tb(x) && /12\.000/.test(x2.t) && (x2.r.data || {}).text === (x.r.data || {}).text, '⑤集采业务不带 unit ＝ 带本单位 unit：表和文字逐字一致'); }
  console.log(bad ? 'FAIL ' + bad : '全部通过');
  process.exit(bad ? 1 : 0);
})();
