// 10-30 用户令：集采、本部重开（a7 反过来、a2 名单 22→20；11-14 问1085 撤仓储物流、智慧物联后 20→22）
// d3330 · 2026-10-23 问091-1：取消科室的人下次登录（me / login）自动并入「建投物贸用户」
// 正例：业务经理、物采、领导（取消科室）→ role=guest、orgUnit/company=建投物贸用户、companyRole=staff；记原岗位原科室、roleChangeBy=auto-091-1；只写一次（第二次登录不再写、不再记日志）
// 反证（子进程）：M1 条件更新不带旧岗位旧科室 → 并发/重复会写多次（见 d3332）；M2 钩子挪走（不改写）→ 红；M3 取消名单漏一个科室 → 红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D3330_MUT ? JSON.parse(process.env.D3330_MUT) : null;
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
const { load, S, as } = require('./load');
const OU = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'orgunits.js'));
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const IC = OU.INTERNAL_COMPANY, WU = '建投物贸用户';
const Uo = oid => S.users.find(u => u._openid === oid);
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__newGate = undefined; S.switches = [];
  const mk = (id, role, unit, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true, phone: '1390000' + String(1000 + id.length * 7 + id.charCodeAt(id.length - 1)), company: IC, orgUnit: unit }, extra || {});
  S.users = [
    mk('a', 'admin', ''),
    mk('s1', 'sales', '电商分公司'), mk('p1', 'purchase', '资源供应部'), mk('b1', 'boss', '集采中心招标服务科'),
    mk('s2', 'sales', '物资贸易总部', { position: '业务经理' })
  ];
  S.requests = []; S.counters = []; S.oplogs = []; S.plans = []; S.orders = []; S.prices = [];
}
const MUTS = [
  ['M2', 'a1', { file: 'cloudfunctions/api/index.js', from: "me = await autoToWumao(me);", to: "void autoToWumao;" }],
  ['M4', 'a8', { file: 'cloudfunctions/api/index.js', from: "if (loggedOutNow(me)) return me;   // 2026-10-24 d418", to: "//   // 2026-10-24 d418" }],
  ['M3', 'a2', { file: 'miniprogram/utils/orgunits.js', from: "'电商分公司',", to: "" }]
];
(async () => {
  const api = load('cloudfunctions/api/index.js');
  const call = async (who, ev) => { as(who); return api.main(ev); };

  seed();
  const r1 = await call('o-s1', { action: 'me' });
  const u1 = Uo('o-s1');
  ok('a1', r1.ok && u1.role === 'guest' && u1.orgUnit === WU && u1.company === WU && u1.companyRole === 'staff' && u1.companyKey, '业务经理（电商分公司）me 后并入物贸用户：客户身份、公司与单位都是物贸用户');
  ok('a1b', r1.data && r1.data.user && r1.data.user.role === 'guest' && r1.data.user.orgUnit === WU, 'me 回给前端的已是新岗位新单位');
  ok('a1c', u1.roleChangeBy === 'auto-091-1' && u1.roleChangeFrom === 'sales' && u1.orgUnitFrom === '电商分公司', '记下自动标记、原岗位、原科室');
  const logs1 = (S.oplogs || []).filter(l => /并入物贸用户/.test(String(l.act || l.action || '')));
  ok('a3', logs1.length === 1, '写了一条操作日志（' + logs1.length + '）');
  await call('o-s1', { action: 'me' }); await call('o-s1', { action: 'login' });
  ok('a4', (S.oplogs || []).filter(l => /并入物贸用户/.test(String(l.act || l.action || ''))).length === 1 && Uo('o-s1').roleChangeFrom === 'sales', '再 me、再 login：不再改写、不再记日志（只一次，原岗位记录不被覆盖）');

  const r2 = await call('o-p1', { action: 'login' });
  ok('a5', r2.ok && Uo('o-p1').role === 'guest' && Uo('o-p1').orgUnit === WU && Uo('o-p1').roleChangeFrom === 'purchase' && r2.data.user.role === 'guest', '物采（资源供应部）login 后并入');
  const r3 = await call('o-b1', { action: 'me' });
  ok('a6', Uo('o-b1').role === 'guest' && Uo('o-b1').roleChangeFrom === 'boss' && r3.data.user.role === 'guest', '领导（集采中心招标服务科）me 后并入：不再分领导与员工');
  await call('o-s2', { action: 'me' });
  // 10-30 用户令：集采、本部重开——物资贸易总部（＝建投物贸本部）、集采分公司不再并入物贸用户（原断言「并入」反过来收紧为「不并入、不写库、不记日志」）
  ok('a7', Uo('o-s2').role === 'sales' && Uo('o-s2').orgUnit === '物资贸易总部' && !Uo('o-s2').roleChangeBy && !Uo('o-s2').orgUnitFrom && (S.oplogs || []).filter(l => /并入物贸用户/.test(String(l.act || l.action || '')) && l.by === '人s2').length === 0, '物资贸易总部（建投物贸本部）已重开：业务经理 me 后不并入、不写库、不记日志');
  seed(); S.users.push({ _id: 'jc1', _openid: 'o-jc1', name: '集采甲', role: 'purchase', status: 'active', phoneVerified: true, phone: '13900018888', company: IC, orgUnit: '集采分公司' });
  await call('o-jc1', { action: 'me' }); await call('o-jc1', { action: 'login' });
  ok('a7b', Uo('o-jc1').role === 'purchase' && Uo('o-jc1').orgUnit === '集采分公司' && !Uo('o-jc1').roleChangeBy && (S.oplogs || []).filter(l => /并入物贸用户/.test(String(l.act || l.action || ''))).length === 0, '集采分公司已重开：物采 me、login 后不并入');
  // d418（2026-10-24）：已退出登录的账号不写库，不记日志；重新登录后再并入
  seed(); S.users.push({ _id: 'lo1', _openid: 'o-lo1', name: '退出者', role: 'sales', status: 'active', phoneVerified: true, phone: '13900019999', company: IC, orgUnit: '电商分公司', loggedOut: true });
  const nlog0 = (S.oplogs || []).length;
  await call('o-lo1', { action: 'me' });
  ok('a8', Uo('o-lo1').role === 'sales' && Uo('o-lo1').orgUnit === '电商分公司' && !Uo('o-lo1').roleChangeBy && (S.oplogs || []).length === nlog0, '已退出登录的取消科室账号 me：不并入、不写库、不记日志');
  await call('o-lo1', { action: 'login' }); await call('o-lo1', { action: 'me' });
  ok('a9', Uo('o-lo1').role === 'guest' && Uo('o-lo1').orgUnit === WU && Uo('o-lo1').roleChangeFrom === 'sales', '重新登录后再 me：并入物贸用户');
  // 取消名单逐个：每个取消科室的业务经理登录都并入
  let allIn = true;
  for (const [i, unit] of OU.ORG_CANCELLED.entries()) {
    seed(); S.users.push({ _id: 'x' + i, _openid: 'o-x' + i, name: '测' + i, role: 'sales', status: 'active', phoneVerified: true, phone: '1370000' + (1000 + i), company: IC, orgUnit: unit });
    await call('o-x' + i, { action: 'me' });
    if (Uo('o-x' + i).role !== 'guest' || Uo('o-x' + i).orgUnit !== WU) { allIn = false; console.log('    未并入：' + unit); }
  }
  ok('a2', allIn && OU.ORG_CANCELLED.length === 22 && OU.ORG_CANCELLED.indexOf('仓储物流分公司') >= 0 && OU.ORG_CANCELLED.indexOf('山西建投智慧物联科技有限公司') >= 0 && OU.ORG_CANCELLED.indexOf('海南山晋') < 0 && OU.ORG_CANCELLED.indexOf('集采分公司') < 0 && OU.ORG_CANCELLED.indexOf('物资贸易总部') < 0, '取消名单 ' + OU.ORG_CANCELLED.length + ' 个科室逐个都并入');

  if (!process.env.D3330_MUT) {
    console.log('\n反证（子进程）');
    MUTS.forEach(([m, id, mut]) => {
      const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D3330_MUT: JSON.stringify(mut) }), encoding: 'utf8' });
      const red = (r.stdout.match(/❌ (\w+)/g) || []).map(x => x.slice(2));
      ok(m, red.indexOf(id) >= 0 && r.status !== 3, m + ' 改坏后红了 ' + red.join(',') + '，应含 ' + id);
    });
    console.log(bad ? '\n❌ d3330 有 ' + bad + ' 项不过' : '\n✅ d3330 全部通过');
    process.exit(bad ? 1 : 0);
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(2); });
