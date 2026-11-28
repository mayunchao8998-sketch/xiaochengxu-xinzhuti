// -*- coding: utf-8 -*-
// d7946 · 问1105：订单「申请修改」领导批准后，客户名、吨数回写计划（单车／多车按车行／只改客户名／封账须先解封）。MUT=1 去掉回写调用必红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const MUT = process.env.MUT === '1';
const api = load('cloudfunctions/api/index.js', MUT ? { drop: ['await syncPlanFromOrder(tx, order, upd, me, id);'] } : undefined);
let bad = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000';
let rq = 0;
const call = async (w, a) => { as(w); return api.main(Object.assign({ reqId: 'p1105-req-' + String(++rq).padStart(6, '0') }, a)); };
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const TODAY = bj(Date.now()), ago = d => bj(Date.now() - d * 86400e3);
const U = [{ _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' }];
const PRICES = [{ _id: 'P', date: '2026-09-01', spread: 103, items: [{ diameter: 20, category: '螺纹钢', mill: 3300 }] }];
const IN = (id, date, w, pr) => ({ _id: id, code: id, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] });
const OUT = x => Object.assign({ _id: 'L', code: 'CK-L', mode: 'out', date: ago(2), voided: false, salesOpenid: 'o-s', salesManager: '业务甲', party: '客户甲', orgUnit: '物资贸易总部', channel: 'external', payStatus: 'paid', wxStatus: 'done', planId: 'PL1',
  totalWeight: 10, totalPieces: 4, totalSale: 11000, items: [{ spec: SPEC, weight: 10, pieces: 4, salePrice: 1100, saleAmount: 11000, lineId: 'l1' }], saleSettleStatus: 'none', saleInvoiceStatus: 'none', settleStatus: 'none', logs: [], createTime: new Date() }, x || {});

const seed = (orders, plans) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = JSON.parse(JSON.stringify(U)); S.prices = JSON.parse(JSON.stringify(PRICES));
  S.orders = [IN('A', ago(60), 50, 1000)].concat(orders); S.plans = plans;
  S.requests = []; S.counters = []; S.oplogs = []; S.config = [{ _id: 'subscribe' }];
};
const od = id => S.orders.find(o => o._id === id), pl = id => S.plans.find(p => p._id === id);
const PLAN = x => Object.assign({ _id: 'PL1', schemeCode: 'JH-P1', status: 'approved', mode: 'out', customerName: '客户甲', orderId: 'L', salesOpenid: 'o-s', _openid: 'o-s', totalWeight: 10,
  rows: [{ cat: '螺纹钢', spec: SPEC, weight: 10, pieces: 4, quotePrice: 1100 }], orgUnit: '物资贸易总部', logs: [] }, x || {});
