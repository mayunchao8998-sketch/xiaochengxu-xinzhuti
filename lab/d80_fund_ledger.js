// 演练八十 · 2026-09-17：预付额度按批记账（马超：「增加减少额度的地方」「哪笔钱花了多少，还剩多少」）
require('./clock_after_launch');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (o, ev) => { as(o); return api.main(ev); };
const CFG = () => S.millstock.find(x => x._id === 'CONFIG');
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'p', _openid: 'o-p', name: '李尚明', role: 'purchase', status: 'active', phoneVerified: true }
  ];
  // 上线前：只有一个手填总数 610 万，还有别的配置字段
  S.millstock = [{ _id: 'CONFIG', fundLimit: 6100000, byName: '马芸超', otherSetting: 'keep-me' }];
  // 问1203／1298-03 重钉（问1305-140）：期初取首张单按账收窄（stockOwner 落 ''／null 才算自营），夹具补 stockOwner:''
  S.orders = [
    { _id: 'i1', mode: 'in', date: '2026-08-13', stockOwner: '', voided: false, items: [{ spec: 'Φ16×9000', weight: 100, settled: true, costPrice: 3000, costAmount: 300000 }] },
    { _id: 'i2', mode: 'in', date: '2026-09-01', stockOwner: '', voided: false, items: [{ spec: 'Φ16×9000', weight: 100, settled: true, costPrice: 3000, costAmount: 300000 }] }
  ];
  S.prices = []; S.oplogs = []; S.plans = [];
}
(async () => {
  console.log('\n【d80】预付额度按批记账');
  seed();
  let r = await call('o-b', { action: 'getConfig' });
  ok(r.ok && r.data.fundLimit === 6100000 && r.data.fundBatches.length === 2 && r.data.fundBatches[0].date === '2026-08-14' && r.data.fundBatches[0].amount === 4800000
    && r.data.fundBatches[1].date === '2026-09-10' && r.data.fundBatches[1].amount === 1300000 && r.data.openingOnly === true && r.data.byBatch === true,
    '线上 610 万 = 8-14 打的 480 万 + 9-10 打的 130 万：直接按这两批显示');
  r = await call('o-s', { action: 'getConfig' });
  ok(r.ok && r.data.fundLimit === 6100000 && r.data.fundBatches.length === 2 && r.data.byName === '' && r.data.updText === '' && r.data.fundBatches.every(b => b.amount > 0 && b.by === undefined && b.voucher === undefined && b.byName === undefined), '业务经理只看：总数、批次都给（问736 起所有金额对业务经理开放），但经办人、更新说明、凭证号不给；改额度仍只领导、运维（2026-09-29 令已被问736 取代）');
  r = await call('o-b', { action: 'setFundLimit', fundLimit: 7000000 });
  ok(!r.ok && CFG().fundLimit === 6100000, '已按批次记账（含期初）→ 不许再直接改总数：' + r.msg);
  r = await call('o-b', { action: 'delFundBatch', id: 'FB-20260814' });
  ok(!r.ok, '上线前的批次还没落库，删不了：' + r.msg);
  r = await call('o-b', { action: 'addFundBatch', date: '2026-09-18', amount: 1000000, note: '电汇' });
  let c = CFG();
  ok(r.ok && c.fundLimit === 7100000 && c.fundBatches.length === 3 && c.fundBatches[0].id === 'FB-20260814', '第一次增加 100 万：上线前两批一起落库，总额 710 万（没被冲成 100 万）');
  ok(c.otherSetting === 'keep-me', 'CONFIG 里别的配置没被冲掉');
  // 2026-10-03 V1-1 A2-3 口径变更带出：不带类型的负数一律拒（原来「冲减 20 万 → 690 万」直接记）；改成录错冲回关联原批、写原因
  r = await call('o-b', { action: 'addFundBatch', date: '2026-09-19', amount: -200000, note: '录多了' });
  ok(!r.ok && CFG().fundLimit === 7100000, '不带类型的冲减 → 拒（A2-3 口径变更）：' + r.msg);
  r = await call('o-b', { action: 'addFundBatch', date: '2026-09-19', amount: -200000, kind: 'reverse', of: 'FB-20260814', reason: '录多了' });
  ok(r.ok && CFG().fundLimit === 6900000, '录错冲回 20 万（关联 8-14 那批）→ 690 万');
  r = await call('o-b', { action: 'addFundBatch', date: '2026-09-19', amount: -9000000, kind: 'reverse', of: 'FB-20260814', reason: '录多了' });
  ok(!r.ok && CFG().fundLimit === 6900000, '冲回超过原批 → 拒（原「冲减到 0 以下 → 拒」）：' + r.msg);
  r = await call('o-s', { action: 'addFundBatch', date: '2026-09-19', amount: 100 });
  ok(!r.ok, '业务经理不能调额度');
  r = await call('o-b', { action: 'delFundBatch', id: 'FB-20260910' });
  ok(r.ok && CFG().fundLimit === 5600000, '落库后可以删掉录错的一批：剩 560 万');
  const ids = CFG().fundBatches.map(x => x.id);
  for (const id of ids.filter(x => CFG().fundBatches.find(b => b.id === x && b.amount < 0))) await call('o-b', { action: 'delFundBatch', id });
  while (CFG().fundBatches.length > 1) await call('o-b', { action: 'delFundBatch', id: CFG().fundBatches[0].id });
  const last = CFG().fundBatches[0].id;
  r = await call('o-b', { action: 'delFundBatch', id: last });
  ok(!r.ok && CFG().fundLimit > 0, '最后一笔删不掉（删完总额为 0，看板会退回默认额度）：' + r.msg);

  // 页面：看板（每批用了多少、剩多少）+ 流水 + 增加/冲减切换
  seed();
  const store = { user_role: 'boss' };
  globalThis.wx.getStorageSync = k => store[k] || '';
  let saved = null;
  const pg = mkPage('pages/climit/index.js', {
    call: async (a, d) => { if (a === 'addFundBatch') { saved = d; return {}; } as('o-b'); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; },
    loadPriced: async () => ({ orders: S.orders, prices: [] })
  });
  pg.onLoad();
  await new Promise(r2 => setTimeout(r2, 80));
  ok(pg.data.byBatch && pg.data.openingOnly && pg.data.batches.length === 2 && pg.data.batches[0].usedText === '600,000.00' && pg.data.batches[0].remainText === '4,200,000.00'
    && pg.data.batches[1].usedText === '0.00', '页面看板：第一批 480 万已用 60 万、剩 420 万；第二批没动');
  ok(pg.data.ledger.length === 4 && pg.data.ledgerBalance === '5,500,000.00', '流水：两次打款 + 两次提货，余额 550 万');
  // 总额对不上已知两批时，退回一笔「期初」
  S.millstock = [{ _id: 'CONFIG', fundLimit: 5000000 }];
  r = await call('o-b', { action: 'getConfig' });
  ok(r.ok && r.data.fundBatches.length === 1 && r.data.fundBatches[0].id === 'FB-OPEN' && r.data.fundBatches[0].date === '2026-08-13', '总额对不上（500 万）→ 一笔「期初」，日期取第一张提货单');
  pg.setFbDir({ currentTarget: { dataset: { dir: 'sub' } } });
  pg.setFbKind({ currentTarget: { dataset: { k: 'reverse' } } });
  pg.setData({ fbOf: 'FB-20260814', fbOfText: '原批', fbReason: '演练录错冲回' });
  pg.onFbAmount({ detail: { value: '-50000' } });
  globalThis.wx.showModal = o => o.success({ confirm: true });
  pg.addBatch(); pg.fbConfirmSave();   // 2026-10-10 Pa 路 P039：确认半屏
  await new Promise(r2 => setTimeout(r2, 30));
  ok(saved && saved.amount === -50000 && saved.kind === 'reverse' && saved.of === 'FB-20260814', '选更正、原批、原因后填 5 万 → 发出 −50000，不准裸冲减');
  pg.setFbDir({ currentTarget: { dataset: { dir: 'add' } } });
  pg.onFbAmount({ detail: { value: '30000' } });
  saved = null; pg.addBatch(); pg.fbConfirmSave();
  await new Promise(r2 => setTimeout(r2, 30));
  ok(saved && saved.amount === 30000, '选「增加」→ 发出 +30000');

  console.log(bad === 0 ? '\n✅ d80 全部通过' : ('\n❌ d80 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
