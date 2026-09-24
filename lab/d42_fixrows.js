// ============ 演练四十二 · 按凭证订正单据（后台改数通道） ============
// 2026-09-02 用户：「小程序那边也是 35.14，得让库管改……你在后台改。」
// 又追一句：「等新主体迁移的时候难道让库管一笔笔录吗？」
//
// 所以这条通道不是给这一次事故写的补丁，是一条常设的、声明式的改数路。
// 这份演练盯五件事：
//   ① 真能把 35.14 改回 35.280，合计、销售额、车牌全跟着重算
//   ② 幂等——改完再跑一次零改动（否则每跑一次日志里多一条，看不出到底改没改）
//   ③ 试跑不写库（默认就是试跑，手滑跑一次不会动真账）
//   ④ 越权、已作废、已结算、行序对不上，四种情况都拦得住，且不留改一半的单
//   ⑤ 单价不许从这条路改（定价和结算各有各的状态机，绕过去会把已结算的账改花）
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

S.users = [
  { _id: 'u1', _openid: 'o-a', name: '运维', role: 'admin',  status: 'active' },
  { _id: 'u2', _openid: 'o-k', name: '张库管', role: 'keeper', status: 'active' },
  { _id: 'u3', _openid: 'o-b', name: '马超',  role: 'boss',   status: 'active' }
];
// 复刻线上那张错单：两行 Φ18×9000 被录成 35.14，三辆车挤在一个字段里，行级项目空着
function mkOrder(over) {
  return Object.assign({
    _id: 'o1', _openid: 'o-k', code: 'SJTH-202609-001', mode: 'out', channel: 'external',
    party: '陕西华欣创', truck: '晋M00343D 等 3 车', driver: '常建峰',
    date: '2026-09-01', voided: false, settleStatus: 'none', logs: [],
    items: [
      { spec: 'Φ18×12000', pieces: 15, weight: 36.000, salePrice: 3140, saleAmount: 113040.00, settled: false,
        truck: '晋M00343D', driver: '常建峰', projectName: '台头化工园区建设', projectAddress: '' },
      { spec: 'Φ18×9000', pieces: 14, weight: 35.14, salePrice: 3140, saleAmount: 110339.60, settled: false,
        truck: '晋M00343D', driver: '常建峰', projectName: '台头化工园区建设', projectAddress: '' },
      { spec: 'Φ18×9000', pieces: 14, weight: 35.14, salePrice: 3140, saleAmount: 110339.60, settled: false,
        truck: '晋M00343D', driver: '常建峰', projectName: '台头化工园区建设', projectAddress: '' }
    ],
    totalWeight: 106.28, totalPieces: 43, totalSale: 333719.20
  }, over || {});
}
const reset = () => { S.orders = [mkOrder()]; };
const P = { action: 'fixOrderRows', preset: 'FIX-20260902' };
const GO = Object.assign({ key: 'FIX-ROWS-GO' }, P);

