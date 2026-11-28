// d3332 · 2026-10-23 问091-1：同一人并发多次登录，并入只写一次（条件更新带旧岗位旧科室；日志只一条）
// 反证（子进程）：M1 条件更新去掉旧岗位旧科室 → 并发时写多次、日志多条，红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D3332_MUT ? JSON.parse(process.env.D3332_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string' || !f.replace(/\\/g, '/').endsWith(MUT.file)) return s;
    const t = String(s);
    if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到'); process.exit(3); }
    const u = t.split(MUT.from).join(MUT.to);
    return enc ? u : Buffer.from(u);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const OU = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'orgunits.js'));
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const IC = OU.INTERNAL_COMPANY, WU = '建投物贸用户';
const Uo = oid => S.users.find(u => u._openid === oid);
const mk = (id, role, unit, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true, phone: '1390000' + String(1000 + id.charCodeAt(0) * 3 + id.length), company: IC, orgUnit: unit }, extra || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__newGate = undefined; S.switches = [];
  S.users = [mk('a', 'admin', ''), mk('s1', 'sales', '电商分公司')];
  S.requests = []; S.counters = []; S.oplogs = []; S.plans = []; S.orders = []; S.prices = [];
}
const MUTS = [
  ['M1', 'c1', { file: 'cloudfunctions/api/index.js', from: ".where({ _id: me._id, role: me.role, orgUnit: ou }).update({ data: patch })", to: ".where({ _id: me._id }).update({ data: patch })" }]
];
(async () => {
  const api = load('cloudfunctions/api/index.js');
  seed();
  as('o-s1');
  const rs = await Promise.all([1, 2, 3, 4, 5, 6].map((i) => api.main({ action: i % 2 ? 'me' : 'login' })));
  const n = (S.oplogs || []).filter(l => /并入物贸用户/.test(String(l.act || l.action || ''))).length;
  ok('c1', n === 1, '6 次并发登录（me／login 混合）只记 1 条并入日志（' + n + '）');
  const u = Uo('o-s1');
  ok('c2', u.role === 'guest' && u.orgUnit === WU && u.roleChangeFrom === 'sales' && u.orgUnitFrom === '电商分公司', '落库一份：客户、物贸用户，原岗位原科室还在（没被第二次覆盖成客户）');
  ok('c3', rs.every(r => r && r.ok), '每次并发请求都成功返回');

  if (!process.env.D3332_MUT) {
    console.log('\n反证（子进程）');
    MUTS.forEach(([m, id, mut]) => {
      const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D3332_MUT: JSON.stringify(mut) }), encoding: 'utf8' });
      const red = (r.stdout.match(/❌ (\w+)/g) || []).map(x => x.slice(2));
      ok(m, red.indexOf(id) >= 0 && r.status !== 3, m + ' 改坏后红了 ' + red.join(',') + '，应含 ' + id);
    });
    console.log(bad ? '\n❌ d3332 有 ' + bad + ' 项不过' : '\n✅ d3332 全部通过');
    process.exit(bad ? 1 : 0);
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(2); });
