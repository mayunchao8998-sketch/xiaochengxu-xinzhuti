// d520 · 2026-10-03 V1-3 甲⑤（Codex 定 C）：可信定时来源鉴别＋触发器登记。api / ai / aitrade 三函数
//   a 真定时（SDK SOURCE=wx_trigger、无 OPENID、触发器名登记过或没带）：api 照跑清扫，ai 照跑每日批量
//   a4～a7（2026-10-12 晚改回）：线上实测 SOURCE=wx_trigger，scfTimerPlugin 不再默认启用——SOURCE 空 / wx_function / 大小写不同 / 未知值即使带登记触发器名也拒（原来这四条是放行）
//   a8～a14（2026-10-12 晚新）线上真实形状（ctx {APPID,ENV,SOURCE:'wx_trigger'}，event {Message,Time,TriggerName,Type:'timer'小写,tcbContext,userInfo}）：api lockSweep / weeklySeal、ai aiDaily 放行；大写 Timer 仍放行
//   b 伪造一律不触发清扫：无 OPENID 的 Timer 但 SOURCE 含 wx_http / wx_client / wx_devtools，或不带触发器名（SOURCE 非 wx_trigger）；SOURCE 对但触发器名没登记 / 是别的函数的名；带 OPENID 自称 Timer；
//     「只带 Type=Timer + 无 OPENID」本身不算（旧写法 d170 等靠 load.js 默认 SOURCE，这里显式覆盖）
//   c 合法手动入口 sweepNow：运维登录后调，跑同一份清扫（ledgerHold / auditSweep 开关照旧）；业务 / 领导 / 库管 / 采购 / 客户 / 脏角色 / 无账号都拒
//   d 来源鉴别是可换接口（插件）：自定义插件可认、抛错插件不认；登记表与三函数 config.json 逐名一致（tools/check_triggers.py），多挂或漏登都红
//   e aitrade 入口走同一份鉴别（源码断言；行为用例在 lab/aitrade/auth.test.js T06）
//   反证（子进程）：M1 api 闸拆掉 → b 红；M2 ai 闸拆掉 → b 红；M3 鉴别只看 Type（不看 SOURCE）→ b 红；M4 触发器名不核登记 → b 红；M5 sweepNow 不核运维 → c 红；M6 sweepNow 又透传 nowMs → c10 红
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D520_MUT ? JSON.parse(process.env.D520_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string' || !f.replace(/\\/g, '/').endsWith(MUT.file) || f.indexOf('/_tmp/') >= 0) return s;
    const t = String(s);
    if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到'); process.exit(3); }
    const u = t.split(MUT.from).join(MUT.to);
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? u : Buffer.from(u);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const U = (id, oid, role, x) => Object.assign({ _id: id, _openid: oid, name: id, role, status: 'active', phoneVerified: true }, x || {});
const REJ = '无法确认定时来源';
const api = load('cloudfunctions/api/index.js');
const ai = load('cloudfunctions/ai/index.js');
const TS = require(path.join(__dirname, '..', 'cloudfunctions/api/timer_source.js'));
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('ad', 'o-ad', 'admin'), U('bo', 'o-bo', 'boss', { orgUnit: '公司领导' }), U('sa', 'o-sa', 'sales'), U('ke', 'o-ke', 'keeper'), U('pu', 'o-pu', 'purchase'), U('gu', 'o-gu', 'guest'), U('dx', 'o-dx', 'admin ')];
  S.switches = [];
}
const ledgerWritten = () => (S.switches || []).some(x => x._id === 'ledgerHold');
const withSrc = async (src, f) => { const old = S.__source; S.__source = src; try { return await f(); } finally { S.__source = old; } };
const run = async (oid, src, ev) => { seed(); as(oid); return await withSrc(src, () => api.main(ev).catch(e => ({ ok: false, msg: '抛错：' + e.message }))); };

