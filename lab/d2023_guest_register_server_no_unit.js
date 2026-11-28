// d2023 · 2026-10-16 用户令：客户注册不填建投物贸的科室。服务端：客户不带单位也能注册；带了也不采信
// 反证（子进程）：M1 注册对客户又要求单位 → 红；M2 客户注册采信请求里的单位 → 红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2023_MUT ? JSON.parse(process.env.D2023_MUT) : null;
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
    { _id: 'oldK', _openid: 'o-oldK', name: '老库管', role: 'keeper', status: 'active', phoneVerified: true, company: IC, orgUnit: '', phone: '13900000008' }
  ];
  S.requests = []; S.counters = []; S.oplogs = []; S.plans = []; S.orders = []; S.prices = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true }]; S.ailogs = [];
}
const MUTS = [
  ['M1', 'a1', { file: 'cloudfunctions/api/index.js', from: "一次性清\n    orgUnit = isWumaoReg ? WUMAO_UNIT : '';", to: "一次性清\n    orgUnit = isWumaoReg ? WUMAO_UNIT : ''; if (role === 'guest' && !joinCo && OU.ORG_UNITS.indexOf(String(event.orgUnit || '')) < 0) return fail(OU.ORG_MSG);" }],
  ['M2', 'a2', { file: 'cloudfunctions/api/index.js', from: "一次性清\n    orgUnit = isWumaoReg ? WUMAO_UNIT : '';", to: "一次性清\n    orgUnit = role === 'guest' ? String(event.orgUnit || '') : '';" }]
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
  let r = await reg('o-n1', { role: 'guest', company: '山西新客一号有限公司' });
  ok('a1', r.ok && Uo('o-n1') && Uo('o-n1').orgUnit === '' && Uo('o-n1').companyRole === 'owner', '客户不带单位：注册放行，orgUnit 为空' + (r.ok ? '' : '（' + r.msg + '）'));
  r = await reg('o-n2', { role: 'guest', company: '山西新客二号有限公司', orgUnit: '电商分公司' });
  ok('a2', r.ok && Uo('o-n2').orgUnit === '', '客户带了单位也不采信（库里仍空）');
  r = await reg('o-n3', { role: 'guest', company: '山西新客三号有限公司', orgUnit: '不存在的分公司' });
  ok('a3', r.ok && Uo('o-n3').orgUnit === '', '客户带列表外单位也不拒、不采信');
  r = await reg('o-n4', { role: 'guest', company: '山西有公司客有限公司', join: true });
  ok('a4', r.ok && Uo('o-n4').companyRole === 'staff' && Uo('o-n4').orgUnit === '', '客户员工加入已有公司：照常放行');

  if (!process.env.D2023_MUT) {
    console.log('\n反证（子进程）');
    MUTS.forEach(([m, id, mut]) => {
      const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2023_MUT: JSON.stringify(mut) }), encoding: 'utf8' });
      const red = (r.stdout.match(/❌ (\w+)/g) || []).map(x => x.slice(2));
      ok(m, red.indexOf(id) >= 0, m + ' 改坏后红了 ' + red.join(',') + '，应含 ' + id);
    });
    console.log(bad ? '\n❌ d2023 有 ' + bad + ' 项不过' : '\n✅ d2023 全部通过');
    process.exit(bad ? 1 : 0);
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(2); });