const IT = (w, pc) => [{ spec: SPEC, weight: w, pieces: pc, salePrice: 1100, lineId: 'l1' }];
const editApprove = async (orderId, party, items) => {
  const r = await call('o-s', { action: 'applyRequest', orderId, type: 'edit', reason: '客户改名改数', changes: { fields: party ? { party } : {}, items } });
  if (!r.ok) return { ok: false, msg: r.msg };
  const rr = await call('o-b', { action: 'reviewRequest', id: r.data && r.data.id, pass: true });
  return { ok: rr.ok, msg: rr.msg };
};
const synced = p => (p.logs || []).some(l => /同步改单/.test(l.act || ''));
(async () => {
  console.log('\n① 单车：改客户名＋吨数 → 计划跟着改');
  seed([OUT({ date: ago(2) })], [PLAN()]);
  let r = await editApprove('L', '客户乙', IT(8, 3));
  ok(r.ok, '改单批准：' + (r.msg || ''));
  ok(od('L').party === '客户乙' && od('L').totalWeight === 8, '单据改成 客户乙／8 吨');
  ok(pl('PL1').customerName === '客户乙', '计划客户名 → 客户乙：' + pl('PL1').customerName);
  ok(Math.abs(pl('PL1').totalWeight - 8) < 0.0005 && Math.abs(pl('PL1').rows[0].weight - 8) < 0.0005, '计划总吨与行吨 → 8：' + pl('PL1').totalWeight + '／' + pl('PL1').rows[0].weight);
  ok(synced(pl('PL1')), '计划记了「同步改单」日志');

  console.log('\n② 多车：只改车牌对得上的那辆，rows 与总吨重拼');
  const R = () => [{ cat: '螺纹钢', spec: SPEC, weight: 10, pieces: 4, quotePrice: 1100 }];
  seed([OUT({ _id: 'L1', code: 'CK-L1', truck: '晋A11111', date: ago(3) }), OUT({ _id: 'L2', code: 'CK-L2', truck: '晋B22222', date: ago(3) })],
    [PLAN({ orderId: 'L1', orderIds: ['L1', 'L2'], totalWeight: 20, rows: R().concat(R()), trucks: [{ truckNo: '晋A11111', rows: R() }, { truckNo: '晋B22222', rows: R() }] })]);
  r = await editApprove('L2', '客户乙', IT(7, 3));
  ok(r.ok, '改第二辆车的单批准：' + (r.msg || ''));
  const p2 = pl('PL1');
  ok(p2.trucks[0].rows[0].weight === 10 && p2.trucks[1].rows[0].weight === 7, '只第二辆行吨 → 7、第一辆不动：' + p2.trucks.map(t => t.rows[0].weight).join('／'));
  ok(Math.abs(p2.totalWeight - 17) < 0.0005 && p2.rows.length === 2 && Math.abs(p2.rows[0].weight + p2.rows[1].weight - 17) < 0.0005, '总吨 17、rows 重拼：' + p2.totalWeight);
  ok(p2.customerName === '客户乙', '客户名同步');

  console.log('\n③ 只改客户名 → 计划吨数一字不动');
  seed([OUT({ date: ago(2) })], [PLAN()]);
  r = await editApprove('L', '客户丙', IT(10, 4));
  ok(r.ok && pl('PL1').customerName === '客户丙' && pl('PL1').totalWeight === 10 && pl('PL1').rows[0].weight === 10, '只回写客户名：' + pl('PL1').customerName + '／' + pl('PL1').totalWeight);

  console.log('\n④ 客户名、吨数都没变 → 计划不被碰、不记日志');
  seed([OUT({ date: ago(2) })], [PLAN({ customerName: '计划上原名' })]);
  r = await editApprove('L', null, IT(10, 4));
  ok(pl('PL1').customerName === '计划上原名' && pl('PL1').totalWeight === 10 && !synced(pl('PL1')), '无变化不回写');

  console.log('\n⑤ 封账单：直接改被拦、计划不动；解封批准后再改才回写');
  seed([OUT({ date: ago(40), saleSettleStatus: 'settled', logs: [] })], [PLAN()]);
  r = await editApprove('L', '客户乙', IT(8, 3));
  ok(!r.ok && /解封/.test(r.msg || ''), '封账单直接改被拦：' + (r.msg || ''));
  ok(pl('PL1').customerName === '客户甲' && pl('PL1').totalWeight === 10, '拦下后计划原样');
  const u = await call('o-s', { action: 'applyRequest', orderId: 'L', type: 'unseal', reason: '改客户名' });
  const ur = u.ok && await call('o-b', { action: 'reviewRequest', id: u.data && u.data.id, pass: true });
  ok(u.ok && ur && ur.ok && od('L').unsealed === true, '解封批准');
  r = await editApprove('L', '客户乙', IT(8, 3));
  ok(r.ok && pl('PL1').customerName === '客户乙' && Math.abs(pl('PL1').totalWeight - 8) < 0.0005, '解封后改单批准，计划跟着改：' + pl('PL1').customerName + '／' + pl('PL1').totalWeight);

  console.log(bad ? '\n❌ d7946 有 ' + bad + ' 项失败（' + n + ' 项）' : '\n✅ d7946 全部通过（' + n + ' 项）'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
