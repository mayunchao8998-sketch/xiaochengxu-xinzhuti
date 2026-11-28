// d429 · 2026-09-27 代码：U2（第十一轮落实单；Codex E7）三份只读扫描脚本同一口径——子进程跑真 CLI（SCAN_TEST_SDK 指 lab/scan_adapter.js 只读替身）
// 断言退出码 0 / 1 / 2 / 3：空库 0、有差异 3、缺凭据 1、集合没建 / 读超时 / 扫到一半断 / 扫描期间有人写 2；非 0 输出不许有「过」字；
// 有扫描起止时刻、水位表、四栏；集合没建留人工签认栏；替身不许写库、三份脚本源码没有写调用
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const ROOT = path.join(__dirname, '..');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'd429-'));
const HIT = JSON.parse(fs.readFileSync(path.join(__dirname, 'd429_seed_hit.json'), 'utf8'));
const EMPTY = { data: { customer_stock_jobs: [], cust_stock_applies: [], diff_cases: [], customer_stock_ledger: [], reqResults: [], reqVerify: [] } };
const TOOLS = {
  t5: { file: 'tools/t5_outscan.js', need: ['customer_stock_jobs', 'cust_stock_applies', 'diff_cases'], out: d => ['--dir', d] },
  hd: { file: 'tools/halfdone_check.js', need: ['customer_stock_jobs', 'cust_stock_applies', 'diff_cases', 'customer_stock_ledger', 'reqResults', 'reqVerify'], out: d => ['--dir', d] },
  led: { file: 'tools/cust_ledger_check.js', need: ['customer_stock_jobs', 'customer_stock_ledger', 'diff_cases'], out: d => ['--out', path.join(d, 'o.csv')] }
};
let k = 0;
function run(t, seed, o) {
  o = o || {};
  const d = path.join(TMP, 'r' + (++k)), sf = path.join(TMP, 's' + k + '.json');
  fs.writeFileSync(sf, JSON.stringify(seed)); fs.mkdirSync(d);
  const env = Object.assign({}, process.env, { SCAN_TEST_SDK: 'lab/scan_adapter.js', SCAN_TEST_SEED: sf, TENCENTCLOUD_SECRETID: 'id', TENCENTCLOUD_SECRETKEY: 'key' });
  if (o.noKey) delete env.TENCENTCLOUD_SECRETKEY;
  if (o.blockOut) fs.writeFileSync(path.join(d, 'blk'), 'x');   // 输出落点压在一个文件底下：写不出去，走 CLI 的 catch
  const args = [TOOLS[t].file].concat(o.noArgs ? [] : ['--env', 'e'].concat(TOOLS[t].out(o.blockOut ? path.join(d, 'blk', 'x') : d)));
  const r = cp.spawnSync('node', args, { cwd: ROOT, env: env, encoding: 'utf8' });
  let files = '';
  if (fs.existsSync(d)) fs.readdirSync(d).forEach(f => { files += fs.readFileSync(path.join(d, f), 'utf8'); });
  const all = r.stdout + r.stderr + files;
  return { code: r.status, out: r.stdout + r.stderr, all: all, seedAfter: fs.readFileSync(sf, 'utf8'), seedBefore: JSON.stringify(seed) };
}
const noGuo = s => !/过/.test(s.replace(/超过/g, ''));
const hasFrame = s => /扫描开始,20\d\d-/.test(s) && /扫描结束,20\d\d-/.test(s) && /各集合水位\n集合,首次读取,末次读取,读出条数,开扫前总数,扫完后总数/.test(s) && /读取完成,/.test(s) && /无差异,/.test(s) && /差异已处置,/.test(s) && /已通知现场,/.test(s);
const clone = x => JSON.parse(JSON.stringify(x));

