// 只读核对生产预付记录。只输出汇总和指纹，不输出批次、经办人、凭证或账号。
// 用法：TENCENTCLOUD_SECRETID=… TENCENTCLOUD_SECRETKEY=… node tools/fund_config_readonly.js --env <云环境 ID>
const crypto = require('crypto');
const FB = require('../cloudfunctions/api/fundbatch.js');
const LEDGER = require('./cust_ledger_check.js');
const SC = require('./scan_common.js');

const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
function summary(d) {
  const raw = d && d.fundBatches;
  const rows = Array.isArray(raw) ? raw : [];
  const c = FB.classifyFund(rows);
  const amounts = rows.map(x => Number(x && x.amount));
  const rawSum = amounts.every(Number.isFinite) ? Math.round(amounts.reduce((a, b) => a + b, 0) * 100) / 100 : null;
  const stored = !d || d.fundLimit === undefined ? null : Number(d.fundLimit);
  const recognized = rows.length ? FB.fundTotal(rows) : null;
  return {
    exists: !!d,
    fundLimitStored: stored,
    batchField: raw === undefined ? 'missing' : Array.isArray(raw) ? 'array' : 'invalid',
    batchCount: rows.length,
    recognizedPayCount: c.pays.length,
    pendingCount: c.pending.length,
    pendingPositiveCount: c.pending.filter(x => x.amount > 0).length,
    rawBatchSum: rawSum,
    recognizedTotal: recognized,
    storedMatchesBatches: rows.length && Number.isFinite(stored) ? Math.abs(stored - recognized) < 0.005 : null
  };
}
async function scan(db) {
  const r1 = await SC.track(db).db.collection('millstock').doc('CONFIG').get();
  const r2 = await SC.track(db).db.collection('millstock').doc('CONFIG').get();
  if (hash(r1.data) !== hash(r2.data)) throw new Error('两次读取之间记录发生变化，结果作废');
  // wx-server-sdk 返回对象，Node SDK 的 doc.get 返回数组；空数组代表不存在。
  const d = Array.isArray(r1.data) ? (r1.data[0] || null) : r1.data;
  return Object.assign(summary(d), { fingerprint: hash(r1.data) });
}
module.exports = { summary, scan };

if (require.main === module) {
  const ix = process.argv.indexOf('--env');
  const db = ix > 0 ? LEDGER.initDb(process.argv[ix + 1]) : null;
  if (!db) { console.error('需要 --env 和只读子账号环境变量；请勿使用主账号凭据'); process.exit(1); }
  scan(db).then(r => { console.log(JSON.stringify(r, null, 2)); process.exit(0); })
    .catch(e => { console.error('只读核对未完成：' + SC.errText(e)); process.exit(2); });
}
