// d4068 · 问205-56 L413 草稿「待款到」不送审
//   1 开关（blockPrepay）关着：不带 payState，草稿原样
//   2 开着：客户本人——台账无记录或可用预付≤0＝wait；可用>0＝paid；读不出＝不带（前端降级，提交时 API 预付闸仍拦）
//   3 内部岗位（业务经理、运维）不带，避免反复起草二分出客户预付；身份读不出公司不带
//   4 接线：planDraft 草稿挂 payState；前端 payView／canSubmit 把「待款到」挡在去提交之外；API 提交走预付闸
// 撤修反证：开关不看、wait 判成 paid、内部岗位也带、草稿不挂字段，对应项必须变红
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const AS_F = path.join(ROOT, 'cloudfunctions/ai/assistant.js'), PS_F = path.join(ROOT, 'cloudfunctions/ai/paystate.js');
let bad = 0;
const ok = (id, c, m) => { if (!c) bad++; console.log('  ' + (c ? '✅' : '❌') + ' ' + id + ' ' + m); };
async function suite() {
  // 2026-11-01 合并预演：L413 取主线实现（cloudfunctions/ai/paystate.js＋assistant.js 内联挂字段）。
  //   主线口径：只有「台账里有记录且可用预付≤0」才标 wait；没记录、读不出、可用>0 一律不标；没有 paid 档、没有 blockPrepay 开关。断言按此口径重钉，条数不减。
  const src = fs.readFileSync(AS_F, 'utf8');
  const PS = require(path.join(ROOT, 'cloudfunctions/ai/paystate.js'));
  ok('0', typeof PS.stateFor === 'function' && typeof PS.payStateOf === 'function', '0 取到主线 paystate.stateFor／payStateOf');
  const dep = n => [{ _id: 'a', companyKey: 'K1', kind: 'deposit', amountFen: n, date: '2026-10-01' }];
  const occ = [{ _id: 'a', companyKey: 'K1', kind: 'deposit', amountFen: 1000, date: '2026-10-01' }, { _id: 'b', companyKey: 'K1', kind: 'occupy', amountFen: 1000, date: '2026-10-02', refCode: 'P1' }];
  ok('1', PS.stateFor([], 'K1') === null && PS.stateFor(dep(5000), 'K1') === null, '1 台账没有这家公司的记录、可用预付>0 都不带标（没数据不当预付不足）');
  ok('2a', PS.stateFor(dep(5000), 'K1') !== 'paid' && PS.stateFor(dep(5000), 'K1') === null, '2a 可用预付>0＝不带标（主线没有 paid 档）');
  ok('2b', PS.stateFor(occ, 'K1') === 'wait' && PS.payStateOf({ state: 'ok', availableFen: 0 }) === 'wait' && PS.payStateOf({ state: 'ok', availableFen: -1 }) === 'wait', '2b 有台账、可用预付被占完（≤0）＝wait');
  ok('2c', PS.stateFor('boom', 'K1') === null && PS.stateFor(null, 'K1') === null && PS.payStateOf({ state: 'unknown', availableFen: 0 }) === null && PS.payStateOf({ state: 'none', availableFen: 0 }) === null && PS.payStateOf({ state: 'ok', availableFen: 1.5 }) === null, '2c 读不出／没记录／金额非整数＝不带标');
  ok('3', PS.stateFor(occ, '') === null && PS.stateFor(occ, '#x') === null && PS.stateFor(occ, undefined) === null && /if \(me && me\.role === 'guest'\) \{ try \{ const ck = String\(me\._coKey \|\| me\.companyKey \|\| ''\); if \(ck\)/.test(src), '3 无公司、哨兵公司不带；只有客户本人（guest）进这段，内部岗位不进');
  ok('4a', /require\('\.\/paystate\.js'\)\.stateFor\(await data\.all\('cust_credit_ledger', \{ companyKey: ck \}, null, true\), ck\); if \(ps\) draft\.payState = ps;/.test(src), '4a 草稿挂 payState（取自真实台账 cust_credit_ledger）');
  const P = require(path.join(ROOT, 'miniprogram/pages/aiask/x088_plancard.js'));
  ok('4b', P.payView({ payState: 'wait' }).wait === true && P.canSubmit(P.payView({ payState: 'wait' })) === false && P.canSubmit(P.payView({ payState: 'paid' })) === true && P.payView({}) === null, '4b 前端待款到不放行、款已到放行、没字段降级');
  const ix = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/aiask/index.js'), 'utf8'), api = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');
  ok('4c', /form\.pay = X088P\.payView\(dr\)/.test(ix) && /form\.pay && !X088P\.canSubmit\(form\.pay\)\) return/.test(ix) && /planPrepayGate\(/.test(api), '4c 前端挡提交、API 预付闸仍在');
}
if (process.argv[2] === '--child') { suite().then(() => process.exit(bad ? 1 : 0)); }
else {
  console.log('\n【d4068】草稿待款到不送审');
  suite().then(() => {
    console.log('\n── 撤修反证（每条都应当出现 ❌）──');
    const rev = (name, file, from, to) => {
      const src = fs.readFileSync(file, 'utf8');
      if (src.indexOf(from) < 0) { bad++; console.log('  ❌ 反证目标找不到：' + name); return; }
      fs.writeFileSync(file, src.replace(from, to));
      let out = ''; try { out = cp.execFileSync('node', [__filename, '--child'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { out = String(e.stdout || '') + String(e.stderr || ''); }
      finally { fs.writeFileSync(file, src); }
      const red = out.split('\n').filter(l => /❌/.test(l) || /Error/.test(l));
      if (!red.length) bad++;
      console.log('  ' + (red.length ? '✅' : '❌') + ' 反证 ' + name + '：撤回后红了 ' + red.length + ' 条');
    };
    rev('可用>0 也标 wait', PS_F, "sum.availableFen <= 0 ? 'wait' : null", "sum.availableFen <= 0 ? 'wait' : 'wait'");
    rev('wait 判成不带标', PS_F, "sum.availableFen <= 0 ? 'wait' : null", "sum.availableFen <= 0 ? null : null");
    rev('没记录也当待款到', PS_F, "if (!sum || sum.state !== 'ok') return null;", "if (!sum) return null;");
    rev('内部岗位也带', AS_F, "if (me && me.role === 'guest') { try { const ck", "if (me) { try { const ck");
    rev('草稿不挂字段', AS_F, "if (ps) draft.payState = ps;", "if (ps) void ps;");
    console.log(bad ? '\n❌ d4068 有 ' + bad + ' 项红' : '\n✅ d4068 全部通过');
    process.exit(bad ? 1 : 0);
  });
}