(async () => {
  console.log('\n【d42】按凭证订正单据');

  console.log('\n① 越权：这条路只给运维');
  reset();
  for (const [who, tag] of [['o-k', '库管'], ['o-b', '领导']]) {
    const r = await call(who, GO);
    ok(r && r.ok === false, tag + '调不动　→ ' + (r && r.msg));
  }
  ok(S.orders[0].items[1].weight === 35.14, '被拒之后一个字没改');

  console.log('\n② 试跑：默认只报不写');
  reset();
  let r = await call('o-a', P);
  ok(r.ok && r.data.mode === 'dry-run', '不带口令就是试跑');
  ok(r.data.changedOrders === 1, '报出 1 张单要改');
  ok(S.orders[0].items[1].weight === 35.14, '库里一个字没动');
  const rep = r.data.report.find(x => x.code === 'SJTH-202609-001');
  ok(!!rep.changes.find(c => c.row === 2 && c.field === 'weight' && c.to === 35.28),
     '报告里写清了第 2 行吨数 35.14→35.28');
  ok(!!rep.changes.find(c => c.field === 'totalWeight' && c.to === 106.56), '合计会变成 106.560');

  console.log('\n③ 真写：数、合计、车牌、项目一起对上盖章单');
  r = await call('o-a', GO);
  ok(r.ok && r.data.mode === 'written', '带口令才真写');
  const o = S.orders[0];
  ok(o.items[1].weight === 35.28 && o.items[2].weight === 35.28, '两行 Φ18×9000 都回到 35.280');
  ok(o.totalWeight === 106.56, '合计吨数 106.560（盖章单：43 件 106.560 吨）');
  ok(o.totalPieces === 43, '合计件数 43');
  // 吨数一改，销售额必须跟着重算——这是最容易漏的一处：数对了、钱还停在旧吨数上
  ok(o.items[1].saleAmount === Number((35.28 * 3140).toFixed(2)), '第 2 行销售额跟着吨数重算了');
  ok(o.totalSale === Number((36 * 3140 + 35.28 * 3140 * 2).toFixed(2)), '单头销售额也重算了');
  ok(o.items[1].truck === '晋L52480' && o.items[2].truck === '晋LC1554', '车牌按行拆开了');
  ok(o.items[1].driver === '崔明明' && o.items[2].driver === '张志峰', '司机也按行落');
  ok(o.truck === '晋M00343D 等 3 车', '单头仍写「等 3 车」——它只是列表代表值，逐行的才是权威');
  ok(o.items[0].projectName === '马西乡道路建设' && o.items[1].projectName === '选煤厂建设项目',
     '行级项目按盖章单填，一行一个，不跨行照抄');
  ok(o.items[1].projectAddress === '晋城市沁水县龙港镇瓦窑坡', '工地地址也落到行上');
  ok((o.logs || []).some(l => l.act === '按凭证订正单据' && /盖章/.test(l.note || '')),
     '留痕写明了依据是哪张盖章件');

  console.log('\n④ 幂等：再跑一次零改动');
  const logsBefore = o.logs.length;
  r = await call('o-a', GO);
  ok(r.ok && r.data.changedOrders === 0, '第二次跑：0 张单要改');
  ok(S.orders[0].logs.length === logsBefore, '没有再记一条日志（否则看不出到底改没改）');

  console.log('\n⑤ 行序对不上 → 整张单不动，不留改一半的');
  S.orders = [mkOrder({ items: mkOrder().items.slice().reverse() })];
  r = await call('o-a', GO);
  const bad1 = r.data.report.find(x => x.code === 'SJTH-202609-001');
  ok(bad1 && bad1.ok === false && /规格对不上/.test(bad1.why), '规格暗号对不上就拒绝　→ ' + (bad1 && bad1.why));
  ok(S.orders[0].items.every(it => it.projectName === '台头化工园区建设'), '一个字段都没动');

  console.log('\n⑥ 已作废、已结算：只报不改，走撤销结算那条正路');
  S.orders = [mkOrder({ voided: true })];
  r = await call('o-a', GO);
  ok(/作废/.test(r.data.report[0].why), '已作废的单拒绝　→ ' + r.data.report[0].why);
  S.orders = [mkOrder({ settleStatus: 'settled' })];
  r = await call('o-a', GO);
  // 拒绝文案 09-10 起改成「采购结算（settled），先撤销结算再订正…」，不再含「已结算」三个字；认「结算」即可
  ok(/结算/.test(r.data.report[0].why), '已结算的单拒绝　→ ' + r.data.report[0].why);
  ok(S.orders[0].items[1].weight === 35.14, '拒绝之后没动数');
  const it = mkOrder(); it.items[1].settled = true;
  S.orders = [it];
  r = await call('o-a', GO);
  ok(/已结算/.test(r.data.report[0].why), '单据没结算但有行结算了，照样拒绝');
  // 销售结算单已经开给客户了：那张单上的吨数和金额在人家手里，
  // 这条通道再改就是把已经交出去的数字悄悄换掉（2026-09-02 自查补上的口子）。
  S.orders = [mkOrder({ saleSettleStatus: 'settled', saleSettleNo: 'XS-202609-003' })];
  r = await call('o-a', GO);
  ok(/已开销售结算单/.test(r.data.report[0].why), '已开销售结算单的拒绝　→ ' + r.data.report[0].why);
  ok(S.orders[0].items[1].weight === 35.14, '拒绝之后一个吨数都没动');

  console.log('\n⑦ 单价不许从这条路改');
  reset();
  r = await call('o-a', { action: 'fixOrderRows', key: 'FIX-ROWS-GO', patches: [
    { code: 'SJTH-202609-001', why: '试图改价',
      rows: [{ i: 0, expect: { spec: 'Φ18×12000' }, set: { salePrice: 9999, costPrice: 1 } }] }
  ] });
  ok(r.ok && S.orders[0].items[0].salePrice === 3140, '销售单价纹丝不动——白名单外的字段直接不认');
  ok(r.data.changedFields === 0, '也不谎报改了几处');

  console.log('\n⑧ 单号不存在 / 重号：说清楚，不瞎猜');
  S.orders = [];
  r = await call('o-a', GO);
  ok(/没有这张单/.test(r.data.report[0].why), '库里没有就直说　→ ' + r.data.report[0].why);
  S.orders = [mkOrder({ _id: 'a' }), mkOrder({ _id: 'b' })];
  r = await call('o-a', GO);
  ok(/多张单/.test(r.data.report[0].why), '同号多张 → 交人工，不自己挑一张改');

  console.log(bad ? '\n结果：' + bad + ' 条不通过' : '\n结果：全部通过');
  process.exit(bad ? 1 : 0);
})();
