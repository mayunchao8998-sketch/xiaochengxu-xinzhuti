// 演练五六：闻喜库照片自动当库房出库单，库管只「确认」（2026-09-16 马超定）。
// 旧流程：实发≠计划时闻喜库上传落 recheck，逼库管再走一遍「上传盖章出库单」——每单都要再导一次。
// 新流程：照片一律写进 warehouseBills、实发折进 items，只标 mismatch；库管一步确认即可，
//         需要微调实发在「确认」这一步用 rows 改，不再重复上传。
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

S.users = [
  { _id: 'u-k', _openid: 'o-k', name: '张库管', role: 'keeper', status: 'active' },
  { _id: 'u-w', _openid: 'o-w', name: '闻喜库', role: 'wenxi',  status: 'active' },
  { _id: 'u-s', _openid: 'o-s', name: '王业务', role: 'sales',  status: 'active' }
];

// 直接种一张已导出、待闻喜库上传的出库单（单车、计划 Φ12×9000 10 件 / 20.000 吨，每件 2.000 吨）
function seed() {
  return {
    _id: 'O1', mode: 'out', voided: false, exported: true, wbRequired: true, wxStatus: 'pending',
    date: '2026-09-12', code: 'SJTH-202609-050', party: '西安五创', truck: '晋M12345',
    salesManager: '王业务', salesOpenid: 'o-s',
    totalWeight: 20, totalPieces: 10,
    items: [{ spec: 'Φ12×9000', weight: 20, pieces: 10, truck: '晋M12345', salePrice: 0 }]
  };
}

(async () => {
  console.log('\n【d56】闻喜库照片自动当出库单 · 库管只确认');

  console.log('\n══ ① 实发≠计划：照片自动当出库单，实发折进 items，不再打回重传 ══');
  S.orders = [seed()];
  // 闻喜库传：实发 9 件（计划 10 件），每件 2.000 吨 → 实发 18.000 吨
  let r = await call('o-w', { action: 'uploadWenxiBill', id: 'O1', truck: '晋M12345',
    bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'], pieces: [{ spec: 'Φ12×9000', pieces: 9 }] });
  let o = S.orders.find(x => x._id === 'O1');
  ok(r.ok && r.data.mismatch === true, '闻喜库上传成、系统识别与计划不符');
  ok(o.wxStatus === 'kconfirm', 'wxStatus=kconfirm（待库管确认，不再 recheck）');
  ok((o.warehouseBills || []).length === 1 && o.warehouseBills[0].fromWenxi === true, '照片自动写进 warehouseBills');
  ok(Math.abs(o.items[0].weight - 18) < 0.001, '实发 9 件折进 items = 18.000 吨，实得 ' + o.items[0].weight);

  console.log('\n══ ② 库管没确认前，业务经理开不了销售单 ══');
  r = await call('o-s', { action: 'issueSaleBill', id: 'O1', rows: [{ spec: 'Φ12×9000', weight: 18, price: 3200 }] });
  ok(r.ok === false && /确认/.test(r.msg || ''), '被「等库管确认」拦：' + (r.msg || ''));

  console.log('\n══ ③ 库管一步确认（全程没有第二次上传）→ 业务经理能开单 ══');
  r = await call('o-k', { action: 'keeperConfirmBill', id: 'O1' });
  o = S.orders.find(x => x._id === 'O1');
  ok(r.ok === true && o.wbConfirmed === true, '库管确认成');
  r = await call('o-s', { action: 'issueSaleBill', id: 'O1', rows: [{ spec: 'Φ12×9000', weight: 18, price: 3200 }] });
  ok(r.ok === true, '业务经理开销售单：成：' + (r.ok ? '' : r.msg));

  console.log('\n══ ④ 库管确认时改实发（rows 覆盖）══');
  S.orders = [seed()];
  await call('o-w', { action: 'uploadWenxiBill', id: 'O1', truck: '晋M12345',
    bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'], pieces: [{ spec: 'Φ12×9000', pieces: 10 }] });
  // 库管确认时把实发改成 19.5 吨（磅差订正）
  r = await call('o-k', { action: 'keeperConfirmBill', id: 'O1', rows: [{ spec: 'Φ12×9000', weight: 19.5, pieces: 10 }] });
  o = S.orders.find(x => x._id === 'O1');
  ok(r.ok === true, '库管带 rows 确认：成：' + (r.ok ? '' : r.msg));
  ok(Math.abs(o.items[0].weight - 19.5) < 0.001, '实发按库管改的落库 = 19.5 吨，实得 ' + o.items[0].weight);
  ok((o.logs || []).some(l => /库管改定实发/.test(l.act + l.note)), '留痕记下了库管改定实发');

  console.log('\n' + (bad ? ('❌ d56 有 ' + bad + ' 处不对') : '✅ d56 全过'));
  process.exit(bad ? 1 : 0);
})();
