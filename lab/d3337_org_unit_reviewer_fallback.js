// 10-30 用户令：集采、本部重开（回退条件加 isConsignUnit，加 a4）
// d3337 · 2026-10-23 问091-1：已取消科室的寄存出库审批人回退——该科室没有在岗本单位领导时，审批落到公司领导／贸易分公司领导，不再「无授权审批人」困死；
//   保留的单位没有领导时仍照旧 needsReviewer（不自动放行，d1392 口径不变）
// 反证（内存改源码再跑）：M1 去掉回退 → 取消科室的单困死，红；M2 回退不看「是否取消科室」（保留单位也回退）→ 保留单位的单被公司领导顶上，红
const fs = require('fs'), path = require('path');
const MUT = process.env.D3337_MUT || '';
const MUTS = {
  M1: ["if (!own.length && !topOnly && (isCancelledUnit(unit) || OU.isConsignUnit(unit))) return unitReviewers(unit, { topOnly: true });", ""],
  M2: ["if (!own.length && !topOnly && (isCancelledUnit(unit) || OU.isConsignUnit(unit)))", "if (!own.length && !topOnly)"]
};
if (MUT) {
  const [from, to] = MUTS[MUT];
  const mut = (f, code) => {
    if (typeof f !== 'string' || !f.replace(/\\/g, '/').endsWith('cloudfunctions/api/index.js')) return code;
    let t = String(code); if (t.indexOf('/*D3337*/') >= 0) return code;
    if (t.indexOf(from) < 0) { console.log('反证锚点没找到 ' + MUT); process.exit(3); }
    return t.split(from).join(to) + '\n/*D3337*/';
  };
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) { const s = orig.apply(fs, arguments); const u = mut(f, s); return u === s ? s : (enc ? u : Buffer.from(u)); };
  const Module = require('module'), oc = Module.prototype._compile;
  Module.prototype._compile = function (content, filename) { return oc.call(this, mut(filename, content), filename); };
}
const cp = require('child_process');
const C = require('./v15chain');
const { S, ok, call, seed, finish } = C;
const SPEC = 'Φ20×9000'; const US = require('../cloudfunctions/api/unitstock.js'), { specKey } = require('../cloudfunctions/api/speckey');
let n = 0; const rq = () => 'FAKE-d3337-' + (++n) + '-000000000000000000';
// 2026-11-15 问1081-45（二类）：问1085-01～10 删尽集采／贸易／本部以外的单位，「取消科室」（电商分公司）已不是合法单位、提单即被拒——a1 改用本部（另一寄存单位，无本单位领导时同样回退公司级），断言不动；回退条件 isCancelledUnit 分支仍由 M1／M2 锚点咬住
const CANCELLED = '物资贸易总部', KEPT = '贸易分公司', CONSIGN = '集采分公司';   // 10-30 用户令：集采、本部重开，没有本单位领导时同样回退公司级（问199 丁3）
const U = oid => S.users.find(u => u._openid === oid);
(async () => {
  console.log('\n【d3337】取消科室寄存出库审批人回退' + (MUT ? '（反证 ' + MUT + '）' : ''));
  const bal = unit => ({ _id: US.balId(unit, specKey(SPEC)), unit, specKey: specKey(SPEC), spec: SPEC, bookPieces: 100, book: 100, reservedPieces: 0, reserved: 0, inTransitPieces: 0, inTransit: 0, frozenPieces: 0, frozen: 0, ver: 1, heldBy: [] });
  seed(s => { s.unit_stock_bal = [bal(CANCELLED), bal(KEPT), bal(CONSIGN)]; s.unit_stock_jobs = []; s.unit_stock_ledger = []; s.notices = []; s.switches = [{ _id: 'newGate', open: true }]; });
  // 取消科室的老业务（未登录过，没被并入），科室里没有在岗领导
  U('FAKE_sales').orgUnit = CANCELLED; U('FAKE_bossU').orgUnit = '贸易分公司'; U('FAKE_bossX').orgUnit = '贸易分公司';   // 集采、本部都没有本单位领导（v15chain 夹具里 bossU＝集采、bossX＝本部领导，这里挪走）
  const sub = unit => call('FAKE_sales', { action: 'submitUnitOut', reqId: rq(), unit, date: '2026-10-04', driver: 'FAKE_司机', driverPhone: '', truck: 'FAKE_车A', rows: [{ spec: SPEC, pieces: 1, weight: 1 }] });
  let r = await sub(CANCELLED);
  const job = S.unit_stock_jobs.find(j => j._id === (r.data && r.data.id));
  const topIds = S.users.filter(u => u.role === 'boss' && u.status === 'active' && (u.orgUnit === '公司领导')).map(u => u._openid);
  ok(r.ok && r.data.needsReviewer === false && job && job.byIds && job.byIds.length > 0 && job.byIds.every(i => topIds.indexOf(i) >= 0), 'a1 寄存单位没有本单位领导：审批人回退到公司领导单位（问1004-11，不含贸易分公司领导）（' + JSON.stringify(job && job.byIds) + '），不回 needsReviewer');
  // 2026-11-15 问1081-45（二类）：按问1004-11（2026-11-12，index.js unitReviewers）重钉——集采、本部单据的上级审批人只认公司领导单位与 bookAll 且 planUnits 含该账者，
  //   贸易分公司领导不再按公司级收：a2 由「都在名单」改为「公司领导在、贸易分公司领导不在」（更严）；a1／a4 的候选集收窄为只含公司领导单位。
  ok(job && job.byIds.indexOf(U('FAKE_bossU')._openid) < 0 && job.byIds.indexOf(U('FAKE_boss')._openid) >= 0, 'a2 公司领导在名单里，贸易分公司领导不在（问1004-11）');
  U('FAKE_sales').orgUnit = CONSIGN;
  r = await sub(CONSIGN);
  const job2 = S.unit_stock_jobs.find(j => j._id === (r.data && r.data.id));
  ok(r.ok && r.data.needsReviewer === false && job2 && job2.byIds && job2.byIds.length > 0 && job2.byIds.every(i => topIds.indexOf(i) >= 0), 'a4 集采分公司没有本单位领导：审批人回退到公司领导单位（丁3，不困死；问1004-11 不含贸易分公司领导）');
  // 保留的单位没有领导：不回退，照旧挂待办
  U('FAKE_sales').orgUnit = KEPT; S.users.filter(u => u.role === 'boss' && u.orgUnit === KEPT).forEach(u => { u.status = 'disabled'; });
  r = await sub(KEPT);
  ok(r.ok && r.data.needsReviewer === true, 'a3 保留的单位没有本单位领导：不回退，仍回 needsReviewer（不自动放行）');
  if (!MUT) {
    console.log('\n反证（子进程）');
    [['M1', 'a1'], ['M1', 'a4'], ['M2', 'a3']].forEach(([m, id]) => {
      const x = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D3337_MUT: m }), encoding: 'utf8' });
      const red = (x.stdout.match(/❌ (a\d)/g) || []).map(s => s.slice(2));
      ok(red.indexOf(id) >= 0 && x.status !== 3, m + ' 改坏后红了 ' + red.join(',') + '，应含 ' + id);
    });
  }
  finish('d3337');
})().catch(e => { console.error(e); process.exit(2); });
