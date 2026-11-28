// 10-30 用户令：集采、本部重开（M2 锚点随 autoToWumao 新行，加 x_jc、x_bb）
// d3331 · 2026-10-23 问091-1：不归物贸的人登录不被改写——运维、公司领导、贸易分公司、不在取消名单的科室、已是客户、库管（含取消科室名下的）、库房身份、科室为空的老账号、未启用账号
// 反证（子进程）：M1 去掉「只认业务/物采/领导」岗位表 → 取消科室的库管被改写，红；M2 去掉「只认取消科室」→ 公司领导被改写，红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D3331_MUT ? JSON.parse(process.env.D3331_MUT) : null;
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
const IC = OU.INTERNAL_COMPANY;
const WU = '建投物贸用户';
const Uo = oid => S.users.find(u => u._openid === oid);
const mk = (id, role, unit, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true, phone: '1390000' + String(1000 + id.charCodeAt(0) * 3 + id.length), company: IC, orgUnit: unit }, extra || {});
const CASES = [
  ['运维', mk('a', 'admin', '电商分公司')],
  ['公司领导（领导）', mk('top', 'boss', '公司领导')],
  ['贸易分公司领导', mk('tb', 'boss', '贸易分公司')],
  ['贸易分公司业务经理', mk('ts', 'sales', '贸易分公司')],
  ['集采分公司业务经理（10-30 用户令重开）', mk('jc', 'sales', '集采分公司')],
  ['建投物贸本部（物资贸易总部）物采（10-30 用户令重开）', mk('bb', 'purchase', '物资贸易总部')],
  ['仓储物流分公司领导（问1085 起已撤单位，反例：登录并入物贸用户）', mk('cc', 'boss', '仓储物流分公司')],
  ['智慧物联业务经理（问1085 起已撤单位，反例：登录并入物贸用户）', mk('zh', 'sales', '山西建投智慧物联科技有限公司')],
  ['集采分公司领导（不是物贸科室，问1085 换入的在用单位）', mk('jb', 'boss', '集采分公司')],
  ['贸易分公司物采（不是物贸科室，问1085 换入的在用单位）', mk('tp', 'purchase', '贸易分公司')],
  ['海南山晋物采', mk('hn', 'purchase', '山晋国际贸易（海南）有限公司')],
  ['取消科室名下的库管', mk('kp', 'keeper', '电商分公司')],
  ['取消科室名下的库房身份', mk('wx', 'wenxi', '电商分公司')],
  ['已是客户（带旧科室）', mk('g1', 'guest', '电商分公司', { company: '山西某某客户有限公司', companyKey: '山西某某客户有限公司', companyRole: 'owner' })],
  ['老账号科室为空的业务经理', mk('e1', 'sales', '')],
  ['取消科室但未启用（待审批）的业务经理', mk('pd', 'sales', '电商分公司', { status: 'pending' })]
];
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__newGate = undefined; S.switches = [];
  S.users = CASES.map(c => JSON.parse(JSON.stringify(c[1])));
  S.requests = []; S.counters = []; S.oplogs = []; S.plans = []; S.orders = []; S.prices = [];
}
const MUTS = [
  ['M1', 'x_keeper', { file: 'cloudfunctions/api/index.js', from: "if (WUMAO_FROM_ROLES.indexOf(me.role) < 0) return me;", to: "" }],
  ['M2', 'x_top', { file: 'cloudfunctions/api/index.js', from: "if (OU.isConsignUnit(ou) || !isCancelledUnit(ou)) return me;", to: "" }]
];
(async () => {
  const api = load('cloudfunctions/api/index.js');
  const call = async (who, ev) => { as(who); return api.main(ev); };
  seed();
  const before = JSON.stringify(S.users.map(u => [u._id, u.role, u.orgUnit, u.company, u.companyRole || '', u.status]));
  const names = { a: 'x_admin', top: 'x_top', tb: 'x_tb', ts: 'x_ts', cc: 'x_cc', zh: 'x_zh', hn: 'x_hn', kp: 'x_keeper', wx: 'x_wx', jc: 'x_jc', bb: 'x_bb', g1: 'x_guest', jb: 'x_jb', tp: 'x_tp', e1: 'x_empty', pd: 'x_pend' };
  for (const [label, c] of CASES) {
    seed();
    const one = JSON.stringify(Uo(c._openid));
    await call(c._openid, { action: 'me' }); await call(c._openid, { action: 'login' });
    const after = Uo(c._openid);
    const same = JSON.stringify(after) === one || (after.loggedOut === false && JSON.stringify(Object.assign({}, after, { loggedOut: undefined, loginAt: undefined })) === JSON.stringify(Object.assign({}, JSON.parse(one), { loggedOut: undefined, loginAt: undefined })));
    const unchanged = after.role === c.role && after.orgUnit === c.orgUnit && after.company === c.company && !after.roleChangeBy && !(S.oplogs || []).some(l => /并入物贸用户/.test(String(l.act || l.action || '')));
    if (c._id === 'cc' || c._id === 'zh') {
      const merged = after.role === 'guest' && after.orgUnit === WU && after.company === WU && after.roleChangeBy === 'auto-091-1' && after.orgUnitFrom === c.orgUnit && (S.oplogs || []).some(l => /并入物贸用户/.test(String(l.act || l.action || '')));
      ok(names[c._id], merged, label + '：已撤单位登录后并入建投物贸用户并记并入日志');
    } else ok(names[c._id], unchanged, label + '：登录后岗位、科室、公司都没动，没记并入日志');
    void same;
  }
  void before;
  if (!process.env.D3331_MUT) {
    console.log('\n反证（子进程）');
    MUTS.forEach(([m, id, mut]) => {
      const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D3331_MUT: JSON.stringify(mut) }), encoding: 'utf8' });
      const red = (r.stdout.match(/❌ (\w+)/g) || []).map(x => x.slice(2));
      ok(m, red.indexOf(id) >= 0 && r.status !== 3, m + ' 改坏后红了 ' + red.join(',') + '，应含 ' + id);
    });
    console.log(bad ? '\n❌ d3331 有 ' + bad + ' 项不过' : '\n✅ d3331 全部通过');
    process.exit(bad ? 1 : 0);
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(2); });
