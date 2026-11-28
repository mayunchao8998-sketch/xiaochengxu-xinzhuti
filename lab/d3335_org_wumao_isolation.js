// d3335 · 2026-10-23 问091-1：物贸用户按「一家公司」看自己公司的单，看不到真客户的；真客户也看不到物贸用户的；真客户抢注物贸公司名进不去
// 反证（子进程）：M1 并入时不写公司（公司、公司键都空）→ 同事互相看不到，红；M2 并入时把公司写成某真客户的公司 → 越权看到真客户的单，红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D3335_MUT ? JSON.parse(process.env.D3335_MUT) : null;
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
const KA = '山西立昂钢铁有限公司';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__newGate = undefined; S.switches = [];
  S.users = [mk('a', 'admin', ''), mk('top', 'boss', '公司领导'), mk('m1', 'sales', '电商分公司'), mk('m2', 'purchase', '资源供应部'),
    { _id: 'g', _openid: 'o-g', name: '真客户', role: 'guest', status: 'active', phoneVerified: true, company: KA, companyKey: KA, companyRole: 'owner' }];
  S.requests = []; S.counters = []; S.oplogs = []; S.orders = []; S.prices = [];
  const pl = (id, oid, key, name) => ({ _id: id, _openid: oid, customerOpenid: oid, status: 'pending', schemeCode: 'JH-' + id, customerName: name, companyKey: key, planDate: '2026-10-20',
    rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427 }], totalWeight: 23.427, logs: [], createTime: new Date() });
  S.plans = [pl('pA', 'o-g', KA, KA), pl('pW', 'o-m2', WU, WU)];
}
const MUTS = [
  ['M1', 'i2', { file: 'cloudfunctions/api/index.js', from: "company: WUMAO_UNIT, companyKey: normCompanyKey(WUMAO_UNIT), companyRole: 'staff',", to: "company: '', companyKey: '', companyRole: 'staff'," }],
  ['M2', 'i1', { file: 'cloudfunctions/api/index.js', from: "company: WUMAO_UNIT, companyKey: normCompanyKey(WUMAO_UNIT), companyRole: 'staff',", to: "company: WUMAO_UNIT, companyKey: normCompanyKey('山西立昂钢铁有限公司'), companyRole: 'staff'," }]
];
(async () => {
  const api = load('cloudfunctions/api/index.js');
  const call = async (who, ev) => { as(who); return api.main(ev); };
  seed();
  await call('o-m1', { action: 'me' }); await call('o-m2', { action: 'me' });
  let r = await call('o-m1', { action: 'qPlanDoc', id: 'pA' });
  ok('i1', !r.ok, '物贸用户看真客户的计划：拒（' + (r.msg || '') + '）');
  r = await call('o-m1', { action: 'qPlanDoc', id: 'pW' });
  ok('i2', r.ok, '物贸用户看同事（同属物贸用户公司）的计划：能看');
  r = await call('o-g', { action: 'qPlanDoc', id: 'pW' });
  ok('i3', !r.ok, '真客户看物贸用户的计划：拒（' + (r.msg || '') + '）');
  r = await call('o-m1', { action: 'myPlans' });
  const ids = ((r.data || []).map ? r.data : []).map(p => p._id);
  ok('i4', r.ok && ids.indexOf('pA') < 0, '物贸用户的我的计划里没有真客户的单（' + ids.join(',') + '）');
  r = await call('o-g', { action: 'myPlans' });
  const ids2 = ((r.data || []).map ? r.data : []).map(p => p._id);
  ok('i5', r.ok && ids2.indexOf('pW') < 0 && ids2.indexOf('pA') >= 0, '真客户的我的计划里只有自己公司的单（' + ids2.join(',') + '）');
  r = await call('o-m1', { action: 'qCompanyStaff' });
  ok('i6', !r.ok || JSON.stringify(r.data || {}).indexOf('真客户') < 0, '物贸用户的公司成员里没有真客户');

  if (!process.env.D3335_MUT) {
    console.log('\n反证（子进程）');
    MUTS.forEach(([m, id, mut]) => {
      const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D3335_MUT: JSON.stringify(mut) }), encoding: 'utf8' });
      const red = (r.stdout.match(/❌ (\w+)/g) || []).map(x => x.slice(2));
      ok(m, red.indexOf(id) >= 0 && r.status !== 3, m + ' 改坏后红了 ' + red.join(',') + '，应含 ' + id);
    });
    console.log(bad ? '\n❌ d3335 有 ' + bad + ' 项不过' : '\n✅ d3335 全部通过');
    process.exit(bad ? 1 : 0);
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(2); });
