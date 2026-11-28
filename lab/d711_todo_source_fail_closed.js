const assert = require('assert'), fs = require('fs');
if (process.env.D711_MUT === '1') {
  const original = fs.readFileSync;
  fs.readFileSync = function(file, encoding) {
    const raw = original.apply(this, arguments);
    if (typeof file !== 'string' || !file.endsWith('/cloudfunctions/api/index.js')) return raw;
    let source = String(raw); const a = source.indexOf('async function actQTodo(me, e)'), b = source.indexOf('\nasync function ', a + 1);
    assert(a >= 0 && b > a, '反证锚点必须存在');
    const body = source.slice(a, b); assert(body.includes('.catch(readDownErr)'), '反证必须真的撤掉修复');
    source = source.slice(0, a) + body.replaceAll('.catch(readDownErr)', '.catch(emptyUnlessTooMany)') + source.slice(b);
    return encoding ? source : Buffer.from(source);
  };
}
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__throwNth = null; S.__missing = []; S.__newGate = 'on';
  S.users = [{ _id: 'FAKE_ADMIN_USER', _openid: 'FAKE_ADMIN', role: 'admin', status: 'active', phoneVerified: true }];
  for (const col of ['orders','plans','requests','reqResults','reqVerify','oplogs','counters','millstock','customer_stock_jobs','customer_stock_ledger','diff_cases','pendingReassign','inbound_holds']) S[col] = [];
  as('FAKE_ADMIN');
}
async function main() {
  const failed = [];
  for (const col of ['requests', 'users', 'inbound_holds']) {
    seed(); S.__throwNth = { col, when: w => col === 'inbound_holds' ? w.status === 'open' : w.status === 'pending' };
    const result = await api.main({ action: 'qTodo' });
    const success = !result.ok && result.msg === '暂时办不了，请稍后再试';
    console.log((success ? 'PASS ' : 'FAIL ') + col + ' 读取失败不冒充空待办 ' + JSON.stringify(result));
    if (!success) failed.push(col);
  }
  assert.deepStrictEqual(failed, [], '失败关闭缺口：' + failed.join('、'));
  console.log('d711 passed 3：旧 qTodo 也不能读失败假空；纯内存反证可撤修复');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
