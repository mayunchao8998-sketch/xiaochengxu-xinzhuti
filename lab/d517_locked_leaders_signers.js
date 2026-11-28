// d517 · 2026-10-03 审核 1810 N1：上线死锁——开关一开缺单位的老领导全被锁，补资料会签人不能还是被锁的领导
//   ① 全体领导缺单位 → 某领导补资料，signers＝在岗运维；运维批过后该领导解锁
//   ② 解锁的领导能批其他领导的补资料
//   ③ 被锁的领导调 reviewRequest 被门禁拒
//   ④ 有一个领导单位齐全时，signers 不含运维（不放宽）；开关关着时不剔（老口径）
//   ⑤ 连运维都没有 → 仍回「暂无可审批的负责人」
// 反证：M1 不剔被锁领导 → 红；（M2 已并入 M4：N6 后『全被锁』也走同一条落运维分支）M3 总是加运维 → 红；M4 own、top 都空回落别单位领导 → 红（N6）
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D517_MUT ? JSON.parse(process.env.D517_MUT) : null;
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
const E = '贸易分公司', IC = OU.INTERNAL_COMPANY, NEW = { _fv: 2 };
const boss = (id, unit) => ({ _id: id, _openid: 'o-' + id, name: '领导' + id, role: 'boss', status: 'active', phoneVerified: true, company: IC, orgUnit: unit, phone: '139' + String(10000000 + id.charCodeAt(1) * 7) });
function seed(opts) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__newGate = undefined; S.switches = [{ _id: 'newGate', open: !(opts && opts.off) }];
  S.users = [boss('L1', ''), boss('L2', ''), boss('L3', '已撤掉的旧单位')];
  if (!(opts && opts.noAdmin)) S.users.push({ _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, phone: '13900000001' });
  if (opts && opts.okBoss) S.users.push(boss('T1', '公司领导'));
  S.requests = []; S.counters = []; S.oplogs = []; S.plans = []; S.orders = []; S.prices = [];
}
async function main() {
  const api = load('cloudfunctions/api/index.js');
  const call = async (who, ev) => { as(who); return api.main(Object.assign({}, ev, NEW)); };
  const Uo = oid => S.users.find(u => u._openid === oid);
  const sg = q => ((q && q.signers) || []).map(s => s.openid).sort().join(',');
  let r;
  console.log('① 全体领导被锁 → 会签人落运维');
  seed();
  r = await call('o-L1', { action: 'applyOrgProfile', orgUnit: E });
  const q1 = S.requests[0];
  ok('n1', r.ok && q1 && sg(q1) === 'o-a', '签批人＝运维（' + sg(q1) + '）');
  r = await call('o-a', { action: 'reviewRequest', id: q1._id, pass: true });
  r = await call('o-L1', { action: 'me' });
  ok('n2', Uo('o-L1').orgUnit === E && r.ok && r.data.user.orgProfileBlocked === false, '运维批过后该领导解锁');

  console.log('② 解锁的领导批别人');
  r = await call('o-L2', { action: 'applyOrgProfile', orgUnit: E });
  const q2 = S.requests[1];
  ok('n3', r.ok && q2 && sg(q2) === 'o-L1', '第二位领导补资料：签批人＝已解锁的同单位领导（' + sg(q2) + '）');
  r = await call('o-L1', { action: 'reviewRequest', id: q2._id, pass: true });
  ok('n4', r.ok && Uo('o-L2').orgUnit === E, '解锁的领导批得了');

  console.log('③ 被锁领导调 reviewRequest');
  r = await call('o-L3', { action: 'reviewRequest', id: q2._id, pass: true });
  ok('n5', !r.ok, '被门禁拒：' + (r.msg || ''));

  console.log('④ 不放宽 / 开关关着');
  seed({ okBoss: true });
  r = await call('o-L1', { action: 'applyOrgProfile', orgUnit: E });
  const q4 = S.requests[0];
  ok('n6', r.ok && q4 && sg(q4) === 'o-T1', '有单位齐全的领导时只签给他、不含运维（' + sg(q4) + '）');
  seed({ off: true });
  r = await call('o-L1', { action: 'applyOrgProfile', orgUnit: E });
  const q5 = S.requests[0];
  ok('n7', r.ok && q5 && sg(q5) === 'o-L2', '开关关着不剔：老口径（' + sg(q5) + '）');

  console.log('⑥ N6：own、top 都空（公司领导全锁、A 单位领导全锁、B 单位领导未锁）');
  seed();
  S.users.push(boss('B1', '集采分公司'));
  r = await call('o-L1', { action: 'applyOrgProfile', orgUnit: E });
  const q6 = S.requests[0];
  ok('n9', r.ok && q6 && sg(q6) === 'o-a', '签批人＝运维、不回落别单位领导（' + sg(q6) + '）');

  console.log('⑤ 连运维都没有');
  seed({ noAdmin: true });
  r = await call('o-L1', { action: 'applyOrgProfile', orgUnit: E });
  ok('n8', !r.ok && /暂无可审批的负责人/.test(r.msg || ''), '回：' + (r.msg || ''));

  console.log('⑦ 关闸时没有领导、但有运维 → 补资料仍可提交给运维审批');
  seed({ off: true });
  S.users = [boss('L1', ''), { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true }];
  r = await call('o-L1', { action: 'applyOrgProfile', orgUnit: E });
  const q7 = S.requests[0];
  ok('n10', r.ok && q7 && sg(q7) === 'o-a', '无领导时会签人＝在岗运维（' + sg(q7) + '）');
  console.log(bad ? ('\n❌ d517 有 ' + bad + ' 项不过') : '\n✅ d517 全部通过');
}
if (MUT) { main().then(() => process.exit(bad ? 1 : 0)).catch(e => { console.error(e); process.exit(2); }); }
else main().then(async () => {
  if (bad) process.exit(1);
  console.log('\n反证（子进程）');
  const F = 'cloudfunctions/api/index.js';
  const muts = [
    { id: 'M1', from: "all = all.filter(u => !orgProfileBlocked(u));", to: "", expect: ['n1'] },
    { id: 'M4', from: "if (opts && opts.profile && !list.length) {", to: "if (opts && opts.profile && !all.length) {", expect: ['n9'] },
    { id: 'M3', from: "if (opts && opts.profile && !list.length) {", to: "if (opts && opts.profile) {", expect: ['n6'] }
  ];
  let mbad = 0;
  for (const m of muts) {
    const res = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D517_MUT: JSON.stringify(Object.assign({ file: F }, m)) }), encoding: 'utf8', timeout: 120000 });
    const out = (res.stdout || '') + (res.stderr || '');
    const reds = (out.match(/❌ (n\d+)/g) || []).map(x => x.slice(2));
    const hit = m.expect.every(id => reds.indexOf(id) >= 0);
    console.log('  ' + (hit ? '✅' : '❌') + ' ' + m.id + ' 改坏后红了 ' + (reds.join(',') || '（没红）') + '，应含 ' + m.expect.join(','));
    if (!hit) mbad++;
  }
  console.log(mbad ? ('\n❌ d517 反证有 ' + mbad + ' 项没红') : '\n✅ d517 反证全部判红');
  process.exit(mbad ? 1 : 0);
}).catch(e => { console.error(e); process.exit(2); });
