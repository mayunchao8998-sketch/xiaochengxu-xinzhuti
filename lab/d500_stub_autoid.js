// d500 · 2026-10-03 代码：共用桩查询时给缺 _id 的行补 '~auto' _id（改动清单 204，审核 10-03 核桩三问＋反证）
// 背景：202 尾巴 3 起 api readAll 遇非字符串 _id 整次失败（真库每行都有字符串 _id），演练手写种子常不写 _id → d151、d321 误红；桩在 where().get() 时补。
// 一  写回：补的 _id 写进桩里存储的那一行，之后 doc(id).get()、doc(id).update() 取到同一行
// 二  稳定：同一份种子多次查（不同条件）拿到同一个 _id；已有 _id 不动；'~auto' 排在显式 _id 之后
// 三  不盖产品 bug：add、doc().set() 本来就给 _id（同真库自动生成），补丁只碰演练直接塞进存储的行；关掉补丁 add 照样有 _id
// 反证：LAB_NO_FILL_IDS=1 关掉自动补 → 种子行查完仍无 _id；api readAll 读不写 _id 的种子必须整次失败（tooMany）
//   清单 206 改：原 N2 用 d151 作反证，206 起 d151／d321／d299 种子都写了显式 _id（关掉补丁也全过），N2 改为本文件子进程直接读一份不写 _id 的种子（D500_N2=1）
// 用法：node lab/d500_stub_autoid.js        （D500_CHILD=1 只跑一～三，不跑反证）
const path = require('path'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const sdk = require('wx-server-sdk');
const S = sdk.__STORE, db = sdk.database();
let fail = 0, n = 0;
function ok(id, c, m) { n++; if (c) console.log('✅', id, m); else { fail++; console.log('❌', id, m); } }
const OFF = !!process.env.LAB_NO_FILL_IDS;

if (process.env.D500_N2) {   // 清单 206：N2 子进程——api readAll 读演练塞进存储、不写 _id 的两行
  const fs = require('fs'), rd = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s0 = rd.apply(fs, arguments);
    if (!/[\\/]cloudfunctions[\\/]api[\\/]index\.js$/.test(String(f))) return s0;
    const t = String(s0), k = '\nfunction emptyUnlessTooMany(';
    if (t.indexOf(k) < 0) throw new Error('改写找不到原文：' + k);
    return t.split(k).join('\nmodule.exports.__readAll = readAll;' + k);
  };
  S.t500n2 = [{ name: 'a' }, { name: 'b' }];
  const api = require('./load').load('cloudfunctions/api/index.js');
  api.__readAll('t500n2').then(function (r) { console.log('N2READ ' + r.data.length); process.exit(0); },
    function (e) { console.log('N2ERR ' + (e && e.tooMany ? 'tooMany' : (e && e.message))); process.exit(1); });
  return;
}

(async function () {
  // 一 写回
  S.t500 = [{ name: 'a', x: 1 }, { _id: 'zz-explicit', name: 'b', x: 1 }, { name: 'c', x: 1 }];
  const r1 = (await db.collection('t500').where({}).get()).data;
  const idA = r1.filter(function (d) { return d.name === 'a'; })[0]._id;
  if (OFF) {
    ok('off1', idA === undefined && S.t500[0]._id === undefined, '关掉补丁：种子行查完仍无 _id（' + idA + '）');
    const ad = await db.collection('t500').add({ data: { name: 'd' } });
    ok('off2', typeof ad._id === 'string' && /^id/.test(ad._id), '关掉补丁 add 照样给 _id（' + ad._id + '）');
    console.log(fail ? '有红' : '全过', n); process.exit(fail ? 1 : 0);
  }
  ok('w1', typeof idA === 'string' && /^~auto\d{8}$/.test(idA), '缺 _id 的行查询时补上（' + idA + '）');
  ok('w2', S.t500[0]._id === idA, '补的 _id 写回桩存储那一行');
  const g = (await db.collection('t500').doc(idA).get()).data;
  ok('w3', g.name === 'a', 'doc(补的 _id).get() 取到同一行');
  await db.collection('t500').doc(idA).update({ data: { x: 2 } });
  ok('w4', S.t500[0].x === 2 && S.t500[2].x === 1, 'doc(补的 _id).update() 改的是同一行、不串行');

  // 二 稳定
  const r2 = (await db.collection('t500').where({ name: 'a' }).get()).data;
  const r3 = (await db.collection('t500').where({}).get()).data;
  ok('s1', r2[0]._id === idA && r3.filter(function (d) { return d.name === 'a'; })[0]._id === idA, '同一份种子再查两次（不同条件）_id 不变');
  const idC = S.t500[2]._id;
  ok('s2', S.t500[1]._id === 'zz-explicit' && idC !== idA && /^~auto/.test(idC), '已有 _id 不动；两行补的不重号');
  ok('s3', 'zz-explicit' < idA && 'zz-explicit' < idC, "'~auto' 按字符串排在显式 _id 之后（游标顺序确定）");

  // 三 不盖产品 bug
  const ad = await db.collection('t500').add({ data: { name: 'd' } });
  const rowD = S.t500.filter(function (d) { return d.name === 'd'; })[0];
  ok('p1', typeof ad._id === 'string' && /^id/.test(ad._id) && rowD._id === ad._id, 'add 漏写 _id 时桩照真库自动给（id…），不是 ~auto 补的');
  await db.collection('t500').doc('set-x').set({ data: { name: 'e' } });
  ok('p2', S.t500.filter(function (d) { return d.name === 'e'; })[0]._id === 'set-x', 'doc(id).set() 新建行带 _id');
  await db.collection('t500').where({}).get();
  ok('p3', S.t500.filter(function (d) { return /^~auto/.test(d._id); }).length === 2, '补丁只碰演练直接塞进存储的两行（a、c），add/set 建的行不碰');

  if (!process.env.D500_CHILD) {
    const env = Object.assign({}, process.env, { LAB_NO_FILL_IDS: '1', D500_CHILD: '1' });
    const c0 = cp.spawnSync('node', [__filename], { cwd: __dirname, env: env, encoding: 'utf8', timeout: 300000 });
    ok('N1', c0.status === 0 && /off1/.test(c0.stdout), '反证：关掉补丁后种子行无 _id、add 仍有 _id（rc=' + c0.status + '）');
    const c1 = cp.spawnSync('node', [__filename], { cwd: __dirname, env: Object.assign({}, env, { D500_N2: '1' }), encoding: 'utf8', timeout: 300000 });
    const c2 = cp.spawnSync('node', [__filename], { cwd: __dirname, env: Object.assign({}, process.env, { D500_CHILD: '1', D500_N2: '1' }), encoding: 'utf8', timeout: 300000 });
    ok('N2', c1.status !== 0 && /N2ERR tooMany/.test(c1.stdout) && c2.status === 0 && /N2READ 2/.test(c2.stdout),
      '反证：关掉自动补 _id 后 api readAll 读不写 _id 的种子整次失败（' + (c1.stdout || c1.stderr || '').trim().slice(-120) + '），开着读全（' + (c2.stdout || c2.stderr || '').trim().slice(-120) + '）');
  }
  console.log(fail ? '有红' : '全过', n);
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('❌ 崩', e && e.stack); process.exit(2); });
