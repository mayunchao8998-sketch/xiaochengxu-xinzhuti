// 2026-09-27 U2（第十一轮落实单）：三份只读扫描脚本子进程演练用的替身 SDK——形状同 @cloudbase/node-sdk：init({ env, secretId, secretKey }).database()
// 由脚本 initDb 在设了 SCAN_TEST_SDK 时 require；底下是演练桩库，按 SCAN_TEST_SEED（JSON 文件）灌数：
//  { data: { 集合: [行] }, missing: [没建的集合], throwOn: { 集合: 报错原文 }, grow: { afterGets: k, col, row }, fail: { afterGets: k } }
//  missing 对 count 也生效（桩自带 count 不认）；grow：第 k 次读之后往 col 塞一行，模拟扫描期间有人写库；fail：前 k 次读照常、之后每次读都超时，模拟扫到一半断了
// 只读：不暴露写接口（add / update / set / remove 一律抛错）
const fs = require('fs'), path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { S } = require('./load');
const stub = require('wx-server-sdk').database();

const seed = process.env.SCAN_TEST_SEED ? JSON.parse(fs.readFileSync(process.env.SCAN_TEST_SEED, 'utf8')) : {};
Object.keys(seed.data || {}).forEach(k => { S[k] = seed.data[k]; });
S.__missing = seed.missing || [];
S.__throwOn = seed.throwOn || null;
let gets = 0;
const afterGet = () => { gets++; const g = seed.grow; if (g && gets === g.afterGets) (S[g.col] = S[g.col] || []).push(g.row); };
const noWrite = () => { throw new Error('scan_adapter 只读：不许写库'); };
const wrap = (name, q) => ({
  where: w => wrap(name, q.where(w)),
  orderBy: (a, b) => wrap(name, q.orderBy(a, b)),
  skip: n => wrap(name, q.skip(n)),
  limit: n => wrap(name, q.limit(n)),
  get: async () => {
    if (seed.fail && gets >= seed.fail.afterGets) { const e = new Error('database request timeout (scan_adapter)'); e.errCode = -501001; throw e; }
    const r = await q.get(); afterGet(); return r;
  },
  count: async () => {
    if ((S.__missing || []).indexOf(name) >= 0) { const e = new Error('database collection not exists'); e.errCode = -502005; throw e; }
    if (S.__throwOn && S.__throwOn[name]) { const e = new Error(S.__throwOn[name]); e.errCode = -501001; throw e; }
    return q.count();
  },
  add: noWrite, update: noWrite, set: noWrite, remove: noWrite
});
module.exports = {
  init: o => {
    if (!o || !o.env || !o.secretId || !o.secretKey) throw new Error('scan_adapter：缺 env / 密钥');
    return { database: () => ({ collection: n => wrap(n, stub.collection(n)), command: stub.command }) };
  }
};
