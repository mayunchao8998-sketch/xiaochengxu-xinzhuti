// d2025 · 2026-10-16 补资料：客户只看有没有公司全称，不再因缺单位被提醒/锁；内部岗缺单位仍提醒、锁，补资料仍走领导审批
// 反证（子进程）：M1 客户缺单位又被提醒 → 红；M2 补资料对客户又落单位 → 红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2025_MUT ? JSON.parse(process.env.D2025_MUT) : null;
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
    { _id: 'oldK', _openid: 'o-oldK', name: '老库管', role: 'keeper', status: 'active', phoneVerified: true, company: IC, orgUnit: '', phone: '13900000008' },
    { _id: 'oldM', _openid: 'o-oldM', name: '老业务', role: 'sales', status: 'active', phoneVerified: true, company: IC, orgUnit: '', phone: '13900000009' }
  ];
  S.requests = []; S.counters = []; S.oplogs = []; S.plans = []; S.orders = []; S.prices = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true }]; S.ailogs = [];
}
const MUTS = [
  ['M1', 'c1', { file: 'cloudfunctions/api/index.js', from: "return !String(u.company || '').trim();", to: "return !String(u.company || '').trim() || !String(u.orgUnit || '').trim();" }]
];
(async () => {
  const api = load('cloudfunctions/api/index.js');
  const call = async (who, ev) => { as(who); return api.main(ev); };
  async function reg(openid, ev) {
    const phone = '1870000' + String(1000 + (++seq));
    PHONE_MAP['c-' + openid] = phone;
    const bp = await call(openid, { action: 'bindPhone', code: 'c-' + openid });
    return call(openid, Object.assign({ action: 'register', name: '新人' + seq, phone: phone, phoneSig: bp.data && bp.data.phoneSig }, ev, NEW));
  }

  seed();
  let r = await call('o-gHas', Object.assign({ action: 'me' }, NEW));
  ok('c1', r.ok && r.data.user.needsOrgProfile === false && r.data.user.orgProfileBlocked === false, '客户有公司没单位：不提醒、不锁');
  r = await call('o-gNo', Object.assign({ action: 'me' }, NEW));
  ok('c2', r.ok && r.data.user.needsOrgProfile === true && r.data.user.orgProfileBlocked === true, '客户没公司全称：仍提醒、仍锁');
  r = await call('o-oldM', Object.assign({ action: 'me' }, NEW));
  ok('c3', r.ok && r.data.user.needsOrgProfile === true && r.data.user.orgProfileBlocked === true, '内部岗缺单位：仍提醒、仍锁');
  r = await call('o-oldK', Object.assign({ action: 'me' }, NEW));
  ok('c3k', r.ok && r.data.user.needsOrgProfile === true && r.data.user.orgProfileBlocked === false, '库房共用库管（问1004-50）：仍提醒、不锁');
  r = await call('o-oldM', Object.assign({ action: 'applyOrgProfile' }, NEW));
  ok('c4', !r.ok && !S.requests.length, '内部岗补资料不选单位：仍拒（' + r.msg + '）');
  r = await call('o-gNo', Object.assign({ action: 'applyOrgProfile', company: '山西补全公司有限公司', orgUnit: '电商分公司' }, NEW));
  const q = S.requests[0];
  ok('c5', r.ok && q && q.changes.fields.company === '山西补全公司有限公司' && q.changes.fields.orgUnit === undefined, '客户补公司全称：建申请，不带单位');
  r = await call('o-bTop', Object.assign({ action: 'reviewRequest', id: q && q._id, pass: true }, NEW));
  ok('c6', r.ok && Uo('o-gNo').company === '山西补全公司有限公司' && !Uo('o-gNo').orgUnit, '领导批准：公司全称落库，orgUnit 不写');

  if (!process.env.D2025_MUT) {
    console.log('\n反证（子进程）');
    MUTS.forEach(([m, id, mut]) => {
      const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2025_MUT: JSON.stringify(mut) }), encoding: 'utf8' });
      const red = (r.stdout.match(/❌ (\w+)/g) || []).map(x => x.slice(2));
      ok(m, red.indexOf(id) >= 0, m + ' 改坏后红了 ' + red.join(',') + '，应含 ' + id);
    });
    console.log(bad ? '\n❌ d2025 有 ' + bad + ' 项不过' : '\n✅ d2025 全部通过');
    process.exit(bad ? 1 : 0);
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(2); });
