// -*- coding: utf-8 -*-
// d7392 · 问1029-01（问624）：寄存单位只认现存单位——已取消的科室（ORG_CANCELLED）不进 US_UNITS，运维也建不了它们的寄存单。
// 正向：US_UNITS 不含任何已取消单位、仍含现存单位；granted(admin) 不含已取消；已取消单位的业务经理拿不到任何单位。
// 反证（临时副本）：把 US_UNITS 改回含已取消 → 本探针必须红。
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const ROOT = path.join(__dirname, '..');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('✗ ' + m); } else console.log('✓ ' + m); };
function body() {
  const OU = require('../cloudfunctions/api/orgunits.js'), U = require('../cloudfunctions/api/unitstock.js'), RT = require('../cloudfunctions/api/unitstock_runtime.js');
  const can = OU.ORG_CANCELLED, alias = Object.keys(OU.ORG_ALIAS || {}), live = OU.ORG_UNITS.filter(u => can.indexOf(u) < 0 && u !== '公司领导' && u !== '建投物贸用户' && alias.indexOf(u) < 0);   // 问1116：别名（如海南山晋）归并到正名，不算独立单位
  ok(can.length > 0 && live.length > 0, '有已取消和现存单位可比');
  ok(can.every(u => U.US_UNITS.indexOf(u) < 0), 'US_UNITS 不含任何已取消单位');
  ok(live.every(u => U.US_UNITS.indexOf(u) >= 0), 'US_UNITS 含全部现存内部单位');
  ok(alias.every(u => U.US_UNITS.indexOf(u) < 0), 'US_UNITS 不含任何别名单位（问1116 口径，新增更严）');
  ['submit', 'read'].forEach(p => {
    const g = RT.granted({ role: 'admin', orgUnit: '' }, p);
    ok(can.every(u => g.indexOf(u) < 0) && g.length === U.US_UNITS.length, '运维 ' + p + ' 只拿现存单位，不含已取消');
    ok(RT.granted({ role: 'sales', orgUnit: can[0] }, p).length === 0, '已取消单位的业务经理 ' + p + ' 拿不到单位');
  });
}
if (process.env.D7392_CHILD === '1') { body(); process.exit(bad ? 1 : 0); }
body();
// 反证：临时副本里把过滤撤掉
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd7392-'));
try {
  cp.execSync('cp -R ' + JSON.stringify(path.join(ROOT, 'cloudfunctions', 'api')) + ' ' + JSON.stringify(path.join(tmp, 'api')));
  fs.mkdirSync(path.join(tmp, 'lab')); fs.mkdirSync(path.join(tmp, 'cloudfunctions'));
  fs.renameSync(path.join(tmp, 'api'), path.join(tmp, 'cloudfunctions', 'api'));
  const f = path.join(tmp, 'cloudfunctions', 'api', 'unitstock.js'), s = fs.readFileSync(f, 'utf8');
  const a = " && ORG_CANCELLED.indexOf(x) < 0 &&";
  ok(s.indexOf(a) >= 0, '反证锚点在');
  fs.writeFileSync(f, s.replace(a, ' &&'));
  fs.copyFileSync(__filename, path.join(tmp, 'lab', 'd7392.js'));
  const r = cp.spawnSync('node', [path.join(tmp, 'lab', 'd7392.js')], { env: Object.assign({}, process.env, { D7392_CHILD: '1', NODE_PATH: path.join(ROOT, 'lab', 'stubs') }), encoding: 'utf8' });
  ok(r.status !== 0, '反证：US_UNITS 撤掉已取消过滤后探针变红');
} finally { try { cp.execSync('mv ' + JSON.stringify(tmp) + ' ~/.Trash/ 2>/dev/null'); } catch (e) {} }
// 问1029-01 返修：settle 导入寄存货（shipOwnerAuth）非运维的本人单位、点名授权单位同样扣除已撤单位；前端初始候选同步扣除
(async () => {
  const Q = require('./q452_fixture'); const { L, S, reset } = Q;
  const OUs = require('../cloudfunctions/settle/orgunits.js'), can = OUs.ORG_CANCELLED;
  const EXP = { from: '// 74 §3.2：带编号跑一次写动作', to: 'exports.__shipOwnerAuth = shipOwnerAuth;\n// 74 §3.2：带编号跑一次写动作' };
  const FIXS = " || require('./orgunits.js').ORG_CANCELLED.indexOf(wantOwner) >= 0) return { deny: true };";
  async function run(opts, user, owner) {
    reset(); S.users.push(Object.assign({ _id: 'u-x', _openid: 'o-x', name: '人x', status: 'active', phoneVerified: true }, user));
    const st = L.load('cloudfunctions/settle/index.js', opts); L.as('o-x');
    return (await st.__shipOwnerAuth({ stockOwner: owner })).deny;
  }
  const E = { replace: [EXP] }, R = { replace: [EXP, { from: FIXS, to: ') return { deny: true };' }] };
  ok(await run(E, { role: 'sales', orgUnit: '贸易分公司', unitStockSubmitUnits: [can[0]] }, can[0]) === true, 'settle 导入：点名授权已撤单位 ' + can[0] + ' 被拒');
  ok(await run(E, { role: 'purchase', orgUnit: can[1] }, can[1]) === true, 'settle 导入：本人单位是已撤单位 ' + can[1] + ' 被拒');
  ok(await run(E, { role: 'sales', orgUnit: '贸易分公司', unitStockSubmitUnits: ['集采分公司'] }, '集采分公司') === false, 'settle 导入：点名授权现存单位集采分公司照放');
  ok(await run(E, { role: 'admin', orgUnit: '' }, can[0]) === true, 'settle 导入：运维导已撤单位被拒');
  ok(await run(R, { role: 'sales', orgUnit: '贸易分公司', unitStockSubmitUnits: [can[0]] }, can[0]) === false, '反证：撤掉 settle 修复后点名已撤单位会被放行（探针能红）');
  // 问1184-03：pages/unitstock 已删，原「前端 unitstock 初始候选扣除已撤单位」断言随页面退役（原文见 docs/问1184-03-演练退役清单-D组.md）
  const MOU = require('../miniprogram/utils/orgunits.js');
  ok(Array.isArray(MOU.ORG_CANCELLED) && MOU.ORG_CANCELLED.join() === can.join(), '前端 ORG_CANCELLED 与 settle 同一份');
  console.log(bad ? '❌ d7392 有 ' + bad + ' 处不对' : '✅ d7392 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('✗ settle 段抛错 ' + (e && e.stack)); process.exit(1); });
