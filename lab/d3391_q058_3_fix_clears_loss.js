// d3391 · 问058-3：运维订正（fixOrderRows forceSettled）改已结算单的吨数／件数，销售结算被撤销时，旧 lossConfirm／lossPending 一并清（同问058-4 改单复位），重新开单重新过亏损闸
// 撤修反证：D3391_REVERT=1 在内存里去掉清除，b1 必须红；b2（只改备注，不复位）反向仍绿。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const REVERT = process.env.D3391_REVERT === '1';
const RVX = { from: "if (o.lossConfirm || o.lossPending) { upd.lossConfirm = _.remove(); upd.lossPending = _.remove(); }", to: "" };
const api = load('cloudfunctions/api/index.js', REVERT ? { replace: [RVX] } : undefined);
const SPEC = 'Φ20×12000';
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const TODAY = bj(Date.now()), ago = d => bj(Date.now() - d * 86400e3);
let rq = 0;
const call = async (w, a) => { as(w); return api.main(Object.assign({ reqId: 'g3391-req-' + String(++rq).padStart(6, '0') }, a)); };
const U = [{ _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' }];
const PRICES = [{ _id: 'P', date: '2026-09-01', spread: 103, items: [{ diameter: 20, category: '螺纹钢', mill: 3300 }] }];
const IN = (id, date, w, pr) => ({ _id: id, code: id, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] });
const OUT = x => Object.assign({ _id: 'L', code: 'CK-L', mode: 'out', date: ago(2), voided: false, salesOpenid: 'o-s', salesManager: '业务甲', party: '客户甲', orgUnit: '物资贸易总部', channel: 'external', payStatus: 'paid', wxStatus: 'done', mode2: '',
  totalWeight: 10, totalPieces: 4, totalSale: 11000, items: [{ spec: SPEC, weight: 10, pieces: 4, salePrice: 1100, saleAmount: 11000, lineId: 'l1' }], saleSettleStatus: 'none', saleInvoiceStatus: 'none', settleStatus: 'none', logs: [], createTime: new Date() }, x || {});
const seed = (o, prices) => { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.users = JSON.parse(JSON.stringify(U)); S.orders = o; S.plans = []; S.prices = prices === undefined ? [] : JSON.parse(JSON.stringify(prices)); S.requests = []; S.counters = []; S.oplogs = []; S.config = [{ _id: 'subscribe' }]; };
const od = id => S.orders.find(o => o._id === id);
const lastOrder = () => S.orders[S.orders.length - 1];
const logHas = (o, re) => (o.logs || []).some(l => re.test(JSON.stringify(l)));
(async () => {
  console.log('【d3391】问058-3 运维订正复位结算清旧亏损确认' + (REVERT ? '（撤修）' : ''));
  const settled = async () => { seed([IN('A', ago(60), 10, 1000), OUT({ date: ago(30) })], PRICES); await call('o-s', { action: 'settleSale', id: 'L', price: 1100 }); Object.assign(od('L'), { lossConfirm: { by: '旧', at: new Date(), code: 'CK-L', bookFen: -1 } }); };
  await settled();
  let r = await call('o-a', { action: 'fixOrderRows', key: 'FIX-ROWS-GO', patches: [{ code: 'CK-L', forceSettled: true, why: '演练', rows: [{ i: 0, expect: { spec: SPEC }, set: { weight: 9 } }] }] });
  ok('b0', r.ok && od('L').saleSettleStatus === 'none', '订正已结算单吨数：销售结算复位为未结算');
  ok('b1', !od('L').lossConfirm && !od('L').lossPending, '★ 复位后旧 lossConfirm／lossPending 一并清掉');
  await settled();
  r = await call('o-a', { action: 'fixOrderRows', key: 'FIX-ROWS-GO', patches: [{ code: 'CK-L', forceSettled: true, why: '演练', head: { remark: '改备注' } }] });
  ok('b2', od('L').saleSettleStatus === 'settled' && !!od('L').lossConfirm, '【反向】只改备注：不复位、确认记不动');
  console.log(bad ? '\n❌ d3391 有 ' + bad + ' 处不对' : '\n✅ d3391 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
