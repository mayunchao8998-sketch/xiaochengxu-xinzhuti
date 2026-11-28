// V1-4：服务端故障不能冒充无权、不存在或旧版本仍有效。
const assert = require('assert');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let count = 0;
function check(value, message) { assert(value, message); console.log('PASS ' + (++count) + ' ' + message); }
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwNth = null; S.__throwOn = null;
  S.users = [{ _id: 'FAKE_USER', _openid: 'FAKE_ACTOR', role: 'admin', status: 'active', phoneVerified: true }];
  S.plans = [{ _id: 'FAKE_PLAN', status: 'pending', rows: [], trucks: [], logs: [], rev: 1 }];
  S.orders = [{ _id: 'FAKE_ORDER', mode: 'in', date: '2026-10-01', items: [], logs: [] }];
  S.customer_stock_jobs = [{ _id: 'FAKE_OLD', direction: 'in', status: 'rejected', rows: [], logs: [], rev: 1 },
    { _id: 'FAKE_NEW', redoOf: 'FAKE_OLD', direction: 'in', status: 'pending_approval', rows: [], logs: [], rev: 1 }];
  S.reqResults = []; S.oplogs = []; S.counters = []; S.diff_cases = [];
  as('FAKE_ACTOR');
}
async function main() {
  const defects = [];
  for (const [kind, col, id] of [['plan', 'plans', 'FAKE_PLAN'], ['order', 'orders', 'FAKE_ORDER']]) {
    seed(); S.__throwNth = { col, doc: true, when: w => w._id === id };
    const r = await api.main({ action: 'resolveBiz', bizType: kind, bizId: id });
    try { check(!r.ok && r.msg === '暂时办不了，请稍后再试', kind + ' 读失败明确可重试，不冒充无权'); }
    catch (e) { defects.push(e.message + ' actual=' + JSON.stringify(r)); }
  }
  seed(); S.__throwNth = { col: 'customer_stock_jobs', when: w => w.redoOf === 'FAKE_OLD' };
  const r = await api.main({ action: 'resolveBiz', bizType: 'cs', bizId: 'FAKE_OLD' });
  try { check(!r.ok && r.msg === '暂时办不了，请稍后再试', '重提链读失败不返回旧单成功'); }
  catch (e) { defects.push(e.message + ' actual=' + JSON.stringify(r)); }
  seed();
  const missing = await api.main({ action: 'resolveBiz', bizType: 'plan', bizId: 'FAKE_ABSENT' });
  check(missing.ok && !missing.data.ok && missing.data.reason === '无权限或不存在', '真正不存在仍保持统一拒绝');
  seed();
  const good = await api.main({ action: 'resolveBiz', bizType: 'cs', bizId: 'FAKE_OLD' });
  check(good.ok && good.data.ok && good.data.currentId === 'FAKE_NEW', '读取正常时仍直达当前重提版本');
  assert.deepStrictEqual(Object.keys(good.data).sort(), ['currentId', 'ok', 'parent', 'reason'], 'resolver 不下发业务内容');
  if (defects.length) throw new Error(defects.join('\n'));
  console.log('d700 passed ' + count);
}
main().catch(e => { console.error(e); process.exitCode = 1; });
