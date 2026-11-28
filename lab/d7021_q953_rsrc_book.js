// -*- coding: utf-8 -*-
// d7021 问953 隔离：点名问集采账（入口点名 _lv／工具自带 unit 参数）时，出处 csrc／行出处 rsrc／版本条只认当前账本的单，不再匹配调用人自营单
//   反证：把 index.js 的 penv 换回 env → 红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7021_q953_rsrc_book.js
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { ai, S, as, d, seed, fake } = require('./d2050_common');
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
(async () => {
  const it = w => ({ spec: 'Φ12×9000', weight: w, pieces: 1, costPrice: 3000, costAmount: w * 3000 });
  const mk = (id, code, owner) => Object.assign({ _id: id, code, mode: 'in', voided: false, date: d(10), warehouse: '闻喜一库', truck: '晋M00001', verified: true, items: [it(100)], totalWeight: 100 }, owner ? { stockOwner: owner } : {});
  const run = async (openid, user, script, q) => {
    seed(S2 => { S2.users.push(user); S2.orders = [mk('i1', 'RK-SELF'), mk('i2', 'RK-JC', '集采分公司')]; });
    as(openid); const rec = {}; fake(script, rec);
    const x = await ai.main({ action: 'assistant', question: q });
    return x.data || {};
  };
  const codes = rs => JSON.stringify(rs || []);
  const a = await run('o-ad', { _id: 'ad', _openid: 'o-ad', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }, [{ call: 'getStock', args: { unit: '集采' } }, { say: '库存如下。' }, { say: '库存如下。' }], '集采分公司 螺纹 12×12 库存明细');
  console.log('admin rsrc=', codes(a.rsrc), 'table=', JSON.stringify((a.table || []).slice(0, 2)));
  ok(!/RK-SELF/.test(codes(a.rsrc)), '运维问集采账：行出处不含自营单 RK-SELF');
  const b = await run('o-bs', { _id: 'bs', _openid: 'o-bs', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }, [{ call: 'getStock', args: { unit: '集采' } }, { say: '库存如下。' }, { say: '库存如下。' }], '螺纹 12×12 库存明细');
  console.log('boss rsrc=', codes(b.rsrc), 'table=', JSON.stringify((b.table || []).slice(0, 2)));
  ok(!/RK-SELF/.test(codes(b.rsrc)), '公司领导工具点名集采：行出处不含自营单 RK-SELF');
  ok(/RK-JC/.test(codes(b.rsrc)), '公司领导工具点名集采：行出处带集采单 RK-JC（出处按当前账本取）');
  const c = await run('o-bs', { _id: 'bs', _openid: 'o-bs', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }, [{ call: 'getStock', args: {} }, { say: '库存如下。' }, { say: '库存如下。' }], '螺纹 12×12 库存明细');
  console.log('boss 自营 rsrc=', codes(c.rsrc));
  ok(/RK-SELF/.test(codes(c.rsrc)), '正例：公司领导问自营账，行出处仍带 RK-SELF（不误伤）');
  console.log(bad ? 'FAIL ' + bad : '全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
