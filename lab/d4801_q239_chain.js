// -*- coding: utf-8 -*-
// d4801 问239／235／236 整链（解题单、下笔前核、程序重答）：仓库、单位两个范围参数；到货收起止日；入库区间合计；三本账分开不相加；越权拒。先红（基线无 warehouse／unit 参数、到货只收单日）后绿。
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
      { _id: 'o1', code: 'SJTH-1', ticketNo: 'SJTH-202609-001', mode: 'out', voided: false, date: d(3), party: '甲客户有限公司', truck: '晋A11111', salesOpenid: 'o-bj', orgUnit: '公司领导', totalWeight: 30, items: [it(30, { truck: '晋A11111' })] },
      { _id: 'o2', code: 'SJTH-2', ticketNo: 'SJTH-202609-002', mode: 'out', voided: false, date: d(2), party: '乙客户有限公司', truck: '晋A22222', salesOpenid: 'o-bj', orgUnit: '公司领导', totalWeight: 20, items: [it(20, { truck: '晋A22222' })] },
      // 集采寄存账：出 12 吨、入 60 吨；本部寄存账：出 8 吨
      { _id: 'c1', code: 'JC-OUT1', mode: 'out', voided: false, date: d(2), stockOwner: '集采分公司', party: '集采客户', truck: '晋B11111', totalWeight: 12, items: [it(12, { truck: '晋B11111' })] },
      { _id: 'c2', code: 'JC-IN1', mode: 'in', voided: false, date: d(5), stockOwner: '集采分公司', warehouse: '闻喜一库', truck: '晋B22222', totalWeight: 60, items: [it(60)] },
      { _id: 'b1', code: 'BB-OUT1', mode: 'out', voided: false, date: d(2), stockOwner: '物资贸易总部', party: '本部客户', truck: '晋C11111', totalWeight: 8, items: [it(8, { truck: '晋C11111' })] }
    ];
  });
}
const txt = r => JSON.stringify(r);
async function ask(who, q, script) { mk(); as(who); const rec = {}; fake(script, rec); const r = await ai.main({ action: 'assistant', question: q }); return { r, t: txt(r) + '\n' + rec.seen.join('\n'), rec }; }

(async () => {
  const from = d(40), to = d(0);
  const show = (tag, x) => console.log('【' + tag + '】' + String(x.r && x.r.data && x.r.data.text || x.t).slice(0, 400).replace(/\n/g, ' | '));
  const T = x => String((x.r && x.r.data.text) || '') + '\n' + x.t;
  // ① 问「一共进了几车货」，模型却去查出库并答出库数 → 对象不符，程序补查到货重答
  let x = await ask('o-ad', '一共进了几车货，列出明细', [{ call: 'getOutbound', args: { from, to } }, { say: '一共出了 2 车、50.000 吨，已核对。' }, { say: '一共出了 2 车、50.000 吨，已核对。' }]);
  show('一共进了几车货', x);
  ok(/到货 3 车、190\.000 吨/.test(String(x.r.data.text || '')), '①对象不符 → 程序补查到货：3 车 190.000 吨');
  ok(!/已核对/.test(String(x.r.data.text || '')), '①最终文字不亮已核对');
  // ② 闻喜库入库多少车
  x = await ask('o-ad', '闻喜库入库多少车？列出明细', [{ call: 'getOutbound', args: { from, to } }, { call: 'getOutbound', args: { from, to } }, { say: '出了 50 吨。' }, { say: '出了 50 吨。' }]);
  show('闻喜库入库多少车？', x);
  ok(/到货 1 车、50\.000 吨/.test(String(x.r.data.text || '')) && /闻喜库/.test(String(x.r.data.text || '')) && /2026-09-01/.test(String(x.r.data.text || '')), '②闻喜库入库无时段：按本月、说明起止、1 车 50.000 吨');
  ok(!/SJTH-/.test(JSON.stringify(x.r.data.table || [])) && /RK-2/.test(JSON.stringify(x.r.data.table || [])), '②数格跟文字同源：是到货行不是模型错查的出库行');
  // ③ 我说的是闻喜库，截止到目前，一共出了多少货 → 累计起点＝首个数据日
  x = await ask('o-ad', '我说的是闻喜库，截止到目前，一共出了多少货', [{ call: 'getOutbound', args: { warehouse: '闻喜库' } }, { say: '闻喜库共出 2 车、50.000 吨。' }, { say: '闻喜库共出 2 车、50.000 吨。' }]);
  show('截止到目前出多少', x);
  ok(/50\.000/.test(T(x)) && /闻喜库/.test(T(x)), '③闻喜库累计出库 50.000 吨且标仓库');
  // ④ 集采问贸易分公司利润 → 拒
  x = await ask('o-jc', '贸易分公司进出多少利润多少', [{ say: '利润 1 万元。' }, { say: '利润 1 万元。' }]);
  show('集采问贸易分公司', x);
  ok(!/万元/.test(String(x.r.data.text || '')) || /看不了|只能看本单位/.test(T(x)), '④集采人看不到贸易分公司利润');
  // ⑤ 全公司进出多少：运维 → 三条各自一行不相加
  x = await ask('o-ad', '全公司出了多少', [{ call: 'getOutbound', args: { from, to, unit: '*' } }, { say: '共 70 吨。' }, { say: '共 70 吨。' }]);
  show('全公司出了多少', x);
  const tx = String(x.r.data.text || '');
  ok(!/70\.000/.test(tx) && /(贸易分公司|自营)/.test(tx) && /(集采分公司|集采)/.test(tx) && /50\.000/.test(tx) && /12\.000/.test(tx), '⑤全公司：回答文字本身就是三行、不相加');
  console.log(bad ? 'FAIL ' + bad : '全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('EXC', e && e.stack || e); process.exit(2); });
