// d753 · 改单加量 / 减量：结存与可用跟着改，加超了拦（wkc 2026-10-05，库存占用及时一致）
const MUT = require('./d750_mut').arm({
  editNoItems: [['cloudfunctions/api/index.js', "ou.items = items; ou.totalWeight", "ou.totalWeight"]],   // 改单不改出库单明细
  editNoGate: [['cloudfunctions/api/index.js', "      const stockMsg = await planStockBlockMsg(pc.rows, already, planId);\n      if (stockMsg) throw { _fail: stockMsg };", ""],
    ['cloudfunctions/api/index.js', "if (undo) { const rp = await planChangeRecheck(", "if (false) { const rp = await planChangeRecheck("]]   // 改单批准前闸、批后再核都去掉
});
const C = require('./lk70/lk_common');
const { S, ok, call, reset, sub, probe } = C;
const reqOf = pid => (S.requests || []).filter(r => r.planId === pid && r.status === 'pending').slice(-1)[0];
async function edit(pid, w, between) {
  const a = await call('o-s', { action: 'applyPlanChange', planId: pid, type: 'edit', reason: '演练改量', changes: { rows: [{ cat: '螺纹钢', spec: C.SPEC, weight: w, quotePrice: 3300 }] } });
  if (!a.ok) return { stage: '申请', ok: false, msg: a.msg };
  if (between) await between();
  const q = reqOf(pid); const r = await call('o-b', { action: 'reviewRequest', id: q._id, pass: true, note: '同意' });
  return { stage: '批', ok: r.ok, msg: r.msg };
}
(async () => {
  for (const [w, exp, pass, race] of [[10, 10, true], [4, 16, true], [25, 14, false], [18, 8, false, true]]) {
    reset(20); const A = 'ed' + w;   // 单车计划（无 trucks，按行改；多车计划服务端只许按车改实发）
    S.plans.push({ _id: A, status: 'pending', mode: 'out', schemeCode: 'ED' + w, customerName: '演练客户', projectName: '项目', salesManager: '业务', salesOpenid: 'o-s', _openid: 'o-s', orgUnit: '物资贸易总部', rev: 0, planDate: '2026-09-23', delivery: 'self',
      truckNo: 'FAKE_车牌', driver: 'FAKE_司机', driverPhone: 'FAKE_手机', driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: C.SPEC, weight: 6, quotePrice: 3300 }], logs: [] });
    const ap = await call('o-b', { action: 'reviewPlan', id: A, pass: true }); if (!ap.ok) console.log('  批准没过：' + ap.msg);
    const o1 = await probe();
    // race：申请时够（20≥18），批之前别的计划先批走 6 吨——批改单那一刻只剩 14 可给，必须拦
    const r = await edit(A, w, race ? async () => { const b = await sub(6); await call('o-b', { action: 'reviewPlan', id: b.data.id, pass: true }); } : null); const o2 = await probe();
    const pend = (S.requests || []).filter(x => x.planId === A && x.status === 'pending').length;
    console.log('  【6 吨改 ' + w + ' 吨】' + r.stage + ' ' + (r.ok ? 'ok' : r.msg) + '｜结存 ' + o1.physical + '→' + o2.physical + ' 可用 ' + o1.guest + '→' + o2.guest + ' 挂着的申请 ' + pend);
    if (pass) ok(r.ok && o2.physical === exp && C.allAvail(o2, exp), '改 ' + w + ' 吨批下：结存与可用当场为 ' + exp);
    else ok(!r.ok && o2.physical === exp && C.allAvail(o2, exp), '改 ' + w + ' 吨超可用' + (race ? '（申请后库存被别单批走）' : '') + '：拦下、结存与可用为 ' + exp);
  }
  console.log(C.bad ? '\nd753 有 ' + C.bad + ' 处不对' + (MUT ? '（变异 ' + MUT + '）' : '') : '\nd753 全过' + (MUT ? '（变异 ' + MUT + '）' : ''));
  process.exit(C.bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
