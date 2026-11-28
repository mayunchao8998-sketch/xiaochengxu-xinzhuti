// T5 性能：临近上限时各动作读 plans 的次数，按每页延时推算 / 实测墙钟
const C = require('./common');
const { S, call, seed, SPECS } = C;
const P = Object.getPrototypeOf(C.stub.database().collection('plans'));
const og = P.get;
let reads = 0, DELAY = 0;
P.get = async function () { if (this.name === 'plans' && (C.isLkRead(this.w) || C.isIsgRead(this.w))) { reads++; if (DELAY) await new Promise(r => setTimeout(r, DELAY)); } return og.apply(this, arguments); };
async function measure(label, NL, NI, fn) {
  seed(NL, NI, { noNoise: true });
  reads = 0; const t0 = Date.now();
  const r = await fn();
  const ms = Date.now() - t0;
  console.log('  ' + label + ' L' + NL + '/I' + NI + '：占用读 ' + reads + ' 页，墙钟 ' + ms + 'ms（每页 ' + DELAY + 'ms）→ ' + (r.ok ? 'ok' : r.msg).slice(0, 50));
  return reads;
}
const addPending = () => S.plans.push({ _id: 'rv1', schemeCode: 'JHRV1', status: 'pending', mode: 'lock', orgUnit: '仓储物流分公司', customerName: '甲公司', companyKey: '甲公司', salesManager: '业务', salesOpenid: 'o-s', rev: 0,
  rows: [{ cat: '螺纹钢', spec: SPECS[2], weight: 0.5, quotePrice: 3300 }], createTime: new Date() });
(async () => {
  for (const d of [0, 250]) {
    DELAY = d;
    for (const [NL, NI] of [[19999, 0], [10000, 9999], [19999, 19999]]) {
      if (d && NL + NI > 20000) continue;
      await measure('客户现货', NL, NI, () => call('o-g', { action: 'qGuestStock' }));
      await measure('提计划', NL, NI, () => C.sub(SPECS[1], 0.5));
      await measure('审批批准', NL, NI, () => { addPending(); return call('o-b', { action: 'reviewPlan', id: 'rv1', pass: true, rev: 0 }); });
      await measure('锁货出提货单', NL, NI, () => { const p = S.plans.find(x => x.status === 'locked'); p.trucks = [{ truckNo: '晋A1', driver: '司', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows: p.rows }]; p.salesOpenid = 'o-s'; p.salesManager = '业务'; return call('o-s', { action: 'issuePickup', id: p._id }); });
    }
  }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