for (const t of Object.keys(TOOLS)) {
  const T = TOOLS[t];
  let r = run(t, EMPTY);
  ok(r.code === 0 && hasFrame(r.out) && /读取完成,是/.test(r.out) && /无差异,是/.test(r.out) && /交审核：.* 过/.test(r.out), '★ 429-1 ' + t + ' 空库读全：退出 0、起止时刻 + 水位 + 四栏、交审核「过」');
  T.need.forEach(c => ok(new RegExp('\\n' + c + ',20\\d\\d-.*,0,0\\n').test(r.out), '429-1w ' + t + ' 水位表有 ' + c + '（首次读取时刻、开扫前 0、扫完后 0）'));
  r = run(t, HIT);
  ok(r.code === 3 && hasFrame(r.out) && /读取完成,是/.test(r.out) && /无差异,否（\d+ 件）/.test(r.out) && /交审核：.* 有差异待处置/.test(r.out) && noGuo(r.out), '★ 429-2 ' + t + ' 有差异：退出 3、无差异栏写件数、交审核「有差异待处置」、没有「过」字');
  r = run(t, EMPTY, { noKey: true });
  ok(r.code === 1 && /用法/.test(r.out) && noGuo(r.out), '429-3 ' + t + ' 缺密钥：打用法、退出 1');
  r = run(t, EMPTY, { noArgs: true });
  ok(r.code === 1 && /用法/.test(r.out), '429-3b ' + t + ' 缺参数：打用法、退出 1');
  for (const c of T.need) {
    const s = clone(HIT); delete s.data[c]; s.missing = [c];
    r = run(t, s);
    ok(r.code === 2 && new RegExp('不具备完整扫描条件（集合不存在：[^）]*' + c).test(r.all) && noGuo(r.all) && new RegExp('不适用签认（环境已核对、业务从未启用）,' + c + ',签认人：,日期：').test(r.out) && /交审核：.* 作废重跑/.test(r.out), '★ 429-4 ' + t + ' 集合 ' + c + ' 没建：不具备完整扫描条件、退出 2、全部输出没有「过」字、留人工签认栏');
  }
  const s0 = clone(EMPTY); delete s0.data.customer_stock_jobs; delete s0.data.cust_stock_applies; delete s0.data.diff_cases; delete s0.data.customer_stock_ledger; delete s0.data.reqResults; delete s0.data.reqVerify;
  s0.missing = T.need.slice();
  r = run(t, s0);
  ok(r.code === 2 && noGuo(r.all) && !/不适用,|判不适用/.test(r.all), '★ 429-4b ' + t + ' 必要集合全没建：退出 2、没有「过」字、脚本不自己判「不适用」');
  for (const c of T.need) {
    const s = clone(HIT); s.throwOn = { [c]: 'database request timeout (d429)' };
    r = run(t, s);
    ok(r.code === 2 && noGuo(r.all) && /读取完成,否/.test(r.out) && /交审核：.* 作废重跑/.test(r.out), '★ 429-5 ' + t + ' ' + c + ' 数条数超时：退出 2、读取完成栏「否」、没有「过」字');
  }
  for (const g of [0, 1, 2]) {
    const s = clone(HIT); s.fail = { afterGets: g };
    r = run(t, s);
    ok(r.code === 2 && noGuo(r.all), '★ 429-6 ' + t + ' 第 ' + (g + 1) + ' 次读起断了（扫到一半）：退出 2、没有「过」字（退出 ' + r.code + '）');
  }
  r = run(t, HIT, { blockOut: true });
  ok(r.code === 2 && /没跑完，作废重跑/.test(r.out) && noGuo(r.all), '★ 429-6c ' + t + ' 扫完写不出结果（抛异常走 catch）：没跑完作废重跑、退出 2、没有「过」字（退出 ' + r.code + '）');
  for (const c of ['customer_stock_jobs', 'diff_cases']) {
    const s = clone(EMPTY); s.grow = { afterGets: 1, col: c, row: { _id: 'late1', code: 'LATE-1', status: 'open', bizType: 'custstock', bizId: 'x', direction: 'in' } };
    r = run(t, s);
    ok(r.code === 2 && /扫描期间有变动，需停写后重跑/.test(r.out) && new RegExp(c + ' 0→1').test(r.out) && noGuo(r.all), '★ 429-7 ' + t + ' 扫描期间 ' + c + ' 多了一条：扫描期间有变动需停写后重跑、退出 2、没有「过」字');
  }
  r = run(t, HIT);
  ok(r.seedAfter === r.seedBefore, '429-8 ' + t + ' 种子文件跑完一字没变');
}
// 替身只读、脚本源码没有写调用
const A = require('./scan_adapter.js');
const col = A.init({ env: 'e', secretId: 'a', secretKey: 'b' }).database().collection('diff_cases');
ok(['add', 'update', 'set', 'remove'].every(m => { try { col[m]({}); return false; } catch (e) { return /只读/.test(e.message); } }), '429-9 替身 add / update / set / remove 一律抛「只读」');
let threw = false; try { A.init({ env: 'e', secretId: 'a' }); } catch (e) { threw = true; }
ok(threw, '429-9b 替身缺密钥抛错（同真 SDK 形状）');
ok(['tools/scan_common.js', 'tools/t5_outscan.js', 'tools/halfdone_check.js', 'tools/cust_ledger_check.js'].every(f => !/\.(add|update|set|remove|batch|runTransaction)\s*\(/.test(fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\/\/.*$/mg, ''))), '429-10 四份脚本源码没有写库调用');
// 2026-09-27 U2 隔离审查加固：演练替身生效时报告标演练；track 包过的库写方法运行时就抛
for (const t of Object.keys(TOOLS)) {
  r = run(t, EMPTY);
  ok(r.code === 0 && /^\s*【演练模式：SCAN_TEST_SDK 替身库，非线上数据，不能交审核】/m.test(r.all) && /交审核：.*【演练模式/.test(r.out), '429-11 ' + t + ' 演练替身跑出的报告：正文前和交审核那行都标「演练模式」');
}
const SC = require('../tools/scan_common.js');
const vv = () => SC.verdict({ need: ['diff_cases'], pre: { diff_cases: 0 }, post: { diff_cases: 0 }, water: {}, start: Date.now(), end: Date.now(), hits: 0 });
const keep = process.env.SCAN_TEST_SDK;
delete process.env.SCAN_TEST_SDK; const vReal = vv();
process.env.SCAN_TEST_SDK = 'x'; const vDrill = vv();
if (keep === undefined) delete process.env.SCAN_TEST_SDK; else process.env.SCAN_TEST_SDK = keep;
ok(vReal.label === '过' && !/演练/.test(vReal.text) && /演练模式/.test(vDrill.label) && /演练模式/.test(vDrill.text), '429-11b 没设 SCAN_TEST_SDK 不标演练、设了就标');
const tdb = SC.track(A.init({ env: 'e', secretId: 'a', secretKey: 'b' }).database()).db;
const wr = f => { try { f(); return false; } catch (e) { return /只读扫描：不许写库/.test(e.message); } };
ok(['add', 'update', 'set', 'remove'].every(m => wr(() => tdb.collection('diff_cases')[m]({})) && wr(() => tdb.collection('diff_cases').where({}).limit(1)[m]({}))), '429-12 track 包过的库：集合和链式查询上 add / update / set / remove 都抛「只读扫描」（不靠替身兜）');
fs.rmSync(TMP, { recursive: true, force: true });
console.log(bad ? '\n❌ ' + bad + ' / ' + n + ' 条不过' : '\n✅ ' + n + ' 条全部通过');
process.exit(bad ? 1 : 0);
