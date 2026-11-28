// d5452 · 2026-11-01 问395 F393 H7／199-甲2：集采分公司、物资贸易总部两个重开单位的「新账号」路径
//   补资料放行（applyOrgProfile → 领导批）、改岗位（setUserRole 带单位）、手机号补验（bindPhone 走新前端入口）。
//   注册本身 d3334 r2b 已覆盖，这里不重复。
// 反证（子进程改源码）：M1 补资料把集采分公司当取消科室拒 → pa 红；M2 改岗把物资贸易总部拒 → pb 红；
//   M3 needPhone 恒假（未验证也放行）→ pc1 红；M4 bindPhone 不写 phoneVerified → pc3 红
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D5452_MUT ? JSON.parse(process.env.D5452_MUT) : null;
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
const IC = OU.INTERNAL_COMPANY;
const UNITS = ['集采分公司', '物资贸易总部'];
const Uo = oid => S.users.find(u => u._openid === oid);
const mk = (id, role, unit, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true, phone: '1390000' + String(1000 + id.charCodeAt(0) * 3 + id.length), company: IC, orgUnit: unit }, extra || {});
const NEW = { _fv: 2 }, PHONE_MAP = {};
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async (arg) => { const p = PHONE_MAP[arg.code]; if (!p) throw new Error('invalid'); return { phoneInfo: { purePhoneNumber: p, countryCode: '86' } }; } };
  return new Proxy({}, { get() { return async () => ({ errCode: 0 }); } });
} });
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__newGate = undefined; S.switches = [{ _id: 'newGate', open: true }];
  S.users = [mk('a', 'admin', ''), mk('top', 'boss', '公司领导')];
  S.requests = []; S.counters = []; S.oplogs = []; S.plans = []; S.orders = []; S.prices = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true }]; S.ailogs = [];
}
(async () => {
  const api = load('cloudfunctions/api/index.js');
  const call = async (who, ev) => { as(who); return api.main(Object.assign({}, ev, NEW)); };
  // ---- pa：缺单位的内部账号补资料，选两个重开单位 ----
  for (const unit of UNITS) {
    seed();
    S.users.push(mk('s1', 'sales', ''), mk('p1', 'purchase', ''));
    for (const who of ['s1', 'p1']) {
      const r = await call('o-' + who, { action: 'applyOrgProfile', orgUnit: unit });
      const rq = S.requests.find(q => q.kind === 'profile' && q._openid === 'o-' + who);
      ok('pa1', r.ok && !!rq && rq.orgUnit === unit && rq.status === 'pending' && rq.signers.length > 0, unit + ' 的 ' + who + ' 补资料：收下并有会签人（' + (r.msg || 'ok') + '）');
      if (rq) {
        const rv = await call('o-top', { action: 'reviewRequest', id: rq._id, pass: true });
        ok('pa2', rv.ok && Uo('o-' + who).orgUnit === unit && Uo('o-' + who).company === IC, '领导批准后落到 ' + unit + '（' + (rv.msg || 'ok') + '）');
      }
    }
    const rBad = await call('o-s1', { action: 'applyOrgProfile', orgUnit: '电商分公司' });
    ok('pa3', !rBad.ok && rBad.msg === OU.ORG_MSG, '对照：已取消的科室仍被拒（' + rBad.msg + '）');
    const rWu = await call('o-p1', { action: 'applyOrgProfile', orgUnit: '建投物贸用户' });
    ok('pa4', !rWu.ok && rWu.msg === OU.ORG_MSG, '对照：建投物贸用户不能当内部单位补（' + rWu.msg + '）');
  }
  // ---- pb：运维改岗位到两个单位 ----
  for (const unit of UNITS) {
    seed();
    S.users.push(mk('g1', 'guest', '', { company: '山西某某真客户有限公司', companyRole: 'owner' }));
    S.users.push(mk('k1', 'keeper', '贸易分公司'));
    const r1 = await call('o-a', { action: 'setUserRole', id: 'k1', role: 'purchase', orgUnit: unit });
    ok('pb1', r1.ok && Uo('o-k1').role === 'purchase' && Uo('o-k1').orgUnit === unit, '库管改物采并落 ' + unit + '（' + (r1.msg || 'ok') + '）');
    const r2 = await call('o-a', { action: 'setUserRole', id: 'k1', role: 'sales', orgUnit: '电商分公司' });
    ok('pb2', !r2.ok && Uo('o-k1').orgUnit === unit, '对照：改到已取消的科室被拒且原单位不变（' + r2.msg + '）');
  }
  // ---- pc：手机号补验（手填放行 / 未验证）走新前端 bindPhone ----
  seed();
  S.users.push(mk('m1', 'purchase', '集采分公司', { phoneVerified: false, phoneManual: true, phone: '18600000001' }),
    mk('m2', 'sales', '物资贸易总部', { phoneVerified: false, phoneManual: true, phone: '18600000002' }));
  for (const who of ['m1', 'm2']) {
    const b = await call('o-' + who, { action: 'myProfileReq' });
    ok('pc1', !b.ok && /验证手机号/.test(b.msg || ''), who + ' 未验证：业务动作被拦（' + b.msg + '）');
    PHONE_MAP['c-' + who] = '1860000' + (who === 'm1' ? '0001' : '0002');
    const bp = await call('o-' + who, { action: 'bindPhone', code: 'c-' + who });
    ok('pc2', bp.ok && bp.data && bp.data.verified === true, who + ' 走 bindPhone 补验成功（' + (bp.msg || 'ok') + '）');
    ok('pc3', Uo('o-' + who).phoneVerified === true, who + ' 库里 phoneVerified 已写真');
    const a = await call('o-' + who, { action: 'myProfileReq' });
    ok('pc4', a.ok, who + ' 补验后业务动作放行（' + (a.msg || 'ok') + '）');
  }
  // 对照：补验用的号被别的账号占着，仍拒（不能借补验抢号）
  seed();
  S.users.push(mk('m3', 'purchase', '集采分公司', { phoneVerified: false, phone: '18600000003' }), mk('x1', 'sales', '贸易分公司', { phone: '18600000009' }));
  PHONE_MAP['c-m3'] = '18600000009';
  const dup = await call('o-m3', { action: 'bindPhone', code: 'c-m3' });
  ok('pc5', !dup.ok && Uo('o-m3').phoneVerified === false, '对照：号已被别的账号占用，补验被拒（' + dup.msg + '）');

  if (!process.env.D5452_MUT) {
    console.log('\n反证（子进程）');
    const MUTS = [
      ['M1', 'pa1', { file: 'cloudfunctions/api/index.js', from: "if (REG_UNITS.indexOf(orgUnit) < 0 || orgUnit === WUMAO_UNIT) return fail(ORG_MSG);   // 2026-09-23 待办 1.5 K8", to: "if (REG_UNITS.indexOf(orgUnit) < 0 || orgUnit === WUMAO_UNIT || orgUnit === '集采分公司') return fail(ORG_MSG);   // 2026-09-23 待办 1.5 K8" }],
      ['M2', 'pb1', { file: 'cloudfunctions/api/index.js', from: "if (REG_UNITS.indexOf(orgUnit) < 0 || orgUnit === WUMAO_UNIT) return fail(ORG_MSG);   // 2026-10-23 问091-1：改岗也不能改到取消的科室", to: "if (REG_UNITS.indexOf(orgUnit) < 0 || orgUnit === WUMAO_UNIT || orgUnit === '物资贸易总部') return fail(ORG_MSG);" }],
      ['M3', 'pc1', { file: 'cloudfunctions/api/index.js', from: "function needPhone(u) { return !!u && u.role !== 'admin' && u.phoneVerified !== true; }", to: "function needPhone(u) { return false; }" }],
      ['M4', 'pc3', { file: 'cloudfunctions/api/index.js', from: "data: { phone: phone, phoneVerified: true, phoneVerifiedAt: db.serverDate() }", to: "data: { phone: phone, phoneVerifiedAt: db.serverDate() }" }]
    ];
    MUTS.forEach(([m, id, mut]) => {
      const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D5452_MUT: JSON.stringify(mut) }), encoding: 'utf8' });
      const red = (r.stdout.match(/❌ (\w+)/g) || []).map(x => x.slice(2));
      ok(m, red.indexOf(id) >= 0 && r.status !== 3, m + ' 改坏后红了 ' + red.join(',') + '，应含 ' + id);
    });
    console.log(bad ? '\n❌ d5452 有 ' + bad + ' 项不过' : '\n✅ d5452 全部通过');
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(2); });
