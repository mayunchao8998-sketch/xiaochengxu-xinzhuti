// d451 · V3（第十二轮；Codex 第十一轮 §二）云测试种子脚本：非白名单环境拒写、白名单内按矩阵写、重跑不叠加
// 子进程跑真 CLI，SEED_TEST_SDK 指一个临时替身：记下 init 调用和每次写入；反证每条都有
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const ROOT = path.join(__dirname, '..');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'd451-'));
const LOG = path.join(TMP, 'log.json'), FAKE = path.join(TMP, 'fake.js');
fs.writeFileSync(FAKE, `const fs = require('fs'); const L = ${JSON.stringify(LOG)};
function rd() { try { return JSON.parse(fs.readFileSync(L, 'utf8')); } catch (e) { return { init: [], set: {} }; } }
function wr(x) { fs.writeFileSync(L, JSON.stringify(x)); }
module.exports = { init(o) { const x = rd(); x.init.push(o.env); wr(x);
  return { database() { return { collection(c) { return { doc(id) { return { async set(a) { if (process.env.D451_FAIL && Object.keys(rd().set).length >= 3) throw new Error('timeout (d451)'); const y = rd(); y.set[c + '/' + id] = a.data; wr(y); return {}; } }; } }; } }; } }; } };`);
const run = (args, o) => {
  o = o || {};
  const env = Object.assign({}, process.env, { SEED_TEST_SDK: FAKE, TENCENTCLOUD_SECRETID: 'id', TENCENTCLOUD_SECRETKEY: 'key' });
  if (o.fail) env.D451_FAIL = '1';
  const r = cp.spawnSync('node', ['tools/cloudtest/seed.js'].concat(args), { cwd: ROOT, env: env, encoding: 'utf8' });
  return { code: r.status, out: r.stdout + r.stderr };
};
const log = () => { try { return JSON.parse(fs.readFileSync(LOG, 'utf8')); } catch (e) { return { init: [], set: {} }; } };
const SEED = require('../tools/cloudtest/seed.js');
const OK_ENV = SEED.ENV_ALLOW[0];

console.log('\n【d451】V3 云测试种子：环境白名单');
console.log('\n① 非白名单拒写');
for (const e of ['cloud1-prod-000', 'cloud1-d9gdwe3szfcb6652b-x', 'CLOUD1-D9GDWE3SZFCB6652B', '']) {
  const r = run(e ? ['--env', e] : []);
  ok(r.code === 1 && /不在测试白名单，不写/.test(r.out) && log().init.length === 0 && !Object.keys(log().set).length, '环境「' + (e || '没给') + '」：退出 1，SDK 没初始化，一条没写');
}
ok(SEED.ENV_ALLOW.length === 1 && OK_ENV === 'cloud1-d9gdwe3szfcb6652b', '白名单只有测试环境一个（云测试-环境记录）');
const src = fs.readFileSync(path.join(ROOT, 'tools/cloudtest/seed.js'), 'utf8');
ok(src.indexOf('if (!envAllowed(env))') > 0 && src.indexOf('if (!envAllowed(env))') < src.indexOf('.init('), '白名单核对在 SDK 初始化之前');

(async () => {
  let n = 0; const fdb = { collection() { return { doc() { return { async set() { n++; return {}; } }; } }; } };
  const tries = [{ env: 'cloud1-prod-000' }, {}, { env: OK_ENV + ' ' }];
  let rej = 0;
  for (const o of tries) { try { await SEED.run(fdb, Object.assign({ openids: {} }, o)); } catch (e) { if (/不在测试白名单/.test(e.message)) rej++; } }
  ok(rej === tries.length && n === 0, '直接调 SEED.run 传非白名单 / 不传环境：抛错拒写，一条没写');
  const out = await SEED.run(fdb, { env: OK_ENV, openids: {} });
  ok(n === SEED.MATRIX.length && out.length === n, '反证：SEED.run 传白名单环境照常写 ' + n + ' 条');
})().then(rest);
function rest() {
console.log('\n② 白名单内');
let r = run(['--env', OK_ENV, '--dry']);
ok(r.code === 0 && /dry，没写/.test(r.out) && log().init.length === 0 && !Object.keys(log().set).length, '--dry：只列不写，SDK 不初始化');
r = run(['--env', OK_ENV]);
let L = log(), ks = Object.keys(L.set);
ok(r.code === 0 && L.init.join() === OK_ENV && ks.length === SEED.MATRIX.length && ks.every(k => /^users\/seed_/.test(k)), '反证：白名单环境写入 ' + ks.length + ' 个账号，只写 users、_id 都是 seed_ 开头');
const D = ks.map(k => L.set[k]);
const roles = D.filter(d => d.status === 'active').map(d => d.role).sort().join(',');
ok(['guest', 'sales', 'boss', 'purchase', 'keeper', 'wenxi', 'admin'].every(x => roles.indexOf(x) >= 0), '七类岗位齐：' + roles);
const g = D.filter(d => d.role === 'guest');
ok(new Set(g.map(d => d.companyKey)).size === 2 && g.every(d => d.companyKey === SEED.normCompanyKey(d.company)) && g.some(d => d.companyRole === 'owner') && g.some(d => d.companyRole === 'staff'), '两家客户公司，companyKey 按 normCompanyKey 算，有主账号有员工');
const s = D.filter(d => d.role === 'sales' && d.status === 'active');
ok(s.length >= 3 && new Set(s.map(d => d.name)).size === s.length, '在职业务经理不同名（守 V1 方案 B）');
ok(D.some(d => d.role === 'sales' && d.status === 'retired' && s.some(x => x.name === d.name)), '同名一对：在职 + 离职');
ok(new Set(D.filter(d => d.role === 'boss').map(d => d.orgUnit)).size >= 3, '两组领导 / 部门 + 公司领导');
ok(new Set(D.map(d => d.phone)).size === D.length && D.every(d => /^100\d{8}$/.test(d.phone)), '号码全表不重、100 开头（不是真实号段）');
ok(D.every(d => d.seed === 'v3-20260927' && /^seed-o-/.test(d._openid)), '没给映射：openid 全是占位，带 seed 标记');
r = run(['--env', OK_ENV]);
ok(r.code === 0 && Object.keys(log().set).length === SEED.MATRIX.length, '重跑按 _id 覆盖，条数不变');
const MAP = path.join(TMP, 'm.json'); fs.writeFileSync(MAP, JSON.stringify({ admin1: 'oTEST_admin' }));
r = run(['--env', OK_ENV, '--openids', MAP]);
ok(r.code === 0 && log().set['users/seed_admin1']._openid === 'oTEST_admin' && log().set['users/seed_sales1']._openid === 'seed-o-sales1', '给了映射的用真 openid，其余照旧占位');
fs.writeFileSync(MAP, '{坏');
const n0 = log().init.length;
r = run(['--env', OK_ENV, '--openids', MAP]);
ok(r.code === 1 && log().init.length === n0, '映射文件坏：退出 1，不写');
fs.unlinkSync(LOG);
r = run(['--env', OK_ENV], { fail: true });
ok(r.code === 2 && /没写完，重跑/.test(r.out), '写到一半失败：退出 2，提示重跑');

fs.rmSync(TMP, { recursive: true, force: true });

console.log('\n' + (bad ? '❌ d451 失败 ' + bad + ' 项' : '✅ d451 全过'));
process.exit(bad ? 1 : 0);
}
