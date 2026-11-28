'use strict';
// 撤掉权威根核对，会把已判完的请求重新列成待处理；未知状态不能伪造完成。
const assert = require('assert'), { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
function seed() {
  for (const k of Object.keys(S)) if (!/^__/.test(k)) delete S[k];
  S.__throwOn = null; S.__throwNth = null; S.__missing = [];
  for (const k of ['orders','plans','requests','reqResults','reqVerify','customer_stock_jobs','cust_stock_applies','unit_stock_jobs','unit_stock_fixes','unit_stock_diffs','diff_cases','inbound_holds','pendingReassign','counters','oplogs']) S[k] = [];
  S.users = [{ _id: 'FAKE_ADMIN_ID', _openid: 'FAKE_ADMIN', role: 'admin', status: 'active' }];
  S.reqResults = [{ _id: 'FAKE_ROOT', openid: 'FAKE_SALES', code: 'void' }];
  S.reqVerify = [{ _id: 'rv_FAKE_ROOT', openid: 'FAKE_SALES', rootReqId: 'FAKE_ROOT', status: 'open' }];
  as('FAKE_ADMIN');
}
async function query() { const r = await api.main({ action: 'qTaskIndex' }); assert(r.ok, JSON.stringify(r)); return r.data; }
async function main() {
  seed(); let result = await query();
  assert(!result.groups.mine.rows.some(r => r.objectId === 'rv_FAKE_ROOT'), '根已判完不能只按旧case open重新派待办');
  assert(result.groups.completed.rows.some(r => r.objectId === 'rv_FAKE_ROOT'));
  assert.strictEqual(S.reqVerify[0].status, 'open', '只读不能悄悄关case');
  S.reqResults[0].code = 'verify'; result = await query();
  assert(result.groups.mine.rows.some(r => r.objectId === 'rv_FAKE_ROOT'));
  S.inbound_holds = [{ _id: 'FAKE_HOLD_UNKNOWN', status: 'FAKE_UNKNOWN', byOpenid: 'FAKE_SALES' }];
  result = await query();
  assert(!result.groups.completed.rows.some(r => r.objectId === 'FAKE_HOLD_UNKNOWN'), '未登记状态不能当完成');
  assert(result.noSource.includes('inbound_holds'));
  console.log('d715 passed：核实根权威完成、只读不补写、仍verify待办、未知入库核对状态无源');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
