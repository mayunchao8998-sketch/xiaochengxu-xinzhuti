// 10-30 用户令：集采、本部重开（r1 改 8 项，加 r2b）
// d3334 · 2026-10-23 问091-1：注册页单位只给 REG_UNITS；取消的科室注册被拒；选「建投物贸用户」直接按客户注册；真客户不能占「建投物贸用户」这个公司名；单位表只增不删
// 反证（子进程）：M1 注册仍认全部 ORG_UNITS → 取消的科室能注册，红；M2 选物贸用户不转客户 → 记成业务经理，红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D3334_MUT ? JSON.parse(process.env.D3334_MUT) : null;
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
const NEW = { _fv: 2 }, PHONE_MAP = {};
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async (arg) => { const p = PHONE_MAP[arg.code]; if (!p) throw new Error('invalid'); return { phoneInfo: { purePhoneNumber: p, countryCode: '86' } }; } };
  return new Proxy({}, { get() { return async () => ({ errCode: 0 }); } });
} });
let seq = 0;
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__newGate = undefined; S.switches = [{ _id: 'newGate', open: true }];
  S.users = [mk('a', 'admin', ''), mk('top', 'boss', '公司领导')];
  S.requests = []; S.counters = []; S.oplogs = []; S.plans = []; S.orders = []; S.prices = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true }]; S.ailogs = [];
}
const MUTS = [
  ['M1', 'r2', { file: 'cloudfunctions/api/index.js', from: "if (!orgUnit || REG_UNITS.indexOf(orgUnit) < 0 || orgUnit === WUMAO_UNIT) {", to: "if (!orgUnit || ORG_UNITS.indexOf(orgUnit) < 0 || orgUnit === WUMAO_UNIT) {" }],
  ['M2', 'r4', { file: 'cloudfunctions/api/index.js', from: "  if (isWumaoReg) role = 'guest';", to: "" }]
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
  const hist = JSON.parse(fs.readFileSync(path.join(__dirname, 'org_units_history.json'), 'utf8')).names;
  ok('r0', OU.ORG_UNITS.slice(0, 27).join('|') === hist.slice(0, 27).join('|') && OU.ORG_UNITS[27] === WU && OU.ORG_UNITS.length === 28 && hist.indexOf(WU) >= 0, '单位表只增不删：前 27 项原样，第 28 项是建投物贸用户，历史名册同步');
  ok('r1', OU.REG_UNITS.join('|') === ['物资贸易总部', '贸易分公司', '集采分公司', '公司领导', WU].join('|') && OU.REG_UNITS.every(u => OU.ORG_CANCELLED.indexOf(u) < 0) && OU.ORG_CANCELLED.every(u => OU.ORG_UNITS.indexOf(u) >= 0), '注册可选单位表正好 5 项（10-30 起含集采分公司、物资贸易总部＝建投物贸本部），不含任何取消的科室；取消名单都在单位表里');
  seed();
  let r = await reg('o-n1', { role: 'sales', company: IC, orgUnit: '电商分公司' });
  ok('r2', !r.ok && r.msg === OU.ORG_MSG && !Uo('o-n1'), '选已取消的科室（电商分公司）注册：被拒（' + r.msg + '）');
  for (const [oid, unit] of [['o-n8', '集采分公司'], ['o-n9', '物资贸易总部']]) {
    r = await reg(oid, { role: 'purchase', company: IC, orgUnit: unit });
    ok('r2b', r.ok && Uo(oid) && Uo(oid).role === 'purchase' && Uo(oid).orgUnit === unit, '10-30 用户令：选' + unit + '注册物采：照常按物采注册（' + (r.msg || 'ok') + '）');
  }
  r = await reg('o-n2', { role: 'sales', company: IC, orgUnit: '贸易分公司' });
  ok('r3', r.ok && Uo('o-n2') && Uo('o-n2').role === 'sales' && Uo('o-n2').orgUnit === '贸易分公司', '选贸易分公司：照旧按业务经理注册');
  r = await reg('o-n3', { role: 'sales', company: IC, orgUnit: WU });
  const u3 = Uo('o-n3');
  ok('r4', r.ok && u3 && u3.role === 'guest' && u3.company === WU && u3.orgUnit === WU && u3.companyRole === 'staff' && u3.status === 'pending', '选建投物贸用户：直接按客户注册（客户身份、公司与单位都是物贸用户、不当主账号）');
  r = await reg('o-n4', { role: 'guest', company: WU });
  ok('r5', !r.ok && !Uo('o-n4'), '真客户不能用「建投物贸用户」当公司全称：' + r.msg);
  r = await reg('o-n5', { role: 'keeper', company: IC, orgUnit: WU });
  ok('r6', !r.ok && !Uo('o-n5'), '库管岗选建投物贸用户：被拒（不能借它改岗）：' + r.msg);
  r = await reg('o-n6', { role: 'admin', company: IC, orgUnit: WU });
  ok('r7', !r.ok && !Uo('o-n6'), '运维岗位仍不能自助注册');
  r = await reg('o-n7', { role: 'guest', company: '山西某某真客户有限公司' });
  ok('r8', r.ok && Uo('o-n7') && Uo('o-n7').role === 'guest' && Uo('o-n7').companyRole === 'owner' && Uo('o-n7').orgUnit === '', '真客户注册照旧：新开公司当主账号、单位为空');
  const reg1 = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/register/index.js'), 'utf8');
  const wxml = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/register/index.wxml'), 'utf8');
  ok('r9', /orgUnits: REG_UNITS/.test(reg1) && !/ORG_UNITS/.test(reg1.replace(/\/\/.*$/gm, '')) && wxml.split('range="{{orgUnits}}"').length === 4, '注册页选项只取 REG_UNITS；页面结构没动（三处 picker 仍是 orgUnits）');

  if (!process.env.D3334_MUT) {
    console.log('\n反证（子进程）');
    MUTS.forEach(([m, id, mut]) => {
      const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D3334_MUT: JSON.stringify(mut) }), encoding: 'utf8' });
      const red = (r.stdout.match(/❌ (\w+)/g) || []).map(x => x.slice(2));
      ok(m, red.indexOf(id) >= 0 && r.status !== 3, m + ' 改坏后红了 ' + red.join(',') + '，应含 ' + id);
    });
    console.log(bad ? '\n❌ D3334 有 ' + bad + ' 项不过' : '\n✅ D3334 全部通过');
    process.exit(bad ? 1 : 0);
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(2); });
