// d1742 · 2026-10-10 T 路（Codex 终审 P1-2）：真写演练
//   钱（addFundBatch）、订正（fixOrderRows）、AI 业务写（tradeSaveDemand）：开着真写进去；全停／按动作停零副作用；
//   关 newGate 不等于全停（敏感写照常）；开关读失败按停；reqId 不留成功痕迹；运维两个开关全停下仍可用
const C = require('./d1740_common');
const { api, settle, aitrade, S, as, M, seed, snap, warm } = C;
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sw = d => { S.switches = [Object.assign({ _id: 'entry' }, d)]; };
const FUND = { action: 'addFundBatch', date: '2026-10-10', amount: 500000 };
const FIX = k => ({ action: 'fixOrderRows', key: 'FIX-ROWS-GO', patches: [{ _id: 'O1', why: '演练', rows: [{ i: 0, expect: { spec: 'Φ12×12' }, set: { weight: 19.8 } }] }] });
const setup = async () => {
  seed();
  S.orders = [{ _id: 'O1', mode: 'out', code: 'SJTH-T-1', salesOpenid: 'o-s', voided: false, items: [{ spec: 'Φ12×12', pieces: 10, weight: 20 }], logs: [] }];
  await warm();
};
(async () => {
  console.log('\n【d1742】停写闸真写演练');
  // 钱
  await setup(); sw({}); let b = snap();
  as('o-b'); let r = await api.main(Object.assign({ reqId: 'rq-fund-1-0000000000' }, FUND));
  ok(r.ok && snap() !== b, '开着：addFundBatch 真写进去（' + (r.ok ? 'ok' : r.msg) + '）');
  for (const [name, d] of [['全停', { paused: true }], ['按动作停', { pause: { addFundBatch: true } }]]) {
    await setup(); sw(d); b = snap();
    as('o-b'); r = await api.main(Object.assign({ reqId: 'rq-fund-2-0000000000' }, FUND));
    ok(!r.ok && r.msg === M && snap() === b, name + '：addFundBatch 回「' + M + '」，库里一字不动（含 reqId、日志、编号）');
  }
  await setup(); sw({ pause: { addOrder: true } }); as('o-b'); r = await api.main(Object.assign({ reqId: 'rq-fund-3-0000000000' }, FUND));
  ok(r.ok, '停的是别的动作：addFundBatch 照常');
  // 读失败按停
  await setup(); sw({}); S.__throwOn = { switches: 'database request timeout' }; b = snap();
  as('o-b'); r = await api.main(Object.assign({ reqId: 'rq-fund-4-0000000000' }, FUND)); S.__throwOn = null;
  ok(!r.ok && r.msg === M && snap() === b, '开关读失败：按停，零副作用');
  await setup(); S.switches = []; S.__missing = ['switches'];
  as('o-b'); r = await api.main(Object.assign({ reqId: 'rq-fund-5-0000000000' }, FUND)); S.__missing = null;
  ok(r.ok, '开关集合不存在：不算停（addFundBatch 照常）');
  // 订正
  await setup(); sw({}); as('o-a'); r = await api.main(FIX());
  ok(r.ok && S.orders[0].items[0].weight === 19.8, '开着：fixOrderRows 真改（' + (r.ok ? 'ok' : r.msg) + '）');
  await setup(); sw({ paused: true }); b = snap(); as('o-a'); r = await api.main(FIX());
  ok(!r.ok && r.msg === M && snap() === b && S.orders[0].items[0].weight === 20, '全停：fixOrderRows 不改单、不记「单据订正」');
  // 关 newGate 不等于全停
  await setup(); S.switches = [{ _id: 'newGate', open: false }]; as('o-b'); r = await api.main(Object.assign({ reqId: 'rq-fund-6-0000000000' }, FUND));
  ok(r.ok, '只关 newGate：addFundBatch 照常写（newGate 不是全停）');
  await setup(); S.switches = [{ _id: 'newGate', open: false }]; as('o-a'); r = await api.main(FIX());
  ok(r.ok, '只关 newGate：fixOrderRows 照常改');
  await setup(); S.switches = [{ _id: 'newGate', open: false }, { _id: 'entry', paused: true }]; b = snap(); as('o-b'); r = await api.main(Object.assign({ reqId: 'rq-fund-7-0000000000' }, FUND));
  ok(!r.ok && r.msg === M && snap() === b, '关 newGate 且全停：停');
  // AI 业务写
  await setup(); sw({ paused: true }); b = snap(); as('o-s'); r = await aitrade.main({ action: 'tradeSaveDemand', reqId: 'rq-ai-1-000000000000' });
  ok(!r.ok && r.code === 'PAUSED' && r.msg === M && snap() === b, '全停：tradeSaveDemand 回 PAUSED，不写 AI 日志、不占额度');
  await setup(); sw({ pause: { tradeSaveDemand: true } }); b = snap(); as('o-s'); r = await aitrade.main({ action: 'tradeSaveDemand', reqId: 'rq-ai-2-000000000000' });
  ok(!r.ok && r.code === 'PAUSED' && snap() === b, '按动作停：tradeSaveDemand 回 PAUSED');
  await setup(); S.switches = [{ _id: 'newGate', open: false }]; as('o-s'); r = await aitrade.main({ action: 'tradeSaveDemand', reqId: 'rq-ai-3-000000000000' });
  ok(r.code !== 'PAUSED', '只关 newGate：tradeSaveDemand 不被停写闸拦（后面的门槛另说：' + r.code + '）');
  await setup(); sw({}); S.__throwOn = { switches: 'database request timeout' }; b = snap(); as('o-s'); r = await aitrade.main({ action: 'tradeSaveDemand', reqId: 'rq-ai-4-000000000000' }); S.__throwOn = null;
  ok(!r.ok && r.code === 'PAUSED' && snap() === b, '开关读失败：AI 业务写按停');
  // 定时扫描
  await setup(); sw({ paused: true }); b = snap(); as(''); r = await aitrade.main({ Type: 'Timer', TriggerName: 'aiTradeTick' });
  ok(r && r.skipped === 'PAUSED' && snap() === b, '全停：aitrade 定时扫描整轮跳过，零写入（' + JSON.stringify(r) + '）');
  // 运维开关全停下仍可用
  await setup(); sw({ paused: true }); as('o-a'); r = await api.main({ action: 'setWriteOpen', key: 'retake', open: false, reason: '演练开关' });
  ok(r.ok && !r.data.again && (S.switches || []).find(x => x._id === 'writeOpen').retake === false, '全停下：setWriteOpen 仍可用（' + JSON.stringify(r).slice(0, 80) + '）');
  await setup(); sw({ paused: true }); as('o-a'); r = await aitrade.main({ action: 'tradeSaveConfig' });
  ok(!(r && r.code === 'PAUSED'), '全停下：tradeSaveConfig 不被停写闸拦');
  console.log(bad ? ('\n❌ d1742 有 ' + bad + ' 处不对') : '\n✅ d1742 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
