// d2028 · 2026-10-16 追加令：运维把人改成客户（setUserRole → guest）不再要求、不再写内部单位；改成内部岗仍必须带单位
// 反证（子进程）：M1 改成客户又要求单位 → 红；M2 改成客户又把请求里的单位写进库 → 红；M3 改成内部岗不再要单位 → 红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUTS_ENV = process.env.D2028_MUT ? JSON.parse(process.env.D2028_MUT) : null;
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
  ['M1', 'e1', { file: 'cloudfunctions/api/index.js', from: "    const company = String(e.company || '').trim();\n    if (company.replace(/\\s/g, '').length < 4) return fail('请填写公司全称（至少 4 个字）');", to: "    if (ORG_UNITS.indexOf(String(e.orgUnit || '').trim()) < 0) return fail(ORG_MSG);\n    const company = String(e.company || '').trim();\n    if (company.replace(/\\s/g, '').length < 4) return fail('请填写公司全称（至少 4 个字）');" }],
  ['M2', 'e2', { file: 'cloudfunctions/api/index.js', from: "data.orgUnit = ''; data.companyRole = 'owner';", to: "data.orgUnit = String(e.orgUnit || ''); data.companyRole = 'owner';" }],
  ['M3', 'e3', { file: 'cloudfunctions/api/index.js', from: "    if (REG_UNITS.indexOf(orgUnit) < 0 || orgUnit === WUMAO_UNIT) return fail(ORG_MSG);   // 2026-10-23 问091-1：改岗也不能改到取消的科室\n    data.company = INTERNAL_COMPANY;", to: "    data.company = INTERNAL_COMPANY;" }]
];
(async () => {
  const api = load('cloudfunctions/api/index.js');
  const call = async (who, ev) => { as(who); return api.main(Object.assign({ action: 'setUserRole' }, NEW, ev)); };
  seed();
  S.users.push({ _id: 'x1', _openid: 'o-x1', name: '待改一号', role: 'sales', status: 'active', phone: '13933330001', company: IC, orgUnit: '电商分公司', phoneVerified: true },
               { _id: 'x2', _openid: 'o-x2', name: '待改二号', role: 'sales', status: 'active', phone: '13933330002', company: IC, orgUnit: '电商分公司', phoneVerified: true },
               { _id: 'x3', _openid: 'o-x3', name: '待改三号', role: 'purchase', status: 'active', phone: '13933330003', company: '', orgUnit: '', phoneVerified: true });
  const U = id => S.users.find(u => u._id === id);
  let r = await call('o-a', { id: 'x1', role: 'guest', company: '山西改客户一号有限公司' });
  ok('e1', r.ok && U('x1').role === 'guest' && U('x1').company === '山西改客户一号有限公司' && !U('x1').orgUnit, '改成客户：只带公司全称即可，库里 orgUnit 清空（原：必须带内部单位）' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-a', { id: 'x2', role: 'guest', company: '山西改客户二号有限公司', orgUnit: '天津分公司' });
  ok('e2', r.ok && U('x2').role === 'guest' && !U('x2').orgUnit, '改成客户时请求里带了单位：不采信，orgUnit 为空' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-a', { id: 'x3', role: 'keeper' });
  ok('e3', !r.ok && r.msg === OU.ORG_MSG && U('x3').role === 'purchase', '改成内部岗不带单位：仍被拒（' + r.msg + '）');
  r = await call('o-a', { id: 'x3', role: 'keeper', orgUnit: '贸易分公司' });
  ok('e4', r.ok && U('x3').role === 'keeper' && U('x3').orgUnit === '贸易分公司', '改成内部岗带对单位：放行并落库');

  if (!process.env.D2028_MUT) {
    console.log('\n反证（子进程）');
    MUTS.forEach(([m, id, mut]) => {
      const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2028_MUT: JSON.stringify(mut) }), encoding: 'utf8' });
      const red = (r.stdout.match(/❌ (\w+)/g) || []).map(x => x.slice(2));
      ok(m, red.indexOf(id) >= 0, m + ' 改坏后红了 ' + red.join(',') + '，应含 ' + id);
    });
    console.log(bad ? '\n❌ d2028 有 ' + bad + ' 项不过' : '\n✅ d2028 全部通过');
    process.exit(bad ? 1 : 0);
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(2); });
