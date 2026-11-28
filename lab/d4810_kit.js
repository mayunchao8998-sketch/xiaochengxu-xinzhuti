// -*- coding: utf-8 -*-
// d4810 系列共用：播种和问答桩（拷自 d4801，不改 d4801）
const { ai, asst, S, as, d, seed, fake } = require('./d2050_common');
const U = (id, name, role, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: name, role: role, status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }, extra || {});
const it = (w, extra) => Object.assign({ spec: 'Φ16×9000', weight: w, pieces: 1, salePrice: 3300, saleAmount: w * 3300, costPrice: 3000, costAmount: w * 3000 }, extra || {});
function mk() {
  seed(S2 => {
    S2.users.push(U('ad', '运维', 'admin'), U('jc', '集采业务', 'sales', { orgUnit: '集采分公司' }), U('bj', '领导甲', 'boss', { orgUnit: '公司领导' }), U('bb', '本部业务', 'sales', { orgUnit: '物资贸易总部' }), U('my', '贸易业务', 'sales', { orgUnit: '贸易分公司' }));
    S2.orders = [
      { _id: 'i1', code: 'RK-1', mode: 'in', voided: false, date: d(30), warehouse: '闻喜一库', truck: '晋M00001', verified: true, items: [it(100)], totalWeight: 100 },
      { _id: 'i2', code: 'RK-2', mode: 'in', voided: false, date: d(10), warehouse: '闻喜承岳库', truck: '晋M00002', verified: true, items: [it(50)], totalWeight: 50 },
      { _id: 'i3', code: 'RK-3', mode: 'in', voided: false, date: d(9), warehouse: '太原库', truck: '晋M00003', verified: true, items: [it(40)], totalWeight: 40 },
      { _id: 'o1', code: 'SJTH-1', ticketNo: 'SJTH-202609-001', mode: 'out', voided: false, date: d(3), party: '甲客户有限公司', truck: '晋A11111', salesOpenid: 'o-bj', orgUnit: '公司领导', totalWeight: 30, items: [it(30, { truck: '晋A11111' })] },
      { _id: 'o2', code: 'SJTH-2', ticketNo: 'SJTH-202609-002', mode: 'out', voided: false, date: d(2), party: '乙客户有限公司', truck: '晋A22222', salesOpenid: 'o-bj', orgUnit: '公司领导', totalWeight: 20, items: [it(20, { truck: '晋A22222' })] },
      // 集采寄存账：出 12 吨、入 60 吨；本部寄存账：出 8 吨
      { _id: 'c1', code: 'JC-OUT1', mode: 'out', voided: false, salesOpenid: 'o-jc', date: d(2), stockOwner: '集采分公司', party: '集采客户', truck: '晋B11111', totalWeight: 12, items: [it(12, { truck: '晋B11111' })] },
      { _id: 'c2', code: 'JC-IN1', mode: 'in', voided: false, date: d(5), stockOwner: '集采分公司', warehouse: '闻喜一库', truck: '晋B22222', totalWeight: 60, items: [it(60)] },
      { _id: 'b1', code: 'BB-OUT1', mode: 'out', voided: false, salesOpenid: 'o-bb', date: d(2), stockOwner: '物资贸易总部', party: '本部客户', truck: '晋C11111', totalWeight: 8, items: [it(8, { truck: '晋C11111' })] }
    ];
  });
}
const txt = r => JSON.stringify(r);
async function ask(who, q, script) { mk(); as(who); const rec = {}; fake(script, rec); const r = await ai.main({ action: 'assistant', question: q }); return { r, t: txt(r) + '\n' + rec.seen.join('\n'), rec }; }

module.exports = { ai, asst, S, as, d, seed, fake, mk, ask, txt, U, it };
