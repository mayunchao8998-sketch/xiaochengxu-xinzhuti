// d1647 · F1 路 7（P122）：批量销售结算在「我的最近操作」里不再恒回「可撤销」——服务端按这批单现状照实回 open：
//   还有至少一张「还结算着、没封账、没出票、没回款」的才算能撤；全都已出票或已回款（或已撤、已作废、封账）→ open:false → 页面显示「已不能撤」。判据照单笔 actUnsettleSale（settled 且 !settleFrozen）再加出票／回款
const F = require('./_f1x');
const { S, as } = require('./load');
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const O = id => ({ _id: id, code: 'SJTH-' + id, mode: 'out', wxStatus: 'done', date: '2026-09-20', salesOpenid: 'o-s', salesManager: '人s', orgUnit: '电商分公司', voided: false, wbRequired: false, items: [{ spec: 'Φ16×9000', weight: 10, pieces: 5, quotePrice: 3500 }], logs: [] });
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.__sent = [];
  S.users = [U('s', 'sales', { orgUnit: '电商分公司' })];
  S.orders = [O('B1'), O('B2'), require('./lossfix').order()];   // 问055～057：补带成本底货
  ['plans', 'requests', 'counters', 'oplogs', 'reqResults'].forEach(c => { S[c] = []; });
}
async function flow(api) {
  seed(); as('o-s');
  const b = await api.main({ action: 'settleSaleBatch', orders: [{ id: 'B1', prices: [{ spec: 'Φ16×9000', price: 3600 }] }, { id: 'B2', prices: [{ spec: 'Φ16×9000', price: 3600 }] }], reqId: 'r' + 'a'.repeat(32) });
  const rows = async () => { as('o-s'); const r = await api.main({ action: 'qMyRecentOps' }); return (r.data || []).filter(x => x.action === 'settleSaleBatch'); };
  const st = {};
  st.settled = b.ok && S.orders.filter(o => o._id !== 'SEED-IN-COST').every(o => o.saleSettleStatus === 'settled');
  st.keptIds = ((S.reqResults[0] || {}).data || {}).batchIds;
  st.fresh = (await rows()).map(x => x.open);
  S.orders[0].saleInvoiceStatus = 'invoiced';
  st.oneInvoiced = (await rows()).map(x => x.open);          // 还剩 B2 能撤 → 仍可撤
  S.orders[1].payStatus = 'paid';
  st.allBlocked = (await rows()).map(x => x.open);           // B1 已出票、B2 已回款 → 已不能撤
  S.orders[0].saleInvoiceStatus = 'none'; S.orders[1].payStatus = 'unpaid'; S.orders.forEach(o => { o.saleSettleStatus = 'none'; });
  st.undone = (await rows()).map(x => x.open);               // 都撤了 → 已不能撤
  return st;
}
const good = s => s.settled && typeof s.keptIds === 'string' && s.keptIds.split(',').sort().join() === 'B1,B2' && s.fresh[0] === true && s.oneInvoiced[0] === true && s.allBlocked[0] === false && s.undone[0] === false;
(async function () {
  console.log('【d1647】批量销售结算：照实回能不能撤');
  const s1 = await flow(F.loadApi());
  F.ok(good(s1), '修后：新办完可撤；一张出票另一张还能撤→可撤；已出票＋已回款→不能撤；都撤了→不能撤　' + JSON.stringify(s1));
  const und = [["      out.push({ action: x.action, label: k.label, code: '', id: '', at: x.atMs, open: open, undo: k.undo, undoText: k.undoText });", "      out.push({ action: x.action, label: k.label, code: '', id: '', at: x.atMs, open: true, undo: k.undo, undoText: k.undoText });"]];
  const s2 = await flow(F.loadApi(und, 'u1647'));
  F.ok(!good(s2), '撤修红：open 恒 true 就是修前口径，已出票＋已回款仍显示可撤　allBlocked=' + JSON.stringify(s2.allBlocked));
  const base = F.baseText('cloudfunctions/api/index.js');
  F.ok(/code: '', id: '', at: x\.atMs, open: true/.test(base) && !/batchIds/.test(base), '修前红：c0400557 恒 open:true、不记是哪几张');
  // 页面：open:false → 「已不能撤」、没按钮
  const cfg = F.loadPage('pages/opsfix/recent.js', { 'utils/api.js': { call: () => Promise.resolve([{ action: 'settleSaleBatch', label: '批量销售结算', code: '', id: '', at: Date.now(), open: false, undo: 'unsettleSale' }]), alert() {} }, 'utils/go.js': { go() {} }, 'utils/role.js': { guardPage: () => true, getRole: () => 'sales' }, 'unitStock.js': { lite: () => false } });
  const p = F.inst(cfg); p.onLoad(); p.onShow(); await F.tick(); await F.tick();
  F.ok(p.data.list[0].tag === '已不能撤' && p.data.list[0].btn === '', '页面：「已不能撤」、无按钮');
  F.done('d1647');
})().catch(e => { console.error(e); process.exit(2); });
