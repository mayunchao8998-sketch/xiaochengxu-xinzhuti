// d2026 · 2026-10-16 追加令：一次性管理动作 clearGuestOrgUnit——把 users 里 role=guest 的 orgUnit 清空
// 判据：只有运维能调；dryRun 默认 true 不写、只回人数（不回姓名手机号公司名 id）；dryRun:false 才写且只动客户、内部岗位不动；
//       二次跑幂等（0 人）；真写记一条审计、试跑不记
// 反证（子进程）：M1 默认就写 → 红；M2 连内部岗位一起清 → 红；M3 非运维放行 → 红；M4 不幂等（每次都重写全部客户）→ 红；M5 试跑回明细 → 红；M6 真写不记审计 → 红；M7 认领池计划不清 → 红；M8 已批/已指定的计划也算进来 → 红（写库那步另有条件兜住，a8 仍绿）
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUTS_ENV = process.env.D2026_MUT ? JSON.parse(process.env.D2026_MUT) : null;
const MUT = MUTS_ENV ? [].concat(MUTS_ENV) : null;
if (MUT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string') return s;
    const hits = MUT.filter(m => f.replace(/\\/g, '/').endsWith(m.file));
    if (!hits.length) return s;
    let t = String(s);
    hits.forEach(m => { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到'); process.exit(3); } t = t.split(m.from).join(m.to); });
    return enc ? t : Buffer.from(t);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const OU = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'orgunits.js'));
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const NEW = { _fv: 2 }, PHONE_MAP = {};
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async (arg) => { const p = PHONE_MAP[arg.code]; if (!p) throw new Error('invalid'); return { phoneInfo: { purePhoneNumber: p, countryCode: '86' } }; } };
  return new Proxy({}, { get() { return async () => ({ errCode: 0 }); } });
} });
let seq = 0;
const Uo = oid => S.users.find(u => u._openid === oid);
const IC = OU.INTERNAL_COMPANY;
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__newGate = undefined; S.switches = [{ _id: 'newGate', open: true }];
  S.users = [
    { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, phone: '13900000001' },
    { _id: 'bT', _openid: 'o-bTop', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, company: IC, orgUnit: '公司领导', phone: '13900000003' },
    { _id: 'gHas', _openid: 'o-gHas', name: '有公司客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西有公司客有限公司', companyKey: '山西有公司客有限公司', companyRole: 'owner', orgUnit: '', phone: '13900000011' },
    { _id: 'gNo', _openid: 'o-gNo', name: '无公司客户', role: 'guest', status: 'active', phoneVerified: true, company: '', companyKey: '', companyRole: 'owner', orgUnit: '', phone: '13900000012' },
    { _id: 'oldK', _openid: 'o-oldK', name: '老库管', role: 'keeper', status: 'active', phoneVerified: true, company: IC, orgUnit: '', phone: '13900000008' }
  ];
  S.requests = []; S.counters = []; S.oplogs = []; S.plans = []; S.orders = []; S.prices = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true }]; S.ailogs = [];
}
const MUTS = [
  ['M1', 'a1', { file: 'cloudfunctions/api/index.js', from: "const write = e && e.dryRun === false;", to: "const write = !(e && e.dryRun === true);" }],
  ['M2', 'a2', [{ file: 'cloudfunctions/api/index.js', from: "readAll(USERS, { role: 'guest' }, { field: { role: true, orgUnit: true, company: true } })", to: "readAll(USERS, {}, { field: { role: true, orgUnit: true, company: true } })" }, { file: 'cloudfunctions/api/index.js', from: "return u.role === 'guest' && String(u.orgUnit || '').trim() !== '' && String(u.orgUnit || '').trim() !== WUMAO_UNIT;", to: "return String(u.orgUnit || '').trim() !== '';" }]],
  ['M3', 'a4', { file: 'cloudfunctions/api/index.js', from: "if (me.role !== 'admin' || !isActive(me)) return fail('仅运维可执行');", to: "if (!isActive(me)) return fail('仅运维可执行');" }],
  ['M4', 'a3', { file: 'cloudfunctions/api/index.js', from: "return u.role === 'guest' && String(u.orgUnit || '').trim() !== '' && String(u.orgUnit || '').trim() !== WUMAO_UNIT;", to: "return u.role === 'guest';" }],
  ['M5', 'a1', { file: 'cloudfunctions/api/index.js', from: "const rep = { dryRun: !write,", to: "const rep = { rows: hit, dryRun: !write," }],
  ['M7', 'a8', { file: 'cloudfunctions/api/index.js', from: "update({ data: Object.assign({ rev: _.inc(1) }, { orgUnit: '' }) })", to: "update({ data: Object.assign({ rev: _.inc(1) }, {}) })" }],
  ['M8', 'a7', { file: 'cloudfunctions/api/index.js', from: "return p.status === 'customer_submitted' && !p.salesOpenid && String(p.orgUnit || '').trim() !== '';", to: "return String(p.orgUnit || '').trim() !== '';" }],
  ['M6', 'a6', { file: 'cloudfunctions/api/index.js', from: "  await oplog(me, '清客户内部单位',", to: "  if (0) await oplog(me, '清客户内部单位'," }]
];
(async () => {
  const api = load('cloudfunctions/api/index.js');
  const call = async (who, ev) => { as(who); return api.main(Object.assign({ action: 'clearGuestOrgUnit' }, NEW, ev)); };
  seed();
  S.users.push(
    { _id: 'g1', _openid: 'o-g1', name: '客户甲', role: 'guest', status: 'active', phone: '13911110001', company: '山西甲公司有限公司', companyKey: 'k1', companyRole: 'owner', orgUnit: '电商分公司' },
    { _id: 'g2', _openid: 'o-g2', name: '客户乙', role: 'guest', status: 'pending', phone: '13911110002', company: '乙', companyKey: 'k2', companyRole: 'owner', orgUnit: '天津分公司' },
    { _id: 'g3', _openid: 'o-g3', name: '客户丙', role: 'guest', status: 'active', phone: '13911110003', company: '', companyKey: '', companyRole: 'owner', orgUnit: '贸易分公司' },
    { _id: 'g4', _openid: 'o-g4', name: '客户丁', role: 'guest', status: 'active', phone: '13911110004', company: '山西丁公司有限公司', companyKey: 'k4', companyRole: 'owner', orgUnit: '' },
    { _id: 's1', _openid: 'o-s1', name: '业务经理', role: 'sales', status: 'active', phone: '13911110005', company: IC, orgUnit: '电商分公司' },
    { _id: 'b1', _openid: 'o-b1', name: '分公司领导', role: 'boss', status: 'active', phone: '13911110006', company: IC, orgUnit: '天津分公司' });
  S.plans = [
    { _id: 'p1', code: 'PL-1', status: 'customer_submitted', salesOpenid: '', orgUnit: '电商分公司', _openid: 'o-g1' },
    { _id: 'p2', code: 'PL-2', status: 'customer_submitted', salesOpenid: 'o-s1', orgUnit: '电商分公司', _openid: 'o-g1' },
    { _id: 'p3', code: 'PL-3', status: 'approved', salesOpenid: '', orgUnit: '天津分公司', _openid: 'o-g2' },
    { _id: 'p4', code: 'PL-4', status: 'customer_submitted', orgUnit: '贸易分公司', _openid: 'o-g3' }];
  const pu = id => S.plans.find(p => p._id === id).orgUnit;
  const psnap = () => JSON.stringify(S.plans.map(p => [p._id, p.orgUnit]));
  const pbefore = psnap();
  const snap = () => JSON.stringify(S.users.map(u => [u._id, u.orgUnit]));
  const before = snap(), nLog0 = (S.oplogs || []).length;
  let r = await call('o-a', {});
  ok('a1', r.ok && r.data.dryRun === true && r.data.affected === 3 && r.data.affectedNoCompany === 2 && snap() === before && !/客户|山西|1391|"g\d"/.test(JSON.stringify(r.data)) && !(S.oplogs || []).some(x => /命中/.test(JSON.stringify(x))),
     '默认试跑：不写库，只回人数（受影响 3、其中公司空或不足 4 字 2），不含姓名/手机/公司名/id，不记清理审计' + (r.ok ? '' : '（' + r.msg + '）'));
  ok('a7', r.ok && r.data.plansAffected === 2 && psnap() === pbefore, '试跑：认领池里盖了客户旧单位的计划报 2 张（指定了业务经理的、已批的不算），不写');
  const r2 = await call('o-a', { dryRun: 'false' });
  ok('a1b', r2.ok && r2.data.dryRun === true && snap() === before, 'dryRun 不是布尔 false（字符串 "false"）仍按试跑，不写库');
  r = await call('o-a', { dryRun: false });
  const ou = id => S.users.find(u => u._id === id).orgUnit;
  ok('a2', r.ok && r.data.cleared === 3 && r.data.failed === 0 && ['g1', 'g2', 'g3', 'g4'].every(id => !ou(id)) && ou('s1') === '电商分公司' && ou('b1') === '天津分公司' && ou('bT') === '公司领导' && S.users.find(u => u._id === 'g1').company === '山西甲公司有限公司',
     '正式跑：3 个客户清空，内部岗位（业务经理、分公司领导、公司领导）一个不动，客户公司全称不动');
  ok('a8', !pu('p1') && !pu('p4') && pu('p2') === '电商分公司' && pu('p3') === '天津分公司', '正式跑：认领池两张清空（含没有 salesOpenid 字段的老单），指定了业务经理的、已批的不动');
  r = await call('o-a', { dryRun: false });
  const mid = snap();
  r2b = await call('o-a', {});
  ok('a3', r.ok && r.data.affected === 0 && r.data.cleared === 0 && mid === snap() && r2b.data.affected === 0, '二次跑幂等：0 人受影响，试跑也是 0');
  const b4 = snap();
  S.users.find(u => u._id === 'g1').orgUnit = '电商分公司';
  const b5 = snap();
  const rs = [await call('o-bTop', { dryRun: false }), await call('o-s1', { dryRun: false }), await call('o-g1', { dryRun: false }), await call('o-b1', { dryRun: false }), await call('o-nobody', { dryRun: false })];
  ok('a4', rs.every(x => !x.ok) && snap() === b5, '非运维（公司领导、业务经理、客户、分公司领导、查无此人）一律被拒，库不动');
  ok('a6', (S.oplogs || []).some(x => /清客户内部单位/.test(JSON.stringify(x)) && /命中 3，认领池计划 2，成功 3/.test(JSON.stringify(x))), '真写记审计（oplogs 有「清客户内部单位」），试跑没记（a1）');

  if (!process.env.D2026_MUT) {
    console.log('\n反证（子进程）');
    MUTS.forEach(([m, id, mut]) => {
      const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2026_MUT: JSON.stringify(mut) }), encoding: 'utf8' });
      const red = (r.stdout.match(/❌ (\w+)/g) || []).map(x => x.slice(2));
      ok(m, red.indexOf(id) >= 0, m + ' 改坏后红了 ' + red.join(',') + '，应含 ' + id);
    });
    console.log(bad ? '\n❌ d2026 有 ' + bad + ' 项不过' : '\n✅ d2026 全部通过');
    process.exit(bad ? 1 : 0);
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(2); });
