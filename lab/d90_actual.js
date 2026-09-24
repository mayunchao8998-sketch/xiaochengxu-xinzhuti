// 演练九十 · 2026-09-18：少拉多拉三道闸 ——「**事前可以拦，事后只能记**」
// 口径来由：车已经走了，库管填的是**记录**不是**放行**。不让他填 41.25 吨，他就会填 40，
// 于是账实不符、而且再也查不出来。所以超上限、超计划、超库存一律照实落地，
// 只做两件事：留痕写清楚 + 给领导一条**事后知会**（不是审批，谁也卡不住）。
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const o1 = () => S.orders.find(o => o._id === 'O1');

function seed(planW) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-k', _openid: 'o-k', name: '张库管', role: 'keeper', status: 'active' },
    { _id: 'u-b', _openid: 'o-b', name: '杨晓锋', role: 'boss',   status: 'active' },
    { _id: 'u-s', _openid: 'o-s', name: '王业务', role: 'sales',  status: 'active' }
  ];
  S.plans = []; S.requests = []; S.counters = [];
  S.orders = [
    // 库里有 100 吨 Φ12×9000 打底
    { _id: 'IN1', mode: 'in', voided: false, verified: true, date: '2026-09-01', totalWeight: 100,
      items: [{ spec: 'Φ12×9000', weight: 100, pieces: 50 }] },
    { _id: 'O1', mode: 'out', voided: false, exported: true, wbRequired: true, wbDone: true,
      date: '2026-09-12', code: 'SJTH-202609-050', party: '西安五创', truck: '晋M12345',
      salesManager: '王业务', salesOpenid: 'o-s',
      totalWeight: planW, totalPieces: planW / 2,
      warehouseBills: [{ truck: '晋M12345', rows: [{ spec: 'Φ12×9000', weight: planW, pieces: planW / 2 }], by: '张库管', at: new Date() }],
      items: [{ spec: 'Φ12×9000', weight: planW, pieces: planW / 2, truck: '晋M12345', salePrice: 3300 }] }
  ];
}

(async () => {
  console.log('\n【d90】少拉多拉：事前可以拦，事后只能记');

  console.log('\n══ ① 多拉：超单车上限 40 吨，照记不拦 ══');
  seed(38);
  let r = await call('o-k', { action: 'keeperConfirmBill', id: 'O1', rows: [{ spec: 'Φ12×9000', weight: 41.25, pieces: 20 }] });
  let o = o1();
  ok(r.ok, '库管确认成功（没有被拦）：' + (r.msg || 'ok'));
  ok(Math.abs(o.items[0].weight - 41.25) < 0.001 && Math.abs(o.totalWeight - 41.25) < 0.001, '41.250 吨原样落库，没被改成 40');
  ok((o.actualAlerts || []).some(x => /超过单车上限 40 吨/.test(x)), '提示里写明超单车上限：' + (o.actualAlerts || []).join('；'));
  ok((o.logs || []).some(l => /⚠/.test(l.note || '')), '单据日志里留了这条异常');
  ok(o.wbConfirmed === true, '状态照常走到「已确认」，不卡业务经理开结算');

  console.log('\n══ ② 多拉：比计划多 3.25 吨 ══');
  seed(38);
  r = await call('o-k', { action: 'keeperConfirmBill', id: 'O1', rows: [{ spec: 'Φ12×9000', weight: 41.25, pieces: 20 }] });
  ok((o1().actualAlerts || []).some(x => /比计划多拉 3\.250 吨/.test(x)), '提示里写明多拉多少：' + (o1().actualAlerts || []).join('；'));

  console.log('\n══ ③ 少拉：比计划少 2.5 吨，同样照记 ══');
  seed(20);
  r = await call('o-k', { action: 'keeperConfirmBill', id: 'O1', rows: [{ spec: 'Φ12×9000', weight: 17.5, pieces: 9 }] });
  o = o1();
  ok(r.ok && Math.abs(o.items[0].weight - 17.5) < 0.001, '17.500 吨原样落库');
  ok((o.actualAlerts || []).some(x => /比计划少拉 2\.500 吨/.test(x)), '提示里写明少拉多少：' + (o.actualAlerts || []).join('；'));

  console.log('\n══ ④ 磅差不吵：差 0.3 吨不提示 ══');
  seed(20);
  r = await call('o-k', { action: 'keeperConfirmBill', id: 'O1', rows: [{ spec: 'Φ12×9000', weight: 20.3, pieces: 10 }] });
  o = o1();
  ok(r.ok && !(o.actualAlerts || []).length, '半吨以内不提示（磅差几十公斤不算事）');

  console.log('\n══ ⑤ 库存对不上：更要如实记 ══');
  seed(20);
  S.orders.find(x => x._id === 'IN1').items[0].weight = 20;   // 全库只有 20 吨，正好被这单占完
  S.orders.find(x => x._id === 'IN1').totalWeight = 20;
  r = await call('o-k', { action: 'keeperConfirmBill', id: 'O1', rows: [{ spec: 'Φ12×9000', weight: 33, pieces: 16 }] });
  o = o1();
  ok(r.ok && Math.abs(o.items[0].weight - 33) < 0.001, '照记 33 吨（账实不符正是最该被发现的，不是最该被拦的）');
  ok((o.actualAlerts || []).some(x => /库存对不上/.test(x)), '提示里写明库存对不上：' + (o.actualAlerts || []).join('；'));

  console.log('\n══ ⑥ 领导那头是「知会」不是「审批」 ══');
  let t = await call('o-b', { action: 'qTodo', scope: 'mine' });
  const row = ((t.data && t.data.mine) || []).find(x => /实发和计划对不上/.test(x.label));
  ok(!!row, '领导待办里出现这一条');
  ok(row && /不用审批/.test(row.hint || ''), '文案说明不用审批：' + (row && row.hint));
  r = await call('o-s', { action: 'ackActualAlert', id: 'O1' });
  ok(!r.ok, '业务经理点不了「知道了」：' + r.msg);
  r = await call('o-b', { action: 'ackActualAlert', id: 'O1' });
  o = o1();
  ok(r.ok && o.actualAlertAck === true && o.actualAlertAckBy === '杨晓锋', '领导点「知道了」即消，并留痕');
  ok((o.actualAlerts || []).length > 0, '知会消了，但记录本身一个字不删');
  t = await call('o-b', { action: 'qTodo', scope: 'mine' });
  ok(!((t.data && t.data.mine) || []).some(x => /实发和计划对不上/.test(x.label)), '待办里不再出现这一条');

  console.log('\n══ ⑦ 事前那道闸还在：提计划时超 40 吨仍要拦 ══');
  const front = require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram', 'pages', 'plan', 'index.js'), 'utf8');
  ok(/MAX_CAR_TONS/.test(front) && /超 |上限/.test(front), '提计划页仍按单车上限拦（事前可以拦）');

  console.log(bad === 0 ? '\n✅ d90 全部通过' : ('\n❌ d90 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
