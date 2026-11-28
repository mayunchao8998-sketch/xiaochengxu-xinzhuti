// d3333 · 2026-10-23 问091-1：在途审批不留无人可批——会签名单上的科室领导并入物贸用户时，公司领导／贸易分公司领导补进名单可批；别的分公司领导、并入者本人不行
// 反证（子进程）：M1 去掉补名单 → 公司领导批不了，红；M2 补名单只补「公司领导」不补贸易分公司领导 → 贸易分公司领导批不了，红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D3333_MUT ? JSON.parse(process.env.D3333_MUT) : null;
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
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__newGate = undefined; S.switches = [];
  S.users = [mk('a', 'admin', ''), mk('top', 'boss', '公司领导'), mk('tb', 'boss', '贸易分公司'), mk('cc', 'boss', '集采分公司'),
    mk('ob', 'boss', '租赁分公司'), mk('s3', 'sales', '贸易分公司')];
  S.requests = []; S.counters = []; S.oplogs = []; S.plans = []; S.orders = []; S.prices = [];
}
const MUTS = [
  ['M1', 'd2', { file: 'cloudfunctions/api/index.js', from: "if (me.role === 'boss') await addTopSigners(me._openid || me.uid);", to: "" }],
  ['M2', 'd5', { file: 'cloudfunctions/api/index.js', from: "return (u._openid || u.uid) && OU.isFullUnit(u.orgUnit); })\n    .map(function (u) { return { openid: u._openid || u.uid, name: u.name || '' }; });\n  for (const q of list)", to: "return (u._openid || u.uid) && u.orgUnit === '公司领导'; })\n    .map(function (u) { return { openid: u._openid || u.uid, name: u.name || '' }; });\n  for (const q of list)" }]
];
(async () => {
  const api = load('cloudfunctions/api/index.js');
  const call = async (who, ev) => { as(who); return api.main(ev); };
  // 在途申请：租赁分公司的领导 ob 在会签名单上；之后 ob 因科室取消并入物贸用户
  async function inflight() {
    seed();
    const r = await call('o-s3', { action: 'applyOrgProfile', orgUnit: '集采分公司' });
    if (!r.ok) console.log('applyOrgProfile 失败', r.msg);
    const q = S.requests.find(x => x._id === (r.data && r.data.id));
    q.orgUnit = '租赁分公司'; q.signers = [{ openid: 'o-ob', name: '人ob' }]; q.signed = [];
    await call('o-ob', { action: 'me' });
    return q;
  }
  let q = await inflight();
  ok('d0', Uo('o-ob').role === 'guest' && q.status === 'pending', '在途申请挂着，名单上的科室领导已并入物贸用户（不再是领导）');
  let r = await call('o-ob', { action: 'reviewRequest', id: q._id, pass: true });
  ok('d1', !r.ok && q.status === 'pending', '并入后的原领导自己批不了（无审批权）：' + r.msg);
  r = await call('o-cc', { action: 'reviewRequest', id: q._id, pass: true });
  ok('d4', !r.ok && q.status === 'pending', '别的分公司领导（集采分公司）批不了：' + r.msg);
  r = await call('o-top', { action: 'listRequests', status: 'pending' });
  ok('d3', r.ok && (r.data || []).some(x => x._id === q._id), '公司领导待办里看得到这条申请');
  r = await call('o-top', { action: 'reviewRequest', id: q._id, pass: true });
  ok('d2', r.ok && q.status === 'approved', '公司领导能批：' + (r.msg || '已批'));
  q = await inflight();
  r = await call('o-tb', { action: 'reviewRequest', id: q._id, pass: true });
  // 2026-11-15 问1081-45（二类）：按问1004 W2-D2（769b90385，问1004-09/-20～-26 单位变更提权拦）重钉——贸易分公司领导仍在会签名单里（看得到、轮得到），
  //   但改去的单位（集采分公司）不是自己那本账：只有公司领导（bookCan）和运维批得动，贸易领导一票不能把人升到别家账；须带「不在您审批范围内」句且单子仍待批（更严）。
  ok('d5', !r.ok && q.status === 'pending' && /不在您审批范围内/.test(r.msg || ''), '贸易分公司领导批改去集采的申请：拒且仍待批（问1004 W2-D2）：' + (r.msg || '放行了'));
  q = await inflight();
  r = await call('o-top', { action: 'reviewRequest', id: q._id, pass: false, note: '不批' });
  ok('d6', r.ok && q.status === 'rejected', '公司领导也能驳回这条在途申请');

  if (!process.env.D3333_MUT) {
    console.log('\n反证（子进程）');
    MUTS.forEach(([m, id, mut]) => {
      const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D3333_MUT: JSON.stringify(mut) }), encoding: 'utf8' });
      const red = (r.stdout.match(/❌ (\w+)/g) || []).map(x => x.slice(2));
      ok(m, red.indexOf(id) >= 0 && r.status !== 3, m + ' 改坏后红了 ' + red.join(',') + '，应含 ' + id);
    });
    console.log(bad ? '\n❌ d3333 有 ' + bad + ' 项不过' : '\n✅ d3333 全部通过');
    process.exit(bad ? 1 : 0);
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(2); });
