// -*- coding: utf-8 -*-
// 问1169-②（审核裁 A，11-21）：问1201 用户令「三本账功能一致、都带价」取代问199戊7「本部领导不给 unitCost」。
// 断言：三家的领导（贸易分公司＝自营账、集采、本部）在同一状态（每本账放同样一张已结算入库单）下，
//   unitCost 逐规格逐项相等（吨、成本、已定价吨）；自营给价则本部、集采不得为 null；点别家账一律拒。
// 反证：①取到别家账成本必红（把本部领导账本改成自营）②把 stockOwner 过滤加回去（只算自营）必红。
// 集采不戴 _cs_nomoney_on 垫片（现行规则 noMoney=false）。
const fs = require('fs'), cp = require('child_process');
// 反证模式：父进程带 D7995_MUT 重跑本演练，加载 api/index.js 前把源码改坏一处，本演练的断言必须变红
const MUTS = {
  foreign: ["const bkUC = bookOfMe(me);", "const bkUC = '';"],   // 取到别家（自营）账的成本
  ownerfilter: ["PRICE.stockRemain(list, ps, cut, bkUC)", "PRICE.stockRemain(list.filter(function (o) { return !o.stockOwner; }), ps, cut, bkUC)"]   // 把「寄存货不进层」的 stockOwner 过滤加回去
};
if (process.env.D7995_MUT) {
  const m = MUTS[process.env.D7995_MUT], rf = fs.readFileSync;
  fs.readFileSync = function (f) { const r = rf.apply(this, arguments); if (typeof f === 'string' && /cloudfunctions[\\/]api[\\/]index\.js$/.test(f)) { const t = String(r); if (t.indexOf(m[0]) < 0) throw new Error('反证锚点不在：' + m[0]); return t.split(m[0]).join(m[1]); } return r; };
}
const C = require('./v15chain');
const { S, ok, call, seed, sentReset } = C;
const SPEC = 'Φ16×12000';
const JC = '集采分公司', BB = '物资贸易总部', TR = '贸易分公司';
const inb = (id, ow, w, price) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: '2026-09-01', voided: false, verified: true, settleStatus: 'settled', truck: 'FAKE_车' + id, party: 'FAKE_钢厂',
  items: [{ spec: SPEC, grade: 'HRB400E', weight: w, pieces: 5, settled: true, costPrice: price, costAmount: w * price }], totalWeight: w, totalCost: w * price }, ow ? { stockOwner: ow } : {});
(async () => {
  console.log('\n【d7995】三家领导看本账成本：逐项等于自营同算法');
  seed(function (X) {
    X.orders = [inb('S1', '', 10, 3000), inb('J1', JC, 20, 3000), inb('B1', BB, 30, 3000)];
    [['JCb', JC], ['BBb', BB], ['TRb', TR]].forEach(function (d, i) {
      const oid = 'FAKE_' + d[0];
      X.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (70 + i), role: 'boss', status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: d[1] });
      C.ROLE_OF[oid] = 'boss'; C.NAME_OF[oid] = 'FAKE_人' + (70 + i);
    });
  });
  sentReset();
  const uc = async who => { const r = await call(who, { action: 'qBoot' }); return { r, u: r.ok && r.data && r.data.unitCost }; };
  const tr = await uc('FAKE_TRb'), jc = await uc('FAKE_JCb'), bb = await uc('FAKE_BBb');
  //console.log('DBG', JSON.stringify(tr.u && tr.u.rem && tr.u.rem.all), JSON.stringify(bb.u && bb.u.rem && bb.u.rem.all));
  const row = x => x && x.rem && x.rem.all && x.rem.all[SPEC];
  const rt = row(tr.u);
  ok(!!rt && rt.weight === 10 && rt.cost === 30000, '自营基准（贸易分公司领导）：在库 10 吨、成本 30000');
  [['集采', jc, 20], ['本部', bb, 30]].forEach(([nm, x, w]) => {
    const rb = row(x.u);
    ok(!!x.u, nm + '领导看本账：unitCost 不为 null（自营给价，本账不得置空）');
    ok(!!rb && rb.weight === w && rb.cost === w * 3000 && rb.pricedW === w, nm + '领导 unitCost＝本账自己的 FIFO 成本（' + w + ' 吨 × 3000），不是别家账的数');
    ok(!!rb && rb.sealAvg === rt.sealAvg && ['over', 'estN', 'noPriceN', 'unpricedW'].every(k => rb[k] === rt[k]), nm + '领导 unitCost 的均价与估价项与自营同状态逐项相等（同一算法）');
    ok(x.u && x.u.kpi && x.u.kpi.endW === w && x.u.kpi.beginW === w, nm + '领导 kpi 在库吨＝本账 ' + w + ' 吨');
  });
  // 点别家账一律拒
  for (const [who, nm, bks] of [['FAKE_BBb', '本部领导', ['self', JC]], ['FAKE_JCb', '集采领导', ['self', BB]]]) {
    for (const bk of bks) { const r = await call(who, { action: 'qBoot', book: bk }); ok(r.ok === false, nm + '点别家账 ' + bk + '：拒'); }
  }
  if (!process.env.D7995_MUT) {
    for (const m of Object.keys(MUTS)) {
      const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D7995_MUT: m }), encoding: 'utf8', timeout: 120000 });
      ok(r.status !== 0 && /❌/.test(r.stdout || ''), '反证 ' + m + '：源码改坏后本演练必红（退出码 ' + r.status + '）');
    }
  }
  C.finish('d7995');
})();