async function main() {
  console.log('a 真定时');
  let r = await run('', 'wx_trigger', { Type: 'Timer', TriggerName: 'lockSweep', ledgerHold: true });
  ok('a1', r.ok === true && r.data && 'ledgerHold' in r.data && ledgerWritten(), 'api：SOURCE=wx_trigger、触发器 lockSweep → 清扫跑了（' + JSON.stringify(r).slice(0, 70) + '）');
  r = await run('', 'wx_trigger', { Type: 'Timer', ledgerHold: true });
  ok('a2', r.ok === true && ledgerWritten(), 'api：没带触发器名也认（来源对）');
  seed(); as(''); const ra = await withSrc('wx_trigger', () => ai.main({ Type: 'Timer', TriggerName: 'aiDaily' }));
  ok('a3', ra && ra.msg !== REJ, 'ai：aiDaily 真定时 → 不被来源闸拦（' + JSON.stringify(ra).slice(0, 70) + '）');

  // 2026-10-12 晚改回：此前（scfTimerPlugin 默认启用时）a4～a7 断言「放行」；线上实测 SOURCE=wx_trigger 后排除法插件不再默认启用，这四条改为断言「拒」（SOURCE 非 wx_trigger 一律不认）
  for (const [id, src, who] of [['a4', undefined, 'SOURCE 空'], ['a5', 'wx_function', 'SOURCE=wx_function'], ['a6', 'WX_TRIGGER', 'SOURCE=WX_TRIGGER（大小写不同）'], ['a7', 'scf_timer_x', 'SOURCE=未知新值']]) {
    r = await run('', src, { Type: 'Timer', TriggerName: 'lockSweep', ledgerHold: true });
    const lw = ledgerWritten();
    const x = await withSrc(src, async () => { seed(); as(''); return await ai.main({ Type: 'Timer', TriggerName: 'aiDaily' }); });
    ok(id, r.ok === false && r.msg === REJ && !lw && x.msg === REJ, who + '、带登记触发器名：api、ai 都拒，清扫不跑（' + r.msg + ' / ' + x.msg + '）');
  }

  // 2026-10-12 晚新：线上真实形状。ctx 里只有 APPID / ENV / SOURCE（无 OPENID），event 与线上诊断日志一致
  const REAL = (name, extra) => Object.assign({ Message: '', Time: '2026-10-12T05:55:00Z', TriggerName: name, Type: 'timer', tcbContext: {}, userInfo: {} }, extra || {});
  r = await run('', 'wx_trigger', REAL('lockSweep', { ledgerHold: true }));
  ok('a8', r.ok === true && r.data && 'ledgerHold' in r.data && ledgerWritten(), 'api：线上真实形状 lockSweep（Type 小写 timer）→ 进定时分支、清扫跑了（' + JSON.stringify(r).slice(0, 60) + '）');
  r = await run('', 'wx_trigger', REAL('weeklySeal'));
  ok('a9', r.ok === true && r.data && 'sealed' in r.data && !('ledgerHold' in r.data), 'api：线上真实形状 weeklySeal → 按 TriggerName 分派到周报封存，不是清扫（' + JSON.stringify(r).slice(0, 60) + '）');
  seed(); as(''); const rai = await withSrc('wx_trigger', () => ai.main(REAL('aiDaily')));
  ok('a10', rai && rai.ok === true && rai.data && rai.data.skipped === true && rai.data.off === true, 'ai：线上真实形状 aiDaily → 不被来源闸拦、进 dailyJob 分支（' + JSON.stringify(rai).slice(0, 70) + '）');
  r = await run('', 'wx_trigger', REAL('lockSweep', { Type: 'Timer', ledgerHold: true }));
  ok('a11', r.ok === true && ledgerWritten(), 'api：大写 Timer 仍放行（本地桩兼容）');
  r = await run('', 'wx_trigger', REAL('lockSweep', { Type: 'TIMER', ledgerHold: true }));
  ok('a12', r.ok === true && ledgerWritten(), 'api：Type=TIMER 全大写也放行（大小写不敏感）');
  {
    const mkc = s => ({ APPID: 'wxLAB', ENV: 'lab', SOURCE: s });   // 线上 ctx 的键
    let t = TS.identify('api', mkc('wx_trigger'), REAL('lockSweep'));
    ok('a13', t.ok === true && t.via === 'wx_trigger' && t.trigger === 'lockSweep' && t.tasks.length > 0, 'identify：api 线上真实形状 lockSweep → 认，via=wx_trigger');
    t = TS.identify('api', mkc('wx_trigger'), REAL('weeklySeal'));
    const t2 = TS.identify('ai', mkc('wx_trigger'), REAL('aiDaily')), t3 = TS.identify('aitrade', mkc('wx_trigger'), REAL('aiTradeTick'));
    ok('a14', t.ok && t.trigger === 'weeklySeal' && t2.ok && t2.via === 'wx_trigger' && t3.ok && t3.via === 'wx_trigger' && t3.trigger === 'aiTradeTick', 'identify：weeklySeal / aiDaily / aiTradeTick 线上真实形状 → 认，via=wx_trigger');
    ok('a15', TS.PLUGINS.length === 1 && TS.PLUGINS[0] === TS.wxTriggerPlugin && typeof TS.isTimerType === 'function', '默认 PLUGINS 只有 wxTriggerPlugin；isTimerType 已导出');
  }

  console.log('b 伪造');
  // 2026-10-12 改：原 b1（SOURCE 空）、b3（wx_function）、b4（WX_TRIGGER）在「带登记触发器名」时现在由 scfTimerPlugin 认（见 a4～a6），不再属于拒绝；
  //   拒绝只留客户端可达来源 wx_http / wx_client / wx_devtools（b2、b5、b13）；SOURCE 空且不带触发器名仍拒（b1，原来的 b1 改成不带名）
  for (const [id, src, who] of [['b2', 'wx_http', 'SOURCE=wx_http'], ['b5', 'wx_client', 'SOURCE=wx_client'], ['b13', 'wx_devtools', 'SOURCE=wx_devtools'], ['b14', 'xx_WX_HTTP_yy', 'SOURCE 含 wx_http（大小写不论）']]) {
    r = await run('', src, { Type: 'Timer', TriggerName: 'lockSweep', ledgerHold: true });
    const x = await withSrc(src, async () => { seed(); as(''); return await ai.main({ Type: 'Timer', TriggerName: 'aiDaily' }); });
    ok(id, r.ok === false && r.msg === REJ && !ledgerWritten() && x.msg === REJ, who + '：api、ai 都拒，清扫不跑（' + r.msg + ' / ' + x.msg + '）');
  }
  // b1（新）：SOURCE 空且不带触发器名 → 两个插件都不认；b15：SOURCE 非客户端来源但不带名 → 拒（scf 插件要求必须带名）；b16：带空串名同理
  for (const [id, src, ev, who] of [['b1', undefined, { Type: 'Timer' }, 'SOURCE 空、不带触发器名'], ['b15', 'wx_function', { Type: 'Timer' }, 'SOURCE=wx_function、不带触发器名'], ['b16', undefined, { Type: 'Timer', TriggerName: '' }, 'SOURCE 空、触发器名是空串'], ['b17', 'wx_http', { Type: 'Timer' }, 'SOURCE=wx_http、不带触发器名']]) {
    r = await run('', src, Object.assign({ ledgerHold: true }, ev));
    const x = await withSrc(src, async () => { seed(); as(''); return await ai.main(ev); });
    ok(id, r.ok === false && r.msg === REJ && !ledgerWritten() && x.msg === REJ, who + '：api、ai 都拒（' + r.msg + ' / ' + x.msg + '）');
  }
  r = await run('', 'wx_trigger', { Type: 'Timer', TriggerName: 'evil', ledgerHold: true });
  ok('b6', r.ok === false && r.msg === REJ && !ledgerWritten(), 'SOURCE 对、触发器名没登记 → 拒');
  r = await run('', 'wx_trigger', { Type: 'Timer', TriggerName: 'aiDaily', ledgerHold: true });
  ok('b7', r.ok === false && r.msg === REJ && !ledgerWritten(), 'api 收到别的函数的触发器名 aiDaily → 拒');
  seed(); as(''); const rb = await withSrc('wx_trigger', () => ai.main({ Type: 'Timer', TriggerName: 'lockSweep' }));
  ok('b8', rb.msg === REJ, 'ai 收到 api 的触发器名 lockSweep → 拒');
  r = await run('o-sa', 'wx_client', { Type: 'Timer', TriggerName: 'lockSweep', ledgerHold: true });
  ok('b9', !ledgerWritten() && !(r.data && 'ledgerHold' in r.data), '带 OPENID 自称 Timer：按普通请求走（未知操作被拒），清扫不跑（' + JSON.stringify(r).slice(0, 50) + '）');
  r = await run('', 'wx_trigger', { action: 'qBoot', Type: 'Message' });
  ok('b10', !ledgerWritten() && r.ok === false, '无 OPENID 的普通请求、Type 不是 Timer：不跑清扫');
  r = await run('', 'wx_trigger', { Type: 'Timer', TriggerName: ['lockSweep'], ledgerHold: true });
  ok('b11', r.ok === false && r.msg === REJ && !ledgerWritten(), '触发器名不是字符串（数组）→ 拒');
  r = await run('', 'wx_trigger', { Type: 'Timer', TriggerName: '__proto__', ledgerHold: true });
  ok('b12', r.ok === false && r.msg === REJ && !ledgerWritten(), '触发器名 __proto__ → 拒');

  // 2026-10-12 晚新：反证（线上真实形状下的拒绝）
  for (const [id, src, who] of [['b20', 'wx_client', 'wx_client'], ['b21', 'wx_devtools', 'wx_devtools'], ['b22', 'wx_http', 'wx_http'], ['b23', '', 'SOURCE 空串'], ['b24', undefined, 'SOURCE 缺失'], ['b25', 'scf_timer', 'scf_timer']]) {
    r = await run('', src, REAL('lockSweep', { ledgerHold: true }));
    const lw = ledgerWritten();
    const x = await withSrc(src, async () => { seed(); as(''); return await ai.main(REAL('aiDaily')); });
    ok(id, r.ok === false && r.msg === REJ && !lw && x.msg === REJ, '真实形状但 ' + who + '：api、ai 都拒（untrusted_source）');
  }
  r = await run('o-sa', 'wx_trigger', REAL('lockSweep', { ledgerHold: true }));
  ok('b26', !ledgerWritten() && !(r.data && 'ledgerHold' in r.data), '真实形状带 OPENID：按普通请求走，清扫不跑');
  for (const [i, ty] of ['timerx', 'Time', 'time', 123, {}, ['timer'], null, undefined, ''].entries()) {
    r = await run('', 'wx_trigger', REAL('lockSweep', { Type: ty, ledgerHold: true }));
    ok('b3' + i, !ledgerWritten() && !(r.data && 'ledgerHold' in r.data), 'SOURCE 对但 Type=' + JSON.stringify(ty) + '：清扫不跑');
    ok('b3' + i + 'i', TS.identify('api', { SOURCE: 'wx_trigger' }, REAL('lockSweep', { Type: ty })).reason === 'not_timer', 'identify：Type=' + JSON.stringify(ty) + ' → not_timer');
  }
  r = await run('', 'wx_trigger', REAL('evil', { ledgerHold: true }));
  ok('b40', r.ok === false && r.msg === REJ && !ledgerWritten(), '真实形状但 TriggerName 未登记 → 拒');
  r = await run('', 'wx_trigger', REAL('aiTradeTick', { ledgerHold: true }));
  ok('b41', r.ok === false && r.msg === REJ && !ledgerWritten(), '真实形状但 TriggerName 是 aitrade 的 → api 拒');

  console.log('c 手动入口 sweepNow');
  r = await run('o-ad', 'wx_client', { action: 'sweepNow', ledgerHold: true });
  ok('c1', r.ok === true && r.data && 'ledgerHold' in r.data && ledgerWritten(), '运维登录调 sweepNow → 跑同一份清扫（' + JSON.stringify(r).slice(0, 60) + '）');
  for (const [id, oid, who] of [['c2', 'o-bo', '领导'], ['c3', 'o-sa', '业务'], ['c4', 'o-ke', '库管'], ['c5', 'o-pu', '采购'], ['c6', 'o-gu', '客户'], ['c7', 'o-dx', "脏角色 'admin '"], ['c8', 'o-nobody', '没账号'], ['c9', '', '无 OPENID']]) {
    r = await run(oid, oid ? 'wx_client' : 'wx_http', { action: 'sweepNow', ledgerHold: true });
    ok(id, r.ok === false && !ledgerWritten(), who + '调 sweepNow：拒、清扫不跑（' + r.msg + '）');
  }

  // 2026-10-03 审核 N9：sweepNow 不收外部时刻——带未来 nowMs / now 不能把仍在出单的计划判卡住回退
  seed(); S.plans = [{ _id: 'PI', status: 'approved', issuing: true, issuingAt: Date.now(), customerName: 'X' }];
  as('o-ad'); r = await withSrc('wx_client', () => api.main({ action: 'sweepNow', nowMs: Date.now() + 365 * 86400000, now: Date.now() + 365 * 86400000 }));   // 不走 run（它会重置种子）
  const pi = (S.plans || []).find(x => x._id === 'PI') || {};
  ok('c10', r.ok === true && pi.issuing === true, '带未来 nowMs / now 调 sweepNow：忽略，出单中计划不被回退（issuing=' + pi.issuing + '）');

  console.log('d 可换接口、登记表');
  const mk = (o) => ({ OPENID: '', SOURCE: o });
  ok('d1', TS.identify('api', mk('wx_trigger'), { Type: 'Timer', TriggerName: 'lockSweep' }).ok === true, '默认插件认 wx_trigger');
  ok('d2', TS.identify('api', mk('x'), { Type: 'Timer', TriggerName: 'lockSweep' }, [() => ({ via: 'measured' })]).via === 'measured', '换成别的插件（实测后）可认');
  ok('d3', TS.identify('api', mk('wx_trigger'), { Type: 'Timer' }, [() => { throw new Error('boom'); }]).ok === false, '插件抛错＝不认');
  ok('d4', TS.identify('nope', mk('wx_trigger'), { Type: 'Timer' }).reason === 'unregistered_function', '没登记的函数名 → 拒');
  ok('d5', TS.identify('api', { OPENID: 'o-x', SOURCE: 'wx_trigger' }, { Type: 'Timer' }).reason === 'has_openid', '带 OPENID → 拒');
  const ct = cp.spawnSync('python3', [path.join(__dirname, '..', 'tools/check_triggers.py')], { encoding: 'utf8' });
  ok('d6', ct.status === 0, 'config.json 触发器与登记表一致：' + (ct.stdout || ct.stderr).trim().slice(0, 90));
  const tmp = path.join(__dirname, '_tmp', 'd520-' + process.pid);
  fs.mkdirSync(path.join(tmp, 'shared'), { recursive: true });
  fs.copyFileSync(path.join(__dirname, '..', 'shared/timer_source.js'), path.join(tmp, 'shared/timer_source.js'));
  for (const fn of ['api', 'ai', 'aitrade']) { fs.mkdirSync(path.join(tmp, 'cloudfunctions', fn), { recursive: true }); fs.copyFileSync(path.join(__dirname, '..', 'cloudfunctions', fn, 'config.json'), path.join(tmp, 'cloudfunctions', fn, 'config.json')); }
  const cj = path.join(tmp, 'cloudfunctions/api/config.json'); const cfg = JSON.parse(fs.readFileSync(cj, 'utf8')); cfg.triggers.push({ name: 'sneaky', type: 'timer', config: '0 * * * * * *' }); fs.writeFileSync(cj, JSON.stringify(cfg));
  const pyc = "import sys; sys.path.insert(0,'" + path.join(__dirname, '..', 'tools') + "'); import check_triggers as c; print(len(c.check('" + tmp + "')))";
  const ex = cp.spawnSync('python3', ['-c', pyc], { encoding: 'utf8' });
  ok('d7', ex.stdout.trim() === '1', '多挂一个没登记的触发器 → 核查红（' + ex.stdout.trim() + '）');
  cfg.triggers = []; fs.writeFileSync(cj, JSON.stringify(cfg));
  const ex2 = cp.spawnSync('python3', ['-c', pyc], { encoding: 'utf8' });
  ok('d8', ex2.stdout.trim() === '1', '登记了 config 里没有 → 核查红（' + ex2.stdout.trim() + '）');
  cp.spawnSync('rm', ['-rf', tmp]);

  console.log('e aitrade 同一份鉴别');
  const at = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/aitrade/index.js'), 'utf8');
  ok('e1', /TIMER_SRC\.identify\('aitrade'/.test(at) && !/ctx\.SOURCE === 'wx_trigger' && event\.Type/.test(at), 'aitrade 入口走 TIMER_SRC.identify，不再自写判断');
  const ts1 = fs.readFileSync(path.join(__dirname, '..', 'shared/timer_source.js'), 'utf8'), ts2 = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/aitrade/runtime/timer_source.js'), 'utf8');
  ok('e2', ts2.endsWith(ts1), 'aitrade 运行副本与正本一致');
}
if (MUT) main().then(() => process.exit(bad ? 1 : 0)).catch(e => { console.error(e); process.exit(2); });
else main().then(() => {
  if (bad) process.exit(1);
  console.log('反证（子进程）');
  const muts = [
    { id: 'M1', file: 'cloudfunctions/api/index.js', from: "if (!ts.ok) { console.error('[api] 定时来源不可信，拒', ts.reason); return fail('无法确认定时来源'); }", to: '', expect: ['b2', 'b5'] },
    { id: 'M2', file: 'cloudfunctions/ai/index.js', from: "if (!ts.ok) { console.error('[ai] 定时来源不可信，拒', ts.reason); await timerRejectLog(ts.reason); return fail('无法确认定时来源'); }", to: '', expect: ['b2'] },
    { id: 'M3', file: 'cloudfunctions/api/timer_source.js', from: "if (ctx && ctx.SOURCE === 'wx_trigger' && event && isTimerType(event.Type))", to: "if (event && isTimerType(event.Type))", expect: ['b1', 'b17'] },
    // 2026-10-12 晚：原 M7（去掉客户端来源排除）、M8（去掉必须带名）、M9（PLUGINS 去掉 scf）都改在 scfTimerPlugin 上，它不再默认启用，改坏它不影响默认行为，三条撤掉；
    //   换成：M9 把 scf 插件重新放回默认表（a4～a7 的拒绝断言须红）；M10 isTimerType 退回严格大写（真实形状 a8～a10 须红）；M11 identify 不核 Type（Type 反证须红）；M12 api 入口退回严格 === 'Timer'；M13 ai 入口同
    { id: 'M9', file: 'cloudfunctions/api/timer_source.js', from: "var PLUGINS = [wxTriggerPlugin];", to: "var PLUGINS = [wxTriggerPlugin, scfTimerPlugin];", expect: ['a4', 'a5', 'a6', 'a7', 'b23', 'b24'] },
    { id: 'M10', file: 'cloudfunctions/api/timer_source.js', from: "return typeof v === 'string' && v.toLowerCase() === 'timer';", to: "return v === 'Timer';", expect: ['a8', 'a9', 'a13', 'a12'] },   // ai 用自己那份副本，a10 由 M13 管
    { id: 'M11', file: 'cloudfunctions/api/timer_source.js', from: "if (!isTimerType(ev.Type)) return { ok: false, reason: 'not_timer' };", to: "", expect: ['b30i', 'b33i'] },
    { id: 'M12', file: 'cloudfunctions/api/index.js', from: "TIMER_SRC.isTimerType(event.Type) && !cloud.getWXContext().OPENID", to: "event.Type === 'Timer' && !cloud.getWXContext().OPENID", expect: ['a8', 'a9'] },
    { id: 'M13', file: 'cloudfunctions/ai/index.js', from: "TIMER_SRC.isTimerType(e.Type) && !cloud.getWXContext().OPENID", to: "e.Type === 'Timer' && !cloud.getWXContext().OPENID", expect: ['a10'] },
    { id: 'M4', file: 'cloudfunctions/api/timer_source.js', from: "if (typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(reg, name)) return", to: "if (false) return", expect: ['b6', 'b7'] },
    { id: 'M5', file: 'cloudfunctions/api/index.js', from: "async function actSweepNow(me, e) {\n  if (!isActive(me) || me.role !== 'admin') return fail(NOPE_MSG);", to: "async function actSweepNow(me, e) {", expect: ['c3'] },
    { id: 'M6', file: 'cloudfunctions/api/index.js', from: "auditSweep: !!(e && e.auditSweep === true), manual: true });", to: "auditSweep: !!(e && e.auditSweep === true), nowMs: e && e.nowMs, now: e && e.now, manual: true });", expect: ['c10'] }
  ];
  let mbad = 0;
  for (const m of muts) {
    const res = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D520_MUT: JSON.stringify(m) }), encoding: 'utf8', timeout: 180000 });
    const out = (res.stdout || '') + (res.stderr || '');
    const reds = (out.match(/❌ (\w+)/g) || []).map(x => x.slice(2));
    const good = res.status !== 3 && m.expect.every(x => reds.indexOf(x) >= 0);
    console.log((good ? '  ✅ ' : '  ❌ ') + m.id + ' 改坏后红了 ' + (reds.join(',') || '（没红）') + '，应含 ' + m.expect.join(','));
    if (!good) mbad++;
  }
  console.log(mbad ? '❌ d520 反证有 ' + mbad + ' 项没红' : '✅ d520 全部通过（含反证）');
  process.exit(mbad ? 1 : 0);
}).catch(e => { console.error(e); process.exit(2); });
