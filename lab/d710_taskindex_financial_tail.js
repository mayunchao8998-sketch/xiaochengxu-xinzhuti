const assert = require('assert');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
async function main() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__throwNth = null; S.__missing = [];
  for (const col of ['orders','plans','requests','reqResults','reqVerify','customer_stock_jobs','cust_stock_applies','unit_stock_jobs','unit_stock_fixes','unit_stock_diffs','diff_cases','inbound_holds','pendingReassign','counters','oplogs']) S[col] = [];
  S.users = [{ _id: 'FAKE_USER', _openid: 'FAKE_PURCHASE', role: 'purchase', orgUnit: '贸易分公司', status: 'active', phoneVerified: true }];
  S.orders = [{ _id: 'FAKE_INVOICE_PENDING', mode: 'in', date: '2026-10-01', settleStatus: 'settled', invoiceStatus: 'none', arrivalExported: true, items: [], logs: [], rev: 1 }];
  as('FAKE_PURCHASE');
  const pending = await api.main({ action: 'qTaskIndex' }); assert(pending.ok, JSON.stringify(pending));
  assert(pending.data.groups.mine.rows.some(r => r.objectId === 'FAKE_INVOICE_PENDING' && /进项发票/.test(r.nextAction)), '结算完成后的发票待办仍归物采，不冒充全链完成');
  assert(!pending.data.groups.completed.rows.some(r => r.objectId === 'FAKE_INVOICE_PENDING'));
  S.orders[0].invoiceStatus = 'invoiced';
  const finished = await api.main({ action: 'qTaskIndex' });
  assert(finished.data.groups.completed.rows.some(r => r.objectId === 'FAKE_INVOICE_PENDING'));
  console.log('d710 passed 3：采购结算后发票待办不丢，发票核销后才从任务索引进完成组；未改变业务状态口径');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
