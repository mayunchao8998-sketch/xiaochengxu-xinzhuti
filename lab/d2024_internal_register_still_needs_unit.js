// d2024 · 2026-10-16 客户不填单位的改动不能放松内部岗：销售/采购/库管/领导注册缺单位或单位不在 27 项里仍拒；带对放行
// 反证（子进程）：M1 内部岗缺单位（开关开、新前端）也放行 → 红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2024_MUT ? JSON.parse(process.env.D2024_MUT) : null;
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
  ['M1', 'b1', { file: 'cloudfunctions/api/index.js', from: "else return fail(ORG_MSG);   // 2026-09-23 待办 1.5 K8：文案统一", to: "else { orgUnit = ''; }" }]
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
  for (const [i, role] of ['sales', 'purchase', 'keeper', 'boss'].entries()) {
    const r = await reg('o-i' + i, { role, company: IC });
    ok(i === 0 ? 'b1' : 'b1_' + role, !r.ok && r.msg === OU.ORG_MSG && !Uo('o-i' + i), role + ' 不带单位：仍被拒（' + r.msg + '）');
  }
  let r = await reg('o-j1', { role: 'sales', company: IC, orgUnit: '不存在的分公司' });
  ok('b2', !r.ok && r.msg === OU.ORG_MSG && !Uo('o-j1'), '内部岗单位不在 27 项里：仍被拒');
  r = await reg('o-j2', { role: 'sales', company: IC, orgUnit: '贸易分公司' });
  ok('b3', r.ok && Uo('o-j2') && Uo('o-j2').orgUnit === '贸易分公司', '内部岗带对单位：放行并落库');

  if (!process.env.D2024_MUT) {
    console.log('\n反证（子进程）');
    MUTS.forEach(([m, id, mut]) => {
      const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2024_MUT: JSON.stringify(mut) }), encoding: 'utf8' });
      const red = (r.stdout.match(/❌ (\w+)/g) || []).map(x => x.slice(2));
      ok(m, red.indexOf(id) >= 0, m + ' 改坏后红了 ' + red.join(',') + '，应含 ' + id);
    });
    console.log(bad ? '\n❌ d2024 有 ' + bad + ' 项不过' : '\n✅ d2024 全部通过');
    process.exit(bad ? 1 : 0);
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(2); });
