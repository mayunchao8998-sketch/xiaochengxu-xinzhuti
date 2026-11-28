// d2027 · 2026-10-16 追加令：客户不归任何内部单位，只认公司。库里老客户即便还残留 orgUnit（清理动作没跑之前），
// 服务端也一律不当它归某个单位：分公司/科室领导看不到客户的待审注册、在册名单，批不了；公司领导、贸易分公司领导（全看）照常。
// 隔离只收紧：内部岗位按单位隔开的行为不变（d2027 b6）。
// 反证（子进程）：M1 userUnitDoc 又认客户的 orgUnit → 红；M2 在册名单又认客户的 orgUnit → 红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUTS_ENV = process.env.D2027_MUT ? JSON.parse(process.env.D2027_MUT) : null;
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
  ['M1', 'b1', { file: 'cloudfunctions/api/index.js', from: "function unitOfUser(u) { return u && INTERNAL_ROLES.indexOf(u.role) >= 0 ? String(u.orgUnit || '') : ''; }", to: "function unitOfUser(u) { return u && (INTERNAL_ROLES.indexOf(u.role) >= 0 || u.role === 'guest') ? String(u.orgUnit || '') : ''; }" }],
  ['M2', 'b3', { file: 'cloudfunctions/api/index.js', from: "return !sc || (INTERNAL_ROLES.indexOf(u.role) >= 0 && String(u.orgUnit || '') === sc);", to: "return !sc || ((INTERNAL_ROLES.indexOf(u.role) >= 0 || u.role === 'guest') && String(u.orgUnit || '') === sc);" }]
];
(async () => {
  const api = load('cloudfunctions/api/index.js');
  const call = async (who, ev) => { as(who); return api.main(Object.assign({}, NEW, ev)); };
  seed();
  S.users.push(
    { _id: 'bE', _openid: 'o-bE', name: '集采领导', role: 'boss', status: 'active', phone: '13922220001', company: IC, orgUnit: '集采分公司' },
    // 2026-11-03 问499 全量新红：贸易分公司领导（无 bookAll）新口径只看自营账；本夹具测「同公司领导全看」，补 bookAll:true
    { _id: 'bM', _openid: 'o-bMy', name: '贸易领导', role: 'boss', status: 'active', phone: '13922220002', company: IC, orgUnit: '贸易分公司', bookAll: true },
    // 老客户残留了 orgUnit（清理动作还没跑）：一个在册、一个待审
    { _id: 'gR', _openid: 'o-gR', name: '残留在册客户', role: 'guest', status: 'active', phone: '13922220003', company: '山西残留在册有限公司', companyKey: 'kr', companyRole: 'owner', orgUnit: '集采分公司', phoneVerified: true },
    { _id: 'gP', _openid: 'o-gP', name: '残留待审客户', role: 'guest', status: 'pending', phone: '13922220004', company: '山西残留待审有限公司', companyKey: 'kp', companyRole: 'owner', orgUnit: '集采分公司', phoneVerified: true },
    { _id: 'sE', _openid: 'o-sE', name: '集采业务经理', role: 'sales', status: 'pending', phone: '13922220005', company: IC, orgUnit: '集采分公司', phoneVerified: true });
  const names = r => ((r.data || []).map(u => u.name));
  let r = await call('o-bE', { action: 'pendingUsers' });
  ok('b1', r.ok && names(r).indexOf('残留待审客户') < 0 && names(r).indexOf('集采业务经理') >= 0, '集采分公司领导：看不到残留单位=集采的待审客户（原：看得到），本单位待审业务经理照常看到');
  r = await call('o-bTop', { action: 'pendingUsers' });
  ok('b2', r.ok && names(r).indexOf('残留待审客户') >= 0, '公司领导：待审客户照常看到');
  r = await call('o-bE', { action: 'activeUsers' });
  ok('b3', r.ok && names(r).indexOf('残留在册客户') < 0, '集采分公司领导：在册名单里没有残留单位=集采的客户（原：有）');
  r = await call('o-bMy', { action: 'activeUsers' });
  ok('b3b', r.ok && names(r).indexOf('残留在册客户') >= 0, '贸易分公司领导（等同公司领导，看全）：在册客户照常有');
  r = await call('o-bE', { action: 'reviewUser', id: 'gP', pass: true });
  ok('b4', !r.ok && S.users.find(u => u._id === 'gP').status === 'pending', '集采分公司领导批不了客户注册（原：批得了）：' + (r.msg || ''));
  r = await call('o-bTop', { action: 'reviewUser', id: 'gP', pass: true });
  ok('b4b', r.ok && S.users.find(u => u._id === 'gP').status === 'active', '公司领导照常批客户注册');
  // 没公司全称的残留客户补资料：申请不带内部单位，签批人不含集采分公司领导
  S.users.push({ _id: 'gN', _openid: 'o-gN', name: '残留无公司客户', role: 'guest', status: 'active', phone: '13922220009', company: '', companyKey: '', companyRole: 'owner', orgUnit: '集采分公司', phoneVerified: true });
  r = await call('o-gN', { action: 'applyOrgProfile', company: '山西补全五号有限公司' });
  const q = (S.requests || []).slice(-1)[0] || {};
  const sg = (q.signers || []).map(x => x.openid);
  ok('b5', r.ok && sg.indexOf('o-bTop') >= 0 && sg.indexOf('o-bE') < 0 && q.orgUnit === '', '残留客户补公司全称：签批人含公司领导、不含集采分公司领导，申请不带内部单位' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-bE', { action: 'pendingUsers' });
  ok('b6', r.ok && names(r).indexOf('集采业务经理') >= 0, '内部岗位按单位隔开的行为不变：集采领导仍看得到本单位待审业务经理');

  if (!process.env.D2027_MUT) {
    console.log('\n反证（子进程）');
    MUTS.forEach(([m, id, mut]) => {
      const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2027_MUT: JSON.stringify(mut) }), encoding: 'utf8' });
      const red = (r.stdout.match(/❌ (\w+)/g) || []).map(x => x.slice(2));
      ok(m, red.indexOf(id) >= 0, m + ' 改坏后红了 ' + red.join(',') + '，应含 ' + id);
    });
    console.log(bad ? '\n❌ d2027 有 ' + bad + ' 项不过' : '\n✅ d2027 全部通过');
    process.exit(bad ? 1 : 0);
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(2); });
