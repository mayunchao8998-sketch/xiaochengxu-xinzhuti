const assert = require('assert');
const { summary, scan } = require('../tools/fund_config_readonly.js');
const rows = [
  { id: 'a', date: '2026-08-14', amount: 4800000 },
  { id: 'b', date: '2026-09-10', amount: 1300000 },
  { id: 'c', date: '2026-10-01', amount: 1850000 }
];
const s = summary({ fundLimit: 0, fundBatches: rows });
assert(s.batchCount === 3 && s.rawBatchSum === 7950000 && s.recognizedTotal === 7950000 && s.storedMatchesBatches === false);
assert(summary({ fundLimit: 0, fundBatches: [] }).recognizedTotal === null);
const bad = summary({ fundLimit: 0, fundBatches: [{ id: 'x', date: '2026-10-01', amount: 100, kind: 'unknown' }] });
assert(bad.pendingPositiveCount === 1 && bad.recognizedTotal === 0);
let calls = 0;
const db = { collection() { return { doc() { return { async get() { calls++; return { data: { fundLimit: 0, fundBatches: rows } }; } }; } }; } };
scan(db).then(async r => {
  assert(calls === 2 && r.fingerprint && r.recognizedTotal === 7950000);
  const nodeDb = { collection() { return { doc() { return { async get() {
    return { data: [{ fundLimit: 7950000, fundBatches: rows }] };
  } }; } }; } };
  const nodeResult = await scan(nodeDb);
  assert.strictEqual(nodeResult.recognizedTotal, 7950000, 'Node SDK 数组响应必须读到三笔预付');
  let n = 0;
  const changing = { collection() { return { doc() { return { async get() {
    n++; return { data: { fundLimit: n, fundBatches: [] } };
  } }; } }; } };
  await assert.rejects(scan(changing), /记录发生变化/);
  console.log('d989 额度只读核对通过');
})
  .catch(e => { console.error(e); process.exitCode = 1; });
