const assert = require('assert');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let count = 0;
function seed(n) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwNth = null; S.__throwOn = null;
  S.users = [{ _id: 'FAKE_USER', _openid: 'FAKE_ADMIN', role: 'admin', status: 'active', phoneVerified: true }];
  S.customer_stock_jobs = Array.from({ length: n + 1 }, (_, i) => Object.assign({ _id: 'FAKE_' + i, direction: 'in', status: 'rejected', rows: [], logs: [], rev: 1 }, i ? { redoOf: 'FAKE_' + (i - 1) } : {}));
  S.diff_cases = []; S.orders = []; S.reqResults = []; S.counters = []; S.oplogs = [];
  as('FAKE_ADMIN');
}
async function probe() { return api.main({ action: 'resolveBiz', bizType: 'cs', bizId: 'FAKE_0' }); }
async function main() {
  const failures = [];
  async function run(label, n, mutate, expectedId) {
    seed(n); if (mutate) mutate(); const result = await probe();
    const correct = expectedId ? result.ok && result.data.ok && result.data.currentId === expectedId : !result.ok && result.msg === '暂时办不了，请稍后再试';
    console.log((correct ? 'PASS ' : 'FAIL ') + label + ' ' + JSON.stringify(result)); count++;
    if (!correct) failures.push(label);
  }
  await run('六次重提不能仍落第五张', 6, null, 'FAKE_6');
  await run('三十二跳边界能找到唯一末端', 32, null, 'FAKE_32');
  await run('超上限明确失败，不回半截', 33, null, null);
  await run('循环明确失败', 2, () => { S.customer_stock_jobs[0].redoOf = 'FAKE_2'; }, null);
  await run('分叉重提不能任选第一张', 1, () => { S.customer_stock_jobs.push({ _id: 'FAKE_BRANCH', redoOf: 'FAKE_0', direction: 'in', status: 'rejected', rows: [], logs: [] }); }, null);
  assert.deepStrictEqual(failures, [], failures.join('、'));
  console.log('d704 passed ' + count);
}
main().catch(e => { console.error(e); process.exitCode = 1; });
