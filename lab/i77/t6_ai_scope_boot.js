// T6 AI 客户现货的读范围与 api 不同（全部 approved 计划 + 全部订单含作废），看板「已锁」读不全静默为空
const C = require('./common');
const { S, call, ok, seed, SPECS, aiData, assistant } = C;
(async () => {
  // 1) 只 5 张 locked，但历史已批计划 20000 张：api 正常，AI 答不了
  seed(5, 0, { noNoise: true });
  for (let i = 0; i < 20000; i++) S.plans.push({ _id: 'h' + i, status: 'approved', mode: 'lock', orderId: 'x' + i, rows: [{ spec: SPECS[0], weight: 1 }] });
  const g = await call('o-g', { action: 'qGuestStock' });
  const at = await assistant.answer(S.users[2], 'stock', {}, '2026-09-26', {});
  console.log('    历史已批 20000 + 在锁 5：客户现货页 ' + (g.ok ? 'ok' : g.msg) + '；AI 客户问现货：' + at.text);
  ok(!(g.ok && /查不到/.test(at.text)), 'AI 与客户现货页同时可用（同源）');
  // 2) 订单（含作废、直发）累计 20000 张
  seed(5, 0, { noNoise: true });
  for (let i = 0; i < 20000; i++) S.orders.push({ _id: 'o' + i, mode: i % 3 ? 'out' : 'direct', voided: i % 7 === 0, items: [{ spec: SPECS[0], weight: 0.001 }] });
  const g2 = await call('o-g', { action: 'qGuestStock' });
  const at2 = await assistant.answer(S.users[2], 'stock', {}, '2026-09-26', {});
  console.log('    订单累计 20001（含作废 / 直发）：客户现货页 ' + (g2.ok ? 'ok' : g2.msg) + '；AI：' + at2.text);
  ok(!(g2.ok && /查不到/.test(at2.text)), 'AI 与客户现货页在订单累计 2 万时同时可用');
  // 3) 看板 qBoot：占用读不全时「已锁」静默为空
  seed(20000, 0, { noNoise: true });
  const b = await call('o-b', { action: 'qBoot' });
  console.log('    qBoot 占用 20000 张：ok=' + b.ok + ' locked=' + JSON.stringify(b.data && b.data.locked) + ' msg=' + (b.msg || ''));
  ok(!(b.ok && b.data && JSON.stringify(b.data.locked) === '{}'), '看板「已锁」读不全时有标记，不是静默当 0');
  process.exit(C.done() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
